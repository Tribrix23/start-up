"use client";
import {useEffect,type RefObject} from 'react';
export type CanvasView={x:number;y:number;scale:number};
export function zoomCanvas(view:CanvasView,point:{x:number;y:number},delta:number,min:number,max:number):CanvasView{
 const scale=Math.min(max,Math.max(min,view.scale*Math.exp(-Math.max(-100,Math.min(100,delta))*.002)));
 return {scale,x:point.x-(point.x-view.x)*scale/view.scale,y:point.y-(point.y-view.y)*scale/view.scale};
}
export default function useCanvasWheel(ref:RefObject<HTMLElement|null>,zoom:(delta:number,point:{x:number;y:number})=>void){
 useEffect(()=>{const element=ref.current;if(!element)return;function wheel(event:WheelEvent){if(!(event.ctrlKey||event.metaKey))return;event.preventDefault();event.stopPropagation();const rect=element!.getBoundingClientRect();const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?rect.height:1);zoom(delta,{x:event.clientX-rect.left,y:event.clientY-rect.top});}element.addEventListener('wheel',wheel,{passive:false});return()=>element.removeEventListener('wheel',wheel);},[ref,zoom]);
}
