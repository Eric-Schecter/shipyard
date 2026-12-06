// Detail meshes share material batches; a ship needs one asset per finish.
export function plating(parts, paint, seed, type, emission, density=1) {
  const batches=new Map();
  const palette={channel:[.018,.032,.041,1],piston:[.32,.34,.33,1],panel:paint.map((v,i)=>i===3?1:v*.77),ivory:paint.map((v,i)=>i===3?1:v*.94+.028),
    recess:[.027,.030,.032,1],alloy:[.080,.087,.088,1],amber:[.117,.108,.091,1],glass:[...emission.map(v=>Math.min(1,v)),1]};
  const glow={
    glass:[[.61,.64,.77],[.65,.60,.77],[.62,.77,.78]][type]??emission,
    filament:[[.16,.23,.26],[.17,.22,.13],[.20,.21,.29]][type]??emission,
    exhaust:[[1.26,1.36,1.42],[.45,1.77,.14],[.49,1.32,1.14]][type]??emission,
  };
  const moving=[], motion=[];
  // A brighter strip sweeps over a permanently lit bed. Both stay inside the
  // same aperture; only the fraction covered by the brighter finish changes.
  function luminousQuad(points,opposite,phases){
    const start=moving.length;
    triangle(moving,points[0],points[1],points[2]);
    triangle(moving,points[0],points[2],points[3]);
    if(moving.length!==start+6){moving.length=start;return;}
    for(const i of [0,1,2,0,2,3]){
      motion.push(...opposite[i].map((v,k)=>v-points[i][k]),phases[i]);
    }
  }
  function triangle(vertices,a,b,c){
    const u=b.map((s,i)=>s-a[i]),v=c.map((s,i)=>s-a[i]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const length=Math.hypot(...n);
    if(length<1e-10)return;
    const normal=n.map(s=>s/length);
    for(const position of [a,b,c])vertices.push({position,normal});
  }
  // Each shoe has clipped corners and a bevel between its foot and cap.
  function shoe(map,u,v,w,h,depth,finish){
    if(!batches.has(finish))batches.set(finish,[]);
    const vertices=batches.get(finish);
    const outline=[[-.76,-1],[.76,-1],[1,-.72],[1,.72],[.76,1],[-.76,1],[-1,.72],[-1,-.72]];
    const ring=(scale,d)=>outline.map(([x,y])=>map(u+x*w*scale,v+y*h*scale,d));
    const base=ring(1,depth*.12),cap=ring(.90,depth);
    for(let i=1;i<7;i++)triangle(vertices,cap[0],cap[i+1],cap[i]);
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      triangle(vertices,base[i],base[j],cap[j]);triangle(vertices,base[i],cap[j],cap[i]);
    }
  }
  // Local keyed samples keep detail edits independent of hull generation.
  function sample(key){
    let n=(seed ^ Math.imul(key+1,0x9e3779b1))>>>0;
    n=Math.imul(n^(n>>>16),0x21f0aaad);
    n=Math.imul(n^(n>>>15),0x735a2d97);
    return ((n^(n>>>15))>>>0)/4294967296;
  }
  function course(a,b,armor,index,beamId,count,bow){
    for(const face of [0,1,2,4,6,7]){
      const p=armor[face],q=armor[(face+1)%armor.length];
      function surface(u,v,d){
        const [z,w,h,y,x]=a.map((t,i)=>t+(b[i]-t)*v);
        const px=p[0]+(q[0]-p[0])*u,py=p[1]+(q[1]-p[1])*u;
        const nx=-(q[1]-p[1])*h,ny=(q[0]-p[0])*w,n=Math.hypot(nx,ny);
        return [x+w*px+nx*d/n,y+h*py+ny*d/n,z];
      }
      const depth=Math.min(.03,a[2]*.12);
      const key=((beamId*16+index)*8+face)*12;
      if(density<1 && sample(key+9)>density)continue;
      const roll=sample(key), offset=(sample(key+1)-.5)*.18;
      const center=.5+offset, finish=sample(key+2)<.68?'panel':'alloy';
      const bars=3+Math.floor(sample(key+3)*5);
      const wideCrown=type===2 && beamId===1;
      const workPod=type===1 && beamId===1;
      const longArm=type===0 && bow;
      // Narrow chines and the leading edge are kept clear of equipment.
      if(face===1 || face===7 || (bow && index===count-1 && face!==0))continue;
      if(density>1 && sample(key+10)<density-1){
        // Secondary fasteners sit outside the existing hatch footprint.
        for(const u of [.09,.91])for(const v of [.16,.84])
          shoe(surface,u,v,.027,.025,depth*1.4,'alloy');
      }
      if(face!==0){
        if(roll<.32)continue;
        if(face!==4 && (wideCrown || roll>.80)){
          shoe(surface,.52,.46,.16,.35,depth,'recess');
          const panes=type===0?2:bars;
          for(let i=0;i<panes;i++){
            if(type===1 && i%3===2)continue;
            shoe(surface,.52,.19+.53*i/(panes-1),type===2?.095:.067,type===0?.075:.032,depth*1.5,'glass');
          }
        }else{
          shoe(surface,center,.49,.26,.39,depth,finish);
          if(roll>.61)shoe(surface,center,.68,.17,.022,depth*1.6,'amber');
        }
      }else if(wideCrown){
        // Transverse sensor strips break across the broad hammerhead.
        const split=.32+.28*sample(key+4);
        shoe(surface,split/2+.04,.48,split/2-.035,.38,depth,'ivory');
        shoe(surface,(1+split)/2,.50,(1-split)/2-.04,.22,depth,'recess');
        for(let i=0;i<bars;i++)
          shoe(surface,split+.09+(1-split-.18)*i/(bars-1),.50,.013,.15,depth*1.6,'glass');
      }else if(workPod || (index===0 && !longArm)){
        shoe(surface,center,.48,.37,.35,depth,'recess');
        for(let i=0;i<bars;i++)
          shoe(surface,center-.28+.56*i/(bars-1),.48,.021,.29,depth*2,i===0?'amber':'alloy');
        shoe(surface,center,.72,.34,.027,depth*2.2,'ivory');
      }else if(longArm || (bow && index>=count-2)){
        // Overlapping diagonal shields follow the forward run.
        const swept=(u,v,d)=>surface(u,v+(u-.5)*.22,d);
        shoe(swept,center,.51,.37,.31,depth*1.5,finish);
        if(roll>.38)shoe(swept,center-.17,.46,.031,.22,depth*2,'amber');
      }else if(roll<.44){
        const hatchWidth=.19+.12*sample(key+5);
        shoe(surface,center,.48,hatchWidth+.05,.35,depth,'recess');
        shoe(surface,center,.48,hatchWidth,.29,depth*2,'ivory');
        shoe(surface,center,.66,.09,.027,depth*2.4,'amber');
      }else if(roll<.77){
        shoe(surface,center,.45,.30,.31,depth,'recess');
        for(let i=0;i<bars;i++)shoe(surface,center,.22+.44*i/(bars-1),.24,.023,depth*2,'alloy');
      }else{
        shoe(surface,center,.48,.36,.37,depth,finish);
      }
    }
  }
  // Parametrize an entire longitudinal face. Crossing a station changes its slope,
  // but neither starts a new panel nor resets the placement random stream.
  function shell(profile,armor,beamId){
    const spans=profile.length-1;
    for(const face of [0,2,6]){
      const key=60000+beamId*100+face*12;
      const random=i=>sample(key+i);
      const p=armor[face],q=armor[(face+1)%armor.length];
      function map(u,t,lift){
        const k=Math.min(spans-1,Math.floor(t*spans));
        const [z,w,h,y,x]=profile[k].map((a,i)=>a+(profile[k+1][i]-a)*(t*spans-k));
        const nx=(p[1]-q[1])*h,ny=(q[0]-p[0])*w,n=Math.hypot(nx,ny);
        return [x+w*(p[0]+u*(q[0]-p[0]))+lift*nx/n,y+h*(p[1]+u*(q[1]-p[1]))+lift*ny/n,z];
      }
      // Thin strips follow the facet at every station and stop inside the face.
      function trace(u,t,end,width){
        const kink=t+(end-t)*(.32+.28*random(5));
        const shift=u<.5?.085:-.085;
        const knots=[[t,u],[kink,u],[kink+.045,u+shift],[end,u+shift]];
        const active=type===0?face===0 && beamId>0:type===1?beamId===1:face===0;
        const ranges=type===0?[[.08,.49],[.54,.81]]:type===1?[[.16,.28],[.39,.46],[.66,.78]]:[[.11,.34],[.41,.64],[.71,.89]];
        const lit=active?ranges.map(([l,r])=>[t+l*(end-t),t+r*(end-t)]):[];
        for(const finish of ['channel','alloy','filament'])if(!batches.has(finish))batches.set(finish,[]);
        for(let j=1;j<knots.length;j++){
          const [lo,left]=knots[j-1],[hi,right]=knots[j];
          const cuts=[lo];
          for(let k=1;k<spans;k++)if(k/spans>lo && k/spans<hi)cuts.push(k/spans);
          for(const range of lit)for(const boundary of range)if(boundary>lo && boundary<hi)cuts.push(boundary);
          if(type===0 && active)for(let k=1;k<32;k++)if(k/32>lo && k/32<hi)cuts.push(k/32);
          cuts.push(hi);cuts.sort((a,b)=>a-b);
          const edge=(v,side,lift)=>map(left+(right-left)*(v-lo)/(hi-lo)+side*width,v,lift);
          for(let k=1;k<cuts.length;k++){
            const a=cuts[k-1],b=cuts[k];
            if(b-a<1e-8)continue;
            if(lit.some(([lo,hi])=>(a+b)/2>=lo && (a+b)/2<hi)){
              const out=batches.get('filament');
              triangle(out,edge(a,-.69,.015),edge(b,-.69,.015),edge(b,.69,.015));
              triangle(out,edge(a,-.69,.015),edge(b,.69,.015),edge(a,.69,.015));
              if(type===0 || type===2){
                const order=lit.findIndex(([lo,hi])=>(a+b)/2>=lo && (a+b)/2<hi);
                const phase=v=>type===0?v*.88:order/3;
                const points=[edge(a,-.68,.016),edge(b,-.68,.016),edge(b,.68,.016),edge(a,.68,.016)];
                luminousQuad(points,[points[0],points[1],points[1],points[0]],[phase(a),phase(b),phase(b),phase(a)]);
              }
            }
            // A dark bed with a single raised chamfer catches grazing light.
            for(const [l,r,h1,h2,finish] of [[-1,1,.007,.007,'channel'],[1,1.48,.007,.016,'alloy']]){
              const out=batches.get(finish);
              triangle(out,edge(a,l,h1),edge(b,l,h1),edge(b,r,h2));
              triangle(out,edge(a,l,h1),edge(b,r,h2),edge(a,r,h2));
            }
          }
        }
      }
      const rail=random(0)<.5?.095:.905;
      trace(rail,.06+.19*random(1),.69+.24*random(2),.019);
      if(face===0)trace(1-rail,.34+.14*random(3),.84+.10*random(4),.015);
      // Short luminous inlays stay within one facet, beside the panel channel.
      if(face===0 || (face===2 && beamId===1)){
        const slot=1+Math.floor(random(8)*(spans-2));
        for(let i=0;i<3;i++){
          const along=(slot+.24+i*.19)/spans;
          shoe(map,rail,along,.021,.064/spans,.018,'glass');
        }
      }
      // One compact exposed service bay per beam, placed inside a single facet.
      const bayFace=type===2 && beamId===1?0:(sample(70000+beamId)<.5?2:6);
      if(face!==bayFace)continue;
      const slot=1+Math.floor(random(6)*(spans-2));
      const t=(slot+.5)/spans, u=.30+.38*random(7), half=.28/spans;
      const bay=(a,v,d)=>map(a,v,.024+d);
      shoe(map,u,t,.295,half*1.28,.031,'channel');
      for(const side of [-1,1]){
        shoe(bay,u+side*.254,t,.031,half*1.08,.071,'alloy');
        shoe(bay,u,t+side*half*.98,.225,half*.14,.064,'panel');
      }
      const pistons=2+Math.floor(random(8)*3);
      const sideWidth=Math.hypot(...map(1,t,0).map((v,i)=>v-map(0,t,0)[i]));
      const radius=Math.min(.023,sideWidth*.047);
      // Faceted sleeves around narrower rods give changing highlights during orbit.
      function cylinder(axis,lo,hi,r,finish){
        if(!batches.has(finish))batches.set(finish,[]);
        const out=batches.get(finish),height=.040+radius*1.55;
        const point=(angle,v)=>map(axis+r*Math.cos(angle)/sideWidth,v,height+r*Math.sin(angle));
        for(let j=0;j<10;j++){
          const a=j*Math.PI/5,b=(j+1)*Math.PI/5;
          triangle(out,point(a,lo),point(b,lo),point(b,hi));
          triangle(out,point(a,lo),point(b,hi),point(a,hi));
          triangle(out,map(axis,hi,height),point(a,hi),point(b,hi));
          triangle(out,map(axis,lo,height),point(b,lo),point(a,lo));
        }
      }
      for(let i=0;i<pistons;i++){
        const axis=u-.16+.32*i/(pistons-1);
        cylinder(axis,t-half*.87,t+half*.84,radius*.64,'piston');
        cylinder(axis,t-half*.82,t-half*.11,radius*1.23,'alloy');
        cylinder(axis,t-half*.23,t-half*.11,radius*1.38,'amber');
      }
    }
  }
  function engine(x,y,z,r,ignition){
    // Recess the luminous aperture behind the metal lip and in front of the dark throat.
    if(!batches.has('exhaust'))batches.set('exhaust',[]);
    const out=ignition===undefined?batches.get('exhaust'):[];
    const at=(radius,angle)=>[x+r*radius*Math.cos(angle),y+r*radius*Math.sin(angle),z-.295];
    for(let i=0;i<48;i++){
      if(type===2 && i%16<4)continue;
      const a=i*Math.PI/24,b=(i+1)*Math.PI/24;
      const inner=type===1?.16:type===2?.38:.47;
      triangle(out,at(inner,a),at(.57,b),at(.57,a));
      triangle(out,at(inner,a),at(inner,b),at(.57,b));
      if(type===1){
        const front=(rad,angle)=>{const p=at(rad,angle);p[2]-=.001;return p;};
        const points=[front(.565,a),front(inner+.005,a),front(inner+.005,b),front(.565,b)];
        luminousQuad(points,[points[0],points[0],points[3],points[3]],[0,0,0,0]);
      }
    }
    if(ignition!==undefined){
      parts.push({id:'main-exhaust-'+ignition,ignition,vertices:out,placements:[[0,0,0]],
        color:[.024,.06,.058,1],emissive:[.085,.23,.19]});
    }
    // Raised segmented petals track the two sloping halves of the nozzle jacket.
    for(let i=0;i<12;i++){
      const surface=(u,v,d)=>{
        const angle=(i+u)*Math.PI/6, radius=r*(.90+.29*v)+d;
        return [x+radius*Math.cos(angle),y+radius*Math.sin(angle),z-.28-.16*v];
      };
      shoe(surface,.5,.52,.43,.45,.018,'nozzleAlloy');
      shoe(surface,.5,.52,.09,.31,.030,'nozzleTrim');
    }
  }
  function fittings(profile,beamId){
    const key=93000+beamId*80, rnd=i=>sample(key+i);
    function station(t){
      const v=t*(profile.length-1),i=Math.min(Math.floor(v),profile.length-2);
      return profile[i].map((x,k)=>x+(profile[i+1][k]-x)*(v-i));
    }
    function mesh(name){
      if(!batches.has(name))batches.set(name,[]);
      return batches.get(name);
    }
    // Make a swept octagonal tube between attachment points in ship coordinates.
    function tube(start,end,r1,r2,finish){
      const axis=end.map((v,i)=>v-start[i]),length=Math.hypot(...axis);
      if(length<1e-7)return;
      const n=axis.map(v=>v/length);
      const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
      const tangent=cross(n,Math.abs(n[1])<.9?[0,1,0]:[1,0,0]);
      const u=tangent.map(v=>v/Math.hypot(...tangent)),v=cross(n,u);
      const point=(p,r,i)=>p.map((a,k)=>a+r*(u[k]*Math.cos(i*Math.PI/4)+v[k]*Math.sin(i*Math.PI/4)));
      const out=mesh(finish);
      for(let i=0;i<8;i++){
        const a=point(start,r1,i),b=point(start,r1,i+1),c=point(end,r2,i+1),d=point(end,r2,i);
        triangle(out,a,b,c);triangle(out,a,c,d);
        triangle(out,start,b,a);triangle(out,end,d,c);
      }
    }
    const cooler=type===0?0:1;
    if(beamId===cooler){
      const count=3+Math.floor(rnd(5)*3),aft=.13+.10*rnd(6);
      for(let i=0;i<count;i++){
        const t=aft+i*.32/(count-1);
        const [z,w,h,y,x]=station(t);
        const rise=.28+.18*rnd(7)+.09*Math.sin(i*Math.PI/(count-1));
        for(const side of [-1,1]){
          const root=x+side*w*.67,top=root+side*.19;
          const outline=[[root,y+h-.04,z-.058],[root,y+h-.04,z+.063],
            [top,y+h+rise,z-.080],[top,y+h+rise,z-.185]];
          const left=outline.map(([a,b,c])=>[a-.027,b,c]),right=outline.map(([a,b,c])=>[a+.027,b,c]);
          const out=mesh('alloy');
          triangle(out,left[0],left[1],left[2]);triangle(out,left[0],left[2],left[3]);
          triangle(out,right[0],right[2],right[1]);triangle(out,right[0],right[3],right[2]);
          for(let j=0;j<4;j++){const k=(j+1)%4;
            const edge=mesh(j===2?'amber':'panel');
            triangle(edge,left[j],right[k],left[k]);triangle(edge,left[j],right[j],right[k]);}
        }
      }
    }
    if(beamId===cooler || (type===0 && beamId===2)){
      const side=type===0 && beamId===1?-1:1;
      const start=.22+.10*rnd(10),end=.68+.12*rnd(11);
      for(let rail=0;rail<2;rail++){
        const point=(t,gap)=>{
          const [z,w,h,y,x]=station(t);
          return [x+side*(w+gap),y+h*(.16+rail*.31),z];
        };
        const stops=[start,start+.06];
        for(let i=1;i<profile.length-1;i++){const t=i/(profile.length-1);if(t>start+.06&&t<end-.06)stops.push(t);}
        stops.push(end-.06,end);
        const points=stops.map((t,i)=>point(t,i===0||i===stops.length-1?-.012:.12));
        for(let i=1;i<points.length;i++)tube(points[i-1],points[i],.032,.032,rail?'pipeAlloy':'pipeTrim');
        for(const t of stops.slice(1,-1))tube(point(t,-.012),point(t,.125),.043,.045,'recess');
      }
    }
  }
  // Mount a few equipment bays on broad facets. Measure relief in hull units so
  // radiators stand proud of the armor, but shrink with the face on a branch.
  function equipment(profile,armor,id,branch=false){
    const spans=profile.length-1;
    for(let i=0;i<spans;i++){
      if(branch && (i+.5)/spans>.68)break;
      const a=profile[i],b=profile[i+1];
      for(const face of [0,2,4,6]){
        const key=810000+id*4096+i*32+face;
        if(sample(key)>Math.min(.92,(branch?.64:.69)*density))continue;
        const [p,q]=[armor[face],armor[(face+1)%armor.length]];
        const side=[(q[0]-p[0])*(a[1]+b[1])/2,(q[1]-p[1])*(a[2]+b[2])/2,0];
        const travel=[b[4]-a[4]+(b[1]-a[1])*(p[0]+q[0])/2,
          b[3]-a[3]+(b[2]-a[2])*(p[1]+q[1])/2,b[0]-a[0]];
        const normal=[-side[1]*travel[2],side[0]*travel[2],side[1]*travel[0]-side[0]*travel[1]];
        const length=Math.hypot(...normal),sign=Math.sign(travel[2]);
        if(length<.018 || !sign)continue;
        const depth=Math.min(.19,Math.hypot(...side)*.27,Math.hypot(...travel)*.32);
        function surface(u,v,d){
          const [z,w,h,y,x]=a.map((n,j)=>n+(b[j]-n)*v);
          const point=[x+w*(p[0]+(q[0]-p[0])*u),y+h*(p[1]+(q[1]-p[1])*u),z];
          return point.map((n,j)=>n+normal[j]*sign*d/length);
        }
        // shoe expects increasing longitudinal coordinates for outward winding.
        const map=(u,v,d)=>surface(u,sign<0?1-v:v,d);
        const center=.46+.12*sample(key+8);
        const base=depth*.46;
        shoe(map,center,.50,.38,.40,base,'recess');
        const deck=(u,v,d)=>map(u,v,d+base*.95);
        if(sample(key+11)<.54){
          const count=3+Math.floor(sample(key+13)*3);
          for(let n=0;n<count;n++)
            shoe(deck,center,.24+.52*n/(count-1),.29,.033,depth*(.72+.23*Math.sin(Math.PI*n/(count-1))),'alloy');
          shoe(deck,center-.30,.50,.027,.30,depth*.63,'ivory');
        }else{
          shoe(deck,center-.12,.5,.16,.29,depth*.94,'ivory');
          shoe(deck,center+.17,.40,.088,.18,depth*.58,'panel');
          shoe(deck,center+.17,.71,.095,.042,depth*.36,'amber');
          const cap=(u,v,d)=>deck(u,v,d+depth*.92);
          for(const v of [.39,.53,.67])shoe(cap,center-.12,v,.10,.018,depth*.10,'alloy');
        }
      }
    }
  }
  function finish(){
    const special={
      pipeAlloy:['alloy','pipe'], pipeTrim:['amber','pipe'],
      nozzleAlloy:['alloy','nozzle'], nozzleTrim:['amber','nozzle'],
      panel:['panel','armor'], ivory:['ivory','armor'],
    };
    const target=type===1?'exhaust':'filament';
    if(moving.length){
      const color=glow[target];
      parts.push({id:'glow-motion',vertices:moving,color:[...color.map(v=>Math.min(1,v)),1],
        placements:[[0,0,0]],emissive:color.map(v=>v*1.28),motion,period:[5.6,6.4,6][type]});
    }
    for(const [id,vertices] of batches){
      if(moving.length && id===target)glow[id]=glow[id].map(v=>v*.77);
      const [color,finish]=special[id]??[id,'standard'];
      parts.push({id:'finish-'+id,vertices,color:glow[id]?[...glow[id].map(v=>Math.min(1,v)),1]:palette[color],finish,
      placements:[[0,0,0]],emissive:glow[id]??[0,0,0]});
    }
  }
  return {course,engine,shell,fittings,equipment,finish};
}
