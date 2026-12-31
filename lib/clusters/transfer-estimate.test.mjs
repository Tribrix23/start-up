import test from 'node:test';
import assert from 'node:assert/strict';
import {estimateTransfer} from './transfer-estimate.ts';

const cap = {plan:'Business Pro', tier:'dedicated_plus',rowsPerSecond:6000,bytesPerSecond:16*1048576,paused:false};
const small = {estimatedRows:5000000,estimatedBytes:5120000000};
test('account for retained source, projection, history and all placements', () => {
  assert.deepEqual(estimateTransfer([small],cap,2),{
    rows:5000000,bytes:5120000000,outbound:10240000000,retained:25600000000,seconds:834
  });
  assert.equal(estimateTransfer([small],{...cap,inboundBytesPerSecond:1048576},2).seconds,4883);
  const wide = {...small,estimatedBytes:5000000*4096};
  assert.equal(estimateTransfer([wide],cap,2).seconds,2442);
  assert.equal(estimateTransfer([small,small],{...cap,rowsPerSecond:700},1).seconds,14286);
});
test('a partial measurement or a pause cannot imply an ETA', () => {
  assert.equal(estimateTransfer([small,{}],cap,2).seconds,null);
  assert.equal(estimateTransfer([small],{...cap,paused:true},1).seconds,null);
  assert.equal(estimateTransfer([small],cap,0),null);
  assert.equal(estimateTransfer([],cap,2),null);
});
