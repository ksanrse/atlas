# Turns the SVGs in ../assets/icons into ui/icons.ts, the data URIs the UI
# draws them from. The implementation lives in prepare-assets.py (Python 3);
# this wrapper keeps the old entry point working. Run fetch-icons.py after
# changing icons.json, or this directly after editing an SVG by hand.
& python3 (Join-Path $PSScriptRoot 'prepare-assets.py')
exit $LASTEXITCODE
