$ErrorActionPreference = 'Stop'
$p = 'C:\Users\graph\Documents\directeur portaille'
$f = Join-Path $p 'index.html'
$backup = Join-Path $p ('index.html.local-backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
Copy-Item -LiteralPath $f -Destination $backup
git -C $p fetch origin main
if ($LASTEXITCODE -ne 0) { throw 'Git fetch failed' }
git -C $p checkout origin/main -- index.html
if ($LASTEXITCODE -ne 0) { throw 'Checkout index.html failed' }
Write-Output ('LOCAL_BACKUP=' + $backup)
git -C $p status --short -- index.html
git -C $p diff --stat -- index.html
git -C $p rev-parse origin/main:index.html