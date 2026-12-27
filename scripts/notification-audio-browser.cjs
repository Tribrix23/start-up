const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{spawn}=require('node:child_process');
const root=path.resolve('.next/notification-audio-check');fs.mkdirSync(root,{recursive:true});
const html=`<!doctype html><html><body><pre id="result">Checking audio</pre><script>
(async()=>{
 const response=await fetch('/sounds/notification.mp3');
 if(!response.ok)throw Error('Sound file missing');
 const context=new OfflineAudioContext(1,44100,44100);
 const audio=await context.decodeAudioData(await response.arrayBuffer());
 if(audio.duration<0.2||audio.duration>2)throw Error('Unexpected notification duration '+audio.duration);
 let peak=0;
 for(let channel=0;channel<audio.numberOfChannels;channel++){
  for(const sample of audio.getChannelData(channel))peak=Math.max(peak,Math.abs(sample));
 }
 if(peak<0.001||peak>1)throw Error('Invalid sound level '+peak);
 document.getElementById('result').textContent=JSON.stringify({duration:audio.duration,channels:audio.numberOfChannels,peak});
 await fetch('/result',{method:'POST',body:JSON.stringify({passed:true,duration:audio.duration,channels:audio.numberOfChannels,peak})});
})().catch(error=>fetch('/result',{method:'POST',body:JSON.stringify({passed:false,error:String(error)})}));
</script></body></html>`;
let complete;
const result=new Promise(resolve=>{complete=resolve});
const server=http.createServer((req,res)=>{
 if(req.url==='/result'){
  let body='';req.on('data',chunk=>body+=chunk);
  req.on('end',()=>{complete(JSON.parse(body));res.end('OK')});return;
 }
 if(req.url==='/sounds/notification.mp3'){res.setHeader('Content-Type','audio/mpeg');res.end(fs.readFileSync('public/sounds/notification.mp3'))}
 else {res.setHeader('Content-Type','text/html');res.end(html)}
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const profile=fs.mkdtempSync(path.join(root,'profile-'));
  const output=await new Promise((resolve,reject)=>{
   const child=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking','--disable-extensions','--no-proxy-server','--user-data-dir='+profile,'http://127.0.0.1:'+server.address().port],{windowsHide:true,stdio:['ignore','ignore','pipe']});
   child.stderr.resume();
   const timer=setTimeout(()=>{child.kill();reject(Error('Audio browser check timed out'))},45000);
   child.on('error',reject);
   result.then(data=>{clearTimeout(timer);child.kill();child.stderr.destroy();child.unref();resolve(data)});
   child.on('close',code=>{clearTimeout(timer);reject(Error('Browser exited '+code))});
  });
  if(!output.passed)throw Error(output.error);
  console.log('PASS browser decoded notification MP3',JSON.stringify(output));
 }finally{server.closeAllConnections();server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
