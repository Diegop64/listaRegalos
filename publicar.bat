@echo off
chcp 65001 >nul
title Publicar listas de regalos
cd /d "%~dp0"
where git >nul 2>nul
if errorlevel 1 (
  echo Falta Git. Descárgalo en https://git-scm.com, instálalo y vuelve a abrir este archivo.
  goto fin
)
git add -A
if errorlevel 1 goto mal
git diff --cached --quiet
if errorlevel 1 (
  git commit -m "Actualiza la app"
  if errorlevel 1 goto mal
)
git push -u origin main
if errorlevel 1 goto mal
echo.
echo  Subido a GitHub. En unos minutos estará en https://diegop64.github.io/listaRegalos/
goto fin
:mal
echo.
echo  No se ha podido subir. Copia el mensaje de arriba para ver qué ha pasado.
:fin
echo.
pause
