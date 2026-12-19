# Run from a checkout with Node, Go and an x64 MinGW-w64 toolchain.
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Push-Location $PSScriptRoot
try {
    $env:VITE_DEMO = 'false'
    $env:CGO_ENABLED = '1'
    $env:GOARCH = 'amd64'
    $env:GOOS = 'windows'
    $env:CC = 'gcc'
    if ((gcc -dumpmachine) -notmatch '^x86_64-w64-mingw32') { throw 'Expected x64 MinGW-w64 gcc' }
    npm ci --prefix ../web
    npm run build --prefix ../web -- --outDir ../desktop/dist --emptyOutDir
    windres -i app.rc -O coff -o icon_windows_amd64.syso
    go vet -tags production ./...
    $output = 'MochiDock-windows-amd64.exe'
    go build -tags production -mod=readonly -trimpath -ldflags '-s -w -H=windowsgui -extldflags=-static' -o $output .
    $checksum = (Get-FileHash $output -Algorithm SHA256).Hash.ToLowerInvariant()
    Set-Content -Path "$output.sha256" -Value "$checksum  $output" -Encoding ascii
} finally {
    Pop-Location
}
