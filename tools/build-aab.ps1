# Builds the signed Play Store bundle (.aab). Everything stays on D:.
$ErrorActionPreference = 'Stop'
$root = 'D:\Games-Play Store'
$env:JAVA_HOME = "$root\Tools\Unity\Editors\6000.3.29f1\Editor\Data\PlaybackEngines\AndroidPlayer\OpenJDK"
$env:GRADLE_USER_HOME = "$root\Cache\gradle"
$env:ANDROID_USER_HOME = "$root\Cache\android"
$env:npm_config_cache = "$root\Cache\npm"
Set-Location "$root\Projects\ColorJars"
npx cap telemetry off
npx cap sync android
Set-Location android
.\gradlew.bat bundleRelease --no-daemon
if ($LASTEXITCODE -ne 0) { Write-Host "BUILD FAILED - no bundle copied" -ForegroundColor Red; exit 1 }
Copy-Item app\build\outputs\bundle\release\app-release.aab "$root\Projects\ColorJars\ColorJars-v1.4.0.aab" -Force
Write-Host "AAB READY: $root\Projects\ColorJars\ColorJars-v1.4.0.aab" -ForegroundColor Green
