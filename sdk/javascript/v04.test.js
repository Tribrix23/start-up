import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient,PollybaseError} from './index.js';
import {createListHandler} from './server.js';
import {generateTypes} from './types.js';

test('table selection forwards cursor, server-side filters, projection, ordering, and pins',async()=>{
 const calls=[];
 const db=createClient('https://gateway.test','test',{fetch:async(url,init)=>{calls.push({url,...init});return Response.json({rows:[{id:1}],nextCursor:'next',route:'source'})}});
 const table=db.from('orders',{databaseId:'db-one'});
 await table.select(['id'],{limit:1,cursor:'prior',where:{tenant_id:'tenant-one'},filters:[{column:'total',op:'gte',value:10}],order:{column:'id',desc:true}});
 assert.match(calls[0].url,/\/v1\/table\/select$/);
 assert.deepEqual(JSON.parse(calls[0].body),{table:'orders',databaseId:'db-one',columns:['id'],limit:1,cursor:'prior',consistency:'auto',filters:[{column:'tenant_id',op:'eq',value:'tenant-one'},{column:'total',op:'gte',value:10}],order:{column:'id',desc:true}});
 await assert.rejects(table.select(['id'],{filters:[{column:'id',op:'execute',value:'DROP'}]}),TypeError);
 assert.equal(calls.length,1);
});

test('single-row mutations expose pins, scope filters, and optimistic write headers',async()=>{
 const calls=[];
 const db=createClient('https://gateway.test','test',{fetch:async(url,init)=>{calls.push({url,...init});return Response.json({affected:1,key:'one'})}});
 const orders=db.from('orders',{collectionId:'collection-one'});
 await orders.update('one',{status:'paid'},{where:{tenant_id:'tenant-one'},ifMatch:'8',idempotencyKey:'update-order-one'});
 await orders.delete('one',{ifMatch:'9',idempotencyKey:'delete-order-one'});
 assert.equal(calls[0].headers['If-Match'],'"8"');assert.equal(calls[0].headers['Idempotency-Key'],'update-order-one');
 assert.equal(JSON.parse(calls[0].body).collectionId,'collection-one');
 assert.match(calls[1].url,/table\/delete$/);
 await assert.rejects(orders.delete(''),TypeError);
});

test('safe retries retain identical idempotency headers and bodies; ordinary writes do not retry',async()=>{
 let calls=[];
 const db=createClient('https://gateway.test','test',{maxRetryDelay:0,fetch:async(url,init)=>{calls.push([url,init]);return calls.length===1?Response.json({error:'Unavailable'},{status:503}):Response.json({committed:true,version:'2'})}});
 await db.collection('orders').put('one',{id:'one'},{idempotencyKey:'create-order-one'});
 assert.equal(calls.length,2);assert.equal(calls[0][1].body,calls[1][1].body);assert.equal(calls[0][1].headers['Idempotency-Key'],calls[1][1].headers['Idempotency-Key']);
 calls=[];
 await assert.rejects(db.from('orders').insert({id:1},{idempotencyKey:'not-a-receipt'}),e=>e.status===503);
 assert.equal(calls.length,1);
 calls=[];
 await assert.rejects(db.from('orders').update('one',{value:1},{idempotencyKey:'explicit-key'}),e=>e.status===503);
 assert.equal(calls.length,1);
});

test('read retries are bounded and preserve error code, request ID, and Retry-After',async()=>{
 let calls=0;
 const db=createClient('https://gateway.test','test',{maxRetries:2,maxRetryDelay:0,fetch:async()=>{calls++;return Response.json({error:'Shard unavailable',code:'SHARD_UNAVAILABLE'},{status:503,headers:{'X-Pollybase-Request-ID':'request-one'}})}});
 await assert.rejects(db.from('orders').select(),e=>e instanceof PollybaseError&&e.code==='SHARD_UNAVAILABLE'&&e.requestId==='request-one'&&e.retryable);
 assert.equal(calls,3);
 calls=0;
 const limited=createClient('https://gateway.test','test',{maxRetryDelay:10,fetch:async()=>{calls++;return Response.json({error:'Busy'},{status:429,headers:{'Retry-After':'60'}})}});
 await assert.rejects(limited.info(),e=>e.code==='RATE_LIMITED');assert.equal(calls,1);
});

test('cancellation and timeout have distinct stable codes',async()=>{
 let calls=0;
 const db=createClient('https://gateway.test','test',{fetch:async()=>{calls++;return Response.json({})}});
 await assert.rejects(db.info({signal:AbortSignal.abort()}),e=>e.code==='CANCELLED');assert.equal(calls,0);
 const timeout=createClient('https://gateway.test','test',{timeout:10,fetch:(_u,{signal})=>new Promise((_,reject)=>{signal.addEventListener('abort',()=>reject(signal.reason),{once:true})})});
 // AbortSignal.timeout does not keep Node's event loop alive by itself.
 const keepAlive=setTimeout(()=>{},1000);
 try{await assert.rejects(timeout.info(),e=>e.code==='TIMEOUT')}finally{clearTimeout(keepAlive)}
});

test('tenant handler refuses missing scopes and sends trusted filters before querying',async()=>{
 let calls=[];
 const client={from:()=>({select:async(columns,options)=>{calls.push({columns,options});return {rows:[{id:1,tenant_id:'one',private:'hidden'}],nextCursor:'resume'}}})};
 const options={client,table:'orders',fields:['id'],authorize:async()=>true,paginated:true};
 for(const scope of [()=>null,()=>({})]){const response=await createListHandler({...options,scope})(new Request('https://app.test/api/orders'));assert.equal(response.status,403)}
 assert.equal(calls.length,0);
 const handle=createListHandler({...options,scope:async(_request,session)=>({tenant_id:session.tenantId})});
 const result=await handle(new Request('https://app.test/api/orders?cursor=prior&tenant_id=two'),{tenantId:'one'});
 assert.deepEqual(calls[0].columns,['id']);assert.deepEqual(calls[0].options.where,{tenant_id:'one'});assert.equal(calls[0].options.cursor,'prior');
 assert.deepEqual(await result.json(),{rows:[{id:1}],nextCursor:'resume'});
});

test('type generation includes nullability, defaults, and safe update fields, and rejects ambiguity',async()=>{
 const client={tables:async()=>[{name:'orders',kind:'postgres',databaseId:'db-one'}],from:()=>({describe:async()=>({columns:[{name:'id',type:'integer',primary:true,generated:false,hasDefault:true,nullable:false},{name:'name',type:'text',primary:false,nullable:true},{name:'tenant_id',type:'uuid',primary:false,nullable:false}]})})};
 const code=await generateTypes(client);
 assert.match(code,/export interface Tables/);assert.match(code,/"id"\?: number/);assert.match(code,/"name": string \| null/);
 const update=code.split('Update:')[1];assert.doesNotMatch(update,/"id"/);assert.match(update,/"tenant_id"\?: string/);
 await assert.rejects(generateTypes(client,{tables:[{name:'orders'},{name:'orders'}]}),/Duplicate table/);
});
