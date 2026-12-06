import {assemblyMask,canvasAssemblyMask} from './assembly-mask.mjs?v=all-ships2';
import {layoutIndex,presetSeeds} from './seed.mjs';
import {particleDisplay,orbitYaw} from './assembly-particles.mjs?v=scan-handoff';
import {hullCloud} from './point-cloud.mjs';

const overlay=document.querySelector('#assembly');
const params=new URLSearchParams(location.search);
const raw=params.get('seed');
const seed=raw && /^\d{1,10}$/.test(raw) && Number(raw)<=0xffffffff ? Number(raw) : 3701;
const requested=params.get('layout');
const layout=requested && /^(-1|[0-9])$/.test(requested)?Number(requested):seed===3701?-1:layoutIndex(seed);
const reference=layout===-1?3701:presetSeeds.find(s=>s===seed && layoutIndex(s)===layout && s!==3701)
  ??presetSeeds.find(s=>s!==3701 && layoutIndex(s)===layout);
let ratio=Number(params.get('ratio'));
if(ratio<.6 || ratio>1.8 || !Number.isFinite(ratio))ratio=1;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const giant=layout===8;
export const assemblyDistance=giant?21:layout===9 && ['3','4','5','6','7','8'].includes(params.get('growth'))?12:7.2;
const config={giant,seed,reduced,distance:assemblyDistance};
let worker,update,visibleSince=Infinity,exact=false,closed=false,mask,skipRequested=false,yaw=48;
if(overlay.transferControlToOffscreen && window.Worker){
  worker=new Worker('./assembly-particle-worker.mjs?v=scan-handoff',{type:'module'});
  const canvas=overlay.transferControlToOffscreen();
  worker.postMessage({type:'init',canvas,...config},[canvas]);
  update=msg=>worker.postMessage(msg);
}else update=particleDisplay(overlay,config);
function resize(){
  update({type:'size',w:overlay.clientWidth,h:overlay.clientHeight,dpr:Math.min(devicePixelRatio,2)});
}
resize();
window.addEventListener('resize',resize);
function project(cloud,ratio,scan=false){
  if(!Number.isFinite(visibleSince))visibleSince=performance.timeOrigin+performance.now();
  update({type:'cloud',cloud,ratio,scan,bind:Boolean(mask),visibleSince});
}
if(reference!==undefined && params.get('symmetry')!=='offset')fetch(new URL('./assets/ships/'+reference+'.points',import.meta.url))
  .then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()})
  .then(b=>{
    if(exact || closed)return;
    const cloud=new Int16Array(b);
    if(params.get('symmetry')!=='original'){
      for(let i=0;i+5<cloud.length;i+=6){
        cloud[i+3]=-cloud[i];cloud[i+4]=cloud[i+1];cloud[i+5]=cloud[i+2];
      }
    }
    project(cloud,ratio);
  }).catch(()=>{});

export function scanAssembly(data){
  if(!reduced && data.assemblyGeometry)mask=assemblyMask(overlay,data.assemblyGeometry)??canvasAssemblyMask(overlay,data.assemblyGeometry);
  if(!closed && (data.cloud || !Number.isFinite(visibleSince))){
    exact=true;project(data.cloud??hullCloud(data.parts),1,true);
  }
}
function finish(){
  if(closed)return;
  closed=true;window.removeEventListener('resize',resize);update({type:'end'});worker?.terminate();mask?.dispose();
  window.removeEventListener('pointerdown',skip);
  overlay.classList.add('done');
  setTimeout(()=>overlay.remove(),reduced?0:240);
}
function skip(event){
  if(event.target===document.querySelector('canvas'))skipRequested=true;
}
export function assemblyCameraYaw(){
  yaw=reduced || !Number.isFinite(visibleSince)?48:orbitYaw((performance.timeOrigin+performance.now()-visibleSince)/1000,giant);
  return yaw;
}
export function hasAssemblyScan(){return Boolean(mask) && !closed}
export async function revealAssembly(renderer,onProgress,holdFrame){
  if(!mask || reduced || closed){finish();return}
  let progress=0;
  const initial=assemblyCameraYaw(), distance=renderer.getCamera().distance;
  let previous=performance.now();
  const duration=3600;
  
  window.addEventListener('pointerdown',skip);
  try{
    do{
      const now=performance.now();
      const t=Math.min(1.25,progress+Math.min(100,now-previous)/duration);
      previous=now;
      // Continue moving through the stern afterglow, easing to rest on the final pose.
      const tail=Math.max(0,(t-1)*4);
      const next=initial+30*(Math.min(1,t)+.25*(tail-.5*tail*tail));
      renderer.setCamera({yaw:next,pitch:32,distance});
      const lastScanFrame=t>=1.25 || skipRequested;
      await renderer.drawFrame(lastScanFrame ? holdFrame : undefined);
      if(progress<1)onProgress?.(Math.min(1,t));
      yaw=next;progress=t;
      update({type:'scan',progress,yaw,low:mask.low,high:mask.high});
      mask.draw(yaw,distance,progress);
      overlay.style.background='transparent';
      if(lastScanFrame || skipRequested){
        // A click may arrive while the scan frame is already on the GPU.
        if(!lastScanFrame)await renderer.drawFrame(holdFrame);
        break;
      }
      await new Promise(requestAnimationFrame);
    }while(!closed);
  }finally{finish()}
}
export const endAssembly=finish;
