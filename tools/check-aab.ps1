# Checks the built Play Store bundle: Android lint, signature, Google's bundletool validation,
# manifest (version, target SDK, permissions), native code and download size.
# Writes a summary to D:\Games-Play Store\Cache\colorjars-check\summary.txt. Everything stays on D:.
$ErrorActionPreference = 'Continue'
$root = 'D:\Games-Play Store'
$proj = "$root\Projects\ColorJars"
$jdk = "$root\Tools\Unity\Editors\6000.3.29f1\Editor\Data\PlaybackEngines\AndroidPlayer\OpenJDK"
$bt = "$root\Tools\Unity\Editors\6000.3.29f1\Editor\Data\PlaybackEngines\AndroidPlayer\Tools\bundletool-all-1.17.2.jar"
$env:JAVA_HOME = $jdk
$env:GRADLE_USER_HOME = "$root\Cache\gradle"
$env:ANDROID_USER_HOME = "$root\Cache\android"
$aab = "$proj\ColorJars-v1.3.0.aab"
$out = "$root\Cache\colorjars-check"
New-Item -ItemType Directory -Force $out | Out-Null
$sum = "$out\summary.txt"
Set-Content -Path $sum -Value "Color Jars bundle check $(Get-Date -Format s)" -Encoding utf8
function Write-Sum([string]$s) { Add-Content -Path $sum -Value $s -Encoding utf8; Write-Host $s }

$f = Get-Item $aab
Write-Sum "AAB: $($f.FullName)  size=$($f.Length)  modified=$($f.LastWriteTime.ToString('s'))"

# 1. Android lint (release)
Set-Location "$proj\android"
& .\gradlew.bat :app:lintRelease --no-daemon -q *> "$out\lint-console.txt"
Write-Sum "LINT exit=$LASTEXITCODE"
$lx = "$proj\android\app\build\reports\lint-results-release.xml"
if (Test-Path $lx) {
  [xml]$x = Get-Content $lx -Raw
  $issues = @($x.issues.issue)
  $errs = @($issues | Where-Object { $_.severity -match 'Error|Fatal' })
  $warns = @($issues | Where-Object { $_.severity -eq 'Warning' })
  Write-Sum "LINT errors=$($errs.Count) warnings=$($warns.Count)"
  foreach ($i in $issues) { Write-Sum ("  [{0}] {1}: {2} ({3})" -f $i.severity, $i.id, $i.message, ($i.location | Select-Object -First 1).file) }
} else { Write-Sum "LINT report missing: $lx" }

# 2. Signature
$js = & "$jdk\bin\jarsigner.exe" -verify -certs $aab 2>&1 | Out-String
Write-Sum ("JARSIGNER verified=" + ($js -match 'jar verified'))
($js -split "`n" | Select-String -Pattern 'CN=|warning|expire' | Select-Object -First 4) | ForEach-Object { Write-Sum ("  " + $_.ToString().Trim()) }

# 3. Google bundletool validate
$v = & "$jdk\bin\java.exe" -jar $bt validate --bundle=$aab 2>&1 | Out-String
Write-Sum "BUNDLETOOL validate exit=$LASTEXITCODE"
Set-Content -Path "$out\validate.txt" -Value $v -Encoding utf8

# 4. Manifest
$m = & "$jdk\bin\java.exe" -jar $bt dump manifest --bundle=$aab 2>&1 | Out-String
Set-Content -Path "$out\manifest.xml" -Value $m -Encoding utf8
foreach ($p in 'versionCode="[^"]*"', 'versionName="[^"]*"', 'minSdkVersion="[^"]*"', 'targetSdkVersion="[^"]*"', 'package="[^"]*"') {
  $mm = [regex]::Match($m, "android:$p|$p"); Write-Sum ("MANIFEST " + $mm.Value)
}
$perms = [regex]::Matches($m, 'uses-permission[^>]*android:name="([^"]+)"') | ForEach-Object { $_.Groups[1].Value }
Write-Sum ("MANIFEST permissions: " + ($(if ($perms) { $perms -join ', ' } else { 'none' })))
$feats = [regex]::Matches($m, 'uses-feature[^>]*') | ForEach-Object { $_.Value -replace 's+', ' ' }
Write-Sum ("MANIFEST features: " + ($(if ($feats) { $feats -join ' ; ' } else { 'none' })))
Write-Sum ("MANIFEST admob app id present=" + ($m -match 'ca-app-pub-2016727853087707~8076590003' -or $m -match 'gms.ads.APPLICATION_ID'))
Write-Sum ("MANIFEST debuggable=" + ($m -match 'debuggable="true"') + " cleartext=" + ($m -match 'usesCleartextTraffic="true"') + " allowBackup=" + ([regex]::Match($m, 'allowBackup="[^"]*"').Value))

# 5. Native code (16 KB page rule only matters for .so files)
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::OpenRead($aab)
$so = @($z.Entries | Where-Object { $_.FullName -like '*.so' })
$dex = @($z.Entries | Where-Object { $_.FullName -like '*.dex' })
$www = @($z.Entries | Where-Object { $_.FullName -like 'base/assets/public/*' })
$tests = @($www | Where-Object { $_.FullName -like '*tests/*' })
$z.Dispose()
if ($so.Count) { Write-Sum ("CONTENT so files: " + (($so | ForEach-Object { $_.FullName }) -join ', ')) }
Write-Sum "CONTENT so=$($so.Count) dex=$($dex.Count) webfiles=$($www.Count) testfiles=$($tests.Count)"

# 6. Download size
$apks = "$out\size.apks"
Remove-Item $apks -ErrorAction SilentlyContinue
& "$jdk\bin\java.exe" -jar $bt build-apks --bundle=$aab --output=$apks 2>&1 | Out-Null
$s = & "$jdk\bin\java.exe" -jar $bt get-size total --apks=$apks 2>&1 | Out-String
Write-Sum ("SIZE " + ($s.Trim() -replace "`r?`n", ' | '))
Write-Sum "CHECK DONE"
