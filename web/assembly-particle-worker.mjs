import {particleDisplay} from './assembly-particles.mjs?v=scan-handoff';
let update;
self.onmessage=({data})=>{
  if(data.type==='init')update=particleDisplay(data.canvas,data);
  else update(data);
};
