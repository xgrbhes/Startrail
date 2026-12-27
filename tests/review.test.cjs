'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {blank,transition,view,validate,migrate,RuleError}=require('../src/core/engine.cjs');
const {pack,unpack}=require('../src/core/vault.cjs');
const roundtrip=state=>unpack(pack({rev:9,at:785,label:'复习与自测',state})).state;
function setup(initial=blank()) {
  let s=initial,seq=0,clock=802;
  const run=(type,data={})=>{
    const result=transition(s,{...data,type},{now:++clock,newId:()=> 'rev'+(++seq)});
    s=result.state;
    return result.focus;
  };
  return {
    run,
    get state(){return s},
    get ui(){return view(s)},
    tree:(title,template='basic')=>run('tree.put',{title,template}),
    node:(treeId,slot)=>view(s).nodes.find(n=>n.treeId===treeId&&n.slot===slot),
    done:n=>run('node.done',{id:n.id}),
    review:(treeId,fields={})=>run('review.add',{treeId,date:'2026-02-03',mastery:'good',...fields}),
    reward:ids=>run('reward.put',{title:'奖励',kind:'real',icon:'gift',note:'',rule:{type:'trees',ids}})
  };
}

test('endpoint mirrors root, honors all named branches only and rejects implicit cycles even across trees',()=>{
  const f=setup(),a=f.tree('几何'),b=f.tree('代数');
  const root=f.node(a,1),end=f.node(a,10),other=f.node(b,1),otherEnd=f.node(b,10),branch=f.node(a,2);
  assert.ok(end.isEnd);
  assert.equal(end.title,'几何复习与自测');
  assert.equal(f.ui.trees[0].endId,end.id);
  assert.deepEqual(end.missing,[root.id]);
  assert.throws(()=>f.run('node.put',{...end,title:'自定义'}),/复习终点/);
  assert.throws(()=>f.run('node.remove',{id:end.id}),/复习终点/);
  assert.throws(()=>f.run('node.put',{...root,treeId:b}),/总章节/);
  f.run('node.put',{...root,title:'长'.repeat(48)});
  assert.equal(f.node(a,10).title.length,53);
  f.run('tree.put',{id:a,title:'平面几何'});
  assert.equal(f.node(a,10).title,'平面几何复习与自测');
  f.run('node.put',{...branch,title:'圆',parents:[]});
  f.done(root);
  assert.deepEqual(f.node(a,10).missing,[branch.id]);
  assert.throws(()=>f.review(a),/圆/);
  assert.throws(()=>f.run('edge.put',{from:end.id,to:branch.id}),/循环/);
  f.run('edge.put',{from:end.id,to:other.id});
  assert.throws(()=>f.run('edge.put',{from:otherEnd.id,to:branch.id}),/循环/);
  f.done(branch);
  assert.equal(f.node(a,10).status,'ready');
  assert.throws(()=>f.done(end),/复习与自测/);
  assert.equal(f.review(a),end.id);
  assert.equal(f.node(b,1).status,'ready');
  assert.equal(f.ui.completed,3);
  assert.equal(f.ui.trees[0].doneAt,f.node(a,10).doneAt);
  assert.throws(()=>f.run('node.undo',{id:branch.id}),/复习终点/);
  assert.throws(()=>f.run('node.put',{...f.node(a,3),title:'三角形'}),/已完成/);
  assert.throws(()=>f.run('node.put',{...f.node(a,2),treeId:b}),/复习终点/);
  assert.throws(()=>f.run('node.undo',{id:end.id}),/复习历史/);
  f.done(other);
  assert.throws(()=>f.run('review.remove',{id:f.state.reviews[0].id}),/下游/);
  f.run('node.undo',{id:other.id});
  f.run('review.remove',{id:f.state.reviews[0].id});
  assert.equal(f.ui.trees[0].doneAt,null);
  assert.equal(f.node(b,1).status,'locked');
  f.run('node.undo',{id:branch.id});
  assert.equal(f.node(a,10).status,'locked');
});

test('multiple trees unlock a single reward exactly once. An empty tree may receive its endpoint later',()=>{
  const f=setup(),a=f.tree('数与式'),b=f.tree('函数','empty');
  assert.equal(f.ui.trees[1].endId,null);
  const rid=f.reward([a,b]);
  assert.throws(()=>f.reward([]),/至少/);
  assert.throws(()=>f.reward([a,a]),/重复/);
  assert.throws(()=>f.reward(['missing']),/学习树/);
  assert.throws(()=>f.run('tree.remove',{id:b}),/奖励/);
  f.done(f.node(a,1));
  f.done(f.node(b,1));
  assert.throws(()=>f.review(b),/添加复习终点/);
  f.review(a,{score:0,max:10});
  assert.deepEqual(f.ui.rewards[0].missing,[b]);
  assert.throws(()=>f.run('reward.claim',{id:rid}),/函数/);
  const end=f.run('tree.endpoint',{id:b});
  const last=f.ui.nodes.find(n=>n.id===end);
  assert.equal(last.slot,null);
  assert.equal(last.isEnd,true);
  assert.equal(last.status,'ready');
  assert.equal(f.node(b,10),undefined);
  assert.throws(()=>f.run('tree.endpoint',{id:b}),/已有/);
  f.review(b,{score:8.25,max:10});
  const first=f.ui.trees[1].doneAt;
  f.run('reward.claim',{id:rid});
  const proof=[f.ui.trees[0].endId,end];
  assert.deepEqual(f.ui.rewards[0].proof,proof);
  f.review(b,{score:9,max:10});
  const latest=f.ui.reviews.at(-1);
  f.run('review.put',{...latest,score:9.5,note:'  多看题目  '});
  assert.equal(f.ui.reviews.at(-1).score,9.5);
  assert.equal(f.ui.reviews.at(-1).note,'多看题目');
  assert.equal(f.ui.completed,4);
  assert.equal(f.ui.total,4);
  assert.equal(f.ui.trees[1].doneAt,first);
  assert.equal(f.ui.rewards[0].status,'claimed');
  assert.throws(()=>f.run('reward.claim',{id:rid}),/已领取/);
  f.run('review.remove',{id:latest.id});
  assert.throws(()=>f.run('review.remove',{id:f.ui.reviews.at(-1).id}),/已领取/);
  f.run('reward.redeem',{id:rid,receipt:'看电影'});
  f.run('tree.put',{id:b,title:'二次函数'});
  f.review(b);
  assert.equal(f.ui.rewards[0].status,'redeemed');
  assert.deepEqual(f.ui.rewards[0].proof,proof);
  assert.deepEqual(roundtrip(f.state),f.state);
  f.run('reward.remove',{id:rid});
  f.run('tree.remove',{id:b});
  assert.deepEqual(f.ui.reviews.map(r=>r.treeId),[a]);
});

test('manual endpoints do not consume a numbered slot or renumber existing chapters',()=>{
  const f=setup(),t=f.tree('练习','empty');
  const first=f.node(t,1);
  for(let i=2;i<=15;i++)f.run('node.put',{title:'练习'+i,treeId:t,x:0,y:i*100,parents:[first.id],note:'',icon:'book'});
  const members=structuredClone(f.state.nodes);
  const end=f.run('tree.endpoint',{id:t});
  const last=f.ui.nodes.find(n=>n.id===end);
  assert.deepEqual(f.state.nodes.slice(0,15),members);
  assert.equal(last.slot,null);
  assert.equal(last.title,'练习复习与自测');
  assert.equal(last.missing.length,15);
  f.run('tree.arrange',{id:t});
  assert.equal(f.state.nodes.at(-1).y,last.y);
  for(const n of members)f.done(n);
  f.review(t);
  assert.equal(f.ui.trees[0].doneAt,f.ui.nodes.at(-1).doneAt);
  assert.deepEqual(roundtrip(f.state),f.state);
});

test('an endpoint still requires a manually wired external dependency, unlike local unused slots',()=>{
  const f=setup(),a=f.tree('代数'),b=f.tree('数列');
  const end=f.node(a,10),other=f.node(b,1);
  f.done(f.node(a,1));
  f.run('edge.put',{from:other.id,to:end.id});
  assert.deepEqual(f.node(a,10).missing,[other.id]);
  assert.throws(()=>f.review(a),/数列/);
  f.done(other);
  f.review(a);
  assert.throws(()=>f.run('node.undo',{id:other.id}),/下游/);
});

test('invalid review cannot mark a tree done and invalid evidence is rejected on restore',()=>{
  const f=setup(),a=f.tree('语文');
  const rid=f.reward([a]);
  f.done(f.node(a,1));
  const before=structuredClone(f.state);
  for(const bad of [{date:'2026-02-29'},{date:'0000-01-01'},{date:'2026-01-01x'},
    {score:3},{max:5},{max:0,score:0},{score:-1,max:1},{score:100.1,max:100},
    {score:10.003,max:12},{score:Infinity,max:10},{max:100000,score:5},
    {mastery:'unknown'},{note:'长'.repeat(1201)}]) {
    assert.throws(()=>f.review(a,bad),RuleError);
    assert.deepEqual(f.state,before);
  }
  f.review(a,{date:'2028-02-29',score:9.99,max:10});
  f.run('reward.claim',{id:rid});
  for(const corrupt of [
    s=>s.reviews.pop(),s=>s.reviews.push({...s.reviews[0]}),s=>s.reviews[0].treeId='missing',
    s=>s.reviews[0].date='bad',s=>s.nodes[9].title='破坏',s=>s.trees[0].endId='missing',
    s=>s.rewards[0].proof=[s.nodes[0].id],s=>s.nodes[0].doneAt=null
  ]){
    const copy=structuredClone(f.state);
    corrupt(copy);
    assert.throws(()=>validate(copy),RuleError);
    assert.throws(()=>roundtrip(copy),RuleError);
  }
});

test('previous schemas retain named slot 10, positions and timestamps until explicit endpoint creation',()=>{
  const f=setup(),id=f.tree('树');
  f.done(f.node(id,1));
  const base=structuredClone(f.state);
  delete base.reviews;delete base.goals;delete base.trees[0].endId;
  base.nodes[9].title='旧的第十节';
  base.schema=3;
  const imported=migrate(base);
  assert.equal(imported.schema,4);
  assert.equal(imported.trees[0].endId,null);
  assert.deepEqual(imported.nodes,base.nodes);
  assert.deepEqual(imported,roundtrip(base));
  const second=setup(imported);
  const end=second.run('tree.endpoint',{id});
  assert.equal(second.ui.nodes.length,11);
  assert.equal(second.node(id,10).title,'旧的第十节');
  assert.ok(second.ui.nodes.find(n=>n.id===end).isEnd);
  assert.equal(base.schema,3);
  base.schema=2;
  delete base.trees[0].template;
  for(const n of base.nodes)if(!n.title)n.title='旧'+n.slot;
  const v2=roundtrip(base);
  assert.deepEqual(v2.nodes,base.nodes);
  assert.equal(v2.trees[0].template,'legacy');
  assert.equal(v2.trees[0].endId,null);
});
