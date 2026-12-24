const assert=require('assert/strict'),fs=require('fs'),ts=require('typescript'),Module=require('module');
const compiled=ts.transpileModule(fs.readFileSync('lib/clusters/explorer-request.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod=new Module('explorer-request-test',module);mod._compile(compiled,'explorer-request-test.js');
const {readExplorer}=mod.exports,original=global.fetch;
(async()=>{
 let active=0,maximum=0,calls=0;
 global.fetch=async()=>{
  calls++;active++;maximum=Math.max(maximum,active);
  await new Promise(resolve=>setTimeout(resolve,15));active--;
  return Response.json({tables:[]});
 };
 await Promise.all(Array.from({length:4},(_,i)=>readExplorer('cluster','db'+i,{},new AbortController().signal)));
 assert.equal(calls,4);assert.equal(maximum,1);
 maximum=0;
 await Promise.all(['one','two'].map(cluster=>readExplorer(cluster,'db',{},new AbortController().signal)));
 assert.equal(maximum,2);
 calls=0;
 global.fetch=async()=>++calls===1?Response.json({error:'Busy'},{status:429,headers:{'retry-after':'1'}}):Response.json({ready:true});
 assert.deepEqual(await readExplorer('retry','db',{},new AbortController().signal),{ready:true});assert.equal(calls,2);
 calls=0;global.fetch=async()=>{calls++;return Response.json({error:'Forbidden'},{status:403});};
 await assert.rejects(readExplorer('deny','db',{},new AbortController().signal),/Forbidden/);assert.equal(calls,1);
 const abort=new AbortController();abort.abort();
 await assert.rejects(readExplorer('abort','db',{},abort.signal));assert.equal(calls,1);
 console.log('PASS Explorer serializes cluster reads, keeps clusters independent, retries busy reads, and preserves permission errors and cancellation');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>global.fetch=original);
