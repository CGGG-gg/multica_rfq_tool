@echo off
chcp 65001 >nul
echo ========================================
echo   智能RQF生成助手 - 彻底重置
echo ========================================
echo.

echo [1/4] 删除 node_modules...
if exist node_modules (
    rmdir /s /q node_modules
    echo       已删除
) else (
    echo       不存在，跳过
)

echo [2/4] 删除 package-lock.json...
if exist package-lock.json (
    del /f /q package-lock.json
    echo       已删除
) else (
    echo       不存在，跳过
)

echo [3/4] 清理 npm 缓存...
call npm cache clean --force
echo       已清理

echo [4/4] 重新安装依赖...
echo （可能需要 2-5 分钟）
echo.

REM 使用国内镜像
npm config set registry https://registry.npmmirror.com
call npm install

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [失败] 安装出错，请检查网络连接
    pause
    exit /b 1
)

echo.
echo ========================================
echo   重置完成！
echo ========================================
echo.
echo 现在可以启动项目了：
echo   - 双击 start.bat 启动
echo.
pause
