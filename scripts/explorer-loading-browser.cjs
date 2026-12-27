// Exercises the real placeholder component in an isolated headless Edge profile.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process'),ts=require('typescript');
const webpack=require('next/dist/compiled/webpack/webpack');
const root=path.resolve('.next/explorer-loading-check');
fs.mkdirSync(root,{recursive:true});
const source=fs.readFileSync('components/dashboard/database-loading-item.tsx','utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
fs.writeFileSync(path.join(root,'component.js'),compiled.replace('require("./workspace-data.module.css")','({default:{databasePending:"placeholder",tablePending:"bones"}})').replace('({default:{databasePending:"placeholder",tablePending:"bones"}})','({__esModule:true,default:{databasePending:"placeholder",tablePending:"bones"}})'));
fs.writeFileSync(path.join(root,'entry.js'),`
const React=require('react'),{createRoot}=require('react-dom/client');
const Item=require('./component').default;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function run(){
 const host=document.getElementById('root'),root=createRoot(host);
 const show=values=>root.render(React.createElement(React.Fragment,null,...values.map((loading,i)=>React.createElement(Item,{loading,key:i}))));
 const count=()=>host.querySelectorAll('.placeholder').length;
 show([true,true,true]);await sleep(100);
 if(count()!==3)throw Error('Initial placeholders missing: '+host.innerHTML);
 show([false,true,false]);await sleep(400);
 if(count()!==1||host.querySelector('[data-loading="false"]'))throw Error('Completed placeholders remained: '+host.innerHTML);
 show([false,false,false]);await sleep(400);
 if(count()!==0)throw Error('Fully loaded catalog retained placeholders');
 show([true,false,false]);await sleep(100);
 if(count()!==1)throw Error('Refresh did not show pending work');
 show([false,false,false]);await sleep(400);
 if(count()!==0)throw Error('Refresh left a stale placeholder');
 document.body.dataset.result='passed';
}
run().catch(e=>{document.body.dataset.result='failed';document.getElementById('result').textContent=String(e)});
`);
(async()=>{
 await new Promise((resolve,reject)=>webpack.webpack({mode:'development',devtool:false,target:'web',entry:path.join(root,'entry.js'),output:{path:root,filename:'bundle.js'}},(err,stats)=>err?reject(err):stats.hasErrors()?reject(Error(stats.toString({all:false,errors:true}))):resolve()));
 const server=http.createServer((req,res)=>{
  res.setHeader('Content-Type',req.url==='/bundle.js'?'application/javascript':'text/html');
  res.end(req.url==='/bundle.js'?fs.readFileSync(path.join(root,'bundle.js')):'<!doctype html><div id="root"></div><pre id="result"></pre><script src="/bundle.js"></script>');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  for(const reduced of [false]){
   const profile=fs.mkdtempSync(path.join(root,'profile-'));
   const args=['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-extensions','--disable-background-networking','--no-proxy-server','--user-data-dir='+profile,'--dump-dom','--virtual-time-budget=3500',...(reduced?['--force-prefers-reduced-motion=reduce']:[]),'http://127.0.0.1:'+server.address().port];
   const output=await new Promise((resolve,reject)=>{
    const child=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',args,{windowsHide:true,stdio:['ignore','pipe','pipe']});
    let stdout='',stderr='';child.stdout.on('data',c=>stdout+=c);child.stderr.on('data',c=>stderr+=c);
    const timer=setTimeout(()=>{child.kill();reject(Error('Headless browser timed out'))},30000);
    child.on('error',reject);child.on('close',code=>{clearTimeout(timer);code===0?resolve(stdout):reject(Error('Browser failed '+code+' '+stderr.slice(-600)))});
   });
   if(!output.includes('data-result="passed"'))throw Error('Browser check failed: '+output.slice(-1600));
   console.log('PASS partial load, completed load and refresh remove skeleton elements'+(reduced?' with reduced motion':''));
  }
 }finally{server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
