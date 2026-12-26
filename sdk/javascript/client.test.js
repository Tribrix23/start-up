import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, PollybaseError } from './index.js';

test('server credentials, target pins, rows, consistency and create-only writes', async () => {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push([url,init]);
    assert.equal(init.headers.Authorization,'Bearer local');
    assert.equal(init.redirect,'error');
    if (url.endsWith('tables')) return Response.json({tables:[{name:'item'}]});
    const body=JSON.parse(init.body);
    if (url.endsWith('insert')) return Response.json({inserted:1});
    if (body.collectionId) return Response.json({records:[{document:{price:12}}]});
    return Response.json({table:{columns:[{name:'id'}]},rows:[['9007199254740993']]},{headers:{'x-pollybase-route':'source'}});
  };
  const db=createClient('http://localhost:3000/api/gateway/pb-example/', 'local', {fetch});
  assert.deepEqual(await db.tables(),[{name:'item'}]);
  const table=db.from('item',{databaseId:'source'});
  const {rows,route}=await table.select('*',{consistency:'strong'});
  assert.equal(route,'source');
  assert.equal(rows[0].id,'9007199254740993');
  assert.equal(JSON.parse(calls[1][1].body).databaseId,'source');
  assert.equal(JSON.parse(calls[1][1].body).consistency,'strong');
  const shards=db.from('orders',{collectionId:'shards'});
  assert.deepEqual((await shards.select()).rows,[{price:12}]);
  await shards.insert({id:1},{idempotencyKey:'operation-123'});
  assert.equal(calls[3][1].headers['Idempotency-Key'],'operation-123');
  assert.equal(calls[3][0],'http://localhost:3000/api/gateway/pb-example/v1/insert');
});
test('errors propagate and writes are never automatically retried',async()=>{
  let attempts=0;
  const db=createClient('https://example.com','local',{fetch:async()=>{
    attempts++;
    return Response.json({error:'Ambiguous table'},{status:409});
  }});
  await assert.rejects(db.from('items').insert({id:1}),e=>e instanceof PollybaseError && e.status===409);
  assert.equal(attempts,1);
  assert.throws(()=>db.from('x',{databaseId:'a',collectionId:'b'}));
  assert.throws(()=>createClient('http://example.com','secret'));
});
