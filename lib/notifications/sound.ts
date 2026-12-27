export const notificationSoundEvent="pollybase:notification-sound";
export const notificationSoundPreferenceEvent="pollybase:notification-sound-preference";
const preferenceKey="pollybase:notification-sounds";

export function notificationSoundEnabled(){
 if(typeof window==="undefined")return true;
 try{return window.localStorage.getItem(preferenceKey)!=="off"}catch{return true}
}
export function setNotificationSoundEnabled(enabled:boolean){
 try{window.localStorage.setItem(preferenceKey,enabled?"on":"off")}catch{/* Session playback still follows the change. */}
 window.dispatchEvent(new CustomEvent(notificationSoundPreferenceEvent,{detail:enabled}));
}
export function announceNotificationSound(id:unknown,type:string){
 if(typeof window!=="undefined"&&(typeof id==="string"||typeof id==="number")){
  window.dispatchEvent(new CustomEvent(notificationSoundEvent,{detail:{id,type}}));
 }
}

// One sound player for every toast host, including native dialog popovers.
export function installNotificationSounds(){
 const audio=new Audio("/sounds/notification.mp3?v=smooth-digital-1");
 audio.preload="auto";
 let enabled=notificationSoundEnabled(),ready=false,unlocking=false,disposed=false;
 let lastPlayed=-Infinity,version=0;
 const states=new Map<string|number,string>();
 function unlock(){
  if(ready||!enabled||document.visibilityState==="hidden")return;
  ready=true;unlocking=true;
  const current=++version;
  audio.volume=0;
  void audio.play().then(()=>{
   if(disposed||current!==version)return;
   audio.pause();audio.currentTime=0;audio.volume=0.22;unlocking=false;
  }).catch(()=>{if(!disposed&&current===version){ready=false;unlocking=false}});
 }
 function notification(event:Event){
  const {id,type}=((event as CustomEvent).detail??{}) as {id?:string|number;type?:string};
  if(id===undefined||!type)return;
  const previous=states.get(id);
  states.delete(id);states.set(id,type);
  if(states.size>256)states.delete(states.keys().next().value!);
  if(type==="loading"&&previous==="loading")return;
  const now=performance.now();
  if(!ready||!enabled||disposed||document.visibilityState==="hidden"||now-lastPlayed<700||(!audio.paused&&!unlocking))return;
  lastPlayed=now;version++;unlocking=false;
  audio.pause();audio.currentTime=0;audio.volume=0.22;
  void audio.play().catch(()=>{/* Playback permission never blocks the notification. */});
 }
 function preference(event:Event){
  enabled=typeof (event as CustomEvent).detail==="boolean"?(event as CustomEvent<boolean>).detail:notificationSoundEnabled();
  if(!enabled){version++;audio.pause();unlocking=false}
 }
 window.addEventListener("pointerdown",unlock,true);
 window.addEventListener("keydown",unlock,true);
 window.addEventListener(notificationSoundEvent,notification);
 window.addEventListener(notificationSoundPreferenceEvent,preference);
 window.addEventListener("storage",preference);
 return ()=>{
  disposed=true;version++;audio.pause();
  window.removeEventListener("pointerdown",unlock,true);
  window.removeEventListener("keydown",unlock,true);
  window.removeEventListener(notificationSoundEvent,notification);
  window.removeEventListener(notificationSoundPreferenceEvent,preference);
  window.removeEventListener("storage",preference);
 };
}
