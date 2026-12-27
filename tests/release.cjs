'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
const target=path.resolve(__dirname,'../release/win-unpacked/星阶学习树.exe');
if(!fs.existsSync(target))throw new Error('请先执行 npm run dist 或 npm run pack。');
for(const name of ['preview.cjs','desktop.cjs','journey.cjs','audio.cjs']){
  const result=spawnSync(process.execPath,[path.join(__dirname,name)],{
    env:{...process.env,STARTRAIL_TEST_EXE:target},stdio:'inherit',windowsHide:true
  });
  if(result.error)throw result.error;
  if(result.status!==0)process.exit(result.status||1);
}
console.log('ALL RELEASE TESTS PASS');
