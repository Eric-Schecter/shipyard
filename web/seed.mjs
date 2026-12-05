export const layouts=['双钳','偏舷','锤冠','双帆','新月','平甲板','立刃','三叉','方舟母舰','自由生成'];

export function layoutIndex(seed){
  if(seed===880008)return 8;
  return seed>=100000 ? seed%8 : seed%5;
}

export function shipName(seed){
  return seed===3701 ? '原型' : layouts[layoutIndex(seed)];
}

export const prototypePaint=[.068,.077,.082,1];
const paints=[[.041,.043,.047,1],[.062,.078,.049,1],[.085,.131,.135,1],[.075,.059,.058,1],[.063,.071,.078,1]];

export function basePaint(seed){
  return seed===3701 ? prototypePaint : paints[[0,1,2,3,4,1,3,2,2][layoutIndex(seed)]];
}

export function customPaint(hex){
  if(!/^[0-9a-f]{6}$/i.test(hex??''))return null;
  const rgb=hex.match(/../g).map(pair=>{
    const s=parseInt(pair,16)/255;
    return s<=.04045?s/12.92:((s+.055)/1.055)**2.4;
  });
  return [...rgb,1];
}

export function paintHex(color){
  return '#'+color.slice(0,3).map(v=>Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055)).toString(16).padStart(2,'0')).join('');
}

export const presetSeeds=[3701,815,271,932,483,724,476104,401841,643138,535539,320004,107893,815846,422719,880008];
