'use strict';
// Only the test suite contains examples. No fixture is bundled in the desktop program.
const {migrate}=require('../src/core/engine.cjs');
function oldState(now) {
  const s = {schema:1,prefs:{theme:'cosmos',volume:48,muted:false,reduceMotion:false},nodes:[],rewards:[]};
  const chapter = (id, title, icon, x, y, parents, note, done = false) =>
    ({id, title, icon, x, y, parents, note, doneAt: done ? now : null, demo: true});
  s.nodes = [
    chapter('start', '单元预习', 'book', 0, -220, [], '通读课文，圈出不熟悉的表达。', true),
    chapter('words', '核心词汇', 'cards', -220, -115, ['start'], '读一遍本单元的词汇，试着默写一次。', true),
    chapter('grammar', '基础语法', 'feather', 220, -115, ['start'], '找出三个例句，给每个例句标出主语和谓语。'),
    chapter('read', '阅读理解', 'globe', 0, 0, ['words'], '读完一篇短文，划出每道题的答案依据。'),
    chapter('listen', '听力训练', 'headphones', -220, 115, ['words','read'], '听两遍对话，记录关键信息。'),
    chapter('write', '短文写作', 'quill', 220, 115, ['grammar','read'], '用本单元学到的表达写一篇短文。'),
    chapter('final', '单元挑战', 'crown', 0, 220, ['listen','write'], '完成单元检测，订正错题。')
  ];
  s.rewards = [
    {id:'treat', title:'一份冰淇淋', icon:'ice', kind:'real', note:'选一个自己喜欢的口味。', rule:{type:'count',count:3}},
    {id:'master', title:'单元征服者', icon:'medal', kind:'badge', note:'完成最后的单元挑战，收藏这枚徽章。', rule:{type:'nodes',ids:['final']}}
  ].map(r => ({...r,claimedAt:null,redeemedAt:null,receipt:'',proof:[],demo:true}));
  return s;
}

function sample(now){return migrate(oldState(now))}
module.exports={oldState,sample};
