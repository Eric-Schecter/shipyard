import {hullCloud,surfaceCount} from './point-cloud.mjs';
import {batchStaticParts} from './batch.mjs?v=ark-ignition';
import {generate,finishShip} from './ship.mjs?v=base-mesh';
import {presetSeeds,layoutIndex} from './seed.mjs';

async function presetParts(seed){
  const response=await fetch(new URL('./assets/ships/'+seed+'.base.json.gz',import.meta.url));
  if(!response.ok)throw Error('Preset unavailable');
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

async function sendShip(parts,stats,reducedMotion,mirror=false){
  const cloud=hullCloud(parts);
  if(mirror){
    // Keep surface and crease sample pairs within their respective ranges.
    for(const [start,end] of [[0,surfaceCount],[surfaceCount,cloud.length/3]]){
      for(let p=start;p+1<end && p+1<cloud.length/3;p+=2){
        const i=p*3;
        cloud[i+3]=-cloud[i];cloud[i+4]=cloud[i+1];cloud[i+5]=cloud[i+2];
      }
    }
  }
  const transfer=[cloud.buffer];
  let assemblyGeometry;
  if(!reducedMotion){
    const {prepareAssemblyGeometry}=await import('./assembly-geometry.mjs');
    assemblyGeometry=prepareAssemblyGeometry(parts);
    transfer.push(assemblyGeometry.coords.buffer);
  }
  self.postMessage({parts,cloud,assemblyGeometry,...stats},transfer);
}

self.onmessage=async({data})=>{
  const start=performance.now();
  try {
    const options=data.options??{};
    const layout=data.seed===3701?-1:layoutIndex(data.seed);
    // These settings operate on the finished mesh. Hull construction and paint
    // overrides still go through the generator for the requested seed.
    if(presetSeeds.includes(data.seed) && layout!==8 && (options.layout??layout)===layout &&
       Object.keys(options).every(key=>['layout','symmetry','ratio'].includes(key))){
      try {
        self.postMessage({stage:'读取预设模型'});
        const base=await presetParts(data.seed);
        const loaded=performance.now();
        const parts=batchStaticParts(finishShip(base,data.seed,options));
        await sendShip(parts,{source:'preset',loadMs:loaded-start,generateMs:performance.now()-loaded},data.reducedMotion,options.symmetry==='mirror');
        return;
      } catch { /* Recover using OCCT if the packaged preset cannot be decoded. */ }
    }
    self.postMessage({stage:'加载几何引擎'});
    const {default:init}=await import('./vendor/occt/opencascade.full.js');
    const locateFile=name=>new URL('./vendor/occt/'+name,import.meta.url).href;
    let wasmBinary;
    if(typeof DecompressionStream!=='undefined'){
      try {
        const packed=await fetch(locateFile('opencascade.full.wasm.gzip'));
        if(packed.ok)wasmBinary=await new Response(packed.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      } catch { /* The original SDK binary also works on unprepared local hosts. */ }
    }
    const oc=await init({locateFile,...(wasmBinary?{wasmBinary}:{})});
    const ready=performance.now();
    self.postMessage({stage:'生成船体几何'});
    const parts=batchStaticParts(generate(oc,data.seed,data.options));
    await sendShip(parts,{source:'occt',loadMs:ready-start,generateMs:performance.now()-ready},data.reducedMotion,data.options?.symmetry==='mirror');
  } catch(e){self.postMessage({error:String(e)})}
};
