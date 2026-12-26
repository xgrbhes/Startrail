import { $, $$, esc, rpc, toast, warn, dateText, hydrateIcons, shake, nodeLabel, iconButton, rewardNames, rewardHint } from './common.js';
import { icon,logo,rewardArt,sprite } from './icons.js';
import { TreeCanvas } from './tree.js';
import { Fireworks,Synth } from './effects.js';
import { Panels } from './panels.js';

const audio=new Synth(), fx=new Fireworks($('#effects'));
const dom=document.documentElement;
let state,selected,active,tree,panels,items,celebrationTimer,chain=Promise.resolve();
const find=id=>items.get(id);
const pixel=()=>state.prefs.theme==='pixels';
const resolveSelection=(treeId)=>state.nodes.find(n=>n.treeId===treeId&&n.status==='ready')?.id
  ??state.nodes.find(n=>n.treeId===treeId)?.id??null;
const groupTitle=id=>state.trees.find(t=>t.id===id)?.title||'';
function qualified(id){
  const n=find(id);if(!n)return '';
  const title=n.title||n.slot+' 号球（待填写）',group=groupTitle(n.treeId);
  return state.trees.length>1&&group!==title?group+' · '+title:title;
}
function activate(id,focus=false){
  if(!state.trees.some(t=>t.id===id))return;
  active=id;
  if(find(selected)?.treeId!==id)selected=resolveSelection(id);
  tree.setSelection(selected,id);updateSelection();
  if(focus)tree.fit(id);
}
function updateDashboard(){
  const count=state.completed,total=state.total;
  $('#tree-count').textContent=state.trees.length;
  const percent=total?Math.round(count*100/total):0;
  $('#progress').innerHTML=`<div class="gauge" style="--percent:${percent}">
      <svg viewBox="0 0 90 90" fill="none" aria-hidden="true">
        <circle cx="45" cy="45" r="40" class="gauge-base" stroke-width="5"/>
        <circle cx="45" cy="45" r="40" class="gauge-value" stroke-width="5" stroke-linecap="round" transform="rotate(-90 45 45)" pathLength="100" stroke-dasharray="${percent} 100"/>

      </svg><strong>${percent}<em>%</em></strong></div>
    <div class="progress-info"><div class="section-line"><h2>学习进度</h2><button data-action="list" class="quiet">章节列表 ${icon('next',13)}</button></div>
    <div class="progress-text">已完成 <b>${count}</b><i>/</i><span>${total}</span> 章</div></div>`;
  $('#demo').hidden=![...state.nodes,...state.rewards].some(item=>item.demo);
  $('#reward-count').textContent=state.rewards.length||'';
  const rewards=$('#rewards');
  const before=rewards.scrollTop;
  rewards.innerHTML=state.rewards.map(r=>{
    const amount=Math.round(100*r.have/r.total);
    const label=r.status==='locked'?`${r.have}<span>/</span>${r.total}`:rewardNames[r.status];
    const desc=r.kind==='real'?'现实奖励':'虚拟徽章';
    const hint=r.status==='locked'?rewardHint(r,qualified):rewardNames[r.status];
    return `<button data-reward="${r.id}" class="reward-card ${r.status}" title="${esc(r.title+' · '+hint)}">
      <span class="reward-icon">${rewardArt(r.icon,pixel(),56)}</span>
      <span class="reward-copy"><span class="reward-head"><b>${esc(r.title)}</b>${icon(({locked:'lock',ready:'gift',claimed:'check',redeemed:'circleCheck'})[r.status],15,2)}</span>
      <span class="reward-meta"><span>${desc}</span><span class="amount">${label}</span></span>
      <span class="bar"><i style="width:${amount}%"></i></span></span>
      </button>`;
  }).join('');
  rewards.scrollTop=before;
  $('#save').classList.toggle('warning',!!state.warning);
  $('#save').innerHTML=state.warning?icon('info',15)+'独立快照异常 · 点此查看':icon('shield',15)+'已自动保存到本地<span>'+dateText(state.at,true)+'</span>';
  $('#save').title=state.warning||'查看备份和恢复选项';
}
function updateSelection(){
  const target=$('#selection'),n=find(selected);
  if(!n){
    if(active){target.innerHTML=`<div class="idle">${icon('layers',18)}<span>${esc(groupTitle(active))}</span><button class="text-btn" data-action="add-here">新建章节</button></div>`;return}
    target.innerHTML=`<div class="idle">${icon('book',24)}<span>选中章节后，在这里查看详情</span></div>`;
    return;
  }
  if(n.status==='draft'){
    target.innerHTML=`<div class="section-line"><h2 class="small-title">${esc(groupTitle(active))}</h2>
      ${iconButton('locate','focus','定位编号球')}</div>
      <div class="current-name"><h3>${n.slot} 号球</h3>${nodeLabel(n)}</div>
      <div class="parents">填写名称后计入学习进度</div>
      <div class="action-row"><button class="primary wide" data-action="edit">${icon('edit',17)}填写章节</button></div>`;
    return;
  }
  const isRoot=n.slot===1&&state.trees.some(t=>t.id===active&&t.template!=='legacy');
  const finished=n.status==='done',locked=n.status==='locked';
  const missing=n.missing.length;
  const note=n.note;
  const predecessors=n.parents.map(id=>{
    const p=find(id);
    return `<button class="prereq ${p.status}" title="定位到 ${esc(qualified(id))}" data-locate="${id}">${icon(p.doneAt?'check':'arrow',13,2.5)}<span>${esc(qualified(id))}</span></button>`;
  }).join('');
  target.innerHTML=`<div class="section-line">
      <h2 class="small-title" title="${esc(groupTitle(active))}">${isRoot?'总章节':esc(groupTitle(active))}</h2>
      <div class="short-tools">${iconButton('details','info','查看章节详情')}${iconButton('locate','focus','定位当前章节')}${iconButton('edit','edit','编辑章节')}</div></div>
    <div class="current-name"><h3 title="${esc(n.title)}">${esc(n.title)}</h3>${nodeLabel(n)}</div>
    ${note?`<button class="chapter-note" data-action="details" title="查看章节详情">${esc(note)}</button>`:''}
    <div class="parents">${predecessors?'<span>前置</span>'+predecessors:'<span class="muted">无前置章节</span>'}</div>
    <div class="action-row">
    ${finished ? `<button class="tool wide undo" data-action="undo" title="${esc(n.block||'撤销这次完成')}">${icon(n.block?'lock':'undo',16)}撤销完成</button>`
    : locked ? `<button class="tool wide" data-action="details">${icon('lock',16)}还需完成 ${missing} 章</button>`
    : `<button class="primary wide" data-action="done">${icon('circleCheck',18,2)}完成章节</button>`}
    ${isRoot?`<button class="tool branch-btn" data-action="child" title="以 1 号球为前置添加分支">${icon('add',16)}添加分支</button>`:`<button class="tool" data-action="child" title="添加后续章节" aria-label="添加后续章节">${icon('redraw',18)}</button>`}
    </div>
    ${finished?`<div class="done-date">${dateText(n.doneAt)} 完成</div>`:''}`;
}
function updateSound(){
  const p=state.prefs, muted=p.muted||p.volume===0;
  $('#sound').innerHTML=icon(muted?'mute':'sound',20);
  $('#toggle-mute').innerHTML=icon(muted?'mute':'sound',19);
  $('#toggle-mute').ariaLabel=muted?'取消静音':'静音';
  $('#toggle-mute').title=muted?'取消静音':'静音';
  $('#toggle-mute').setAttribute('aria-pressed',String(muted));
  $('#volume').value=p.volume;
  $('#level').textContent=p.volume+'%';
  $('#reduce').checked=p.reduceMotion;
  audio.configure(p);
}
function paint(next,opts={}){
  const old=state;
  state=next;
  items=new Map(state.nodes.map(n=>[n.id,n]));
  if(opts.reset){active=null;selected=null}
  if(opts.treeFocus&&next.focus)active=next.focus;
  if(opts.treeId)active=opts.treeId;
  if(opts.selectFocus&&next.focus){selected=next.focus;active=find(selected)?.treeId}
  if(!state.trees.some(t=>t.id===active))active=state.trees[0]?.id??null;
  if(!find(selected)||find(selected).treeId!==active)selected=resolveSelection(active);
  dom.classList.toggle('no-forest',!state.trees.length);
  dom.classList.toggle('no-side',!state.trees.length&&!state.rewards.length);
  $('#quick-reward').hidden=!!state.trees.length||!!state.rewards.length;
  $('#progress').hidden=$('#selection').hidden=!state.trees.length;
  dom.dataset.theme=state.prefs.theme;
  dom.classList.toggle('reduced',state.prefs.reduceMotion);
  for(const b of $$('[data-theme-id]'))b.setAttribute('aria-pressed',String(b.dataset.themeId===state.prefs.theme));
  updateSound();
  if(!opts.prefsOnly||old?.prefs.theme!==state.prefs.theme)tree.render(state,selected,opts.fit,active,opts.retain);
  updateDashboard();updateSelection();
  if(opts.selectFocus && next.focus)tree.reveal(next.focus);
  if(next.warning&&next.warning!==old?.warning)toast(next.warning,'info',6300);
}
// Serialize intent in one renderer. Revision checks in the main process guard stale clients.
function persist(run,opts={}){
  const execute=async()=>{
    try {
      const next=await run(state.rev);
      paint(next,opts);
      return next;
    }catch(e){
      warn(e.message);
      if(opts.resetOnError)paint(state);
      return null;
    }
  };
  chain=chain.then(execute,execute);
  return chain;
}
function save(a,opts={}){return persist(rev=>rpc('apply',rev,a),opts)}
const preference=patch=>save({type:'prefs',patch},{prefsOnly:true,resetOnError:true});
function select(id,reveal=false){
  if(!find(id))return;
  selected=id;active=find(id).treeId;tree.setSelection(id,active);updateSelection();
  if(reveal)tree.reveal(id);
}
function celebrate(item,title,detail,opts={}){
  $('#notices').replaceChildren();
  const box=$('#achievement');
  clearTimeout(celebrationTimer);
  box.innerHTML=`<div class="achievement-icon">${opts.reward?rewardArt(item.icon,pixel(),48):pixel()?sprite(item.icon,44):icon(item.icon,30,1.6)}</div>
    <div><small>${esc(title)}</small><strong>${esc(item.title)}</strong>${detail?`<span>${esc(detail)}</span>`:''}</div>`;
  box.hidden=false;box.classList.remove('show');
  void box.offsetWidth;box.classList.add('show');
  celebrationTimer=setTimeout(()=>{box.hidden=true},3400);
  audio.play(opts.reward?'reward':'complete');
  const r=$('#board').getBoundingClientRect();
  const pos=opts.pos||{x:r.left+r.width/2,y:r.top+r.height*.43};
  fx.start(pos.x,pos.y,state.prefs,opts);
}
async function complete(id) {
  const n=find(id);
  if(n?.status!=='ready')return;
  selected=id;active=n.treeId;
  const before=state;
  const next=await save({type:'node.done',id});
  if(!next)return;
  const justOpened=next.nodes.filter(n=>n.status==='ready'&&before.nodes.find(c=>c.id===n.id)?.status==='locked');
  const canClaim=next.rewards.filter(r=>r.status==='ready'&&before.rewards.find(old=>old.id===r.id)?.status==='locked');
  const info=[];
  if(justOpened.length)info.push(`解锁 ${justOpened.length} 个章节`);
  if(canClaim.length)info.push(`${canClaim.length} 份奖励可领取`);
  if(next.completed===next.total&&next.total===next.nodes.length)info.push('全部章节已完成');
  if(canClaim.length)$(`[data-reward="${canClaim[0].id}"]`)?.scrollIntoView({block:'nearest'});
  tree.reveal(id);
  celebrate(n,pixel()?'达成成就！':'章节已完成',info.join(' · '),{pos:tree.position(id),paths:tree.paths(id)});
}
function openReward(id){
  const r=state.rewards.find(r=>r.id===id);if(!r)return;
  if(r.status==='locked'){
    audio.play('lock');
    shake($(`[data-reward="${r.id}"]`));
  }
  panels.rewardDetail(id);
}
function linkHint(on,n,kind){
  const el=$('#link-hint');
  $('#connect').setAttribute('aria-pressed',String(on));
  $('#connect').innerHTML=on?icon('close',16)+'退出连线':icon('connect')+'连线';
  el.hidden=!on;
  if(!on){el.replaceChildren();return}
  const hint=n?(kind==='link'?'选择另一章':'选择后续章节'):(kind==='link'?'自由连接，不上锁':'先点前置，再点后续');
  el.innerHTML=`<div class="wire-modes">
    <button data-kind="prereq" aria-pressed="${kind==='prereq'}">前置</button>
    <button data-kind="link" aria-pressed="${kind==='link'}">关联</button>
    </div><span>${hint}</span><button id="manual-edge">管理连线</button>`;
}
function wireEvents(){
  for(const b of $$('[data-window]')) b.onclick=()=>rpc('window',b.dataset.window);
  for(const b of $$('[data-theme-id]'))b.onclick=async()=>{
    if(b.dataset.themeId===state.prefs.theme)return;
    if(await preference({theme:b.dataset.themeId}))audio.play('tap');
  };
  $('#sound').onclick=()=>{$('#audio-pop').hidden=!$('#audio-pop').hidden};
  $('[data-hide="audio"]').onclick=()=>{$('#audio-pop').hidden=true};
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('#audio-pop,#sound'))$('#audio-pop').hidden=true;
    audio.wake();
  },true);
  $('#toggle-mute').onclick=async()=>{
    const p=state.prefs;
    if(await preference({muted:p.volume?!p.muted:false,volume:p.volume||48}))audio.play('tap');
  };
  $('#volume').oninput=e=>{$('#level').value=e.target.value+'%';audio.configure({...state.prefs,volume:+e.target.value,muted:false})};
  $('#volume').onchange=async e=>{if(await preference({volume:+e.target.value,muted:false}))audio.play('tap')};
  $('#reduce').onchange=e=>preference({reduceMotion:e.target.checked});
  $('#in').onclick=()=>tree.zoomBy(1.18);
  $('#out').onclick=()=>tree.zoomBy(1/1.18);
  $('#zoom').onclick=()=>tree.zoomBy(1/tree.zoom);
  $('#fit').onclick=()=>tree.fit();
  $('#new-tree').onclick=$('#empty-add').onclick=()=>panels.treeEditor();
  $('#forest-list').onclick=()=>panels.forestList();
  $('#quick-reward').onclick=()=>panels.reward();
  $('#arrange').onclick=()=>panels.layout();
  $('#help').onclick=()=>panels.help();
  $('#demo').onclick=()=>panels.demo();
  $('#backups').onclick=$('#save').onclick=()=>panels.backups();
  $('#find').onclick=()=>panels.search();
  $('#connect').onclick=()=>{
    if(!tree.linkMode&&state.nodes.length<2)return toast('先建好两个章节，再把它们连起来。','info');
    tree.setMode(!tree.linkMode);
  };
  $('#link-hint').onclick=e=>{
    const mode=e.target.closest('[data-kind]')?.dataset.kind;
    if(mode)tree.setMode(true,mode);
    if(e.target.closest('#manual-edge'))panels.edge(null,null,tree.first,tree.kind);
  };
  $('#add-node').onclick=()=>panels.node();
  $('#add-reward').onclick=()=>panels.reward();
  $('#side').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.locate){
      select(b.dataset.locate,true);
      if(find(b.dataset.locate)?.status==='draft')panels.node(b.dataset.locate);
      return;
    }
    if(b.dataset.reward)return openReward(b.dataset.reward);
    ({
      'add-here':()=>panels.node(),list:()=>panels.search(),locate:()=>tree.reveal(selected,true),
      edit:()=>panels.node(selected),details:()=>panels.nodeDetail(selected),
      child:()=>panels.node(null,[selected]),done:()=>complete(selected),
      undo:()=>panels.undo(selected)
    })[b.dataset.action]?.();
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      if($('#dialog').open)return;
      if(!$('#audio-pop').hidden)$('#audio-pop').hidden=true;
      else if(tree.linkMode)tree.setMode(false);
      else $('#achievement').hidden=true;
      return;
    }
    if($('#dialog').open||e.target.matches('input,textarea,select')||e.altKey)return;
    const key=e.key.toLowerCase();
    if(e.ctrlKey){
      if(key==='n')e.shiftKey?panels.treeEditor():panels.node();
      else if(key==='f')panels.search();
      else if(key==='enter'&&selected)complete(selected);
      else if(key==='0')tree.fit();
      else if(key==='='||key==='+')tree.zoomBy(1.18);
      else if(key==='-')tree.zoomBy(1/1.18);
      else return;
    }else if(key==='f')tree.fit();
    else if(key==='l')$('#connect').click();
    else if(key==='?')panels.help();
    else if(key==='e'&&selected)panels.node(selected);
    else return;
    e.preventDefault();
  });
}
async function boot(){
  hydrateIcons();$('#logo').innerHTML=logo();
  const {state:initial,icons,limits,version}=await rpc('load');
  tree=new TreeCanvas($('#board'),{
    select,activate,complete,edit:id=>panels.node(id),editEdge:(a,b,kind)=>panels.edge(a,b,null,kind),linkHint,
    addTo:id=>panels.node(null,[],id),editTree:id=>panels.treeEditor(id),
    transformTree:(id,action)=>save(action,{resetOnError:true,treeId:id,retain:id}),
    connect:async(from,to,kind)=>{
      if(await save({type:'edge.put',from,to,kind})){
        tree.setMode(false);select(to);audio.play('tap');toast(kind==='link'?'已关联，解锁条件不变':'前置条件已更新');
      }
    },move:points=>save({type:'node.move',points},{resetOnError:true}),
    zoom:n=>{$('#zoom').textContent=n?n+'%':'<1%'}
  });
  panels=new Panels({
    get state(){return state},get active(){return active},activate,qualified,tree,icons,limits,version,find,select,save,pixel,complete,
    play:s=>audio.play(s),celebrate,
    restore:token=>persist(rev=>rpc('restore',rev,token),{fit:true,reset:true})
  });
  paint(initial,{fit:true});wireEvents();
  $('#loading').remove();
  if(initial.recovered)panels.recovery(initial.recovered);
}
boot().catch(e=>{$('#loading').textContent='无法读取学习树。'+e.message;console.error(e)});
