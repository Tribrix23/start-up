"use client";

import {useLayoutEffect,useRef,type ReactNode} from "react";
import styles from "./workspace-data.module.css";

export default function RecordsDisclosure({id,open,children}:{id:string;open:boolean;children:ReactNode}) {
  const panel=useRef<HTMLDivElement>(null);
  const content=useRef<HTMLDivElement>(null);

  useLayoutEffect(()=>{
    const element=panel.current,inner=content.current;
    if(!element||!inner)return;
    let frame=0;
    const container=element.parentElement;
    const measure=()=>{
      const toolbar=element.previousElementSibling;
      const footer=container?.querySelector<HTMLElement>(":scope > footer");
      const available=window.matchMedia("(max-width: 760px)").matches?window.innerHeight*.7:container?Math.max(0,container.clientHeight-(toolbar?.getBoundingClientRect().height??0)-(footer?.offsetHeight??0)):inner.offsetHeight;
      element.style.height=(open?Math.min(inner.offsetHeight,available):0)+"px";
    };
    measure();
    const observer=new ResizeObserver(()=>{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(measure);
    });
    observer.observe(inner);
    if(container)observer.observe(container);
    window.addEventListener("resize",measure);
    return()=>{observer.disconnect();cancelAnimationFrame(frame);window.removeEventListener("resize",measure)};
  },[open]);

  return <div ref={panel} id={id} className={styles.recordsDisclosure} data-open={open} inert={!open} aria-hidden={!open}>
    <div ref={content} className={styles.recordsContent}>{children}</div>
  </div>;
}
