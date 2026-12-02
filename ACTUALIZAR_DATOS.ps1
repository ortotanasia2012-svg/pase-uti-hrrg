# Extrae el contenido de AntibioticApp desde el .xapk/.apk y regenera data\abxapp_data.js
# Uso: clic derecho > Ejecutar con PowerShell  (o: powershell -ExecutionPolicy Bypass -File ACTUALIZAR_DATOS.ps1 -Origen "ruta\al\archivo.xapk")
param([string]$Origen = "$env:USERPROFILE\Downloads\AntibioticApp+3.0_3.0.5_APKPure.xapk")

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$tmp = Join-Path $env:TEMP 'abxapp_extract'
Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $tmp | Out-Null

if (!(Test-Path $Origen)) { throw "No se encontró el archivo: $Origen" }

$apk = $Origen
if ($Origen -like '*.xapk') {
  $z = [IO.Compression.ZipFile]::OpenRead($Origen)
  $entry = $z.Entries | Where-Object { $_.FullName -match '\.apk$' -and $_.FullName -notmatch '^config\.' } | Sort-Object Length -Descending | Select-Object -First 1
  $apk = Join-Path $tmp 'base.apk'
  [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $apk, $true)
  $z.Dispose()
}

$a = [IO.Compression.ZipFile]::OpenRead($apk)
$a.Entries | Where-Object { $_.FullName -like 'res/raw/*_v2.json' } | ForEach-Object {
  [IO.Compression.ZipFileExtensions]::ExtractToFile($_, (Join-Path $tmp $_.Name), $true)
}
$a.Dispose()

node (Join-Path $root 'tools\build_data.js') $tmp (Join-Path $root 'data\abxapp_data.js')
Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
Write-Host 'Listo. Recargá la web con Ctrl+F5.'
