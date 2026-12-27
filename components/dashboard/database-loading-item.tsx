"use client";
import {useEffect,useState} from "react";
import styles from "./workspace-data.module.css";

export default function DatabaseLoadingItem({loading}:{loading:boolean}){
  const [dismissed,setDismissed]=useState(false);
  useEffect(()=>{
    if(loading)return;
    // Remove even when reduced motion or a background tab prevents transitionend.
    const timer=setTimeout(()=>setDismissed(true),240);
    return ()=>clearTimeout(timer);
  },[loading]);
  if(!loading&&dismissed)return null;
  return <div className={styles.databasePending} data-loading={loading} aria-hidden="true">
    <div><div className={styles.tablePending}>
      <i/><span><i/><i/></span>
    </div></div>
  </div>;
}
