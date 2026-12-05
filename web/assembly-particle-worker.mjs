import {particleDisplay} from './assembly-particles.mjs';
let update;
self.onmessage=({data})=>{
  if(data.type==='init')update=particleDisplay(data.canvas,data);
  else update(data);
};
