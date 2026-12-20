"use client";
import {useEffect,useRef} from 'react';
import styles from './email-verification.module.css';

export default function VerificationCodeFields({value,onChange,onComplete,disabled=false,label='Verification code'}:{value:string;onChange:(value:string)=>void;onComplete?:(value:string)=>void;disabled?:boolean;label?:string}){
 const inputs=useRef<(HTMLInputElement|null)[]>([]);
 const digits=Array.from({length:6},(_,index)=>value[index]??'');
 useEffect(()=>{if(!disabled)inputs.current[0]?.focus({preventScroll:true});},[disabled]);
 function fill(raw:string,index:number){
  if(disabled)return;
  const numbers=raw.replace(/\D/g,'').slice(0,6),start=numbers.length===6?0:index,next=[...digits];
  if(!numbers)next[start]='';else [...numbers].slice(0,6-start).forEach((digit,offset)=>{next[start+offset]=digit;});
  // Spaces preserve empty positions while moving between boxes.
  const result=next.map(digit=>digit||' ').join('');onChange(result);
  if(numbers)inputs.current[Math.min(5,start+numbers.length)]?.focus();
  if(next.every(digit=>/^\d$/.test(digit)))onComplete?.(next.join(''));
 }
 return <fieldset className={styles.codeFields} disabled={disabled}><legend>{label}</legend><div className={styles.digits}>{digits.map((digit,index)=><input key={index} ref={node=>{inputs.current[index]=node;}} value={digit.trim()} aria-label={`${label}, digit ${index+1} of 6`} type="text" inputMode="numeric" pattern="[0-9]" required autoComplete={index===0?'one-time-code':'off'} onFocus={event=>event.currentTarget.select()} onChange={event=>fill(event.target.value,index)} onPaste={event=>{event.preventDefault();fill(event.clipboardData.getData('text'),index);}} onKeyDown={event=>{if(event.key==='Backspace'&&!digit.trim()&&index>0){event.preventDefault();fill('',index-1);inputs.current[index-1]?.focus();}if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();inputs.current[Math.max(0,Math.min(5,index+(event.key==='ArrowLeft'?-1:1)))]?.focus();}}}/>)}</div></fieldset>;
}
