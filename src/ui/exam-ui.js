import { $, $$, esc, toast, warn, iconButton, rewardNames } from './common.js';
import { icon, sprite } from './icons.js';

const when=date=>date.replaceAll('-','.');
const today=()=>{
  const d=new Date();
  return new Date(d.valueOf()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
};
const command=(action,title,glyph='add',cls='text-btn')=>
  `<button type="button" data-action="${action}" class="${cls}">${icon(glyph,16)}${title}</button>`;
const deleteBtn=label=>command('delete',label,'trash','text-btn red');
const titleField=(label,value,placeholder)=>`<label class="field">${label}
  <input name="title" maxlength="48" placeholder="${placeholder}" value="${esc(value)}" data-focus required></label>`;
const noteField=(label,value,placeholder)=>`<label class="field">${label}<small>选填</small>
  <textarea name="note" rows="2" maxlength="1200" placeholder="${placeholder}">${esc(value)}</textarea></label>`;
const numberField=(name,value,min=0,required=true)=>`<input name="${name}" type="number" min="${min}" max="10000" step="0.01" ${required?'required':''} value="${value??''}">`;
const dateField=(value,required=false)=>`<label class="field">考试日期${required?'':'<small>选填</small>'}
  <input name="date" type="date" min="0001-01-01" max="9999-12-31" value="${esc(value)}" ${required?'required':''}></label>`;
const pair=(a,b)=>`<div class="ex-pair">${a}${b}</div>`;
const scoreFields=(value,max)=>pair(`<label class="field">本次得分${numberField('score',value)}</label>`,
  `<label class="field">满分${numberField('max',max,.01)}</label>`);
const note=value=>value?`<p class="ex-note">${esc(value)}</p>`:'';
const subjectsRow=s=>`<div class="ex-subject-row">
  <label class="field">科目<input name="subjectTitle" maxlength="48" required value="${esc(s?.title)}"></label>
  <label class="field">得分${numberField('subjectScore',s?.score)}</label>
  <label class="field">满分${numberField('subjectMax',s?.max,.01)}</label>
  <button type="button" class="icon-btn" data-remove-subject aria-label="移除科目" title="移除科目">${icon('close',17)}</button></div>`;

const sequence=g=>[...g.exams].reverse().sort((a,b)=>b.date.localeCompare(a.date));
const summary=g=>`统计满分 ${g.max}${g.date?' · '+when(g.date):''}`;

export class ExamUI {
  constructor(panels){
    this.p=panels;
    this.a=panels.app;
    this.el=$('#exam-view');
    this.id=null;
    this.selected=null;
    this.el.addEventListener('click',e=>this.click(e));
  }
  get goals(){return this.a.state.goals}
  get goal(){return this.goals.find(g=>g.id===this.id)}
  get exam(){return this.goal?.exams.find(e=>e.id===this.selected)}
  focusGoal(id){
    this.id=id;
    this.selected=null;
    this.render(true);
  }
  select(id,scroll=false){
    this.selected=id;
    this.render();
    const el=id?$(`[data-exam="${id}"]`,this.el):$('[data-action=goal-overview]',this.el);
    el?.focus({preventScroll:true});
    if(scroll)el?.scrollIntoView({block:'center'});
  }
  glyph(key,size){
    return this.a.pixel()?sprite(key,size):icon(key,size,1.6);
  }
  render(reset=false){
    const fallback=this.goals[0];
    const g=this.goal||fallback;
    if(!g){
      this.el.innerHTML=`<div class="ex-empty"><button class="primary" id="new-goal">${icon('add',19)}新建考试树</button></div>`;
      this.id=this.selected=null;
      return;
    }
    const exams=sequence(g);
    if(g.id!==this.id){
      this.id=g.id;
      this.selected=exams[0]?.id??null;
      reset=true;
    }
    const e=this.exam;
    if(!e)this.selected=null;
    const y=reset?0:$('.ex-trunk',this.el)?.scrollTop||0;
    const sidebar=$('.ex-aside',this.el);
    const sy=!reset&&sidebar?.dataset.record===(e?.id??g.id)?sidebar.scrollTop:0;
    const trees=new Map(this.a.state.trees.map(t=>[t.id,t]));
    const related=(g.treeIds??[]).map(id=>trees.get(id)).filter(Boolean);
    this.el.innerHTML=`<div class="ex-canvas">
      <div class="ex-tools">
        <button class="tool" data-action="goals">${icon('layers',17)}全部考试树 <span>${this.goals.length}</span>${icon('down',13)}</button>
        <button class="tool" id="new-goal">${icon('add',17)}新建考试树</button>
        <button class="primary" id="new-exam">${icon('add',17)}记录考试</button>
      </div>
      <div class="ex-trunk" aria-label="考试树，最近的考试在上方">
        <div class="ex-stem">
          <button class="ex-goal" data-action="goal-overview" aria-pressed="${!e}" title="${esc(g.title)} · 查看全部记录">
            <span class="ex-emblem">${this.glyph('book',27)}</span>
            <span class="ex-goal-name">${esc(g.title)}</span>
            <span class="ex-goal-points">已记录 <b>${exams.length}</b> 场考试</span>
          </button>
          ${related.length?`<div class="ex-links" aria-label="关联学习树">${related.map(t=>
            `<button class="jump ${t.doneAt?'ex-positive':''}" data-open-study="${t.id}" title="${esc(t.title)} · 打开学习树">${icon(t.doneAt?'circleCheck':'layers',14)}<span>${esc(t.title)}</span></button>`
          ).join('')}</div>`:''}
          ${exams.length?exams.map((exam,i)=>this.row(exam,trees,i)).join(''):
            `<button class="ex-start" data-action="record">${icon('add',18)}记录第一场考试</button>`}
        </div>
      </div>
    </div>
    <aside class="ex-aside" data-record="${e?.id??g.id}">
      <section><div class="section-line"><h2 class="small-title">考试树</h2>
        ${iconButton('edit-goal','edit','编辑考试树')}</div>
        <button type="button" class="ex-name" data-action="goal-overview" title="查看全部记录">${esc(g.title)}${icon('next',16)}</button>
        <div class="ex-subtitle">${summary(g)}</div>
        ${!e?note(g.note):''}
      </section>
      ${e?this.detail(g,e,trees):this.studyProgress(related)+this.overview(g,exams)}
    </aside>`;
    $('.ex-trunk',this.el).scrollTop=y;
    $('.ex-aside',this.el).scrollTop=sy;
  }
  row(e,trees,index){
    const active=e.id===this.selected;
    const left=[],right=[];
    e.weaknesses.forEach((w,i)=>{
      const t=trees.get(w.treeId);
      const marker=w.resolved?'circleCheck':t?'link':'focus';
      const sub=(w.resolved?'已解决':'待解决')+(t?' · '+t.title:'');
      const leaf=`<div class="ex-twig"><button type="button" class="ex-leaf ${w.resolved?'ex-solved':''}" data-exam-id="${e.id}" data-weakness="${w.id}" title="${esc(w.title+' · '+sub)}">
        ${icon(marker,17)}<span><b>${esc(w.title)}</b><small>${esc(sub)}</small></span>
      </button></div>`;
      ((i+index)%2?right:left).push(leaf);
    });
    if(active&&!e.weaknesses.length)right.push(`<div class="ex-twig"><button class="ex-leaf ex-sprout" data-action="add-weakness">${icon('add',16)}添加薄弱点</button></div>`);
    const small=e.score.toString().length>4?'ex-long-score':'';
    return `<div class="ex-row">
      <div class="ex-branches ex-left">${left.join('')}</div>
      <button class="ex-ball ${e.formal?'ex-formal':''} ${small}" data-exam="${e.id}" aria-pressed="${active}" title="${esc(e.title)} · ${e.formal?'正式考试':'模拟考试'}">
        <span class="ex-score"><strong>${e.score}</strong><small>／ ${e.max}</small></span>
        <span class="ex-caption"><b>${e.formal?icon('flag',13):''}${esc(e.title)}</b><time>${when(e.date)}</time></span>
      </button>
      <div class="ex-branches ex-right">${right.join('')}</div>
    </div>`;
  }
  studyProgress(trees){
    if(!trees.length)return '';
    const progress=new Map(trees.map(t=>[t.id,{done:0,total:0}]));
    for(const n of this.a.state.nodes){
      const p=progress.get(n.treeId);
      if(!p||!n.title)continue;
      p.total++;if(n.doneAt)p.done++;
    }
    return `<section><div class="section-line"><h2>关联学习树 <small>已完成 ${trees.filter(t=>t.doneAt).length} / ${trees.length}</small></h2></div>
      <div class="ex-linked-list">${trees.map(t=>{
        const p=progress.get(t.id);
        return `<button class="ex-entry" data-open-study="${t.id}">${icon(t.doneAt?'circleCheck':'layers',17)}
          <span><b>${esc(t.title)}</b><small>${p.done} / ${p.total} 章 · ${t.doneAt?'已完成':t.endId?'学习中':'待添加复习终点'}</small></span>${icon('next',14)}</button>`;
      }).join('')}</div></section>`;
  }
  overview(g,exams){
    return `<section><div class="section-line"><h2>考试记录 <small>${exams.length}</small></h2></div>
      ${exams.length?exams.map(e=>`<button class="ex-entry" data-jump-exam="${e.id}">
        <span><b>${esc(e.title)}</b><small>${when(e.date)} · ${e.formal?'正式':'模拟'}</small></span>
        <strong>${e.score}<small> / ${e.max}</small></strong>${icon('next',14)}
      </button>`).join(''):`<p class="ex-note">录入成绩后，点选考试球就能添加薄弱点，关联需要复习的学习树。</p>`}
    </section>`;
  }
  detail(g,e,trees){
    const rewards=this.a.state.rewards.filter(r=>r.rule.type==='record'&&r.rule.goalId===g.id&&r.rule.examId===e.id);
    const tasks=e.weaknesses;
    return `<section>
      <div class="section-line"><h2 class="small-title">${e.formal?'正式考试':'模拟考试'} · ${when(e.date)}</h2>
        ${iconButton('edit-exam','edit','编辑考试记录')}</div>
      <h3>${esc(e.title)}</h3>
      <div class="ex-result"><b>${e.score}</b><span>/ ${e.max}</span>
        ${command('exam-reward','设置奖励','gift')}
      </div>
      ${rewards.length?`<div class="ex-reward-list">${rewards.map(r=>
        `<button class="ex-entry" data-exam-reward="${r.id}" title="${esc(r.title)}">${icon(r.kind==='badge'?'medal':'gift',16)}<span>${esc(r.title)}</span><small class="${r.status==='ready'?'ex-positive':''}">${rewardNames[r.status]}</small>${icon('next',13)}</button>`
      ).join('')}</div>`:''}
      ${e.subjects.length?`<div class="ex-subjects">${e.subjects.map(s=>`<div><span>${esc(s.title)}</span>
        <b>${s.score} <small>/ ${s.max}</small></b></div>`).join('')}</div>`:''}
      ${note(e.note)}
    </section>
    <section>
      <div class="section-line"><h2>薄弱点${tasks.length?`<small>已解决 ${tasks.filter(w=>w.resolved).length} / ${tasks.length}</small>`:''}</h2>
        <button id="new-weakness" class="text-btn">${icon('add',15)}添加薄弱点</button></div>
      ${tasks.map(w=>{
        const tree=trees.get(w.treeId);
        return `<div class="ex-task">
          <button class="ex-entry" data-exam-id="${e.id}" data-weakness="${w.id}">
            ${icon(w.resolved?'circleCheck':'focus',18)}<span class="${w.resolved?'ex-positive':''}"><b>${esc(w.title)}</b>
              <small>${w.resolved?'已解决':'待解决'}${tree?' · 跟随学习树':''}</small></span>${icon('edit',15)}
          </button>
          ${note(w.note)}
          ${tree?`<button class="ex-jump-tree" data-open-study="${tree.id}" title="前往学习树">${icon('layers',15)}<span>${esc(tree.title)}</span>${icon('next',13)}</button>`:''}
        </div>`;
      }).join('')||`<p class="ex-note">记录失分原因，关联学习树。整棵树完成后，对应的薄弱点会自动标为已解决。</p>`}
    </section>`;
  }
  click(event){
    const b=event.target.closest('button');
    if(!b||this.p.d.open)return;
    const d=b.dataset;
    if(d.exam)return this.select(d.exam);
    if(d.jumpExam)return this.select(d.jumpExam,true);
    if(d.openStudy)return this.a.openStudy(d.openStudy);
    if(d.examReward)return this.a.openReward(d.examReward);
    if(d.weakness){
      if(this.selected!==d.examId)this.select(d.examId);
      return this.weaknessEditor(this.exam.weaknesses.find(w=>w.id===d.weakness));
    }
    switch(b.id||d.action){
      case 'new-goal':return this.goalEditor();
      case 'goals':return this.list();
      case 'goal-overview':return this.select(null,true);
      case 'edit-goal':return this.goalEditor(this.goal);
      case 'exam-reward':return this.p.reward(null,false,{goalId:this.goal.id,examId:this.exam.id});
      case 'new-exam':
      case 'record':return this.examEditor();
      case 'edit-exam':return this.examEditor(this.exam);
      case 'new-weakness':
      case 'add-weakness':return this.weaknessEditor();
    }
  }
  list(){
    const p=this.p;
    p.show('全部考试树',`<div class="ex-targets">${this.goals.map(g=>
      `<button type="button" class="ex-entry" data-goal="${g.id}">${icon('book',21)}
        <span><b>${esc(g.title)}</b><small>${summary(g)} · ${g.exams.length} 场</small></span>${icon(g.id===this.id?'check':'next',16)}
      </button>`).join('')}</div>`,
      {cls:'compact',extra:command('create','新建考试树')});
    for(const b of $$('[data-goal]',p.d))b.onclick=()=>{p.close();this.focusGoal(b.dataset.goal)};
    p.bind('create',()=>this.goalEditor());
  }
  remove(label,item,cmd,text){
    this.p.confirm('删除'+label,`<p>确认删除「${esc(item.title)}」？${text}</p><p class="muted">关联的学习树会保留。</p>`,
      '确认删除',async()=>{
        if(!await this.a.save(cmd))return false;
        toast(label+'已删除');
        return true;
      },{destructive:true});
  }
  saved(message){
    this.p.close();
    if($('#achievement').hidden){
      this.a.play('tap');
      toast(message);
    }
  }
  goalEditor(g){
    const p=this.p;
    const trees=this.a.state.trees,chosen=new Set(g?.treeIds);
    p.show(g?'编辑考试树':'新建考试树',
      titleField('考试树名称',g?.title,'例如，期末数学')+
      pair(`<label class="field">统计满分${numberField('max',g?.max??100,.01)}</label>`,
        `<label class="field">参考分<small>选填</small>${numberField('target',g?.target,.01,false)}</label>`)+
      `<p class="inline-note">不同满分的成绩按得分率折算。参考分仅用于统计图对照。</p>`+
      dateField(g?.date)+
      `<details class="ex-tree-picker"><summary>关联学习树 <small>${chosen.size} 棵</small></summary>
        ${trees.length?`<div class="picker"><div class="picker-head">${icon('zoom',16)}<input type="search" placeholder="搜索学习树" aria-label="搜索学习树"><span class="selection-count"></span></div>
          <div class="choices">${trees.map(t=>`<label class="choice"><input type="checkbox" name="treeIds" value="${t.id}" ${chosen.has(t.id)?'checked':''}><span>${esc(t.title)}</span></label>`).join('')}</div>
          <div class="no-matches" hidden>未找到匹配的学习树</div></div>`:'<p class="inline-note">建好学习树后，可在编辑考试树时关联。</p>'}
      </details>`+
      noteField('备注',g?.note,'补充考试范围或其他信息'),
      {primary:g?'保存修改':'创建考试树',extra:g?deleteBtn('删除考试树'):'',
        submit:async f=>{
          const next=await this.a.save({type:'goal.put',id:g?.id,title:f.get('title').trim(),date:f.get('date'),
            treeIds:f.getAll('treeIds'),target:f.get('target')===''?null:Number(f.get('target')),
            max:Number(f.get('max')),note:f.get('note').trim()});
          if(!next)return;
          if(!g)this.focusGoal(next.focus);
          this.saved(g?'已更新考试树':'已创建考试树');
        }});
    p.initPicker();
    const picker=$('.ex-tree-picker',p.d);
    picker.onchange=()=>{$('summary small',picker).textContent=$$('input:checked',picker).length+' 棵'};
    if(g)p.bind('delete',()=>this.remove('考试树',g,{type:'goal.remove',id:g.id},
      g.exams.length?`树上的 ${g.exams.length} 场考试和薄弱点也会删除。`:''));
  }
  examEditor(e){
    const p=this.p,g=this.goal;
    p.show(e?'编辑考试记录':'记录考试',
      titleField('考试名称',e?.title,'填写这场考试的名称')+
      pair(dateField(e?.date??today(),true),`<label class="line-check ex-formal-check"><input type="checkbox" name="formal" ${e?.formal?'checked':''}>正式考试<small>不勾选为模拟考试</small></label>`)+
      scoreFields(e?.score,e?.max??g.max)+
      `<div class="ex-breakdown">
        <div class="section-line"><span>各科成绩 <small>选填</small></span>${command('add-subject','添加科目')}</div>
        <div class="ex-rows">${e?.subjects.map(subjectsRow).join('')||''}</div>
      </div>`+
      noteField('失分原因与考后反思',e?.note,'哪些题丢了分，下次准备怎么做？'),
      {primary:e?'保存修改':'保存考试',extra:e?deleteBtn('删除考试'):'',
        submit:async f=>{
          const subjects=$$('.ex-subject-row',p.d).map(row=>({
            title:$('[name=subjectTitle]',row).value.trim(),
            score:$('[name=subjectScore]',row).valueAsNumber,
            max:$('[name=subjectMax]',row).valueAsNumber
          }));
          const next=await this.a.save({type:'exam.put',id:e?.id,goalId:g.id,
            title:f.get('title').trim(),date:f.get('date'),formal:f.has('formal'),
            score:Number(f.get('score')),max:Number(f.get('max')),note:f.get('note').trim(),subjects});
          if(!next)return;
          this.saved('已保存考试记录');
          this.select(next.focus,true);
        }});
    const rows=$('.ex-rows',p.d);
    const refresh=()=>{$('[data-action=add-subject]',p.d).disabled=rows.childElementCount>=30};
    refresh();
    p.bind('add-subject',()=>{
      if(rows.childElementCount>=30)return;
      rows.insertAdjacentHTML('beforeend',subjectsRow());
      $('input',rows.lastElementChild).focus();
      rows.lastElementChild.scrollIntoView({block:'nearest'});
      refresh();
    });
    rows.onclick=event=>{
      if(event.target.closest('[data-remove-subject]')){
        event.target.closest('.ex-subject-row').remove();
        refresh();
      }
    };
    if(e)p.bind('delete',()=>this.remove('考试记录',e,{type:'exam.remove',goalId:g.id,id:e.id},
      e.weaknesses.length?`关联的 ${e.weaknesses.length} 个薄弱点也会删除。`:''));
  }
  weaknessEditor(w){
    const p=this.p,g=this.goal,e=this.exam,trees=this.a.state.trees;
    p.show(w?'编辑薄弱点':'添加薄弱点',
      titleField('薄弱点名称',w?.title,'例如，二次函数图像')+
      noteField('失分原因与补强计划',w?.note,'写下错题、原因或需要重做的内容')+
      `<label class="field">关联学习树<select name="treeId">
        <option value="">不关联，手动标记</option>
        ${trees.map(t=>`<option value="${t.id}" ${t.id===w?.treeId?'selected':''}>${esc(t.title)}${t.doneAt?' · 已完成':''}</option>`).join('')}
      </select></label>
      <label class="line-check ex-manual"><input type="checkbox" name="done" ${w?.done?'checked':''}>已解决</label>
      <p class="inline-note ex-follow"></p>
      ${command('create-study','保存并新建学习树','add','tool')}`,
      {primary:w?'保存修改':'保存薄弱点',extra:w?deleteBtn('删除薄弱点'):'',
        submit:async f=>save(f,false)});
    const editor=p.form,tree=$('[name=treeId]',editor);
    const create=$('[data-action=create-study]',editor),check=$('[name=done]',editor);
    const refresh=()=>{
      const t=trees.find(v=>v.id===tree.value);
      $('.ex-manual',editor).hidden=!!t;
      create.hidden=!!t||check.checked;
      $('.ex-follow',editor).textContent=t?
        (t.doneAt?'这棵学习树已完成，薄弱点将自动标为已解决。':'完成这棵学习树的复习与自测后，薄弱点将自动标为已解决。'):
        '关联学习树后，解决状态会跟随整棵树的完成进度。';
    };
    refresh();
    tree.onchange=check.onchange=refresh;
    const save=async(f,make)=>{
      const title=f.get('title').trim(),treeId=f.get('treeId')||null;
      const next=await this.a.save({type:'weakness.put',goalId:g.id,examId:e.id,id:w?.id,
        title,note:f.get('note').trim(),treeId,done:!treeId&&f.has('done')});
      if(!next)return;
      if(make){
        // The weakness remains saved even when creating the linked tree fails.
        w=this.exam.weaknesses.find(v=>v.id===next.focus);
        const created=await this.a.createStudy({goalId:g.id,examId:e.id,id:next.focus,title});
        if(created)p.close();
        else warn('薄弱点已保存，但未能创建学习树。请重试或选择已有学习树。');
      }else this.saved('已保存薄弱点');
    };
    p.bind('create-study',async()=>{
      if(!editor.reportValidity())return;
      p.busy=true;
      create.disabled=true;
      try{await save(new FormData(editor),true)}
      finally{p.busy=false;create.disabled=false}
    });
    if(w)p.bind('delete',()=>this.remove('薄弱点',w,{type:'weakness.remove',goalId:g.id,examId:e.id,id:w.id},''));
  }
}
