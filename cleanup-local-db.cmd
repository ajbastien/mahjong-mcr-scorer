@echo off
setlocal

set "DB_PATH=%~dp0data\games.sqlite"

echo This removes the local SQLite game database and its WAL/SHM sidecars.
echo Database: "%DB_PATH%"
echo Stop the local server first. This permanently deletes local game data.
echo Container or mounted databases are not affected.
echo.

if not exist "%DB_PATH%" if not exist "%DB_PATH%-wal" if not exist "%DB_PATH%-shm" goto :nothing

choice /C YN /N /M "Continue? [Y/N]: "
if errorlevel 2 goto :cancel

if exist "%DB_PATH%" del /q "%DB_PATH%"
if exist "%DB_PATH%-wal" del /q "%DB_PATH%-wal"
if exist "%DB_PATH%-shm" del /q "%DB_PATH%-shm"

if exist "%DB_PATH%" goto :failed
if exist "%DB_PATH%-wal" goto :failed
if exist "%DB_PATH%-shm" goto :failed

echo Local database cleanup complete.
exit /b 0

:nothing
echo No local database files found.
exit /b 0

:cancel
echo Cleanup cancelled.
exit /b 0

:failed
echo ERROR: One or more database files could not be removed. Confirm the server is stopped and try again.
exit /b 1
