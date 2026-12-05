import {layoutIndex,basePaint} from './seed.mjs';
import {plating} from "./plating.mjs?v=ark-ignition";

// All dimensions are in the same hull-space coordinates as the desktop mesh.
export function buildFleetShip(seed, add, armor, circle, parts, options={}) {
  let state=seed>>>0;
  const random=()=>{state=(state+0x6d2b79f5)>>>0;let n=Math.imul(state^(state>>>15),1|state);n^=n+Math.imul(n^(n>>>7),61|n);return ((n^(n>>>14))>>>0)/4294967296};
  const range=(a,b)=>a+(b-a)*random();
  // Six-digit fleet seeds also draw from the carrier, blade and tripod layouts.
  const layout=options.layout??layoutIndex(seed);
  const type=layout===9?Math.floor(random()*5):[0,1,2,3,4,1,3,2,2][layout];
  // Hull pigment and light spectrum are paired independently of geometry.
  const paint=options.paint??basePaint(seed);
  const spectra=[[.65,.74,.80],[.36,.80,.15],[.48,.78,.77],[.64,.73,.72],[.63,.64,.75]];
  const emission=spectra[type];
  const dark=[.021,.023,.025,1], trim=[.095,.092,.079,1];
  const detail=plating(parts,paint,seed,type,emission,options.density);
  let serial=0, beamCount=0;
  function piece(stations,color,ring=armor,glow=[0,0,0],finish="standard"){
    add('module-'+serial++,stations,color,[[0,0,0]],ring,glow,finish);
  }
  // Match beam roots to drive mounts after the complete layout is known.
  const shells=[], driveRoots=new Set();
  const rootKey=(x,y,z)=>[x,y,z].join(",");
  function beam(x,y,z,length,w,h,dx=0,dy=0,taper=.52,bow=false){
    const beamId=beamCount++;
    const n=Math.floor(range(4,8));
    const profile=Array.from({length:n+1},(_,i)=>{
      const t=i/n,scale=i===n?taper:i===0?.74:range(.84,1.13);
      // Flatten only the forward run; keep plan width and all seed draws intact.
      const wedge=bow?Math.max(0,(t-.60)/.40):0;
      return [z+t*length,w*scale,h*scale*(1-.72*wedge),y+t*dy-.08*h*wedge,x+t*dx];
    });
    const accentedMount=random()<.55; // Preserve the original trim draw and subsequent hull sequence.
    detail.shell(profile,armor,beamId);
    detail.fittings(profile,beamId);
    shells.push({profile,root:rootKey(x,y,z),accentedMount});
    for(let i=0;i<n;i++){
      detail.course(profile[i],profile[i+1],armor,i,beamId,n,bow);
    }
  }
  function engine(x,y,z,r,ignition){
    driveRoots.add(rootKey(x,y,z));
    piece([[z,r,r,y,x],[z-.13,r*1.15,r*1.15,y,x],[z-.28,r*.90,r*.90,y,x],[z-.44,r*1.19,r*1.19,y,x],[z-.44,r*.89,r*.89,y,x],[z-.26,r*.59,r*.59,y,x]],dark,circle,[0,0,0],"nozzle");
    detail.engine(x,y,z,r,ignition);
    piece([[z-.27,r*.58,r*.58,y,x],[z-.29,r*.58,r*.58,y,x]],dark,circle);
  }
  function spar(x1,x2,y,z){
    const w=Math.abs(x2-x1)/2+.09,x=(x1+x2)/2;
    piece([[z-.13,w,.085,y,x],[z+.13,w,.085,y,x]],dark);
  }
  const span=range(.99,1.43), length=range(3.75,4.38);
  if(layout===0){ // Two long forward mandibles and a squat rear command module.
    beam(0,0,-1.55,1.63,.87,.46); engine(0,0,-1.55,.40);
    for(const side of [-1,1]){
      spar(0,side*span,0,-.86);
      beam(side*span,0,-1.25,length,.31,.25,-side*.36,.08,.24,true);
      engine(side*span,0,-1.25,.23);
    }
  }else if(layout===1){ // Asymmetric mining outrigger and short counterweight.
    beam(-.33,0,-1.9,length,.51,.33,0,0,.52,true); engine(-.33,0,-1.9,.34);
    for(const z of [-.83,.27])spar(-.33,span,.05,z);
    beam(span,.08,-1.18,2.65,.56,.48,.13,.16,.68);engine(span,.08,-1.18,.33);
    spar(-1.13,-.33,0,-.62);beam(-1.13,.02,-.92,1.13,.19,.18);
    beam(-.35,.28,-.62,1.1,.26,.24,-.12,.28);
  }else if(layout===2){ // Offset forward crown, joined to an aft drive by a narrow neck.
    beam(0,0,-1.86,length,.28,.23);engine(0,0,-1.86,.25);
    beam(0,0,1.02,.85,1.38,.30,.15,.04,.81,true);
    for(const side of [-1,1]){
      spar(0,side*.65,0,-1.3);
      beam(side*.63,0,-1.70,1.08,.33,.31);engine(side*.63,0,-1.70,.29);
    }
  }else if(layout===3){ // Stacked dorsal and ventral plates around a tall spine.
    beam(0,0,-1.74,length,.48,.34,0,0,.52,true);engine(0,0,-1.74,.34);
    for(const side of [-1,1]){
      beam(0,side*.15,-1.18,1.5,.18,.32,0,side*.94,.82);
      beam(0,side*.97,-.19,1.82,.32,.24,0,side*.17,.28);
      engine(0,side*.97,-.19,.20);
    }
  }else if(layout===4){ // Aft crescent with outward-sweeping banks of drives.
    beam(0,0,-.82,2.84,.54,.31,0,0,.52,true);
    for(const side of [-1,1]){
      beam(side*1.76,0,-1.62,2.38,.34,.25,-side*1.59,.05,.78);
      engine(side*1.76,0,-1.62,.25);
      beam(side*1.03,-.04,-1.13,1.28,.26,.18,-side*.59,.06);
      engine(side*1.03,-.04,-1.13,.18);
    }
  }else if(layout===5){ // Broad flat flight deck with an offset stepped island.
    beam(0,0,-1.70,length,1.04,.19,0,0,.72,true);
    beam(.56,.19,-1.21,1.58,.27,.31,-.06,.12,.60);
    beam(.43,.51,-.92,.84,.16,.22);
    for(const side of [-1,1]){
      beam(side*.64,-.13,-1.83,1.42,.29,.22);
      engine(side*.64,-.13,-1.83,.24);
    }
  }else if(layout===6){ // A narrow axial hull supports a swept vertical blade.
    beam(0,0,-1.66,length,.37,.28,0,0,.30,true);
    engine(0,0,-1.66,.27);
    beam(0,.18,-.80,1.18,.21,.42,0,.64,.76);
    beam(0,.82,.05,.76,.17,.36,0,.56,.37);
    beam(0,-.17,-.92,1.05,.14,.26,0,-.57,.43);
  }else if(layout===7){ // Three forward booms fan out from a common engine block.
    beam(0,0,-1.55,1.58,.91,.42);
    engine(0,0,-1.55,.38);
    beam(0,.16,-.64,length*.86,.27,.24,0,.16,.28,true);
    for(const side of [-1,1]){
      beam(side*.61,-.08,-.74,length*.65,.28,.18,side*span*.78,-.13,.22,true);
    }
  }else if(layout===9 && options.growth===2){
    // Grow from a seed-sized central module. Its proportions, the number of
    // roots, and which existing branch receives each new module vary independently.
    const coreLength=range(.85,3.5),coreWidth=range(.34,1.18),coreHeight=range(.18,.56);
    const coreZ=-coreLength/2;
    beam(0,0,coreZ,coreLength,coreWidth,coreHeight,0,0,range(.24,.92),true);
    const centralDrive=random()<.48;
    if(centralDrive)engine(0,0,coreZ,coreHeight*.94);
    const mirror=options.symmetry==='mirror';
    const branches=[{x:0,y:0,z:coreZ,len:coreLength,dx:0,dy:0}];
    const count=Math.floor(range(3,9)),spread=range(.55,2.15),vertical=range(.15,1.1);
    for(let i=0;i<count;i++){
      const parent=branches[Math.floor(random()*branches.length)];
      const t=range(.12,.86),anchorZ=parent.z+t*parent.len;
      const x=parent.x+t*parent.dx,y=parent.y+t*parent.dy;
      const side=mirror?1:random()<.5?-1:1;
      const paired=!mirror && random()<.38;
      const backwards=random()<.48;
      const limit=backwards?anchorZ+3.3:3.3-anchorZ;
      if(limit<.4)continue;
      const len=Math.min(limit,range(.65,2.6)),reach=range(.22,spread);
      const rise=range(-vertical,vertical),w=range(.16,.47),h=range(.12,.38);
      const taper=range(.2,.88),drive=(!centralDrive && i===0)||random()<.30;
      for(const sign of paired?[side,-side]:[side]){
        const endX=Math.max(-2.5,Math.min(2.5,x+sign*reach));
        const endY=Math.max(-1.3,Math.min(1.45,y+rise));
        const bx=backwards?endX:x,by=backwards?endY:y,bz=backwards?anchorZ-len:anchorZ;
        const dx=backwards?x-endX:endX-x,dy=backwards?y-endY:endY-y;
        beam(bx,by,bz,len,w,h,dx,dy,taper,!backwards);
        if(drive)engine(bx,by,bz,Math.min(w,h)*.87);
        branches.push({x:bx,y:by,z:bz,len,dx,dy});
      }
    }
  }else if(layout===9){ // Original growth recipe for existing links and favorites.
    const spine={x:0,y:0,z:-length/2,len:length,dx:0,dy:0,w:range(.34,.69),h:range(.20,.40)};
    beam(0,0,spine.z,length,spine.w,spine.h,0,0,range(.2,.6),true);
    engine(0,0,spine.z,spine.h*.95);
    const branches=[spine],tiers=Math.floor(range(2,6));
    for(let i=0;i<tiers;i++){
      const parent=branches[Math.floor(random()*branches.length)];
      const t=range(.12,.72),z=parent.z+t*parent.len;
      const x=parent.x+t*parent.dx,y=parent.y+t*parent.dy;
      const side=random()<.5?-1:1,paired=random()<.45;
      const reach=range(.45,1.3),rise=range(-.50,.66),len=range(.8,2.3);
      const w=range(.16,.38),h=range(.12,.30),taper=range(.24,.82);
      for(const sign of paired?[side,-side]:[side]){
        const dx=Math.max(-2.1,Math.min(2.1,x+sign*reach))-x;
        const dy=Math.max(-1.1,Math.min(1.25,y+rise))-y;
        const run=Math.min(len,3.4-z);
        if(run<.35)continue;
        beam(x,y,z,run,w,h,dx,dy,taper,true);
        branches.push({x,y,z,len:run,dx,dy});
      }
    }
  }else{ // Ark: long dorsal city, paired hangar decks and six outboard drives.
    beam(0,0,-6.5,14.4,1.40,.75,0,.04,.23,true);
    beam(0,.64,-4.9,7.6,.85,.45,0,.18,.55);
    beam(0,1.10,-3.7,3.4,.55,.48,0,.16,.65);
    beam(0,1.61,-2.8,1.55,.76,.20);
    engine(0,0,-6.5,.88,0);
    for(const side of [-1,1]){
      beam(side*1.48,-.15,-5.85,11.2,.75,.40,-side*.48,.06,.28,true);
      engine(side*1.48,-.15,-5.85,.59,side<0?1:2);
      for(let bay=0;bay<3;bay++){
        const z=-5.4+bay*3.0,x=side*(2.75-bay*.24);
        spar(side*1.3,x,-.08,z+.8);
        beam(x,-.08,z,2.75,.46,.33,-side*.17,.09,.48,true);
        engine(x,-.08,z,.31);
      }
      beam(side*.81,-.55,-4.7,6.3,.39,.29);
    }
  }
  for(const {profile,root,accentedMount} of shells){
    if(driveRoots.has(root)){
      const [a,b]=profile;
      const at=t=>a.map((value,i)=>value+(b[i]-value)*t);
      // A recessed collar exposes the mechanical joint only at the engine.
      const collar=[a,at(.11)].map(([z,w,h,y,x])=>[z,w*.94,h*.94,y,x]);
      piece(collar,accentedMount?trim:dark);
      piece([at(.11),...profile.slice(1)],paint,armor,[0,0,0],"armor");
    }else{
      piece(profile,paint,armor,[0,0,0],"armor");
    }
  }
  detail.finish();
}
