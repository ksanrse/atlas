# Downloads the app's Kubai icons into ../assets/icons, then regenerates
# ui/icons.ts. The pairs live in ui/icons.json (key -> Kubai name), and the
# "folder" there picks the variant: svg (solid), svg-line, svg-soft or one of
# the duotone folders. https://icons.kubai.design lists every name and the
# styles it offers; the SVGs are 24x24 and painted with currentColor.
# Behind a proxy: pwsh -NoProfile -File ui/fetch-icons.ps1 -Proxy http://host:port
param(
    [string]$Proxy = $env:KUBAI_PROXY
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$spec = Get-Content (Join-Path $PSScriptRoot 'icons.json') -Raw | ConvertFrom-Json
$folder = $spec.kubai.folder
$curl = @('-sSL', '--fail', '--retry', '5', '--retry-all-errors', '--max-time', '120')
if ($Proxy) { $curl += @('-x', $Proxy) }
$tmp = Join-Path ([IO.Path]::GetTempPath()) "kubai-$([guid]::NewGuid())"
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
    $tarball = Join-Path $tmp 'kubai.tgz'
    $url = "https://registry.npmjs.org/$($spec.kubai.package)/-/$($spec.kubai.package)-$($spec.kubai.version).tgz"
    & curl.exe @curl $url -o $tarball
    if (-not (Test-Path $tarball)) { throw "failed to fetch $url" }
    & tar.exe -xzf $tarball -C $tmp
    if ($LASTEXITCODE -ne 0) { throw "failed to unpack $tarball" }
    foreach ($entry in $spec.kubai.names.PSObject.Properties) {
        $name = $entry.Value
        $src = Join-Path $tmp "package/$folder/$name.svg"
        if (-not (Test-Path $src)) { throw "no $folder/$name.svg in the package" }
        Copy-Item $src (Join-Path $root "assets/icons/$name.svg")
        Write-Host "  $($entry.Name) <- $name.svg ($folder)"
    }
    Copy-Item (Join-Path $tmp 'package/LICENSE') (Join-Path $root 'assets/icons/LICENSE')
} finally {
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
& (Join-Path $PSScriptRoot 'prepare-assets.ps1')
