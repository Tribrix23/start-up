"use client";

import { type ReactNode, useId, useRef, useState, useSyncExternalStore } from "react";
import { DockChoices } from "./workspace-dock";
import styles from "./workspace-policies.module.css";

const urlEvent = "pollybase:workspace-tab";
function subscribeURL(notify:()=>void) {
  window.addEventListener("popstate",notify);
  window.addEventListener(urlEvent,notify);
  return ()=>{window.removeEventListener("popstate",notify);window.removeEventListener(urlEvent,notify)};
}
export default function WorkspaceTabs({ label, items, urlKey, dock = false }: { dock?: boolean; label: string; urlKey?:string; items: { id: string; label: string; content: ReactNode; className?: string }[] }) {
  const [local, setLocal] = useState(0);
  const option=useSyncExternalStore(subscribeURL,()=>urlKey?new URLSearchParams(window.location.search).get(urlKey)??"":"",()=>"");
  const selected=urlKey?Math.max(0,items.findIndex(item=>item.id===option)):local;
  function setSelected(index:number){
    if(!urlKey){setLocal(index);return;}
    const url=new URL(window.location.href);
    url.searchParams.set(urlKey,items[index].id);
    window.history.pushState(null,"",url);
    window.dispatchEvent(new Event(urlEvent));
  }
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  return <>
    {dock && <DockChoices items={items} selected={selected} onSelect={setSelected} />}
    <div data-docked={dock} className={styles.tabs} role="tablist" aria-label={label}>
      {items.map((item, index) => <button key={item.id} type="button" role="tab" id={`${id}-tab-${item.id}`} aria-selected={selected === index} aria-controls={`${id}-panel-${item.id}`} tabIndex={selected === index ? 0 : -1} ref={node => { tabs.current[index] = node; }} onClick={() => setSelected(index)} onKeyDown={event => {
        let next = index;
        if (event.key === "ArrowRight") next = (index + 1) % items.length;
        else if (event.key === "ArrowLeft") next = (index + items.length - 1) % items.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = items.length - 1;
        else return;
        event.preventDefault(); setSelected(next); tabs.current[next]?.focus();
      }}>{item.label}</button>)}
    </div>
    {items.map((item, index) => <section key={item.id} role="tabpanel" id={`${id}-panel-${item.id}`} aria-labelledby={`${id}-tab-${item.id}`} tabIndex={0} hidden={selected !== index} className={`${styles.panel} ${item.className ?? ""}`}>{item.content}</section>)}
  </>;
}
