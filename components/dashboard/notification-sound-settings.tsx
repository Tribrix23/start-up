"use client";
import {useSyncExternalStore} from "react";
import {notificationSoundEnabled,setNotificationSoundEnabled,notificationSoundPreferenceEvent,announceNotificationSound} from "@/lib/notifications/sound";
import styles from "./account-settings.module.css";

function subscribe(change:()=>void){
 window.addEventListener(notificationSoundPreferenceEvent,change);
 window.addEventListener("storage",change);
 return ()=>{window.removeEventListener(notificationSoundPreferenceEvent,change);window.removeEventListener("storage",change)};
}
export default function NotificationSoundSettings(){
 const enabled=useSyncExternalStore(subscribe,notificationSoundEnabled,()=>true);
 return <section className={styles.section} aria-labelledby="notification-sounds-heading">
  <h2 id="notification-sounds-heading" className={styles.sectionTitle}>Notification sounds</h2>
  <div className={styles.card}><div className={styles.cardRow}>
   <div className={styles.fieldMeta}><span className={styles.fieldLabel}>Play a sound for messages</span>
    <span className={styles.fieldHint}>Quiet notification feedback and loading-screen ambience in this browser. Repeated progress updates stay silent.</span>
   </div>
   <button type="button" className={styles.secondaryBtn} disabled={!enabled} onClick={()=>announceNotificationSound("sound-preview","info")}>Test sound</button>
   <button type="button" role="switch" aria-label="Notification sounds" aria-checked={enabled} className={styles.switch} onClick={()=>setNotificationSoundEnabled(!enabled)}><span className={styles.switchThumb}/></button>
  </div></div>
 </section>;
}
