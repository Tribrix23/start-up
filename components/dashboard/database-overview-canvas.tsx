"use client";

import { useRef, useState, type PointerEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { DotsSix } from "@phosphor-icons/react";
import { databaseProviderLabels, formatDatabaseBytes, type RegisteredDatabase } from "@/lib/clusters/database-overview";
import DatabaseProviderIcon from "./database-provider-icon";
import styles from "./connected-overview.module.css";

type Point={x:number;y:number};
const clamp=(value:number,limit:number)=>Math.min(limit,Math.max(0,value));

export default function DatabaseOverviewCanvas({databases,databasesHref}:{databases:RegisteredDatabase[];databasesHref:string}) {
  const bounds=useRef<HTMLDivElement>(null);
  const drag=useRef<{id:string;pointer:number;startX:number;startY:number;point:Point;width:number;height:number}|null>(null);
  const [positions,setPositions]=useState<Record<string,Point>>({});
  const [dragging,setDragging]=useState("");
  function pointFor(id:string,index:number):Point{return positions[id]??{x:24+(index%2)*304,y:24+Math.floor(index/2)*128};}
  function start(event:PointerEvent<HTMLElement>,database:RegisteredDatabase,index:number){
    if(!event.isPrimary||event.button!==0||(event.target as HTMLElement).closest('a'))return;
    const area=bounds.current?.getBoundingClientRect(),card=event.currentTarget.getBoundingClientRect();
    if(!area)return;
    event.preventDefault();event.currentTarget.focus({preventScroll:true});event.currentTarget.setPointerCapture(event.pointerId);
    drag.current={id:database.id,pointer:event.pointerId,startX:event.clientX,startY:event.clientY,point:pointFor(database.id,index),width:Math.max(1,area.width-card.width),height:Math.max(1,area.height-card.height)};
    setDragging(database.id);
  }
  function move(event:PointerEvent<HTMLElement>){
    const current=drag.current;if(!current||current.pointer!==event.pointerId)return;
    const point={x:clamp(current.point.x+event.clientX-current.startX,current.width),y:clamp(current.point.y+event.clientY-current.startY,current.height)};
    setPositions(previous=>({...previous,[current.id]:point}));
  }
  function finish(event:PointerEvent<HTMLElement>){
    if(drag.current?.pointer!==event.pointerId)return;
    drag.current=null;setDragging("");
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function keyboard(event:KeyboardEvent<HTMLElement>,database:RegisteredDatabase,index:number){
    if((event.target as HTMLElement).closest('a'))return;
    const point={...pointFor(database.id,index)},distance=event.shiftKey?40:12;
    const width=Math.max(0,(bounds.current?.clientWidth??960)-event.currentTarget.offsetWidth),height=Math.max(0,(bounds.current?.clientHeight??560)-event.currentTarget.offsetHeight);
    if(event.key==='ArrowLeft')point.x=clamp(point.x-distance,width);
    else if(event.key==='ArrowRight')point.x=clamp(point.x+distance,width);
    else if(event.key==='ArrowUp')point.y=clamp(point.y-distance,height);
    else if(event.key==='ArrowDown')point.y=clamp(point.y+distance,height);
    else if(event.key==='Home'){point.x=24+(index%2)*304;point.y=24+Math.floor(index/2)*128;}
    else return;
    event.preventDefault();setPositions(previous=>({...previous,[database.id]:{...point}}));
  }
  return <div className={styles.databaseCanvas} role="region" tabIndex={0} aria-label="Scrollable database canvas">
    <p className={styles.canvasHint} id="database-card-instructions">Drag a card to move it. With a card focused, use arrow keys to move it or Home to reset its position.</p>
    <div ref={bounds} className={styles.canvasBounds} style={{height:Math.max(560,Math.ceil(databases.length/2)*128+48)}}>{databases.map((database,index)=>{
      const point=pointFor(database.id,index);
      return <article key={database.id} className={`${styles.canvasCard} ${dragging===database.id?styles.draggingCard:''}`} tabIndex={0} aria-label={`${database.name} database card`} aria-describedby="database-card-instructions" style={{left:point.x,top:point.y}} onPointerDown={event=>start(event,database,index)} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={()=>{drag.current=null;setDragging("");}} onKeyDown={event=>keyboard(event,database,index)}>
        <div className={styles.canvasCardHeader}><span className={styles.databaseIcon}><DatabaseProviderIcon adapter={database.adapter}/></span><div><h2><Link href={databasesHref}>{database.name}</Link></h2><p>{database.region||'Region unspecified'} · {databaseProviderLabels[database.adapter]??database.adapter}</p></div><span className={database.status==='connected'?styles.success:styles.warning}>{database.status==='connected'?'VERIFIED':'CHECK FAILED'}</span><DotsSix size={16} className={styles.dragGrip} aria-hidden="true"/></div>
        <footer><span>{typeof database.capacityBytes==='number'?`${formatDatabaseBytes(database.capacityBytes)} used`:'Storage not measured'}</span><span>{database.status==='connected'?`${database.latencyMs} ms · TLS`:'Retest connection'}</span></footer>
      </article>;
    })}</div>
  </div>;
}
