import {ForestPanels} from './forest-panels.js';
import { $, $$, dateText, esc, rpc, toast, warn, shake, nodeLabel, iconButton, rewardNames, rewardHint, masteryNames } from './common.js';
import { icon,sprite,iconNames,rewardArt } from './icons.js';

function action(id,text,graphic='',cls='text-btn'){
  return `<button type="button" data-action="${id}" class="${cls}">${graphic?icon(graphic,16):''}${text}</button>`;
}
const radio=(group,id,label,on)=>`<label><input type="radio" name="${group}" value="${id}" ${on?'checked':''}><span>${label}</span></label>`;
const primaryOf=dialog=>$('.dialog-submit',dialog);
const optionalNote=n=>n.note?`<p class="plain-note">${esc(n.note)}</p>`:'';
const countLabel=s=>`${s.trees} 棵学习树 · 已完成 ${s.completed}/${s.total} 章 · 已领取 ${s.claimed}/${s.rewards} 份奖励`+
  (s.goals||s.exams||s.reviews?`<br>${s.reviews||0} 次复习 · ${s.goals||0} 棵考试树 · ${s.exams||0} 次考试`:'');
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
  fieldText(item,label,placeholder,fixed=false){
    return `<label class="field">${label}
      <input name="title" ${fixed?'readonly':'data-focus maxlength="48" required'} placeholder="${placeholder}" value="${esc(item?.title)}"></label>
      <label class="field">备注 <small>选填</small>
      <textarea name="note" rows="2" maxlength="1200" placeholder="${label==='奖励名称'?'写下奖励说明或约定':'写下学习内容、题号或完成标准'}">${esc(item?.note)}</textarea></label>`;
  }
  iconGrid(value){
    return `<fieldset><legend>图标</legend><div class="icon-grid">${this.app.icons.map(id=>
      `<label title="${iconNames[id]}"><input type="radio" name="icon" value="${id}" aria-label="${iconNames[id]}" ${id===value?'checked':''}>
      <span>${this.app.pixel()?sprite(id,24):icon(id,20,1.65)}</span></label>`).join('')}</div></fieldset>`;
  }
  picker(ids,skip,placeholder,forReward=false,trees=false) {
    const choices=trees?this.state.trees:this.state.nodes.filter(n=>n.id!==skip&&(!forReward||n.status!=='draft'));
    if(!choices.length)return `<p class="inline-note">${placeholder}</p>`;
    const label=trees?'学习树':'章节';
    return `<div class="picker">
      <div class="picker-head">${icon('zoom',16)}<input type="search" placeholder="搜索${label}" aria-label="筛选${label}"><span class="selection-count"></span></div>
      <div class="choices">${choices.map(n=>`<label class="choice">
        <input type="checkbox" name="${trees?'trees':'chapters'}" value="${n.id}" ${ids.includes(n.id)?'checked':''}>
        <span>${esc(trees?n.title:this.app.qualified(n.id))}</span>${n.doneAt?'<small class="choice-done">已完成</small>':trees&&!n.endId?'<small class="choice-done">无终点</small>':''}</label>`).join('')}</div>
      <div class="no-matches" hidden>未找到匹配的${label}</div>
    </div>`;
  }
  initPicker(p=$('.picker',this.d)){
    if(!p)return;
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
    const end=n?.isEnd;
    const pinned=end||isRoot&&tree.endId;
    const owner=this.state.trees.length>1&&!pinned?`<label class="field owner-field">所属生命之树<select name="treeId">${this.state.trees.map(t=>`<option value="${t.id}" ${t.id===target?'selected':''}>${esc(t.title)}</option>`).join('')}</select></label>`:'';
    this.show(isDraft?`填写 ${n.slot} 号球`:isRoot?'编辑总章节':end?'编辑复习终点':n?'编辑章节':defaults.length?'添加分支':'新建章节',
      owner+this.fieldText(n,isRoot?'总章节名称（与树名同步）':end?'终点名称（随树名自动更新）':'章节名称','填写希望学习的内容',end)+this.iconGrid(n?.icon||'book')+
      `<fieldset><legend>前置章节 <small>${end?'本树已命名的章节始终需要完成，可另选跨树前置':'全部完成后解锁，不选则可直接完成'}</small></legend>
        ${this.picker(initial,id,'还没有其他章节，本章将是起点。')}</fieldset>`,
      {cls:this.state.nodes.length>(n?1:0)?'editor':'editor single-column',primary:n?'保存修改':'创建章节',extra:n&&!pinned?action('delete','删除章节','trash','text-btn red'):'',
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
      this.close();
      if($('#study-view').hidden)this.app.openStudy(this.app.find(b.dataset.jump)?.treeId);
      this.app.tree.setMode(false);this.app.select(b.dataset.jump,true);
      if(this.app.find(b.dataset.jump)?.status==='draft')this.node(b.dataset.jump);
    };
  }
  nodeDetail(id){
    const n=this.app.find(id);
    const links=this.state.links.flatMap(l=>l.from===id?[l.to]:l.to===id?[l.from]:[]);
    const reviewCount=n.isEnd?this.state.reviews.filter(item=>item.treeId===n.treeId).length:0;
    const required=n.isEnd?this.state.nodes.filter(p=>p.treeId===n.treeId?p.id!==id&&p.title:n.parents.includes(p.id)).map(p=>p.id):n.parents;
    const canReview=n.isEnd&&n.status!=='locked';
    this.show('章节详情',`<div class="detail-title">${icon(n.icon,28)}<h3>${esc(n.title)}</h3>${nodeLabel(n)}</div>
      ${optionalNote(n)}
      ${n.doneAt?`<p class="muted">${dateText(n.doneAt)} 完成</p>`:''}
      ${n.isEnd?`<p class="inline-note">${reviewCount?`已复习 ${reviewCount} 次。再次复习不会重复计算进度或发放奖励。`:'学完本树所有已命名章节和额外前置后，完成首次复习即可点亮整棵树。'}</p>`:''}
      <fieldset><legend>${n.isEnd&&n.missing.length?'还需完成':'前置章节'} <small>需全部完成</small></legend><div class="jump-list">${this.locateButtons(n.isEnd&&n.missing.length?n.missing:required)||'无'}</div></fieldset>
      <fieldset><legend>后续章节</legend><div class="jump-list">${this.locateButtons(n.children)||'无'}</div></fieldset>
      ${links.length?`<fieldset><legend>关联节点 <small>不限制解锁</small></legend><div class="jump-list">${this.locateButtons(links)}</div></fieldset>`:''}
      ${n.block?`<p class="inline-note">${esc(n.block)}</p>`:''}`,
      {extra:action('edit','编辑章节','edit'),primary:canReview?(reviewCount?'再次复习':'复习与自测'):'完成章节',submit:canReview?()=>this.review(id):n.status==='ready'?async()=>{
        this.close();await this.app.complete(id);
      }:null});
    this.bind('edit',()=>this.node(id));this.bindLocate();
  }
  review(id){
    const n=this.app.find(id);
    if(!n?.isEnd)return;
    if(n.status==='locked')return this.nodeDetail(id);
    const records=this.state.reviews.filter(row=>row.treeId===n.treeId).reverse().sort((a,b)=>b.date.localeCompare(a.date));
    const repeat=records.length>0;
    const renderRows=offset=>records.slice(offset,offset+50).map(row=>`<button type="button" data-edit-review="${row.id}" aria-pressed="false" title="点击修改或删除此记录">
        <span class="review-line"><time>${esc(row.date.replaceAll('-','.'))}</time><b>${row.score==null?'仅复习':`${row.score} / ${row.max}`}</b>${icon('edit',14)}</span>
        <span class="review-rating">${masteryNames[row.mastery]}</span>
        ${row.note?`<span class="review-excerpt">${esc(row.note)}</span>`:''}
      </button>`).join('')+(records.length>offset+50?`<button type="button" data-more-reviews="${offset+50}">查看更早的复习</button>`:'');
    const history=repeat?`<section class="review-log">
      <div class="section-line"><h3>复习记录</h3><small>共 ${records.length} 次</small></div>
      <div class="review-items">${renderRows(0)}</div>
    </section>`:'';
    const saveLabel=repeat?'保存本次复习':'保存并点亮整棵树';
    let editing=null,draft=null;
    const tree=this.state.trees.find(t=>t.id===n.treeId);
    this.show('复习与自测',`<div class="review-layout"><section class="review-fields">
        <div class="review-intro"><h3>${esc(tree.title)}</h3>
          <p class="inline-note">${repeat?'每次复习单独记录，学习进度和领取记录保持不变。':'记录第一次复习，点亮整棵学习树。以后可以回来继续自测。'}</p>
        </div>
        <label class="field">复习日期
          <input type="date" name="date" required min="0001-01-01" max="9999-12-31" value="${dateText(Date.now()).slice(0,10).replaceAll('.','-')}">
        </label>
        <div class="review-scores">
          <label class="field">自测得分 <small>选填</small>
            <input type="number" name="score" min="0" max="99999" step=".01" placeholder="留空只记复习"></label>
          <label class="field">满分
            <input type="number" name="max" min=".01" max="99999" step=".01" value="100"></label>
        </div>
        <fieldset><legend>掌握程度</legend><div class="switches rating-options">
          ${Object.entries(masteryNames).map(([key,label])=>radio('mastery',key,label,false)).join('')}
        </div></fieldset>
        <label class="field">薄弱点与下次计划 <small>选填</small>
          <textarea name="note" maxlength="1200" rows="3" placeholder="哪一步还会卡住？下次从这里开始。"></textarea>
        </label>
      </section>${history}</div>`,{
        cls:'review-panel'+(repeat?' has-history':''),primary:saveLabel,
        extra:repeat?`<div class="review-manage" hidden>${action('delete-review','删除记录','trash','text-btn red')}${action('new-review','返回新增','undo')}</div>`:'',
        submit:async f=>{
          const score=f.get('score')===''?null:Number(f.get('score'));
          const max=score===null?null:Number(f.get('max'));
          if(score!==null&&(!max||score>max))return warn('请填写满分，且自测得分不能超过满分。');
          if(!f.get('mastery'))return warn('请选择这次复习后的掌握程度。');
          const values={treeId:n.treeId,date:f.get('date'),score,max,mastery:f.get('mastery'),note:f.get('note').trim()};
          if(editing){
            if(await this.app.save({type:'review.put',id:editing.id,...values})){
              this.close();toast('复习记录已修改');
            }
          }else if(await this.app.submitReview({type:'review.add',...values}))this.close();
        }
      });
    if(!repeat)return;
    const form=this.form;
    const choose=row=>{
      if(this.busy)return;
      if(!editing)draft=Object.fromEntries(new FormData(form));
      editing=row;
      const current=editing||draft;
      for(const key of ['date','score','max','note'])form.elements[key].value=current[key]??(key==='max'?100:'');
      for(const input of $$('[name=mastery]',form))input.checked=input.value===current.mastery;
      for(const b of $$('[data-edit-review]',form))b.setAttribute('aria-pressed',String(b.dataset.editReview===editing?.id));
      $('#dialog-title',form).textContent=editing?'编辑复习记录':'复习与自测';
      $('.review-manage',form).hidden=!editing;
      $('.form-alert',form).hidden=true;
      primaryOf(form).textContent=editing?'保存修改':saveLabel;
      $('.dialog-content',form).scrollTop=0;
    };
    const lookup=new Map(records.map(row=>[row.id,row]));
    $('.review-items',form).onclick=e=>{
      const b=e.target.closest('[data-edit-review]');
      if(b)choose(lookup.get(b.dataset.editReview));
      const more=e.target.closest('[data-more-reviews]');
      if(more)more.outerHTML=renderRows(Number(more.dataset.moreReviews));
    };
    this.bind('new-review',()=>choose(null));
    this.bind('delete-review',()=>{
      const last=records.length===1;
      if(last&&n.block)return warn(n.block);
      this.confirm('删除复习记录',`<p>确定删除「${esc(tree.title)}」在 ${esc(editing.date)} 的这条复习记录？</p>
        <p class="muted">${last?'这是最后一次复习，删除后整棵树将恢复为未完成，相关奖励也会重新判断条件。':'其他复习记录和整树完成状态都会保留。'}</p>`,'确认删除',async()=>{
        if(!await this.app.save({type:'review.remove',id:editing.id}))return false;
        toast('复习记录已删除');return true;
      },{destructive:true});
    });
  }
  undo(id) {
    const n=this.app.find(id);
    if(n.isEnd)return this.review(id);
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

  reward(id=null,copy=false,record=null){
    const r=this.state.rewards.find(r=>r.id===id);
    const fixed=!!r?.claimedAt&&!copy;
    const goals=this.state.goals;
    const kind=r?.kind||'real',mode=r?.rule.type||(record?'record':this.state.total?'nodes':goals.some(g=>g.exams.length)?'record':goals.length?'exam':'count');
    const goal=goals.find(g=>g.id===(r?.rule.goalId??record?.goalId))||goals[0];
    const ids={nodes:mode==='nodes'?r?.rule.ids||[]:[],trees:mode==='trees'?r?.rule.ids||[]:[]};
    this.show(copy?'复制为新奖励':r?'编辑奖励':'新建奖励',
      `<fieldset ${fixed?'disabled':''}><legend>奖励类型</legend><div class="switches">
        ${radio('kind','real',icon('gift',17)+'现实奖励',kind==='real')}
        ${radio('kind','badge',icon('medal',17)+'虚拟徽章',kind==='badge')}</div></fieldset>`+
      this.fieldText(r,'奖励名称','填写奖励名称')+this.iconGrid(r?.icon||'gift')+
      `<fieldset ${fixed?'disabled':''}><legend>解锁条件</legend><div class="switches reward-rule">
      ${radio('rule','nodes','指定章节',mode==='nodes')}
      ${radio('rule','count','累计章数',mode==='count')}
      ${radio('rule','trees','整树完成',mode==='trees')}
      ${radio('rule','record','指定考试',mode==='record')}
      ${radio('rule','exam','考试分数',mode==='exam')}</div>
      <div class="pick-rule" id="by-ids"></div>
      <div class="pick-rule" id="by-count"><label class="counter">完成
        <input type="number" min="1" max="999999" required step="1" name="count" aria-label="目标完成数" value="${r?.rule.count??3}">个章节后解锁</label>
        <p class="inline-note">所有学习树已完成 ${this.state.completed} 章。每章只计一次，重复复习不增加章数。</p>
      </div>
      <div class="pick-rule" id="by-exam">${goal?`
        <label class="field">考试树<select name="goalId">${goals.map(g=>`<option value="${g.id}" ${g.id===goal.id?'selected':''}>${esc(g.title)}</option>`).join('')}</select></label>
        <div id="by-record">
          <label class="field">考试场次<select name="examId" required></select></label>
          <p class="inline-note"></p>
        </div>
        <div id="by-score">
          <div class="review-scores">
            <label class="field">奖励分数线 <small class="goal-max">满分 ${goal.max}</small>
              <input type="number" min=".01" max="${goal.max}" step=".01" name="score" required placeholder="填写分数" value="${r?.rule.score??goal.target??''}"></label>
            <label class="field">连续达标次数
              <input type="number" min="1" max="100" step="1" name="streak" required value="${r?.rule.streak??1}"></label>
          </div>
          <p class="inline-note">各次成绩按这棵考试树的满分折算。次数填 1，任意一次达到分数线即可领取。</p>
        </div>`:
        '<p class="inline-note">请先新建考试树。录入考试后，还可以为每场考试单独设置多份奖励。</p>'}</div></fieldset>
      ${fixed?'<p class="inline-note">已领取，类型和条件随领取记录保留。可复制为新奖励，再调整条件。</p>':''}`,
      {cls:'editor reward-editor',primary:r&&!copy?'保存修改':'创建奖励',
        extra:r&&!copy?action('delete','删除奖励','trash','text-btn red')+(fixed?action('copy','复制','copy'):''):'',
        submit:async f=>{
          const type=f.get('rule');
          if((type==='exam'||type==='record')&&!goal)return warn('请先新建考试树。');
          if(type==='record'&&!f.get('examId'))return warn('请先录入考试，再为这场考试设置奖励。');
          const rule=fixed?r.rule:type==='exam'?{type,goalId:f.get('goalId'),score:Number(f.get('score')),streak:Number(f.get('streak'))}
            :type==='record'?{type,goalId:f.get('goalId'),examId:f.get('examId')}
            :type==='count'?{type,count:Number(f.get('count'))}:{type,ids:f.getAll(type==='trees'?'trees':'chapters')};
          if(rule.ids&&!rule.ids.length)return warn(type==='trees'?'请至少选择一棵学习树。':'请至少选择一个章节。');
          const next=await this.app.save({type:'reward.put',id:copy?null:id,title:f.get('title'),kind:fixed?r.kind:f.get('kind'),
            icon:f.get('icon'),note:f.get('note'),rule});
          if(next){
            this.close();toast(r&&!copy?'奖励已更新':'已创建奖励');
            $(`[data-reward="${next.focus}"]`)?.scrollIntoView({block:'nearest'});
            this.app.play('tap');
          }
        }});
    const fields=this.form.elements;
    const syncGoal=()=>{
      const selected=goals.find(g=>g.id===fields.goalId.value);
      if(selected.id!==fields.score.dataset.goal){
        fields.score.dataset.goal=selected.id;
        fields.score.max=selected.max;
        fields.score.value=(selected.id===r?.rule.goalId?r.rule.score:null)??selected.target??'';
        $('.goal-max',this.d).textContent='满分 '+selected.max;
        const list=[...selected.exams].reverse();
        const examId=r?.rule.examId??record?.examId;
        fields.examId.innerHTML=list.map(e=>`<option value="${e.id}" ${e.id===examId?'selected':''}>${esc(e.date)} · ${esc(e.title)} · ${e.score} / ${e.max}</option>`).join('')||'<option value="">暂无考试记录</option>';
        $('#by-record .inline-note',this.d).textContent=list.length?
          '这场考试已录入，保存后即可领取。每场可以设置多份奖励，每份只能领取一次。':'这棵树还没有考试记录，请先录入一场考试或选择其他考试树。';
      }
      const scoring=fields.rule.value==='exam',single=fields.rule.value==='record';
      $('#by-score',this.d).hidden=!scoring;
      $('#by-record',this.d).hidden=!single;
      fields.goalId.disabled=fixed||(!scoring&&!single);
      fields.examId.disabled=fixed||!single||!selected.exams.length;
      fields.score.disabled=fields.streak.disabled=fixed||!scoring;
    };
    if(goal)fields.goalId.onchange=syncGoal;
    const change=()=>{
      const selected=fields.rule.value;
      const pick=$('#by-ids',this.d);
      if(pick.dataset.mode)ids[pick.dataset.mode]=$$('input:checked',pick).map(input=>input.value);
      pick.hidden=!ids[selected];
      if(!pick.hidden){
        const trees=selected==='trees';
        pick.dataset.mode=selected;
        const tips=trees?'选一棵或多棵树，全部完成首次复习后可领取一次。':'完成所选的全部章节后解锁。';
        pick.innerHTML=`<p class="inline-note">${tips}</p>`+this.picker(ids[selected],null,trees?'请先新建学习树。':'请先填写章节名称，或改用累计章数。',true,trees);
        this.initPicker();
      }
      $('#by-count',this.d).hidden=selected!=='count';
      fields.count.disabled=fixed||selected!=='count';
      $('#by-exam',this.d).hidden=selected!=='exam'&&selected!=='record';
      if(goal){
        if(selected==='record'&&!goals.find(g=>g.id===fields.goalId.value)?.exams.length)
          fields.goalId.value=goals.find(g=>g.exams.length)?.id??fields.goalId.value;
        syncGoal();
      }
    };
    for(const b of $$('input[name=rule]',this.d))b.onchange=change;
    change();
    this.bind('copy',()=>this.reward(id,true));
    this.bind('delete',()=>{
      this.confirm('删除奖励',`<p>确定删除「${esc(r.title)}」${r.claimedAt?'及它的领取、兑现记录':''}？</p>
      <p class="muted">学习章节和考试记录都会保留。操作前会创建保护快照。</p>`,'确认删除',async()=>{
        if(!await this.app.save({type:'reward.remove',id:r.id}))return false;
        toast('奖励已删除');return true;
      },{destructive:true});
    });
  }
  rewardDetail(id){
    const r=this.state.rewards.find(r=>r.id===id);
    const ready=r.status==='ready',locked=r.status==='locked',real=r.kind==='real';
    const redeemable=real&&r.claimedAt&&!r.redeemedAt;
    const specified=r.rule.type==='nodes',trees=r.rule.type==='trees',exam=r.rule.type==='exam';
    const record=r.rule.type==='record';
    const goal=exam||record?this.state.goals.find(g=>g.id===r.rule.goalId):null;
    const entry=record?goal.exams.find(e=>e.id===r.rule.examId):null;
    const rule=specified?'完成以下全部章节':trees?'点亮以下全部学习树':record?'已录入指定考试':exam?
      `${r.rule.streak>1?`连续 ${r.rule.streak} 次`:'任意一次'}达到 ${r.rule.score} / ${goal.max} 分`:`累计完成 ${r.rule.count} 个章节`;
    const title=locked?'奖励未解锁':ready?'奖励已解锁':real?'领取与兑现记录':'我的徽章';
    const missing=locked?rewardHint(r,this.app.qualified,this.state):'';
    const badge=real?'现实奖励':'虚拟徽章';
    const list=specified?r.rule.ids:r.rule.type==='count'?r.proof:[];
    const targets=trees?r.rule.ids.map(treeId=>this.state.trees.find(t=>t.id===treeId)):goal?[goal]:[];
    const proof=exam&&r.claimedAt?goal.exams.filter(e=>r.proof.includes(e.id)):[];
    this.show(title,`<div class="reward-detail">
      <div class="hero-icon">${rewardArt(r.icon,this.app.pixel(),84)}</div>
      <div><small>${badge}</small><h3>${esc(r.title)}</h3>${tag(r.status,rewardNames[r.status])}</div></div>
      ${optionalNote(r)}
      <section class="condition">
        <div class="section-line"><b>${rule}</b><span>${r.have} / ${r.total}</span></div>
        <div class="bar"><i style="width:${r.have/r.total*100}%"></i></div>
        ${locked?`<p class="missing">${icon('lock',16)}<span>${esc(missing)}</span></p>`:''}
        ${entry?`<p class="inline-note">${esc(goal.title)} · ${esc(entry.date)} · ${entry.score} / ${entry.max} 分</p>`:''}
        ${targets.length?`<div class="jump-list">${targets.map(t=>`<button type="button" class="jump" data-target="${t.id}">${icon(goal?'target':t.doneAt?'circleCheck':'layers',15)}<span>${esc(entry?.title??t.title)}</span>${icon('next',13)}</button>`).join('')}</div>`:''}
        ${proof.length?`<p class="inline-note">领取时计入的考试</p><div class="jump-list">${proof.map(e=>tag('',`${e.date} · ${e.title} · ${e.score} / ${e.max}`)).join('')}</div>`:''}
        ${trees?'<p class="inline-note">首次复习点亮整棵树，再次复习不会重复发放这份奖励。</p>':''}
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
    for(const b of $$('[data-target]',this.d))b.onclick=()=>{
      const target=targets.find(t=>t.id===b.dataset.target);
      this.close();
      if(goal)return this.app.openGoal(goal.id,entry?.id);
      this.app.tree.setMode(false);this.app.openStudy(target.id);
      if(target.endId)this.app.select(target.endId,true);
    };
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
        <p class="inline-note">备份包含学习树、连线、复习与自测、考试树和薄弱点、奖励及偏好设置。</p>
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
      this.confirm(importing?'导入备份包':'恢复快照',`<p>用以下存档替换全部学习树、复习、考试和奖励记录？</p>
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
      ['学习树','1 号总章与树名同步。正树从下向上，逆树从上向下。2–9 号由你填写，10 号为复习与自测。空白树从 1 号球开始，可在「全部树」中手动添加不带编号的复习终点。'],
      ['复习与自测','完成本树所有已命名的章节和额外前置后，在终点记录掌握程度，首次保存就会点亮整棵树。之后可反复复习，不重复计算章数。点历史记录可更正或删除。'],
      ['考试树','按场次记录成绩、反思和薄弱点，成绩只作记录。薄弱点可关联学习树，点亮对应的复习终点后自动标为已解决。'],
      ['统计与外观','在「统计」中查看学习进度、复习和考试成绩。点顶部的太阳或月亮切换风格，各项记录都会保留。'],
      ['移动整树','拖动画布上的树名。树名旁的加减号只调整这一棵树，滚轮缩放整个画布。点“全部树”可快速定位或编辑。'],
      ['自由连接','选择“连线 → 关联”后点两个球，允许跨树和成环。要控制完成顺序则选“前置”。'],
      ['查看与完成','单击选中章节，右侧可以查看、完成或撤销。双击可完成的节点也能点亮它。'],
      ['前置关系','点击“连线”，先点前置章节，再点后续章节。所有前置都完成才会解锁。点击线条或打开“管理连线”可修改和删除。'],
      ['移动与缩放','拖动节点可排版，按住 Shift 对齐网格。拖动空白处平移，滚轮缩放，按 F 适应画布。'],
      ['编辑章节','右键点击节点，或选中后按 E。按 Ctrl + N 新建，Ctrl + F 搜索，Ctrl + Enter 完成。'],
      ['考试奖励','选「指定考试」可以为已录入的一场考试单独设置多份奖励，每份只领一次。「考试分数」可指定分数线和连续达标次数。'],
      ['奖励与撤销','学习奖励可以指定章节、累计章数、整棵或多棵学习树。每份奖励只可领取一次。已完成的后续章节或已领取的相关奖励会阻止撤销。'],
      ['备份','每次操作都保存到本机。点右上角“备份”导出单个文件，可复制到其他电脑后导入。']
    ];
    this.show('使用帮助',`<div class="help-list">${rows.map(([title,body])=>`<section><b>${title}</b><p>${body}</p></section>`).join('')}</div>`,
      {extra:`<small>星阶学习树 v${esc(this.app.version)} · 本地版</small>`});
  }
}
