import assert from 'node:assert/strict';
import test from 'node:test';
import {generatedBatches,runGeneratedBatches} from '../lib/clusters/generated-batches.ts';

const query=(start,end)=>`INSERT INTO test_products_5m (product_name,sku,created_at)
SELECT 'Product ' || i, 'SKU-' || LPAD(i::TEXT, 8, '0'), CURRENT_TIMESTAMP - (i * INTERVAL '1 minute')
FROM generate_series(${start}, ${end}) AS i;`;

test('five million rows use 5000 contiguous confirmed ranges',async()=>{
 const plan=generatedBatches(query(1,5000000));
 assert.equal(plan.preview,query(1,1000));
 let count=0,progress;
 const result=await runGeneratedBatches(plan,async sql=>{
  assert.equal(sql,query(count+1,count+1000));
  count+=1000;
  return {inserted:1000};
 },p=>{progress=p},()=>false);
 assert.equal(count,5000000);
 assert.deepEqual(result,{inserted:5000000});
 assert.deepEqual(progress,{completed:5000000,total:5000000});
});
test('short final batch, negative start and bounds',async()=>{
 for(const sql of [query(1,1000),query(1,5000001),query(4,3),query(1,5000)+' DELETE FROM x;', 'SELECT * FROM generate_series(1,5000) i'])assert.equal(generatedBatches(sql),undefined);
 const sent=[];
 await runGeneratedBatches(generatedBatches(query(-500,500)),async sql=>{
  sent.push(sql);return {affected:sent.length===1?1000:1};
 },()=>{},()=>false);
 assert.deepEqual(sent,[query(-500,499),query(500,500)]);
});
test('stop after a batch or uncertain result never retries a write',async()=>{
 for(const mode of ['stop','timeout','mismatch']){
  let calls=0;
  await assert.rejects(runGeneratedBatches(generatedBatches(query(1,5000000)),async()=>{
   calls++;
   if(mode==='timeout') throw Error('timeout');
   return {inserted:mode==='mismatch'?1:1000};
  },()=>{},()=>mode==='stop'&&calls>0),mode==='stop'?/1001/:/1–1000/);
  assert.equal(calls,1);
 }
});
