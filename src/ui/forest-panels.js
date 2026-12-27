import {$,$$,esc,toast,warn} from './common.js';
import {icon} from './icons.js';

// A thumbnail is just a diagram. No record is created until the form is submitted.
function preview(direction,legacy=false,free=false,end=false){
  if(free&&end){
    const [start,finish]=direction==='reverse'?[99,29]:[29,99];
    return `<svg viewBox="0 0 120 128" aria-hidden="true"><path d="M60 ${start}V${finish}" stroke="currentColor" stroke-width="1.5" opacity=".55"/>
      <circle cx="60" cy="${start}" r="13" fill="currentColor"/><text x="60" y="${start+4}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--panel)">1</text>
      <circle cx="60" cy="${finish}" r="10" stroke="currentColor" stroke-width="1.5" fill="var(--tile)"/></svg>`;
  }
  if(free)direction='empty';
  if(direction==='empty')return `<svg viewBox="0 0 120 128" aria-hidden="true"><circle cx="60" cy="64" r="14" fill="currentColor"/><text x="60" y="68" text-anchor="middle" font-size="12" font-weight="600" fill="var(--panel)">1</text></svg>`;
  const reverse=direction==='reverse';
  const points=[[60,12],[91,25],[29,25],[91,51],[29,51],[60,64],[91,78],[29,78],[60,90],[60,116]];
  if(!legacy)[points[0],points[9]]=[points[9],points[0]];
  const parents=legacy?[0,0,1,2,0,3,4,5,8]:[3,4,6,7,8,8,8,0,5];
  const xy=points.map(([x,y])=>reverse?[120-x,128-y]:[x,y]);
  return `<svg viewBox="0 0 120 128" aria-hidden="true">
    <g stroke="currentColor" stroke-width="1.2" opacity=".55">${parents.map((p,i)=>`<path d="M${xy[p]}L${xy[i+1]}"/>`).join('')}</g>
    ${xy.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i===0?10:i===9?8:6}" stroke="currentColor" stroke-width="1.2" fill="${i===0?'currentColor':'var(--tile)'}"/>
      ${i===0||i===9?`<text x="${x}" y="${y+3}" text-anchor="middle" fill="${i===0?'var(--panel)':'currentColor'}" font-size="9" font-weight="600">${i+1}</text>`:''}`).join('')}</svg>`;
}
function button(a,label,cls='text-btn',glyph){
  return `<button type="button" data-action="${a}" class="${cls}">${glyph?icon(glyph,16):''}${label}</button>`;
}
export class ForestPanels {
  treeEditor(id=null){
    const t=this.state.trees.find(t=>t.id===id);
    const scale=t?Math.round(t.scale*100):100;
    const modes=t?[['normal','正树'],['reverse','逆树']]:[['normal','正树'],['reverse','逆树'],['empty','空白树']];
    const mode=t?.orientation||'normal';
    const modeButtons=modes.map(([key,name])=>`<label class="template-tile">
      <input type="radio" name="layout" value="${key}" ${mode===key?'checked':''}>
      <span>${preview(key,t?.template==='legacy',t?.template==='empty',t?.endId)}<b>${name}</b></span></label>`).join('');
    this.show(t?'编辑生命之树':'新建生命之树',`
      <label class="field">${t?.template==='legacy'?'树名':'总章节名称'}<input data-focus type="text" name="title" value="${esc(t?.title)}" placeholder="请填写名称" maxlength="48" required></label>
      <fieldset><legend>${t?'方向':'起始布局'}</legend><div class="templates">${modeButtons}</div></fieldset>
      <p class="layout-info"></p>
      <div class="size-box">
        <label for="tree-size">树的大小</label><output id="tree-value">${scale}%</output>
        <input id="tree-size" name="scale" type="range" min="45" max="180" step="1" value="${scale}">
        <div>${[60,100,140].map((n,i)=>`<button type="button" data-size-preset="${n}">${['小树','标准','大树'][i]}</button>`).join('')}</div>
      </div>
      ${t&&!t.endId?button('add-endpoint','添加复习与自测','tool','flag'):''}`,{
        cls:'tree-editor',extra:t?button('remove-tree','删除这棵树','text-btn red','trash'):'',
        primary:t?'保存修改':'创建',
        submit:async form=>{
          const layout=form.get('layout'),scale=Number(form.get('scale'))/100;
          const cmd={type:'tree.put',id,title:form.get('title').trim(),
            orientation:layout==='reverse'?'reverse':'normal',scale};
          if(!t)Object.assign(cmd,{template:layout==='empty'?'empty':'basic',...this.app.tree.newLocation(scale)});
          if(await this.app.save(cmd,{treeFocus:true,fit:!t||t.orientation!==cmd.orientation,retain:t&&t.orientation===cmd.orientation&&scale!==t.scale?t.id:null})){
            this.close();this.app.tree.setMode(false);this.app.play('tap');
          }
        }
      });
    const radioChange=()=>{
      const mode=$('[name=layout]:checked',this.d).value;
      $('.layout-info',this.d).textContent=t?'翻转只改变排列方向，原有连线和完成记录会保留。':
        mode==='empty'?'从 1 号总章开始，按需添加分支。收尾时可在「全部树」添加不带编号的复习终点。':
        (mode==='normal'?'1 号在下，10 号在上。':'1 号在上，10 号在下。')+'2–9 号由你填写，10 号是随树名更新的复习与自测。';
    };
    for(const r of $$('[name=layout]',this.d))r.onchange=radioChange;
    radioChange();
    const slider=$('#tree-size'),out=$('#tree-value');
    const sync=()=>{
      out.textContent=slider.value+'%';
      for(const b of $$('[data-size-preset]',this.d))b.setAttribute('aria-pressed',String(b.dataset.sizePreset===slider.value));
    };
    slider.oninput=sync;
    for(const b of $$('[data-size-preset]',this.d))b.onclick=()=>{slider.value=b.dataset.sizePreset;sync()};
    sync();this.bind('remove-tree',()=>this.removeTree(t));
    this.bind('add-endpoint',()=>{
      const form=new FormData(this.form);
      if(form.get('title').trim()!==t.title||form.get('layout')!==t.orientation||Number(form.get('scale'))!==scale)
        return warn('请先保存对树的修改，再添加复习与自测。');
      return this.addEnd(t.id);
    });
  }
  async addEnd(id){
    if(this.busy)return;
    this.busy=true;
    try{if(await this.app.addEndpoint(id))this.close()}finally{this.busy=false}
  }
  removeTree(t){
    const ids=new Set(this.state.nodes.filter(n=>n.treeId===t.id).map(n=>n.id));
    const r=this.state.rewards.find(r=>!['exam','record'].includes(r.rule.type)&&(r.proof.some(p=>ids.has(p))||
      (r.rule.type==='trees'?r.rule.ids.includes(t.id):r.rule.ids?.some(p=>ids.has(p)))));
    if(r)return warn(`「${r.title}」引用了这棵树，请先处理这份奖励。`);
    const direct=this.state.goals.find(g=>g.treeIds.includes(t.id));
    if(direct)return warn(`请先编辑考试树「${direct.title}」，在关联学习树中取消勾选这棵树。`);
    const linked=this.state.goals.find(g=>g.exams.some(e=>e.weaknesses.some(w=>w.treeId===t.id)));
    if(linked)return warn(`考试树「${linked.title}」中的薄弱点关联了这棵树，请先解除关联。`);
    const reviews=this.state.reviews.filter(item=>item.treeId===t.id).length;
    const affected=this.state.nodes.filter(n=>n.treeId!==t.id&&n.parents.some(p=>ids.has(p)));
    const completed=affected.find(n=>n.doneAt);
    if(completed)return warn(`「${this.app.qualified(completed.id)}」已完成并依赖这棵树，不能删除。`);
    const count=this.state.nodes.reduce((sum,n)=>sum+n.parents.filter(p=>ids.has(p)!==ids.has(n.id)).length,0)
      +this.state.links.filter(e=>ids.has(e.from)!==ids.has(e.to)).length;
    this.confirm('删除生命之树',`<p>将删除「${esc(t.title)}」的 ${ids.size} 个节点和所有相关连线。${count?`其中有 ${count} 条跨树连线。`:''}</p>
      ${reviews?`<p>同时删除本树的 ${reviews} 条复习与自测记录。</p>`:''}
      ${affected.length?`<p>以下章节会解除对它的依赖。${affected.map(n=>esc(this.app.qualified(n.id))).join('、')}</p>`:''}
      <p class="muted">会先保留保护快照。其他树和奖励会保留。</p>`,
      '删除这棵树',async()=>{
        if(!await this.app.save({type:'tree.remove',id:t.id},{fit:true}))return false;
        this.app.tree.setMode(false);return true;
      },{destructive:true});
  }
  forestList(){
    const rows=this.state.trees.map(t=>{
      const members=this.state.nodes.filter(n=>n.treeId===t.id);
      return `<div class="forest-row">
        <button type="button" data-open-tree="${t.id}" title="定位这棵树">
          <span>${preview(members.length>1?t.orientation:'empty',t.template==='legacy',t.template==='empty',t.endId)}</span>
          <div><b>${esc(t.title)}</b>
          <small>${t.template==='empty'?'自建树':t.orientation==='normal'?'正树':'逆树'} · ${Math.round(t.scale*100)}% · ${members.filter(n=>n.doneAt).length} / ${members.filter(n=>n.title).length} 章完成</small></div>
        </button>
        ${!t.endId?`<button type="button" class="text-btn" data-end-tree="${t.id}" title="为当前树添加复习终点">${icon('add',14)}复习与自测</button>`:
          t.doneAt?`<button type="button" class="text-btn" data-review-tree="${t.endId}">${icon('circleCheck',14)}再次复习</button>`:''}
        <button type="button" class="icon-btn" data-edit-tree="${t.id}" aria-label="编辑树" title="修改名称、方向和大小">${icon('edit',16)}</button>
      </div>`;
    }).join('');
    this.show('全部生命之树',`<div class="forest-list">${rows}</div><p class="inline-note">点树名定位到单棵树。拖动画布上的树名可以移动整棵树。</p>`,
      {cls:'compact',extra:button('create-tree','新建生命之树','text-btn','add'),cancelText:'显示全部'});
    for(const b of $$('[data-open-tree]',this.d))b.onclick=()=>{this.close();this.app.activate(b.dataset.openTree,true)};
    for(const b of $$('[data-edit-tree]',this.d))b.onclick=()=>this.treeEditor(b.dataset.editTree);
    for(const b of $$('[data-end-tree]',this.d))b.onclick=()=>this.addEnd(b.dataset.endTree);
    for(const b of $$('[data-review-tree]',this.d))b.onclick=()=>this.review(b.dataset.reviewTree);
    this.bind('create-tree',()=>this.treeEditor());
    this.bind('cancel',()=>{this.close();this.app.tree.fit()});
  }
  layout(){
    const id=this.app.active;
    const nodes=this.state.nodes.filter(n=>n.treeId===id);
    if(!nodes.length)return this.treeEditor(id);
    if(nodes.length<2)return toast('这棵树还没有需要整理的分支。','info');
    const hasSlots=nodes.some(n=>n.slot>1)&&this.state.trees.find(t=>t.id===id)?.template!=='empty';
    this.show('整理当前树',`<p>只调整「${esc(this.state.trees.find(t=>t.id===id).title)}」的位置，保留所有连线和完成记录。</p>
      <div class="layout-options">
        ${hasSlots?button('to-template','还原十球模板中的节点位置','tool','cosmos'):''}
        ${button('to-layers','根据前置关系分层排列','tool','redraw')}
      </div><p class="inline-note">整理前会自动保存保护快照。${hasSlots?'还原模板不会补建已删除的章节或连线。':''}</p>`,{cls:'compact'});
    const run=async cmd=>{
      if(this.busy)return;this.busy=true;
      try{if(await this.app.save(cmd,{fit:true})){this.close();toast('已整理当前树')}}finally{this.busy=false}
    };
    this.bind('to-template',()=>run({type:'tree.arrange',id}));
    this.bind('to-layers',()=>run({type:'node.move',points:this.app.tree.layout(id)}));
  }
  edge(from,to,first=null,kind='prereq'){
    const old=from&&to?{from,to,kind}:null;
    const qualified=id=>esc(this.app.qualified(id));
    const allEdges=old?[]:[...this.state.nodes.flatMap(n=>n.parents.map(p=>({from:p,to:n.id,kind:'prereq'}))),...this.state.links.map(l=>({...l,kind:'link'}))];
    const switcher=allEdges.length?`<label class="field">选择操作<select id="existing-link" aria-label="新建或选择已有连线">
      <option value="">新建连线</option>
      <optgroup label="编辑或删除已有连线">${allEdges.map((e,i)=>`<option value="${i}">${qualified(e.from)} ${e.kind==='link'?'↔':'→'} ${qualified(e.to)}</option>`).join('')}</optgroup>
    </select></label>`:'';
    const options=selected=>this.state.nodes.map(n=>`<option value="${n.id}" ${selected===n.id?'selected':''}>${qualified(n.id)}</option>`).join('');
    const initial=from||first||this.state.nodes[0]?.id;
    const target=to||this.state.nodes.find(n=>n.id!==initial&&!n.parents.includes(initial))?.id;
    this.show(old?'编辑连线':'管理连线',switcher+`<fieldset><legend>类型</legend><div class="switches">
      <label><input type="radio" name="kind" value="prereq" ${kind==='prereq'?'checked':''}><span>前置 · 影响解锁</span></label>
      <label><input type="radio" name="kind" value="link" ${kind==='link'?'checked':''}><span>关联 · 自由连接</span></label>
      </div></fieldset>
      <label class="field"><span id="start-label"></span><select name="from">${options(initial)}</select></label>
      <label class="field"><span id="end-label"></span><select name="to">${options(target)}</select></label>
      <p class="inline-note" id="edge-help"></p>`,
      {cls:'compact',primary:old?'保存连线':'建立连线',extra:old?button('remove-edge','删除连线','text-btn red','trash'):'',
        submit:async f=>{
          const target=f.get('to');
          if(await this.app.save({type:'edge.put',kind:f.get('kind'),from:f.get('from'),to:target,old})){
            this.app.tree.setMode(false);this.app.select(target);this.close();toast('连线已更新');
          }
        }});
    const describe=()=>{
      const free=$('[name=kind]:checked',this.d).value==='link';
      $('#start-label').textContent=free?'第一个节点':'前置章节';
      $('#end-label').textContent=free?'第二个节点':'后续章节';
      const end=this.app.find(this.form.elements.to.value)?.isEnd;
      $('#edge-help').textContent=free?'两端可以属于不同的树。关联线可以成环，不影响完成顺序。':
        end?'复习终点始终要求学完本树所有已命名章节，也可以增加其他树的前置。':'所有前置章节完成后才能解锁后续章节。前置关系不能成环。';
    };
    for(const b of $$('[name=kind]',this.d))b.onchange=describe;
    this.form.elements.to.onchange=describe;
    describe();
    if(switcher)$('#existing-link').onchange=e=>{
      if(e.target.value==='')return;
      const link=allEdges[Number(e.target.value)];
      this.edge(link.from,link.to,null,link.kind);
    };
    this.bind('remove-edge',()=>{
      this.confirm('删除连线',`<p>移除「${qualified(from)}」与「${qualified(to)}」之间的${kind==='link'?'关联线':'前置条件'}？</p><p class="muted">两个章节都会保留。</p>`,'删除连线',
        async()=>{
          if(!await this.app.save({type:'edge.remove',from,to,kind}))return false;
          this.app.tree.setMode(false);toast('已删除连线');return true;
        },{destructive:true});
    });
  }
}
