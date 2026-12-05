import {particleDisplay} from './assembly-particles.mjs?v=hull-drift';
let update;
self.onmessage=({data})=>{
  if(data.type==='init')update=particleDisplay(data.canvas,data);
  else update(data);
};
