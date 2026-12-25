import test from 'node:test';
import assert from 'node:assert/strict';
import {extendSchemaLayout,schemaLayoutId,schemaLayoutIdentity} from '../lib/clusters/schema-layout.ts';
import {findLineCrossings} from '../lib/clusters/diagram-line-jumps.ts';

const table=(name,count)=>({name,schema:'public',key:name,columns:Array.from({length:count},(_,i)=>({name:'c'+i,type:'text',primary:false})),sources:[{id:'db',name:'test'}]});
const empty=()=>({identity:'',points:{},columns:{}});
function assertNoOverlap(groups,layout){
 for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
  const a=layout.points[schemaLayoutId(groups[i])],b=layout.points[schemaLayoutId(groups[j])];
  const ah=54+groups[i].columns.length*26,bh=54+groups[j].columns.length*26;
  assert.ok(a.x+290<=b.x||b.x+290<=a.x||a.y+ah<=b.y||b.y+bh<=a.y,`${groups[i].name} overlaps ${groups[j].name}`);
 }
}
test('large schemas with mixed card heights do not overlap',()=>{
 const groups=Array.from({length:60},(_,i)=>table('table_'+i,(i*7)%45+1));
 assertNoOverlap(groups,extendSchemaLayout(empty(),groups,{}));
});
test('schema changes reflow automatic cards and preserve manual positions',()=>{
 const groups=[table('one',2),table('two',2),table('three',2),table('four',2)];
 const original=extendSchemaLayout(empty(),groups,{});
 const grown=[table('one',50),...groups.slice(1)];
 assert.notEqual(schemaLayoutIdentity(groups),schemaLayoutIdentity(grown));
 const updated=extendSchemaLayout(original,grown,{});assertNoOverlap(grown,updated);
 const id=schemaLayoutId(grown[0]),manual={[id]:{x:600,y:30}};
 const arranged=extendSchemaLayout(updated,grown,manual);
 assert.deepEqual(arranged.points[id],manual[id]);assertNoOverlap(grown,arranged);
 assert.deepEqual(extendSchemaLayout(arranged,grown,manual).points,arranged.points);
});
test('crossing bridges ignore endpoints and shared or parallel paths',()=>{
 const line=(a,b)=>[{...a,distance:0},{...b,distance:Math.hypot(a.x-b.x,a.y-b.y)}];
 const a=line({x:0,y:100},{x:200,y:100}),b=line({x:100,y:0},{x:100,y:200});
 assert.deepEqual(findLineCrossings([a,b]),[{line:1,distance:100}]);
 assert.deepEqual(findLineCrossings([a,a]),[]);
 assert.deepEqual(findLineCrossings([a,line({x:0,y:100},{x:0,y:300})]),[]);
});
test('bridge decoration respects the comparison budget on dense graphs',()=>{
 const lines=Array.from({length:100},(_,i)=>[{x:0,y:i,distance:0},{x:300,y:300-i,distance:425}]);
 assert.deepEqual(findLineCrossings(lines,44,0),[]);
 for(const jump of findLineCrossings(lines,44,100)){assert.ok(jump.line>=0&&jump.line<lines.length);assert.ok(Number.isFinite(jump.distance))}
});
