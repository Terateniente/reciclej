# Helper script for building & installing Avícola Visión Android Development Build on Windows
param(
    [switch]$Install
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot

if (-not $env:ANDROID_HOME -or -not (Test-Path $env:ANDROID_HOME)) {
    $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
}

if (-not $env:JAVA_HOME -or -not (Test-Path $env:JAVA_HOME)) {
    if (Test-Path 'C:\Program Files\Android\Android Studio\jbr') {
        $env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
    } elseif (Test-Path 'C:\Program Files\Java\jdk-21') {
        $env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'
    }
}

$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:Path"
Write-Host "Using JAVA_HOME=$env:JAVA_HOME"
Write-Host "Using ANDROID_HOME=$env:ANDROID_HOME"

Set-Location $ProjectRoot
if (-not (Test-Path 'android')) {
    $env:CI = '1'
    npx expo prebuild --platform android --no-install
}

Set-Location (Join-Path $ProjectRoot 'android')
.\gradlew.bat assembleDebug --no-daemon

$apkPath = Join-Path $ProjectRoot 'android\app\build\outputs\apk\debug\app-debug.apk'
if (Test-Path $apkPath) {
    Write-Host "APK generado correctamente en: $apkPath" -ForegroundColor Green
    if ($Install) {
        adb install -r $apkPath
    }
}
