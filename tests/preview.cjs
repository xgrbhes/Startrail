'use strict';
// Full multi-tree UI journey. This never uses the current account's learning data.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {out,launch}=require('./window.cjs');
const {readPackage}=require('../src/core/vault.cjs');

async function exercise(){
  const dir=fs.mkdtempSync(path.join(out,'forest-'));
  console.log('Testing trees in',dir);
  let ctx=await launch(dir);
  const loc=s=>ctx.page.locator(s);
  const click=s=>loc(s).click();
  const act=name=>click('#dialog [data-action="'+name+'"]');
  const wait=s=>loc(s).waitFor({state:'visible'});
  const hide=s=>loc(s).waitFor({state:'hidden'});
  const choose=(key,value)=>click('#dialog input[name="'+key+'"][value="'+value+'"]+span');
  const submit=async()=>{await click('.dialog-submit');await hide('#dialog')};
  const data=async()=>ctx.page.evaluate(async()=>(await window.study.load()).value.state);
  const change=rev=>ctx.page.waitForFunction(async rev=>(await window.study.load()).value.state.rev>rev,rev);
  const node=n=>'[data-node="'+n.id+'"]';
  const group=t=>'.tree-handle[data-tree="'+t.id+'"]';
  const grip=t=>'[data-grip="'+t.id+'"]';
  const shot=async name=>{await ctx.page.mouse.move(3,3);await ctx.shot(name)};
  const title=text=>loc('#dialog [name=title]').fill(text);
  const controls=async (t,a)=>{
    await loc(grip(t)).hover();
    await click(group(t)+' [data-tree-action="'+a+'"]');
  };
  const drag=async(s,dx,dy)=>{
    const rev=(await data()).rev;
    const r=await loc(s).boundingBox();
    const x=r.x+r.width*.5, y=r.y+r.height*.5;
    const m=ctx.page.mouse;
    await m.move(x,y);await m.down();await m.move(x+dx,y+dy,{steps:12});await m.up();
    await change(rev);
  };
  async function pristine(){
    const s=await data();
    assert.equal(s.completed,0);
    for(const key of ['trees','nodes','links','rewards'])assert.deepEqual(s[key],[]);
    for(const k of ['#side','.canvas-top','.canvas-bottom','#demo','.chapter','.tree-handle','.reward-card','#achievement']){
      assert.equal(await loc(k).isVisible(),false,k+' should not be visible');
    }
    assert.equal((await loc('main').innerText()).trim(),'新建生命之树');
    assert.equal(await loc('#empty-add').isVisible(),true);
  }
  const connect=async(a,b,kind)=>{
    await click('#connect');if(kind==='link')await click('#link-hint [data-kind=link]');
    await click(node(a));await click(node(b));await wait('#connect[aria-pressed=false]');
  };
  const create=async(mode,name,scale)=>{
    await click(await loc('#empty-add').isVisible()?'#empty-add':'#new-tree');
    await title(name);await choose('layout',mode);
    if(scale)await click('[data-size-preset="'+scale+'"]');
    await submit();return (await data()).trees.at(-1);
  };
  const remove=async t=>{
    await click('#forest-list');await click('[data-edit-tree="'+t.id+'"]');
    await act('remove-tree');await submit();
  };
  const switchTo=async name=>{await click('[data-theme-id='+name+']');await wait('html[data-theme='+name+']')};
  const verifyWhite=async()=>{
    for(const s of ['#board','.scenery']){
      assert.deepEqual(await loc(s).evaluate(el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).backgroundImage]),['rgb(255, 255, 255)','none']);
    }
  };
  const revAfter=async fn=>{const rev=(await data()).rev;await fn();await change(rev)};
  const reload=async()=>{
    assert.deepEqual(ctx.errors,[]);
    const expected=await data();
    await ctx.session.close();ctx=null;ctx=await launch(dir);
    assert.deepEqual(await data(),expected);
  };
  try{
    assert.equal(path.resolve(await ctx.session.evaluate(({app})=>app.getPath('userData'))),dir);
    await ctx.resize(1360,860);
    await pristine();await shot('v2-clean');
    await click('#empty-add');await shot('v2-create');await act('cancel');await pristine();
    await click('#quick-reward');await wait('#dialog [name=title]');await act('cancel');await pristine();
    await switchTo('pixels');await pristine();await verifyWhite();await shot('v2-white-clean');
    await switchTo('cosmos');await reload();await pristine();
    console.log('✓ No content, including after cancellation, theme switch and restart.');
    await ctx.resize(1360,860);
    const main=await create('normal','主树',100);
    const first=await data();
    assert.equal(first.nodes.length,10);assert.equal(first.rewards.length,0);assert.equal(await loc('.wire').count(),9);
    assert.equal(first.nodes[0].slot,1);
    assert.equal(first.nodes[9].slot,10);
    assert.equal(first.nodes[0].status,'ready');
    await shot('v2-normal');
    // On one tree the local size control must not be canceled by auto-fit.
    const beforeWidth=(await loc(node(first.nodes[0])).boundingBox()).width;
    await revAfter(()=>controls(main,'less'));
    assert(Math.abs((await loc(node(first.nodes[0])).boundingBox()).width/beforeWidth-.9)<.01);
    await revAfter(()=>controls(main,'reset'));
    await click('#fit');
    const extra=await create('reverse','分支',60);
    const forest=await data();
    assert.equal(forest.trees.length,2);assert.equal(forest.nodes.length,20);assert.equal(forest.completed,0);
    assert.equal(await loc('.wire').count(),18);assert.equal(extra.orientation,'reverse');assert.equal(extra.scale,.6);
    const [a,b]=[main,extra].map(t=>forest.nodes.filter(n=>n.treeId===t.id));
    assert.equal(a[0].y,-b[0].y);
    assert((await loc(node(b[9])).boundingBox()).y>(await loc(node(b[0])).boundingBox()).y);
    assert.equal(a[0].title,'主树');assert.equal(b[0].title,'分支');
    assert(a.slice(1,9).every(n=>n.title===''&&n.status==='draft'));
    const wA=(await loc(node(a[0])).boundingBox()).width,wB=(await loc(node(b[0])).boundingBox()).width;
    assert(Math.abs(wB/wA-.6)<.01);
    assert(Math.abs(wA/(await loc(node(a[9])).boundingBox()).width-1.25)<.01);
    await connect(a[3],b[6],'link');
    const linked=await data();assert.equal(linked.links.length,1);assert.deepEqual(linked.nodes,forest.nodes);
    await wait('.wire.association.bridge');await hide('#notices .notice');
    await click(grip(main));
    await shot('v2-forest');
    await switchTo('pixels');await verifyWhite();await shot('v2-pixels');
    await ctx.resize(890,570);await shot('v2-small-pixels');
    const caption=await loc(node(a[0])+' .chapter-name').boundingBox();
    const zoomPanel=await loc('.zoom-tools').boundingBox();
    assert(caption.y+caption.height<zoomPanel.y,'bottom caption needs clear space');
    await switchTo('cosmos');await shot('v2-small');
    await click('#add-node');await shot('v2-editor-small');await act('cancel');
    await ctx.resize(1360,860);
    const beforeDrag=await data(),d1=await loc('.association .line').getAttribute('d');
    await drag(grip(extra),70,-30);
    const moved=await data();assert.notEqual(moved.trees[1].x,extra.x);
    assert.deepEqual(moved.trees[0],main);assert.deepEqual(beforeDrag.nodes,moved.nodes);
    assert.notEqual(await loc('.association .line').getAttribute('d'),d1);
    await drag(node(b[6]),-17,-15);
    const dragState=await data();
    assert.deepEqual(dragState.trees,moved.trees);
    assert.deepEqual(dragState.nodes.filter(n=>n.id!==b[6].id),moved.nodes.filter(n=>n.id!==b[6].id));
    assert.notEqual(dragState.nodes[16].y,b[6].y);
    const leftBeforeZoom=await loc(node(a[0])).boundingBox();
    await revAfter(()=>controls(extra,'more'));assert.equal((await data()).trees[1].scale,.7);
    assert(Math.abs((await loc(node(a[0])).boundingBox()).width-leftBeforeZoom.width)<.1);
    await revAfter(()=>controls(extra,'less'));assert.equal((await data()).trees[1].scale,.6);
    await revAfter(()=>controls(extra,'reset'));assert.equal((await data()).trees[1].scale,1);
    await controls(extra,'edit');await choose('layout','normal');await title('小树 <副本>');await click('[data-size-preset="60"]');await submit();
    const edited=await data();assert.equal(edited.trees[1].title,'小树 <副本>');
    assert.equal(edited.nodes[10].y,a[0].y);assert.equal(edited.nodes[16].y,-dragState.nodes[16].y);
    assert.deepEqual(edited.links,linked.links);
    await click('#arrange');await act('to-template');await hide('#dialog');assert.equal((await data()).nodes[16].y,a[6].y);
    await click('#forest-list');await shot('v2-list');await click('[data-open-tree="'+extra.id+'"]');await click('#fit');
    console.log('✓ Two orientations, sparse layout, white theme, moving and resizing only one tree, local node drag, layout reset and cross-tree geometry.');
    await connect(a[0],b[0],'prereq');
    assert.equal((await data()).nodes[10].status,'locked');
    await loc(node(a[0])).dblclick();await wait(node(b[0])+'.ready');
    await loc(node(b[0])).dblclick();await wait(node(b[0])+'.done');
    await click(node(a[0]));await click('[data-action=undo]');assert.match(await loc('#dialog').innerText(),/下游章节/);
    await act('cancel');
    await click('#forest-list');await click('[data-edit-tree="'+main.id+'"]');await act('remove-tree');
    assert.match(await loc('.form-alert').innerText(),/不能删除/);await act('cancel');
    await click(node(a[1]));await title('新分支');await submit();
    await loc(node(b[1])).click({button:'right'});await title('自定章节');await submit();
    assert.equal((await data()).nodes[11].title,'自定章节');
    await click('#add-reward');await title('手动奖励');await choose('rule','nodes');
    for(const n of [a[1],b[1]])await loc('input[name=chapters][value="'+n.id+'"]').check();
    await submit();await click('.reward-card');
    assert.match(await loc('.missing').textContent(),/主树 · 新分支.*小树 <副本> · 自定章节/);await act('cancel');
    const backup=path.join(dir,'双树.startrail');
    await ctx.session.evaluate(({dialog},file)=>{
      dialog.showSaveDialog=async()=>({canceled:false,filePath:file});
      dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});
    },backup);
    await click('#backups');await wait('.history-row:first-child');await act('export');await wait('#dialog .success');await act('cancel');
    const disk=readPackage(backup).state;assert.equal(disk.links.length,1);assert.equal(disk.trees.length,2);
    await create('empty','临时空白');
    await click('#backups');await wait('.history-row:first-child');await act('import');await wait('.dialog-submit');await submit();
    assert.deepEqual((await data()).trees.map(({doneAt,...t})=>t),disk.trees);assert.equal((await data()).completed,2);
    await reload();
    console.log('✓ Linked prerequisites, downstream guard, duplicate names in reward conditions, single file export, restore and restart.');
    await click('.reward-card');await act('edit-reward');await act('delete');await submit();
    await remove(extra);
    await loc(node(a[2])).click({button:'right'});await act('delete');await submit();
    await click('#add-node');await title('补充节点');await submit();
    const numbers=await loc('.chapter').evaluateAll(els=>els.map(el=>el.dataset.number));
    assert.equal(numbers.length,10);
    assert.equal(new Set(numbers).size,numbers.length);
    await remove(main);await pristine();
    const empty=await create('empty','空白');
    const start=await data();assert.equal(start.nodes.length,1);assert.equal(start.nodes[0].title,'空白');
    await click('[data-action=child]');await title('新章');await submit();
    assert.equal((await data()).nodes[1].treeId,empty.id);
    assert.deepEqual((await data()).nodes[1].parents,[start.nodes[0].id]);
    await remove(empty);await pristine();await reload();await pristine();
    assert.deepEqual(ctx.errors,[]);
    console.log('FOREST UI PASS');
  }catch(e){
    if(ctx){try{await ctx.shot('v2-error');console.error((await loc('body').innerText()).slice(-800))}catch{}}
    throw e;
  }finally{if(ctx)await ctx.session.close()}
}
exercise().catch(e=>{console.error(e);process.exitCode=1});
