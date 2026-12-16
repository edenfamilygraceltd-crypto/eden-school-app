Set-Location 'C:\Users\graph\Documents\directeur portaille'
Get-Item teacher_clean.html | Select-Object FullName,Length,LastWriteTime
Select-String -Path teacher_clean.html -Pattern 'navbar|nav-bar|sidebar|menu-toggle|logo|@media' | Select-Object -First 160 | ForEach-Object { "$($_.LineNumber): $($_.Line.Trim())" }
