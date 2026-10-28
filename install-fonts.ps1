param([string[]]$Families = @('StardosStencil','BowlbyOne','BarlowCondensed','Inter'))

$src = Join-Path $PSScriptRoot 'fonts'
if (-not (Test-Path $src)) {
  Write-Error "Font source directory not found: $src"
  exit 1
}
if (-not $env:LOCALAPPDATA) {
  Write-Error 'LOCALAPPDATA is not set; cannot install fonts per-user.'
  exit 1
}

$dest = Join-Path $env:LOCALAPPDATA 'Microsoft\Windows\Fonts'
New-Item -ItemType Directory -Force $dest | Out-Null
$reg = 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts'
if (-not (Test-Path $reg)) { New-Item -Path $reg -Force | Out-Null }

Add-Type -Namespace Win32 -Name FontApi -MemberDefinition @'
[DllImport("gdi32.dll", CharSet = CharSet.Unicode)] public static extern int AddFontResource(string lpFileName);
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int SendMessage(int hWnd, int Msg, int wParam, int lParam);
'@

$wanted = $Families | ForEach-Object { ($_ -replace '[^A-Za-z0-9]', '').ToLowerInvariant() }
$fonts = Get-ChildItem $src -Filter *.ttf | Where-Object {
  $n = ($_.BaseName -replace '[^A-Za-z0-9]', '').ToLowerInvariant()
  ($wanted | Where-Object { $n.StartsWith($_) }).Count -gt 0
}

if (-not $fonts) {
  Write-Output "No bundled fonts matched: $($Families -join ', ')"
  exit 0
}

foreach ($font in $fonts) {
  $target = Join-Path $dest $font.Name
  $upToDate = (Test-Path $target) -and
    ((Get-FileHash $font.FullName -Algorithm SHA256).Hash -eq (Get-FileHash $target -Algorithm SHA256).Hash)
  if (-not $upToDate) {
    try {
      Copy-Item $font.FullName $target -Force
    } catch {
      if (-not (Test-Path $target)) { throw }
      Write-Warning "Could not update $($font.Name) (in use); keeping the installed copy."
    }
  }
  $label = ($font.BaseName -replace '-', ' ') + ' (TrueType)'
  New-ItemProperty -Path $reg -Name $label -Value $target -PropertyType String -Force | Out-Null
  [Win32.FontApi]::AddFontResource($target) | Out-Null
  Write-Output "installed $($font.Name)"
}

[Win32.FontApi]::SendMessage(0xffff, 0x001D, 0, 0) | Out-Null
Write-Output 'Font cache notification sent.'
