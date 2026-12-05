import {hullCloud,surfaceCount} from './point-cloud.mjs';
import {batchStaticParts} from './batch.mjs?v=ark-ignition';
import {presetSeeds,layoutIndex} from './seed.mjs';

async function presetParts(seed){
  const response=await fetch(new URL('./assets/ships/'+seed+'.json.gz',import.meta.url));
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
    if(layoutIndex(data.seed)!==8 && presetSeeds.includes(data.seed) && !Object.keys(data.options??{}).length){
      try {
        self.postMessage({stage:'读取预设模型'});
        const parts=await presetParts(data.seed);
        await sendShip(parts,{source:'preset',loadMs:performance.now()-start,generateMs:0},data.reducedMotion);
        return;
      } catch { /* Recover using OCCT if the packaged preset cannot be decoded. */ }
    }
    self.postMessage({stage:'加载几何引擎'});
    const [{default:init},{generate}]=await Promise.all([
      import('./vendor/occt/opencascade.full.js'),import('./ship.mjs?v=growth2')
    ]);
    const oc=await init({locateFile:name=>new URL('./vendor/occt/'+name,import.meta.url).href});
    const ready=performance.now();
    self.postMessage({stage:'生成船体几何'});
    const parts=batchStaticParts(generate(oc,data.seed,data.options));
    await sendShip(parts,{source:'occt',loadMs:ready-start,generateMs:performance.now()-ready},data.reducedMotion,data.options?.symmetry==='mirror');
  } catch(e){self.postMessage({error:String(e)})}
};
