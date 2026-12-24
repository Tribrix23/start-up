"use client";

import {Children,Fragment,isValidElement,useRef,useState,useId,type ReactElement,type ReactNode,type SelectHTMLAttributes,type ChangeEvent} from "react";
import {CaretDown,Check} from "@phosphor-icons/react";
import styles from "./explorer-actions.module.css";

type Option={value:string;label:ReactNode;disabled:boolean;group?:string};
function flatten(children:ReactNode,group?:string):Option[]{
  return Children.toArray(children).flatMap(child=>{
    if(!isValidElement(child))return [];
    const el=child as ReactElement<{children?:ReactNode;value?:string;disabled?:boolean;label?:string}>;
    if(el.type==="option")return [{value:String(el.props.value??el.props.children??""),label:el.props.children,disabled:!!el.props.disabled,group}];
    return flatten(el.props.children,el.type==='optgroup'?el.props.label:group);
  });
}
export default function RoundedSelect({children,value,defaultValue,name,onChange,disabled,id,"aria-label":ariaLabel,"aria-labelledby":ariaLabelledby}:SelectHTMLAttributes<HTMLSelectElement>){
  const menuId=useId();
  const options=flatten(children);
  const [local,setLocal]=useState(String(defaultValue??options[0]?.value??""));
  const current=String(value??local);
  const [open,setOpen]=useState(false);
  const pop=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
  function choose(next:string){
    setLocal(next);onChange?.({target:{value:next},currentTarget:{value:next}} as ChangeEvent<HTMLSelectElement>);
    pop.current?.hidePopover();button.current?.focus();
  }
  return <span className={styles.selectWrap}>
    {name&&<input type="hidden" name={name} value={current}/>}
    <button ref={button} type="button" id={id} aria-label={ariaLabel} aria-labelledby={ariaLabelledby} aria-controls={menuId} disabled={disabled} aria-haspopup="listbox" aria-expanded={open}
      className={styles.selectButton} onClick={()=>{
        const p=pop.current!,rect=button.current!.getBoundingClientRect();
        if(p.matches(":popover-open")){p.hidePopover();return}
        p.style.width=rect.width+"px";p.style.left=rect.left+"px";
        const below=innerHeight-rect.bottom-12,above=rect.top-12;
        const natural=options.length*36+options.filter((o,i)=>o.group&&o.group!==options[i-1]?.group).length*28+12;
        const down=below>=Math.min(260,natural)||below>=above;
        const height=Math.min(260,Math.max(0,down?below:above));
        p.style.maxHeight=height+"px";
        p.style.top=(down?rect.bottom+5:Math.max(8,rect.top-Math.min(height,natural)-5))+"px";
        p.showPopover();p.querySelector<HTMLElement>('[aria-selected="true"]:not(:disabled),button:not(:disabled)')?.focus();
      }}>
      <span>{options.find(o=>o.value===current)?.label??"Choose an option"}</span><CaretDown size={14}/>
    </button>
    <div ref={pop} id={menuId} aria-label={ariaLabel} aria-labelledby={ariaLabelledby} popover="auto" role="listbox" className={styles.selectMenu} onToggle={e=>setOpen(e.currentTarget.matches(":popover-open"))}
      onKeyDown={e=>{
        const items=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
        const index=items.indexOf(document.activeElement as HTMLButtonElement);
        if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();items[(index+(e.key==="ArrowDown"?1:-1)+items.length)%items.length]?.focus()}
        if(e.key==="Home"){e.preventDefault();items[0]?.focus()}
        if(e.key==="End"){e.preventDefault();items.at(-1)?.focus()}
      }}>
      {options.map((o,i)=><Fragment key={o.value+":"+i}>{o.group&&o.group!==options[i-1]?.group&&<span role="presentation" className={styles.selectGroup}>{o.group}</span>}<button type="button" role="option" aria-selected={o.value===current} disabled={o.disabled} onClick={()=>choose(o.value)}>{o.label}{o.value===current&&<Check size={14}/>}</button></Fragment>)}
    </div>
  </span>;
}
