import {icon,sprite} from './icons.js';
import {esc,statusNames as labels} from './common.js';
import {clamp,wire,freeSpot,arrange,buildObstacles,worldPoint,localPoint,forestBounds,frame,plantPosition} from './geometry.js';

const states=['done','ready','locked','bridge'];
const groupAction=(action,glyph,title)=>`<button data-tree-action="${action}" title="${title}" aria-label="${title}">${icon(glyph,16)}</button>`;
const nodeTransform=n=>`translate(${n.x}px,${n.y}px) scale(${n.scale})`;
function groupHTML(g){
  const title=esc(g.title);
  return `<button class="handle-title" data-grip="${g.id}" title="拖动整棵树 · ${title}${g.doneAt?' · 已完成':''}">${icon('grip',15)}<span>${title}</span>${g.doneAt?icon('circleCheck',16):''}</button>
    <div class="handle-actions">
      ${groupAction('less','minus','缩小这棵树')}
      <button data-tree-action="reset" title="恢复原始大小">${Math.round(g.scale*100)}%</button>
      ${groupAction('more','add','放大这棵树')}
      ${groupAction('edit','dots','编辑生命之树')}
    </div>`;
}
function chapterHTML(n,pixel){
  if(n.status==='draft'){
    return pixel?`<span class="orb"><span class="face"><b class="draft-number">${n.slot}</b></span></span><span class="chapter-name">＋</span>`:
      `<span class="orb"><span class="face"><span class="chapter-name draft-number">${n.slot}</span><i class="sigil">${icon('add',18,1.55)}</i></span></span>`;
  }
  if(pixel){
    const badge=!['done','locked'].includes(n.status)?'':`<i class="mark">${icon(n.status==='done'?'check':'lock',n.status==='done'?15:13,2.6)}</i>`;
    return `<span class="orb"><span class="face">${sprite(n.icon,44)}</span>${badge}</span><span class="chapter-name">${esc(n.title)}</span>`;
  }
  const count=[...n.title].length;
  const serial=n.isEnd&&n.slot==null?'':n.slot??n.serial;
  return `<span class="orb"><span class="face">
    <span class="serial">${serial}</span>
    <span class="chapter-name ${count>4?'long':count<4?'short':''}">${n.isEnd?'<span>'+esc(n.title.slice(0,-5))+'</span>复习与自测':esc(n.title)}</span>
    <i class="sigil">${icon(n.icon,18,1.45)}</i>
    </span></span>`;
}
export class TreeCanvas {
  constructor(el,hooks) {
    this.el=el;this.hooks=hooks;
    this.world=el.querySelector('.world');
    this.wires=el.querySelector('.wires');
    this.nodesEl=el.querySelector('.chapters');
    this.handles=el.querySelector('.handles');
    this.empty=el.querySelector('.empty-tree');
    this.zoom=1;this.tx=0;this.ty=0;this.auto=true;
    this.linkMode=false;this.kind='prereq';this.first=null;this.drag=null;
    this.buttons=new Map();this.groups=new Map();
    this.wires.innerHTML=`<defs>${states.map(k=>`<marker id="tip-${k}" orient="auto" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" refX="7" refY="5"><path d="M1 1 9 5 1 9 3.5 5Z" class="tip-${k}"/></marker>`).join('')}</defs><g class="routes"></g><path class="ghost" d=""/>`;
    this.routes=this.wires.querySelector('.routes');
    this.ghost=this.wires.querySelector('.ghost');
    this.handleEvents();
    new ResizeObserver(()=>{if(this.data&&el.clientWidth)this.auto?this.fit():this.transform()}).observe(el);
  }
  get center(){return {x:-this.tx/this.zoom,y:-this.ty/this.zoom}}
  get room(){
    const r=this.el.getBoundingClientRect();
    return {x:r.width/2,y:r.height/2+3,w:r.width,h:r.height,left:r.left,top:r.top};
  }
  transform(){
    const {x,y}=this.room;
    this.world.style.transform=`translate(${x+this.tx}px,${y+this.ty}px) scale(${this.zoom})`;
    this.hooks.zoom(Math.round(this.zoom*100));
    this.el.classList.toggle('tiny',this.zoom<.5);
    this.world.style.setProperty('--label-zoom',clamp(1/this.zoom,.82,1.8));
    this.world.style.setProperty('--canvas-zoom',this.zoom);
  }
  fit(treeId){
    if(!this.el.clientWidth)return;
    const groups=treeId&&this.groups.has(treeId)?[this.groups.get(treeId)]:[...this.groups.values()];
    const box=forestBounds(groups),r=this.room;
    this.auto=!treeId||this.groups.size===1;
    const margin=r.h<610?122:140;
    this.zoom=groups.length?clamp(Math.min((r.w-62)/box.width,(r.h-margin)/box.height),.0001,treeId?2:1.16):1;
    this.tx=-box.x*this.zoom;this.ty=-box.y*this.zoom;
    this.transform();
  }
  // After a local resize, keep the tree's grip clear of the screen controls.
  // Only pan the camera. A local zoom must never shrink a neighbouring tree.
  retainHandle(id){
    const g=this.groups.get(id);
    if(!g)return;
    const r=this.room,b=g.el.getBoundingClientRect();
    const toolbar=this.el.querySelector('.canvas-top').getBoundingClientRect();
    const lower=this.el.querySelector('.canvas-bottom').getBoundingClientRect();
    const dx=clamp(b.left,r.left+10,r.left+r.w-b.width-10)-b.left;
    const dy=clamp(b.top,toolbar.bottom+8,lower.top-b.height-8)-b.top;
    if(dx||dy){this.tx+=dx;this.ty+=dy;this.auto=false;this.transform()}
  }
  zoomBy(factor,x,y){
    const r=this.room;
    this.auto=false;
    const target=clamp(this.zoom*factor,Math.min(this.zoom,.08),3.4),k=target/this.zoom;
    const dx=x===undefined?0:x-r.left-r.x,dy=y===undefined?0:y-r.top-r.y;
    this.tx=dx-(dx-this.tx)*k;this.ty=dy-(dy-this.ty)*k;
    this.zoom=target;this.transform();
  }
  reveal(id,force=false){
    const n=this.index.get(id); if(!n)return;
    const r=this.room, x=n.x*this.zoom+this.tx+r.x,y=n.y*this.zoom+this.ty+r.y;
    if(force || this.zoom*n.scale<.38 || x<50 || x>r.w-50 || y<70 || y>r.h-70) {
      this.auto=false;this.zoom=Math.max(this.zoom,.95/n.scale);
      this.tx=-n.x*this.zoom;this.ty=-n.y*this.zoom;this.transform();
    }
  }
  position(id){
    const btn=this.buttons.get(id);
    if(!btn)return null;
    const r=btn.querySelector('.orb').getBoundingClientRect();
    return {x:r.x+r.width/2,y:r.y+r.height/2};
  }
  paths(id){return this.edges.filter(e=>e.a.id===id&&e.kind==='prereq').map(e=>e.line)}
  element(id){return this.buttons.get(id)}
  newLocation(scale){return plantPosition([...this.groups.values()],scale)}
  point(parents,treeId){
    const g=this.groups.get(treeId);
    const sign=(g.orientation==='reverse'?-1:1)*(g.template==='basic'?-1:1);
    const nodes=this.data.nodes.filter(n=>n.treeId===treeId).map(n=>({...n,y:n.y*sign}));
    const p=freeSpot(nodes,parents,{x:0,y:0});
    return {x:p.x,y:sign*p.y||0};
  }
  layout(treeId){
    const local=this.data.nodes.filter(n=>n.treeId===treeId);
    const ids=new Set(local.map(n=>n.id));
    const forward=arrange(local.map(n=>({...n,parents:n.parents.filter(id=>ids.has(id)),children:n.children.filter(id=>ids.has(id))})));
    const t=this.groups.get(treeId);
    return (t.orientation==='reverse')!==(t.template==='basic')?forward.map(p=>({...p,y:-p.y})):forward;
  }
  setMode(on,kind='prereq'){
    this.linkMode=on;this.kind=kind;this.first=null;this.last=null;
    this.ghost.setAttribute('d','');
    this.el.classList.toggle('connecting',on);
    this.setSelection(this.selection);
    this.hooks.linkHint(on,null,kind);
  }
  setSelection(id,active=this.active){
    this.selection=id;
    this.active=this.index.get(id)?.treeId??active;
    this.buttons.forEach((button,k)=>{
      button.classList.toggle('selected',k===id);
      button.classList.toggle('anchor',k===this.first);
      button.setAttribute('aria-pressed',String(k===id));
    });
    for(const g of this.groups.values())g.el.classList.toggle('active',g.id===this.active);
    for(const e of this.edges||[])e.el.classList.toggle('related',e.b.id===id||e.a.id===id);
  }
  placeHandle(g){
    const {cx,top}=g.box=frame(g,g.members);
    g.el.style.transform=`translate(${cx}px,${top+21}px) translate(-50%,-50%) scale(var(--label-zoom,1))`;
    if(g.empty)g.empty.style.transform=`translate(${g.x}px,${g.y}px) translate(-50%,-50%)`;
  }
  render(data,selected,fit=false,active=null,retain=null){
    if(retain)this.auto=false;
    this.drag=null;
    this.el.classList.remove('moving','panning');
    this.data=data;
    this.pixel=data.prefs.theme==='pixels';
    this.empty.hidden=!!data.trees.length;
    this.index=new Map();
    this.groups.clear();this.buttons.clear();
    this.handles.replaceChildren();
    const fragment=document.createDocumentFragment();
    for(const t of data.trees){
      const el=document.createElement('div');
      el.dataset.tree=t.id;el.className='tree-handle'+(t.doneAt?' finished':'');el.innerHTML=groupHTML(t);
      this.handles.append(el);
      this.groups.set(t.id,{...t,el,members:[],seq:0});
    }
    // Only the ten-ball layout reserves all ten numbers. A bare root branches at 2.
    for(const raw of data.nodes)if(raw.slot!==null){
      const g=this.groups.get(raw.treeId);
      g.seq=Math.max(g.seq,g.template==='basic'||(raw.slot>1&&g.template!=='empty')?10:1);
    }
    for(const raw of data.nodes){
      const g=this.groups.get(raw.treeId);
      const serial=raw.isEnd&&raw.slot===null?'':raw.slot??++g.seq;
      const scale=g.scale*(!this.pixel&&raw.slot===1&&g.template!=='legacy'?1.25:1);
      const title=raw.title||serial+' 号球';
      const caption=title===g.title?title:g.title+' · '+title;
      const n={...raw,...worldPoint(g,raw),scale,local:raw,serial,title,caption};
      g.members.push(n);this.index.set(n.id,n);
      const btn=document.createElement('button');
      btn.type='button';btn.className='chapter '+n.status;btn.dataset.node=n.id;btn.dataset.number=String(n.serial);
      if(n.slot===1&&g.template!=='legacy')btn.classList.add('root-orb');
      if(n.isEnd)btn.classList.add('review-orb');
      btn.setAttribute('aria-label',caption+'，'+labels[n.status]);
      btn.title=caption+' · '+labels[n.status]+(n.isEnd?' · 双击查看复习与自测':n.status==='draft'?' · 点击填写':(n.status==='ready'?' · 双击完成':'')+' · 右键编辑');
      btn.style.transform=nodeTransform(n);btn.style.setProperty('--tree-scale',scale);
      btn.innerHTML=chapterHTML(n,this.pixel);
      fragment.append(btn);this.buttons.set(n.id,btn);
    }
    this.nodesEl.replaceChildren(fragment);
    for(const g of this.groups.values()){
      if(!g.members.length){
        const add=document.createElement('button');
        add.className='empty-group';add.dataset.addTo=g.id;
        add.innerHTML=icon('add',17)+'添加章节';this.handles.append(add);g.empty=add;
      }
      this.placeHandle(g);
    }
    this.obstacles=buildObstacles([...this.index.values()],this.pixel);
    this.routes.replaceChildren();this.edges=[];
    const ns='http://www.w3.org/2000/svg';
    const links=document.createDocumentFragment();
    const draw=(from,to,kind)=>{
      const a=this.index.get(from),b=this.index.get(to),free=kind==='link';
      const state=!a.doneAt?'locked':b.doneAt?'done':'ready';
      const cross=a.treeId!==b.treeId;
      const el=document.createElementNS(ns,'g');
      el.dataset.from=from;el.dataset.to=to;el.dataset.kind=kind;
      el.classList.add('wire',state);el.classList.toggle('bridge',cross);
      el.classList.toggle('association',free);
      const title=document.createElementNS(ns,'title');
      title.textContent=a.caption+(free?' ↔ ':' → ')+b.caption+' · 点击编辑连线';
      el.innerHTML=`<path class="track"/><path class="line" ${free?'':`marker-end="url(#tip-${cross?'bridge':state})"`}/>${free||state==='locked'?'':'<path class="flow"/>'}<path class="hit"/>`;
      el.prepend(title);
      const edge={a,b,kind,el,paths:el.querySelectorAll('path'),line:el.querySelector('.line')};
      this.edges.push(edge);this.trace(edge);links.append(el);
    };
    for(const b of this.index.values())for(const key of b.parents)draw(key,b.id,'prereq');
    for(const link of data.links)draw(link.from,link.to,'link');
    this.routes.append(links);
    this.setSelection(selected,active);
    if(this.first&&!this.index.has(this.first))this.setMode(false);
    if(this.auto||fit)this.fit();else this.transform();
    if(retain)this.retainHandle(retain);
  }
  trace(e){
    const d=wire(e.a,e.b,this.pixel,this.obstacles);
    e.paths.forEach(p=>p.setAttribute('d',d));
  }
  dragObject(d,x,y) {
    const group=this.groups.get(d.group||this.index.get(d.node).treeId);
    const affected=d.node?[this.index.get(d.node)]:group.members;
    if(d.group){group.x=x;group.y=y}
    for(const n of affected){
      Object.assign(n,d.group?worldPoint(group,n.local):{x,y});
      this.buttons.get(n.id).style.transform=nodeTransform(n);
    }
    this.placeHandle(group);
    this.obstacles=buildObstacles([...this.index.values()],this.pixel);
    for(const e of this.edges)if(d.group?(e.a.treeId===d.group||e.b.treeId===d.group):(e.a.id===d.node||e.b.id===d.node))this.trace(e);
  }
  nodeClick(id,keyboard=false){
    if(this.linkMode){
      if(!this.first){
        this.first=id; this.hooks.select(id); this.hooks.linkHint(true,this.index.get(id),this.kind);
      }else if(this.first===id)this.setMode(true,this.kind);
      else this.hooks.connect(this.first,id,this.kind);
      return;
    }
    if(this.index.get(id).status==='draft'){
      this.last=null;this.hooks.select(id);this.hooks.edit(id);return;
    }
    const now=performance.now();
    if(!keyboard&&this.last===id&&now-this.lastTime<385&&(this.index.get(id).status==='ready'||this.index.get(id).isEnd)){
      this.last=null;this.hooks.complete(id);
    }else{
      this.last=id;this.lastTime=now;this.hooks.select(id);
    }
  }
  handleEvents(){
    const el=this.el;
    el.addEventListener('wheel',e=>{
      if(!this.groups.size||e.target.closest('.canvas-ui')||this.drag)return;
      e.preventDefault();this.zoomBy(Math.exp(-clamp(e.deltaY,-180,180)*.00155),e.clientX,e.clientY);
    },{passive:false});
    el.addEventListener('pointerdown',e=>{
      if(!this.groups.size||e.target.closest('.canvas-ui,[data-tree-action],[data-add-to]') || (e.button!==0 && e.button!==1) || this.drag)return;
      const node=e.button===0?e.target.closest('[data-node]')?.dataset.node:null;
      const group=e.button===0?e.target.closest('[data-grip]')?.dataset.grip:null;
      const edge=e.button===0?e.target.closest('[data-from]')?.dataset:null;
      const obj=group?this.groups.get(group):this.index.get(node);
      this.drag={pointer:e.pointerId,node,group,edge,x:e.clientX,y:e.clientY,ox:obj?.x??this.tx,oy:obj?.y??this.ty,started:false,auto:this.auto};
      if(document.activeElement?.matches('button'))document.activeElement.blur();
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove',e=>{
      const d=this.drag;
      if(this.linkMode&&this.first){
        const n=this.index.get(this.first),r=this.room;
        if(n)this.ghost.setAttribute('d',`M${n.x} ${n.y}L${(e.clientX-r.x-r.left-this.tx)/this.zoom} ${(e.clientY-r.y-r.top-this.ty)/this.zoom}`);
      }
      if(!d||d.pointer!==e.pointerId)return;
      const dx=e.clientX-d.x,dy=e.clientY-d.y;
      if(!d.started&&Math.hypot(dx,dy)<5)return;
      if(d.node&&this.linkMode){d.started=true;return}
      d.started=true;this.auto=false;this.last=null;
      if(d.node||d.group) {
        el.classList.add('moving');
        const step=e.shiftKey?20:1;
        const pos=(base,move)=>Math.round((base+move/this.zoom)/step)*step;
        this.dragObject(d,pos(d.ox,dx),pos(d.oy,dy));
      }else{
        this.tx=d.ox+dx;this.ty=d.oy+dy;el.classList.add('panning');this.transform();
      }
    });
    const end=(e,cancel=false)=>{
      const d=this.drag;
      if(!d||d.pointer!==e.pointerId)return;
      this.drag=null;el.classList.remove('panning','moving');
      if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);
      if(cancel){
        if(d.node||d.group)this.dragObject(d,d.ox,d.oy);
        else {this.tx=d.ox;this.ty=d.oy;this.transform()}
        this.auto=d.auto;return;
      }
      if(!d.started){
        if(d.node)this.nodeClick(d.node);
        else if(d.group)this.hooks.activate(d.group);
        else if(d.edge&&!this.linkMode)this.hooks.editEdge(d.edge.from,d.edge.to,d.edge.kind);
        else if(this.first)this.setMode(true,this.kind);
      }else if(d.group){
        const t=this.groups.get(d.group);
        this.hooks.transformTree(t.id,{type:'tree.move',id:t.id,x:t.x,y:t.y});
      }else if(d.node&&!this.linkMode){
        const n=this.index.get(d.node),g=this.groups.get(n.treeId);
        if(n.x!==d.ox||n.y!==d.oy)this.hooks.move([{id:n.id,...localPoint(g,n)}]);
      }
    };
    el.addEventListener('pointerup',e=>end(e));
    el.addEventListener('pointercancel',e=>end(e,true));
    el.addEventListener('lostpointercapture',e=>end(e,true));
    el.addEventListener('click',e=>{
      const btn=e.target.closest('button');if(!btn)return;
      if(btn.dataset.addTo)return this.hooks.addTo(btn.dataset.addTo);
      if(btn.dataset.treeAction){
        const id=btn.closest('[data-tree]').dataset.tree;
        const a=btn.dataset.treeAction;
        if(a==='edit')return this.hooks.editTree(id);
        const old=this.groups.get(id).scale;
        const scale=a==='reset'?1:clamp(Math.round(100*old+(a==='less'?-10:10)),45,180)/100;
        if(scale!==old)this.hooks.transformTree(id,{type:'tree.put',id,scale});
        return;
      }
      if(e.detail===0&&btn.dataset.node)this.nodeClick(btn.dataset.node,true);
      if(e.detail===0&&btn.dataset.grip)this.hooks.activate(btn.dataset.grip);
    });
    el.addEventListener('contextmenu',e=>{
      e.preventDefault();
      const id=e.target.closest('[data-node]')?.dataset.node,group=e.target.closest('[data-tree]')?.dataset.tree;
      if(this.linkMode)this.setMode(false);
      else if(id)this.hooks.edit(id);else if(group)this.hooks.editTree(group);
    });
  }
}
