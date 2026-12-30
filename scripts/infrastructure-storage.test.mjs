import assert from 'node:assert/strict';
import test from 'node:test';
import {clusterStorageView, maximumPartitionBytes} from '../lib/clusters/infrastructure-storage.ts';

const partition=(id,clusterId,size)=>({id,clusterId,name:'secondary',label:'Partition 99',allocatedBytes:String(size),usedBytes:'1'});
const data={clusterId:'singapore',partitions:[partition('tokyo-db','tokyo',600),partition('sg-db','singapore',200)],accountStorage:{reservedBytes:'800'}};
test('old account-wide responses cannot leak Tokyo partitions into the Singapore editor',()=>{
 const result=clusterStorageView(data,'singapore');
 assert.deepEqual(result.partitions.map(p=>[p.id,p.label]),[['sg-db','Partition 1']]);
 assert.equal(result.localAllocated,200);
 assert.equal(result.otherAllocated,600);
 assert.deepEqual(clusterStorageView({...data,clusterId:undefined},'singapore'),result);
 assert.equal(clusterStorageView(data,'tokyo').partitions.length,0,'A stale response from another cluster is rejected');
 assert.equal(clusterStorageView({...data,partitions:[]},'singapore').partitions.length,0);
});
test('legacy cluster-scoped database responses remain supported',()=>{
 const result=clusterStorageView({databases:[{id:'sg-db',name:'primary',allocatedBytes:'200',usedBytes:'1'}]},'singapore');
 assert.equal(result.partitions[0].clusterId,'singapore');
 assert.equal(result.partitions[0].id,'sg-db');
 assert.equal(clusterStorageView(null,'singapore').partitions.length,0);
});
test('hidden allocations still count toward available storage when resizing',()=>{
 assert.equal(maximumPartitionBytes(1000,50,600,100,200),250);
 assert.equal(maximumPartitionBytes(1000,50,900,100,200),200,'An over-budget account can still shrink its original allocation');
});
