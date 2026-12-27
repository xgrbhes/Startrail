'use strict';
// Keep recorded marks in the original scale. Compare integer hundredths, also for different totals.
const hundred = n => Math.round(n*100);
const qualifies = (exam, score, max) => hundred(exam.score)*hundred(max)>=hundred(score)*hundred(exam.max);
const amount = n => Number.isFinite(n) && n>=0 && n<=10000 && hundred(n)/100===n;
function requireThat(ok,message) {
  if(!ok) throw new (require('./engine.cjs').RuleError)(message);
}
function shape(obj,keys) {
  requireThat(obj && Object.getPrototypeOf(obj)===Object.prototype &&
    Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k)), '考试记录格式不正确。');
}
function title(t){
  requireThat(typeof t==='string' && t.trim().length && t.length<=48 && !/[\x00-\x1F]/.test(t),'名称应为 1 至 48 个字符。');
  return t.trim();
}
function note(n){
  requireThat(typeof n==='string' && n.length<=1200 && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(n),'备注请控制在 1200 字内。');
  return n.trim();
}
function validDate(d){
  return typeof d==='string' && !d.startsWith('0000') && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
}
function marks(score,max){
  requireThat(amount(max)&&max>0 && amount(score)&&score<=max,'请检查得分和满分。满分应在 0.01 至 10000 之间，得分不能超过满分，最多两位小数。');
}
function locate(items,id,label){
  const obj=items.find(it=>it.id===id);
  requireThat(obj,'找不到'+label+'，请重新选择。');
  return obj;
}
const goal=(s,id)=>locate(s.goals,id,'考试树');
const exam=(g,id)=>locate(g.exams,id,'这次考试');
const weak=(e,id)=>locate(e.weaknesses,id,'这个薄弱点');
const byDate=(a,b)=>a.date<b.date?-1:a.date>b.date?1:0;
function validate(s){
  requireThat(Array.isArray(s.goals)&&s.goals.length<=300,'最多建立 300 棵考试树。');
  const trees=new Set(s.trees.map(t=>t.id));
  const ids=new Set(),names=new Set();
  function identity(item){
    requireThat(typeof item.id==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(item.id)&&!ids.has(item.id),'考试树编号重复或无效。');
    ids.add(item.id);title(item.title);note(item.note);
  }
  let exams=0,weaknesses=0;
  for(const g of s.goals){
    shape(g,['id','title','target','max','date','note','exams','treeIds']);
    requireThat(Array.isArray(g.treeIds) && new Set(g.treeIds).size===g.treeIds.length &&
      g.treeIds.every(id=>trees.has(id)),'请先在考试树中解除对这棵学习树的关联。');
    identity(g);marks(g.target??0,g.max);
    requireThat(!names.has(g.title),'考试树名称重复。');names.add(g.title);
    requireThat((g.target===null||g.target>0) && (g.date===''||validDate(g.date)),'请检查参考分和日期。');
    requireThat(Array.isArray(g.exams) && (exams+=g.exams.length)<=5000,'最多记录 5000 次考试。');
    for(const e of g.exams){
      shape(e,['id','title','date','score','max','formal','note','subjects','weaknesses']);
      identity(e);marks(e.score,e.max);
      requireThat(validDate(e.date) && typeof e.formal==='boolean','请检查考试日期和类型。');
      requireThat(Array.isArray(e.subjects)&&e.subjects.length<=30,'一场考试最多记录 30 门学科。');
      const named=new Set();
      for(const sub of e.subjects){
        shape(sub,['title','score','max']);marks(sub.score,sub.max);
        const name=title(sub.title);
        requireThat(!named.has(name),'同一场考试的科目名称不能重复。');named.add(name);
      }
      requireThat(Array.isArray(e.weaknesses)&&(weaknesses+=e.weaknesses.length)<=12000,'薄弱点过多，请先整理考试记录。');
      for(const w of e.weaknesses){
        shape(w,['id','title','note','treeId','done']);identity(w);
        requireThat(typeof w.done==='boolean' && (w.treeId===null||(!w.done&&trees.has(w.treeId))),
          '薄弱点「'+w.title+'」关联了这棵学习树。请先在考试树中解除关联。');
      }
    }
  }
}
function view(s){
  const completed=new Set(s.nodes.filter(n=>n.doneAt).map(n=>n.id));
  const finished=new Set(s.trees.filter(t=>completed.has(t.endId)).map(t=>t.id));
  return s.goals.map(g=>({...g,exams:[...g.exams].sort(byDate).map(e=>({...e,
    weaknesses:e.weaknesses.map(w=>({...w,resolved:w.treeId?finished.has(w.treeId):w.done}))
  }))}));
}
function attach(s,ref,treeId){
  const w=weak(exam(goal(s,ref.goalId),ref.examId),ref.id);
  requireThat(!w.treeId,'这个薄弱点已经关联了学习树。');
  w.treeId=treeId;w.done=false;
}
function apply(s,a,{newId}){
  const fresh=a.id==null;
  let g,focus;
  if(a.type==='goal.put'){
    g=fresh?{id:newId(),exams:[],treeIds:[]}:goal(s,a.id);
    const name=title(a.title);
    requireThat(!s.goals.some(t=>t.id!==g.id&&t.title===name),'此考试树已存在，请换一个名称。');
    if(!fresh&&g.max!==(a.max??g.max))requireThat(!s.rewards.some(r=>r.rule.type==='exam'&&r.rule.goalId===g.id),'奖励以当前满分为基准。请先调整相应的考试奖励。');
    Object.assign(g,{title:name,target:a.target??null,max:a.max??g.max??100,date:a.date??'',note:note(a.note??''),
      treeIds:structuredClone(a.treeIds??g.treeIds)});
    if(fresh)s.goals.push(g);
    focus=g.id;
  }else if(a.type==='goal.remove'){
    g=goal(s,a.id);
    requireThat(!s.rewards.some(r=>['record','exam'].includes(r.rule.type)&&r.rule.goalId===a.id),'有奖励使用此考试树，请先处理该奖励。');
    s.goals=s.goals.filter(t=>t!==g);return null;
  }else{
    g=goal(s,a.goalId);
    if(a.type==='exam.put'||a.type==='exam.remove'){
      const e=fresh?{id:newId(),weaknesses:[]}:exam(g,a.id);
      const used=s.rewards.some(r=>r.rule.type==='exam'&&r.claimedAt&&r.proof.includes(e.id));
      if(used)requireThat(a.type==='exam.put'&&a.score===e.score&&a.max===e.max&&a.date===e.date,
        '这次考试已用于领取奖励，不能删除或更改分数和日期。');
      if(a.type==='exam.remove'){
        requireThat(!fresh,'请选择考试。');
        requireThat(!s.rewards.some(r=>r.rule.type==='record'&&r.rule.goalId===g.id&&r.rule.examId===e.id),
          '有奖励指定了这次考试，请先处理对应奖励。');
        g.exams=g.exams.filter(v=>v!==e);focus=g.id;
      }else{
        requireThat(Array.isArray(a.subjects??[]),'请检查分科成绩。');
        Object.assign(e,{title:title(a.title),date:a.date,score:a.score,max:a.max,formal:a.formal??false,
          note:note(a.note??''),subjects:(a.subjects??[]).map(v=>({title:title(v?.title),score:v.score,max:v.max}))});
        if(fresh)g.exams.push(e);focus=e.id;
      }
    }else if(a.type==='weakness.put'||a.type==='weakness.remove'){
      const e=exam(g,a.examId);
      if(a.type==='weakness.remove'){
        weak(e,a.id);e.weaknesses=e.weaknesses.filter(v=>v.id!==a.id);focus=e.id;
      }else{
        const w=fresh?{id:newId()}:weak(e,a.id);
        Object.assign(w,{title:title(a.title),note:note(a.note??''),treeId:a.treeId??null,done:a.treeId?false:(a.done??false)});
        if(fresh)e.weaknesses.push(w);focus=w.id;
      }
    }else requireThat(false,'不支持这项考试操作。');
  }
  return focus;
}
function verifyRule(rule,s){
  if(rule.type==='record'){
    shape(rule,['type','goalId','examId']);
    exam(goal(s,rule.goalId),rule.examId);
    return;
  }
  shape(rule,['type','goalId','score','streak']);
  const g=goal(s,rule.goalId);
  requireThat(rule.type==='exam'&&amount(rule.score)&&rule.score>0&&rule.score<=g.max&&
    Number.isInteger(rule.streak)&&rule.streak>=1&&rule.streak<=100,'目标分数须在满分内，连续达标次数应为 1 至 100。');
}
function progress(rule,s){
  if(rule.type==='record'){
    const e=exam(goal(s,rule.goalId),rule.examId);
    return {have:1,total:1,left:0,missing:[],status:'ready',proof:[e.id]};
  }
  const g=goal(s,rule.goalId);
  let best=0,series=[];
  for(const e of [...g.exams].sort(byDate)){
    if(qualifies(e,rule.score,g.max))series.push(e.id);else series=[];
    best=Math.max(best,series.length);
    if(best===rule.streak) break;
  }
  return {have:best,current:series.length,total:rule.streak,missing:[],left:rule.streak-best,
    status:best===rule.streak?'ready':'locked',proof:best===rule.streak?series:[]};
}
// Keep the original qualifying exams as immutable evidence, even if an earlier exam is added later.
function verifyProof(r,s){
  const g=goal(s,r.rule.goalId);
  if(r.rule.type==='record'){
    requireThat(r.proof.length===1&&r.proof[0]===exam(g,r.rule.examId).id,'奖励对应的考试记录已丢失。');
    return;
  }
  const sorted=[...g.exams].sort(byDate);
  const index=new Map(sorted.map((e,i)=>[e.id,i]));
  requireThat(Array.isArray(r.proof)&&r.proof.length===r.rule.streak&&new Set(r.proof).size===r.proof.length&&
    r.proof.every((id,i)=>index.has(id)&&(!i||index.get(id)>index.get(r.proof[i-1]))&&
      qualifies(sorted[index.get(id)],r.rule.score,g.max)),'考试奖励的领取凭证不完整。');
}
module.exports={apply,view,validate,verifyRule,verifyProof,progress,attach};
