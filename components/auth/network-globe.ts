import world from "@/lib/auth/world-dots.json";
import islands from "@/lib/auth/japan-philippines-points.json";
import { cubicBezier } from "motion/react";

const rad = Math.PI / 180;
const ease = cubicBezier(.77, 0, .175, 1);
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const radius = 399;
const tilt = 17 * rad;
function vertex(lon: number, lat: number) {
  const a = (lon - 122) * rad, b = lat * rad;
  return { x: Math.sin(a)*Math.cos(b), y: Math.sin(b), z: Math.cos(a)*Math.cos(b) };
}

const land = world.flatMap(([lat,...row]) => row.map(lon => vertex(lon,lat)));
// Bend the tilted sheet around a cylinder first, then wrap its latitude.
// Precompute the curved positions so each frame only blends coordinates.
function regionalPoint(x:number,y:number) {
  const left=(x+50)*Math.cos(tilt)-(y+35)*Math.sin(tilt)-25;
  const top=(x+50)*Math.sin(tilt)+(y+35)*Math.cos(tilt)-705;
  const longitude=left/475, latitude=top/475;
  const edge=Math.sin(longitude);
  return {
    ...vertex(116+x*31/720,47-y*44/1120), left, top,
    curlX:475*edge, curlY:top+135*(1-Math.cos(longitude)),
    globeX:radius*edge*Math.cos(latitude), globeY:radius*Math.sin(latitude),
  };
}
const local=Object.values(islands).flat().map(([x,y])=>regionalPoint(x,y));
const stops=[
  {name:"Tokyo",region:"ap-northeast-1",lon:139.69,lat:35.69},
  {name:"Singapore",region:"ap-southeast-1",lon:103.82,lat:1.35},
].map(city=>({...city,point:regionalPoint((city.lon-116)*720/31,(47-city.lat)*1120/44)}));
const hubs = [...stops.map(({lon,lat})=>[lon,lat]),[120.98,14.6],[-122.4,37.8],
  [-74,40.7],[-46.6,-23.5],[-.12,51.5],[77.2,28.6],[151.2,-33.9],[18.4,-33.9]]
  .map(([lon,lat])=>vertex(lon,lat));
const arcs = [[0,1],[1,2],[0,3],[3,4],[4,5],[4,6],[6,7],[7,1],[1,8],[6,9]].map(([a,b]) =>
  Array.from({length:81},(_,i)=>{
    const t=i/80, from=hubs[a], to=hubs[b];
    const x=from.x+(to.x-from.x)*t, y=from.y+(to.y-from.y)*t, z=from.z+(to.z-from.z)*t;
    const scale=(1+.135*Math.sin(t*Math.PI))/Math.hypot(x,y,z);
    return {x:x*scale,y:y*scale,z:z*scale};
  })
);

// Cubic Hermite keys give the camera an explicit speed at each landmark.
const duration=17;
const spin = [
  [0,0,0], [1.8,2,6], [2.65,16.4,2], [4.45,20,2],
  [5.8,90,120], [7.1,188,33], [9.4,269,42], [10.6,320,44],
  [11.4,340.5,2], [13.2,344.1,2], [15.2,360,0],
];
function rotation(t:number) {
  for(let i=1;i<spin.length;i++) {
    const [end,b,v]=spin[i];
    if(t>end)continue;
    const [start,a,u]=spin[i-1], dt=end-start, f=(t-start)/dt;
    return rad*(a+(b-a)*f*f*(3-2*f)+dt*f*(1-f)*(u*(1-f)-v*f));
  }
  return Math.PI*2;
}

// Cache subpixel dot masks instead of issuing a separate canvas draw per dot.
function dotMasks(stride:number,scale:number) {
  const masks=[];
  for(let depth=0;depth<16;depth++) {
    const z=(depth+.5)/16;
    const r=Math.max(.75,(.55+1.25*Math.sqrt(z))*scale);
    const edge=Math.ceil(r+1);
    for(let k=0;k<16;k++) {
      const offsets=[],alpha=[];
      for(let y=-edge;y<=edge;y++)for(let x=-edge;x<=edge;x++) {
        const coverage=clamp(r+.5-Math.hypot(x-(k%4)/4,y-(k>>2)/4));
        if(coverage>0){
          offsets.push(y*stride+x);
          alpha.push(Math.round(255*coverage*(.15+.58*z)));
        }
      }
      masks.push({offsets,alpha});
    }
  }
  return masks;
}

export function globeFrame(canvas:HTMLCanvasElement, svg:SVGSVGElement) {
  const ctx=canvas.getContext("2d");
  const field=document.createElement('canvas');
  const dots=field.getContext('2d');
  const sphere=document.createElement('canvas');
  const ocean=sphere.getContext('2d');
  if(!ctx||!dots||!ocean)return;
  // The ocean texture is constant through the whole flight.
  sphere.width=sphere.height=1024;
  ocean.translate(512,512);
  const gradient=ocean.createRadialGradient(-154,-199,58,0,0,511);
  gradient.addColorStop(0,"#ffffff");
  gradient.addColorStop(.78,"#f1efff");
  gradient.addColorStop(1,"#dfdafa");
  ocean.fillStyle=gradient;
  ocean.beginPath();
  ocean.arc(0,0,511,0,2*Math.PI);
  ocean.fill();
  ocean.strokeStyle="#c4bbef";
  ocean.stroke();

  let quality=1, slowFrames=0, previous=0;
  let centerY=0, scale=1, buffer:ImageData, masks:ReturnType<typeof dotMasks>;
  const resize=()=>{
    const {clientWidth:w,clientHeight:h}=canvas;
    if(!w||!h)return;
    const ratio=Math.min(window.devicePixelRatio,1.5,1680/w,1180/h)*quality;
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    // The sphere can extend behind the copy, but its center and scale must
    // match the smaller SVG viewport at both ends of the flight.
    const mapHeight=svg.getBoundingClientRect().height*height/h;
    centerY=height-mapHeight/2;
    scale=Math.min(width/1410,mapHeight/980);
    if(buffer&&canvas.width===width&&canvas.height===height)return;
    canvas.width=field.width=width;
    canvas.height=field.height=height;

    buffer=dots.createImageData(width,height);
    masks=dotMasks(width,scale);
  };
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);
  observer.observe(svg);
  resize();

  const draw = (c:CanvasRenderingContext2D,t:number) => {
    if(!buffer)return;
    // Lower the raster workload once on sustained frame drops. Ignore tab pauses.
    const elapsed=t-previous;
    previous=t;
    if(quality===1 && elapsed>0 && elapsed<.2){
      slowFrames=Math.max(0,slowFrames+(elapsed>.03?1:-1));
      if(slowFrames>=8){
        quality=.75;
        resize();
      }
    }
    const phase=Math.min(t,duration-t);
    const curl=ease(clamp(phase/1.2));
    const wrap=ease(clamp((phase-.48)/1.2));
    const settle=ease(clamp((phase-1.05)/1.2));
    // Swap the flat SVG for matching canvas dots, without fading the land.
    if(svg.style.opacity!=="0")svg.style.opacity="0";
    const {width,height,data}=buffer;
    c.resetTransform();
    c.clearRect(0,0,width,height);
    c.translate(width/2,centerY);
    c.scale(scale,scale);
    const angle=rotation(t),co=Math.cos(angle),si=Math.sin(angle);
    const singapore=ease(clamp((t-1.98)/1.34))*ease(clamp((5.65-t)/1.38));
    const tokyo=ease(clamp((t-10.45)/1.55))*ease(clamp((14.95-t)/1.85));
    const focus=singapore+tokyo;
    const stop=singapore>tokyo?stops[1]:stops[0];
    const zoom=1+2.6*focus;
    const pitch=(19+(stop.lat-19)*focus)*rad;
    const cp=Math.cos(pitch),sp=Math.sin(pitch);
    const ct=Math.cos(tilt),st=Math.sin(tilt);
    const size=radius*zoom;
    let x=0,y=0,z=0;
    function project(p:ReturnType<typeof vertex>) {
      const u=p.x*co+p.z*si, w=p.z*co-p.x*si;
      const v=sp*w-cp*p.y;
      x=size*(ct*u-st*v);
      y=size*(st*u+ct*v);
      z=cp*w+sp*p.y;
    }

    function bend(p:ReturnType<typeof regionalPoint>){
      project(p);
      if(settle===1)return;
      const sheetX=p.left+(p.curlX-p.left)*curl;
      const sheetY=p.top+(p.curlY-p.top)*curl;
      const curvedX=sheetX+(p.globeX-sheetX)*wrap;
      const curvedY=sheetY+(p.globeY-sheetY)*wrap;
      x=curvedX+(x-curvedX)*settle;
      y=curvedY+(y-curvedY)*settle;
    }
    data.fill(0);
    const stride=width*4;
    function stamp(a:number,b:number,depth:number,color:number,alpha:number) {
      const px=Math.round((width/2+a*scale)*4),py=Math.round((centerY+b*scale)*4);
      const ix=px>>2,iy=py>>2;
      if(ix<5||iy<5||ix>=width-5||iy>=height-5)return;
      const mask=masks[depth*16+(py&3)*4+(px&3)];
      const base=iy*stride+ix*4;
      for(let i=0;i<mask.offsets.length;i++){
        const index=base+mask.offsets[i]*4;
        const a=mask.alpha[i]*alpha;
        if(data[index+3]>=a)continue;
        data[index]=color>>16;
        data[index+1]=(color>>8)&255;
        data[index+2]=color&255;
        data[index+3]=a;
      }
    }
    // Reveal the ocean and distant countries behind the curling map.
    const reveal=clamp((phase-.65)/1.28);
    if(reveal>0){
      const rim=size*Math.sqrt(reveal);
      c.globalAlpha=wrap;
      c.drawImage(sphere,-size,-size,2*size,2*size);
      for(const p of land) {
        project(p);
        if(z<=0||x*x+y*y>rim*rim)continue;
        stamp(x,y,Math.min(15,Math.floor(z*16)),0x7865bc,1-.55*focus);
      }
    }
    for(const p of local) {
      bend(p);
      if(z<=0&&settle===1)continue;
      stamp(x,y,8,0x7865bc,.78+.22*focus);
    }
    dots.putImageData(buffer,0,0);
    c.globalAlpha=1;
    c.resetTransform();
    c.drawImage(field,0,0);

    c.translate(width/2,centerY);
    c.scale(scale,scale);
    c.strokeStyle="#8862e0";
    c.fillStyle="#6b42da";
    c.lineWidth=1.45;
    if(settle>0)for(const [index,arc] of arcs.entries()) {
      c.beginPath();
      let visible=false;
      for(const p of arc) {
        project(p);
        if(z<0 && x*x+y*y<size*size) {visible=false;continue}
        if(visible)c.lineTo(x,y);
        else c.moveTo(x,y);
        visible=true;
      }
      c.globalAlpha=.44*settle;
      c.stroke();
      const pos=((t*.44+index*.37)%1)*80;
      const a=arc[Math.floor(pos)], b=arc[Math.floor(pos)+1], f=pos%1;
      project({x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,z:a.z+(b.z-a.z)*f});
      if(z>0 || x*x+y*y>size*size) {
        c.globalAlpha=settle;
        c.beginPath(); c.arc(x,y,3,0,2*Math.PI); c.fill();
      }
    }
    for(const [index,p] of hubs.entries()) {
      if(index<2) bend(stops[index].point);
      else project(p);
      if(z<=0)continue;
      c.globalAlpha=(index<2?1:settle)*clamp(z*8);
      c.beginPath(); c.arc(x,y,4.5,0,2*Math.PI); c.fill();
      c.globalAlpha*=.32;
      c.beginPath(); c.arc(x,y,11,0,2*Math.PI); c.stroke();
    }
    const featured=focus>.6;
    if(featured){
      project(stop.point);
      const label=clamp((focus-.6)/.4);
      const pulse=(t%1.2)/1.2;
      c.globalAlpha=label*(1-pulse);
      c.beginPath();c.arc(x,y,9+32*pulse,0,Math.PI*2);c.stroke();
      c.globalAlpha=label*.94;
      c.fillStyle="#ffffff";
      c.beginPath();c.roundRect(x+23,y-31,158,62,12);c.fill();
      c.globalAlpha=label;
      c.fillStyle="#47347d";
      c.font="600 20px sans-serif";
      c.fillText(stop.name,x+36,y-4);
      c.font="14px monospace";
      c.fillText(stop.region,x+36,y+17);
    }
    return featured ? stop.name : "Global";
  }
  return {
    duration,
    draw:(t:number)=>draw(ctx,t),
    dispose:()=>observer.disconnect(),
  };
}
