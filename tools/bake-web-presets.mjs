// Regenerate after editing geometry, finishes or seed defaults.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import init from '../web/vendor/occt/node.js';
import {generate} from '../web/ship.mjs';
import {batchStaticParts} from '../web/batch.mjs';
import {hullCloud} from '../web/point-cloud.mjs';
import {presetSeeds,layoutIndex} from '../web/seed.mjs';
const assetDir=new URL('../web/assets/ships/',import.meta.url);
mkdirSync(assetDir,{recursive:true});
const wasmBinary=readFileSync(new URL('../web/vendor/occt/opencascade.full.wasm',import.meta.url));
const oc=await init({module:{wasmBinary}});
for(const seed of presetSeeds){
  const parts=batchStaticParts(generate(oc,seed));
  writeFileSync(new URL(seed+'.points',assetDir),hullCloud(parts));
  if(layoutIndex(seed)===8)continue; // The ark is generated live; ship only its loading silhouette.
  writeFileSync(new URL(seed+'.json.gz',assetDir),gzipSync(JSON.stringify(parts)));
}
