import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createClient, PollybaseError} from '@pollybase/sdk';

const base = 'https://example.test/api/gateway/pb-example';
function fixture(...responses) {
  const calls = [];
  const client = createClient(base, 'test', {maxRetries:0,fetch: async (url, init) => {
    assert.equal(init.headers.Authorization, 'Bearer test');
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    calls.push({path:url.slice(base.length), method:init.method, headers:init.headers,
      body:init.body && JSON.parse(init.body)});
    const response = responses.shift();
    assert.ok(response, 'Unexpected request');
    return response instanceof Response ? response : Response.json(response);
  }});
  return {client, calls};
}

test('real Node fetch sends gateway requests without cookies and preserves SQL precision', async t => {
  const calls = [];
  const server = createServer(async (req,res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    calls.push([req.method,req.url,req.headers.authorization,req.headers.cookie,body && JSON.parse(body)]);
    res.setHeader('X-Pollybase-Route','replica');
    res.end(JSON.stringify({table:{columns:[{name:'id'},{name:'note'}]},rows:[['9007199254740999',null]],more:true}));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => server.close());
  const client = createClient('http://127.0.0.1:'+server.address().port+'/api/gateway/pb-test/','test');
  const data = await client.query('source','SELECT * FROM items');
  assert.deepEqual(calls,[['POST','/api/gateway/pb-test/v1/query','Bearer test',undefined,
    {databaseId:'source',sql:'SELECT * FROM items',consistency:'auto'}]]);
  assert.deepEqual(data.rows,[{id:'9007199254740999',note:null}]);
  assert.equal(data.route,'replica');
  assert.equal(data.more,true);
});

test('discovery uses gateway root and v1 resource lists', async () => {
  const {client,calls} = fixture({clusterId:'c'}, {databases:[{id:'d'}]}, {collections:[{id:'s'}]});
  assert.equal((await client.info()).clusterId,'c');
  assert.equal((await client.databases())[0].id,'d');
  assert.equal((await client.collections())[0].id,'s');
  assert.deepEqual(calls.map(c=>c.path),['','/v1/databases','/v1/collections']);
});

test('PollyDB upsert, get, after pagination and bodyless delete', async () => {
  const document = {count:1};
  const {client,calls} = fixture({saved:true,key:'a'}, {key:'a',document},
    {records:[{key:'a',document}],next:'a+b &'}, {records:[],next:''}, {deleted:true});
  const db = client.database('db-1');
  assert.ok((await db.put('a',document)).saved);
  assert.deepEqual((await db.get('a')).document,document);
  const first = await db.list({limit:1});
  assert.equal((await db.list({cursor:first.nextCursor})).nextCursor,null);
  assert.ok((await db.delete('a')).deleted);
  assert.deepEqual(calls.map(c=>c.method),['PUT','GET','GET','GET','DELETE']);
  assert.deepEqual(calls[0].body,{document});
  assert.equal(calls[0].path,'/v1/databases/db-1/records/a');
  assert.equal(calls[3].path,'/v1/databases/db-1/records?limit=50&after=a%2Bb+%26');
  assert.equal(calls[4].body,undefined);
});

test('collection query can return an empty page with a continuation',async () => {
  const {client,calls} = fixture({records:[],scanned:256,nextCursor:'resume'}, {keys:['a'],nextCursor:''});
  const collection = client.collection('orders');
  const page = await collection.query({partitionKey:'x/y',where:{paid:true,price:2,void:null}});
  assert.equal(page.nextCursor,'resume');
  assert.equal(calls[0].path,'/v1/collections/orders/query');
  assert.deepEqual(calls[0].body,{partitionKey:'x/y',where:{paid:true,price:2,void:null},limit:25});
  assert.deepEqual((await collection.list({partitionKey:'x/y',cursor:page.nextCursor})).keys,['a']);
  assert.equal(calls[1].path,'/v1/collections/orders/records?limit=50&cursor=resume&partitionKey=x%2Fy');
});

test('collection commits preserve versions as strings and forward write constraints',async () => {
  const version = '9007199254740999';
  const {client,calls} = fixture({key:'a',version,document:{}},{committed:true,version:'2'},{committed:true,version:'3'});
  const orders = client.collection('orders');
  const row = await orders.get('a');
  await orders.put('a',{price:3},{partitionKey:'p',idempotencyKey:'update-1',ifMatch:row.version});
  await orders.delete('a',{idempotencyKey:'delete-1',ifMatch:'2'});
  assert.ok(calls.every(c=>c.path==='/v1/collections/orders/records/a'));
  assert.deepEqual(calls[1].body,{partitionKey:'p',document:{price:3}});
  assert.equal(calls[1].headers['If-Match'],'"'+version+'"');
  assert.equal(calls[2].headers['Idempotency-Key'],'delete-1');
  assert.equal(calls[2].headers['If-Match'],'"2"');
  assert.equal(calls[2].body,undefined);
});

test('invalid paths, missing idempotency, bad revisions and invalid filters never reach fetch', async () => {
  const {client,calls} = fixture();
  const c = client.collection('c');
  assert.throws(()=>client.database('../d'),TypeError);
  for (const result of [c.get('a/b'),c.delete('k'),c.put('k',{}, {idempotencyKey:'create-1',ifMatch:1}),
    c.query({where:{bad:[]}}),c.list({limit:101}),client.database('d').put('a',null),
    client.from('t').select('*',{consistency:'stale'}),client.query('db','')]) {
    await assert.rejects(result,TypeError);
  }
  assert.equal(calls.length,0);
});

test('rate limits, malformed JSON and inconsistent rows surface as SDK errors',async () => {
  const {client,calls} = fixture(Response.json({error:'busy'},{status:429,headers:{'Retry-After':'5'}}),
    new Response('not JSON',{status:502}),{table:{columns:[{name:'a'}]},rows:[[]]});
  await assert.rejects(client.database('d').delete('a'),e=>e instanceof PollybaseError && e.status===429 && e.retryAfter==='5');
  await assert.rejects(client.tables(),e=>e instanceof PollybaseError && e.status===502);
  await assert.rejects(client.query('d','SELECT * FROM t'),PollybaseError);
  assert.equal(calls.length,3);
});

test('caller cancellation remains distinguishable from gateway failures',async () => {
  const client = createClient(base,'test',{fetch:async (_,init)=>init.signal.throwIfAborted()});
  await assert.rejects(client.info({signal:AbortSignal.abort()}),{code:'CANCELLED'});
});
