const theme=new URLSearchParams(location.search).get('theme');
document.documentElement.dataset.edition=['yard','observatory','catalog'].includes(theme)?theme:'industrial';

// Orthographic projection onto the ship's longitudinal and transverse axes.
export function buildPlan(parts){
  const hull=parts.filter(p=>!p.motion);
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
  for(const p of hull)for(const [x,,z] of p.placements)for(const v of p.vertices){
    const u=-z-v.position[2],w=x+v.position[0];
    left=Math.min(left,u);right=Math.max(right,u);bottom=Math.min(bottom,w);top=Math.max(top,w);
  }
  if(!(right>left && top>bottom))return;
  const canvas=document.createElement('canvas');
  canvas.width=240;canvas.height=88;
  const ctx=canvas.getContext('2d'),scale=Math.min(232/(right-left),80/(top-bottom));
  ctx.setTransform(scale,0,0,scale,120-scale*(left+right)/2,44-scale*(top+bottom)/2);
  ctx.fillStyle='#ffab64';
  for(const p of hull)for(const [x,,z] of p.placements){
    ctx.beginPath();
    for(let i=0;i<p.vertices.length;i+=3){
      const [a,b,c]=[p.vertices[i].position,p.vertices[i+1].position,p.vertices[i+2].position];
      if((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])<=0)continue;
      ctx.moveTo(-z-a[2],x+a[0]);ctx.lineTo(-z-b[2],x+b[0]);ctx.lineTo(-z-c[2],x+c[0]);ctx.closePath();
    }
    ctx.fill();
  }
  document.querySelector('#planImage').src=canvas.toDataURL();
}

const bearing=document.querySelector('#bearing'),value=bearing.querySelector('output');
let last;
export function updateBearing(yaw){
  const deg=(Math.round(yaw)%360+360)%360;
  if(deg===last)return;
  last=deg;
  const face=['舰首','侧舷','舰尾','侧舷'][Math.round(deg/90)%4];
  value.value=face+'  '+String(deg).padStart(3,'0')+'°';
  bearing.style.setProperty('--shift',(-deg%10)*2+'px');
}
