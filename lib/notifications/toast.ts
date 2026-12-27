"use client";
import {toast as visualToast} from "sonner";
import {announceNotificationSound} from "./sound";

const audibleMethods=new Set(["success","error","warning","info","loading","message","custom"]);
// Keep Sonner's IDs, return values, toaster routing and dismissal behavior.
export const toast:typeof visualToast=new Proxy(visualToast,{
 apply(target,thisArg,args){
  const id=Reflect.apply(target,thisArg,args);
  announceNotificationSound(id,"normal");
  return id;
 },
 get(target,property,receiver){
  const method=Reflect.get(target,property,receiver);
  if(typeof property!=="string"||!audibleMethods.has(property)||typeof method!=="function")return method;
  return (...args:unknown[])=>{
   const id=Reflect.apply(method,target,args);
   announceNotificationSound(id,property);
   return id;
  };
 },
});
