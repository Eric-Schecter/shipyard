// Depth-tested reveal mask above the Nova canvas. Nearest hull fragments own each pixel.
export function assemblyMask(overlay,geometry){
  const canvas=document.createElement('canvas');
  canvas.style.cssText='position:fixed;inset:0;pointer-events:none';
  const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:true});
  if(!gl)return null;
  const program=gl.createProgram();
  const sources=[
    [gl.VERTEX_SHADER,`#version 300 es
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 crease;
    layout(location=2) in vec3 fadeEnd;
    layout(location=3) in vec3 section;
    layout(location=4) in float ignition;
    flat out float nozzle;
    flat out vec3 sections;
    flat out vec3 ends;
    out vec3 bary;
    flat out vec3 marked;
    uniform vec2 orbit;
    uniform bool reflected;
    uniform float floorY;
    uniform float aspect, distanceToHull;
    out float hullZ;
    void main(){
      float f=point.x*orbit.y+point.z*orbit.x;
      float y=reflected ? 2.*floorY-point.y : point.y;
      float d=distanceToHull-f*.8480481-y*.5299193;
      gl_Position=vec4((point.x*orbit.x-point.z*orbit.y)*2.41421356/aspect,
        (y*.8480481-f*.5299193)*2.41421356,d*1.0001-.02,d);
      hullZ=point.z;
      int corner=gl_VertexID%3;
      bary=vec3(corner==0,corner==1,corner==2);
      marked=crease; ends=fadeEnd; sections=section; nozzle=ignition;
    }`],
    [gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    in float hullZ;
    flat in float nozzle;
    flat in vec3 sections;
    flat in vec3 ends;
    in vec3 bary;
    flat in vec3 marked;
    uniform bool reflected;
    uniform float reflectivity;
    uniform vec2 bounds;
    uniform float progress,background;
    out vec4 color;
    void main(){
      if(reflected && nozzle<0.){
        color=vec4(.064,.098,.111,background);
        return;
      }
      float t=(bounds.y-hullZ)/(bounds.y-bounds.x);
      float front=mix(-.09,1.09,progress);
      float covered=smoothstep(front-.085,front+.085,t);
      // Pixel distance to a real mesh crease, independent of the triangle size.
      vec3 distances=bary/max(fwidth(bary),vec3(.00001));
      // Each opposite edge has its own onset and decay; disabled edges carry a negative onset.
      vec3 activeEdge=step(vec3(0.),marked);
      // Trigger fine creases in longitudinal groups. A small within-group sweep
      // gives each section a direction before the next section catches up.
      vec3 fine=step(vec3(.5),sections);
      vec3 groups=mix(vec3(14.),vec3(9.),step(vec3(1.5),sections));
      vec3 back=min(vec3(1.),(floor(clamp(t,0.,1.)*groups)+1.)/groups);
      vec3 arrival=mix(vec3(t),mix(vec3(t),back,.85),fine);
      vec3 localAge=front-arrival-.033*step(vec3(2.5),sections);
      vec3 rise=smoothstep(marked-.14,marked-mix(vec3(.075),vec3(.10),fine),localAge);
      vec3 envelope=activeEdge*rise*(1.-smoothstep(marked+.015,ends,localAge));
      vec3 cores=1.-smoothstep(vec3(.45),vec3(1.9),distances);
      vec3 lights=envelope*(.71*cores+.25*exp(-distances*.38));
      float light=max(lights.x,max(lights.y,lights.z));
      float core=max(envelope.x*cores.x,max(envelope.y*cores.y,envelope.z*cores.z));
      float maskAlpha=covered*background*(1.-light);
      float alpha=light+maskAlpha;
      vec3 rgb=mix(vec3(.23,.78,.78),vec3(.82,1.,.96),core)*light;
      color=vec4((rgb+vec3(.064,.098,.111)*maskAlpha)/max(alpha,.00001),alpha);
      if(nozzle>=0.){
        // Composite over the actual recessed aperture. Once the transient is gone,
        // the Nova material supplies the steady ember at every subsequent angle.
        float onset=t*.42+.405+nozzle*.086;
        float time=progress-onset;
        float rise=smoothstep(0.,.11,time);
        float flash=rise*(1.-smoothstep(.12,.25,time))*(1.-covered);
        float dark=(1.-rise)*(1.-covered);
        float a=flash+dark+(1.-flash-dark)*covered*background;
        vec3 c=flash*vec3(.68,1.,.91)+dark*vec3(.012,.024,.024)
               +(1.-flash-dark)*covered*background*vec3(.064,.098,.111);
        if(reflected){
          // The normal Nova reflection already contains the steady ember. Add only
          // its dark-to-peak excursion, attenuated by the translucent display floor.
          float weight=reflectivity*(1.-background);
          float transient=(flash+dark)*weight;
          a=transient+(1.-transient)*background;
          c=weight*(flash*vec3(.68,1.,.91)+dark*vec3(.012,.024,.024))
            +(1.-transient)*background*vec3(.064,.098,.111);
        }
        color=vec4(c/max(a,.00001),a);
      }
    }`]
  ];
  for(const [type,source] of sources){
    const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.getExtension('WEBGL_lose_context')?.loseContext();return null}
  gl.useProgram(program);
  const {coords,low,high,floorY,reflectivity}=geometry;
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,coords,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,52,0);
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,52,12);
  gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,3,gl.FLOAT,false,52,24);
  gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,3,gl.FLOAT,false,52,36);
  gl.enableVertexAttribArray(4);gl.vertexAttribPointer(4,1,gl.FLOAT,false,52,48);
  const u=Object.fromEntries(['aspect','orbit','distanceToHull','bounds','progress','background','reflected','floorY','reflectivity'].map(k=>[k,gl.getUniformLocation(program,k)]));
  gl.uniform1f(u.floorY,floorY);
  gl.uniform1f(u.reflectivity,reflectivity);
  gl.uniform2f(u.bounds,low,high);gl.enable(gl.DEPTH_TEST);
  overlay.before(canvas);
  const vertexCount=coords.length/13;
  return {low,high,draw(yaw,distance,progress){
    const w=Math.max(1,overlay.clientWidth),h=Math.max(1,overlay.clientHeight);
    if(w!==canvas.width || h!==canvas.height){canvas.width=w;canvas.height=h}
    gl.viewport(0,0,w,h);
    const t=Math.max(0,Math.min(1,(progress-.58)/.42));
    const background=1-t*t*(3-2*t);
    gl.clearColor(.064,.098,.111,background);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(u.aspect,w/h);gl.uniform1f(u.distanceToHull,distance);
    gl.uniform2f(u.orbit,Math.cos(yaw*Math.PI/180),Math.sin(yaw*Math.PI/180));
    gl.uniform1f(u.progress,progress);gl.uniform1f(u.background,background);
    // Use the full mirrored depth silhouette: the hull and nozzle lips occlude the apertures.
    if(background<1 && progress<1.25){
      gl.uniform1i(u.reflected,1);
      gl.drawArrays(gl.TRIANGLES,0,vertexCount);
    }
    gl.uniform1i(u.reflected,0);
    gl.drawArrays(gl.TRIANGLES,0,vertexCount);
  },dispose(){canvas.remove();gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext()}};
}

// When a second GPU context is unavailable, cut the revealed triangles out of
// a 2D cover. Clip each triangle against the moving ship-space scan plane.
export function canvasAssemblyMask(overlay,{coords,low,high}){
  const canvas=document.createElement('canvas');
  canvas.style.cssText='position:fixed;inset:0;pointer-events:none';
  const ctx=canvas.getContext('2d');
  overlay.before(canvas);
  return {low,high,draw(yaw,distance,progress){
    const w=overlay.clientWidth,h=overlay.clientHeight;
    if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h}
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle='#10191c';
    ctx.globalAlpha=Math.min(1,Math.max(0,(1-progress)/.18));
    ctx.fillRect(0,0,w,h);
    ctx.globalAlpha=1;
    if(progress>=1)return;
    const cut=high-(high-low)*progress;
    const angle=yaw*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
    const scale=h/(2*Math.tan(Math.PI/8));
    ctx.globalCompositeOperation='destination-out';
    ctx.beginPath();
    for(let i=0;i<coords.length;i+=39){
      const polygon=[];
      for(let k=0;k<3;k++){
        const a=i+13*k,b=i+13*((k+1)%3),z=coords[a+2],next=coords[b+2];
        if(z>=cut)polygon.push([coords[a],coords[a+1],z]);
        if((z>=cut)!==(next>=cut)){
          const t=(cut-z)/(next-z);
          polygon.push([coords[a]+t*(coords[b]-coords[a]),coords[a+1]+t*(coords[b+1]-coords[a+1]),cut]);
        }
      }
      const projected=polygon.map(([x,y,z])=>{
        const f=x*sin+z*cos, d=distance-f*.8480481-y*.5299193;
        return [w/2+scale*(x*cos-z*sin)/d,h/2-scale*(y*.8480481-f*.5299193)/d];
      });
      if(projected.length<3)continue;
      const [a,b,c]=projected;
      if((b[0]-a[0])*(c[1]-a[1])<(b[1]-a[1])*(c[0]-a[0]))projected.reverse();
      ctx.moveTo(...projected[0]);
      for(let k=1;k<projected.length;k++)ctx.lineTo(...projected[k]);
      ctx.closePath();
    }
    ctx.fill();ctx.globalCompositeOperation='source-over';
  },dispose(){canvas.remove()}};
}
