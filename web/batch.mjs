// Merge single-placement static pieces. Keep repeated meshes instanced and glow independently animated.
export function batchStaticParts(parts){
  const groups=new Map(), result=[];
  for(const part of parts){
    if(part.ignition!==undefined || part.motion || part.placements.length!==1){result.push(part);continue}
    const key=JSON.stringify([part.finish??'standard',part.color,part.emissive]);
    let group=groups.get(key);
    if(!group){
      group={...part,id:'static-'+groups.size,placements:[[0,0,0]],vertices:[]};
      groups.set(key,group);
      result.push(group);
    }
    const [x,y,z]=part.placements[0];
    for(const v of part.vertices){
      if(x||y||z)v.position=[v.position[0]+x,v.position[1]+y,v.position[2]+z];
      group.vertices.push(v);
    }
  }
  return result;
}
