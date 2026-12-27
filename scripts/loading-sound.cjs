const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const window=new EventTarget(),document=new EventTarget(),frames=new Map(),instances=[];
document.hidden=false;
let enabled=true,now=0,next=0,blocked=true;
class Audio{
 paused=true;volume=0;currentTime=0;plays=0;
 constructor(src){this.src=src;instances.push(this)}
 play(){this.plays++;if(blocked)return Promise.reject(Error('NotAllowedError'));this.paused=false;return Promise.resolve()}
 pause(){this.paused=true}
}
const moduleState={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/notifications/loading-sound.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
 module:moduleState,exports:moduleState.exports,require:()=>({notificationSoundEnabled:()=>enabled,notificationSoundPreferenceEvent:'preference'}),
 window,document,Audio,performance:{now:()=>now},requestAnimationFrame:fn=>{frames.set(++next,fn);return next},cancelAnimationFrame:id=>frames.delete(id),
});
const acquire=moduleState.exports.acquireLoadingSound,flush=()=>new Promise(resolve=>setImmediate(resolve));
function tick(){now+=250;const callbacks=[...frames.values()];frames.clear();callbacks.forEach(fn=>fn(now));}
(async()=>{
 const release=acquire();await flush();assert.equal(instances[0].paused,true);
 blocked=false;window.dispatchEvent(new Event('pointerdown'));await flush();tick();
 const audio=instances[0];assert.equal(audio.volume,0.12);assert.equal(audio.loop,true);
 const releaseNested=acquire();assert.equal(instances.length,1);
 release();tick();assert.equal(audio.paused,false);
 document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));assert.equal(audio.paused,true);
 document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));await flush();tick();assert.equal(audio.paused,false);
 enabled=false;window.dispatchEvent(new Event('preference'));assert.equal(audio.paused,true);
 enabled=true;window.dispatchEvent(new Event('preference'));await flush();tick();assert.equal(audio.volume,0.12);
 releaseNested();assert.equal(audio.paused,false);tick();assert.equal(audio.paused,true);assert.equal(audio.currentTime,0);
 const plays=audio.plays;window.dispatchEvent(new Event('pointerdown'));assert.equal(audio.plays,plays);
 const stop=acquire();await flush();tick();assert.equal(instances.length,2);stop();tick();
 const strictCleanup=acquire();await flush();strictCleanup();const strictRestart=acquire();await flush();tick();
 assert.equal(instances.at(-1).paused,false);strictRestart();tick();assert.equal(instances.at(-1).paused,true);
 console.log('PASS autoplay rejection, gesture retry, shared loop, volume fades, visibility, mute, cleanup and immediate remount');
})().catch(error=>{console.error(error);process.exitCode=1});
