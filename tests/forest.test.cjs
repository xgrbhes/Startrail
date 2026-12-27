'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {transition,blank,view,validate,migrate}=require('../src/core/engine.cjs');
const {Vault,pack,unpack}=require('../src/core/vault.cjs');
const {oldState}=require('./legacy.cjs');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
function scene(){
  let s=blank(),i=0;
  return {
    get s(){return s},
    get v(){return view(s)},
    apply(type,params){const r=transition(s,{type,...params},{now:Date.now(),newId:()=>'id'+(++i)});s=r.state;return r.focus},
    tree(title,orientation='normal',scale=1,template='basic'){return this.apply('tree.put',{title,orientation,scale,template,x:i*50,y:0})},
    nodes(id){return this.v.nodes.filter(n=>n.treeId===id)}
  }
}
test('a new workspace has no trees, goals, connections or rewards, even after a preference change',()=>{
  const g=scene();g.apply('prefs',{patch:{theme:'pixels'}});
  for(const key of ['trees','nodes','rewards','links','reviews','goals'])assert.deepEqual(g.s[key],[]);
  assert.equal(g.v.completed,0);
  assert.throws(()=>g.tree('','normal'),/树名/);
  const a=g.tree('空白','reverse',.6,'empty');assert.equal(g.nodes(a).length,1);
  assert.equal(g.nodes(a)[0].title,'空白');assert.equal(g.nodes(a)[0].slot,1);
  assert.equal(g.v.trees.length,1);
});
test('the reference layout uses 10 numbered circles, three columns and exactly nine essential branches',()=>{
  const g=scene();const a=g.tree('正'),b=g.tree('逆','reverse',.56);
  for(const t of [a,b]){
    const nodes=g.nodes(t);
    assert.deepEqual(nodes.map(n=>n.slot),[1,2,3,4,5,6,7,8,9,10]);
    assert.equal(nodes.flatMap(n=>n.parents).length,9);
    assert.equal(nodes.filter(n=>n.status==='ready').length,1);
    assert.equal(new Set(nodes.map(n=>n.x)).size,3);
    assert.ok(nodes.every(n=>!n.demo&&!n.doneAt));
  }
  for(const [i,n] of g.nodes(a).entries()){
    const m=g.nodes(b)[i];assert.equal(m.x+n.x,0);assert.equal(m.y+n.y,0);
    assert.equal(n.title,i===0?'正':i===9?'正复习与自测':'');
    assert.equal(m.title,i===0?'逆':i===9?'逆复习与自测':'');
    assert.notEqual(n.id,m.id);
    if(i>0&&i<9)assert.equal(n.status,'draft');
    if(i===9)assert.equal(n.status,'locked');
  }
  assert.equal(g.v.total,4);
  assert.equal(g.nodes(a)[0].y,324);assert.equal(g.nodes(a)[9].y,-324);
  assert.throws(()=>g.apply('node.done',{id:g.nodes(a)[1].id}),/填写/);
  assert.equal(g.v.rewards.length,0);
  assert.throws(()=>g.tree('正'),/同名/);
  assert.throws(()=>g.tree('过大','normal',2),/大小/);
});
test('whole tree transforms and node edits are independent; turning twice restores the original layout',()=>{
  const g=scene(), a=g.tree('A'), b=g.tree('B'), others=g.nodes(b);
  const [n]=g.nodes(a);
  g.apply('node.done',{id:n.id});g.apply('node.put',{...n,title:'第一章'});assert.equal(g.s.trees[0].title,'第一章');
  g.apply('node.move',{points:[{id:n.id,x:20,y:30}]});
  g.apply('tree.put',{id:a,orientation:'reverse',scale:.5,title:'新树'});
  g.apply('tree.move',{id:a,x:100,y:-200});
  assert.equal(g.nodes(a)[0].y,-30);
  assert.ok(g.nodes(a)[0].doneAt);
  g.apply('tree.put',{id:a,orientation:'normal'});
  assert.equal(g.nodes(a)[0].x,20);assert.equal(g.nodes(a)[0].title,'新树');
  g.apply('tree.arrange',{id:a});
  assert.equal(g.nodes(a)[0].y,324);
  assert.equal(g.nodes(a)[0].title,'新树');
  assert.deepEqual(g.nodes(b),others);
});
test('cross-tree prerequisites block cycles and undo, associations allow loops without changing unlock state',()=>{
  const g=scene(),a=g.tree('甲'),b=g.tree('乙','reverse',.7),[x]=g.nodes(a),[y]=g.nodes(b);
  const edge={from:x.id,to:y.id};
  g.apply('edge.put',edge);
  assert.equal(g.nodes(b)[0].status,'locked');
  assert.throws(()=>g.apply('edge.put',{from:y.id,to:x.id}),/循环/);
  g.apply('edge.put',{old:edge,...edge,kind:'link'});
  assert.equal(g.nodes(b)[0].status,'ready');
  assert.throws(()=>g.apply('edge.put',{from:y.id,to:x.id,kind:'link'}),/已经连接/);
  g.apply('edge.put',{from:g.nodes(a)[9].id,to:y.id,kind:'link'});
  g.apply('edge.put',{old:{...edge,kind:'link'},...edge});
  g.apply('node.done',{id:x.id});g.apply('node.done',{id:y.id});
  assert.throws(()=>g.apply('node.undo',{id:x.id}),/下游/);
  assert.throws(()=>g.apply('tree.remove',{id:a}),/另一棵树/);
  g.apply('node.undo',{id:y.id});g.apply('tree.remove',{id:a});
  assert.equal(g.v.links.length,0);assert.equal(g.nodes(b)[0].status,'ready');
});
test('deleting a tree cannot invalidate claimed rewards. Empty trees stay empty when the last node moves',()=>{
  const g=scene(),a=g.tree('A','normal',1,'empty'),b=g.tree('B','normal',1,'empty');
  for(const tree of [a,b])g.apply('node.remove',{id:g.nodes(tree)[0].id});
  const id=g.apply('node.put',{treeId:a,title:'起点',note:'',x:0,y:0,parents:[],icon:'gem'});
  g.apply('node.put',{...g.nodes(a)[0],treeId:b,x:-2,y:3});
  assert.equal(g.nodes(a).length,0);
  g.apply('node.done',{id});
  const r=g.apply('reward.put',{kind:'real',title:'奖励',icon:'gift',note:'',rule:{type:'count',count:1}});
  g.apply('reward.claim',{id:r});
  assert.throws(()=>g.apply('tree.remove',{id:b}),/奖励/);
  const bad=structuredClone(g.s);bad.nodes[0].treeId='missing';assert.throws(()=>validate(bad));
});
test('version 1 packages convert only when imported. Validation preserves old proof, times and edges',()=>{
  const old=oldState(400);
  old.rewards[0].rule.count=2;old.rewards[0].claimedAt=500;old.rewards[0].redeemedAt=600;
  old.rewards[0].proof=['words','start'];old.rewards[0].receipt='已领取';
  const v=unpack(pack({rev:3,at:602,label:'旧版',state:old})).state;
  assert.equal(old.schema,1);assert.equal(v.schema,4);assert.equal(v.trees.length,1);
  assert.deepEqual(v.rewards,old.rewards);assert.deepEqual(v.nodes.map(n=>n.parents),old.nodes.map(n=>n.parents));
  assert.equal(migrate({...old,nodes:[],rewards:[]}).trees.length,0);
  old.nodes[0].parents=['final'];assert.throws(()=>migrate(old),/循环/);
});
test('empty first launch, full roundtrip, lost primary, protected tree removal and restore',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'startrail-forest-'));
  const dir=path.join(root,'vault-v2');
  let v=new Vault(dir);
  const reopen=()=>{v.close();v=new Vault(dir);return v.open()};
  t.after(()=>{v.close();if(path.dirname(root)===os.tmpdir()&&path.basename(root).startsWith('startrail-forest-'))fs.rmSync(root,{recursive:true,force:true})});
  v.open();assert.deepEqual(v.record.state,blank());assert.equal(reopen().trees.length,0);
  const doIt=a=>v.apply(v.record.rev,a);
  const tree=doIt({type:'tree.put',title:'主树',template:'basic'}).focus;
  doIt({type:'tree.put',title:'分枝',template:'basic',orientation:'reverse',scale:.7,x:490,y:30});
  doIt({type:'tree.move',id:tree,x:23,y:5});
  doIt({type:'edge.put',kind:'link',from:v.record.state.nodes[0].id,to:v.record.state.nodes[11].id});
  const original=structuredClone(v.record.state);
  v.exportTo(path.join(root,'forest.startrail'));v.close();
  fs.writeFileSync(v.file,'intentional corruption');
  assert.ok(reopen().recovered);
  assert.deepEqual(v.record.state,original);
  doIt({type:'tree.remove',id:tree});assert.equal(reopen().trees.length,1);
  const safe=v.history().entries.find(e=>e.protected&&e.label==='删除生命之树前');
  v.restore(v.record.rev,v.readSnapshot(safe.name).state,'恢复快照');
  reopen();assert.deepEqual(v.record.state,original);
});

test('camera-independent placement keeps normal and reverse trees apart, with reversible scaled drags',async()=>{
  const {worldPoint,localPoint,frame,plantPosition,forestBounds,buildObstacles,wire}=await import('../src/ui/geometry.js');
  const g=scene(),groups=[];
  for(let i=0;i<24;i++){
    const scale=[1,.45,.6,1.8,.77,1.4][i%6];
    const pos=plantPosition(groups,scale);
    const id=g.tree('多树 '+i,i%2?'reverse':'normal',scale);
    g.apply('tree.move',{id,...pos});
    const t=g.s.trees.at(-1);
    const members=g.nodes(id).map(n=>{
      const world=worldPoint(t,n);
      assert.deepEqual(localPoint(t,world),{x:n.x,y:n.y});
      return {...n,...world,scale};
    });
    const box=frame(t,members);
    for(const {box:b} of groups)assert(box.right<=b.left||box.left>=b.right||box.bottom<=b.top||box.top>=b.bottom);
    groups.push({...t,members,box});
  }
  const all=groups.flatMap(g=>g.members);
  const region=forestBounds(groups);assert(region.width>0&&region.height>0);
  for(const pixel of [false,true]){
    const obstacles=buildObstacles(all,pixel);
    for(const t of groups){
      const path=wire(t.members[2],all.at(-1),pixel,obstacles);
      assert.match(path,/^M.+L/);assert.doesNotMatch(path,/NaN|Infinity/);
    }
  }
});

test('cross-tree links use exact IDs and names in prerequisites and claimed rewards',()=>{
  const g=scene(),t=g.tree('主树'),u=g.tree('分支','reverse');
  const [x]=g.nodes(t),[y]=g.nodes(u),z=g.nodes(u)[8];
  for(const tree of [t,u]){
    const chapter=g.nodes(tree)[1];
    g.apply('node.put',{...chapter,title:'同名章节'});
  }
  g.apply('node.put',{...z,title:'拓展'});
  g.apply('edge.put',{from:x.id,to:z.id});
  assert.throws(()=>g.apply('node.done',{id:z.id}),/分支.*主树/);
  const rid=g.apply('reward.put',{kind:'badge',title:'双树奖励',icon:'star',note:'',rule:{type:'nodes',ids:[x.id,y.id]}});
  g.apply('node.done',{id:x.id});
  assert.equal(g.nodes(u)[8].status,'locked');
  assert.deepEqual(g.v.rewards[0].missing,[y.id]);
  assert.throws(()=>g.apply('reward.claim',{id:rid}),/分支/);
  g.apply('node.done',{id:y.id});
  assert.equal(g.nodes(u)[8].status,'ready');
  g.apply('node.done',{id:z.id});g.apply('reward.claim',{id:rid});
  assert.match(g.nodes(t)[0].block,/分支 · 拓展/);
  assert.throws(()=>g.apply('node.undo',{id:x.id}),/已领取/);
  g.apply('node.undo',{id:z.id});
  assert.throws(()=>g.apply('tree.remove',{id:t}),/奖励/);
  assert.throws(()=>g.apply('tree.remove',{id:u}),/奖励/);
  g.apply('tree.put',{id:u,orientation:'normal',scale:1.8});
  assert.equal(g.v.rewards[0].status,'claimed');
  assert.deepEqual(g.v.rewards[0].proof,[x.id,y.id]);
});

test('a rejected edit leaves the original wire untouched. Manually deleted branches stay deleted after arranging',()=>{
  const g=scene(),a=g.tree('自由排布'),[root,second,third]=g.nodes(a);
  const before=structuredClone(g.s);
  const old={from:second.parents[0],to:second.id,kind:'prereq'};
  assert.throws(()=>g.apply('edge.put',{old,from:third.id,to:root.id}),/循环/);
  assert.deepEqual(g.s,before);
  g.apply('edge.remove',old);
  g.apply('node.remove',{id:third.id});
  g.apply('tree.arrange',{id:a});
  assert.equal(g.nodes(a).length,9);assert.deepEqual(g.nodes(a)[1].parents,[]);
  assert.equal(g.v.completed,0);
});
