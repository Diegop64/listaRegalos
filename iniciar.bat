@echo off
chcp 65001 >nul
title Listas de regalos
cd /d "%~dp0"
where node >nul 2>nul
if not errorlevel 1 (
  node servidor.mjs --abrir
  goto fin
)
where bun >nul 2>nul
if not errorlevel 1 (
  bun servidor.mjs --abrir
  goto fin
)
if exist "%USERPROFILE%\.bun\bin\bun.exe" (
  "%USERPROFILE%\.bun\bin\bun.exe" servidor.mjs --abrir
  goto fin
)
echo Falta Node.js. Descárgalo en https://nodejs.org, instálalo y vuelve a abrir este archivo.
:fin
pause
