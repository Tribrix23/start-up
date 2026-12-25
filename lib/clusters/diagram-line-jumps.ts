export type LineSample={x:number;y:number;distance:number};
type Segment={id:number;line:number;p:LineSample;q:LineSample;end:number};

/** Decorative bridges use nearby segments only, with a bounded comparison budget. */
export function findLineCrossings(lines:LineSample[][],clearance=44,maxChecks=200000){
 const crossings:{line:number;distance:number}[]=[],grid=new Map<string,Segment[]>();
 const cellSize=96;let checks=0,serial=0;
 const cells=(p:LineSample,q:LineSample)=>{
  const keys:string[]=[];
  const area=(Math.floor(Math.max(p.x,q.x)/cellSize)-Math.floor(Math.min(p.x,q.x)/cellSize)+1)*(Math.floor(Math.max(p.y,q.y)/cellSize)-Math.floor(Math.min(p.y,q.y)/cellSize)+1);
  if(!Number.isFinite(area)||area>4096)return keys;
  for(let x=Math.floor(Math.min(p.x,q.x)/cellSize);x<=Math.floor(Math.max(p.x,q.x)/cellSize);x++)for(let y=Math.floor(Math.min(p.y,q.y)/cellSize);y<=Math.floor(Math.max(p.y,q.y)/cellSize);y++)keys.push(x+':'+y);
  return keys;
 };
 for(let i=0;i<lines.length;i++){
  const upper=lines[i];if(upper.length<2)continue;
  const additions:{segment:Segment;keys:string[]}[]=[],distances:number[]=[];
  for(let a=1;a<upper.length;a++){
   const p=upper[a-1],q=upper[a],keys=cells(p,q),seen=new Set<number>();
   for(const cell of keys)for(const lower of grid.get(cell)??[]){
    if(seen.has(lower.id))continue;seen.add(lower.id);
    if(++checks>maxChecks)return crossings;
    const r=lower.p,s=lower.q;
    if(Math.max(p.x,q.x)<Math.min(r.x,s.x)||Math.min(p.x,q.x)>Math.max(r.x,s.x)||Math.max(p.y,q.y)<Math.min(r.y,s.y)||Math.min(p.y,q.y)>Math.max(r.y,s.y))continue;
    const dx=q.x-p.x,dy=q.y-p.y,ex=s.x-r.x,ey=s.y-r.y,denominator=dx*ey-dy*ex;
    if(Math.abs(denominator)<1e-8)continue;
    const t=((r.x-p.x)*ey-(r.y-p.y)*ex)/denominator,u=((r.x-p.x)*dy-(r.y-p.y)*dx)/denominator;
    if(t<0||t>1||u<0||u>1)continue;
    const distance=p.distance+t*(q.distance-p.distance),other=r.distance+u*(s.distance-r.distance);
    if(distance<clearance||distance>upper.at(-1)!.distance-clearance||other<clearance||other>lower.end-clearance)continue;
    if(!distances.some(d=>Math.abs(d-distance)<20)){distances.push(distance);crossings.push({line:i,distance})}
   }
   additions.push({segment:{id:serial++,line:i,p,q,end:upper.at(-1)!.distance},keys});
  }
  // A line never crosses itself; only previous relationship lines are indexed.
  for(const {segment,keys} of additions)for(const key of keys){const list=grid.get(key)??[];list.push(segment);grid.set(key,list)}
 }
 return crossings.sort((a,b)=>a.line-b.line||a.distance-b.distance);
}
