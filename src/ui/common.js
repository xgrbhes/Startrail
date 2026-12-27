import {icon} from './icons.js';
export const $ = (selector,root=document)=>root.querySelector(selector);
export const $$ = (selector,root=document)=>[...root.querySelectorAll(selector)];
export const esc = value=>String(value??'').replace(/[&<>"']/g, ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export const statusNames={draft:'待填写',locked:'未解锁',ready:'可完成',done:'已完成'};
export const rewardNames={locked:'未解锁',ready:'可领取',claimed:'已领取',redeemed:'已兑现'};
export const masteryNames={weak:'待巩固',fair:'基本掌握',good:'熟练',great:'精通'};
const two=n=>String(n).padStart(2,'0');
export function dateText(ts,timeOnly=false) {
  const d=new Date(ts);
  return (timeOnly?'':`${d.getFullYear()}.${two(d.getMonth()+1)}.${two(d.getDate())} `)+
    `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}
export function iconButton(action,name,title,cls=''){
  return `<button type="button" class="icon-btn ${cls}" data-action="${action}" title="${title}" aria-label="${title}">${icon(name,17)}</button>`;
}
export async function rpc(method,...args){
  const r=await window.study[method](...args);
  if(!r.ok)throw new Error(r.message);
  return r.value;
}
export function hydrateIcons(root=document) {
  for(const el of $$('[data-icon]',root))el.outerHTML=icon(el.dataset.icon,Number(el.dataset.size)||18);
}
export function warn(message){
  const inline=$('#dialog[open] .form-alert');
  if(inline){
    inline.hidden=false;
    inline.textContent=message;
    inline.scrollIntoView({block:'nearest'});
    shake(inline);
  }else toast(message,'info',5000);
}
export function toast(message,kind='check',ms=3000){
  const notice=document.createElement('div');
  notice.className='notice';
  notice.innerHTML=icon(kind,17)+'<span></span>';
  notice.lastElementChild.textContent=message;
  $('#notices').replaceChildren(notice);
  setTimeout(()=>notice.remove(),ms);
}
export function shake(el){
  if(!el||document.documentElement.classList.contains('reduced'))return;
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}
export function nodeLabel(n){
  return `<span class="state-label ${n.status}"><i class="dot ${n.status}"></i>${statusNames[n.status]}</span>`;
}
export function rewardHint(r,qualified,state){
  if(r.rule.type==='record'){
    const entry=state.goals.find(g=>g.id===r.rule.goalId)?.exams.find(e=>e.id===r.rule.examId);
    return entry?'已录入「'+entry.title+'」，这份奖励可领取一次。':'请先录入对应的考试。';
  }
  if(r.rule.type==='trees'){
    const trees=new Map(state.trees.map(t=>[t.id,t]));
    return '还需点亮'+r.missing.map(id=>{
      const t=trees.get(id);
      return '「'+t.title+'」'+(t.endId?'':'（请先添加复习与自测）');
    }).join('、');
  }
  if(r.rule.type==='exam'){
    const goal=state.goals.find(g=>g.id===r.rule.goalId);
    const target=`「${goal.title}」达到 ${r.rule.score} / ${goal.max} 分`;
    if(r.rule.streak===1)return target+' 即可解锁。';
    const current=r.current??r.have;
    const best=current<r.have?`历史最长 ${r.have} 次，`:'';
    return target+`，需连续 ${r.total} 次。${best}当前连续达标 ${current} 次，还差 ${r.total-current} 次。`;
  }
  return r.rule.type==='nodes'? '还需完成'+r.missing.map(id=>'「'+qualified(id)+'」').join('、') : `还差 ${r.left} 个完成数`;
}
