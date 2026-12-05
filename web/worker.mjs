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

const engineURL=name=>new URL('./vendor/occt/'+name,import.meta.url).href;

async function downloadEngine(packed,manifest){
  const file='opencascade.full.wasm'+(packed?'.gzip':'');
  const response=await fetch(engineURL(file)+(manifest?'?v='+manifest.version:''),{cache:manifest?'force-cache':'default'});
  if(!response.ok)throw Error('几何引擎下载失败：HTTP '+response.status);
  // fetch exposes decoded bytes when the server adds a transport encoding.
  const total=manifest?.[packed?'packed':'raw'] || (!response.headers.get('Content-Encoding') && Number(response.headers.get('Content-Length')));
  const reader=response.body.getReader(), chunks=[];
  let loaded=0,lastUpdate=-Infinity;
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    chunks.push(value);loaded+=value.byteLength;
    const now=performance.now();
    if(now-lastUpdate>=80){
      self.postMessage({download:{loaded,total}});
      lastUpdate=now;
    }
  }
  self.postMessage({download:{loaded,total:loaded}});
  return new Blob(chunks);
}

// Completed worker jobs: input ready, hull shaped, material batches, point cloud,
// and (unless reduced motion is enabled) scan geometry.
function modelProgress(completed){
  self.postMessage({modelProgress:completed});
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
  modelProgress(4);
  const transfer=[cloud.buffer];
  let assemblyGeometry;
  if(!reducedMotion){
    const {prepareAssemblyGeometry}=await import('./assembly-geometry.mjs?v=progress');
    assemblyGeometry=prepareAssemblyGeometry(parts,fraction=>modelProgress(4+fraction));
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
    const usePreset=presetSeeds.includes(data.seed) && layout!==8 && (options.layout??layout)===layout &&
      Object.keys(options).every(key=>['layout','symmetry','ratio'].includes(key));
    const preset=usePreset?presetParts(data.seed).catch(()=>null):null;
    const manifest=await fetch(engineURL('download.json'),{cache:'no-cache'})
      .then(response=>response.ok?response.json():null).catch(()=>null);
    let packed=typeof DecompressionStream!=='undefined';
    let engine;
    if(packed){
      try {engine=await downloadEngine(true,manifest)}
      catch {packed=false}
    }
    if(!packed)engine=await downloadEngine(false,manifest);
    const base=await preset;
    self.postMessage({modelProgress:0});
    if(base){
      const loaded=performance.now();
      modelProgress(1);
      const shaped=finishShip(base,data.seed,options);
      modelProgress(2);
      const parts=batchStaticParts(shaped);
      modelProgress(3);
      await sendShip(parts,{source:'preset',loadMs:loaded-start,generateMs:performance.now()-loaded},data.reducedMotion,options.symmetry==='mirror');
      return;
    }
    const {default:init}=await import('./vendor/occt/opencascade.full.js');
    let wasmBinary;
    if(packed){
      try {wasmBinary=await new Response(engine.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()}
      catch {engine=await downloadEngine(false,manifest);self.postMessage({modelProgress:0})}
    }
    const oc=await init({locateFile:engineURL,wasmBinary:wasmBinary??await engine.arrayBuffer()});
    const ready=performance.now();
    modelProgress(1);
    const shaped=generate(oc,data.seed,data.options);
    modelProgress(2);
    const parts=batchStaticParts(shaped);
    modelProgress(3);
    await sendShip(parts,{source:'occt',loadMs:ready-start,generateMs:performance.now()-ready},data.reducedMotion,data.options?.symmetry==='mirror');
  } catch(e){self.postMessage({error:String(e)})}
};
