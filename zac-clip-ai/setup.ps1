# ZAC CLIP AI setup for Windows. Safe to run again: it only adds what is missing.
param([ValidateSet("ask", "server", "worker")][string]$Role = "ask", [switch]$NoAutostart, [switch]$NoOllama)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

function Say($t) { Write-Host "`n$t" -ForegroundColor Cyan }
function Update-Path {
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}
function Install-App($Command, $Id, $Name) {
    if (Get-Command $Command -ErrorAction SilentlyContinue) { Write-Host "$Name is already installed"; return }
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { throw "$Name is missing and winget is not available. Install $Name by hand, then run setup again." }
    Say "Installing $Name"
    winget install --id $Id --exact --source winget --accept-package-agreements --accept-source-agreements
    Update-Path
    if (-not (Get-Command $Command -ErrorAction SilentlyContinue)) { Write-Warning "$Name was installed, but this window cannot see it yet. If setup stops, close the window and run it again." }
}
function Find-Python {
    foreach ($v in "3.13", "3.12") {
        if (Get-Command py -ErrorAction SilentlyContinue) {
            $found = & { $ErrorActionPreference = "Continue"; & py "-$v" -c "import sys; print(sys.executable)" 2>$null }
            if ($LASTEXITCODE -eq 0 -and $found) { return "$found".Trim() }
        }
    }
    return $null
}

if ($Role -eq "ask") {
    Write-Host "Which computer is this?"
    Write-Host "  1  Main computer (OMEN): runs the dashboard and the heavy work"
    Write-Host "  2  Helper computer (ROG Ally): takes light work from the main computer"
    $Role = if ((Read-Host "Type 1 or 2") -eq "2") { "worker" } else { "server" }
}

$python = Find-Python
if (-not $python) {
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { throw "Python is missing. Install Python 3.13 from python.org, then run setup again." }
    Say "Installing Python 3.13"
    winget install --id Python.Python.3.13 --exact --source winget --accept-package-agreements --accept-source-agreements
    Update-Path
    $python = Find-Python
    if (-not $python) { throw "Python was installed. Close this window and run setup.bat again so Windows can find it." }
}
Install-App "ffmpeg" "Gyan.FFmpeg" "FFmpeg"
if ($Role -eq "server") { Install-App "deno" "DenoLand.Deno" "Deno (needed for YouTube links)" }
if (-not $NoOllama) { Install-App "ollama" "Ollama.Ollama" "Ollama (free local language model)" }

Say "Installing the app"
if (-not (Test-Path ".venv\Scripts\python.exe")) { & $python -m venv .venv; if ($LASTEXITCODE) { throw "Could not create the Python environment" } }
$py = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"
& $py -m pip install --quiet --upgrade pip
& $py -m pip install --quiet -r requirements.txt
if ($LASTEXITCODE) { throw "Installing Python packages failed. Check your internet connection and run setup again." }
if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) {
    Say "NVIDIA card found, installing the graphics libraries (about 1 GB)"
    & $py -m pip install --quiet -r requirements-gpu.txt
    if ($LASTEXITCODE) { Write-Warning "The graphics libraries did not install. Speech recognition will use the processor." }
}

if (-not $NoOllama -and (Get-Command ollama -ErrorAction SilentlyContinue)) {
    $model = if ($Role -eq "server") { "qwen3:8b" } else { "qwen3:4b" }
    Say "Downloading the $model language model (free, several GB, one time)"
    & { $ErrorActionPreference = "Continue"; & ollama pull $model }
    if ($LASTEXITCODE) { Write-Warning "The model did not download. Titles still work without it. Later you can run: ollama pull $model" }
}

if ($Role -eq "server") {
    Say "Letting your other devices reach the dashboard (Windows will ask for permission)"
    $rule = "if (-not (Get-NetFirewallRule -DisplayName 'ZAC CLIP AI' -ErrorAction SilentlyContinue)) { New-NetFirewallRule -DisplayName 'ZAC CLIP AI' -Direction Inbound -Protocol TCP -LocalPort 8420 -Profile Private -Action Allow }"
} else {
    Say "Letting this computer find the main one (Windows will ask for permission)"
    $rule = "if (-not (Get-NetFirewallRule -DisplayName 'ZAC CLIP AI worker' -ErrorAction SilentlyContinue)) { New-NetFirewallRule -DisplayName 'ZAC CLIP AI worker' -Direction Inbound -Protocol UDP -LocalPort 8421 -Profile Private -Action Allow }"
}
try { Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList "-NoProfile", "-Command", "`"$rule`"" }
catch { Write-Warning "The firewall was not changed. Everything on this computer works, but other devices may not connect." }

$bat = if ($Role -eq "server") { "start.bat" } else { "start-worker.bat" }
if (-not $NoAutostart -and (Read-Host "Start automatically when you sign in to Windows? (y/n)") -eq "y") {
    $link = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath("Startup")) "ZAC CLIP AI.lnk"))
    $link.TargetPath = Join-Path $PSScriptRoot $bat
    $link.WorkingDirectory = $PSScriptRoot
    $link.WindowStyle = 7
    $link.Save()
}

Say "Checking everything"
& $py -m zacclip doctor
Say "Measuring this computer (about a minute)"
& $py -m zacclip benchmark
Say "Done. Double-click $bat to begin."
