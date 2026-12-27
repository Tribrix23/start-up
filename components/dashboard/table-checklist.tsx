"use client";
import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {CaretDown} from '@phosphor-icons/react';
import styles from './table-checklist.module.css';

type Option={value:string;label:string;description?:string;blockers:string[];showPlans?:boolean};
export default function TableChecklist({options,selected,limit,disabled,placeholder,onToggle}:{options:Option[];selected:string[];limit:number;disabled:boolean;placeholder:string;onToggle:(value:string)=>void}){
 const id=useId(),button=useRef<HTMLButtonElement>(null),menu=useRef<HTMLDivElement>(null);
 const [open,setOpen]=useState(false);
 const position=useCallback(()=>{
  const b=button.current,p=menu.current;if(!b||!p)return;
  const r=b.getBoundingClientRect();
  if(r.bottom<0||r.top>innerHeight){if(p.matches(':popover-open'))p.hidePopover();return}
  for(let parent=b.parentElement;parent;parent=parent.parentElement){
   if(!/(auto|scroll|hidden)/.test(getComputedStyle(parent).overflowY))continue;
   const clip=parent.getBoundingClientRect();if(r.bottom<=clip.top||r.top>=clip.bottom){if(p.matches(':popover-open'))p.hidePopover();return}
  }
  const below=innerHeight-r.bottom-12,above=r.top-12,down=below>=Math.min(280,p.scrollHeight)||below>=above;
  const height=Math.min(320,Math.max(0,down?below:above));
  p.dataset.side=down?'below':'above';
  p.style.width=Math.min(r.width,innerWidth-24)+'px';p.style.left=Math.max(12,Math.min(r.left,innerWidth-r.width-12))+'px';
  p.style.maxHeight=height+'px';p.style.top=(down?r.bottom+5:Math.max(12,r.top-Math.min(height,p.scrollHeight)-5))+'px';
 },[]);
 useEffect(()=>{
  if(!open)return;
  let frame=0;const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(position)};
  const dismiss=()=>{const p=menu.current;if(p?.matches(':popover-open'))p.hidePopover()};
  const scroll=(event:Event)=>{if(event.target instanceof Node&&menu.current?.contains(event.target))return;dismiss()};
  const dialog=button.current?.closest('dialog');
  const resizing=(event:TransitionEvent)=>{if(event.target===dialog&&event.propertyName==='height')dismiss()};
  const observer=new ResizeObserver(()=>schedule());if(button.current)observer.observe(button.current);
  window.addEventListener('resize',dismiss);window.addEventListener('scroll',scroll,true);window.visualViewport?.addEventListener('resize',dismiss);dialog?.addEventListener('transitionrun',resizing);schedule();
  return()=>{cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('resize',dismiss);window.removeEventListener('scroll',scroll,true);window.visualViewport?.removeEventListener('resize',dismiss);dialog?.removeEventListener('transitionrun',resizing)};
 },[open,position]);
 return <div className={styles.wrap}>
  <button ref={button} className={styles.trigger} type="button" aria-label="Choose source tables" aria-expanded={open} aria-controls={id} disabled={disabled} onClick={()=>{
   const p=menu.current!;if(p.matches(':popover-open')){p.hidePopover();return}position();p.showPopover();position();p.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus({preventScroll:true});
  }}><span>{selected.length?`${selected.length} table${selected.length===1?'':'s'} selected`:placeholder}</span><small>{selected.length} / {limit}</small><CaretDown size={14}/></button>
  <div ref={menu} id={id} popover="auto" className={styles.menu} aria-label="Source tables" role="group" onToggle={event=>setOpen(event.currentTarget.matches(':popover-open'))} onKeyDown={event=>{
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();menu.current?.hidePopover();button.current?.focus({preventScroll:true});return}
   const inputs=Array.from(event.currentTarget.querySelectorAll<HTMLInputElement>('input:not(:disabled)')),index=inputs.indexOf(document.activeElement as HTMLInputElement);
   if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();inputs[(index+(event.key==='ArrowDown'?1:-1)+inputs.length)%inputs.length]?.focus()}
   if(event.key==='Home'){event.preventDefault();inputs[0]?.focus()}if(event.key==='End'){event.preventDefault();inputs.at(-1)?.focus()}
  }}>
   {options.map(option=>{const checked=selected.includes(option.value),blocked=option.blockers.length>0;return <label key={option.value} className={styles.option}>
    <input type="checkbox" checked={checked} disabled={disabled||!checked&&(blocked||selected.length>=limit)} onChange={()=>onToggle(option.value)}/>
    <span>{option.label}{option.description&&<small>{option.description}</small>}
     {option.blockers.map((message,index)=><small key={index}>{message}
      {option.showPlans&&index===option.blockers.length-1&&<> <a href="/pricing" target="_blank" rel="noopener noreferrer">Compare plans ↗</a></>}
     </small>)}
    </span>
   </label>})}
   {!options.length&&<p>No tables loaded.</p>}
  </div>
 </div>;
}
