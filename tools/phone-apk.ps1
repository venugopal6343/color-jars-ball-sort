# Builds the Color Jars TEST APK (app id com.colorjars.ballsort.test: installs NEXT TO the Play Store version,
# Google test ads, free shop) and serves it on the home Wi-Fi. Scan store\play-on-phone-qr.png. Ctrl+C stops the server.
$ErrorActionPreference = 'Stop'
$proj = 'D:\Games-Play Store\Projects\ColorJars'
$root = 'D:\Games-Play Store'
$env:JAVA_HOME = "$root\Tools\Unity\Editors\6000.3.29f1\Editor\Data\PlaybackEngines\AndroidPlayer\OpenJDK"
$env:GRADLE_USER_HOME = "$root\Cache\gradle"
$env:ANDROID_USER_HOME = "$root\Cache\android"
$env:npm_config_cache = "$root\Cache\npm"
Set-Location $proj
npx cap sync android
if ($LASTEXITCODE -ne 0) { Write-Host 'cap sync FAILED' -ForegroundColor Red; exit 1 }
Set-Location "$proj\android"
.\gradlew.bat assemblePhone --no-daemon
if ($LASTEXITCODE -ne 0) { Write-Host 'BUILD FAILED' -ForegroundColor Red; exit 1 }
$apk = Get-ChildItem "$proj\android\app\build\outputs\apk\phone" -Filter '*.apk' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $apk) { Write-Host 'No APK found' -ForegroundColor Red; exit 1 }

$serve = "$proj\build-phone"
New-Item -ItemType Directory -Force $serve | Out-Null
Get-ChildItem $serve -Filter '*.apk' | Remove-Item -Force
# a new file name every build: the phone browser re-opens an old download when the name is the same
$name = 'ColorJars-TEST-' + (Get-Date -Format 'MMdd-HHmm') + '.apk'
Copy-Item $apk.FullName (Join-Path $serve $name) -Force
$ip = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -like '192.168.*' -and $_.PrefixOrigin -ne 'WellKnown' } | Select-Object -First 1).IPAddress
if (-not $ip) { $ip = '192.168.1.4' }
$url = "http://${ip}:8766/$name"
$qr = "$proj\store\play-on-phone-qr.png"
$env:UV_PYTHON_PREFERENCE = 'only-system'
& 'D:\Games-Play Store\Tools\uv\uvx.exe' --python 3.12 --with 'qrcode[pil]' python -c "import qrcode,sys; qrcode.make(sys.argv[1], box_size=12, border=4).save(sys.argv[2])" $url $qr
Write-Host ("APK ready: {0} ({1:N1} MB)" -f $name, ($apk.Length / 1MB)) -ForegroundColor Green
Write-Host "NEW QR: store\play-on-phone-qr.png  ->  $url   Ctrl+C to stop." -ForegroundColor Green
& 'C:\Users\Venugopal\AppData\Local\Programs\Python\Python312\python.exe' -m http.server 8766 --bind 0.0.0.0 --directory $serve
