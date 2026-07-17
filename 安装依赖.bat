@echo off
cd /d "%~dp0"
node -v >nul 2>&1
if errorlevel 1 (
    echo [错误] 未安装Node.js，请从 https://nodejs.org 下载安装LTS版本
    pause
    exit /b 1
)
echo [1/2] 设置镜像...
npm config set registry https://registry.npmmirror.com >nul 2>&1
echo [2/2] 安装依赖中，请等待（约2-5分钟）...
npm install
if errorlevel 1 (
    echo [失败] 安装出错，尝试强制重装...
    npm install --force
)
echo.
echo 安装完成，请双击 启动.bat
pause
