import {stageFloor} from '../web/stage.mjs';
import {finishes} from '../web/finishes.mjs';
import init from '../web/vendor/occt/node.js';
import {readFileSync,writeFileSync} from 'node:fs';
import {generate} from '../web/ship.mjs';
const url=new URL('../web/vendor/occt/opencascade.full.wasm',import.meta.url);
const parts=generate(await init({module:{wasmBinary:readFileSync(url)}}),Number(process.argv[3]??3701));
parts.push(stageFloor(parts));
// Native fixture stores the same triangle stream and assembly placements as the worker.
const rows=[parts.length];
for(const p of parts){
  const {metallic,roughness}=finishes[p.finish??"standard"];
  rows.push([p.id,p.vertices.length,p.placements.length,...p.color,...p.emissive,metallic,roughness,p.period??0].join(' '));
  for(const v of p.vertices)rows.push([...v.position,...v.normal].join(' '));
  if(p.motion)rows.push(p.motion.join(" "));
  for(const t of p.placements)rows.push(t.join(' '));
}
writeFileSync(process.argv[2],rows.join('\n')+'\n');
