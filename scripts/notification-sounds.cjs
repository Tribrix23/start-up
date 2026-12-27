const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
function load(file,imports,globals){
 const module={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{module,exports:module.exports,require:name=>{if(name in imports)return imports[name];throw Error(name)},...globals},{filename:file});
 return module.exports;
}
const window=new EventTarget(),document={visibilityState:'visible'},storage=new Map(),plays=[],instances=[];
window.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)};
let now=1000,rejectPlayback=false;
class Audio{
 paused=true;currentTime=0;volume=1;
 constructor(src){this.src=src;instances.push(this)}
 play(){plays.push({src:this.src,volume:this.volume});this.paused=false;return rejectPlayback?Promise.reject(Error('NotAllowedError')):Promise.resolve()}
 pause(){this.paused=true}
}
const sound=load('lib/notifications/sound.ts',{}, {window,document,Audio,CustomEvent,performance:{now:()=>now}});
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const finish=()=>instances.at(-1).paused=true;
const audible=()=>plays.filter(play=>play.volume>0).length;
(async()=>{
 const stop=sound.installNotificationSounds();
 sound.announceNotificationSound('before-gesture','success');
 assert.equal(plays.length,0);
 window.dispatchEvent(new Event('pointerdown'));await flush();
 assert.equal(plays[0].volume,0);
 sound.announceNotificationSound('saved','success');await flush();assert.equal(audible(),1);
 now+=100;sound.announceNotificationSound('another','error');assert.equal(audible(),1);
 now+=1000;sound.announceNotificationSound('overlap','info');assert.equal(audible(),1);
 finish();sound.announceNotificationSound('job','loading');assert.equal(audible(),2);
 finish();now+=1000;sound.announceNotificationSound('job','loading');assert.equal(audible(),2);
 sound.announceNotificationSound('job','success');assert.equal(audible(),3);
 finish();now+=1000;document.visibilityState='hidden';sound.announceNotificationSound('hidden','error');assert.equal(audible(),3);
 document.visibilityState='visible';sound.setNotificationSoundEnabled(false);sound.announceNotificationSound('muted','success');assert.equal(audible(),3);assert.equal(sound.notificationSoundEnabled(),false);
 sound.setNotificationSoundEnabled(true);sound.announceNotificationSound('enabled','success');assert.equal(audible(),4);
 stop();finish();now+=1000;sound.announceNotificationSound('after-cleanup','success');assert.equal(audible(),4);
 rejectPlayback=true;
 const stopBlocked=sound.installNotificationSounds();
 window.dispatchEvent(new Event('keydown'));await flush();
 sound.announceNotificationSound('blocked','success');assert.equal(audible(),4);
 rejectPlayback=false;window.dispatchEvent(new Event('pointerdown'));await flush();
 sound.announceNotificationSound('unblocked','success');assert.equal(audible(),5);
 stopBlocked();
 let eventCount=0;window.addEventListener(sound.notificationSoundEvent,()=>eventCount++);
 const methods={success:()=>12,error:()=>13,loading:()=>14,dismiss:()=>15};
 const original=Object.assign(()=>11,methods);
 const {toast}=load('lib/notifications/toast.ts',{'sonner':{toast:original},'./sound':sound},{});
 assert.equal(toast('message'),11);assert.equal(toast.success('saved'),12);assert.equal(toast.error('failed'),13);assert.equal(toast.loading('working'),14);assert.equal(toast.dismiss(),15);
 assert.equal(eventCount,4);
 // Every current toast call site must use the same sound-aware facade.
 for(const file of fs.readdirSync('components/dashboard').filter(name=>name.endsWith('.tsx'))){
  const source=fs.readFileSync('components/dashboard/'+file,'utf8');
  assert.ok(!/import\s*\{[^}]*\btoast\b[^}]*\}\s*from\s*['"]sonner['"]/.test(source),file);
 }
 console.log('PASS gesture gating, quiet volume, throttling, no overlap, progress deduplication, completion sounds, mute, hidden tabs, cleanup, autoplay rejection and toast routing');
})().catch(e=>{console.error(e);process.exitCode=1});
