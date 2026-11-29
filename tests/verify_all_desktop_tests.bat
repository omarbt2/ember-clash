@echo off
REM Build the desktop game and run all three headless test scripts in one
REM vcvars session, so PowerShell does not need to re-parse the path with
REM embedded parens. Used by M8+ audits to confirm the M4/M5/M8 test
REM surface still passes after a web build was added.
setlocal
call "C:\Program Files (x86)\Microsoft Visual Studio\2019\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul 2>&1
if errorlevel 1 (
  echo Failed to load vcvars64
  exit /b 1
)
pushd "%~dp0.."
cmake --build build --config Debug
if errorlevel 1 (
  echo MAIN BUILD FAILED
  popd
  exit /b 1
)
REM P3 combat-resolution and move-geometry suites were added to CTest.
REM Run them explicitly here as well so this canonical Windows audit cannot
REM silently omit the newest P3 acceptance tests.
ctest --test-dir build -C Debug --output-on-failure -R "ember_test_p3_move_scenarios|ember_test_combat_resolution"
set _p3=%errorlevel%
call "%~dp0run_ai_test.bat"
set _ai=%errorlevel%
call "%~dp0run_m5_test.bat"
set _m5=%errorlevel%
call "%~dp0run_m6_test.bat"
set _m6=%errorlevel%
call "%~dp0run_m6b_test.bat"
set _m6b=%errorlevel%
call "%~dp0run_m6c_test.bat"
set _m6c=%errorlevel%
call "%~dp0run_m7_test.bat"
set _m7=%errorlevel%
call "%~dp0run_m8_test.bat"
set _m8=%errorlevel%
call "%~dp0run_m11_test.bat"
set _m11=%errorlevel%
call "%~dp0run_m12_test.bat"
set _m12=%errorlevel%
call "%~dp0run_m125_audio_test.bat"
set _m125=%errorlevel%
call "%~dp0run_m14_test.bat"
set _m14=%errorlevel%
call "%~dp0run_p15_test.bat"
set _p15=%errorlevel%
call "%~dp0run_p17_test.bat"
set _p17=%errorlevel%
popd
echo ===summary===
echo AI: %_ai%
echo M5: %_m5%
echo M6: %_m6%
echo M6-B: %_m6b%
echo M6-C: %_m6c%
echo M7-AI: %_m7%
echo M8: %_m8%
echo M11-AUDIT: %_m11%
echo M12-AUDIT: %_m12%
echo M12.5-AUDIO: %_m125%
echo M14-AUDIT: %_m14%
echo P15-PLAYABILITY: %_p15%
echo P17-PLAYABILITY: %_p17%
echo P3-COMBAT: %_p3%
if %_ai% neq 0 exit /b %_ai%
if %_m5% neq 0 exit /b %_m5%
if %_m6% neq 0 exit /b %_m6%
if %_m6b% neq 0 exit /b %_m6b%
if %_m6c% neq 0 exit /b %_m6c%
if %_m7% neq 0 exit /b %_m7%
if %_m8% neq 0 exit /b %_m8%
if %_m11% neq 0 exit /b %_m11%
if %_m12% neq 0 exit /b %_m12%
if %_m125% neq 0 exit /b %_m125%
if %_m14% neq 0 exit /b %_m14%
if %_p15% neq 0 exit /b %_p15%
if %_p17% neq 0 exit /b %_p17%
if %_p3% neq 0 exit /b %_p3%
exit /b 0
