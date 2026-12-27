const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function load(file,imports={}){
 const module={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 vm.runInNewContext(code,{module,exports:module.exports,require:name=>name==='react/jsx-runtime'?require(name):imports[name]??(()=>{throw Error(name)})(),URL,Response},{filename:file});
 return module.exports;
}
(async()=>{
 const config=load('lib/dashboard/cluster-config.ts');
 const a={id:'aaaaaaaa-1111-4222-8333-aaaaaaaaaaaa',name:'Original'},b={id:'bbbbbbbb-1111-4222-8333-bbbbbbbbbbbb',name:'New cluster'};
 const collision={id:'cccccccc-1111-4222-8333-cccccccccccc',name:b.id};
 assert.equal(config.resolveCluster([collision,a,b],b.id),b);
 assert.equal(config.resolveCluster([a,b],'Original'),a);
 assert.equal(config.resolveCluster([{...a,name:'Renamed'},b],a.id).id,a.id);
 let clusters=[a,b],checkedOwner='';
 const page=load('app/dashboard/[userId]/[clusterId]/workspace/page.tsx',{
  'next/navigation':{notFound:()=>{throw Error('NOT_FOUND')},redirect:()=>{throw Error('DENIED')}},
  '@/lib/auth/dashboard-access':{requireDashboardUser:async owner=>{checkedOwner=owner;if(owner!=='owner')throw Error('DENIED')}},
  '@/lib/clusters/service':{listClusters:async()=>clusters},
  '@/components/dashboard/cluster-workspace':{default:()=>null},
  '@/lib/dashboard/cluster-config':config,
 }).default;
 const open=clusterId=>page({params:Promise.resolve({userId:'owner',clusterId})});
 const first=await open('Original'),second=await open(b.id);
 assert.notEqual(first.key,second.key);
 assert.equal(second.props.clusterUUID,b.id);
 assert.equal(second.props.clusterId,b.id);
 assert.equal(checkedOwner,'owner');
 clusters=[{...a,name:'Renamed'},b];
 assert.equal((await open(a.id)).props.clusterUUID,a.id);
 await assert.rejects(open('Missing'),/DENIED/);
 await assert.rejects(page({params:Promise.resolve({userId:'someone-else',clusterId:b.id})}),/DENIED/);
 console.log('PASS stable IDs, name collision resolution, rename navigation, distinct workspace reset keys and owner checks');
})().catch(e=>{console.error(e);process.exitCode=1});
