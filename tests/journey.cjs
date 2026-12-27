'use strict';
const path=require('node:path'),fs=require('node:fs');
const assert=require('node:assert/strict');
const {out,launch}=require('./window.cjs');
async function run(){
  const dir=fs.mkdtempSync(path.join(out,'journey-'));
  let ctx=await launch(dir);
  const find=s=>ctx.page.locator(s);
  const click=s=>find(s).click();
  const mode=value=>click('nav [data-page="'+value+'"]');
  const state=()=>ctx.page.evaluate(async()=>(await window.study.load()).value.state);
  const field=name=>find('#dialog [name="'+name+'"]');
  const fill=async values=>{for(const [name,value] of Object.entries(values))await field(name).fill(String(value))};
  const submit=async()=>{await click('#dialog .dialog-submit');await find('#dialog').waitFor({state:'hidden'})};
  const radio=(name,v)=>click('#dialog [name="'+name+'"][value="'+v+'"]+span');
  const snap=async name=>{
    await ctx.page.mouse.move(2,2);await ctx.page.waitForTimeout(240);
    await ctx.page.screenshot({path:path.join(out,'v3-'+name+'.png'),scale:'css',animations:'disabled'});
  };
  try{
    await ctx.resize(1330,880);
    await mode('exam');await click('#new-goal');
    await fill({title:'中考数学',target:110,max:120,date:'2027-06-26'});await submit();
    const record=async(title,date,score,formal=false)=>{
      await click('#new-exam');await fill({title,date,score});
      if(formal)await field('formal').check();
      else{
        await click('#dialog [data-action=add-subject]');
        await fill({subjectTitle:'几何',subjectScore:score-75,subjectMax:45});
      }
      await submit();
    };
    await record('第一次模拟','2027-03-15',92);
    await click('#new-weakness');await fill({title:'相似三角形',note:'重做第 22 题，标清对应顶点。'});
    await click('#dialog [data-action=create-study]');await find('#dialog').waitFor({state:'hidden'});
    const task=(await state()).trees[0];
    assert.equal(task.title,'相似三角形');
    assert.equal((await state()).goals[0].exams[0].weaknesses[0].treeId,task.id);
    await click('#selection [data-action=endpoint]');await find('.review-orb.locked').waitFor();
    assert.equal((await state()).nodes.find(n=>n.isEnd).slot,null);
    assert.equal(await find('.review-orb .serial').innerText(),'');
    await click('#add-reward');await fill({title:'周末看场电影'});await radio('rule','trees');
    await field('trees').check();await submit();
    await click('#add-reward');await fill({title:'连续进步'});await radio('kind','badge');await radio('rule','exam');
    await fill({score:100,streak:2});await submit();
    await find('.chapter[data-number="1"]').dblclick();
    await find('.review-orb.ready').dblclick();
    await fill({date:'2027-03-16',score:78,note:'注意对应边的顺序。'});await radio('mastery','fair');await submit();
    const initial=await state();
    assert.equal(initial.goals[0].exams[0].weaknesses[0].resolved,true);
    assert.equal(initial.rewards[0].status,'ready');
    await click('.reward-card.ready');await submit();
    await find('.review-orb.done').dblclick();await fill({date:'2027-03-23',score:96,note:'复盘错题，独立完成辅助线。'});await radio('mastery','good');
    await snap('review');await submit();
    const second=await state();
    assert.equal(second.completed,initial.completed);assert.equal(second.reviews.length,2);
    assert.equal(second.rewards[0].status,'claimed');
    await mode('exam');
    await click('#exam-view [data-action=edit-goal]');
    await click('.ex-tree-picker summary');await field('treeIds').check();await submit();
    assert.deepEqual((await state()).goals[0].treeIds,[task.id]);
    await record('第二次模拟','2027-04-12',103);
    await click('#new-weakness');await fill({title:'圆的综合题'});await submit();
    await record('第三次模拟','2027-05-16',112);
    await click('#new-weakness');await fill({title:'计算失误'});await field('done').check();await submit();
    assert.equal((await state()).rewards[1].status,'ready');
    assert.equal((await state()).goals[0].doneAt,undefined);
    await click('#exam-view [data-action=exam-reward]');
    await fill({title:'去看一场演出'});
    assert.equal(await field('examId').inputValue(),(await state()).goals[0].exams[2].id);
    await submit();
    assert.equal((await state()).rewards[2].rule.type,'record');
    assert.equal((await state()).rewards[2].status,'ready');
    await find('#notices .notice').waitFor({state:'hidden'});
    await snap('exam');
    await mode('stats');await snap('stats');
    assert.equal(await find('[data-review]').count(),2);
    assert.equal(await find('[data-point]').count(),3);
    await click('#theme-toggle');await find('html[data-theme="pixels"]').waitFor();
    await ctx.resize(890,570);await snap('stats-small');
    await find('[data-point]').first().click();
    await find('#exam-view').waitFor();
    await snap('exam-small');await ctx.resize(1330,880);
    await record('中考','2027-06-26',114,true);
    assert.equal((await state()).goals[0].doneAt,undefined);
    assert.equal(await find('#exam-view [data-exam-reward]').count(),0);
    await find('[data-exam]').nth(1).click();
    await click('#exam-view [data-exam-reward]');await submit();
    assert.equal((await state()).rewards[2].status,'claimed');
    await click('#new-goal');await fill({title:'随堂小测'});await submit();
    assert.equal((await state()).goals[1].target,null);
    await click('#quick-reward');await click('#dialog .reward-card.ready');await submit();
    const saved=await state();
    assert.equal(saved.rewards[1].status,'claimed');
    assert.deepEqual(ctx.errors,[]);
    await ctx.session.close();ctx=null;
    ctx=await launch(dir);
    assert.deepEqual(await state(),saved);
    await mode('stats');await find('[data-review]').first().click();
    await find('#dialog.review-panel').waitFor();
    assert.equal(await find('[data-edit-review]').count(),2);
    assert.deepEqual(ctx.errors,[]);
    console.log('JOURNEY PASS: exams, branch, study, review twice, single claims, both themes, trend, restart');
  }catch(e){
    if(ctx){await snap('journey-error');console.error((await find('body').innerText()).slice(-750))}
    throw e;
  }finally{if(ctx)await ctx.session.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
