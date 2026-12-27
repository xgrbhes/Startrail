'use strict';
const {app, BrowserWindow, dialog, ipcMain, session, shell, screen, Menu} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const crypto = require('node:crypto');
const {Vault, RecoveryRequired, readPackage, summary} = require('../core/vault.cjs');
const {blank, ICONS, LIMIT, RuleError} = require('../core/engine.cjs');

const title = '星阶学习树';
const home = path.join(__dirname,'../ui/index.html');
const sourceURL = pathToFileURL(home).href;
const profile = app.commandLine.getSwitchValue('user-data-dir');
app.setName(title);
app.setAppUserModelId('local.startrail.study');
app.setPath('userData', profile && path.isAbsolute(profile) ? profile : path.join(app.getPath('appData'),'StartrailStudy'));
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('lang','zh-CN');
const filters = [{name:'星阶学习树备份',extensions:['startrail']}];
let vault, win, pending;
function handle(name, task) {
  ipcMain.handle('study:'+name, async (event,...args) => {
    try {
      if (event.sender !== win.webContents || !event.senderFrame || event.senderFrame !== event.sender.mainFrame ||
        event.senderFrame.url !== sourceURL) throw new Error('页面来源无效。');
      return {ok:true, value:await task(...args)};
    } catch (e) {
      const message = e instanceof RuleError ? e.message
        : e.code === 'ENOSPC' ? '磁盘空间不足，请腾出空间后重试。'
          : ['EPERM','EACCES','EBUSY'].includes(e.code) ? '文件被占用或没有访问权限，请关闭占用程序后重试。'
            : '操作未能完成。' + (e.message || '请检查数据目录权限。');
      return {ok:false, message};
    }
  });
}
async function choosePackage(parent) {
  const options = {title:'选择星阶备份包',properties:['openFile'],filters};
  const result = parent ? await dialog.showOpenDialog(parent,options) : await dialog.showOpenDialog(options);
  if (result.canceled) return null;
  const file = result.filePaths[0];
  return {record:readPackage(file),fileName:path.basename(file)};
}
// The active database always lives in its own directory. Read a v1/v2 package
// only on an explicit user request, without opening or changing its database.
function oldSnapshots() {
  return ['vault-v2','vault'].map(name=>path.join(app.getPath('userData'),name,'snapshots')).filter(dir=>fs.existsSync(dir));
}
function previousVersion(){
  for(const dir of oldSnapshots()){
  const names=fs.readdirSync(dir).filter(n=>/^auto-\d{16}\.startrail$/.test(n)).sort().reverse();
  for(const name of names){
    try {
      const record=readPackage(path.join(dir,name));
      if(record.rev!==Number(name.slice(5,21)))continue;
      return {record,fileName:'旧版的最近有效快照'};
    }
    catch { /* try another verified file */ }
  }
  }
  throw new RuleError('找不到可用的旧版快照。可另选一个已导出的备份包。');
}
function registerHandlers() {
  handle('load', () => ({state:vault.current(),icons:ICONS,limits:LIMIT,version:app.getVersion()}));
  handle('apply', (rev,a) => vault.apply(rev,a));
  handle('history', () => ({...vault.history(),legacy:oldSnapshots().length>0}));
  handle('export', async () => {
    const date = new Date();
    const stamp = [date.getFullYear(),date.getMonth()+1,date.getDate(),date.getHours(),date.getMinutes(),date.getSeconds()]
      .map(n => String(n).padStart(2,'0')).join('');
    const {canceled,filePath} = await dialog.showSaveDialog(win,{title:'导出一份完整备份',filters,
      defaultPath:path.join(app.getPath('documents'),'星阶学习树-'+stamp+'.startrail')});
    if (canceled || !filePath) return null;
    vault.exportTo(filePath);
    return path.basename(filePath);
  });
  handle('preview', async name => {
    const chosen = name == null ? await choosePackage(win) : name === 'legacy' ? previousVersion() : {record:vault.readSnapshot(name)};
    if (!chosen) return null;
    pending = {token:crypto.randomUUID(), rev:vault.record.rev, state:chosen.record.state, label:name == null?'导入备份':name==='legacy'?'导入旧版':'恢复快照'};
    return {token:pending.token, ...summary(chosen.record), fileName:chosen.fileName};
  });
  handle('restore', (rev,token) => {
    if (!pending || pending.token !== token || rev !== pending.rev) throw new RuleError('预览已过期，请重新选择备份。');
    const result = vault.restore(rev,pending.state,pending.label);
    pending = null;
    return result;
  });
  handle('folder', async () => {
    const error = await shell.openPath(vault.dir);
    if (error) throw new RuleError(error);
  });
  handle('window', action => {
    if (action === 'min') win.minimize();
    if (action === 'max') win.isMaximized() ? win.unmaximize() : win.maximize();
    if (action === 'close') win.close();
  });
}
async function loadData() {
  vault = new Vault(path.join(app.getPath('userData'),'vault-v3'));
  try { vault.open(); return true; }
  catch (error) {
    if (!(error instanceof RecoveryRequired)) throw error;
    for (;;) {
      const {response} = await dialog.showMessageBox({type:'warning',title,
        message:'本地存档和快照均未通过校验',detail:error.message,
        buttons:['导入备份包','新建空白学习树','退出'],defaultId:0,cancelId:2,noLink:true});
      if (response === 2) return false;
      let state;
      if (response === 0) {
        try {
          const result = await choosePackage();
          if (!result) continue;
          state = result.record.state;
        } catch (e) { dialog.showErrorBox('备份未能打开',e.message); continue; }
      } else {
        const {response:confirm} = await dialog.showMessageBox({type:'question',title,
          message:'新建空白学习树？',detail:'损坏的主库会单独保留。',buttons:['取消','新建'],defaultId:0,cancelId:0});
        if (!confirm) continue;
        state = blank();
      }
      vault.rebuild(state,response === 0?'导入备份':'新建空白学习树');
      return true;
    }
  }
}
function createWindow() {
  const {width:w,height:h} = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    title, width:Math.min(w,Math.max(1100,Math.min(1500,Math.round(w*.91)))),
    height:Math.min(h,Math.max(720,Math.min(960,Math.round(h*.93)))),
    minWidth:Math.min(w,890),minHeight:Math.min(h,570),frame:false,
    backgroundColor:'#14161b',show:false,autoHideMenuBar:true,
    icon:path.join(__dirname,'../ui/art/icon.png'),
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,
      contextIsolation:true,sandbox:true,webviewTag:false,devTools:!app.isPackaged,spellcheck:false}
  });
  win.webContents.setWindowOpenHandler(() => ({action:'deny'}));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('will-attach-webview', e => e.preventDefault());
  win.webContents.on('render-process-gone',(_event,details) => {
    if (details.reason !== 'clean-exit' && win && !win.isDestroyed()) {
      const r = dialog.showMessageBoxSync(win,{type:'warning',title,message:'界面意外关闭，已保存的数据可以重新加载。',
        buttons:['重新打开','退出'],cancelId:1});
      if (!r) win.reload(); else app.quit();
    }
  });
  win.once('ready-to-show',() => win.show());
  win.on('closed',() => { win = null; });
  return win.loadFile(home);
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance',() => {
    if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
  });
  app.on('window-all-closed',() => app.quit());
  app.on('will-quit',() => vault?.close());
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    session.defaultSession.setPermissionRequestHandler((_wc,_permission,callback) => callback(false));
    session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},
      (_details,callback) => callback({cancel:true}));
    if (!await loadData()) { app.quit(); return; }
    registerHandlers();
    await createWindow();
  }).catch(err => {
    dialog.showErrorBox('星阶无法启动','请检查数据目录权限和可用空间。原有存档不会被空白内容覆盖。\n'+err.message);
    app.quit();
  });
}
