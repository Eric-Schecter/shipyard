import {finishes} from './finishes.mjs';

export async function shipFile(parts,seed){
  const doc={
    asset:{version:'2.0',generator:'Shipyard'},scene:0,scenes:[{nodes:[]}],
    nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[]
  };
  const chunks=[];
  let offset=0;
  function attribute(vertices,key){
    const values=new Float32Array(vertices.length*3);
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<vertices.length;i++){
      values.set(vertices[i][key],i*3);
      if(key==='position')for(let axis=0;axis<3;axis++){
        const value=values[i*3+axis];
        min[axis]=Math.min(min[axis],value);
        max[axis]=Math.max(max[axis],value);
      }
    }
    const bufferView=doc.bufferViews.length;
    doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:values.byteLength,target:34962});
    offset+=values.byteLength;
    chunks.push(values);
    return doc.accessors.push({bufferView,componentType:5126,count:vertices.length,type:'VEC3',
      ...(key==='position'?{min,max}:{})})-1;
  }
  for(const part of parts){
    if(!part.vertices.length || !part.placements.length)continue;
    const finish=finishes[part.finish]??finishes.standard;
    const emission=part.emissive??[0,0,0];
    const strength=Math.max(1,...emission);
    const material={name:part.id,pbrMetallicRoughness:{
      baseColorFactor:part.color.map(value=>Math.min(1,Math.max(0,value))),
      metallicFactor:finish.metallic,roughnessFactor:finish.roughness
    },emissiveFactor:emission.map(value=>value/strength)};
    if(strength>1){
      doc.extensionsUsed=['KHR_materials_emissive_strength'];
      material.extensions={KHR_materials_emissive_strength:{emissiveStrength:strength}};
    }
    const materialIndex=doc.materials.push(material)-1;
    const attributes={POSITION:attribute(part.vertices,'position'),NORMAL:attribute(part.vertices,'normal')};
    const mesh=doc.meshes.push({name:part.id,primitives:[{attributes,material:materialIndex}]})-1;
    for(const translation of part.placements){
      doc.scenes[0].nodes.push(doc.nodes.push({name:part.id,mesh,translation})-1);
    }
  }
  const uri=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(new Blob(chunks,{type:'application/octet-stream'}));
  });
  doc.buffers=[{byteLength:offset,uri}];
  return new File([JSON.stringify(doc)],'ship-'+seed+'.gltf',{type:'model/gltf+json'});
}

export async function exportShip(parts,seed){
  const file=await shipFile(parts,seed);
  const link=document.createElement('a');
  link.href=URL.createObjectURL(file);
  link.download=file.name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30_000);
}
