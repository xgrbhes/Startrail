'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { DatabaseSync } = require('node:sqlite');
const { validate, transition, view, blank, migrate, RuleError } = require('./engine.cjs');

const MAGIC = Buffer.from('STARTRAIL\x01\n');
const MAX = 32 * 1024 * 1024;
const AUTO = 30, SAFETY = 10, INSIDE = 12;
const pattern = /^(auto|safe)-(\d{16})\.startrail$/;
const digest = bytes => crypto.createHash('sha256').update(bytes).digest();
const pad = n => String(n).padStart(16,'0');
const snapshotName = (kind, revision) => kind + '-' + pad(revision) + '.startrail';
const actionNames = {
  'tree.endpoint':'添加复习与自测','review.add':'记录复习与自测','review.put':'编辑复习记录','review.remove':'删除复习记录',
  'goal.put':'保存考试树','goal.remove':'删除考试树',
  'exam.put':'保存考试成绩','exam.remove':'删除考试记录','weakness.put':'更新薄弱点','weakness.remove':'删除薄弱点',
  'tree.put':'保存生命之树','tree.move':'移动生命之树','tree.arrange':'还原模板排布','tree.remove':'删除生命之树',
  'node.put':'保存章节','node.move':'调整布局','node.done':'完成章节','node.undo':'撤销完成',
  'node.remove':'删除章节','edge.put':'设置连线','edge.remove':'删除连线',
  'reward.put':'保存奖励','reward.remove':'删除奖励','reward.claim':'领取奖励',
  'reward.redeem':'兑现奖励','reward.receipt':'更新兑换记录','demo.clear':'清空示例','prefs':'更改偏好'
};
const destructive = new Set(['node.remove','reward.remove','demo.clear','edge.remove','tree.remove','tree.arrange',
  'review.remove','goal.remove','exam.remove','weakness.remove']);
function caption(action, prefs) {
  if (action.type==='node.move' && action.points?.length>1) return '自动整理布局';
  if (action.type==='edge.put' && action.kind==='link') return '设置关联线';
  if (action.type==='edge.put' && action.old) return '修改连线';
  if (action.type!=='prefs') return actionNames[action.type];
  const p=action.patch;
  if ('theme' in p) return prefs.theme==='cosmos'?'切换到生命树':'切换到像素树';
  if ('reduceMotion' in p) return prefs.reduceMotion?'减少动画':'开启动画';
  return prefs.muted?'关闭声音':'音量 '+prefs.volume+'%';
}
class RecoveryRequired extends Error {}
function pack(record) {
  const raw = Buffer.from(JSON.stringify(record));
  if (raw.length > MAX) throw new RuleError('存档过大，未覆盖原数据。请缩短备注或精简章节。');
  const body = zlib.gzipSync(raw, {level: 3});
  return Buffer.concat([MAGIC,digest(body),body]);
}
function unpack(bytes) {
  const buf = Buffer.from(bytes);
  const offset = MAGIC.length + 32;
  if (buf.length > MAX + 65536 || buf.length <= offset || !buf.subarray(0,MAGIC.length).equals(MAGIC)) {
    throw new RuleError('文件格式不符，请选择星阶导出的 .startrail 备份包。');
  }
  const body = buf.subarray(offset);
  if (!digest(body).equals(buf.subarray(MAGIC.length,offset))) throw new RuleError('备份校验失败，文件可能已损坏。');
  let record;
  try { record = JSON.parse(zlib.gunzipSync(body,{maxOutputLength:MAX}).toString('utf8')); }
  catch { throw new RuleError('无法解压备份，原有数据未变动。'); }
  if (!record || !Number.isSafeInteger(record.rev) || record.rev < 1 || record.rev > 9e15 ||
    !Number.isSafeInteger(record.at) || record.at < 1 || record.at > 8640000000000000 ||
    typeof record.label !== 'string' || record.label.length > 128) throw new RuleError('备份信息不完整。');
  record.state=migrate(record.state);
  return {rev:record.rev, at:record.at, label:record.label, state:record.state};
}
function readPackage(file) {
  const stats = fs.lstatSync(file);
  if (!stats.isFile() || stats.size > MAX + 65536) throw new RuleError('请选择不超过 32 MB 的星阶备份包。');
  return unpack(fs.readFileSync(file));
}
// Complete and verify a temporary sibling before replacing the target. A crashed write leaves
// only a .tmp, which is never accepted as a snapshot.
function atomicWrite(file, bytes) {
  const tmp = file + '.' + crypto.randomUUID() + '.tmp';
  const fd = fs.openSync(tmp,'wx',0o600);
  try {
    try { fs.writeFileSync(fd,bytes); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    if (!fs.readFileSync(tmp).equals(bytes)) throw new Error('写入校验失败。');
    fs.renameSync(tmp,file);
  } finally {
    try { fs.unlinkSync(tmp); } catch (err) { if (err.code !== 'ENOENT') throw err; }
  }
}
function summary(record) {
  const named=record.state.nodes.filter(n=>n.title);
  return {rev:record.rev, at:record.at, label:record.label, trees:record.state.trees.length, total:named.length,
    goals:record.state.goals.length,exams:record.state.goals.reduce((count,g)=>count+g.exams.length,0),
    reviews:record.state.reviews.length,
    completed:record.state.nodes.filter(n => n.doneAt).length, rewards:record.state.rewards.length,
    claimed:record.state.rewards.filter(r => r.claimedAt).length,
    titles:named.slice(0,4).map(n => n.title)};
}
function isCorruption(error) {
  return error instanceof RecoveryRequired || (error.code === 'ERR_SQLITE_ERROR' &&
    ([11,26].includes(error.errcode & 255) || /malformed|not a database|corrupt/i.test(error.message)));
}
class Vault {
  constructor(dir, clock = Date.now) {
    this.dir = dir;
    this.clock = clock;
    this.file = path.join(dir,'study.sqlite');
    this.backups = path.join(dir,'snapshots');
    this.marker = path.join(dir,'initialized');
    this.db = null;
    this.record = null;
    this.warning = '';
    this.recovered = '';
    this.maximum = 0;
  }
  names() {
    return fs.readdirSync(this.backups).filter(n => pattern.test(n))
      .sort((a,b) => Number(b.slice(5,21)) - Number(a.slice(5,21)) || a.localeCompare(b));
  }
  readSnapshot(name) {
    if (typeof name !== 'string' || !pattern.test(name)) throw new RuleError('快照编号无效。');
    const record = readPackage(path.join(this.backups,name));
    if (record.rev !== Number(name.slice(5,21))) throw new RuleError('快照编号不匹配。');
    return record;
  }
  connect(fresh) {
    this.db = new DatabaseSync(this.file);
    this.db.exec('PRAGMA busy_timeout = 4000; PRAGMA trusted_schema=OFF;');
    const result = this.db.prepare('PRAGMA integrity_check(1)').get();
    if (result.integrity_check !== 'ok') throw new RecoveryRequired('数据库完整性检查失败。');
    this.db.exec('PRAGMA journal_mode=DELETE; PRAGMA synchronous=EXTRA;');
    if (fresh) {
      this.db.exec('CREATE TABLE versions(rev INTEGER PRIMARY KEY, data BLOB NOT NULL) STRICT;');
    } else {
      const schema = this.db.prepare("SELECT type FROM sqlite_schema WHERE name='versions'").get();
      if (!schema || schema.type !== 'table') throw new RecoveryRequired('未找到原有记录。');
      const columns = this.db.prepare('PRAGMA table_info(versions)').all();
      if (!columns.some(c=>c.name==='rev'&&c.pk===1&&c.type==='INTEGER') || !columns.some(c=>c.name==='data'&&c.type==='BLOB'))
        throw new RecoveryRequired('数据库字段损坏。');
    }
  }
  close() {
    if (this.db) this.db.close();
    this.db = null;
  }
  isolate() {
    this.close();
    const dir = path.join(this.dir,'damaged-' + this.clock() + '-' + crypto.randomUUID().slice(0,8));
    fs.mkdirSync(dir,{recursive:true});
    for (const suffix of ['','-journal','-wal','-shm']) {
      const name = this.file + suffix;
      if (fs.existsSync(name)) fs.renameSync(name,path.join(dir,path.basename(name)));
    }
  }
  open() {
    fs.mkdirSync(this.backups,{recursive:true});
    const exists = fs.existsSync(this.file);
    const fresh = !exists && !fs.existsSync(this.marker) && !this.names().length;
    if (fresh) {
      this.connect(true);
      return this.commit(blank(), '空白画布');
    }
    let best = null, healthy = false;
    if (exists) {
      try {
        this.connect(false);
        const rows = this.db.prepare('SELECT rev, data FROM versions ORDER BY rev DESC LIMIT ?').all(INSIDE);
        if (rows.length && Number.isSafeInteger(rows[0].rev) && rows[0].rev <= 9e15) this.maximum = Math.max(0,rows[0].rev);
        for (const row of rows) {
          try {
            const record = unpack(row.data);
            if (record.rev !== row.rev) continue;
            best = record;
            healthy = row.rev === rows[0].rev;
            break;
          } catch { /* skip damaged revisions */ }
        }
      } catch (error) {
        this.close();
        if (!isCorruption(error)) throw error; // Never move a locked or inaccessible database.
      }
    }
    if (healthy) {
      this.record = best;
      const latest = snapshotName('auto',best.rev);
      try {
        const copy = this.readSnapshot(latest);
        if (JSON.stringify(copy) !== JSON.stringify(best)) throw new Error('快照与主库不一致。');
      } catch { this.mirror(best); }
      return this.current();
    }
    for (const name of this.names()) {
      try {
        const candidate = this.readSnapshot(name);
        if (!best || candidate.rev > best.rev) best = candidate;
        break;
      } catch { /* keep looking until one validates */ }
    }
    this.close();
    if (!best) throw new RecoveryRequired('找不到可用的本地存档。原文件已保留，请导入备份或新建空白学习树。');
    this.maximum = Math.max(this.maximum,best.rev);
    this.recovered = `主库异常。已自动恢复第 ${best.rev} 版（${new Date(best.at).toLocaleString('zh-CN')}），原文件已隔离保留。`;
    return this.rebuild(best.state, '自动恢复');
  }
  rebuild(state,label) {
    validate(state);
    if (fs.existsSync(this.file) || ['-journal','-wal','-shm'].some(s => fs.existsSync(this.file+s))) this.isolate();
    this.connect(true);
    return this.commit(state,label);
  }
  writeCopy(record, kind) {
    const file = path.join(this.backups,snapshotName(kind,record.rev));
    atomicWrite(file,pack(record));
    const limit = kind === 'safe' ? SAFETY : AUTO;
    const names = this.names().filter(n => n.startsWith(kind+'-'));
    for (const name of names.slice(limit)) fs.unlinkSync(path.join(this.backups,name));
  }
  mirror(record) {
    try {
      this.writeCopy(record,'auto');
      if (!fs.existsSync(this.marker)) atomicWrite(this.marker,Buffer.from('Startrail 3'));
      this.warning = '';
    } catch (error) {
      this.warning = '主库已保存，独立快照写入失败。请检查磁盘空间并导出备份。' + (error.code || '');
    }
  }
  commit(state,label) {
    validate(state);
    const record = {rev:this.maximum+1, at:this.clock(), label:String(label || '保存').slice(0,128), state};
    const bytes = pack(record);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('INSERT INTO versions(rev, data) VALUES (?,?)').run(record.rev,bytes);
      this.db.prepare('DELETE FROM versions WHERE rev <= ?').run(record.rev - INSIDE);
      this.db.exec('COMMIT');
    } catch (err) {
      try { this.db.exec('ROLLBACK'); } catch {}
      throw err;
    }
    this.record = record;
    this.maximum = record.rev;
    this.mirror(record);
    return this.current();
  }
  current() {
    return {...view(this.record.state), rev:this.record.rev, at:this.record.at,
      warning:this.warning, recovered:this.recovered};
  }
  assertRevision(rev) {
    if (rev !== this.record.rev) throw new RuleError('存档版本已变化，请刷新后重试。');
  }
  protect(label) {
    try { this.writeCopy({...this.record,label:label+'前'},'safe'); }
    catch { throw new RuleError('保护快照写入失败，已取消操作。请检查磁盘空间和权限。'); }
  }
  apply(rev, action) {
    this.assertRevision(rev);
    const {state, focus} = transition(this.record.state,action,{now:this.clock(),newId:crypto.randomUUID});
    const label = caption(action,state.prefs);
    if (destructive.has(action.type) || (action.type==='node.move' && action.points.length>1)) this.protect(label);
    const item = [...state.trees,...state.nodes,...state.rewards,...state.goals,...this.record.state.goals,...this.record.state.trees,...this.record.state.nodes,...this.record.state.rewards]
      .find(item => item.id === (focus || action.id));
    return {...this.commit(state, item?.title ? label + ' · ' + item.title : label), focus};
  }
  history() {
    const entries = [];
    let damaged = 0;
    for (const name of this.names()) {
      try {
        const record = this.readSnapshot(name);
        entries.push({...summary(record),name,protected:name.startsWith('safe-')});
      } catch { damaged++; }
    }
    return {entries, damaged, auto:AUTO, safety:SAFETY};
  }
  restore(rev, state, label) {
    this.assertRevision(rev);
    validate(state);
    this.protect(label);
    return this.commit(state,label);
  }
  exportTo(file) {
    const loc = path.relative(this.dir,file);
    if (!path.isAbsolute(loc) && !loc.startsWith('..'+path.sep)) throw new RuleError('请把备份包保存在程序数据目录以外。');
    if (path.extname(file).toLowerCase() !== '.startrail') throw new RuleError('备份包需使用 .startrail 扩展名。');
    atomicWrite(file,pack(this.record));
    readPackage(file);
  }
}
module.exports = {Vault, RecoveryRequired, readPackage, summary, pack, unpack, AUTO, SAFETY, INSIDE};
