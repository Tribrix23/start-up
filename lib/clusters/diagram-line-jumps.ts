export type LineSample={x:number;y:number;distance:number};

/** A crossing is a bridge on the later line, never a connection or endpoint. */
export function findLineCrossings(lines:LineSample[][],clearance=44){
 const crossings:{line:number;distance:number}[]=[];
 for(let i=1;i<lines.length;i++){
  const upper=lines[i];if(upper.length<2)continue;
  for(let j=0;j<i;j++){
   const lower=lines[j];if(lower.length<2)continue;
   for(let a=1;a<upper.length;a++)for(let b=1;b<lower.length;b++){
    const p=upper[a-1],q=upper[a],r=lower[b-1],s=lower[b];
    if(Math.max(p.x,q.x)<Math.min(r.x,s.x)||Math.min(p.x,q.x)>Math.max(r.x,s.x)||Math.max(p.y,q.y)<Math.min(r.y,s.y)||Math.min(p.y,q.y)>Math.max(r.y,s.y))continue;
    const dx=q.x-p.x,dy=q.y-p.y,ex=s.x-r.x,ey=s.y-r.y,denominator=dx*ey-dy*ex;
    if(Math.abs(denominator)<1e-8)continue;
    const t=((r.x-p.x)*ey-(r.y-p.y)*ex)/denominator,u=((r.x-p.x)*dy-(r.y-p.y)*dx)/denominator;
    if(t<0||t>1||u<0||u>1)continue;
    const distance=p.distance+t*(q.distance-p.distance),other=r.distance+u*(s.distance-r.distance);
    if(distance<clearance||distance>upper.at(-1)!.distance-clearance||other<clearance||other>lower.at(-1)!.distance-clearance)continue;
    if(!crossings.some(c=>c.line===i&&Math.abs(c.distance-distance)<20))crossings.push({line:i,distance});
   }
  }
 }
 return crossings.sort((a,b)=>a.line-b.line||a.distance-b.distance);
}
