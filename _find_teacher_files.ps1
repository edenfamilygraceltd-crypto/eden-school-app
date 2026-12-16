Get-ChildItem 'C:\Users\graph\Documents\directeur portaille' -Recurse -File -Filter '*teacher*.html' -ErrorAction SilentlyContinue | Select-Object -First 40 FullName,Length,LastWriteTime
