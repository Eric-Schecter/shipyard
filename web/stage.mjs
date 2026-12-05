// Leave a small air gap under the lowest point of the assembled ship.
export function stageFloor(parts){
  let bottom=Infinity;
  for(const part of parts){
    let local=Infinity;
    for(const {position} of part.vertices)local=Math.min(local,position[1]);
    for(const [,y] of part.placements)bottom=Math.min(bottom,local+y);
  }
  const y=bottom-.13;
  const corners=[[-96,y,-96],[-96,y,96],[96,y,96],[96,y,-96]];
  return {id:'studio-floor',color:[.078,.078,.078,.86],emissive:[.025,.025,.025],
    vertices:[0,1,2,0,2,3].map(i=>({position:corners[i],normal:[0,1,0]})),
    placements:[[0,0,0]],finish:'stage'};
}
