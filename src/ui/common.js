import {icon} from './icons.js';
export const $ = (selector,root=document)=>root.querySelector(selector);
export const $$ = (selector,root=document)=>[...root.querySelectorAll(selector)];
export const esc = value=>String(value??'').replace(/[&<>"']/g, ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export const statusNames={draft:'待填写',locked:'未解锁',ready:'可完成',done:'已完成'};
export const rewardNames={locked:'未解锁',ready:'可领取',claimed:'已领取',redeemed:'已兑现'};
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
export function rewardHint(r,qualified){
  return r.rule.type==='nodes'? '还需完成'+r.missing.map(id=>'「'+qualified(id)+'」').join('、') : `还差 ${r.left} 个完成数`;
}
