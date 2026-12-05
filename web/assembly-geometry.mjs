import {stageFloor} from './stage.mjs';

export function prepareAssemblyGeometry(parts,onProgress){
  const size=parts.reduce((n,p)=>n+p.vertices.length*p.placements.length,0);
  const coords=new Float32Array(size*13);let cursor=0;let low=Infinity,high=-Infinity;
  let halfBeam=0;
  for(const part of parts)for(const [x] of part.placements)for(const v of part.vertices){
    halfBeam=Math.max(halfBeam,Math.abs(x+v.position[0]));
  }
  for(const part of parts){
    // Mark only open boundaries and folds, excluding coplanar mesh diagonals.
    const edges=new Map(),faceEdges=[];
    const verts=part.vertices;
    const keys=verts.map(v=>v.position.map(n=>Math.round(n*4096)).join(','));
    for(let i=0;i<verts.length;i+=3){
      for(let corner=0;corner<3;corner++){
        const a=i+(corner+1)%3,b=i+(corner+2)%3;
        const key=keys[a]<keys[b]?keys[a]+';'+keys[b]:keys[b]+';'+keys[a];
        let edge=edges.get(key);
        if(!edge){
          const p=verts[a].position,q=verts[b].position;
          edge={normal:verts[i].normal,length:Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]),
            x:(p[0]+q[0])/2,y:(p[1]+q[1])/2,z:(p[2]+q[2])/2,shared:false,fold:false};
          edges.set(key,edge);
        }else{
          edge.shared=true;
          if(edge.normal.reduce((sum,v,k)=>sum+v*verts[i].normal[k],0)<.966)edge.fold=true;
        }
        faceEdges.push(edge);
      }
    }
    for(const [x,y,z] of part.placements)for(let i=0;i<verts.length;i+=3){
      const delays=[],ends=[],sections=[];
      for(const edge of faceEdges.slice(i,i+3)){
        const mx=edge.x+x,my=edge.y+y,mz=edge.z+z;
        const lateral=Math.abs(mx)/Math.max(.001,halfBeam);
        const bridge=my>.8 && lateral<.36;
        const hangar=lateral>.41;
        sections.push(bridge ? 1 : hangar ? (mx<0 ? 2 : 3) : 0);
        const shortness=1-Math.min(1,edge.length/1.4);
        // Group adjacent fittings by deck and bay so their timing reads at ship scale.
        const wave=(1+Math.sin(mz*1.35+mx*.85+my*1.2))*.5;
        const regionDelay=bridge ? .087 : hangar ? .102 : 0;
        const delay=regionDelay+shortness*.043+wave*.014;
        delays.push(edge.length>=.19 && (!edge.shared || edge.fold)?delay:-1);
        ends.push(((bridge || hangar) ? .235 : .285)+wave*.047+(1-shortness)*.022);
      }
      for(let j=0;j<3;j++){
        const p=verts[i+j].position,h=p[2]+z;
        coords[cursor++]=p[0]+x;coords[cursor++]=p[1]+y;coords[cursor++]=h;
        coords.set(delays,cursor);coords.set(ends,cursor+3);coords.set(sections,cursor+6);
        cursor+=9;coords[cursor++]=part.ignition??-1;
        low=Math.min(low,h);high=Math.max(high,h);
      }
    }
    onProgress?.(cursor/coords.length);
  }
  const floor=stageFloor(parts);
  return {coords,low,high,floorY:floor.vertices[0].position[1],reflectivity:1-floor.color[3]};
}
