@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
where.exe node.exe >nul 2>&1
if errorlevel 1 goto :missing
where.exe npm.cmd >nul 2>&1
if errorlevel 1 goto :missing
if not exist "node_modules\electron\package.json" goto :install
if not exist "node_modules\.bin\electron-builder.cmd" goto :install
goto :run
:install
echo 正在准备工程依赖，首次运行需要联网。
call npm.cmd ci --no-audit --no-fund
if errorlevel 1 goto :failed
:run
call npm.cmd test
if errorlevel 1 goto :failed
call npm.cmd run dist
if errorlevel 1 goto :failed
echo 已打包。安装程序位于项目的 release 文件夹。
pause
popd
exit /b 0
:missing
echo 从源码运行或打包需要 Windows x64 版 Node.js 24 及 npm。
echo 只使用应用可直接运行安装包，无需安装 Node.js。
goto :end
:failed
echo 操作未完成。请检查上面的提示。
:end
pause
popd
exit /b 1
