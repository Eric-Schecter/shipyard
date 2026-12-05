// Clip in ship coordinates: even an instanced part may straddle the centre line.
function mirrorPart(part){
  const vertices=[],motion=[];
  function append(v,side){
    const [x,y,z]=v.position,[nx,ny,nz]=v.normal;
    vertices.push({position:[x*side,y,z],normal:[nx*side,ny,nz]});
    if(v.motion)motion.push(v.motion[0]*side,...v.motion.slice(1));
  }
  for(const offset of part.placements)for(let i=0;i<part.vertices.length;i+=3){
    const tri=part.vertices.slice(i,i+3).map((v,k)=>({
      position:v.position.map((n,j)=>n+offset[j]),normal:v.normal,
      motion:part.motion?.slice(4*(i+k),4*(i+k+1))
    }));
    const poly=[];
    for(let j=0;j<3;j++){
      const a=tri[j],b=tri[(j+1)%3],x=a.position[0],next=b.position[0];
      if(x>=0)poly.push(a);
      if(x*next<0){
        const t=x/(x-next);
        const mix=(u,v)=>u.map((n,k)=>n+t*(v[k]-n));
        const position=mix(a.position,b.position);
        position[0]=0;
        poly.push({position,normal:mix(a.normal,b.normal),motion:a.motion && mix(a.motion,b.motion)});
      }
    }
    const onPlane=poly.every(v=>v.position[0]===0);
    for(let j=1;j+1<poly.length;j++){
      for(const v of [poly[0],poly[j],poly[j+1]])append(v,1);
      if(!onPlane)for(const v of [poly[0],poly[j+1],poly[j]])append(v,-1);
    }
  }
  return {...part,placements:[[0,0,0]],vertices,...(part.motion?{motion}:{})};
}

export function shapeSymmetry(parts,mode,seed){
  if(mode==='mirror')return parts.map(mirrorPart).filter(p=>p.vertices.length);
  if(mode!=='offset')return parts;
  // Stagger port and starboard fore/aft while keeping attachments continuous.
  const skew=(seed%2?1:-1)*(.32+(seed%19)*.012);
  const shift=([x,y,z])=>[x,y,z+skew*x];
  return parts.map(p=>{
    const vertices=p.vertices.map(v=>{
      const [x,y,z]=v.normal,n=[x-skew*z,y,z],length=Math.hypot(...n);
      return {position:shift(v.position),normal:n.map(c=>c/length)};
    });
    const motion=p.motion?.map((n,i)=>i%4===2?n+skew*p.motion[i-2]:n);
    return {...p,vertices,placements:p.placements.map(shift),...(motion?{motion}:{})};
  });
}
