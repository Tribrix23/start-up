import {notificationSoundEnabled,notificationSoundPreferenceEvent} from './sound';

let users=0;
let player:ReturnType<typeof createPlayer>|undefined;

// Nested loading boundaries share one loop instead of playing over each other.
export function acquireLoadingSound(){
 users++;
 player??=createPlayer();
 player.start();
 let released=false;
 return ()=>{
  if(released)return;
  released=true;
  if(--users===0)player?.stop();
 };
}

function createPlayer(){
 const audio=new Audio('/sounds/loading.mp3?v=calm-waves-1');
 audio.loop=true;audio.preload='none';audio.volume=0;
 let enabled=notificationSoundEnabled(),active=false,pending=false,version=0,frame=0;
 function fade(target:number,done?:()=>void){
  cancelAnimationFrame(frame);
  const initial=audio.volume,started=performance.now();
  function tick(now:number){
   const progress=Math.min(1,(now-started)/240);
   audio.volume=initial+(target-initial)*progress;
   if(progress<1)frame=requestAnimationFrame(tick);else done?.();
  }
  frame=requestAnimationFrame(tick);
 }
 function silence(){
  version++;pending=false;cancelAnimationFrame(frame);
  audio.pause();audio.volume=0;
 }
 function play(){
  if(!active||!enabled||document.hidden||pending||!audio.paused)return;
  pending=true;
  const attempt=++version;
  void audio.play().then(()=>{
   if(attempt!==version)return;
   pending=false;
   if(!active||!enabled||document.hidden){silence();return;}
   fade(0.12);
  }).catch(()=>{if(attempt===version)pending=false;});
 }
 function preference(event:Event){
  enabled=typeof (event as CustomEvent).detail==='boolean'?(event as CustomEvent<boolean>).detail:notificationSoundEnabled();
  if(enabled)play();else silence();
 }
 function visibility(){if(document.hidden)silence();else play();}
 function listen(add:boolean){
  const method=add?'addEventListener':'removeEventListener';
  window[method]('pointerdown',play,true);
  window[method]('keydown',play,true);
  window[method](notificationSoundPreferenceEvent,preference);
  window[method]('storage',preference);
  document[method]('visibilitychange',visibility);
 }
 return {
  start(){
   if(active)return;
   active=true;enabled=notificationSoundEnabled();
   cancelAnimationFrame(frame);listen(true);play();
   if(!audio.paused&&!pending)fade(0.12);
  },
  stop(){
   active=false;listen(false);
   fade(0,()=>{
    if(active)return;
    silence();audio.currentTime=0;
    if(player===this)player=undefined;
   });
  },
 };
}
