'use strict';
// Rebuild the application mark from its geometric primitives. No network or raster inputs.
const fs=require('node:fs');
const path=require('node:path');
const {crc32,deflateSync}=require('node:zlib');
const sizes=[16,20,24,32,40,48,64,96,128,256];
const marks=[[128,54,21],[128,201,21],[70,89,18],[186,89,18],[70,152,18],[186,152,18]];
const paths=[[128,54,128,201],[70,89,128,113],[186,89,128,113],[70,89,70,152],
  [186,89,186,152],[70,152,128,201],[186,152,128,201]];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function segment(x,y,[x0,y0,x1,y1]){
  const dx=x1-x0,dy=y1-y0,t=clamp(((x-x0)*dx+(y-y0)*dy)/(dx*dx+dy*dy),0,1);
  return (x-x0-t*dx)**2+(y-y0-t*dy)**2;
}
function paint(x,y,size){
  const a=Math.abs(x-128),b=Math.abs(y-128);
  const inset=122-((a**4.6+b**4.6)**(1/4.6));
  if(inset<0)return null;
  const weight=size<=24?1.17:1;
  for(const [cx,cy,r] of marks)if((x-cx)**2+(y-cy)**2<(r*weight)**2){
    const light=clamp(Math.round(254-(y-45)*.15-(x-128)*.08),211,255);
    return [light,Math.min(light+4,255),Math.min(light+12,255)];
  }
  if(paths.some(p=>segment(x,y,p)<(6*weight)**2))return [205,216,232];
  const rim=inset<1.65?45:0;
  const v=13+Math.round(36*(1-y/256)**1.65+5*(1-x/256))+rim;
  return [v,v+3,v+10];
}
function chunk(type,bytes){
  const body=Buffer.concat([Buffer.from(type),bytes]);
  const buf=Buffer.alloc(body.length+8);
  buf.writeUInt32BE(bytes.length,0);body.copy(buf,4);buf.writeUInt32BE(crc32(body),body.length+4);
  return buf;
}
function png(size){
  const head=Buffer.alloc(13);head.writeUInt32BE(size,0);head.writeUInt32BE(size,4);
  head[8]=8;head[9]=6;
  const step=size<=64?8:4,bytes=Buffer.alloc((size*4+1)*size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let r=0,g=0,b=0,n=0;
    for(let sy=0;sy<step;sy++)for(let sx=0;sx<step;sx++){
      const rgb=paint((x+(sx+.5)/step)*256/size,(y+(sy+.5)/step)*256/size,size);
      if(!rgb)continue;
      r+=rgb[0];g+=rgb[1];b+=rgb[2];n++;
    }
    if(!n)continue;
    const i=y*(size*4+1)+1+x*4;
    bytes[i]=Math.round(r/n);bytes[i+1]=Math.round(g/n);bytes[i+2]=Math.round(b/n);
    bytes[i+3]=Math.round(255*n/(step*step));
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),chunk('IDAT',deflateSync(bytes)),chunk('IEND',Buffer.alloc(0))]);
}
const images=sizes.map(png);
const dir=Buffer.alloc(6+images.length*16);
dir.writeUInt16LE(1,2);dir.writeUInt16LE(images.length,4);
let pos=dir.length;
images.forEach((buf,i)=>{
  const start=6+i*16;
  dir[start]=dir[start+1]=sizes[i]%256;
  dir.writeUInt16LE(1,start+4);dir.writeUInt16LE(32,start+6);
  dir.writeUInt32LE(buf.length,start+8);dir.writeUInt32LE(pos,start+12);pos+=buf.length;
});
fs.writeFileSync(path.join(__dirname,'../build/icon.ico'),Buffer.concat([dir,...images]));
fs.writeFileSync(path.join(__dirname,'../src/ui/art/icon.png'),images.at(-1));
console.log('Rebuilt the window and Windows icons at',sizes.join(', '));
