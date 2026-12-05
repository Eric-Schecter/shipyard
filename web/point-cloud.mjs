// Stratified surface samples keep large hull plates visible beside fine tessellated fittings.
export const surfaceCount=2000;
export function hullCloud(parts){
  const faces=[];
  let area=0, state=815;
  const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  for(const {vertices,placements,motion} of parts){
    if(motion)continue;
    for(const offset of placements)for(let i=0;i+2<vertices.length;i+=3){
      const [a,b,c]=[vertices[i].position,vertices[i+1].position,vertices[i+2].position];
      const u=b.map((v,k)=>v-a[k]),v=c.map((n,k)=>n-a[k]);
      area+=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]);
      faces.push({a,u,v,offset,end:area});
    }
  }
  if(!area)return new Int16Array();
  const count=surfaceCount, points=new Int16Array(count*3);
  let face=0;
  for(let i=0;i<count;i++){
    const target=area*(i+random())/count;
    while(face+1<faces.length && faces[face].end<target)face++;
    const {a,u,v,offset}=faces[face];
    const r=Math.sqrt(random()),t=random();
    for(let k=0;k<3;k++)points[i*3+k]=Math.round(1024*(offset[k]+a[k]+r*((1-t)*u[k]+t*v[k])));
  }
  // Retain boundary and crease edges; discard coplanar triangulation diagonals.
  const edges=new Map();
  const key=p=>p.map(v=>Math.round(v*4096)).join(',');
  for(const {vertices,placements,motion} of parts){
    if(motion)continue;
    for(const offset of placements)for(let i=0;i+2<vertices.length;i+=3){
      const tri=vertices.slice(i,i+3).map(v=>v.position.map((n,k)=>n+offset[k]));
      const n=vertices[i].normal;
      for(let j=0;j<3;j++){
        const a=tri[j],b=tri[(j+1)%3],length=Math.hypot(...b.map((v,k)=>v-a[k]));
        if(length<.19)continue;
        const ka=key(a),kb=key(b),id=ka<kb?ka+';'+kb:kb+';'+ka;
        const e=edges.get(id);
        if(e){
          e.shared=true;
          if(e.normal.reduce((sum,v,k)=>sum+v*n[k],0)<.966)e.crease=true;
        }else edges.set(id,{a,b,length,normal:n});
      }
    }
  }
  const lines=[...edges.values()].filter(e=>!e.shared || e.crease);
  const total=lines.reduce((sum,e)=>sum+e.length,0);
  if(!total)return points;
  const extra=3200,result=new Int16Array((count+extra)*3);
  result.set(points);
  let index=0,offset=0;
  for(let i=0;i<extra;i++){
    const along=(i+.5)*total/extra;
    while(index+1<lines.length && along>offset+lines[index].length)offset+=lines[index++].length;
    const {a,b,length}=lines[index],t=(along-offset)/length;
    for(let k=0;k<3;k++)result[(count+i)*3+k]=Math.round(1024*(a[k]+(b[k]-a[k])*t));
  }
  return result;
}
