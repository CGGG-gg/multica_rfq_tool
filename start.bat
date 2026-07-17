@echo off
chcp 65001 >nul
echo ========================================
echo   智能RQF生成助手 - 启动服务
echo ========================================
echo.

REM 检查node_modules
if not exist node_modules (
    echo [错误] 未找到依赖，请先运行 install.bat
    pause
    exit /b 1
)

echo [1/2] 正在启动开发服务器...
echo.

REM 启动服务
call npx vite --port 3000

echo.
echo [2/2] 服务已停止
echo.
pause
