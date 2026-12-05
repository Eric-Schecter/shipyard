import {shapeSymmetry} from './symmetry.mjs';
import {basePaint} from './seed.mjs';
import {buildFleetShip} from "./fleet.mjs?v=growth2";
// Cross sections in the XY plane, measured along the longitudinal Z axis.
export function generate(oc,shipSeed=3701,options={}){
  return finishShip(buildShip(oc,shipSeed,options),shipSeed,options);
}

export function finishShip(parts,shipSeed,options){
  const ratio=options.ratio??1;
  if(ratio!==1){
    // Preserve viewport fit: narrow X or shorten Z to attain the requested multiplier.
    const sx=Math.min(1,1/ratio),sz=Math.min(1,ratio);
    for(const part of parts){
      part.placements=part.placements.map(([x,y,z])=>[x*sx,y,z*sz]);
      for(const v of part.vertices){
        const [x,y,z]=v.position,[a,b,c]=v.normal;
        v.position=[x*sx,y,z*sz];
        const n=Math.hypot(a/sx,b,c/sz);
        v.normal=[a/sx/n,b/n,c/sz/n];
      }
      if(part.motion)for(let i=0;i<part.motion.length;i+=4){part.motion[i]*=sx;part.motion[i+2]*=sz;}
    }
  }
  return shapeSymmetry(parts,options.symmetry,shipSeed);
}

function buildShip(oc,shipSeed,options){
  function loft(stations, ring) {
    const builder = new oc.BRepOffsetAPI_ThruSections(true, true, 1e-6);
    for (const [z,w,h,y,cx=0] of stations) {
      const polygon = new oc.BRepBuilderAPI_MakePolygon_1();
      for (const [x,v] of ring) polygon.Add_1(new oc.gp_Pnt_3(cx+x*w, y+v*h, z));
      polygon.Close();
      builder.AddWire(polygon.Wire());
    }
    builder.Build(new oc.Message_ProgressRange_1());
    if (!builder.IsDone()) throw Error('OCCT loft failed');
    return builder.Shape();
  }
  function triangulate(shape) {
    new oc.BRepMesh_IncrementalMesh_2(shape, .015, false, .25, false);
    const vertices = [];
    const faces = new oc.TopExp_Explorer_2(shape,oc.TopAbs_ShapeEnum.TopAbs_FACE,oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    for (;faces.More();faces.Next()) {
      const face = oc.TopoDS.Face_1(faces.Current());
      const location = new oc.TopLoc_Location_1();
      const mesh = oc.BRep_Tool.Triangulation(face,location,0).get();
      const reversed = face.Orientation_1() === oc.TopAbs_Orientation.TopAbs_REVERSED;
      for(let i=1;i<=mesh.NbTriangles();i++){
        const triangle=mesh.Triangle(i);
        const points=(reversed?[1,3,2]:[1,2,3]).map(j=>{
          const p=mesh.Node(triangle.Value(j)).Transformed(location.Transformation());
          return [p.X(),p.Y(),p.Z()];
        });
        const [a,b,c]=points, sub=(p,q)=>p.map((v,k)=>v-q[k]);
        const u=sub(b,a),v=sub(c,a);
        const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
        const length=Math.hypot(...n);
        if(length>1e-12) for(const position of points) vertices.push({position,normal:n.map(x=>x/length)});
      }
    }
    return vertices;
  }
  const armor=[[-.88,1],[.88,1],[1,.68],[1,-.65],[.80,-1],[-.80,-1],[-1,-.65],[-1,.68]];
  const circle=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)]);
  const parts=[];
  const ceramic=options.paint??basePaint(shipSeed), steel=[.030,.034,.037,1], copper=[.11,.10,.083,1];
  const paired=(x,y,z)=>[[-x,y,z],[x,y,z]];
  function add(id,stations,color,placements=[[0,0,0]],ring=armor,emissive=[0,0,0],finish="standard"){
    parts.push({id,vertices:triangulate(loft(stations,ring)),color,placements,emissive,finish});
  }
  if(options.layout!==-1 && (shipSeed!==3701 || options.layout!=null)){buildFleetShip(shipSeed,add,armor,circle,parts,options);return parts;}
  // The dark central girder stays visible between successive armor plates.
  add('keel',[[-2.1,.48,.24,0],[-1.6,.72,.31,0],[-.5,.66,.35,0],[.9,.42,.24,.01],[2.4,.21,.068,-.03],[2.78,.10,.025,-.03]],steel);
  add('aft-armor',[[-1.93,.54,.30,0],[-1.71,.74,.38,0],[-1.12,.78,.38,0],[-.98,.67,.33,0]],ceramic);
  add('shoulder',[[-.94,.70,.34,0],[-.77,.78,.40,.01],[-.10,.65,.38,.025],[.04,.59,.32,.02]],ceramic);
  add('foredeck',[[.10,.61,.32,.02],[.24,.61,.36,.025],[1.06,.43,.27,.02],[1.23,.40,.24,.02]],ceramic);
  add('prow',[[1.30,.40,.235,.02],[1.43,.41,.25,.02],[2.40,.23,.080,-.01],[2.78,.12,.030,-.03]],ceramic);
  add('deck-stripe',[[1.38,.063,.012,.268],[1.45,.068,.014,.274],[2.38,.033,.012,.076]],copper);
  add('bridge-base',[[-.79,.37,.07,.39],[-.64,.42,.12,.43],[-.05,.32,.10,.41],[.23,.21,.05,.35]],steel);
  add('bridge-roof',[[-.65,.37,.05,.54],[-.54,.39,.05,.56],[-.18,.32,.04,.53],[-.06,.27,.03,.50]],ceramic);
  add('docking-spar',[[-.90,1.40,.10,0],[-.70,1.54,.115,0],[-.43,1.32,.08,0]],steel);
  add('forward-spar',[[.17,1.28,.075,0],[.31,1.32,.08,0],[.47,1.20,.045,0]],steel);
  const pods=paired(1.27,0,0);
  add('nacelle',[[-1.86,.29,.29,0],[-1.63,.38,.36,0],[-.72,.35,.31,0],[.52,.26,.23,.025],[1.12,.13,.12,.02]],steel,pods);
  add('pod-hood',[[-1.63,.34,.22,.13],[-1.47,.39,.24,.14],[-.88,.37,.21,.15],[-.76,.32,.16,.15]],ceramic,pods);
  add('pod-band',[[-.73,.34,.20,.13],[-.53,.33,.19,.13]],copper,pods);
  add('pod-nose',[[-.49,.32,.20,.12],[-.34,.34,.20,.13],[.56,.27,.16,.11],[1.19,.11,.08,.05]],ceramic,pods);
  add('nozzle',[[0,.30,.30,0],[-.12,.34,.34,0],[-.23,.28,.28,0],[-.48,.36,.36,0],[-.48,.28,.28,0],[-.24,.17,.17,0]],steel,paired(1.27,0,-1.80),circle);
  add('engine-core',[[0,.17,.17,0],[-.03,.172,.172,0]],[.55,.67,.68,1],paired(1.27,0,-2.045),circle,[.86,1.12,1.16]);
  add('collar',[[0,.306,.306,0],[-.05,.32,.32,0]],copper,paired(1.27,0,-2.13),circle);
  const vents=[], windows=[];
  let seed=shipSeed;
  function next(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  for(let i=0;i<8;i++) for(const side of [-1,1]){
    vents.push([side*1.27,.382,-1.44+i*.073]);
    if(next()>.16)windows.push([side*(.385-i*.009),.503-i*.003,-.58+i*.055]);
  }
  add('radiator-fin',[[0,.21,.017,0],[.026,.21,.017,0]],steel,vents);
  add('bridge-window',[[0,.023,.019,0],[.035,.023,.019,0]],[.48,.55,.56,1],windows,armor,[.53,.64,.66]);
  add('port-light',[[0,.035,.025,0],[.10,.035,.025,0]],copper,[[-1.53,.19,.41]],armor,[1.4,.04,.01]);
  add('starboard-light',[[0,.035,.025,0],[.10,.035,.025,0]],steel,[[1.53,.19,.41]],armor,[.02,1.3,.33]);
  // Subdivide the actual loft facets so armor seams follow the taper on every side.
  const plates=[[],[],[]], finishes=[[.057,.066,.069,1],[.089,.095,.098,1],[.043,.050,.053,1]];
  const subtract=(a,b)=>a.map((v,i)=>v-b[i]);
  function normal(a,b,c){
    const u=subtract(b,a),v=subtract(c,a);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    return n.map(x=>x/Math.hypot(...n));
  }
  function triangle(out,a,b,c){
    const n=normal(a,b,c);
    for(const position of [a,b,c])out.push({position,normal:n});
  }
  function panelBay(front,back,rows,columns,placement){
    rows=Math.max(1,Math.round(rows*(options.density??1)));
    for(let face=0;face<armor.length;face++){
      const start=armor[face],end=armor[(face+1)%armor.length];
      function surface(u,v){
        const mix=(a,b,t)=>a+(b-a)*t;
        const [z,w,h,y]=front.map((a,i)=>mix(a,back[i],v));
        return [placement+mix(start[0],end[0],u)*w,y+mix(start[1],end[1],u)*h,z];
      }
      // The clockwise cross-section makes longitudinal × lateral point outward.
      const outward=normal(surface(0,0),surface(0,1),surface(1,0));
      for(let j=0;j<rows;j++)for(let k=0;k<columns;k++){
        const offset=(j%2)*.12/columns;
        const left=k/columns+.026/columns+(k?offset:0);
        const right=(k+1)/columns-.026/columns+(k+1<columns?offset:0);
        const bottom=(j+.055)/rows,top=(j+.945)/rows;
        const outline=[[left+.035,bottom],[right,bottom],[right,top-.04],[right-.035,top],[left,top],[left,bottom+.04]];
        const cap=outline.map(([u,v])=>surface(u,v).map((x,i)=>x+.012*outward[i]));
        const base=outline.map(([u,v])=>surface(u,v));
        const target=plates[(j+face+k)%3];
        for(let i=1;i<cap.length-1;i++)triangle(target,cap[0],cap[i+1],cap[i]);
        for(let i=0;i<cap.length;i++){
          const n=(i+1)%cap.length;
          triangle(target,base[i],base[n],cap[n]);triangle(target,base[i],cap[n],cap[i]);
        }
      }
    }
  }
  panelBay([.24,.61,.36,.025],[1.06,.43,.27,.02],3,2,0);
  panelBay([1.43,.41,.25,.02],[2.40,.23,.080,-.01],3,2,0);
  panelBay([-.77,.78,.40,.01],[-.10,.65,.38,.025],3,2,0);
  panelBay([-1.71,.74,.38,0],[-1.12,.78,.38,0],2,2,0);
  for(const x of [-1.27,1.27])panelBay([-.34,.34,.20,.13],[.56,.27,.16,.11],3,1,x);
  if(options.paint || shipSeed!==3701)for(let i=0;i<finishes.length;i++)finishes[i]=ceramic.map((v,k)=>k===3?1:Math.min(1,v*[.81,1.22,.65][i]));
  plates.forEach((vertices,i)=>parts.push({id:'armor-tiles-'+i,vertices,color:finishes[i],placements:[[0,0,0]],emissive:[0,0,0]}));
  add('hatch-gasket',[[-.23,.135,.016,0],[-.18,.17,.016,0],[.18,.17,.016,-.026],[.22,.12,.016,-.029]],steel,paired(1.27,.337,.03));
  add('hatch-lid',[[-.19,.115,.021,0],[-.16,.135,.023,0],[.16,.135,.023,-.023],[.18,.10,.021,-.024]],ceramic,paired(1.27,.355,.03));
  add('hatch-latch',[[0,.045,.012,0],[.026,.045,.012,0]],copper,paired(1.27,.375,-.07));
  const actuators=[];
  for(const x of [-1.27,1.27])for(let i=0;i<12;i++){
    const angle=i*Math.PI/6;
    actuators.push([x+.317*Math.cos(angle),.317*Math.sin(angle),-2.16]);
  }
  add('nozzle-actuator',[[0,.025,.025,0],[.035,.032,.032,0],[.18,.024,.024,0],[.24,.033,.033,0]],finishes[2],actuators,circle);
  add('aft-conduit',[[0,.038,.038,0],[.65,.038,.038,0]],copper,paired(.31,.394,-1.76),circle);
  add('service-manifold',[[0,.39,.05,0],[.09,.39,.05,0]],steel,[[0,.39,-1.77],[0,.39,-1.15]]);
  for(const part of parts){
    if(part.color===ceramic || part.id.startsWith('armor-tiles-'))part.finish='armor';
    if(['nozzle','nozzle-actuator','collar'].includes(part.id))part.finish='nozzle';
    if(part.id==='aft-conduit')part.finish='pipe';
  }
  return parts;
}
