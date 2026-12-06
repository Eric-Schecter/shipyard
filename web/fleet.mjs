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
  function beam(x,y,z,length,w,h,dx=0,dy=0,taper=.52,bow=false,n=Math.floor(range(4,8))){
    const profile=Array.from({length:n+1},(_,i)=>{
      const t=i/n,scale=i===n?taper:i===0?.74:range(.84,1.13);
      // Flatten only the forward run; keep plan width and all seed draws intact.
      const wedge=bow?Math.max(0,(t-.60)/.40):0;
      return [z+t*length,w*scale,h*scale*(1-.72*wedge),y+t*dy-.08*h*wedge,x+t*dx];
    });
    clad(profile,bow);
    return profile;
  }
  function clad(profile,bow){
    const beamId=beamCount++;
    const n=profile.length-1;
    const [z,,,y,x]=profile[0];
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
  }else if(layout===9 && (options.growth>=5 && options.growth<=8)){
    const run=range(3.8,5.6),width=range(.43,.80),height=range(.28,.48);
    const spine=beam(0,0,-run/2,run,width,height,0,0,.34,true,options.hullSteps??7);
    engine(0,0,-run/2,height*.96);
    if(options.growth>=6)detail.equipment(spine,armor,0);
    const probability=(options.branchChance??20)/100,steps=options.branchSteps??4;
    for(let i=0;i<spine.length-1;i++){
      const [z,w,h,y,x]=spine[i].map((v,k)=>(v+spine[i+1][k])/2);
      for(let face=0;face<armor.length;face++){
        const [a,b]=armor[face],[c,d]=armor[(face+1)%armor.length];
        const u=(a+c)/2,v=(b+d)/2;
        if(options.symmetry==='mirror' && u<0)continue;
        const span=Math.hypot((c-a)*w,(d-b)*h),depth=spine[i+1][0]-spine[i][0];
        if(Math.max(span,depth)>4*Math.min(span,depth))continue;
        // Key each draw to its face so increased probability only adds branches.
        let bits=(seed^Math.imul(i+1,0x85ebca6b)^Math.imul(face+1,0xc2b2ae35))>>>0;
        function draw(){
          bits=(bits+0x6d2b79f5)>>>0;
          let n=Math.imul(bits^(bits>>>15),bits|1);
          n^=n+Math.imul(n^(n>>>7),n|61);
          return ((n^(n>>>14))>>>0)/4294967296;
        }
        if(draw()>=probability)continue;
        const nx=(b-d)*h/span,ny=(c-a)*w/span;
        const sweep=(draw()<.5?-1:1)*(.16+.23*draw()),reach=.20+.31*draw();
        const shrink=.68+.18*draw(),radius=Math.min(span,depth)*(.40+.15*draw());
        if(options.growth===8){
          // Work in the face frame: chord runs fore/aft, span follows the
          // outward normal, and thickness runs across the mounting facet.
          const roll=draw(), breadth=span/depth;
          const tipChance=.08+(i===spine.length-2 || breadth<.65?.12:0);
          const towerChance=.14+.65*Math.abs(ny);
          const origin=[x+w*u*.93,y+h*v*.93,z];
          const frame=([chord,thickness,out])=>[nx*out+ny*thickness,ny*out-nx*thickness,chord];
          const station=(t,chord,thickness)=>[t*steps*reach,radius*chord,radius*thickness,0,t*steps*sweep];
          function mounted(rows,color,finish){
            piece(rows,color,armor,[0,0,0],finish);
            for(const vertex of parts[parts.length-1].vertices){
              vertex.position=frame(vertex.position).map((v,j)=>v+origin[j]);
              vertex.normal=frame(vertex.normal);
            }
          }
          if(roll<tipChance){
            mounted([station(0,.82,.7),station(.13,.78,.63),station(.24,.37,.30),
              station(.65,.21,.17),station(1,.045,.04)],paint,'armor');
          }else if(draw()<towerChance){
            const tiers=2+Math.floor(draw()*3);
            for(let level=0;level<tiers;level++){
              const t=level/tiers,end=(level+1)/tiers,foot=1.55*Math.pow(.68,level);
              mounted([station(t,foot,foot*.81),station(t+.06/tiers,foot*1.06,foot*.87),
                station(end-.14/tiers,foot*.89,foot*.72),station(end,foot*.78,foot*.65)],paint,'armor');
              if(level+1<tiers)mounted([station(end-.13/tiers,foot*.94,foot*.77),
                station(end-.04/tiers,foot*.91,foot*.75)],trim,'standard');
            }
          }else{
            const chord=1.75+.75*draw();
            mounted([station(0,chord,1.0),station(.19,chord*1.06,.60),
              station(.56,chord*.79,.40),station(.84,chord*.49,.27),station(1,chord*.17,.13)],paint,'armor');
            // Raised spar on the wing, following the taper instead of encircling it.
            const spar=[station(.12,chord*.16,.24),station(.46,chord*.13,.16),station(.78,chord*.07,.10)];
            for(const row of spar){row[3]=radius*(.68-.49*row[0]/(steps*reach));row[4]-=radius*chord*.28}
            mounted(spar,trim,'standard');
          }
          beamCount++;
          continue;
        }
        if(options.growth===7){
          const joint=.38+.12*draw();
          const station=(t,width,height)=>[z+sweep*steps*t,radius*width,radius*height,
            y+h*v*.93+ny*reach*steps*t,x+w*u*.93+nx*reach*steps*t];
          const ordered=stations=>sweep<0?[...stations].reverse():stations;
          // Broad socket, exposed actuator, lighter outer casing and a short bare tip.
          const socket=[station(0,1.65,1.36),station(.08,1.70,1.38),
            station(joint-.06,1.32,1.10),station(joint,1.19,.98)];
          const sleeve=[station(joint+.14,.94,.78),station(joint+.20,1.02,.82),
            station(.77,.78,.64),station(.80,.52,.44),station(.90,.46,.36),station(1,.12,.10)];
          piece(ordered(socket),paint,armor,[0,0,0],"armor");
          piece(ordered(sleeve),paint,armor,[0,0,0],"armor");
          piece(ordered([station(joint,.76,.59),station(joint+.14,.72,.55)]),dark);
          for(const t of [joint+.025,joint+.085]){
            piece(ordered([station(t,.92,.74),station(t+.026,.92,.74)]),trim);
          }
          detail.equipment(socket,armor,1+i*8+face,true);
          detail.shell(ordered(sleeve.slice(0,3)),armor,beamCount++);
          continue;
        }
        const profile=[[z,radius,radius*.82,y+h*v*.93,x+w*u*.93]];
        for(let k=0;k<steps;k++){
          const [pz,pw,ph,py,px]=profile[k];
          profile.push([pz+sweep,pw*shrink,ph*shrink,py+ny*reach,px+nx*reach]);
        }
        if(options.growth===6)detail.equipment(profile,armor,1+i*8+face,true);
        if(sweep<0)profile.reverse();
        piece(profile,paint,armor,[0,0,0],"armor");
        detail.shell(profile,armor,beamCount++);
      }
    }
  }else if(layout===9 && (options.growth===3 || options.growth===4)){
    const spineLength=range(3.6,5.5),width=range(.38,.78),height=range(.23,.45);
    const spine=beam(0,0,-spineLength/2,spineLength,width,height,0,0,.28,true);
    engine(0,0,-spineLength/2,height*.95);
    const surfaceGrowth=options.growth===4;
    const roots=[spine];
    const mainCount=Math.floor(range(2,4)),total=mainCount+Math.floor(range(1,4));
    for(let branch=0;branch<total;branch++){
      const primary=branch<mainCount;
      const parent=primary?spine:roots[Math.floor(range(0,roots.length))];
      const index=primary?Math.round((.15+.68*(branch+random()*.55)/mainCount)*(parent.length-1)):
        Math.floor(range(.16,.64)*(parent.length-1));
      const [z,pw,ph,y,x]=parent[index];
      const side=options.symmetry==='mirror'||random()<.5?1:-1;
      const upright=random()<.5, direction=random()<.48?-1:1;
      const segments=primary?7:5;
      const length=primary?range(1.8,3.1):range(.65,1.45);
      const lean=range(.25,.75),turn=range(-.45,.55);
      let dx=side*(upright?.19:.82),dy=upright?.85:range(-.26,.32);
      let station=[z,pw*range(.58,.92),ph*range(.72,1.08),y,x];
      if(surfaceGrowth){
        // Seat the root just inside the roof or flank so its first loft overlaps the armor.
        if(upright)station[3]+=ph*.88;
        else station[4]+=side*pw*.88;
      }
      const profile=[station];
      for(let k=1;k<=segments;k++){
        const t=k/segments,step=length/segments;
        dx+=side*(upright?turn:.24)/segments;
        dy+=(upright?.32:turn)/segments;
        const scale=k===1?1.04:k===segments?.32:t<.55?.85:.66;
        station=[station[0]+direction*step*(lean+t*.32),station[1]*scale,
          station[2]*scale,station[3]+dy*step,station[4]+dx*step];
        profile.push(station);
      }
      // Keep the fine tip clear of full-size service fittings.
      const ordered=direction<0?[...profile].reverse():profile;
      piece(ordered,paint,armor,[0,0,0],"armor");
      const rootPanels=profile.slice(0,Math.ceil(segments*.6)+1);
      if(direction<0)rootPanels.reverse();
      detail.shell(rootPanels,armor,beamCount++);
      if(surfaceGrowth && primary && branch===(seed>>>0)%mainCount){
        // Give one main limb a lateral shoulder, clear of its fine outer tip.
        const [az,aw,ah,ay,ax]=profile[2+(seed%2)];
        const reach=length*.44;
        const wing=[
          [az,aw*.85,ah*.86,ay,ax+side*aw*.74],
          [az+direction*.14,aw*.98,ah*.81,ay+.06,ax+side*(aw+reach*.20)],
          [az+direction*.32,aw*.53,ah*.47,ay+.17,ax+side*(aw+reach*.56)],
          [az+direction*.57,aw*.12,ah*.16,ay+.24,ax+side*(aw+reach)]
        ];
        if(direction<0)wing.reverse();
        piece(wing,paint,armor,[0,0,0],"armor");
      }
      roots.push(profile);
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
