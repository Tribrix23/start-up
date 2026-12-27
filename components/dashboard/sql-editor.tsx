"use client";
import {useRef,type TextareaHTMLAttributes} from "react";
import {highlightSQL} from "@/lib/clusters/sql-highlight";
import styles from "./sql-editor.module.css";

export function SQLCode({sql}:{sql:string}){
 return <>{highlightSQL(sql).map((token,i)=><span className={styles[token.kind]} key={i}>{token.text}</span>)}</>;
}

export default function SQLEditor({className,value,...props}:Omit<TextareaHTMLAttributes<HTMLTextAreaElement>,"value">&{value:string}){
 const layer=useRef<HTMLPreElement>(null);
 return <div className={className+" "+styles.editor}>
  <pre ref={layer} aria-hidden="true"><code><SQLCode sql={value}/>{"\n"}</code></pre>
  <textarea {...props} value={value} wrap="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} onScroll={e=>{if(layer.current){layer.current.scrollTop=e.currentTarget.scrollTop;layer.current.scrollLeft=e.currentTarget.scrollLeft}}}/>
 </div>;
}
