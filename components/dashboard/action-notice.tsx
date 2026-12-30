"use client";
import {useEffect,useId,useRef} from "react";
import {Toaster} from "sonner";
import {toast} from "@/lib/notifications/toast";
import styles from "./action-notice.module.css";

export type NoticeAction={label:string;onClick:()=>void};
/** A nonmodal top-layer host keeps notifications above native form dialogs. */
export default function ActionNotice({message,sequence=0,title="Could not save column",tone="error",action}:{message:string;sequence?:number;title?:string;tone?:"error"|"success";action?:NoticeAction}){
 const host=useRef<HTMLDivElement>(null),id=useId();
 useEffect(()=>{
  const element=host.current;if(!element)return;
  // Sonner retains the toast during its exit transition. Keep the top-layer
  // host visible until that toast is actually removed, including on timeout.
  const observer=new MutationObserver(()=>{
   if(!element.querySelector('[data-sonner-toast]'))element.hidePopover();
  });
  observer.observe(element,{childList:true,subtree:true});
  return ()=>observer.disconnect();
 },[]);
 useEffect(()=>{
  if(!message)return;
  host.current?.showPopover();
  const description=action?<>{message}<button type="button" className={styles.action} onClick={action.onClick}>{action.label}</button></>:message;
  toast[tone](title,{id,toasterId:id,description,duration:action?15000:tone==="success"?5000:8000});
  return ()=>{toast.dismiss(id)};
 },[message,title,id,sequence,tone,action]);
 return <div ref={host} popover="manual" className={styles.host} onClickCapture={event=>{
  // Sonner's close button has no type; inside a form its default is submit.
  if((event.target as Element).closest('[data-close-button]'))event.preventDefault();
 }}><Toaster id={id} position="top-right" closeButton visibleToasts={1} swipeDirections={[]} toastOptions={{unstyled:true,classNames:{toast:styles.notice,title:styles.title,description:styles.description,closeButton:styles.close}}}/></div>;
}
