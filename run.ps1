#!/usr/bin/env pwsh
# 一站式启动：同时跑后端 (uvicorn :8030) + 前端 dev server (vite)
#
# 用法：
#   ./run.ps1            # dev 模式：双进程并行，HMR 可用
#   ./run.ps1 -Prod      # prod 模式：构建前端到 dist/，仅启后端
#
# Ctrl+C 会一起结束两个子进程。

[CmdletBinding()]
param(
  [switch]$Prod
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Definition
$Frontend = Join-Path $Root 'frontend'

Write-Host "======================================" -ForegroundColor Cyan
Write-Host "  imgTest 批量生图" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan

# --- 前端依赖检查 ---
if (-not (Test-Path (Join-Path $Frontend 'node_modules'))) {
  Write-Host "[1/3] 安装前端依赖 (npm install)..." -ForegroundColor Yellow
  Push-Location $Frontend
  npm install --no-audit --no-fund
  Pop-Location
}

if ($Prod) {
  Write-Host "[2/3] 构建前端 (vite build)..." -ForegroundColor Yellow
  Push-Location $Frontend
  npm run build
  Pop-Location

  Write-Host "[3/3] 启动后端 (集成 dist/)..." -ForegroundColor Yellow
  Write-Host ""
  Write-Host "  -> http://127.0.0.1:8030" -ForegroundColor Green
  Write-Host ""
  Write-Host "按 Ctrl+C 停止" -ForegroundColor Gray
  python api.py
  exit
}

# --- 开发模式：双进程并行 ---
Write-Host "[2/3] 启动后端 (uvicorn :8030, --reload)..." -ForegroundColor Yellow
$backend = Start-Process -FilePath 'python' `
  -ArgumentList @('-m','uvicorn','api:app','--host','127.0.0.1','--port','8030','--reload') `
  -WorkingDirectory $Root -PassThru -NoNewWindow

Start-Sleep -Seconds 2

Write-Host "[3/3] 启动前端 (vite dev, HMR)..." -ForegroundColor Yellow
$frontend = Start-Process -FilePath 'npm.cmd' `
  -ArgumentList @('run','dev') `
  -WorkingDirectory $Frontend -PassThru -NoNewWindow

Write-Host ""
Write-Host "  -> 后端    http://127.0.0.1:8030" -ForegroundColor Green
Write-Host "  -> 前端    http://localhost:5173 (vite 自动选可用端口)" -ForegroundColor Green
Write-Host ""
Write-Host "按 Ctrl+C 停止两个进程" -ForegroundColor Gray
Write-Host ""

function Stop-Children {
  Write-Host ""
  Write-Host "正在停止服务..." -ForegroundColor Yellow
  if ($backend -and -not $backend.HasExited) {
    Stop-Process -Id $backend.Id -Force -ErrorAction SilentlyContinue
  }
  if ($frontend -and -not $frontend.HasExited) {
    Stop-Process -Id $frontend.Id -Force -ErrorAction SilentlyContinue
  }
}

try {
  while ($true) {
    if ($backend.HasExited) { break }
    if ($frontend.HasExited) { break }
    Start-Sleep -Seconds 1
  }
}
finally {
  Stop-Children
}
