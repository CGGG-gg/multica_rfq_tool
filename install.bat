@echo off
chcp 65001 >nul
echo ========================================
echo   智能RQF生成助手 - 安装依赖
echo ========================================
echo.

REM 检查node
node -v >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [错误] Node.js 未安装，请先安装 Node.js 20+
    echo 下载地址：https://nodejs.org/zh-cn/download/
    pause
    exit /b 1
)

echo [1/3] Node.js版本：
node -v
echo.

REM 使用国内镜像加速
npm config set registry https://registry.npmmirror.com
echo [2/3] 已设置npm国内镜像
echo.

echo [3/3] 正在安装依赖，请耐心等待...
echo （可能需要 2-5 分钟，取决于网络速度）
echo.

call npm install
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [安装失败] 正在尝试强制重装...
    call npm install --force
    if %ERRORLEVEL% NEQ 0 (
        echo.
        echo [仍然失败] 请尝试以下操作：
        echo   1. 双击 reset.bat 彻底清理后重试
        echo   2. 检查网络连接
        echo   3. 使用管理员权限运行此脚本
        pause
        exit /b 1
    )
)

echo.
echo ========================================
echo   安装成功！
echo ========================================
echo.
echo 现在可以启动项目了：
echo   - 双击 start.bat 启动
echo   - 或在命令行执行：npm run dev
echo.
pause
