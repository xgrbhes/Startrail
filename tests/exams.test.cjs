'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os'),fs=require('node:fs');
const {blank,transition,view,validate,RuleError}=require('../src/core/engine.cjs');
const {Vault,pack,unpack,readPackage}=require('../src/core/vault.cjs');

const goal={title:'数学目标',target:108,max:120,date:'2027-06-21',note:'稳住计算'};
const mock={title:'一模',score:90,max:100,date:'2027-04-01',formal:false,note:'总结错因',
  subjects:[{title:'代数',score:65,max:70},{title:'几何',score:25,max:30}]};
const reward=(goalId,streak=1)=>({title:'周末看电影',kind:'real',icon:'ticket',note:'',
  rule:{type:'exam',goalId,score:108,streak}});
function workspace(){
  let state=blank(),seq=0,time=1000;
  const run=(type,payload)=>{
    const r=transition(state,{...payload,type},{now:time++,newId:()=> 'id'+(++seq)});
    state=r.state;
    return r.focus;
  };
  const goalId=run('goal.put',goal);
  return {
    get state(){return state},
    get ui(){return view(state)},
    run,goalId,
    exam:(fields={})=>run('exam.put',{goalId,...mock,...fields}),
    weakness:(examId,fields={})=>run('weakness.put',{goalId,examId,title:'相似三角形',...fields})
  };
}

test('exam trees track multiple study trees with an optional reference mark and no completion state',()=>{
  const w=workspace(),{run,goalId}=w;
  const treeIds=['数学','英语'].map(title=>run('tree.put',{title,template:'basic'}));
  run('goal.put',{...goal,id:goalId,target:null,treeIds});
  assert.throws(()=>run('tree.remove',{id:treeIds[1]}),/解除/);
  w.exam();w.exam({formal:true,score:100});
  assert.equal(w.ui.goals[0].target,null);
  assert.equal(w.ui.goals[0].max,120);
  assert.equal(w.ui.goals[0].mode,undefined);
  assert.equal(w.ui.goals[0].doneAt,undefined);
  run('goal.put',{...goal,id:goalId});
  assert.deepEqual(w.ui.goals[0].treeIds,treeIds);
  assert.equal(w.ui.goals[0].target,108);
  assert.equal(w.ui.goals[0].doneAt,undefined);
  assert.throws(()=>run('goal.done',{id:goalId}),RuleError);
  assert.throws(()=>run('goal.undo',{id:goalId}),RuleError);
  run('goal.put',{...goal,id:goalId,treeIds:[]});
  run('tree.remove',{id:treeIds[1]});
});

test('exam rewards use their own thresholds, regardless of reference mark and formal or mock status',()=>{
  const w=workspace(),{goalId,run}=w;
  run('goal.put',{...goal,id:goalId,target:null});
  const rid=run('reward.put',reward(goalId));
  const id=w.exam({score:90.01});
  assert.equal(w.ui.rewards[0].status,'ready');
  assert.deepEqual(w.ui.rewards[0].proof,[]);
  assert.equal(w.ui.completed,0);
  assert.equal(w.ui.total,0);
  const formal={title:'正式考试',date:'2027-06-21',formal:true,subjects:[]};
  const fid=w.exam({...formal,score:89.99});
  w.exam({...formal,id:fid,score:90});
  run('reward.claim',{id:rid});
  assert.deepEqual(w.ui.rewards[0].proof,[id]);
  w.exam({...formal,id:fid,score:91.55});
  run('goal.put',{...goal,id:goalId,title:'数学期末',target:115});
  assert.equal(w.ui.goals[0].doneAt,undefined);
  assert.equal(w.ui.rewards[0].status,'claimed');
  run('exam.remove',{goalId,id:fid});
  assert.deepEqual(w.ui.goals[0].exams.map(e=>e.id),[id]);
});

test('multiple independent rewards attach to a single exam, even at zero marks, without freezing its score',()=>{
  const w=workspace(),{goalId,run}=w;
  const examId=w.exam({score:0,subjects:[]}),other=w.exam({title:'二模'});
  const rule={type:'record',goalId,examId};
  const gift={title:'看电影',kind:'real',icon:'ticket',note:'',rule};
  const rid=run('reward.put',gift);
  const badge=run('reward.put',{...gift,title:'第一场',kind:'badge',icon:'star'});
  assert.deepEqual(w.ui.rewards.map(r=>r.status),['ready','ready']);
  assert.deepEqual(w.ui.rewards[0].rule,rule);
  assert.deepEqual(w.ui.rewards[0].proof,[]);
  assert.throws(()=>run('exam.remove',{goalId,id:examId}),/奖励/);
  assert.throws(()=>run('goal.remove',{id:goalId}),/奖励/);
  run('reward.claim',{id:rid});
  assert.deepEqual(w.ui.rewards[0].proof,[examId]);
  assert.deepEqual(w.ui.rewards.map(r=>r.status),['claimed','ready']);
  assert.throws(()=>run('reward.claim',{id:rid}),/已领取/);
  run('reward.redeem',{id:rid,receipt:'已兑现'});
  run('reward.claim',{id:badge});
  w.exam({id:examId,score:5.75,max:10,subjects:[],date:'2027-05-03'});
  assert.deepEqual(w.ui.rewards.map(r=>r.status),['redeemed','claimed']);
  assert.deepEqual(w.ui.rewards.map(r=>r.proof),[[examId],[examId]]);
  assert.equal(w.ui.completed,0);
  run('reward.put',{...gift,id:rid,title:'周末电影'});
  assert.throws(()=>run('reward.put',{...gift,id:rid,rule:{...rule,examId:other}}),/保留/);
  const another=run('goal.put',{title:'物理'});
  assert.throws(()=>run('reward.put',{...gift,rule:{...rule,goalId:another}}),RuleError);
  assert.throws(()=>run('reward.put',{...gift,rule:{...rule,examId:'missing'}}),RuleError);
  for(const proof of [[],[other],[examId,other]]){
    const bad=structuredClone(w.state);
    bad.rewards[0].proof=proof;
    assert.throws(()=>validate(bad),RuleError);
  }
  run('reward.remove',{id:rid});
  assert.throws(()=>run('exam.remove',{goalId,id:examId}),/奖励/);
  assert.throws(()=>run('goal.remove',{id:goalId}),/奖励/);
  run('reward.remove',{id:badge});
  run('exam.remove',{goalId,id:examId});
  run('goal.remove',{id:goalId});
  assert.deepEqual(w.ui.goals.map(g=>g.id),[another]);
});

test('the first qualifying streak uses date order and normalized scores. Claims freeze their original evidence',()=>{
  const w=workspace(),{goalId,run}=w;
  const rid=run('reward.put',reward(goalId,2));
  const early=w.exam({date:'2027-01-01'});
  const last=w.exam({date:'2027-03-01',score:135,max:150});
  assert.equal(w.ui.rewards[0].status,'ready');
  const miss=w.exam({date:'2027-02-01',score:89.99});
  assert.equal(w.ui.rewards[0].status,'locked');
  assert.equal(w.ui.rewards[0].have,1);
  assert.throws(()=>run('reward.claim',{id:rid}),/连续/);
  const other=run('goal.put',{...goal,title:'物理'});
  run('exam.put',{goalId:other,...mock,date:'2027-04-02'});
  assert.equal(w.ui.rewards[0].status,'locked');
  const later=w.exam({date:'2027-05-01',max:120,score:108});
  assert.deepEqual(w.ui.goals[0].exams.map(e=>e.id),[early,miss,last,later]);
  run('reward.claim',{id:rid});
  assert.deepEqual(w.ui.rewards[0].proof,[last,later]);
  w.exam({date:'2027-04-02',score:70});
  assert.equal(w.ui.rewards[0].status,'claimed');
  assert.equal(w.ui.rewards[0].have,2);
  assert.deepEqual(w.ui.rewards[0].proof,[last,later]);
  assert.throws(()=>run('reward.claim',{id:rid}),/已领取/);
  assert.throws(()=>run('exam.remove',{id:last,goalId}),/奖励/);
  const supplied={id:last,date:'2027-03-01',score:135,max:150};
  for(const p of [{score:136},{max:151},{date:'2027-01-02'}])assert.throws(()=>w.exam({...supplied,...p}),/奖励/);
  w.exam({...supplied,note:'解题顺序调整'});
  assert.throws(()=>run('goal.put',{...goal,id:goalId,max:150}),/奖励/);
  assert.throws(()=>run('goal.remove',{id:goalId}),/奖励/);
  run('reward.redeem',{id:rid,receipt:'已看电影'});
  assert.equal(w.ui.rewards[0].status,'redeemed');
  run('reward.remove',{id:rid});
  run('goal.remove',{id:goalId});
  assert.deepEqual(w.ui.goals.map(g=>g.id),[other]);
});

test('a weakness can be handled manually, attached when planting or linked to an existing tree. Tree completion drives resolution',()=>{
  const w=workspace(),{goalId,run}=w;
  const examId=w.exam(),id=w.weakness(examId);
  const ref={goalId,examId,id};
  const weak=()=>w.ui.goals[0].exams[0].weaknesses[0];
  assert.equal(weak().resolved,false);
  w.weakness(examId,{id,done:true});
  assert.equal(weak().resolved,true);
  const t=run('tree.put',{title:'图形相似',template:'basic',weakness:ref});
  assert.equal(weak().treeId,t);
  assert.equal(weak().done,false);
  assert.equal(weak().resolved,false);
  const before=structuredClone(w.state);
  assert.throws(()=>run('tree.put',{title:'重复创建',template:'empty',weakness:ref}),/关联/);
  assert.deepEqual(w.state,before);
  assert.throws(()=>run('tree.remove',{id:t}),/薄弱点/);
  run('node.done',{id:w.ui.nodes[0].id});
  assert.equal(weak().resolved,false);
  const review={treeId:t,date:'2027-04-09',mastery:'great',score:8,max:10};
  run('review.add',review);
  assert.equal(weak().resolved,true);
  run('review.remove',{id:w.ui.reviews.at(-1).id});
  assert.equal(weak().resolved,false);
  run('review.add',review);
  const alt=run('tree.put',{title:'几何推理',template:'empty'});
  w.weakness(examId,{id,treeId:alt});
  assert.equal(weak().resolved,false);
  w.weakness(examId,{id,treeId:t});
  assert.equal(weak().resolved,true);
  w.exam({id:examId,title:'第一次模拟',note:'再复习一次'});
  assert.equal(weak().resolved,true);
  run('weakness.remove',ref);
  assert.equal(weak(),undefined);
  assert.equal(w.ui.trees.length,2);
  run('tree.remove',{id:t});
  assert.equal(w.ui.reviews.length,0);
});

test('invalid exam edits fail atomically. Corrupt scores, reference marks, tree links and reward evidence cannot be restored',()=>{
  const w=workspace(),{goalId,run}=w;
  const rid=run('reward.put',reward(goalId,2));
  const first=w.exam({formal:true});
  w.weakness(first);
  w.exam({date:'2027-05-01'});
  const failed=w.exam({date:'2027-05-02',score:89});
  run('reward.claim',{id:rid});
  const before=structuredClone(w.state);
  for(const props of [{date:'2027-02-29'},{date:'27-01-01'},{score:100.01},{score:1.001},{score:NaN},{score:-1},{max:0},{max:10000.1},
    {title:' '},{title:'名'.repeat(49)},{note:'错'.repeat(1201)},{subjects:[mock.subjects[0],mock.subjects[0]]},{formal:'true'}]){
    assert.throws(()=>w.exam(props),RuleError);
  }
  for(const bad of [{streak:1.1},{streak:101},{streak:0},{goalId:'bad'},{score:0},{score:121}]) {
    const data=reward(goalId);
    Object.assign(data.rule,bad);
    assert.throws(()=>run('reward.put',data),RuleError);
  }
  assert.throws(()=>run('goal.put',goal),RuleError);
  assert.throws(()=>w.weakness(first,{treeId:'missing'}),RuleError);
  assert.deepEqual(w.state,before);
  for(const edit of [
    (g,e)=>g.target=g.max+1,(g,e)=>g.doneAt=4,(g,e)=>g.mode='any',(g,e)=>e.score=-1,(g,e)=>g.id=e.id,
    (g,e)=>e.subjects[0].max=0,(g,e)=>e.subjects[0].score=1000,
    (g,e)=>e.weaknesses[0].treeId='gone',(g,e)=>e.weaknesses[0].done=1,(g,e)=>e.extra=true,
    (g,e,r)=>r.proof=[first,first],(g,e,r)=>r.proof=[first,failed],(g,e,r)=>r.proof=['unknown',first],
    (g,e,r)=>r.rule.goalId='missing',(g,e,r)=>r.rule.score=140
  ]){
    const copy=structuredClone(w.state),g=copy.goals[0];
    edit(g,g.exams[0],copy.rewards[0]);
    assert.throws(()=>validate(copy),RuleError);
    assert.throws(()=>unpack(pack({state:copy,rev:10,at:20,label:'考试'})),RuleError);
  }
});

test('SQLite restart, protected snapshot, single-file backup and fallback all preserve linked study and exam records',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'startrail-exams-'));
  const dir=path.join(root,'data'),file=path.join(root,'考试备份.startrail');
  let v=new Vault(dir);
  t.after(()=>{
    v.close();
    if(path.dirname(root)===os.tmpdir()&&path.basename(root).startsWith('startrail-exams-'))
      fs.rmSync(root,{recursive:true,force:true});
  });
  const restart=()=>{v.close();v=new Vault(dir);return v.open()};
  const run=(type,payload)=>v.apply(v.record.rev,{...payload,type}).focus;
  v.open();
  const goalId=run('goal.put',goal);
  const examId=run('exam.put',{goalId,...mock,formal:true});
  const id=run('weakness.put',{goalId,examId,title:'代数推理'});
  const treeId=run('tree.put',{template:'basic',title:'分式',weakness:{goalId,examId,id}});
  run('node.done',{id:v.current().nodes[0].id});
  run('review.add',{treeId,date:'2027-04-05',score:10,max:10,mastery:'great'});
  const rid=run('reward.put',reward(goalId));
  run('reward.claim',{id:rid});
  const linked=run('reward.put',{...reward(goalId),title:'单场徽章',kind:'badge',rule:{type:'record',goalId,examId}});
  run('reward.claim',{id:linked});
  const saved=structuredClone(v.record.state);
  v.exportTo(file);
  assert.deepEqual(readPackage(file).state,saved);
  assert.equal(restart().goals[0].exams[0].weaknesses[0].resolved,true);
  assert.deepEqual(v.record.state,saved);
  run('weakness.remove',{goalId,examId,id});
  const latest=v.history().entries.find(entry=>entry.protected);
  assert.deepEqual(v.readSnapshot(latest.name).state,saved);
  v.restore(v.record.rev,readPackage(file).state,'导入考试与复习');
  v.close();
  fs.writeFileSync(v.file,'damaged');
  const recovered=restart();
  assert.match(recovered.recovered,/恢复/);
  assert.deepEqual(v.record.state,saved);
  assert.equal(recovered.rewards[0].status,'claimed');
  assert.deepEqual(recovered.rewards[1].proof,[examId]);
  assert.equal(recovered.goals[0].exams[0].weaknesses[0].resolved,true);
});
