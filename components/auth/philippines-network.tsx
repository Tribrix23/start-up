"use client";
import {useEffect,useRef} from 'react';
import impactDots from '@/lib/auth/network-impact-dots.json';
import asset from '@/lib/auth/network-map-asset.json';
import styles from './philippines-network.module.css';

const project=(lon:number,lat:number)=>({x:50+(lon-116)/31*720,y:35+(47-lat)/44*1120});
const tilt=17;
const singapore=project(103.8198,1.3521);
const tokyo=project(139.6917,35.6895);
const manila=project(120.9842,14.5995),cebu=project(123.8854,10.3157),davao=project(125.6131,7.0731);
// Curves are calculated once, independently of React renders and animation frames.
const cities={manila,cebu,davao,tokyo,singapore};
const pairs=[['manila','tokyo'],['cebu','tokyo'],['manila','cebu'],['cebu','davao'],['manila','singapore'],['cebu','singapore']] as const;
const routes=pairs.map(([fromName,toName],index)=>{
 const from=cities[fromName],to=cities[toName],duration=2*(index<2?7.5+index:5.5+index*.4);
 return{from,to,fromName,toName,path:`M${from.x},${from.y} Q${(from.x+to.x)/2-(index<2?55:18)},${(from.y+to.y)/2} ${to.x},${to.y}`,duration,begin:index===1?-duration*.55:-index*1.7};
});
export default function PhilippinesNetwork(){
 const svg=useRef<SVGSVGElement>(null);
 useEffect(()=>{
  const element=svg.current;if(!element)return;
  let visible=false;const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const sync=()=>{if(!visible||document.hidden||motion.matches)element.pauseAnimations();else element.unpauseAnimations()};
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()});
  element.pauseAnimations();observer.observe(element);document.addEventListener('visibilitychange',sync);motion.addEventListener('change',sync);
  return()=>{element.pauseAnimations();observer.disconnect();document.removeEventListener('visibilitychange',sync);motion.removeEventListener('change',sync)};
 },[]);
 return <div className={styles.network}>
  <div className={styles.heading}><span>INFRASTRUCTURE WITHOUT BOUNDARIES</span><h2>Your databases. Connected everywhere.</h2><p>One control plane, across providers and regions.</p></div>
  <svg ref={svg} className={styles.map} viewBox="-680 215 1410 980" role="img" aria-label="Animated connections from the Philippines to Tokyo (ap-northeast-1) and Singapore (ap-southeast-1)">
   <g transform={`rotate(${tilt})`}>
   <image href={asset.url} x="-410" width="1230" height="1270"/>
   {routes.map(route=><g key={route.path} className={styles.packet}>
    <path d={route.path} pathLength="100" fill="none" stroke="#9264db" strokeWidth="1.1" strokeLinecap="round" strokeDasharray="5 195" opacity="0">
     <animate attributeName="stroke-dashoffset" values="5;-95;-108;-100;0;8;8" keyTimes="0;.325;.39;.5;.825;.9;1" dur={`${route.duration}s`} begin={`${route.begin}s`} repeatCount="indefinite"/>
     <animate attributeName="opacity" values=".65;.65;0;0;.65;.65;0;0" keyTimes="0;.32;.39;.499;.5;.82;.89;1" dur={`${route.duration}s`} begin={`${route.begin}s`} repeatCount="indefinite"/>
    </path>
    <circle r="2" fill="#9464d5">
     <animateMotion path={route.path} keyPoints="0;1;1;0;0" keyTimes="0;.325;.5;.825;1" calcMode="linear" dur={`${route.duration}s`} begin={`${route.begin}s`} repeatCount="indefinite"/>
     <animate attributeName="opacity" values="1;1;0;0;1;1;0;0" keyTimes="0;.324;.326;.499;.5;.824;.826;1" dur={`${route.duration}s`} begin={`${route.begin}s`} repeatCount="indefinite"/>
    </circle>
    {[{point:route.to,name:route.toName,hit:.325},{point:route.from,name:route.fromName,hit:.825}].map(({point,name,hit})=>{
     const end=hit+.9/route.duration;
     return <g key={name}>
      <circle cx={point.x} cy={point.y} r="3" fill="none" stroke="#9464d5" strokeWidth=".8" opacity="0">
       <animate attributeName="r" values="3;3;14;14" keyTimes={`0;${hit};${end};1`} dur={`${route.duration}s`} begin={`${route.begin}s`} repeatCount="indefinite"/>
       <animate attributeName="opacity" values="0;0;.5;0;0" keyTimes={`0;${hit};${hit+.003};${end};1`} dur={`${route.duration}s`} begin={`${route.begin}s`} repeatCount="indefinite"/>
      </circle>
      {impactDots[name].map((dots,band)=><path key={band} d={dots} fill="#a578e3" opacity="0">
       <animate attributeName="opacity" values="0;0;.4;0;0" keyTimes={`0;${hit+band*.008};${hit+.012+band*.008};${end};1`} dur={`${route.duration}s`} begin={`${route.begin}s`} repeatCount="indefinite"/>
      </path>)}
     </g>;
    })}
   </g>)}
   {[
    {point:tokyo,city:'Tokyo',region:'ap-northeast-1'},
    {point:singapore,city:'Singapore',region:'ap-southeast-1'},
   ].map(({point,city,region})=>(
    <g key={region} transform={`translate(${point.x} ${point.y}) rotate(${-tilt})`}>
     <text x="16" y="6" fill="#514064" fontFamily="sans-serif" fontSize="17">{city}</text>
     <text x="16" y="25" fill="#736987" fontFamily="monospace" fontSize="12">{region}</text>
    </g>
   ))}
   </g>
  </svg>
 </div>;
}
