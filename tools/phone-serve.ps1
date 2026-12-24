# Serves the last built Color Jars TEST APK (no rebuild) on the home Wi-Fi and makes a new QR.
# Use when www/ has not changed since the last tools\phone-apk.ps1 build. Ctrl+C stops the server.
$ErrorActionPreference = 'Stop'
$proj = 'D:\Games-Play Store\Projects\ColorJars'
$apk = Get-ChildItem "$proj\android\app\build\outputs\apk\phone" -Filter '*.apk' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $apk) { Write-Host 'No phone APK: run tools\phone-apk.ps1' -ForegroundColor Red; exit 1 }
$serve = "$proj\build-phone"
New-Item -ItemType Directory -Force $serve | Out-Null
Get-ChildItem $serve -Filter '*.apk' | Remove-Item -Force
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
