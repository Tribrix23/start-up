"use client";

import {Children,Fragment,isValidElement,useRef,useState,useId,useEffect,useCallback,type ReactElement,type ReactNode,type SelectHTMLAttributes,type ChangeEvent} from "react";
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
export default function RoundedSelect({children,value,defaultValue,name,onChange,disabled,id,"aria-label":ariaLabel,"aria-labelledby":ariaLabelledby,"aria-describedby":ariaDescribedby,renderOption}:SelectHTMLAttributes<HTMLSelectElement>&{renderOption?:(value:string,label:ReactNode)=>ReactNode}){
  const menuId=useId();
  const options=flatten(children);
  const [local,setLocal]=useState(String(defaultValue??options[0]?.value??""));
  const current=String(value??local);
  const [open,setOpen]=useState(false);
  const pop=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
  const natural=options.length*36+options.filter((o,i)=>o.group&&o.group!==options[i-1]?.group).length*28+12;
  const position=useCallback(()=>{
    const p=pop.current,b=button.current;if(!p||!b)return;
    const rect=b.getBoundingClientRect();
    if(rect.bottom<0||rect.top>innerHeight){if(p.matches(":popover-open"))p.hidePopover();return;}
    p.style.width=rect.width+"px";p.style.left=Math.max(8,Math.min(rect.left,innerWidth-rect.width-8))+"px";
    const below=innerHeight-rect.bottom-12,above=rect.top-12;
    const down=below>=Math.min(260,natural)||below>=above;
    const height=Math.min(260,Math.max(0,down?below:above));
    p.style.maxHeight=height+"px";
    p.style.top=(down?rect.bottom+5:Math.max(8,rect.top-Math.min(height,natural)-5))+"px";
  },[natural]);
  useEffect(()=>{
    if(!open)return;
    let frame=0;
    const schedule=(event?:Event)=>{
      if(event?.type==="scroll"&&event.target instanceof Node&&pop.current?.contains(event.target))return;
      cancelAnimationFrame(frame);frame=requestAnimationFrame(position);
    };
    const dismiss=()=>{if(pop.current?.matches(':popover-open'))pop.current.hidePopover()};
    const scroll=(event:Event)=>{if(event.target instanceof Node&&pop.current?.contains(event.target))return;dismiss()};
    const dialog=button.current?.closest('dialog');
    const resizing=(event:TransitionEvent)=>{if(event.target===dialog&&event.propertyName==='height')dismiss()};
    window.addEventListener("scroll",scroll,true);window.addEventListener("resize",dismiss);
    window.visualViewport?.addEventListener("resize",dismiss);window.visualViewport?.addEventListener("scroll",dismiss);dialog?.addEventListener('transitionrun',resizing);
    const observer=new ResizeObserver(()=>schedule());if(button.current)observer.observe(button.current);
    schedule();
    return()=>{cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener("scroll",scroll,true);window.removeEventListener("resize",dismiss);window.visualViewport?.removeEventListener("resize",dismiss);window.visualViewport?.removeEventListener("scroll",dismiss);dialog?.removeEventListener('transitionrun',resizing)};
  },[open,position]);
  function choose(next:string){
    setLocal(next);onChange?.({target:{value:next},currentTarget:{value:next}} as ChangeEvent<HTMLSelectElement>);
    pop.current?.hidePopover();button.current?.focus({preventScroll:true});
  }
  return <span className={styles.selectWrap}>
    {name&&<input type="hidden" name={name} value={current}/>}
    <button ref={button} type="button" id={id} aria-label={ariaLabel} aria-labelledby={ariaLabelledby} aria-describedby={ariaDescribedby} aria-controls={menuId} disabled={disabled} aria-haspopup="listbox" aria-expanded={open}
      className={styles.selectButton} onClick={()=>{
        const p=pop.current!;
        if(p.matches(":popover-open")){p.hidePopover();return}
        position();
        p.showPopover();p.querySelector<HTMLElement>('[aria-selected="true"]:not(:disabled),button:not(:disabled)')?.focus({preventScroll:true});
      }}>
      <span>{renderOption?renderOption(current,options.find(o=>o.value===current)?.label??"Choose an option"):options.find(o=>o.value===current)?.label??"Choose an option"}</span><CaretDown size={14}/>
    </button>
    <div ref={pop} id={menuId} aria-label={ariaLabel} aria-labelledby={ariaLabelledby} popover="auto" role="listbox" className={styles.selectMenu} onToggle={e=>setOpen(e.currentTarget.matches(":popover-open"))}
      onKeyDown={e=>{
        const items=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
        const index=items.indexOf(document.activeElement as HTMLButtonElement);
        if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();items[(index+(e.key==="ArrowDown"?1:-1)+items.length)%items.length]?.focus()}
        if(e.key==="Home"){e.preventDefault();items[0]?.focus()}
        if(e.key==="End"){e.preventDefault();items.at(-1)?.focus()}
      }}>
      {options.map((o,i)=><Fragment key={o.value+":"+i}>{o.group&&o.group!==options[i-1]?.group&&<span role="presentation" className={styles.selectGroup}>{o.group}</span>}<button type="button" role="option" aria-selected={o.value===current} disabled={o.disabled} onClick={()=>choose(o.value)}>{renderOption?renderOption(o.value,o.label):o.label}{o.value===current&&<Check size={14}/>}</button></Fragment>)}
    </div>
  </span>;
}
