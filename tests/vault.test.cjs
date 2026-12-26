'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const os=require('node:os');
const {DatabaseSync}=require('node:sqlite');
const {Vault,RecoveryRequired,readPackage,pack,unpack,AUTO,SAFETY,INSIDE}=require('../src/core/vault.cjs');
const {RuleError,blank}=require('../src/core/engine.cjs');

function setup(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'startrail-vault-'));
  const dir=path.join(root,'test 进度');
  const f={root,dir,reopen(){
    f.v?.close(); f.v=new Vault(dir); return f.v.open();
  }};
  fs.mkdirSync(path.join(dir,'snapshots'),{recursive:true});
  const initial=new Vault(dir);
  initial.rebuild(require('./legacy.cjs').sample(100),'测试样本');
  initial.close();
  f.reopen();
  f.apply=(type,options={})=>f.v.apply(f.v.record.rev,{type,...options});
  t.after(()=>{
    f.v.close();
    if(path.dirname(root)===os.tmpdir()&&path.basename(root).startsWith('startrail-vault-'))
      fs.rmSync(root,{recursive:true,force:true});
  });
  return f;
}
test('database, snapshot and self-contained export agree after restart, restore and undo restore',t=>{
  const f=setup(t),file=path.join(f.root,'备份.startrail');
  f.apply('node.done',{id:'read'});
  f.apply('reward.claim',{id:'treat'});
  f.apply('reward.redeem',{id:'treat',receipt:'草莓味，星期天'});
  f.apply('prefs',{patch:{theme:'pixels',muted:true,volume:12}});
  const expected=f.v.record;
  f.v.exportTo(file);
  assert.deepEqual(readPackage(file),expected);
  f.reopen();
  assert.deepEqual(f.v.record,expected);
  f.apply('demo.clear');
  assert.equal(f.v.current().nodes.length,0);
  f.v.restore(f.v.record.rev,readPackage(file).state,'导入备份');
  assert.deepEqual(f.v.record.state,expected.state);
  const safe=f.v.history().entries.find(e=>e.protected&&e.label==='导入备份前');
  assert.equal(safe.total,0);
  f.v.restore(f.v.record.rev,f.v.readSnapshot(safe.name).state,'恢复快照');
  assert.equal(f.reopen().nodes.length,0);
});
test('corrupt main file and newest snapshot recover the preceding valid version and retain the original file',t=>{
  const f=setup(t);
  f.apply('node.done',{id:'read'});
  f.apply('reward.claim',{id:'treat'});
  const saved=f.v.record;
  f.apply('reward.redeem',{id:'treat',receipt:'已经兑现'});
  f.v.close();
  fs.writeFileSync(f.v.file,Buffer.alloc(2688,0xff));
  fs.writeFileSync(path.join(f.v.backups,f.v.names()[0]),'damaged snapshot');
  const result=f.reopen();
  assert.match(result.recovered,/自动恢复/);
  assert.deepEqual(f.v.record.state,saved.state);
  assert.equal(result.rewards[0].status,'claimed');
  assert.equal(fs.readdirSync(f.dir).filter(x=>x.startsWith('damaged-')).length,1);
  assert.deepEqual(f.reopen().rewards[0].proof,['start','words','read']);
});
test('valid DB repairs a missing mirror and a corrupted mirror after restart',t=>{
  const f=setup(t);
  f.apply('prefs',{patch:{theme:'pixels'}});
  const file=path.join(f.v.backups,f.v.names()[0]);
  fs.unlinkSync(file);f.reopen();
  assert.equal(readPackage(file).state.prefs.theme,'pixels');
  fs.writeFileSync(file,'partial');
  assert.equal(f.reopen().recovered,'');
  assert.equal(readPackage(file).rev,2);
});
test('missing or truncated DB is recovered, never repopulated with sample data',t=>{
  const f=setup(t);
  f.apply('demo.clear');f.v.close();
  fs.unlinkSync(f.v.file);
  assert.equal(f.reopen().nodes.length,0);
  f.v.close();fs.writeFileSync(f.v.file,'');
  assert.equal(f.reopen().nodes.length,0);
});
test('a damaged latest SQL blob falls back to the matching external snapshot',t=>{
  const f=setup(t);f.apply('node.done',{id:'read'});f.v.close();
  const db=new DatabaseSync(f.v.file);
  db.exec("UPDATE versions SET data=x'FFFF' WHERE rev=2;"); db.close();
  const s=f.reopen();assert.equal(s.completed,3);assert.match(s.recovered,/第 2 版/);
});
test('unrecoverable files stay untouched until an explicit rebuild is chosen',t=>{
  const f=setup(t);f.v.close();
  fs.writeFileSync(f.v.file,'broken');
  for(const name of f.v.names())fs.writeFileSync(path.join(f.v.backups,name),'bad');
  assert.throws(f.reopen,RecoveryRequired);
  assert.equal(fs.readFileSync(f.v.file,'utf8'),'broken');
  f.v.rebuild(blank(),'新建');
  assert.equal(f.reopen().nodes.length,0);
});
test('failed SQL write and stale revision cannot change in-memory or durable progress',t=>{
  const f=setup(t);
  const before=f.v.record;
  assert.throws(()=>f.v.apply(0,{type:'demo.clear'}),/版本/);
  f.v.db.exec("CREATE TEMP TRIGGER simulate_disk BEFORE INSERT ON versions BEGIN SELECT RAISE(ABORT,'disk full');END;");
  assert.throws(()=>f.apply('node.done',{id:'grammar'}),/disk full/);
  assert.deepEqual(f.v.record,before);
  f.reopen();assert.deepEqual(f.v.record,before);
});
test('failed external copy warns after DB commit, destructive actions abort when protection is unavailable',t=>{
  const f=setup(t);
  f.v.writeCopy=()=>{throw new Error('no space')};
  const s=f.apply('node.done',{id:'grammar'});
  assert.match(s.warning,/主库已保存/);
  assert.throws(()=>f.apply('demo.clear'),/取消操作/);
  assert.equal(f.reopen().completed,3);
  assert.equal(f.v.history().entries[0].rev,2);
});
test('only bounded versions are kept. Untrusted names and invalid archives cannot be restored',t=>{
  const f=setup(t);
  for(let i=0;i<AUTO+5;i++)f.apply('prefs',{patch:{volume:i}});
  for(let i=0;i<SAFETY+1;i++)f.v.restore(f.v.record.rev,f.v.record.state,'恢复快照');
  const list=f.v.history().entries;
  assert.equal(list.filter(x=>!x.protected).length,AUTO);
  assert.equal(list.filter(x=>x.protected).length,SAFETY);
  assert.equal(f.v.db.prepare('SELECT COUNT(*) AS n FROM versions').get().n,INSIDE);
  assert.throws(()=>f.v.readSnapshot('../study.sqlite'),RuleError);
  assert.throws(()=>f.v.exportTo(path.join(f.v.backups,'maybe.startrail')),RuleError);
  const damaged=pack(f.v.record);
  damaged[damaged.length-1]^=0x8;
  assert.throws(()=>unpack(damaged),/校验失败/);
  assert.throws(()=>unpack(Buffer.from('not a package')),RuleError);
  const invalid=structuredClone(f.v.record);
  invalid.state.nodes[0].parents=['final'];
  assert.throws(()=>unpack(pack(invalid)),/循环/);
  assert.throws(()=>f.v.restore(f.v.record.rev,invalid.state,'恢复快照'),/循环/);
});

test('wrong SQLite schema, leftover partial file, then a forced interrupted transaction',t=>{
  const f=setup(t);
  f.apply('node.done',{id:'read'});f.v.close();
  fs.writeFileSync(path.join(f.v.backups,'auto-9999999999999999.startrail.tmp'),'partial');
  const bad=new DatabaseSync(f.v.file);
  bad.exec('ALTER TABLE versions RENAME COLUMN data TO damaged;');bad.close();
  assert.equal(f.reopen().completed,3);
  const expected=f.v.record;
  f.v.close();
  const {spawnSync}=require('node:child_process');
  const script="const d=new (require('node:sqlite').DatabaseSync)(process.argv[1]); d.exec('BEGIN IMMEDIATE;DELETE FROM versions;');process.exit(13);";
  const child=spawnSync(process.execPath,['-e',script,f.v.file],{windowsHide:true});
  assert.equal(child.status,13);
  assert.equal(f.reopen().completed,3);
  assert.deepEqual(f.v.record,expected);
});
