export const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function bounds(nodes) {
  if(!nodes.length) return {x:0,y:0,width:1,height:1};
  const xs=nodes.map(n=>n.x),ys=nodes.map(n=>n.y);
  const left=Math.min(...xs)-100,right=Math.max(...xs)+100;
  const top=Math.min(...ys)-55,bottom=Math.max(...ys)+80;
  return {x:(left+right)/2,y:(top+bottom)/2,width:right-left,height:bottom-top};
}
// Rank each node by the longest path to it. Median-neighbour sweeps reduce crossings,
// and independent components are packed so an empty graph can grow in any direction.
export function arrange(nodes) {
  const byId=new Map(nodes.map(n=>[n.id,n]));
  const seen=new Set(),blocks=[];
  for(const seed of nodes) {
    if(seen.has(seed.id))continue;
    const group=[seed];seen.add(seed.id);
    for(let i=0;i<group.length;i++){
      for(const id of [...group[i].parents,...group[i].children]) if(!seen.has(id)){
        group.push(byId.get(id));seen.add(id);
      }
    }
    const indeg=new Map(group.map(n=>[n.id,n.parents.length]));
    const depth=new Map(group.map(n=>[n.id,0]));
    const queue=group.filter(n=>!n.parents.length);
    for(let j=0;j<queue.length;j++){
      const n=queue[j];
      for(const id of n.children) {
        depth.set(id,Math.max(depth.get(id),depth.get(n.id)+1));
        indeg.set(id,indeg.get(id)-1);
        if(!indeg.get(id))queue.push(byId.get(id));
      }
    }
    const rows=[];
    for(const n of group) (rows[depth.get(n.id)]??=[]).push(n);
    const order=new Map(group.map(n=>[n.id,n.x]));
    const median=(n,key)=>{
      const related=n[key].map(id=>order.get(id)).sort((a,b)=>a-b);
      return related.length?(related[(related.length-1)>>1]+related[related.length>>1])/2:order.get(n.id);
    };
    for(let pass=0;pass<4;pass++){
      const key=pass%2?'children':'parents';
      for(const row of (pass%2?[...rows].reverse():rows)){
        row.sort((a,b)=>median(a,key)-median(b,key)||order.get(a.id)-order.get(b.id));
        row.forEach((n,i)=>order.set(n.id,i-(row.length-1)/2));
      }
    }
    const width=Math.max(...rows.map(r=>r.length))*204, height=rows.length*170;
    const points=group.map(n=>({id:n.id,x:Math.round(width/2+order.get(n.id)*204),y:depth.get(n.id)*170+85}));
    blocks.push({points,width,height});
  }
  blocks.sort((a,b)=>b.height-a.height||b.width-a.width);
  const maxWidth=Math.max(612,Math.sqrt(blocks.reduce((s,b)=>s+b.width*b.height,0)*1.48));
  const out=[];
  let x=0,y=0,h=0;
  for(const b of blocks){
    if(x && x+b.width>maxWidth){ x=0;y+=h;h=0; }
    for(const p of b.points)out.push({id:p.id,x:x+p.x,y:y+p.y});
    x+=b.width;h=Math.max(h,b.height);
  }
  const box=bounds(out);
  return out.map(p=>({id:p.id,x:Math.round(p.x-box.x),y:Math.round(p.y-box.y+12.5)}));
}
export function freeSpot(nodes,parents,center={x:0,y:0}) {
  const basis=nodes.filter(n=>parents.includes(n.id));
  if(basis.length)center={x:basis.reduce((s,n)=>s+n.x,0)/basis.length,y:Math.max(...basis.map(n=>n.y))+168};
  const valid=(x,y)=>nodes.every(n=>Math.abs(x-n.x)>177||Math.abs(y-n.y)>133);
  for(const offset of [0,196,-196]){
    const x=Math.round(center.x)+offset,y=Math.round(center.y);
    if(valid(x,y))return {x,y};
  }
  for(let ring=0;ring<70;ring++) {
    for(let i=-ring;i<=ring;i++) for(let j=-ring;j<=ring;j++) {
      if(Math.max(Math.abs(i),Math.abs(j))!==ring)continue;
      const x=Math.round(center.x+j*196), y=Math.round(center.y+(basis.length?i+ring:i)*162);
      if(valid(x,y))return {x,y};
    }
  }
  return {x:0,y:0};
}
// Layout is local to a tree. Pointer gestures use the inverse of this mapping;
// the renderer never writes world coordinates into a chapter's local position.
export function worldPoint(t,n){return {x:t.x+n.x*t.scale,y:t.y+n.y*t.scale}}
export function localPoint(t,point){return {x:Math.round((point.x-t.x)/t.scale),y:Math.round((point.y-t.y)/t.scale)}}
export function forestBounds(groups){
  if(!groups.length)return {x:0,y:0,width:1,height:1};
  const frames=groups.map(g=>g.box);
  const left=Math.min(...frames.map(r=>r.left)),right=Math.max(...frames.map(r=>r.right));
  const top=Math.min(...frames.map(r=>r.top)),bottom=Math.max(...frames.map(r=>r.bottom));
  return {x:(left+right)/2,y:(top+bottom)/2,width:right-left,height:bottom-top};
}
export function frame(t,members){
  const s=t.scale;
  const left=members.length?Math.min(...members.map(n=>n.x))-90*s:t.x-128;
  const right=members.length?Math.max(...members.map(n=>n.x))+90*s:t.x+128;
  const cx=(left+right)/2;
  const top=members.length?Math.min(...members.map(n=>n.y-66*(n.scale??s)))-63:t.y-85;
  const bottom=members.length?Math.max(...members.map(n=>n.y+78*(n.scale??s))):t.y+42;
  return {cx,top,bottom,left:Math.min(left,cx-158),right:Math.max(right,cx+158)};
}
export function plantPosition(groups,scale){
  if(!groups.length)return {x:0,y:0};
  const width=Math.max(316,540*scale),height=812*scale+64;
  // Fill the nearest available column, wrapping as the map grows.
  const area=forestBounds(groups),offset=64;
  const target=Math.max(2,Math.ceil(Math.sqrt(groups.length+1)*1.32));
  let x=area.x-area.width/2+width/2,y=groups[0].y;
  for(let i=0;i<=groups.length;i++){
    const row=groups.filter(({box:b})=>y+height/2+offset>b.top&&y-height/2-offset<b.bottom);
    if(row.length<target){
      x=row.length?Math.max(...row.map(g=>g.box.right))+offset+width/2:x;
      return {x:Math.round(x),y:Math.round(y)};
    }
    y=Math.max(...row.map(g=>g.box.bottom))+height/2+offset;
  }
  return {x:Math.round(area.x+area.width/2+width/2+offset),y:0};
}
function radius(n,pixel,direction,end){
  const s=n.scale??1;
  if(pixel)return (direction>0?74:end?45:40)*s;
  return (end?62:58)*s;
}
const pt=(x,y)=>({x,y});
function segment(a,b,pixel){
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.max(.001,Math.hypot(dx,dy));
  const ux=dx/d,uy=dy/d;
  let start=radius(a,pixel,uy,false),finish=radius(b,pixel,-uy,true);
  // Clamp at a short separation without making an edge reverse its direction.
  const k=Math.min(1,d*.91/(start+finish));
  start*=k;finish*=k;
  if(!pixel)return [pt(a.x+ux*start,a.y+uy*start),pt(b.x-ux*finish,b.y-uy*finish)];
  if(Math.abs(dx)<90*Math.min(a.scale??1,b.scale??1)||Math.abs(dy)>Math.abs(dx)*1.4) {
    const sign=Math.sign(dy)||1,y0=a.y+sign*start,y1=b.y-sign*finish;
    const mid=(y0+y1)/2;
    return [pt(a.x,y0),pt(a.x,mid),pt(b.x,mid),pt(b.x,y1)];
  }
  const sign=Math.sign(dx)||1, x0=a.x+sign*39*(a.scale??1),x1=b.x-sign*45*(b.scale??1),mid=(a.x+b.x)/2;
  const y0=a.y+clamp(dy*.18,-16,16)*(a.scale??1),y1=b.y-clamp(dy*.18,-16,16)*(b.scale??1);
  return [pt(x0,y0),pt(mid,y0),pt(mid,y1),pt(x1,y1)];
}
// Spatial cells keep the common short-edge case local even for large maps.
export function buildObstacles(nodes,pixel=false) {
  const cells=new Map(),all=[];
  for(const n of nodes){
    const scale=n.scale??1;
    const w=(pixel?Math.min(90,Math.max(47,14+[...n.title].reduce((a,c)=>a+(c.charCodeAt(0)>255?8:4.7),0))):60)*scale;
    const o={id:n.id,x:n.x,y:n.y,w,h:(pixel?78:60)*scale};
    all.push(o);
    const k=Math.floor(n.x/260)+','+Math.floor(n.y/260);
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push(o);
  }
  return (a,b)=>{
    const left=Math.floor((Math.min(a.x,b.x)-400)/260),right=Math.floor((Math.max(a.x,b.x)+400)/260);
    const top=Math.floor((Math.min(a.y,b.y)-400)/260),bottom=Math.floor((Math.max(a.y,b.y)+400)/260);
    const match=n=>n.id!==a.id&&n.id!==b.id;
    if((right-left+1)*(bottom-top+1)>Math.max(36,all.length))return all.filter(match);
    const nearby=[];
    for(let x=left;x<=right;x++)for(let y=top;y<=bottom;y++){
      const cell=cells.get(x+','+y);
      if(cell)for(const o of cell)if(match(o))nearby.push(o);
    }
    return nearby;
  };
}
function cross(p,q,n){
  const x0=n.x-n.w,y0=n.y-n.h,x1=n.x+n.w,y1=n.y+n.h;
  if(Math.max(p.x,q.x)<x0||Math.min(p.x,q.x)>x1||Math.max(p.y,q.y)<y0||Math.min(p.y,q.y)>y1)return false;
  const dx=q.x-p.x,dy=q.y-p.y;
  if(!dx||!dy)return true;
  const a=(x0-p.x)/dx,b=(x1-p.x)/dx,c=(y0-p.y)/dy,d=(y1-p.y)/dy;
  return Math.max(0,Math.min(a,b),Math.min(c,d))<=Math.min(1,Math.max(a,b),Math.max(c,d));
}
function path(points,rounded){
  const [p,q,r,s]=points;
  if(!rounded||points.length===2)return 'M'+points.map(t=>t.x+' '+t.y).join('L');
  const shift=(a,b)=>{
    const f=Math.min(.44,18/Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)));
    return `${a.x+(b.x-a.x)*f} ${a.y+(b.y-a.y)*f}`;
  };
  return `M${p.x} ${p.y}L${shift(q,p)}Q${q.x} ${q.y} ${shift(q,r)}L${shift(r,q)}Q${r.x} ${r.y} ${shift(r,s)}L${s.x} ${s.y}`;
}
export function wire(a,b,pixel,obstacles) {
  const dx=b.x-a.x,dy=b.y-a.y;
  const direct=segment(a,b,pixel);
  if(!obstacles)return path(direct,false);
  const nearby=obstacles(a,b);
  if(!nearby.some(n=>direct.slice(1).some((p,i)=>cross(direct[i],p,n))))return path(direct,false);
  let best=null,cost=Infinity;
  function consider(points){
    let score=0;
    for(let i=1;i<points.length;i++){
      const p=points[i-1],q=points[i];
      score+=Math.abs(p.x-q.x)+Math.abs(p.y-q.y);
      for(const n of nearby)if(cross(p,q,n))score+=4500;
      if(score>=cost)return;
    }
    best=points;cost=score;
  }
  const sa=a.scale??1,sb=b.scale??1,k=Math.max(sa,sb);
  const yStart=a.y+Math.sign(dy)*11*sa,yEnd=b.y-Math.sign(dy)*11*sb;
  if(Math.abs(dy)>85*k)for(const step of [105,137,182,240])for(const side of [1,-1]){
    const x=(side>0?Math.max(a.x,b.x):Math.min(a.x,b.x))+side*step*k;
    consider([pt(a.x+side*(pixel?40:57)*sa,yStart),pt(x,yStart),pt(x,yEnd),pt(b.x+side*(pixel?46:61)*sb,yEnd)]);
  }
  if(Math.abs(dx)>85*k)for(const step of [90,119,161,222])for(const side of [-1,1]){
    const y=(side>0?Math.max(a.y,b.y):Math.min(a.y,b.y))+side*step*k;
    consider([pt(a.x,a.y+side*radius(a,pixel,side,false)),pt(a.x,y),pt(b.x,y),pt(b.x,b.y+side*radius(b,pixel,side,true))]);
  }
  return path(best??direct,!!best&&!pixel);
}
