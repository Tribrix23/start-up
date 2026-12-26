import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAppClient, AppError} from '@pollybase/sdk/client';
import {createListHandler} from '@pollybase/sdk/server';

test('app API encodes filters, forwards CSRF, supports JSON writes and 204',async()=>{
  const calls=[];
  const app=createAppClient({getCsrfToken:()=> 'csrf', fetch:async(url,init)=>{
    calls.push([url,init]);
    return init.method==='DELETE'?new Response(null,{status:204}):Response.json([]);
  }});
  await app.get('items',{query:{q:'A&B'}});
  await app.post('items',{name:'one'});
  await app.put('items/1',{name:'two'});
  assert.equal(await app.delete('items/1'),null);
  assert.equal(calls[0][0],'/api/items?q=A%26B');
  assert.equal(calls[0][1].credentials,'same-origin');
  assert.equal(calls[2][1].headers['X-CSRFToken'],'csrf');
  assert.equal(calls[1][1].body,'{"name":"one"}');
  assert.deepEqual(calls.map(([,i])=>i.method),['GET','POST','PUT','DELETE']);
});
test('mobile requests use a fresh session and reject unsafe resources and cluster tokens',async()=>{
  let session='session';
  const app=createAppClient({origin:'https://app.test',getToken:()=>session,fetch:async(url,init)=>{
    assert.equal(url,'https://app.test/api/items');
    assert.equal(init.headers.Authorization,'Bearer session');
    assert.equal(init.redirect,'error');
    assert.equal(init.credentials,'omit');
    return new Response(null,{status:403});
  }});
  await assert.rejects(app.get('items'),e=>e instanceof AppError && e.status===403);
  await assert.rejects(app.get('../foo'),TypeError);
  session='pb_prod_example';
  await assert.rejects(app.get('items'),TypeError);
  assert.throws(()=>createAppClient({origin:'http://app.test'}));
});
test('server only returns allowed fields after authorization',async()=>{
  let calls=0;
  const client={from:()=>({select:async()=>{calls++;return {rows:[{id:'1',private:'hidden'}]};}})};
  const handle=createListHandler({client,table:'item',fields:['id'],authorize:(_,allowed)=>allowed});
  const req=new Request('https://app.test/api/items');
  assert.equal((await handle(req,false)).status,403);
  assert.equal((await handle(req,{})).status,403);
  assert.equal(calls,0);
  const response=await handle(req,true);
  assert.deepEqual(await response.json(),[{id:'1'}]);
  assert.match(response.headers.get('cache-control'),/no-store/);
});
