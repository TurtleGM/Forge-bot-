@echo off
REM Creates ebce-dd-bot-deploy.zip for uploading to The Forge Import Wizard.
REM Run this after editing the foundry-module, then upload the zip via Import Wizard.

set SCRIPT_DIR=%~dp0
set MODULE_DIR=%SCRIPT_DIR%foundry-module\ebce-dd-bot
set OUTPUT=%SCRIPT_DIR%ebce-dd-bot-deploy.zip

if not exist "%MODULE_DIR%\module.json" (
    echo ERROR: Module folder not found at %MODULE_DIR%
    pause
    exit /b 1
)

echo Creating deploy zip: %OUTPUT%
echo.
powershell -NoProfile -Command "Compress-Archive -Path '%MODULE_DIR%' -DestinationPath '%OUTPUT%' -Force"
if errorlevel 1 (
    echo ERROR: Failed to create zip.
    pause
    exit /b 1
)

echo.
echo Done. Upload %OUTPUT% via Forge Import Wizard.
echo Remember: Turn OFF "Install found packages from the Bazaar" before importing.
echo.
pause
