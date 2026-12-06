import {surfaceCount} from './point-cloud.mjs';
export const orbitYaw=(seconds,giant)=>giant?72+seconds*(78/4.5):48+seconds*14;
export function particleDisplay(overlay,{seed,reduced,giant,distance:cameraDistance}){
  const ctx=overlay.getContext('2d');
  let size={w:1,h:1,dpr:1},points=[],bow=1,stern=-1,yaw=48,closed=false;
  let span=1;
  let locked=false,revealing=false,scan=false,progress=0,visibleSince=Infinity,raf;
  function project(cloud,aspect){
    points=[];bow=-Infinity;stern=Infinity;
    for(let i=0;i<cloud.length;i+=3){
      const z=cloud[i+2]/1024*Math.min(1,aspect);bow=Math.max(bow,z);stern=Math.min(stern,z);
      const index=i/3,angle=(index*2.39996+seed*.01)%(Math.PI*2);
      const x=cloud[i]/1024*Math.min(1,1/aspect),y=cloud[i+1]/1024;
      points.push({x,y,z,angle,flowPhase:z*1.4+x*.8+y*.5+seed%17,
        speed:.85+(index%13)*.052});
    }
    span=Math.max(.001,bow-stern);
  }

  // The second section of the cloud contains samples of actual mesh creases.
  // Limit attraction to a local 3-D neighborhood so opposite decks stay separate.
  function bindEdgeTargets(bind){
    const cell=(bow-stern)*.055;
    if(!(cell>0))return;
    const buckets=new Map();
    const key=(x,y,z)=>x+','+y+','+z;
    for(const p of points.slice(surfaceCount)){
      const k=key(Math.floor(p.x/cell),Math.floor(p.y/cell),Math.floor(p.z/cell));
      if(!buckets.has(k))buckets.set(k,[]);
      buckets.get(k).push(p);
    }
    for(let index=0;index<Math.min(surfaceCount,points.length);index++){
      const halo=index%6===0;
      if(!bind && !halo)continue;
      const p=points[index];
      const x=Math.floor(p.x/cell),y=Math.floor(p.y/cell),z=Math.floor(p.z/cell);
      let best=cell*cell;
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
        const nearby=buckets.get(key(x+i,y+j,z+k));
        if(!nearby)continue;
        for(const q of nearby){
          const d=(q.x-p.x)**2+(q.y-p.y)**2+(q.z-p.z)**2;
          if(d<best){best=d;if(bind)p.target=q}
        }
      }
      if(halo){
        // Keep the original motion next to a crease, then ease into the wider orbit.
        const clearance=Math.max(0,Math.min(1,(Math.sqrt(best)/span-.004)/.012));
        p.haloGain=clearance*clearance*(3-2*clearance);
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

    const front=revealing?progress*1.18-.09:phase;
    const settle=Math.max(0,1-seconds/(giant?1.6:.5))**2;
    for(let i=0;i<points.length;i++){
      const p=points[i],edge=i>=surfaceCount,halo=!edge && i%6===0;
      const distance=(bow-p.z)/Math.max(.001,bow-stern)-front;
      const remaining=revealing?Math.max(0,Math.min(1,(distance+.085)/.17)):1;
      if(!remaining)continue;
      // Neighbours follow a shared current while individual phases break up the motion.
      // Work in hull coordinates so a moving camera sees the drift from the correct side.
      const wave=seconds*.93+p.flowPhase,orbit=seconds*p.speed+p.angle;
      const settleAtFront=revealing?Math.max(0,Math.min(1,(distance-.085)/.17)):1;
      const gain=halo && !reduced?(p.haloGain??0)*settleAtFront:0;
      const radius=reduced?0:span*(edge?.0025:halo?.031+.05*gain:.011)*(1+settle)*settleAtFront;
      const dx=radius*(.65*Math.cos(orbit)+.35*Math.sin(wave));
      const dy=radius*(.7*Math.sin(orbit*1.31+p.angle)+.3*Math.sin(wave*.83));
      const dz=radius*(.65*Math.sin(orbit)+.35*Math.cos(wave*1.17));
      const f=(p.x+dx)*sy+(p.z+dz)*cy;
      const depth=cameraDistance-f*cp-(p.y+dy)*sp;
      const x=((p.x+dx)*cy-(p.z+dz)*sy)/depth,y=(f*sp-(p.y+dy)*cp)/depth;
      const pulse=Math.max(0,1-Math.abs(distance)*16);
      // Arrive at the crease before the leading edge of the armor fade (distance .085).
      const target=points[i].target;
      const t=revealing && target?Math.max(0,Math.min(1,(.255-distance)/.17)):0;
      const pull=t*t*(3-2*t);
      let tx=x,ty=y;
      if(pull>0){
        const tf=target.x*sy+target.z*cy,td=cameraDistance-tf*cp-target.y*sp;
        tx=(target.x*cy-target.z*sy)/td;ty=(tf*sp-target.y*cp)/td;
      }
      const px=w*.5+(x+(tx-x)*pull)*scale;
      const py=h*.5+(y+(ty-y)*pull)*scale;
      ctx.globalAlpha=remaining*Math.min(1,(edge?.68:.30)+gain*.14+(cameraDistance-depth)*(giant?.035:.09)+pulse*.48+pull*.26);
      ctx.fillStyle=pulse>.28 || pull>.65?'#b9fff0':edge?'#9ed7d5':halo?'#79a8b4':'#86c5c4';
      const size=pulse>.28 || pull>.65?2.1:edge?1.35:halo?1.25+.4*gain:1.55;
      if(pull>0 && pull<1){
        const dx=(x-tx)*scale,dy=(y-ty)*scale;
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
        bindEdgeTargets(msg.bind);
        break;
      case 'lock': locked=true;yaw=msg.yaw;break;
      case 'scan': locked=true;revealing=true;progress=msg.progress;yaw=msg.yaw;bow=msg.high;stern=msg.low;break;
      case 'end':closed=true;cancelAnimationFrame(raf);break;
    }
  };
}
