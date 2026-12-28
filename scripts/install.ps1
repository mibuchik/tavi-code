$ErrorActionPreference = "Stop"

$Repo = "mibuchik/tavi-code"
$Release = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/latest" -Headers @{ "User-Agent" = "tavi-code-installer" }
$Tag = $Release.tag_name
$Ver = $Tag.TrimStart("v")
$Base = "https://github.com/$Repo/releases/download/$Tag"
$InstallDir = Join-Path $env:LOCALAPPDATA "tavi-code"

$TmpDir = Join-Path $env:TEMP "tavi-code-install-$PID"
New-Item -ItemType Directory -Force -Path $TmpDir | Out-Null

try {
    $SumsPath = Join-Path $TmpDir "SHA256SUMS.txt"
    Invoke-WebRequest -Uri "$Base/SHA256SUMS.txt" -OutFile $SumsPath -UseBasicParsing
    $Sums = Get-Content $SumsPath
    $Expected = $null
    foreach ($Binary in @("tavi", "xall")) {
        $Asset = "$Binary-code-$Ver-win-x64.zip"
        $Line = $Sums | Where-Object { $_ -match "^([0-9A-Fa-f]{64})\s+\*?$([regex]::Escape($Asset))$" } | Select-Object -First 1
        if ($Line) {
            $Expected = $Line.Substring(0, 64).ToLowerInvariant()
            break
        }
    }
    if (-not $Expected) { throw "No Windows x64 checksum for $Tag" }
    Write-Host "[tavi-code] Downloading $Asset ($Tag)..."
    $ZipPath = Join-Path $TmpDir $Asset
    Invoke-WebRequest -Uri "$Base/$Asset" -OutFile $ZipPath -UseBasicParsing

    $Actual = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToLower()
    if (-not $Expected -or $Expected -ne $Actual) {
        throw "SHA-256 verification failed! expected=$Expected actual=$Actual"
    }

    New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
    Expand-Archive -LiteralPath $ZipPath -DestinationPath $TmpDir -Force
    $Target = Join-Path $InstallDir "tavi.exe"
    Copy-Item -LiteralPath (Join-Path $TmpDir "$Binary.exe") -Destination $Target -Force
    $AliasPath = Join-Path $InstallDir "xall.cmd"
    if (-not (Test-Path $AliasPath)) {
        Set-Content -Path $AliasPath -Value '@"%~dp0tavi.exe" %*' -Encoding ASCII
    }

    $UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
    if ($UserPath -notlike "*$InstallDir*") {
        $NewPath = if ($UserPath) { "$UserPath;$InstallDir" } else { $InstallDir }
        [Environment]::SetEnvironmentVariable("Path", $NewPath, "User")
        Write-Host "[tavi-code] Added $InstallDir to your User PATH (restart terminal to use 'tavi')."
    }
    Write-Host "[tavi-code] Installed $Tag (SHA-256 verified) -> $(Join-Path $InstallDir 'tavi.exe')"
} finally {
    Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $TmpDir
}
