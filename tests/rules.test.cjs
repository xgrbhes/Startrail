'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {sample}=require('./legacy.cjs');
const {blank,transition,view,validate,RuleError}=require('../src/core/engine.cjs');
function scenario(start=sample(100)) {
  let index=0,time=110;
  return {
    get s(){return start},
    get v(){return view(start)},
    do(type,a={}) {
      const r=transition(start,{type,...a},{now:time++,newId:()=> 'id'+(++index)});
      start=r.state;return r.focus;
    },
    add(title,parents=[]){if(!start.trees.length){this.do('tree.put',{title:'测试',template:'empty'});this.do('node.remove',{id:start.nodes[0].id})}return this.do('node.put',{title,note:'',icon:'book',x:0,y:0,parents})},
    done(id){this.do('node.done',{id})},
    link(from,to){this.do('edge.put',{from,to})},
    status(id){return this.v.nodes.find(n=>n.id===id).status}
  };
}
test('a merge stays locked until every prerequisite is complete',()=>{
  const g=scenario(blank());
  const a=g.add('词汇'),b=g.add('语法'),c=g.add('阅读',[a,b]);
  assert.equal(g.status(c),'locked');
  g.done(a);
  assert.equal(g.status(c),'locked');
  assert.throws(()=>g.done(c),/语法/);
  g.done(b);
  assert.equal(g.status(c),'ready');
  g.done(c);
  assert.throws(()=>g.done(c),/已经完成/);
  assert.throws(()=>g.do('node.undo',{id:a}),/阅读/);
  assert.throws(()=>g.do('node.remove',{id:b}),/阅读/);
  g.do('node.undo',{id:c});g.do('node.undo',{id:a});
  assert.equal(g.status(c),'locked');
});
test('edge changes are atomic, reject duplicates, cycles, missing nodes, self links and locked parents',()=>{
  const g=scenario();
  const before=JSON.stringify(g.s);
  assert.throws(()=>g.link('start','words'),/已经连接/);
  assert.throws(()=>g.link('final','start'),/循环/);
  assert.throws(()=>g.link('read','read'),/自己/);
  assert.throws(()=>g.link('unknown','start'),RuleError);
  assert.throws(()=>g.link('grammar','words'),/已完成/);
  assert.throws(()=>g.do('edge.put',{old:{from:'start',to:'words'},from:'final',to:'words'}),/循环/);
  assert.equal(JSON.stringify(g.s),before);
  g.do('edge.put',{old:{from:'grammar',to:'write'},from:'start',to:'write'});
  g.do('edge.remove',{from:'read',to:'write'});
  assert.equal(g.status('write'),'ready');
});
test('count claim consumes no progress, freezes the first N contributors, and can be redeemed once',()=>{
  const g=scenario();
  assert.throws(()=>g.do('reward.claim',{id:'treat'}),/还差 1/);
  g.done('read');g.done('grammar');
  g.do('reward.claim',{id:'treat'});
  const r=g.s.rewards[0];
  assert.deepEqual(r.proof,['start','words','read']);
  assert.throws(()=>g.do('node.undo',{id:'read'}),/已领取/);
  g.do('node.undo',{id:'grammar'});
  assert.equal(g.v.completed,3);
  assert.throws(()=>g.do('reward.claim',{id:'treat'}),/已领取/);
  g.do('reward.redeem',{id:'treat',receipt:'草莓味'});
  assert.equal(g.v.rewards[0].status,'redeemed');
  assert.throws(()=>g.do('reward.redeem',{id:'treat',receipt:''}),/已经兑现/);
  g.do('reward.receipt',{id:'treat',receipt:'  草莓和巧克力  '});
  assert.equal(g.s.rewards[0].receipt,'草莓和巧克力');
  assert.equal(g.s.rewards[0].claimedAt,r.claimedAt);
  assert.throws(()=>g.do('node.remove',{id:'read'}),/已领取/);
});
test('specified list returns exact missing names, badge has no redemption, proof survives renaming',()=>{
  const g=scenario();
  const id=g.do('reward.put',{kind:'badge',title:'星星',icon:'star',note:'',rule:{type:'nodes',ids:['grammar','read']}});
  assert.throws(()=>g.do('reward.claim',{id}),/基础语法.*阅读理解/);
  g.done('read');
  assert.deepEqual(g.v.rewards.at(-1).missing,['grammar']);
  g.done('grammar');g.do('reward.claim',{id});
  g.do('reward.put',{...g.s.rewards.at(-1),title:'新名字'});
  assert.equal(g.v.rewards.at(-1).status,'claimed');
  assert.throws(()=>g.do('reward.redeem',{id,receipt:''}),/现实奖励/);
  assert.throws(()=>g.do('reward.put',{...g.s.rewards.at(-1),rule:{type:'count',count:1}}),/保留/);
  assert.throws(()=>g.do('node.undo',{id:'grammar'}),/新名字/);
  g.do('reward.remove',{id});
  g.do('node.undo',{id:'grammar'});
});
test('reward rule can switch before claiming. Deleting a prerequisite never silently lowers a reward',()=>{
  const g=scenario();
  assert.throws(()=>g.do('node.remove',{id:'final'}),/单元征服者/);
  g.do('reward.put',{...g.s.rewards[1],rule:{type:'count',count:8}});
  g.do('node.remove',{id:'final'});
  assert.equal(g.v.rewards[1].left,6);
  g.do('reward.put',{...g.s.rewards[1],rule:{type:'nodes',ids:['read']}});
  assert.equal(g.v.rewards[1].left,1);
  assert.throws(()=>g.do('reward.put',{...g.s.rewards[1],rule:{type:'nodes',ids:[]}}),/至少/);
  assert.throws(()=>g.do('reward.put',{...g.s.rewards[1],rule:{type:'count',count:1.2}}),/整数/);
});
test('demo cleanup preserves personal entries and preferences or fails without changes',()=>{
  const g=scenario();
  g.do('prefs',{patch:{muted:true,volume:0,theme:'pixels'}});
  const a=g.add('我的章节',['start']);
  assert.throws(()=>g.do('demo.clear'),/我的章节/);
  g.do('node.put',{...g.s.nodes.at(-1),parents:[]});
  g.do('demo.clear');
  assert.deepEqual(g.s.nodes.map(n=>n.id),[a]);
  assert.equal(g.s.rewards.length,0);
  assert.equal(g.s.prefs.theme,'pixels');
  assert.equal(g.s.prefs.muted,true);
});
test('reject invalid imported graphs, unknown keys and corrupt timestamps',()=>{
  for(const mutate of [
    s=>s.nodes[0].parents.push('read'),s=>s.nodes[0].x=Infinity,s=>s.nodes[0].title='',
    s=>s.nodes[0].id=s.nodes[1].id,s=>s.nodes[0].doneAt=null,s=>s.nodes[0].doneAt=-1,
    s=>s.nodes[0].injected=true,s=>s.rewards[0].claimedAt=234,s=>s.rewards[1].rule.ids=['x'],
    s=>s.prefs.theme='unknown',s=>s.nodes[0].icon='<svg>',s=>s.prefs.volume=-3
  ]){const s=sample(100);mutate(s);assert.throws(()=>validate(s),RuleError)}
});
test('deterministic 110-node DAG: unlock and roll back in reverse order, layout and coordinates remain valid',async()=>{
  const g=scenario(blank());
  const ids=[];
  for(let i=0;i<110;i++)ids.push(g.add('第 '+i+' 章',i<2?[]:[ids[i-1],ids[i-2]]));
  for(const id of ids)g.done(id);
  assert.equal(g.v.completed,110);
  const {arrange,freeSpot}=await import('../src/ui/geometry.js');
  const points=arrange(g.v.nodes);
  assert.equal(new Set(points.map(p=>p.x+','+p.y)).size,110);
  g.do('node.move',{points});
  const spot=freeSpot(g.v.nodes,[]);
  assert.ok(g.v.nodes.every(n=>Math.abs(spot.x-n.x)>177||Math.abs(spot.y-n.y)>133));
  for(const id of ids.reverse())g.do('node.undo',{id});
  assert.equal(g.v.completed,0);
});

test('a long edge bypasses the middle node in either theme without masking a shorter edge',async()=>{
  const {wire,buildObstacles}=await import('../src/ui/geometry.js');
  const nodes=['a','b','c'].map((id,i)=>({id,title:id,x:0,y:i*170}));
  const obstacles=buildObstacles(nodes);
  for(const pixel of [false,true]){
    const bypass=wire(nodes[0],nodes[2],pixel,obstacles);
    const short=wire(nodes[0],nodes[1],pixel,obstacles);
    assert.match(bypass,/105/);assert.doesNotMatch(short,/105/);
  }
});
test('an empty vault allows a future count target, badge and real reward with independently selected icons',()=>{
  const g=scenario(blank());
  const future=g.do('reward.put',{kind:'real',title:'电影',note:'',icon:'ticket',rule:{type:'count',count:12}});
  assert.equal(g.v.rewards[0].left,12);
  assert.throws(()=>g.do('reward.claim',{id:future}),/12/);
  const id=g.add('起点');
  g.do('reward.put',{kind:'badge',title:'起步',note:'',icon:'flag',rule:{type:'nodes',ids:[id]}});
  g.done(id);assert.deepEqual(g.v.rewards.map(r=>r.status),['locked','ready']);
  const snapshot=structuredClone(g.s);
  g.do('prefs',{patch:{theme:'pixels'}});g.do('prefs',{patch:{theme:'cosmos'}});
  assert.deepEqual(g.s,snapshot);
});
