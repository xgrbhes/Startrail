import { $, esc, masteryNames } from './common.js';
import { icon } from './icons.js';
const number=n=>Number(n.toFixed(2));
const stat=(label,value,sub)=>`<div class="metric"><div>${label}</div><strong>${value}</strong><small>${sub}</small></div>`;
const fmt=(value,total)=>`${value} <em>/ ${total}</em>`;
const empty=text=>`<p class="stat-empty">${text}</p>`;
const pick=(list,id,label)=>list.length?`<select aria-label="${label}" data-select="${label}">${list.map(t=>`<option value="${t.id}" ${id===t.id?'selected':''}>${esc(t.title)}</option>`).join('')}</select>`:'';
function chart(g){
  const tests=g.exams;
  if(!tests.length)return empty('记录第一次成绩后，这里会显示趋势。');
  const marks=tests.map(e=>e.score*g.max/e.max);
  const avg=marks.reduce((a,b)=>a+b,0)/marks.length,last=marks.at(-1);
  const difference=marks.length>1?number(last-marks.at(-2)):0;
  const latest=marks.length===1?'首次记录':difference===0?'与上次相同':'较上次 '+(difference>0?'+':'')+difference+' 分';
  const order=tests.slice(-24);
  const W=640,H=166,base=H+16;
  const x=i=>order.length===1?W/2:12+i*(W-24)/(order.length-1);
  const y=ratio=>base-ratio*H;
  const points=order.map((e,i)=>[x(i),y(e.score/e.max)]);
  const limit=g.target==null?null:y(g.target/g.max);
  return `<div class="scores">
    ${stat('最近一次',fmt(number(last),g.max),latest)}
    ${stat('历史最高',number(Math.max(...marks)),tests.length+' 次考试')}
    ${stat('平均成绩',number(avg),'按统一满分折算')}
    </div>
    <div class="chart-wrap">
      <svg viewBox="0 0 ${W} 198" preserveAspectRatio="none" aria-label="考试折算分走势" role="img">
        <defs><linearGradient id="stats-fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
        ${[0,.25,.5,.75,1].map(v=>`<path d="M0 ${y(v)}H640" stroke="var(--border)" fill="none"/>`).join('')}
        ${limit===null?'':`<path d="M0 ${limit}H640" stroke="var(--done)" stroke-dasharray="5 6"/>`}
        <path d="M${points.join(' L')} V190 H${points[0][0]}Z" fill="url(#stats-fill)"/>
        <path d="M${points.join(' L')}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.6" vector-effect="non-scaling-stroke"/>
      </svg>
      ${points.map(([x,y],i)=>{
        const e=order[i];
        const text=`${e.date}　${esc(e.title)}　${e.score} / ${e.max}`;
        return `<button data-point="${e.id}" aria-label="${text}" title="${text}" style="left:${x/W*100}%;top:${y/198*100}%"></button>`;
      }).join('')}
    </div>
    <div class="chart-key"><span>${order[0].date}</span><span>${g.target==null?'折算满分 '+g.max:'参考 '+g.target+' 分'}</span><span>${order.at(-1).date}</span></div>
    <div class="point-caption">${tests.length>24?'显示最近 24 次考试 · ':''}选择圆点查看考试详情</div>`;
}
function weaknesses(g){
  const all=g.exams.flatMap(e=>e.weaknesses);
  if(!all.length)return empty('从考试树记录薄弱点后，可查看解决进度。');
  const solved=all.filter(w=>w.resolved).length;
  const map=new Map();
  for(const w of all){
    const key=w.title.trim();
    const group=map.get(key)||{title:key,count:0,missing:0};
    group.count++;if(!w.resolved)group.missing++;
    map.set(key,group);
  }
  return `<div class="solve-stat">${Math.round(100*solved/all.length)}<em>%</em></div>
    <p class="inline-note">已解决 ${solved} / ${all.length} 个薄弱点</p>
    <div class="bar"><i style="width:${100*solved/all.length}%"></i></div>
    <div class="weak-list">${[...map.values()].sort((a,b)=>b.count-a.count||b.missing-a.missing).map(w=>`<div class="stat-row"><b>${esc(w.title)}</b><small>${w.count} 次</small><span class="${w.missing?'pending':''}">${w.missing?'待解决 '+w.missing:'已解决'}</span></div>`).join('')}</div>`;
}
export class Statistics{
  constructor(panels){
    this.p=panels;this.a=panels.app;
    this.el=$('#stats-view');
    this.el.onchange=e=>{
      if(e.target.dataset.select==='考试树')this.goalId=e.target.value;
      if(e.target.dataset.select==='复习筛选')this.filter=e.target.value;
      this.render();
    };
    this.el.onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      const {point,study,goal,reward,review}=b.dataset;
      if(point||goal)this.a.openGoal(this.goalId,point);
      else if(study)this.a.openStudy(study);
      else if(reward)this.a.openReward(reward);
      else if(review){this.a.openStudy(review);const t=this.a.state.trees.find(t=>t.id===review);this.a.select(t.endId,true);this.p.review(t.endId)}
    };
  }
  render(){
    const s=this.a.state, {trees,rewards,goals,reviews}=s;
    const g=goals.find(g=>g.id===this.goalId)||goals[0];
    this.goalId=g?.id;
    const treeMap=new Map(trees.map(t=>[t.id,t]));
    const reviewIds=new Set(reviews.map(r=>r.treeId));
    if(!reviewIds.has(this.filter))this.filter='';
    const history=reviews.slice().reverse().filter(r=>!this.filter||this.filter===r.treeId).sort((a,b)=>b.date.localeCompare(a.date));
    const claims=rewards.filter(r=>r.claimedAt).sort((a,b)=>b.claimedAt-a.claimedAt);
    const countExams=goals.reduce((total,t)=>total+t.exams.length,0);
    const counts=new Map(trees.map(t=>[t.id,{done:0,all:0}]));
    for(const n of s.nodes)if(n.title){const c=counts.get(n.treeId);c.all++;if(n.doneAt)c.done++}
    const pos=this.el.scrollTop;
    this.el.innerHTML=`<div class="stats-body">
      <h1>学习统计</h1>
      <div class="stat-card stat-grid">
        ${stat('完成学习树',fmt(trees.filter(t=>t.doneAt).length,trees.length),`已完成 ${s.completed} / ${s.total} 章`)}
        ${stat('复习与自测',reviews.length,'含 '+reviews.filter(r=>r.score!=null).length+' 次有分数的自测')}
        ${stat('考试记录',countExams,'共 '+goals.length+' 棵考试树')}
        ${stat('领取奖励',fmt(claims.length,rewards.length),'已兑现 '+claims.filter(r=>r.redeemedAt).length+' 份现实奖励')}
      </div>
      <div class="stat-columns">
        <section class="stat-card">
          <div class="section-line"><h2>成绩趋势</h2>${pick(goals,g?.id,'考试树')}</div>
          ${g?chart(g):empty('还没有考试成绩。新建一棵考试树，开始记录成绩。')}
        </section>
        <section class="stat-card">
          <div class="section-line"><h2>高频薄弱点</h2><button class="text-btn" data-goal="open">考试树 ${icon('next',14)}</button></div>
          ${g?weaknesses(g):empty('关联学习树后，完成复习就能同步更新解决进度。')}
        </section>
        <section class="stat-card">
          <div class="section-line"><h2>复习记录</h2>${reviews.length?pick([{id:'',title:'全部学习树'},...trees.filter(t=>reviewIds.has(t.id))],this.filter,'复习筛选'):''}</div>
          <div class="stat-list">${history.map(r=>`<button class="stat-row" data-review="${r.treeId}" title="${esc(r.note||'查看复习记录')}"><small>${r.date}</small><b>${esc(treeMap.get(r.treeId).title)}</b><small>${masteryNames[r.mastery]}</small><span>${r.score==null?'—':r.score+' / '+r.max}</span></button>`).join('')||empty('首次完成复习与自测后，记录会出现在这里。')}</div>
        </section>
        <section class="stat-card"><div class="section-line"><h2>学习树进度</h2><button class="text-btn" data-study="all">学习树 ${icon('next',14)}</button></div>
          <div class="stat-list">${trees.map(t=>{
            const c=counts.get(t.id);
            return `<button class="stat-row" data-study="${t.id}"><b>${esc(t.title)}</b><small>${c.done} / ${c.all} 章</small><span class="${!t.doneAt?'pending':''}">${t.doneAt?'已完成':t.endId?'学习中':'未设终点'}</span></button>`;
          }).join('')||empty('还没有学习树。')}</div></section>
      </div>
      ${claims.length?`<section class="stat-card"><h2>已领奖励</h2><div class="stat-list">${claims.map(r=>`<button class="stat-row" data-reward="${r.id}"><small>${new Date(r.claimedAt).toLocaleDateString('zh-CN')}</small><b>${esc(r.title)}</b><span>${r.kind==='badge'?'虚拟徽章':r.redeemedAt?'已兑现':'待兑现'}</span></button>`).join('')}</div></section>`:''}
    </div>`;
    this.el.scrollTop=pos;
  }
}
