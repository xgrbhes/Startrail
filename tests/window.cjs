const {_electron}=require('playwright-core');
const path=require('node:path');
const fs=require('node:fs');
const root=path.resolve(__dirname,'..');
const out=path.join(root,'checks');
fs.mkdirSync(out,{recursive:true});
async function launch(profile,exe=process.env.STARTRAIL_TEST_EXE) {
  const args=['--user-data-dir='+profile,'--disable-gpu','--mute-audio','--disable-background-timer-throttling'];
  if(!exe)args.push(root);
  const session=await _electron.launch({executablePath:exe||require('electron'),args,cwd:root,timeout:26000});
  try{
    const page=await session.firstWindow({timeout:15000});
    const errors=[];
    page.setDefaultTimeout(4500);
    page.on('pageerror',e=>{errors.push(e.message);console.error('page error',e.message)});
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}});
    await page.waitForSelector('#loading',{state:'detached',timeout:8500}).catch(async e=>{
      console.log('Window failed:',await page.locator('body').innerText().catch(()=>''));throw e;
    });
    const resize=async(width,height)=>{
      await session.evaluate(({BrowserWindow},[width,height])=>{
        const w=BrowserWindow.getAllWindows()[0];
        if(w.isMaximized())w.unmaximize();
        w.setSize(width,height);
      },[width,height]);
      await page.waitForTimeout(160);
    };
    const shot=async name=>{
      await page.waitForTimeout(160);
      await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
    };
    return {session,page,errors,resize,shot};
  }catch(e){await session.close();throw e}
}
module.exports={root,out,launch};
