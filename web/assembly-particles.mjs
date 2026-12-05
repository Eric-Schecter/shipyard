import {surfaceCount} from './point-cloud.mjs';
export const orbitYaw=(seconds,giant)=>giant?72+seconds*(78/4.5):48+seconds*14;
export function particleDisplay(overlay,{seed,reduced,giant}){
  const ctx=overlay.getContext('2d');
  let size={w:1,h:1,dpr:1},points=[],bow=1,stern=-1,yaw=48,closed=false;
  let locked=false,revealing=false,scan=false,progress=0,visibleSince=Infinity,raf;
  function project(cloud,aspect){
    points=[];bow=-Infinity;stern=Infinity;
    for(let i=0;i<cloud.length;i+=3){
      const z=cloud[i+2]/1024*Math.min(1,aspect);bow=Math.max(bow,z);stern=Math.min(stern,z);
      points.push({x:cloud[i]/1024*Math.min(1,1/aspect),y:cloud[i+1]/1024,
        z:cloud[i+2]/1024*Math.min(1,aspect),angle:(i/3*2.39996+seed*.01)%(Math.PI*2)});
    }
  }

  // The second section of the cloud contains samples of actual mesh creases.
  // Limit attraction to a local 3-D neighborhood so opposite decks stay separate.
  function bindEdgeTargets(){
    const cell=(bow-stern)*.055;
    if(!(cell>0))return;
    const buckets=new Map();
    const key=(x,y,z)=>x+','+y+','+z;
    for(const p of points.slice(surfaceCount)){
      const k=key(Math.floor(p.x/cell),Math.floor(p.y/cell),Math.floor(p.z/cell));
      if(!buckets.has(k))buckets.set(k,[]);
      buckets.get(k).push(p);
    }
    for(const p of points.slice(0,surfaceCount)){
      const x=Math.floor(p.x/cell),y=Math.floor(p.y/cell),z=Math.floor(p.z/cell);
      let best=cell*cell;
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
        const nearby=buckets.get(key(x+i,y+j,z+k));
        if(!nearby)continue;
        for(const q of nearby){
          const d=(q.x-p.x)**2+(q.y-p.y)**2+(q.z-p.z)**2;
          if(d<best){best=d;p.target=q}
        }
      }
    }
  }

  function draw(now){
    if(closed || !ctx)return;
    now+=performance.timeOrigin;
    const {w,h,dpr}=size;
    if(overlay.width!==Math.round(w*dpr) || overlay.height!==Math.round(h*dpr)){
      overlay.width=Math.round(w*dpr);overlay.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const scale=h/(2*Math.tan(Math.PI/8));
  
    const seconds=Math.max(0,(now-visibleSince)/1000);
    const phase=reduced?.52:(seconds*(scan?.85:.58)+.12)%1;
    if(!locked)yaw=reduced?48:orbitYaw(seconds,giant);
    const cy=Math.cos(yaw*Math.PI/180),sy=Math.sin(yaw*Math.PI/180);
    const cp=Math.cos(32*Math.PI/180),sp=Math.sin(32*Math.PI/180);

    for(const p of points){
      const f=p.x*sy+p.z*cy;
      p.depth=(giant?21:7.2)-f*cp-p.y*sp;
      p.px=(p.x*cy-p.z*sy)/p.depth;p.py=(f*sp-p.y*cp)/p.depth;

    }
    const front=revealing?progress*1.18-.09:phase;
    for(let i=0;i<points.length;i++){
      const {px:x,py:y,depth,angle}=points[i];
      const edge=i>=surfaceCount;
      const distance=(bow-points[i].z)/Math.max(.001,bow-stern)-front;
      const remaining=revealing?Math.max(0,Math.min(1,(distance+.085)/.17)):1;
      if(!remaining)continue;
      const pulse=Math.max(0,1-Math.abs(distance)*16);
      const settle=reduced?0:Math.max(0,1-seconds/(giant?1.6:.5))**2;
      // A loose outer cloud travels in small ellipses while most points hold the silhouette.
      const halo=!edge && i%6===0;
      const radius=reduced?0:Math.min(w,h)*(edge?.0007:(halo?.026:.004)+settle*.055);
      const orbit=angle+seconds*(.72+(i%11)*.07);
      const driftX=radius*(Math.cos(orbit)+.30*Math.sin(seconds*.94+angle));
      const driftY=radius*(.65*Math.sin(orbit)+.24*Math.sin(orbit*1.41));
      // Arrive at the crease before the leading edge of the armor fade (distance .085).
      const target=points[i].target;
      const t=revealing && target?Math.max(0,Math.min(1,(.255-distance)/.17)):0;
      const pull=t*t*(3-2*t);
      const px=w*.5+(x+(target?target.px-x:0)*pull)*scale+driftX*(1-pull);
      const py=h*.5+(y+(target?target.py-y:0)*pull)*scale+driftY*(1-pull);
      ctx.globalAlpha=remaining*Math.min(1,(edge?.68:.30)+((giant?21:7.2)-depth)*(giant?.035:.09)+pulse*.48+pull*.26);
      ctx.fillStyle=pulse>.28 || pull>.65?'#b9fff0':edge?'#9ed7d5':halo?'#79a8b4':'#86c5c4';
      const size=pulse>.28 || pull>.65?2.1:edge?1.35:halo?1.25:1.55;
      if(pull>0 && pull<1){
        const dx=x*scale+driftX-target.px*scale,dy=y*scale+driftY-target.py*scale;
        const tail=Math.min(.26,5/Math.max(1,Math.hypot(dx,dy)))*4*pull*(1-pull);
        ctx.beginPath();ctx.moveTo(px+dx*tail,py+dy*tail);ctx.lineTo(px,py);
        ctx.strokeStyle='rgba(139,215,211,.55)';ctx.lineWidth=.8;ctx.stroke();
      }
      ctx.fillRect(px,py,size,size);
    }
    ctx.globalAlpha=1;
    raf=requestAnimationFrame(draw);
  }
  raf=requestAnimationFrame(draw);
  return msg=>{
    switch(msg.type){
      case 'size': size=msg;break;
      case 'cloud':
        visibleSince=msg.visibleSince;scan=msg.scan;
        project(msg.cloud,msg.ratio);
        if(msg.bind)bindEdgeTargets();
        break;
      case 'lock': locked=true;yaw=msg.yaw;break;
      case 'scan': revealing=true;progress=msg.progress;yaw=msg.yaw;bow=msg.high;stern=msg.low;break;
      case 'end':closed=true;cancelAnimationFrame(raf);break;
    }
  };
}
