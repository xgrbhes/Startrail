import {ForestPanels} from './forest-panels.js';
import { $, $$, dateText, esc, rpc, toast, warn, shake, nodeLabel, iconButton, rewardNames, rewardHint } from './common.js';
import { icon,sprite,iconNames,rewardArt } from './icons.js';

function action(id,text,graphic='',cls='text-btn'){
  return `<button type="button" data-action="${id}" class="${cls}">${graphic?icon(graphic,16):''}${text}</button>`;
}
const radio=(group,id,label,on)=>`<label><input type="radio" name="${group}" value="${id}" ${on?'checked':''}><span>${label}</span></label>`;
const primaryOf=dialog=>$('.dialog-submit',dialog);
const optionalNote=n=>n.note?`<p class="plain-note">${esc(n.note)}</p>`:'';
const countLabel=s=>`${s.trees} 棵树 · 已完成 ${s.completed}/${s.total} 章 · 已领取 ${s.claimed}/${s.rewards} 份奖励`;
const tag=(type,text)=>`<span class="chip ${type}">${esc(text)}</span>`;
export class Panels extends ForestPanels {
  constructor(app){
    super();
    this.app=app;
    this.d=$('#dialog');
    this.busy=false;
    this.d.addEventListener('cancel',e=>{e.preventDefault();if(!this.busy)this.cancel()});
  }
  get state(){return this.app.state}
  get form(){return $('form',this.d)}
  close(){
    this.d.close();
    this.d.replaceChildren();
    this.busy=false;
  }
  cancel(){
    if(this.back)this.back();else this.close();
  }
  bind(id,fn) {
    const b=$(`[data-action="${id}"]`,this.d);
    if(b)b.onclick=async e=>{
      if(this.busy)return;
      try{await fn(e)}catch(err){warn(err.message)}
    };
  }
  show(title,body,opt={}){
    const d=this.d;
    $('#notices').replaceChildren();
    $('#achievement').hidden=true;
    this.back=opt.back;
    d.className='panel '+(opt.cls||'');
    d.innerHTML=`<form autocomplete="off">
      <header class="dialog-head"><h2 id="dialog-title">${esc(title)}</h2>${iconButton('close-panel','close','关闭')}</header>
      <div class="dialog-content">${body}</div>
      <div class="form-alert" role="alert" hidden></div>
      <footer class="dialog-foot">
        <div class="foot-extra">${opt.extra||''}</div>
        ${opt.hideCancel?'':action('cancel',opt.cancelText||(opt.back?'返回':opt.submit?'取消':'关闭'),'','tool')}
        ${opt.submit?`<button type="submit" class="dialog-submit ${opt.destructive?'danger':'primary'}">${opt.primary||'保存'}</button>`:''}
      </footer>
    </form>`;
    this.bind('close-panel',()=>this.cancel());
    this.bind('cancel',()=>this.cancel());
    this.form.onsubmit=async e=>{
      e.preventDefault();
      if(!opt.submit||this.busy)return;
      this.busy=true;
      const submit=primaryOf(d);submit.disabled=true;
      $('.form-alert',d).hidden=true;
      try {await opt.submit(new FormData(this.form))}
      catch(err){warn(err.message)}
      finally{this.busy=false;submit.disabled=false}
    };
    if(!d.open)d.showModal();
    $('.dialog-content',d).scrollTop=0;
    const autofocus=$('[data-focus]',d);
    if(autofocus)autofocus.focus({preventScroll:true});
    else {const head=$('.dialog-head h2',d);head.tabIndex=-1;head.focus({preventScroll:true})}
    return d;
  }
  confirm(title,description,primary,task,{destructive=false,extra=''}={}){
    let back;
    if(this.d.open){
      const old=this.form,oldBack=this.back,cls=this.d.className,top=$('.dialog-content',this.d).scrollTop;
      old.remove();
      back=()=>{
        this.d.className=cls;this.back=oldBack;this.d.replaceChildren(old);$('.dialog-content',old).scrollTop=top;
      };
    }
    this.show(title,`<div class="confirm-body">${description}</div>${extra}`,{
      cls:'compact',primary,destructive,back,cancelText:'取消',
      submit:async()=>{if(await task())this.close()}
    });
  }
  fieldText(item,label,placeholder){
    return `<label class="field">${label}
      <input name="title" data-focus maxlength="48" required placeholder="${placeholder}" value="${esc(item?.title)}"></label>
      <label class="field">备注 <small>选填</small>
      <textarea name="note" rows="2" maxlength="1200" placeholder="${label.includes('章节名称')?'写下学习内容、题号或完成标准':'写下奖励说明或约定'}">${esc(item?.note)}</textarea></label>`;
  }
  iconGrid(value){
    return `<fieldset><legend>图标</legend><div class="icon-grid">${this.app.icons.map(id=>
      `<label title="${iconNames[id]}"><input type="radio" name="icon" value="${id}" aria-label="${iconNames[id]}" ${id===value?'checked':''}>
      <span>${this.app.pixel()?sprite(id,24):icon(id,20,1.65)}</span></label>`).join('')}</div></fieldset>`;
  }
  picker(ids,skip,placeholder,forReward=false) {
    const nodes=this.state.nodes.filter(n=>n.id!==skip&&(!forReward||n.status!=='draft'));
    if(!nodes.length)return `<p class="inline-note">${placeholder}</p>`;
    return `<div class="picker">
      <div class="picker-head">${icon('zoom',16)}<input type="search" placeholder="搜索章节" aria-label="筛选章节"><span class="selection-count"></span></div>
      <div class="choices">${nodes.map(n=>`<label class="choice">
        <input type="checkbox" name="chapters" value="${n.id}" ${ids.includes(n.id)?'checked':''}>
        <span>${esc(this.app.qualified(n.id))}</span>${n.doneAt?'<small class="choice-done">已完成</small>':''}</label>`).join('')}</div>
      <div class="no-matches" hidden>未找到匹配的章节</div>
    </div>`;
  }
  initPicker(){
    const p=$('.picker',this.d);if(!p)return;
    const filter=$('input[type=search]',p);
    const update=()=>{
      const q=filter.value.trim().toLowerCase();
      for(const el of $$('.choice',p))el.hidden=!el.textContent.toLowerCase().includes(q);
      $('.selection-count',p).textContent=`已选 ${$$('input:checked',p).length}`;
      $('.no-matches',p).hidden=!!$('.choice:not([hidden])',p);
    };
    filter.oninput=update;
    filter.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()};
    p.onchange=update;update();
  }
  node(id=null,defaults=[],group=null) {
    if(!this.state.trees.length)return this.treeEditor();
    const n=id?this.app.find(id):null;
    const target=n?.treeId||group||this.app.active||this.state.trees[0].id;
    const tree=this.state.trees.find(t=>t.id===target);
    const isRoot=n?.slot===1&&tree.template!=='legacy';
    const isDraft=n?.status==='draft';
    const rootOf=id=>this.state.trees.find(t=>t.id===id)?.template==='empty'?
      this.state.nodes.find(v=>v.treeId===id&&v.slot===1)?.id:null;
    const defaultRoot=!n&&!defaults.length?rootOf(target):null;
    const initial=n?.parents||(defaultRoot?[defaultRoot]:defaults);
    const owner=this.state.trees.length>1?`<label class="field owner-field">所属生命之树<select name="treeId">${this.state.trees.map(t=>`<option value="${t.id}" ${t.id===target?'selected':''}>${esc(t.title)}</option>`).join('')}</select></label>`:'';
    this.show(isDraft?`填写 ${n.slot} 号球`:isRoot?'编辑总章节':n?'编辑章节':defaults.length?'添加分支':'新建章节',
      owner+this.fieldText(n,isRoot?'总章节名称（与树名同步）':'章节名称','填写希望学习的内容')+this.iconGrid(n?.icon||'book')+
      `<fieldset><legend>前置章节 <small>全部完成后解锁，不选则可直接完成</small></legend>
        ${this.picker(initial,id,'还没有其他章节，本章将是起点。')}</fieldset>`,
      {cls:this.state.nodes.length>(n?1:0)?'editor':'editor single-column',primary:n?'保存修改':'创建章节',extra:n?action('delete','删除章节','trash','text-btn red'):'',
        submit:async form=>{
          const parents=form.getAll('chapters'),treeId=form.get('treeId')||target;
          const next=await this.app.save({type:'node.put',id,title:form.get('title'),note:form.get('note'),icon:form.get('icon'),
            treeId,parents,...(n&&n.treeId===treeId?{}:this.app.tree.point(parents,treeId))},{selectFocus:true,fit:(!n||n.treeId!==treeId)&&this.app.tree.auto});
          if(next){
            this.app.tree.setMode(false);this.close();
            toast(n?'已保存章节':'已创建章节');this.app.play('tap');
          }
        }});
    this.initPicker();
    const treeSelect=$('select[name=treeId]',this.d);
    if(treeSelect&&!n&&!defaults.length){
      let suggested=defaultRoot,touched=false;
      const picker=$('.picker',this.d);
      picker?.addEventListener('change',e=>{if(e.target.name==='chapters')touched=true});
      treeSelect.onchange=()=>{
        if(touched||!picker)return;
        const nextRoot=rootOf(treeSelect.value);
        for(const box of $$('input[name=chapters]',picker)){
          if(box.value===suggested)box.checked=false;
          if(box.value===nextRoot)box.checked=true;
        }
        suggested=nextRoot;picker.onchange();
      };
    }
    this.bind('delete',()=>this.deleteNode(n));
  }
  deleteNode(n){
    if(n.block)return warn(n.block);
    const r=this.state.rewards.find(r=>r.rule.type==='nodes'&&r.rule.ids.includes(n.id));
    if(r)return warn(`奖励「${r.title}」指定了此章节，请先修改或删除这份奖励。`);
    const children=n.children.map(id=>'「'+esc(this.app.qualified(id))+'」').join('、');
    this.confirm('删除章节',`<p>确定删除「${esc(this.app.qualified(n.id))}」和它的 ${n.parents.length+n.children.length+this.state.links.filter(e=>e.from===n.id||e.to===n.id).length} 条连线？</p>
      ${children?`<p>${children}将不再以它为前置章节。</p>`:''}
      <p class="muted">其他章节会保留。删除前会创建保护快照。</p>`,'确认删除',async()=>{
        if(!await this.app.save({type:'node.remove',id:n.id}))return false;
        toast('章节已删除');return true;
      },{destructive:true});
  }
  locateButtons(ids) {
    return ids.map(id=>{
      const n=this.app.find(id);
      return `<button type="button" class="jump" data-jump="${n.id}">${icon(n.doneAt?'circleCheck':'focus',15)}<span>${esc(this.app.qualified(id))}</span>${icon('next',13)}</button>`;
    }).join('');
  }
  bindLocate(){
    for(const b of $$('[data-jump]',this.d))b.onclick=()=>{
      this.close();this.app.tree.setMode(false);this.app.select(b.dataset.jump,true);
      if(this.app.find(b.dataset.jump)?.status==='draft')this.node(b.dataset.jump);
    };
  }
  nodeDetail(id){
    const n=this.app.find(id);
    const links=this.state.links.flatMap(l=>l.from===id?[l.to]:l.to===id?[l.from]:[]);
    this.show('章节详情',`<div class="detail-title">${icon(n.icon,28)}<h3>${esc(n.title)}</h3>${nodeLabel(n)}</div>
      ${optionalNote(n)}
      ${n.doneAt?`<p class="muted">${dateText(n.doneAt)} 完成</p>`:''}
      <fieldset><legend>前置章节 <small>需全部完成</small></legend><div class="jump-list">${this.locateButtons(n.parents)||'无'}</div></fieldset>
      <fieldset><legend>后续章节</legend><div class="jump-list">${this.locateButtons(n.children)||'无'}</div></fieldset>
      ${links.length?`<fieldset><legend>关联节点 <small>不限制解锁</small></legend><div class="jump-list">${this.locateButtons(links)}</div></fieldset>`:''}
      ${n.block?`<p class="inline-note">${esc(n.block)}</p>`:''}`,
      {extra:action('edit','编辑章节','edit'),primary:'完成章节',submit:n.status==='ready'?async()=>{
        this.close();await this.app.complete(id);
      }:null});
    this.bind('edit',()=>this.node(id));this.bindLocate();
  }
  undo(id) {
    const n=this.app.find(id);
    if(n.block){
      this.app.play('lock');shake($('#selection .undo'));
      this.show('不能撤销完成',`<p>${esc(n.block)}</p><p class="muted">你可以在章节详情或奖励记录中查看依赖关系。</p>`,
        {cls:'compact',extra:action('detail','查看章节详情','book')});
      this.bind('detail',()=>this.nodeDetail(id));
      return;
    }
    this.confirm('撤销完成',`<p>将「${esc(n.title)}」恢复为可完成状态？</p><p class="muted">相关章节和未领取的奖励会重新判断解锁条件。</p>`,
      '撤销完成',async()=>{
        if(!await this.app.save({type:'node.undo',id}))return false;
        toast('已撤销完成');return true;
      });
  }
  search(){
    this.show('章节列表',`<div class="search-input">${icon('zoom',18)}<input type="search" data-focus placeholder="搜索章节名称或备注" aria-label="搜索章节名称或备注"></div>
       <div class="filters">${[['all','全部'],['ready','可完成'],['locked','未解锁'],['done','已完成']].map(([key,t])=>
        `<button type="button" data-filter="${key}">${t}</button>`).join('')}</div><div class="search-list"></div>`,
    {cls:'search-panel',extra:action('create','新建章节','add')});
    let filter='all';
    const input=$('input',this.d),list=$('.search-list',this.d);
    const render=()=>{
      const q=input.value.trim().toLowerCase();
      const matches=this.state.nodes.filter(n=>(filter==='all'||n.status===filter)&&(this.app.qualified(n.id)+' '+n.note).toLowerCase().includes(q));
      list.innerHTML=matches.map(n=>`<div class="list-row"><button type="button" data-jump="${n.id}" title="定位章节">${icon(n.icon,20)}
      <span>${esc(this.app.qualified(n.id))}</span>${nodeLabel(n)}</button>${iconButton(n.id,'edit','编辑章节')}</div>`).join('')
        || '<p class="inline-note">没有符合条件的章节。</p>';
      for(const b of $$('[data-filter]',this.d))b.setAttribute('aria-pressed',String(b.dataset.filter===filter));
      this.bindLocate();
      for(const b of $$('[data-action]',list))b.onclick=()=>this.node(b.dataset.action);
    };
    for(const el of $$('[data-filter]',this.d))el.onclick=()=>{filter=el.dataset.filter;render()};
    input.oninput=render;
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('[data-jump]',list)?.click()}};
    this.bind('create',()=>this.node());
    render();
  }

  reward(id=null,copy=false){
    const r=this.state.rewards.find(r=>r.id===id);
    const fixed=!!r?.claimedAt&&!copy;
    const kind=r?.kind||'real',mode=r?.rule.type||(this.state.total?'nodes':'count');
    this.show(copy?'复制为新奖励':r?'编辑奖励':'新建奖励',
      `<fieldset ${fixed?'disabled':''}><legend>奖励类型</legend><div class="switches">
        ${radio('kind','real',icon('gift',17)+'现实奖励',kind==='real')}
        ${radio('kind','badge',icon('medal',17)+'虚拟徽章',kind==='badge')}</div></fieldset>`+
      this.fieldText(r,'奖励名称','填写奖励名称')+this.iconGrid(r?.icon||'gift')+
      `<fieldset ${fixed?'disabled':''}><legend>解锁条件</legend><div class="switches">
      ${radio('rule','nodes','指定章节全部完成',mode==='nodes')}
      ${radio('rule','count','累计完成数达标',mode==='count')}</div>
      <div class="pick-rule" id="by-ids">${this.picker(r?.rule.ids||[],null,'请先填写章节名称，或切换到累计完成数。',true)}</div>
      <div class="pick-rule" id="by-count"><label class="counter">完成
        <input type="number" min="1" max="999999" required step="1" name="count" aria-label="目标完成数" value="${r?.rule.count??3}">个章节后解锁</label>
        <p class="inline-note">当前已完成 ${this.state.completed} 个。可以设定比现有章节数更高的目标。每棵树的完成数都计入总数。</p>
      </div></fieldset>
      ${fixed?'<p class="inline-note">已领取，类型和条件随领取记录保留。可复制为新奖励，再调整条件。</p>':''}`,
      {cls:'editor reward-editor',primary:r&&!copy?'保存修改':'创建奖励',
        extra:r&&!copy?action('delete','删除奖励','trash','text-btn red')+(fixed?action('copy','复制','copy'):''):'',
        submit:async f=>{
          const rule=fixed?r.rule:f.get('rule')==='nodes'?{type:'nodes',ids:f.getAll('chapters')}:{type:'count',count:Number(f.get('count'))};
          const next=await this.app.save({type:'reward.put',id:copy?null:id,title:f.get('title'),kind:fixed?r.kind:f.get('kind'),
            icon:f.get('icon'),note:f.get('note'),rule});
          if(next){
            this.close();toast(r&&!copy?'奖励已更新':'已创建奖励');
            $(`[data-reward="${next.focus}"]`)?.scrollIntoView({block:'nearest'});
            this.app.play('tap');
          }
        }});
    const change=()=>{
      const isCount=$('input[name=rule]:checked',this.d).value==='count';
      $('#by-ids').hidden=isCount;
      $('#by-count').hidden=!isCount;
      $('input[name=count]',this.d).disabled=!isCount||fixed;
    };
    for(const b of $$('input[name=rule]',this.d))b.onchange=change;
    this.initPicker();change();
    this.bind('copy',()=>this.reward(id,true));
    this.bind('delete',()=>{
      this.confirm('删除奖励',`<p>确定删除「${esc(r.title)}」${r.claimedAt?'及它的领取、兑现记录':''}？</p>
      <p class="muted">不会删除学习章节。操作前会创建保护快照。</p>`,'确认删除',async()=>{
        if(!await this.app.save({type:'reward.remove',id:r.id}))return false;
        toast('奖励已删除');return true;
      },{destructive:true});
    });
  }
  rewardDetail(id){
    const r=this.state.rewards.find(r=>r.id===id);
    const ready=r.status==='ready',locked=r.status==='locked',real=r.kind==='real';
    const redeemable=real&&r.claimedAt&&!r.redeemedAt;
    const specified=r.rule.type==='nodes';
    const rule=specified?'完成以下全部章节':`累计完成 ${r.rule.count} 个章节`;
    const title=locked?'奖励未解锁':ready?'奖励已解锁':real?'领取与兑现记录':'我的徽章';
    const missing=locked?rewardHint(r,this.app.qualified):'';
    const badge=real?'现实奖励':'虚拟徽章';
    const list=specified?r.rule.ids:r.proof;
    this.show(title,`<div class="reward-detail">
      <div class="hero-icon">${rewardArt(r.icon,this.app.pixel(),84)}</div>
      <div><small>${badge}</small><h3>${esc(r.title)}</h3>${tag(r.status,rewardNames[r.status])}</div></div>
      ${optionalNote(r)}
      <section class="condition">
        <div class="section-line"><b>${rule}</b><span>${r.have} / ${r.total}</span></div>
        <div class="bar"><i style="width:${r.have/r.total*100}%"></i></div>
        ${locked?`<p class="missing">${icon('lock',16)}<span>${esc(missing)}</span></p>`:''}
        ${list.length?`${!specified?'<p class="inline-note">领取时计入的章节</p>':''}<div class="jump-list">${this.locateButtons(list)}</div>`:''}
      </section>
      ${r.claimedAt?`<div class="dates"><span>领取时间</span><time>${dateText(r.claimedAt)}</time>
        ${r.redeemedAt?`<span>兑现时间</span><time>${dateText(r.redeemedAt)}</time>`:''}</div>`:''}
      ${real&&r.claimedAt?`<label class="field">兑换记录 <small>选填</small>
        <textarea name="receipt" rows="3" maxlength="1200" placeholder="记录实际兑换情况">${esc(r.receipt)}</textarea></label>`:''}`,
      {cls:'reward-modal',primary:ready?(real?'领取奖励':'领取徽章'):redeemable?'标记已兑现 / 已吃掉':'保存记录',
        extra:action('edit-reward','编辑','edit')+(redeemable?action('save-note','只保存记录'):''),
        cancelText:locked?'知道了':'关闭',
        submit:ready||real&&r.claimedAt?async f=>{
          const cmd=ready?{type:'reward.claim',id}:{type:redeemable?'reward.redeem':'reward.receipt',id,receipt:f.get('receipt')};
          if(!await this.app.save(cmd))return;
          this.close();
          if(ready||redeemable)this.app.celebrate(r,ready?(real?'奖励已领取':'获得新徽章'):'奖励已兑现',
            ready&&real?'享用后可在奖励里标记已兑现':'已保存记录',{reward:true});
          else toast('兑换记录已保存');
        }:null});
    this.bindLocate();
    this.bind('edit-reward',()=>this.reward(id));
    this.bind('save-note',async()=>{
      if(await this.app.save({type:'reward.receipt',id,receipt:$('[name=receipt]',this.d).value})){
        this.close();toast('已保存兑换记录，尚未标记兑现');
      }
    });
    if(locked)shake($('.hero-icon',this.d));
  }
  demo(){
    const nodes=this.state.nodes.filter(n=>n.demo),rewards=this.state.rewards.filter(r=>r.demo);
    this.confirm('清空示例',`<p>将移除 ${nodes.length} 个示例章节和 ${rewards.length} 份示例奖励，包括它们的完成与领取记录。</p>
      <div class="chips">${[...nodes,...rewards].map(n=>tag('',n.title)).join('')}</div>
      <p class="muted">你新建或在表单中保存过的内容会保留。清空前会自动创建保护快照。</p>`,
      '清空示例',async()=>{
        if(!await this.app.save({type:'demo.clear'},{fit:true,reset:true}))return false;
        this.app.tree.setMode(false);toast('已清空示例，操作前的内容可从快照恢复');return true;
      },{destructive:true});
  }
  async backups(){
    try{
      const h=await rpc('history');
      this.show('备份与恢复',`<div class="backup-actions">
        ${action('export','导出备份包','export','primary')}
        ${action('import','导入备份包','import','tool')}</div>
        <p class="inline-note">完整备份包含所有树、跨树连线、奖励、记录和偏好设置。</p>
        ${h.legacy?`<div class="legacy-line"><span>已单独保留旧版数据</span>${action('legacy','从旧版导入','import')}</div>`:''}
        ${this.state.warning?`<p class="missing">${esc(this.state.warning)}</p>`:''}
        <div class="section-line"><h3>本地快照</h3>${action('folder','打开数据目录','folder')}</div>
        <p class="inline-note">自动保留最近 ${h.auto} 版，另保留 ${h.safety} 份保护快照。恢复前会备份当前内容。</p>
        ${h.damaged?`<p class="missing">已跳过 ${h.damaged} 份损坏的快照。</p>`:''}
        <div class="history-list">${h.entries.map(item=>{
          const current=!item.protected&&item.rev===this.state.rev;
          return `<div class="history-row">
           <div class="version-icon">${icon(item.protected?'shield':'clock',18)}</div>
           <div><div class="history-title"><b>${esc(item.label)}</b>${item.protected?tag('safe','保护'):''}</div>
            <p>${dateText(item.at)} · 第 ${item.rev} 版</p><p>${countLabel(item)}</p>
           </div>${current?tag('ready','当前'):`<button type="button" class="tool" data-snapshot="${item.name}">恢复</button>`}
          </div>`;
        }).join('')||'<p class="inline-note">暂无可用快照，请先导出备份。</p>'}</div>`,
        {cls:'backup-panel',extra:`<small>星阶学习树 v${esc(this.app.version)}</small>`});
      this.bind('folder',()=>rpc('folder'));
      this.bind('import',()=>this.preview(null));
      this.bind('legacy',()=>this.preview('legacy'));
      this.bind('export',async()=>{
        const file=await rpc('export');
        if(file){
          const bar=$('.form-alert',this.d);bar.classList.add('success');bar.hidden=false;
          bar.textContent='备份已导出并通过校验 · '+file;
        }
      });
      for(const b of $$('[data-snapshot]',this.d))b.onclick=()=>this.preview(b.dataset.snapshot);
    }catch(e){warn(e.message)}
  }
  async preview(name){
    try {
      const meta=await rpc('preview',name);if(!meta)return;
      const importing=!name||name==='legacy';
      this.confirm(importing?'导入备份包':'恢复快照',`<p>用以下存档替换当前的所有树和奖励？</p>
       <section class="condition">
        <b>${esc(meta.fileName||meta.label)}</b><p>${dateText(meta.at)} · 第 ${meta.rev} 版</p>
        <p>${countLabel(meta)}</p><p class="muted">${meta.titles.map(esc).join('、')}${meta.total>4?'…':''}</p></section>
       <p class="muted">原内容会先存为保护快照，可从“备份”恢复。两份数据不会合并，旧版数据保持原样。</p>`,
       importing?'确认导入':'恢复到此版',async()=>{
         if(!await this.app.restore(meta.token))return false;
         this.app.tree.setMode(false);toast(importing?'已导入备份包':'已恢复到所选快照');return true;
       });
    }catch(e){$('.form-alert',this.d)?.classList.remove('success');warn(e.message)}
  }
  recovery(message) {
    this.show('已自动找回存档',`<p>${esc(message)}</p><p class="inline-note">请检查近期完成记录。你也可以从“备份”里选择其他版本。</p>`,
      {cls:'compact',extra:action('history','查看备份','backup')});
    this.bind('history',()=>this.backups());
  }
  help(){
    const rows=[
      ['生命之树','新建时，总章节名会写入 1 号球。空白树从它开始，点“添加分支”往下展开。正树 1 号在下，逆树 1 号在上，单击 2–10 号球填写章节名。'],
      ['移动整树','拖动画布上的树名。树名旁的加减号只调整这一棵树，滚轮缩放整个画布。点“全部树”可快速定位或编辑。'],
      ['自由连接','选择“连线 → 关联”后点两个球，允许跨树和成环。要控制完成顺序则选“前置”。'],
      ['查看与完成','单击选中章节，右侧可以查看、完成或撤销。双击可完成的节点也能点亮它。'],
      ['前置关系','点击“连线”，先点前置章节，再点后续章节。所有前置都完成才会解锁。点击线条或打开“管理连线”可修改和删除。'],
      ['移动与缩放','拖动节点可排版，按住 Shift 对齐网格。拖动空白处平移，滚轮缩放，按 F 适应画布。'],
      ['编辑章节','右键点击节点，或选中后按 E。按 Ctrl + N 新建，Ctrl + F 搜索，Ctrl + Enter 完成。'],
      ['奖励与撤销','点击奖励查看解锁条件。已完成的后续章节或已领取的相关奖励会阻止撤销。累计奖励按最早完成的章节计入。'],
      ['备份','每次操作都保存到本机。点右上角“备份”导出单个文件，可复制到其他电脑后导入。']
    ];
    this.show('使用帮助',`<div class="help-list">${rows.map(([title,body])=>`<section><b>${title}</b><p>${body}</p></section>`).join('')}</div>`,
      {extra:`<small>星阶学习树 v${esc(this.app.version)} · 本地版</small>`});
  }
}
