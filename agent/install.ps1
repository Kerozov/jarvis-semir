# Инсталира програмата на Jarvis на Windows. Без администраторски права.
# Пуска се с командата от таблото: Още, Компютри, Свържи.
& {
  $ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $url = '__URL__'; $code = $env:JARVIS_CODE; $dir = Join-Path $env:USERPROFILE '.jarvis'
  if (-not $code) { Write-Host 'Липсва код. Копирай цялата команда от таблото.'; return }
  $run = Join-Path $dir 'run.ps1'; $agent = Join-Path $dir 'agent.mjs'; $new = Join-Path $dir 'agent.nova.mjs'; $file = Join-Path $dir 'config.json'
  $psArgs = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$run`""
  # Старата програма спира чак когато новото е готово. Не стане ли нещо, тя се пуска пак.
  $stop = { Get-CimInstance Win32_Process -Filter "Name='powershell.exe' OR Name='node.exe'" | Where-Object { $_.CommandLine -like "*$dir\run.ps1*" -or $_.CommandLine -like "*$dir\agent.mjs*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; Start-Sleep 1 }
  $start = { Start-Process powershell.exe -ArgumentList $psArgs -WindowStyle Hidden }
  $stopped = $false
  try {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $utf8 = New-Object Text.UTF8Encoding($false)
    $node = Join-Path $dir 'node\node.exe'; $ok = $false
    if (Test-Path $node) { $ok = [int]((& $node -v).TrimStart('v').Split('.')[0]) -ge 24 }
    if (-not $ok) {
      Write-Host '1/3 Свалям Node (само за Jarvis)...'
      $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
      $sums = (Invoke-WebRequest -UseBasicParsing 'https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt').Content
      if ($sums -is [byte[]]) { $sums = [Text.Encoding]::UTF8.GetString($sums) }
      $line = @($sums -split "`n" | Where-Object { $_ -match "node-v[\d.]+-win-$arch\.zip$" })[0].Trim() -split '\s+'
      $zip = Join-Path $env:TEMP $line[1]; $tmp = Join-Path $env:TEMP ('jarvis-' + [guid]::NewGuid().ToString('N'))
      Invoke-WebRequest -UseBasicParsing "https://nodejs.org/dist/latest-v24.x/$($line[1])" -OutFile $zip
      if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $line[0]) { throw 'Свалянето е повредено. Опитай пак.' }
      Expand-Archive $zip $tmp -Force
      New-Item -ItemType Directory -Force -Path (Join-Path $dir 'node') | Out-Null
      $stopped = $true; & $stop
      Copy-Item (Join-Path @(Get-ChildItem $tmp -Directory)[0].FullName '*') (Join-Path $dir 'node') -Recurse -Force
    }
    Write-Host '2/3 Свързвам компютъра с таблото...'
    Invoke-WebRequest -UseBasicParsing "$url/agent/agent.mjs" -OutFile $new
    & $node --check $new
    if ($LASTEXITCODE -ne 0) { throw 'Програмата се свали повредена. Пусни командата пак.' }
    try { $pair = Invoke-RestMethod -Method Post -Uri "$url/agent/pair" -ContentType 'application/json' -Body (@{ code = $code } | ConvertTo-Json) }
    catch { throw 'Кодът е изтекъл или няма връзка с таблото. Вземи нова команда от таблото.' }
    $work = $null
    if (Test-Path $file) { try { $work = ([IO.File]::ReadAllText($file) | ConvertFrom-Json).work } catch { } }   # повредени настройки не спират новото инсталиране: кодът вече е използван
    $cfg = @{ url = $url; token = $pair.token; name = $pair.name; path = $env:PATH }; if ($work) { $cfg.work = $work }
    [IO.File]::WriteAllText($file, ($cfg | ConvertTo-Json), $utf8)
    & icacls $dir /inheritance:r /grant:r "$($env:USERNAME):(OI)(CI)F" | Out-Null
    Write-Host '3/3 Пускам програмата...'
    $stopped = $true; & $stop
    foreach ($x in 'proba.json', 'obnova.json') { Remove-Item (Join-Path $dir $x) -Force -ErrorAction SilentlyContinue }
    Copy-Item $new $agent -Force; Remove-Item $new -Force -ErrorAction SilentlyContinue
    [IO.File]::WriteAllText($run, "Set-Location `$PSScriptRoot`r`nwhile (`$true) { & `"`$PSScriptRoot\node\node.exe`" `"`$PSScriptRoot\agent.mjs`" *> `$null; Start-Sleep 5 }`r`n", $utf8)
    Set-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'Jarvis' -Value "powershell.exe $psArgs"
    & $start
    $env:PATH += ";$env:USERPROFILE\.local\bin;$env:APPDATA\npm"
    foreach ($c in 'claude', 'codex') { if (-not (Get-Command $c -ErrorAction SilentlyContinue)) { Write-Host "Внимание: не намирам $c на този компютър. Инсталирай го и влез в акаунта. Jarvis ще го открие сам до минута." } }
    Write-Host "Готово. Виж таблото: $url"
  } catch {
    Write-Host "Не стана: $($_.Exception.Message)" -ForegroundColor Red
    if ($stopped -and (Test-Path $run) -and (Test-Path $file) -and (Test-Path $agent)) { & $start; Write-Host 'Старата програма е пусната отново.' }
  }
  finally { Remove-Item Env:JARVIS_CODE -ErrorAction SilentlyContinue }
}
