import {buildPlan,updateBearing} from './editions.mjs?v=controls3';
import {idleGlow,glowCachePixelBudget} from './idle-glow.mjs?v=compositor4';
import {scanAssembly,endAssembly,assemblyDistance,assemblyCameraYaw,revealAssembly,hasAssemblyScan} from './assembly.mjs?v=scan-handoff';
import {layoutIndex,shipName,layouts,basePaint,customPaint,paintHex} from './seed.mjs';
import {stageFloor} from './stage.mjs';
import {finishes} from './finishes.mjs';
import {createRenderer,makeProductShowcaseSettings,productShowcaseAntiAliasing} from './vendor/nova/src/Nova.js';
const canvas=document.querySelector('canvas'), status=document.querySelector('footer'), button=document.querySelector('#orbit');
const loading=document.querySelector('#loading');
const scanProgress=loading.querySelector('progress');
const scanPercent=document.querySelector('#loadCount');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const workerJobs=reducedMotion?4:5;
function showModelProgress(completed){
  // After worker preparation, count scene upload, lighting setup and first draw.
  document.querySelector('#loadStage').textContent='生成模型';
  scanProgress.hidden=false;
  scanProgress.setAttribute('aria-label','模型生成进度');
  scanProgress.value=completed/(workerJobs+3);
  scanPercent.value=Math.floor(100*scanProgress.value)+'%';
}
const start=performance.now(), worker=new Worker('./worker.mjs?v=model-progress',{type:'module'});
const shipReady=new Promise((resolve,reject)=>{
  worker.onerror=e=>{worker.terminate();reject(Error(e.message))};
  worker.onmessage=({data})=>{
    if(data.download){
      const {loaded,total}=data.download;
      document.querySelector('#loadStage').textContent='下载几何引擎';
      scanProgress.hidden=false;
      scanProgress.setAttribute('aria-label','几何引擎下载进度');
      if(total>0){
        scanProgress.value=Math.min(1,loaded/total);
        scanPercent.value=Math.floor(100*scanProgress.value)+'%';
      }else{
        scanProgress.removeAttribute('value');
        scanPercent.value=(loaded/1048576).toFixed(1)+' MiB';
      }
      return;
    }
    if(data.modelProgress!==undefined){
      showModelProgress(data.modelProgress);
      return;
    }
    worker.terminate();
    if(data.error)reject(Error(data.error));
    else {
      scanAssembly(data);
      if(document.documentElement.dataset.edition==='yard')buildPlan(data.parts);
      showModelProgress(workerJobs);
      resolve(data);
    }
  };
});
const gpuTiming=new URLSearchParams(location.search).get('gpuTiming')==='1';
const rendererPromise=createRenderer({canvas,gpuTiming,shaderDirectory:new URL('./vendor/nova/assets/',location.href).href});
Promise.all([shipReady,rendererPromise]).then(async ([data,renderer])=>{
    if(gpuTiming)window.shipGpuTiming=()=>renderer.getRasterPassTiming();
    const rendererReady=performance.now();
    const assets=[],instances=[];
    const mode=new URLSearchParams(location.search).get("view") || "final";
    const hybrid=mode==='final' && new URLSearchParams(location.search).get('render')==='hybrid';
    let updateGlow,cache;
    let hull;
    for(const p of data.parts){
      if(p.motion && mode!=="final")continue;
      // Nova 0.10.43 permits pose updates only in raster scenes.
      if(p.motion && !hybrid){
        cache=idleGlow(canvas,p.period,()=>reportFrame(performance.now(),'rendered'));
        const base=Float32Array.from(p.vertices.flatMap(v=>v.position));
        const pose={positions:base.slice(),normals:Float32Array.from(p.vertices.flatMap(v=>v.normal))};
        updateGlow=async seconds=>{
          for(let i=0;i<p.vertices.length;i++){
            const coverage=.5+.44*Math.cos(2*Math.PI*(seconds/p.period-p.motion[4*i+3]));
            for(let k=0;k<3;k++)pose.positions[3*i+k]=base[3*i+k]+coverage*p.motion[4*i+k];
          }
          await renderer.updateSceneGeometry(p.id,pose);
        };
      }
      const material={baseColor:mode==="clay"?[.49,.49,.49,1]:mode==="silhouette"?[.014,.022,.03,1]:p.color,emissive:mode==="final"?p.emissive:[0,0,0],...finishes[mode==="final"?(p.finish??"standard"):"standard"]};
      // Rigid batches already share ship coordinates. A single spatial BVH serves
      // every paint finish and the mirrored hull can reuse the same mesh.
      if(p.id.startsWith('static-') && !p.motion && p.placements.length===1 && p.placements[0].every(v=>v===0)){
        if(!hull){
          hull={vertices:[],materials:[],triangleMaterials:[]};
          assets.push({id:'rigid-hull',sourceSpace:true,geometry:hull});
          instances.push({id:'rigid-hull',assetId:'rigid-hull',castShadow:true,world:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]});
        }
        const slot=hull.materials.push(material)-1;
        for(const vertex of p.vertices)hull.vertices.push(vertex);
        for(let i=0;i<p.vertices.length;i+=3)hull.triangleMaterials.push(slot);
        continue;
      }
      assets.push({id:p.id,sourceSpace:true,geometry:{vertices:p.vertices,materials:[material]}});
      p.placements.forEach(([x,y,z],i)=>instances.push({id:p.id+i,assetId:p.id,castShadow:!p.motion,world:[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1]}));
    }
    if(mode==='final'){
      const floor=stageFloor(data.parts), y=floor.vertices[0].position[1];
      const reflections=hybrid?[]:instances.map(p=>({...p,id:'reflection-'+p.id,castShadow:false,
        world:p.world.map((v,i)=>i===5?-1:i===13?2*y-v:v)}));
      // Shift part of the raster floor's diffuse response into neutral fill
      // so the cast shadow has less contrast. Alpha controls the mirror separately.
      const floorColor=hybrid?[...floor.color.slice(0,3),1]:[.046,.046,.046,floor.color[3]];
      const floorFill=hybrid?floor.emissive:[.052,.052,.052];
      assets.push({id:floor.id,sourceSpace:true,geometry:{vertices:floor.vertices,
        materials:[{baseColor:floorColor,emissive:floorFill,alphaMode:hybrid?'OPAQUE':'BLEND',...finishes.stage}]}});
      instances.push(...reflections,{id:floor.id,assetId:floor.id,castShadow:false});
    }
    await renderer.setScene(assets,instances);
    showModelProgress(workerJobs+1);
    const sceneReady=performance.now();
    renderer.setLighting(mode==='silhouette'?'unlit':'pbr');renderer.setClearColor(mode==='silhouette'?[.75,.78,.78,1]:mode==='final'?[.26,.26,.26,1]:[.027,.038,.052,1]);
    const showroom=mode==='final';
    if(showroom){
      const preset=makeProductShowcaseSettings();
      await renderer.loadEnvironment(new URL('./assets/CleanStudio.nenv',location.href).href);
      renderer.setEnvironment({rotation:-32,intensity:.70,backgroundIntensity:0,showBackground:false});
      renderer.setLights([
        {id:'softbox',type:'rectangle',position:[-1.4,5,0.8],direction:[1.4,-5,-0.8],up:[0,0,1],width:3.6,height:4.6,color:[1,.93,.85],intensity:8,castShadow:true},
        {id:'strip',type:'rectangle',position:[2.4,1.1,-.6],direction:[-2.4,-1.1,.6],up:[0,0,1],width:.32,height:5.2,color:[.71,.86,1],intensity:16,castShadow:false},
        {id:'tail-rim',direction:[-.65,.32,-1],color:[.77,.83,1],intensity:2.2,castShadow:false},
      ]);
      renderer.setShadows({...preset.shadows,halfResolution:true,samples:hybrid?4:1,enabled:!hasAssemblyScan()});
      renderer.setPostProcessing(preset.postProcessing);
      if(hybrid){
        renderer.setRenderMode('hybrid');
        renderer.setHybrid({shadows:!hasAssemblyScan(),shadowSamples:4,halfResolutionShadows:true,
          reflections:true,reflectionStrength:.18});
      }

    }
    showModelProgress(workerJobs+2);
    const lightingReady=performance.now();
    const scanPresentation=showroom && hasAssemblyScan();
    renderer.setCamera({yaw:assemblyCameraYaw(),pitch:32,distance:assemblyDistance});
    // The showroom uses reflected geometry below a translucent floor. Keep its
    // camera on the viewing side, including at maximum orbit distance.
    renderer.enableOrbitControls(showroom ? {onChange(camera){
      if(camera.pitch<3)renderer.setCamera({...camera,pitch:3});
    }} : {});
    renderer.setContinuousRendering(false);
    let spin=false, previous=0, first=true;
    function setSpin(value){
      spin=value;
      button.setAttribute('aria-pressed',String(value));
      button.title=value?'停止自动环绕':'开始自动环绕';
    }
    button.hidden=false;
    button.onclick=()=>setSpin(!spin);
    let dragging=false;
    canvas.addEventListener('pointerdown',event=>{
      if(!loading.hidden || !event.isPrimary || event.button!==0)return;
      dragging=true;
      canvas.classList.add('rotating');
      cache?.reset();
      setSpin(false);
    },true);
    for(const type of ['pointerup','pointercancel','lostpointercapture']){
      canvas.addEventListener(type,()=>{dragging=false;canvas.classList.remove('rotating')});
    }
    let interactiveShadows=false;
    let lastGlow=-Infinity, lastWheel=-Infinity;
    canvas.addEventListener('wheel',()=>{lastWheel=performance.now()},{passive:true});
    const fpsLabel=document.querySelector('#fps');
    let sampleStart=performance.now(), frames=0, sceneFrames=0, idle=false;
    function resetSample(){frames=0;sceneFrames=0;sampleStart=performance.now()}
    document.addEventListener('visibilitychange',resetSample);
    function reportIdle(now,glowUpdated){
      if(document.hidden)return;
      if(!idle){
        idle=true;
        resetSample();
        fpsLabel.title='静止 · 整船重绘 0 次/秒 · 光效更新统计中';
      }
      const fullSpeed='60 FPS';
      if(fpsLabel.textContent!==fullSpeed)fpsLabel.textContent=fullSpeed;
      if(glowUpdated)frames++;
      const elapsed=now-sampleStart;
      if(elapsed>=1000){
        fpsLabel.title='静止 · 整船重绘 0 次/秒 · 光效更新 '+(frames*1000/elapsed).toFixed(1)+' 次/秒';
        resetSample();
      }
    }
    const glowStart=performance.now();
    let lastWidth=-1, lastHeight=-1, lastRatio=0;
    // Adjust only during sustained interaction. A dead band avoids repeated target reallocations.
    let aaMethod;
    let motionScale=1.2, drawTime=0, drawCount=0, windowStart=0;
    function reportFrame(end,result,stage='静止光效合成'){
      if(first)resetSample();
      else if(result!=='skipped' && !document.hidden){
        frames++;
        if(end-sampleStart>=1000){
          const duration=(end-sampleStart)/1000;
          fpsLabel.textContent=Math.min(60,frames/duration).toFixed(1)+' FPS';
          fpsLabel.title=stage+' · 整船重绘 '+(sceneFrames/duration).toFixed(1)+' 次/秒';
          resetSample();
        }
      }
    }
    let handoff;
    function holdFrame(){
      if(handoff)return;
      const snapshot=document.createElement('canvas');
      snapshot.id='assembly-handoff';
      snapshot.setAttribute('aria-hidden','true');
      snapshot.style.cssText='position:absolute;inset:0;pointer-events:none';
      snapshot.width=canvas.width;snapshot.height=canvas.height;
      snapshot.getContext('2d').drawImage(canvas,0,0);
      canvas.after(snapshot);
      handoff=snapshot;
    }
    async function frame(now){
      const interacting=spin || dragging || now-lastWheel<180;
      const ratio=window.devicePixelRatio || 1;
      const width=canvas.clientWidth, height=canvas.clientHeight;
      const glowDue=updateGlow && now-lastGlow>=100;
      const resized=width!==lastWidth || height!==lastHeight || ratio!==lastRatio;
      if(cache && (resized || (interacting && !interactiveShadows)))cache.reset();
      const phase=cache && !first && !interacting ? cache.next(now-glowStart) : 'live';
      if(phase==='composited' || phase==='preview'){
        if(phase==='composited')reportIdle(performance.now(),true);
        requestAnimationFrame(t=>frame(t).catch(showError));return;
      }
      const dirty=typeof phase==='number' || first || (showroom && !interacting && aaMethod!=='ssaa') || interacting || interactiveShadows || glowDue ||
        width!==lastWidth || height!==lastHeight || ratio!==lastRatio;
      if(!dirty){
        if(!updateGlow)reportIdle(performance.now(),false);
        requestAnimationFrame(t=>frame(t).catch(showError));
        return;
      }
      if(idle){
        idle=false;
        fpsLabel.removeAttribute('title');
        resetSample();
      }
      lastWidth=width;lastHeight=height;lastRatio=ratio;
      if(!interacting || !interactiveShadows){
        motionScale=1.2;drawTime=0;drawCount=0;windowStart=now;
      }
      if(showroom && interacting!==interactiveShadows){
        interactiveShadows=interacting;
        if(hybrid){
          renderer.setShadows({samples:interacting?1:4});
          renderer.setHybrid({shadowSamples:interacting?1:4});
        }
      }
      // Resolve subpixel hull and panel edges with extra samples once the camera settles.
      const method=first || interacting ? 'fxaa' : 'ssaa';
      if(showroom && method!==aaMethod){
        renderer.setAntiAliasing({...productShowcaseAntiAliasing(interacting),method});
        aaMethod=method;
      }
      const pixelRatio=ratio;
      const targetScale=first ? (scanPresentation ? .85 : 1) : interacting ? motionScale : 1.5;
      // Keep the settled glow phases cacheable on large HiDPI displays.
      // Reserve a pixel on each axis for Nova's rounded texture dimensions.
      const cacheScale=cache && !first && !interacting
        ? Math.sqrt(glowCachePixelBudget/((width+1)*(height+1))) : Infinity;
      renderer.setRenderScale(Math.min(1,targetScale/pixelRatio,cacheScale/pixelRatio));
      if(spin){const camera=renderer.getCamera();renderer.setCamera({...camera,yaw:camera.yaw+Math.min(now-previous,100)*.042})}
      updateBearing(renderer.getCamera().yaw);
      previous=now;
      // These light patterns take several seconds per cycle.
      if(glowDue || typeof phase==='number'){
        await updateGlow(typeof phase==='number'?phase:(now-glowStart)/1000);
        lastGlow=now;
      }
      const drawStart=performance.now();
      // Reserve the next display tick as soon as the orbit frame is submitted.
      // Orbit keeps at most two GPU frames in flight. Captures wait for completion.
      let orbitTick;
      const submitted=first && !scanPresentation ? holdFrame : spin ? ()=>{
        orbitTick=new Promise(resolve=>requestAnimationFrame(resolve));
      } : typeof phase==='number' ? cache.capture : undefined;
      const result=await renderer.drawFrame(submitted, { overlap: spin });
      if(first && result==='skipped'){
        requestAnimationFrame(t=>frame(t).catch(showError));
        return;
      }
      if(!first && handoff && result==='rendered'){
        handoff.remove();
        handoff=undefined;
      }
      const end=performance.now();
      if(showroom && interacting && result!=='skipped'){
        drawTime+=end-drawStart;
        drawCount++;
        if(end-windowStart>=600 && drawCount>=5){
          const mean=drawTime/drawCount;
          if(mean>17)motionScale=Math.max(.9,motionScale-.1);
          else if(mean<9)motionScale=Math.min(1.2,motionScale+.1);
          drawTime=0;drawCount=0;windowStart=end;
        }
      }
      if(result==='rendered')sceneFrames++;
      if(!cache?.previewing)reportFrame(end,result,spin?'自动环绕':dragging?'拖动':typeof phase==='number'?'建立光效缓存':'场景绘制');
      if(first){
        first=false;const firstFrameMs=end-start;
        showModelProgress(workerJobs+3);
        if(hasAssemblyScan()){
          document.querySelector('#loadStage').textContent='装甲扫描';
          scanProgress.value=0;
          scanProgress.setAttribute('aria-label','装甲扫描进度');
          scanProgress.hidden=false;
          scanPercent.value='0%';
        }
        await revealAssembly(renderer,t=>{
          scanProgress.value=t;
          scanPercent.value=Math.floor(100*t)+'%';
          const line=document.querySelector('#planScan');
          line.hidden=false;
          line.style.left=(100*t)+'%';
        },holdFrame);
        document.querySelector('#planScan').hidden=true;
        updateBearing(renderer.getCamera().yaw);
        loading.hidden=true;
        shipReadyToSave=true;refreshFavorites();
        const exportButton=document.querySelector('#exportShip');
        const editButton=field('editShip');
        editButton.disabled=false;
        editButton.onclick=()=>openEditor(editButton,data.parts,seed);
        exportButton.disabled=false;
        exportButton.onclick=async()=>{
          exportButton.disabled=true;
          try{
            const {exportShip}=await import('./export-gltf.mjs');
            await exportShip(data.parts,seed);
          }catch(error){
            status.textContent='导出失败：'+error.message;
          }finally{exportButton.disabled=false}
        };
        if(scanPresentation){
          renderer.setShadows({enabled:true});
          if(hybrid)renderer.setHybrid({shadows:true});
        }
        resetSample();
        status.textContent='';console.info('Shipyard timings',JSON.stringify({source:data.source,loadMs:data.loadMs,generateMs:data.generateMs,sceneMs:sceneReady-rendererReady,lightingMs:lightingReady-sceneReady,drawMs:end-lightingReady,navigationMs:performance.now(),firstFrameMs}))}
      if(orbitTick && spin){
        await orbitTick;
        void frame(performance.now()).catch(showError);
      }else requestAnimationFrame(t=>frame(t).catch(showError));
    }
    await frame(performance.now());
}).catch(showError);
function showError(e){endAssembly(true);loading.hidden=true;button.hidden=true;status.textContent=e.message;console.error(e)}
const params=new URLSearchParams(location.search);
const raw=params.get('seed');
const seed=raw && /^\d{1,10}$/.test(raw) && Number(raw)<=0xffffffff ? Number(raw) : 3701;
const input=document.querySelector('#seed'), preset=document.querySelector('#preset');
input.value=seed;
const field=id=>document.getElementById(id);
const layout=field('layout'), color=field('color');
layouts.forEach((name,i)=>layout.add(new Option(name,String(i))));
layout.value=params.get('layout')??'';
if(layout.selectedIndex<0)layout.value='';
const options={};
const symmetry=field('symmetry');
const savedSymmetry=params.get('symmetry');
symmetry.checked=savedSymmetry!=='original' && savedSymmetry!=='offset';
// Keep historical offset ships reproducible; new generations use the visible choice.
if(savedSymmetry==='offset')options.symmetry='offset';
else if(symmetry.checked)options.symmetry='mirror';
if(layout.value!=='')options.layout=Number(layout.value);
if(options.layout===9 && ['2','3','4','5','6','7','8'].includes(params.get('growth')))options.growth=Number(params.get('growth'));
const growthKeys=['hullSteps','branchChance','branchSteps'];
function showGrowthControls(){field('growthControls').hidden=layout.value!=='9'}
layout.addEventListener('change',showGrowthControls);
showGrowthControls();
for(const key of growthKeys){
  const control=field(key),raw=params.get(key),value=Number(raw);
  if(options.growth>=5 && raw && Number.isInteger(value) && value>=Number(control.min) && value<=Number(control.max))control.value=raw;
  if(options.growth>=5)options[key]=Number(control.value);
  const update=()=>field(key+'Value').textContent=control.value+(key==='branchChance'?'%':'');
  control.oninput=update;
  update();
}
const title=options.layout==null?shipName(seed):layouts[options.layout]??'原型';
field('current').textContent=title;
field('serial').textContent=String(seed);
for(const key of ['ratio','density']){
  const control=field(key);
  const value=Number(params.get(key));
  if(value>=Number(control.min) && value<=Number(control.max))control.value=value;
  if(Number(control.value)!==1)options[key]=Number(control.value);
  const refresh=()=>field(key+'Value').textContent=key==='ratio'
    ? Number(control.value).toFixed(2)+' ×' : Math.round(control.value*100)+'%';
  control.oninput=refresh;
  field(key+'Reset').onclick=()=>{control.value=1;refresh()};
  refresh();
}
let picked=customPaint(params.get('color'))?'#'+params.get('color'):null;
if(picked)options.paint=customPaint(picked.slice(1));
function refreshColor(){
  color.value=picked??paintHex(basePaint(Number(input.value)));
  field('colorMode').textContent=picked?'已指定':'随种子';
}
color.oninput=()=>{picked=color.value;refreshColor()};
field('colorReset').onclick=()=>{picked=null;refreshColor()};
refreshColor();
// Snapshot the generated configuration before the form can be edited.
const generated=new URLSearchParams({seed:String(seed)});
if(options.growth)generated.set('growth',String(options.growth));
if(options.layout!==undefined)generated.set('layout',String(options.layout));
for(const key of ['ratio','density',...growthKeys])if(options[key]!==undefined)generated.set(key,String(options[key]));
if(options.symmetry)generated.set('symmetry',options.symmetry);
if(picked)generated.set('color',picked.slice(1).toLowerCase());
const prefix='shipyard.favorite.v1:';
const favoriteKey=prefix+generated.toString();
const saveButton=field('saveShip');
let shipReadyToSave=false;
function refreshFavorites(){
  const group=field('favorites');
  const previous=preset.value;
  group.replaceChildren();
  try{
    for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix)).sort()){
      group.append(new Option(localStorage.getItem(key),key));
    }
    const saved=localStorage.getItem(favoriteKey)!==null;
    saveButton.textContent=saved?'已收藏':'收藏当前飞船';
    saveButton.disabled=saved || !shipReadyToSave;
    if(saved && input.value===String(seed))preset.value=favoriteKey;
    else preset.value=previous;
  }catch{
    saveButton.disabled=true;
    saveButton.textContent='无法访问本地收藏';
  }
}
saveButton.onclick=()=>{
  const variants=[options.symmetry && (options.symmetry==='mirror'?'左右一致':'左右错位'),options.ratio && '长宽比 '+options.ratio,options.density && '密度 '+options.density,generated.get('color') && '#'+generated.get('color')].filter(Boolean);
  try{
    localStorage.setItem(favoriteKey,[title,seed,...variants].join(' · '));
    refreshFavorites();
  }catch{saveButton.textContent='保存失败，点击重试'}
};
window.addEventListener('storage',event=>{
  if(event.key===null || event.key.startsWith(prefix))refreshFavorites();
});
function validateSeed(){
  const valid=/^\d{1,10}$/.test(input.value) && Number(input.value)<=0xffffffff;
  input.setCustomValidity(valid?'':'请输入 0–4294967295 范围内的整数');
  const seedLayout=Number(input.value)===3701?-1:layoutIndex(Number(input.value));
  preset.value=valid && (layout.value==='' || Number(layout.value)===seedLayout) && Array.from(preset.options).some(o=>o.value===String(Number(input.value)))
    ? String(Number(input.value)) : '';
  return valid;
}
function regenerate(value,randomize=false){
  const url=new URL(location.href);
  url.searchParams.set('seed',String(value));
  const selectedLayout=layout.value || (randomize?'9':'');
  if(selectedLayout==='9')url.searchParams.set('growth','8');
  else url.searchParams.delete('growth');
  for(const key of growthKeys){
    if(selectedLayout==='9')url.searchParams.set(key,field(key).value);
    else url.searchParams.delete(key);
  }
  for(const [key,v] of Object.entries({layout:selectedLayout,symmetry:symmetry.checked?'mirror':'original',ratio:field('ratio').value,density:field('density').value,color:picked?.slice(1)})){
    if(!v || ((key==='ratio'||key==='density') && Number(v)===1))url.searchParams.delete(key);
    else url.searchParams.set(key,v);
  }
  location.assign(url.href);
}
input.oninput=()=>{if(validateSeed())refreshColor()};
validateSeed();
refreshFavorites();
input.form.onsubmit=e=>{
  e.preventDefault();
  if(validateSeed())regenerate(Number(input.value));
  else input.reportValidity();
};
preset.onchange=()=>{
  if(preset.value.startsWith(prefix)){
    const saved=new URLSearchParams(preset.value.slice(prefix.length));
    const url=new URL(location.href);
    for(const key of ['seed','layout','growth','symmetry','ratio','density','color',...growthKeys]){
      if(saved.has(key))url.searchParams.set(key,saved.get(key));
      else url.searchParams.delete(key);
    }
    if(!saved.has('symmetry'))url.searchParams.set('symmetry','original');
    location.assign(url.href);
  }else if(preset.value){
    layout.value='';
    regenerate(Number(preset.value));
  }
  else input.focus();
};
document.querySelector('#random').onclick=()=>regenerate(crypto.getRandomValues(new Uint32Array(1))[0],true);
worker.postMessage({seed,options,reducedMotion});

function openEditor(button,parts,seed){
  const local=location.hostname==='127.0.0.1' && params.get('editor')==='local';
  const editor=new URL(local?'http://127.0.0.1:5173/':'https://eric-schecter.github.io/nova-editor/');
  editor.searchParams.set('shipyard',location.origin);
  const popup=window.open(editor.href,'_blank');
  if(!popup){
    button.textContent='请允许弹窗后重试';
    return;
  }
  button.disabled=true;
  button.textContent='正在连接 Nova Editor…';
  function finish(label){
    clearTimeout(timeout);
    window.removeEventListener('message',send);
    button.disabled=false;
    button.textContent=label;
  }
  async function send(event){
    if(event.origin!==editor.origin || event.source!==popup || event.data?.type!=='nova-editor-ready')return;
    window.removeEventListener('message',send);
    clearTimeout(timeout);
    try{
      const {shipFile}=await import('./export-gltf.mjs');
      const file=await shipFile(parts,seed);
      if(file.size>128*1024*1024)return finish('模型超过 128 MiB');
      if(popup.closed)return finish('在线编辑');
      popup.postMessage({type:'shipyard-model',file},editor.origin);
      finish('在线编辑');
    }catch{
      finish('传输失败，点击重试');
    }
  }
  const timeout=setTimeout(()=>finish('编辑器未连接，点击重试'),30000);
  window.addEventListener('message',send);
}
