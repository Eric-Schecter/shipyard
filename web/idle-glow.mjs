// Bound the memory occupied by the four composited SSAA snapshots.
export const glowCachePixelBudget=4_000_000;

export function idleGlow(canvas,period,onPreview){
  const order=[0,2,1,3], step=period*1000/order.length;
  const layers=new Map();
  let start,clockOffset=0,previewFrame=0,nextCapture=0;

  function composite(elapsed){
    const position=((elapsed-start)/step%4+4)%4;
    const spacing=layers.size===4?1:2;
    const lower=Math.floor(position/spacing)*spacing;
    const upper=(lower+spacing)%4;
    for(const [slot,layer] of layers){
      layer.style.display=slot===lower || slot===upper?'block':'none';
      layer.style.opacity=slot===upper?String((position-lower)/spacing):'1';
    }
    // DOM order controls blending without raising layers above the showroom UI.
    const top=layers.get(upper);
    if(top.previousSibling!==layers.get(lower))layers.get(lower).after(top);
  }
  function preview(now){
    composite(now-clockOffset);
    onPreview();
    previewFrame=requestAnimationFrame(preview);
  }
  function reset(){
    cancelAnimationFrame(previewFrame);
    previewFrame=0;
    for(const layer of layers.values())layer.remove();
    layers.clear();
    start=undefined;
  }
  function capture(){
    if(start===undefined || layers.size===order.length)return;
    const layer=document.createElement('canvas');
    layer.width=canvas.width;
    layer.height=canvas.height;
    layer.setAttribute('aria-hidden','true');
    layer.style.cssText='position:absolute;inset:0;pointer-events:none;will-change:opacity';
    layer.getContext('2d',{alpha:false}).drawImage(canvas,0,0);
    if(layers.size)layer.style.display='none';
    canvas.after(layer);
    layers.set(order[layers.size],layer);
    nextCapture=performance.now()+180;
    if(layers.size===2)previewFrame=requestAnimationFrame(preview);
    if(layers.size===order.length){
      cancelAnimationFrame(previewFrame);
      previewFrame=0;
    }
  }
  return {reset,capture,
    get previewing(){return Boolean(previewFrame)},
    next(now){
      if(start===undefined){start=now;clockOffset=performance.now()-now}
      if(layers.size===order.length){composite(now);return 'composited'}
      if(previewFrame && performance.now()<nextCapture)return 'preview';
      return (start+order[layers.size]*step)/1000;
    }
  };
}
