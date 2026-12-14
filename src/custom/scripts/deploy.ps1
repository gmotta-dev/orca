param(
  [switch]$SkipAssets,
  [switch]$NoRestart
)

$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
Set-Location $repoRoot

$distDir = Join-Path $repoRoot 'dist'
$stagingDir = Join-Path $repoRoot 'dist-staging'
$legacyNextDir = Join-Path $repoRoot 'dist-next'
$distExe = Join-Path $distDir 'win-unpacked\Orca.exe'

function Get-OrcaProcessesInFolder([string]$folderPath) {
  $prefix = ($folderPath.TrimEnd('\') + '\').ToLowerInvariant()
  Get-CimInstance Win32_Process -Filter "Name='Orca.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.ExecutablePath -and $_.ExecutablePath.ToLowerInvariant().StartsWith($prefix) }
}

function Stop-OrcaProcessesInFolder([string]$folderPath) {
  $procs = Get-OrcaProcessesInFolder $folderPath
  foreach ($proc in $procs) {
    Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
  }
}

function Ensure-StartMenuShortcut {
  $programsDir = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
  $shortcutPath = Join-Path $programsDir 'Orca Custom.lnk'
  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut($shortcutPath)
  $shortcut.TargetPath = $distExe
  $shortcut.WorkingDirectory = $repoRoot
  $shortcut.IconLocation = "$distExe,0"
  $shortcut.Description = 'Orca Custom Fork'
  $shortcut.Save()
  Write-Host "[deploy] Start Menu shortcut ready: $shortcutPath" -ForegroundColor Cyan
}

function Find-VcVars64 {
  $candidates = @(
    'C:\Program Files (x86)\Microsoft Visual Studio\18\BuildTools\VC\Auxiliary\Build\vcvars64.bat',
    'C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat',
    'C:\Program Files\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat',
    'C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat',
    'C:\Program Files\Microsoft Visual Studio\2022\Professional\VC\Auxiliary\Build\vcvars64.bat',
    'C:\Program Files\Microsoft Visual Studio\2022\Enterprise\VC\Auxiliary\Build\vcvars64.bat'
  )
  foreach ($path in $candidates) {
    if (Test-Path $path) {
      return $path
    }
  }
  $vswhere = 'C:\Program Files (x86)\Microsoft Visual Studio\Installer\vswhere.exe'
  if (Test-Path $vswhere) {
    $installPath = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath 2>$null
    if ($installPath) {
      $vsPath = Join-Path $installPath 'VC\Auxiliary\Build\vcvars64.bat'
      if (Test-Path $vsPath) {
        return $vsPath
      }
    }
  }
  throw 'vcvars64.bat not found. Install Visual Studio C++ Build Tools.'
}

Write-Host "[deploy] Repo root: $repoRoot" -ForegroundColor Cyan

if (-not $SkipAssets) {
  Write-Host '[deploy] Building desktop assets (pnpm run build:desktop)...' -ForegroundColor Cyan
  pnpm run build:desktop
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }
}

Write-Host '[deploy] Ensuring Electron native runtime...' -ForegroundColor Cyan
pnpm run ensure:electron-runtime
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

# Clean up any stale staging folder before packaging.
if (Test-Path $stagingDir) {
  Stop-OrcaProcessesInFolder $stagingDir
  Start-Sleep -Milliseconds 300
  Remove-Item -LiteralPath $stagingDir -Recurse -Force -ErrorAction SilentlyContinue
}

$distRunning = @(Get-OrcaProcessesInFolder $distDir).Count -gt 0
$legacyNextRunning = @(Get-OrcaProcessesInFolder $legacyNextDir).Count -gt 0
$outputFolder = if ($distRunning) { 'dist-staging' } else { 'dist' }

$vcVars = Find-VcVars64
$env:ORCA_REUSE_PREPARED_NATIVE_RUNTIME = '1'

$builderArgs = '--config config/electron-builder.config.cjs --win --dir'
if ($outputFolder -ne 'dist') {
  $builderArgs += " -c.directories.output=$outputFolder"
}

$cargoBin = Join-Path $env:USERPROFILE '.cargo\bin'
if (Test-Path $cargoBin) {
  $env:PATH = "$cargoBin;$env:PATH"
}
$pnpmExe = (Get-Command pnpm -ErrorAction Stop).Source

Write-Host "[deploy] Packaging into $outputFolder\win-unpacked\Orca.exe..." -ForegroundColor Cyan
cmd /c "call `"$vcVars`" && `"$pnpmExe`" exec electron-builder $builderArgs"
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

Ensure-StartMenuShortcut

# Remove old dist-next folder if nothing is running from it.
if ((Test-Path $legacyNextDir) -and (-not $legacyNextRunning)) {
  Remove-Item -LiteralPath $legacyNextDir -Recurse -Force -ErrorAction SilentlyContinue
}

if (-not $distRunning) {
  Write-Host "[deploy] Build ready at $distExe" -ForegroundColor Green
  if (-not $NoRestart) {
    if ($legacyNextRunning) {
      Write-Host '[deploy] Closing legacy dist-next Orca and launching dist\win-unpacked\Orca.exe...' -ForegroundColor Yellow
      Stop-OrcaProcessesInFolder $legacyNextDir
      Start-Sleep -Milliseconds 800
      Remove-Item -LiteralPath $legacyNextDir -Recurse -Force -ErrorAction SilentlyContinue
    }
    Start-Process -FilePath $distExe
  }
  exit 0
}

# dist is currently open: spawn a detached swap helper to close dist, rename dist-staging -> dist, and relaunch.
$swapScriptPath = Join-Path $env:TEMP ("orca-custom-swap-" + [guid]::NewGuid().ToString('N') + '.ps1')
$relaunchLine = if ($NoRestart) { '' } else { "Start-Process -FilePath '$distExe'" }

$swapScript = @"
`$ErrorActionPreference = 'SilentlyContinue'
Start-Sleep -Seconds 1
`$distDir = '$distDir'
`$stagingDir = '$stagingDir'
`$prefix = (`$distDir.TrimEnd('\') + '\').ToLowerInvariant()

Get-CimInstance Win32_Process -Filter "Name='Orca.exe'" |
  Where-Object { `$_.ExecutablePath -and `$_.ExecutablePath.ToLowerInvariant().StartsWith(`$prefix) } |
  ForEach-Object { Stop-Process -Id `$_.ProcessId -Force -ErrorAction SilentlyContinue }

`$removed = `$false
for (`$i = 0; `$i -lt 30; `$i++) {
  if (-not (Test-Path -LiteralPath `$distDir)) {
    `$removed = `$true
    break
  }
  Remove-Item -LiteralPath `$distDir -Recurse -Force -ErrorAction SilentlyContinue
  if (-not (Test-Path -LiteralPath `$distDir)) {
    `$removed = `$true
    break
  }
  Start-Sleep -Milliseconds 500
}

if (`$removed -and (Test-Path -LiteralPath `$stagingDir)) {
  Rename-Item -LiteralPath `$stagingDir -NewName 'dist'
  $relaunchLine
}

Remove-Item -LiteralPath `$MyInvocation.MyCommand.Path -Force -ErrorAction SilentlyContinue
"@

Set-Content -LiteralPath $swapScriptPath -Value $swapScript -Encoding UTF8
Write-Host '[deploy] Build succeeded! Swapping dist-staging -> dist and restarting Orca Custom...' -ForegroundColor Green
Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList @(
  '-NoProfile',
  '-ExecutionPolicy',
  'Bypass',
  '-File',
  $swapScriptPath
)
