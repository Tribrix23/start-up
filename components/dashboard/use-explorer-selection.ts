"use client";
import {useCallback,useSyncExternalStore} from "react";
const memory=new Map<string,string>();
const event="pollybase-explorer-selection";
export default function useExplorerSelection(key:string,fallback:string[]=[],deduplicate=true){
 const subscribe=useCallback((notify:()=>void)=>{
  window.addEventListener("storage",notify);window.addEventListener(event,notify);
  return ()=>{window.removeEventListener("storage",notify);window.removeEventListener(event,notify)};
 },[]);
 const read=useCallback(()=>{try{return localStorage.getItem(key)??memory.get(key)??null}catch{return memory.get(key)??null}},[key]);
 const raw=useSyncExternalStore(subscribe,read,()=>null);
 const ready=useSyncExternalStore(subscribe,()=>true,()=>false);
 let selected=fallback;
 try{const parsed=raw?JSON.parse(raw):null;if(Array.isArray(parsed)&&parsed.every(id=>typeof id==="string"))selected=parsed}catch{}
 const write=useCallback((ids:string[])=>{
  const raw=JSON.stringify(deduplicate?[...new Set(ids)]:ids);memory.set(key,raw);
  try{localStorage.setItem(key,raw)}catch{}
  window.dispatchEvent(new Event(event));
 },[key,deduplicate]);
 return [selected,write,ready] as const;
}
