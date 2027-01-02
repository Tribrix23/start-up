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
    const measure=()=>{element.style.height=(open?inner.offsetHeight:0)+"px"};
    measure();
    const observer=new ResizeObserver(()=>{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(measure);
    });
    observer.observe(inner);
    return()=>{observer.disconnect();cancelAnimationFrame(frame)};
  },[open]);

  return <div ref={panel} id={id} className={styles.recordsDisclosure} data-open={open} inert={!open} aria-hidden={!open}>
    <div ref={content} className={styles.recordsContent}>{children}</div>
  </div>;
}
