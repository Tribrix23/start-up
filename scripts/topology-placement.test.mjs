import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutTopology,resolveTopologyPositions,topologyLinkGeometry} from '../lib/clusters/topology.ts';

const overlaps=(a,b)=>a.x<b.x+320&&a.x+320>b.x&&a.y<b.y+150&&a.y+150>b.y;
test('a newly registered database cannot hide behind a saved canvas node',()=>{
 const ids=['pollydb','first','second','third'];
 const edges=[{id:'policy',source:'first',target:'second',targets:['third'],type:'sharding',name:'Policy',description:'',position:{x:520,y:280}}];
 const saved={first:{x:80,y:280},second:{x:960,y:80},third:{x:960,y:280}};
 const broken={...layoutTopology(ids,edges),...saved};
 assert.deepEqual(broken.pollydb,broken.first,'Fixture must reproduce the overlapping default/saved merge');
 const positions=resolveTopologyPositions(ids,edges,saved);
 for(const id of Object.keys(saved))assert.deepEqual(positions[id],saved[id],'Saved layouts must stay unchanged');
 for(const point of [...Object.values(saved),edges[0].position])assert.equal(overlaps(positions.pollydb,point),false);
 assert.deepEqual(Object.keys(positions).sort(),ids.sort());
 assert.equal(topologyLinkGeometry(edges,positions)[0].segments.length,3);
});
test('multiple new nodes avoid one another and explicit policy cards',()=>{
 const ids=['a','b','c','d'];
 const policy={id:'draft',source:'',target:'',type:'routing',name:'Policy',description:'',draft:true,position:{x:80,y:80}};
 const positions=resolveTopologyPositions(ids,[policy],{stale:{x:90000,y:90000}});
 assert.equal(positions.stale,undefined);
 for(const [index,id] of ids.entries()){
  assert.equal(overlaps(positions[id],policy.position),false);
  for(const other of ids.slice(index+1))assert.equal(overlaps(positions[id],positions[other]),false);
 }
 assert.deepEqual(positions,resolveTopologyPositions(ids,[policy],{stale:{x:90000,y:90000}}));
});
test('empty and unchanged saved graphs retain their layout',()=>{
 assert.deepEqual(resolveTopologyPositions([],[],{}),{});
 const saved={a:{x:-500,y:-150},b:{x:850,y:640}};
 assert.deepEqual(resolveTopologyPositions(['b','a'],[],saved),saved);
});
