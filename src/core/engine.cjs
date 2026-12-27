'use strict';
// The only place that changes the domain model. No filesystem, window or clock access.
// A node's parents are its incoming edges. UI statuses are derived, never persisted.
const exams = require('./exams.cjs');
const SCHEMA = 4;
const ENDING = '复习与自测';
const LIMIT = Object.freeze({ trees: 300, nodes: 2000, edges: 16000, rewards: 1000, reviews: 50000, title: 48, note: 1200, count: 999999 });
const ICONS = ['book', 'cards', 'feather', 'globe', 'headphones', 'quill', 'crown', 'target',
  'flask', 'math', 'atom', 'music', 'leaf', 'flag', 'sun', 'moon', 'gem', 'star',
  'ice', 'ticket', 'coffee', 'pizza', 'gift', 'medal', 'heart', 'game', 'mountain', 'bolt'];
class RuleError extends Error {
  constructor(message) { super(message); this.name = 'RuleError'; }
}
function check(condition, message) { if (!condition) throw new RuleError(message); }
function exact(value, keys) {
  check(value && Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k)), '数据结构与当前版本不匹配。');
}
const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
const validTime = n => Number.isSafeInteger(n) && n > 0 && n <= 8640000000000000;
function validText(s, max, title = false) {
  return typeof s === 'string' && s.length <= max && !/[\0-\x08\x0b\x0c\x0e-\x1f]/.test(s)
    && (!title || (s.trim() !== '' && !/[\n\r\t]/.test(s)));
}
function listOfIds(ids, nodes) {
  check(Array.isArray(ids) && ids.length <= LIMIT.nodes && new Set(ids).size === ids.length, '章节列表有重复或超出上限。');
  check(ids.every(id => nodes.has(id)), '引用的章节已不存在，请重新选择。');
}
function indexOf(state) {
  return new Map(state.nodes.map(n => [n.id, n]));
}
function displayName(s,n) {
  const tree=s.trees.length>1?s.trees.find(t=>t.id===n.treeId):null;
  const title=n.title||n.slot+' 号球（待填写）';
  return tree&&tree.title!==title?tree.title+' · '+title:title;
}
function checkItem(item, items, draft=false) {
  check(validId(item.id) && !items.has(item.id), '编号无效或重复。');
  check(draft||validText(item.title, LIMIT.title, true), '请填写名称，最多 48 个字符。');
  check(validText(item.note, LIMIT.note), '备注不能超过 1200 个字符。');
  check(ICONS.includes(item.icon), '请选择一个图标。');
  check(typeof item.demo === 'boolean', '示例标记无效。');
  items.set(item.id, item);
}
// Both kinds of exam reward cite exam records rather than chapter IDs.
const examRule=rule=>rule?.type==='exam'||rule?.type==='record';
function verifyRule(rule, nodes, owners, s) {
  if (examRule(rule)) {
    exams.verifyRule(rule,s);
  } else if (rule?.type === 'trees') {
    exact(rule, ['type','ids']);
    check(Array.isArray(rule.ids)&&rule.ids.length>0&&rule.ids.length<=LIMIT.trees&&new Set(rule.ids).size===rule.ids.length,
      '请至少选择一棵学习树，不能重复。');
    check(rule.ids.every(id=>owners.has(id)),'奖励所需的学习树不存在，请先修改奖励。');
  } else if (rule?.type === 'nodes') {
    exact(rule, ['type', 'ids']);
    listOfIds(rule.ids, nodes);
    check(rule.ids.every(id=>nodes.get(id).title), '请先为所选编号填写章节名。');
    check(rule.ids.length > 0, '至少勾选一个必需章节。');
  } else {
    exact(rule, ['type', 'count']);
    check(rule.type === 'count' && Number.isInteger(rule.count) && rule.count >= 1 && rule.count <= LIMIT.count,
      '累计完成数应为 1 至 999999 的整数。');
  }
}
function verifyReviews(s, owners, nodes) {
  check(Array.isArray(s.reviews)&&s.reviews.length<=LIMIT.reviews,'复习记录最多 5 万条。');
  const seen=new Set(), reviewed=new Set();
  const decimal=v=>Number.isFinite(v)&&v>=0&&v<=99999&&Number(v.toFixed(2))===v;
  for(const review of s.reviews) {
    exact(review,['id','treeId','date','score','max','mastery','note']);
    const {id,treeId,date,score,max,mastery,note}=review;
    check(validId(id)&&!seen.has(id),'复习记录编号无效或重复。');
    seen.add(id);
    const t=owners.get(treeId);
    check(t?.endId&&nodes.get(t.endId)?.doneAt,'复习记录必须属于已点亮终点的学习树。');
    reviewed.add(treeId);
    check(typeof date==='string'&&/^\d{4}-\d\d-\d\d$/.test(date)&&!date.startsWith('0000')&&Number.isFinite(Date.parse(date))
      &&new Date(date).toISOString().slice(0,10)===date,'请选择有效的复习日期。');
    check(score===null&&max===null||decimal(score)&&decimal(max)&&max>0&&score<=max,
      '分数和满分需一起填写，得分不能超过满分。满分应大于 0 且不超过 99999，最多两位小数。');
    check(['weak','fair','good','great'].includes(mastery),'请选择掌握程度。');
    check(validText(note,LIMIT.note),'复习记录不能超过 1200 个字符。');
  }
  for(const t of owners.values()) if(t.endId&&nodes.get(t.endId).doneAt)
    check(reviewed.has(t.id),'已点亮的复习终点缺少自测记录。');
}
// The endpoint has implicit incoming edges from every chapter in its tree.
// Keep these out of the drawing, include them in cycle checks, and omit local
// unnamed placeholders from its actual completion requirements.
function requirements(s, nodes, owners) {
  const result=new Map();
  for(const t of owners.values()) if(t.endId) {
    const end=nodes.get(t.endId);
    check(end?.treeId===t.id,'复习终点必须属于当前学习树。');
    result.set(t.endId,new Set(end.parents.filter(id=>nodes.get(id)?.treeId!==t.id)));
  }
  for(const n of s.nodes) {
    const end=owners.get(n.treeId).endId;
    if(end&&end!==n.id&&n.title)result.get(end).add(n.id);
  }
  return result;
}
function validate(s) {
  exact(s, ['schema', 'prefs', 'nodes', 'rewards', 'trees', 'links','reviews','goals']);
  check(s.schema === SCHEMA, '不支持这个数据版本，请使用匹配版本的星阶打开。');
  exact(s.prefs, ['theme', 'volume', 'muted', 'reduceMotion']);
  check(['cosmos', 'pixels'].includes(s.prefs.theme) && Number.isInteger(s.prefs.volume)
    && s.prefs.volume >= 0 && s.prefs.volume <= 100 && typeof s.prefs.muted === 'boolean'
    && typeof s.prefs.reduceMotion === 'boolean', '主题或声音设置不正确。');
  check(Array.isArray(s.nodes) && s.nodes.length <= LIMIT.nodes, '章节数量超出上限。');
  check(Array.isArray(s.rewards) && s.rewards.length <= LIMIT.rewards, '奖励数量超出上限。');
  check(Array.isArray(s.trees)&&s.trees.length<=LIMIT.trees,'画布最多容纳 300 棵树。');
  check(Array.isArray(s.links)&&s.links.length<=LIMIT.edges,'关联线数量超出上限。');
  const trees=new Map(), owners=new Map();
  for (const t of s.trees) {
    exact(t,['id','title','orientation','x','y','scale','demo','template','endId']);
    check(t.endId===null||validId(t.endId),'复习终点编号无效。');
    check(['legacy','empty','basic'].includes(t.template),'树的布局类型无效。');
    owners.set(t.id,t);
    check(validId(t.id)&&!trees.has(t.id),'树的编号无效或重复。');
    check(validText(t.title,LIMIT.title,true),'请输入树名，最多 48 个字符。');
    check(['normal','reverse'].includes(t.orientation)&&typeof t.demo==='boolean','树的方向或标记无效。');
    check(Number.isFinite(t.scale)&&t.scale>=.45&&t.scale<=1.8&&Math.round(t.scale*100)/100===t.scale,'树的大小范围为 45% 至 180%。');
    check([t.x,t.y].every(n=>Number.isInteger(n)&&Math.abs(n)<=2e6),'树超出了画布边界。');
    trees.set(t.id,new Set());
  }
  const nodes = new Map(), rewards = new Map(), children = new Map(), indegree = new Map(), queue = [];
  for (const n of s.nodes) {
    exact(n, ['id','title','note','icon','x','y','parents','doneAt','demo','treeId','slot']);
    check(trees.has(n.treeId),'章节所属的树不存在。');
    const slots=trees.get(n.treeId);
    check(n.slot===null||(Number.isInteger(n.slot)&&n.slot>=1&&n.slot<=10&&!slots.has(n.slot)),'树中节点编号重复或无效。');
    if(n.slot!==null)slots.add(n.slot);
    const tree=owners.get(n.treeId);
    const draft=tree.template==='basic'&&n.slot>1&&n.title===''&&n.doneAt===null;
    if(tree.template!=='legacy'&&n.slot===1)check(n.title===tree.title,'1 号球应与总章节名称相同。');
    const endpoint=n.id===tree.endId;
    if(endpoint)check(n.title===tree.title+ENDING,'复习终点名称应与树名同步。');
    checkItem(n,nodes,draft||endpoint);
    check([n.x, n.y].every(v => Number.isInteger(v) && Math.abs(v) <= 1000000), '位置超出了画布范围。');
    check(n.doneAt === null || validTime(n.doneAt), '完成时间无效。');
    children.set(n.id, []);
  }
  // A free association is undirected and never contributes to the in-degree.
  const pairs=new Set();
  for(const link of s.links){
    exact(link,['from','to']);
    const {from,to}=link;
    check(nodes.has(from)&&nodes.has(to),'关联的章节不存在。');
    check(from!==to,'章节不能连到自己。');
    const key=pair(from,to);
    check(!pairs.has(key),'这两个章节已经连接。');
    pairs.add(key);
  }
  let edges = s.links.length;
  for (const n of s.nodes) {
    listOfIds(n.parents, nodes);
    check(!n.parents.includes(n.id), '章节不能连到自己。');
    edges += n.parents.length;
    check(edges <= LIMIT.edges, '连线数量超出上限。');
    for (const p of n.parents) {
      check(!pairs.has(pair(p,n.id)),'两章之间已有关联线，请先修改现有连线。');
      children.get(p).push(n.id);
    }
    indegree.set(n.id, n.parents.length);
  }
  const required=requirements(s,nodes,owners);
  // Count implicit edges before determining the actual graph roots.
  for (const n of s.nodes) {
    const endId=owners.get(n.treeId).endId;
    if(endId&&n.id!==endId&&!children.get(n.id).includes(endId)){
      children.get(n.id).push(endId);
      indegree.set(endId,indegree.get(endId)+1);
    }
  }
  for(const n of s.nodes)if(!indegree.get(n.id))queue.push(n.id);
  // Kahn's algorithm also handles disconnected trees and very long paths.
  for (let i = 0; i < queue.length; i++) {
    for (const child of children.get(queue[i])) {
      const left = indegree.get(child) - 1;
      indegree.set(child, left);
      if (!left) queue.push(child);
    }
  }
  check(queue.length === nodes.size, '这会形成循环依赖。请选择不会连回起点的章节。');
  for (const n of s.nodes) if (n.doneAt) {
    const ids=required.has(n.id)?[...required.get(n.id)]:n.parents;
    check(ids.every(p => nodes.get(p).doneAt), `「${displayName(s,n)}」已完成，不能为它增加未完成的前置章节。`);
  }
  verifyReviews(s,owners,nodes);
  exams.validate(s);
  for (const r of s.rewards) {
    exact(r, ['id','title','note','icon','kind','rule','claimedAt','redeemedAt','receipt','proof','demo']);
    checkItem(r, rewards);
    check(r.kind === 'real' || r.kind === 'badge', '奖励类型无效。');
    verifyRule(r.rule, nodes, owners, s);
    check(validText(r.receipt, LIMIT.note), '兑换记录不能超过 1200 个字符。');
    check(Array.isArray(r.proof),'领取凭证格式无效。');
    if(!examRule(r.rule))listOfIds(r.proof, nodes);
    if (r.claimedAt !== null&&examRule(r.rule)) {
      check(validTime(r.claimedAt),'领取时间无效。');
      exams.verifyProof(r,s);
    } else if (r.claimedAt !== null) {
      check(validTime(r.claimedAt) && r.proof.length > 0 && r.proof.every(id => nodes.get(id).doneAt),
        '缺少领取奖励时的完成记录。');
      const ids=r.rule.type==='trees'?r.rule.ids.map(id=>owners.get(id).endId):r.rule.ids;
      check(ids ? ids.length === r.proof.length && ids.every(id => r.proof.includes(id))
        : r.proof.length === r.rule.count, '领取凭证与解锁条件不一致。');
    } else check(r.proof.length === 0 && !r.receipt, '未领取的奖励不能带有兑换记录。');
    check(r.redeemedAt === null || (r.claimedAt !== null && r.kind === 'real'
      && validTime(r.redeemedAt) && r.redeemedAt >= r.claimedAt), '兑现时间无效。');
    if (r.kind === 'badge') check(!r.receipt, '徽章没有现实兑换记录。');
  }
  return s;
}
function blank() {
  return {schema: SCHEMA, trees:[],links:[], prefs: {theme: 'cosmos', volume: 48, muted: false, reduceMotion: false}, nodes: [], rewards: [],reviews:[],goals:[]};
}
// The three columns are a starting layout, not permanent constraints. A reverse tree
// rotates the chart by 180 degrees, retaining its node IDs, prerequisites and progress.
// [local x, local y, parent slot]. Only endpoints 1 and 10 changed places.
const layout=[
  [0,324,0],[180,-242,4],[-180,-242,5],
  [180,-84,7],[-180,-84,8],[0,0,9],
  [180,84,9],[-180,84,9],[0,162,1],[0,-324,6]
];
function slotPoint(tree,slot) {
  if(tree.template==='empty')return [0,0];
  const index=tree.template==='legacy'&&(slot===1||slot===10)?11-slot:slot;
  return layout[index-1];
}
function renameTree(s,tree,title){
  check(typeof title==='string','请输入总章节名称。');
  const name=title.trim();
  check(!s.trees.some(t=>t.id!==tree.id&&t.title===name),'已有同名生命之树，请换一个名称。');
  tree.title=name;
  if(tree.template!=='legacy'){
    const root=s.nodes.find(n=>n.treeId===tree.id&&n.slot===1);
    if(root)root.title=name;
  }
  if(tree.endId)nodeFor(s,tree.endId).title=name+ENDING;
}
function pair(a,b){return a<b?a+':'+b:b+':'+a}
function treeFor(s,id){
  const t=s.trees.find(t=>t.id===id);
  check(t,'请选择一棵生命之树。');return t;
}
function plant(s,tree,newId) {
  const slots=tree.template==='empty'?[ [0,0,0] ]:layout;
  const ids=slots.map(()=>newId()),sign=tree.orientation==='normal'?1:-1;
  tree.endId=ids[9]??null;
  slots.forEach(([x,y,parent],i)=>{
    s.nodes.push({id:ids[i],slot:i+1,treeId:tree.id,title:i===0?tree.title:i===9?tree.title+ENDING:'',note:'',icon:i===9?'flag':'book',
      x:sign*x||0,y:sign*y||0,parents:parent?[ids[parent-1]]:[],doneAt:null,demo:false});
  });
}
function appendEndpoint(s,tree,a,newId) {
  check(!tree.endId,'这棵树已有复习终点。');
  const members=s.nodes.filter(n=>n.treeId===tree.id);
  const sign=(tree.template==='basic'?-1:1)*(tree.orientation==='reverse'?-1:1);
  const occupied=tree.template==='basic'&&members.find(n=>n.slot===10);
  if(occupied&&!occupied.title) {
    occupied.title=tree.title+ENDING;
    occupied.icon='flag';
    return tree.endId=occupied.id;
  }
  const first=members.find(n=>n.title);
  check(first,'先创建一个章节，再添加复习终点。');
  const last=members.filter(n=>n.title).reduce((a,b)=>sign*a.y>sign*b.y?a:b);
  const y=Math.max(...members.map(n=>n.y*sign))+218;
  const id=tree.endId=newId();
  s.nodes.push({id,slot:tree.template==='basic'&&!occupied?10:null,treeId:tree.id,title:tree.title+ENDING,note:'',icon:'flag',
    x:a.x??last.x,y:a.y??(sign*y),parents:[last.id],doneAt:null,demo:false});
  return id;
}
function migrate(input){
  // Previous trees keep their names, slots, graph and original layout semantics.
  if(input?.schema===2||input?.schema===3){
    exact(input,['schema','prefs','nodes','rewards','trees','links']);
    const s=structuredClone(input);
    check(Array.isArray(s.trees),'旧版树列表无效。');
    for(const t of s.trees){
      const keys=['id','title','orientation','x','y','scale','demo'];
      if(input.schema===3)keys.push('template');
      exact(t,keys);
      if(input.schema===2)t.template='legacy';
      t.endId=null;
    }
    s.schema=SCHEMA;s.reviews=[];s.goals=[];
    return validate(s);
  }
  if(input?.schema!==1)return validate(input);
  exact(input,['schema','prefs','nodes','rewards']);
  check(Array.isArray(input.nodes)&&Array.isArray(input.rewards),'旧版备份格式不正确。');
  const s=structuredClone(input);
  s.schema=SCHEMA; s.trees=[];s.links=[];s.reviews=[];s.goals=[];
  if(s.nodes.length){
    s.trees.push({id:'legacy',template:'legacy',title:'原任务树',orientation:'normal',scale:1,x:0,y:0,demo:s.nodes.every(n=>n?.demo),endId:null});
    for(const n of s.nodes){
      exact(n,['id','title','note','icon','x','y','parents','doneAt','demo']);
      n.treeId='legacy'; n.slot=null;
    }
  }
  return validate(s);
}
function prune(s,ids){
  s.nodes=s.nodes.filter(n=>!ids.has(n.id));
  for(const n of s.nodes)n.parents=n.parents.filter(p=>!ids.has(p));
  s.links=s.links.filter(e=>!ids.has(e.from)&&!ids.has(e.to));
}
function rewardReference(s,ids,treeId){
  const r=s.rewards.find(r=>!examRule(r.rule)&&(r.proof.some(id=>ids.has(id))||(r.rule.type==='nodes'&&r.rule.ids.some(id=>ids.has(id)))
    ||(r.rule.type==='trees'&&r.rule.ids.includes(treeId))));
  check(!r,`奖励「${r?.title}」使用了树中的章节，请先处理这份奖励。`);
}
function rewardStatus(r, nodes, count, s, owners) {
  if(examRule(r.rule)) {
    const {proof, ...p}=exams.progress(r.rule,s);
    return r.claimedAt?{...p,status:r.redeemedAt?'redeemed':'claimed',have:p.total,left:0}:p;
  }
  const specified = r.rule.type !== 'count';
  const missing = specified ? r.rule.ids.filter(id => !nodes.get(r.rule.type==='trees'?owners.get(id).endId:id)?.doneAt) : [];
  const total = specified ? r.rule.ids.length : r.rule.count;
  const have = specified ? total - missing.length : Math.min(count, total);
  const status = r.redeemedAt ? 'redeemed' : r.claimedAt ? 'claimed' : have === total ? 'ready' : 'locked';
  return {status, missing, total, have, left: total - have};
}
function guard(n, state) {
  if (!n.doneAt) return '';
  const reasons = [];
  const child = state.nodes.find(c => c.doneAt && c.parents.includes(n.id));
  if (child) reasons.push(`下游章节「${displayName(state,child)}」已完成`);
  const endpoint=state.trees.find(t=>t.id===n.treeId)?.endId;
  if(endpoint&&endpoint!==n.id&&child?.id!==endpoint&&nodeFor(state,endpoint).doneAt)reasons.push('本树的复习终点已点亮');
  const r = state.rewards.find(r => !examRule(r.rule)&&r.proof.includes(n.id));
  if (r) reasons.push(`奖励「${r.title}」已领取`);
  return reasons.length ? reasons.join('，') + '，不能撤销或删除此完成记录。' : '';
}
function view(s) {
  const nodes = indexOf(s);
  const owners=new Map(s.trees.map(t=>[t.id,t]));
  const required=requirements(s,nodes,owners);
  const completed = s.nodes.filter(n => n.doneAt).length;
  const outgoing = new Map(s.nodes.map(n => [n.id, []]));
  const blocked = new Map();
  for (const n of s.nodes) for (const id of n.parents) {
    outgoing.get(id).push(n.id);
    if (n.doneAt && !blocked.has(id)) blocked.set(id, `下游章节「${displayName(s,n)}」已完成`);
  }
  for(const [end,ids] of required)if(nodes.get(end).doneAt)
    for(const id of ids)if(!blocked.has(id))blocked.set(id,'下游复习终点已完成');
  for (const r of s.rewards) if(!examRule(r.rule))for (const id of r.proof) {
    if (!blocked.has(id)) blocked.set(id, `奖励「${r.title}」已领取`);
  }
  return {
    prefs: s.prefs, trees:s.trees.map(t=>({...t,doneAt:nodes.get(t.endId)?.doneAt??null})), links:s.links, completed, total:s.nodes.filter(n=>n.title).length,
    reviews:s.reviews, goals:exams.view(s),
    nodes: s.nodes.map(n => {
      const isEnd=required.has(n.id);
      const missing = (isEnd?[...required.get(n.id)]:n.parents).filter(id => !nodes.get(id).doneAt);
      return {...n, isEnd, missing, children:outgoing.get(n.id), status:!n.title ? 'draft' : n.doneAt ? 'done' : missing.length ? 'locked' : 'ready',
        block:blocked.has(n.id) ? blocked.get(n.id) + '，不能撤销或删除此完成记录。' : ''};
    }),
    rewards: s.rewards.map(r => ({...r, ...rewardStatus(r, nodes, completed,s,owners)}))
  };
}
function nodeFor(s, id) {
  const n = s.nodes.find(n => n.id === id);
  check(n, '找不到这个章节。');
  return n;
}
function rewardFor(s, id) {
  const r = s.rewards.find(r => r.id === id);
  check(r, '找不到这个奖励。');
  return r;
}
function cutEdge(s, from, to, kind='prereq') {
  check(['prereq','link'].includes(kind),'连线类型无效。');
  if(kind==='link'){
    nodeFor(s,from);nodeFor(s,to);
    const i=s.links.findIndex(e=>pair(e.from,e.to)===pair(from,to));
    check(i!==-1,'这条关联线已经不存在。');s.links.splice(i,1);return;
  }
  const n = nodeFor(s, to);
  check(n.parents.includes(from), '这条连线已经不存在。');
  n.parents = n.parents.filter(id => id !== from);
}
function addEdge(s, from, to, kind='prereq') {
  check(['prereq','link'].includes(kind),'连线类型无效。');
  if(kind==='link'){s.links.push({from,to});return}
  nodeFor(s, from);
  const n = nodeFor(s, to);
  check(!n.parents.includes(from), '这两个章节已经连接。');
  n.parents.push(from);
}
function fields(a) {
  check(typeof a.title === 'string' && typeof a.note === 'string', '请检查名称和备注。');
  return {title:a.title.trim(), note:a.note.trim(), icon:a.icon};
}
function copyRule(rule) {
  if(rule?.type==='record')return {type:'record',goalId:rule.goalId,examId:rule.examId};
  if(rule?.type==='exam')return {type:'exam',goalId:rule.goalId,score:rule.score,streak:rule.streak};
  return ['nodes','trees'].includes(rule?.type) ? {type:rule.type,ids:structuredClone(rule.ids)}
    : {type:rule?.type, count:rule?.count};
}
function checkDetach(s,n){
  const t=treeFor(s,n.treeId);
  if(!t.endId)return;
  check(t.endId!==n.id,'复习终点不能删除或移到其他树。');
  check(n.slot!==1||t.template==='legacy','总章节不能删除或移到其他树，请编辑树名。');
  check(!n.title||!nodeFor(s,t.endId).doneAt,'本树的复习终点已点亮，不能移出已完成的章节。');
}
function editReview(s,a,{now,newId}){
  const fresh=a.type==='review.add';
  const review=fresh?{id:newId(),treeId:a.treeId}:s.reviews.find(r=>r.id===a.id);
  check(review,'复习记录已不存在。');
  check(a.treeId===undefined||a.treeId===review.treeId,'复习记录的所属树不能更改。');
  const t=treeFor(s,review.treeId);
  check(t.endId,'请先添加复习终点。');
  const end=nodeFor(s,t.endId);
  if(a.type==='review.remove'){
    s.reviews=s.reviews.filter(r=>r!==review);
    if(!s.reviews.some(r=>r.treeId===t.id)){
      const reason=guard(end,s);
      check(!reason,'删除最后一条会撤销整树完成。'+reason);
      end.doneAt=null;
    }
  }else{
    if(!end.doneAt){
      const nodes=indexOf(s);
      const required=requirements(s,nodes,new Map(s.trees.map(t=>[t.id,t]))).get(end.id);
      check([...required].some(id=>nodes.get(id).treeId===t.id),'请先填写本树章节。');
      const missing=[...required].map(id=>nodes.get(id)).filter(n=>!n.doneAt);
      check(!missing.length,'还需完成'+missing.map(n=>'「'+displayName(s,n)+'」').join('、'));
      end.doneAt=now;
    }
    check(a.note===undefined||typeof a.note==='string','请检查复习备注。');
    Object.assign(review,{date:a.date,score:a.score??null,max:a.max??null,mastery:a.mastery,note:(a.note??'').trim()});
    if(fresh)s.reviews.push(review);
  }
  return end.id;
}
// One accepted command = one complete, validated state. Rejected commands cannot mutate the input.
function transition(current, a, {now, newId}) {
  const s = structuredClone(current);
  let focus = null;
  check(a && typeof a.type === 'string', '操作无效。');
  switch (a.type) {
    case 'prefs': {
      check(a.patch && typeof a.patch === 'object' && !Array.isArray(a.patch), '设置无效。');
      for (const [k,v] of Object.entries(a.patch)) {
        check(Object.hasOwn(s.prefs, k), '不支持这项设置。');
        s.prefs[k] = v;
      }
      break;
    }
    case 'tree.put': {
      const fresh=a.id==null;
      const t=fresh?{id:newId(),title:'',template:a.template,orientation:'normal',scale:1,x:0,y:0,demo:false}:treeFor(s,a.id);
      if(a.title!==undefined)renameTree(s,t,a.title);
      if(a.orientation!==undefined&&a.orientation!==t.orientation){
        t.orientation=a.orientation;
        for(const n of s.nodes)if(n.treeId===t.id){n.x=-n.x||0;n.y=-n.y||0}
      }
      for(const key of ['scale','x','y'])if(a[key]!==undefined)t[key]=a[key];
      if(fresh){
        check(['basic','empty'].includes(a.template),'请选择十球模板或空白树。');
        s.trees.push(t);
        plant(s,t,newId);
        if(a.weakness)exams.attach(s,a.weakness,t.id);
      }
      focus=t.id;break;
    }
    case 'tree.endpoint':
      focus=appendEndpoint(s,treeFor(s,a.id),a,newId);
      break;
    case 'review.add':
    case 'review.put':
    case 'review.remove':
      focus=editReview(s,a,{now,newId});
      break;
    case 'tree.move': {
      const t=treeFor(s,a.id);t.x=a.x;t.y=a.y;break;
    }
    case 'tree.remove': {
      const t=treeFor(s,a.id);
      const ids=new Set(s.nodes.filter(n=>n.treeId===t.id).map(n=>n.id));
      const child=s.nodes.find(n=>n.treeId!==t.id&&n.doneAt&&n.parents.some(p=>ids.has(p)));
      check(!child,`另一棵树上的「${child?.title}」已完成并依赖本树，不能删除。`);
      rewardReference(s,ids,t.id);
      s.reviews=s.reviews.filter(r=>r.treeId!==t.id);
      s.trees=s.trees.filter(v=>v.id!==t.id);prune(s,ids);break;
    }
    case 'tree.arrange': {
      const t=treeFor(s,a.id);
      const sign=t.orientation==='normal'?1:-1;
      for(const n of s.nodes)if(n.treeId===t.id&&n.slot!==null){
        const [x,y]=slotPoint(t,n.slot);n.x=sign*x||0;n.y=sign*y||0;
      }
      break;
    }
    case 'node.put': {
      const n = a.id == null ? {id:newId(),doneAt:null,demo:false,slot:null} : nodeFor(s,a.id);
      const t=treeFor(s,a.treeId??n.treeId??(s.trees.length===1?s.trees[0].id:null));
      const payload=fields(a);
      check(payload.title,'请填写章节名称。');
      if(t.endId&&(n.treeId!==t.id||!n.title))check(!nodeFor(s,t.endId).doneAt,'本树已完成。添加章节前请先撤销最后一次复习，或新建学习树。');
      if(n.treeId!==t.id) {
        if(n.treeId)checkDetach(s,n);
        n.treeId=t.id;n.slot=null;n.x=a.x;n.y=a.y;
      }
      if (a.id==null)s.nodes.push(n);
      if(n.slot===1&&t.template!=='legacy')renameTree(s,t,payload.title);
      Object.assign(n, payload, {parents:structuredClone(a.parents), demo:false});
      focus = n.id;
      break;
    }
    case 'node.move': {
      check(Array.isArray(a.points) && a.points.length && a.points.length <= s.nodes.length, '位置列表无效。');
      const nodes = indexOf(s);
      for (const p of a.points) {
        const n = nodes.get(p.id);
        check(n, '移动的章节不存在。');
        n.x = p.x; n.y = p.y;
      }
      break;
    }
    case 'edge.put':
      if (a.old) cutEdge(s, a.old.from, a.old.to,a.old.kind);
      addEdge(s, a.from, a.to,a.kind);
      break;
    case 'edge.remove': cutEdge(s,a.from,a.to,a.kind); break;
    case 'node.done': {
      const n = nodeFor(s,a.id);
      check(treeFor(s,n.treeId).endId!==n.id,'请通过复习与自测点亮终点。');
      check(n.title,'请先填写这个球的章节名。');
      check(!n.doneAt, '这个章节已经完成。');
      const missing = n.parents.map(p => nodeFor(s,p)).filter(p => !p.doneAt);
      check(!missing.length, '还需完成' + missing.map(n => '「'+displayName(s,n)+'」').join('、'));
      n.doneAt = now;
      break;
    }
    case 'node.undo':
    case 'node.remove': {
      const n = nodeFor(s,a.id);
      const reason = guard(n,s);
      check(!reason,reason);
      if (a.type === 'node.undo') {
        check(treeFor(s,n.treeId).endId!==n.id,'请在复习历史里删除最后一次记录，撤销终点的完成。');
        check(n.doneAt, '这个章节还未完成。');
        n.doneAt = null;
      } else {
        checkDetach(s,n);
        const r = s.rewards.find(r => r.rule.type === 'nodes' && r.rule.ids.includes(n.id));
        check(!r, `奖励「${r?.title}」指定了此章节，请先修改或删除这份奖励。`);
        prune(s,new Set([n.id]));
      }
      break;
    }
    case 'reward.put': {
      const r = a.id == null ? {id:newId(),claimedAt:null,redeemedAt:null,receipt:'',proof:[],demo:false}
        : rewardFor(s,a.id);
      const rule = copyRule(a.rule);
      if (r.claimedAt) {
        check(a.kind === r.kind && JSON.stringify(r.rule) === JSON.stringify(rule),
          '已领取的奖励会保留原有条件和类型。可以复制为新奖励，再调整规则。');
      }
      Object.assign(r, fields(a), {kind:a.kind, rule, demo:false});
      if (a.id == null) s.rewards.push(r);
      focus = r.id;
      break;
    }
    case 'reward.remove':
      rewardFor(s,a.id);
      s.rewards = s.rewards.filter(r => r.id !== a.id);
      break;
    case 'reward.claim': {
      const r = rewardFor(s,a.id);
      check(!r.claimedAt, '这份奖励已领取。');
      const completed = s.nodes.filter(n => n.doneAt).sort((a,b) => a.doneAt - b.doneAt);
      const nodes = indexOf(s);
      const owners = new Map(s.trees.map(t=>[t.id,t]));
      const status = rewardStatus(r,nodes,completed.length,s,owners);
      const describe=id=>r.rule.type==='trees'?owners.get(id).title:displayName(s,nodes.get(id));
      check(status.status === 'ready', status.missing.length
        ? '还需完成' + status.missing.map(id => '「'+describe(id)+'」').join('、')
        : r.rule.type==='exam'?`还需连续 ${status.total} 次达到 ${r.rule.score} 分。`:`还差 ${status.left} 个完成数。`);
      r.claimedAt = now;
      if(examRule(r.rule))r.proof=exams.progress(r.rule,s).proof;
      else if(r.rule.type==='trees')r.proof=r.rule.ids.map(id=>owners.get(id).endId);
      else r.proof = r.rule.type === 'nodes' ? [...r.rule.ids] : completed.slice(0,r.rule.count).map(n => n.id);
      break;
    }
    case 'reward.redeem':
    case 'reward.receipt': {
      const r = rewardFor(s,a.id);
      check(r.kind === 'real' && r.claimedAt, '请先领取现实奖励。');
      if (a.type === 'reward.redeem') {
        check(!r.redeemedAt, '已经兑现过了。');
        r.redeemedAt = Math.max(now,r.claimedAt);
      }
      check(typeof a.receipt === 'string', '请填写有效的记录。');
      r.receipt = a.receipt.trim();
      break;
    }
    case 'demo.clear': {
      const ids = new Set(s.nodes.filter(n => n.demo).map(n => n.id));
      const personal = s.nodes.find(n => !n.demo && n.parents.some(id => ids.has(id)));
      check(!personal, `「${personal?.title}」连接了示例章节，请先调整它的前置章节。`);
      const depends = s.rewards.find(r => !r.demo && !examRule(r.rule) && (r.proof.some(id => ids.has(id))
        || (r.rule.type === 'nodes' && r.rule.ids.some(id => ids.has(id)))));
      check(!depends, `「${depends?.title}」使用了示例章节，请先处理这份奖励。`);
      prune(s,ids);
      s.trees=s.trees.filter(t=>!t.demo||s.nodes.some(n=>n.treeId===t.id));
      s.rewards = s.rewards.filter(r => !r.demo);
      break;
    }
    default:
      if(!/^(?:goal|exam|weakness)\./.test(a.type))throw new RuleError('不支持的操作。');
      focus=exams.apply(s,a,{now,newId});
  }
  return {state:validate(s), focus};
}
module.exports = {SCHEMA, ICONS, LIMIT, RuleError, validate, blank, migrate, view, transition};
