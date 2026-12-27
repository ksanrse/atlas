# Downloads the icon sources listed in ui/icons.json into ../assets/icons,
# then regenerates ui/icons.ts. The implementation lives in fetch-icons.py
# (Python 3, runs on macOS and Linux); this wrapper keeps the old entry
# point working. Sources: Hugeicons free (MIT) static SVGs and core-free ESM
# modules, Kubai (ISC) for the few names Hugeicons lacks, local SVGs.
& python3 (Join-Path $PSScriptRoot 'fetch-icons.py')
exit $LASTEXITCODE
