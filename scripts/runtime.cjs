'use strict';
// Electron 43 downloads its runtime lazily. Ensure it exists even if the first command
// in a clean source checkout is "npm run dist" rather than "npm start".
if(process.platform!=='win32'||process.arch!=='x64'){
  throw new Error('请在 Windows x64 环境使用 x64 版 Node.js 执行打包。');
}
const fs=require('node:fs');
const path=require('node:path');
const version=require('electron/package.json').version;
const bin=require('electron');
const actual=fs.readFileSync(path.join(path.dirname(bin),'version'),'utf8').trim().replace(/^v/,'');
if(actual!==version||!fs.existsSync(bin))throw new Error('Electron 运行时版本不一致。请在工程目录重新执行 npm ci。');
console.log('Electron '+actual+' · Windows x64');
