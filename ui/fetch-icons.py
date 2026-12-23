#!/usr/bin/env python3
"""Downloads the icon sources listed in icons.json into ../assets/icons,
then regenerates ui/icons.ts via prepare-assets.py.

Two source kinds:
  svg-folder  — raw SVG files at <url><name>.svg (Hugeicons static, Kubai)
  esm-module  — Hugeicons core-free JS modules at <url><Name>Icon.js,
                converted to SVG here (the static package lacks a few names)

Painted colors are normalized to currentColor: Glyph tints by alpha, so the
hardcoded #141B34 of the Hugeicons static files must not survive into the
assets. Stale files in assets/icons that no source references are removed.
"""

import json
import os
import re
import subprocess
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ASSETS = os.path.join(ROOT, "assets", "icons")


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "curl/8.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode()


def normalize_colors(svg):
    # Any painted stroke/fill that is not none/currentColor becomes currentColor.
    return re.sub(
        r'(stroke|fill)="(?!none"|currentColor")[^"]*"',
        r'\1="currentColor"',
        svg,
    )


def esm_module_to_svg(js):
    """Converts a Hugeicons core-free ESM icon module to an SVG document."""
    arr_text = js[js.index("["): js.rindex("]") + 1]
    arr_text = re.sub(r"([{,]\s*)([A-Za-z]+)\s*:", r'\1"\2":', arr_text)
    nodes = json.loads(arr_text)
    children = []
    for tag, attrs in nodes:
        parts = []
        for k, v in attrs.items():
            if k == "key":
                continue
            k2 = re.sub(r"([A-Z])", lambda m: "-" + m.group(1).lower(), k)
            parts.append(f'{k2}="{v}"')
        children.append(f"<{tag} {' '.join(parts)}/>")
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" '
        'viewBox="0 0 24 24" fill="none">\n'
        + "\n".join(children)
        + "\n</svg>\n"
    )


def main():
    spec = json.load(open(os.path.join(HERE, "icons.json")))
    os.makedirs(ASSETS, exist_ok=True)
    referenced = set()

    for section, cfg in spec.items():
        if section == "local":
            for key, filename in cfg.items():
                referenced.add(filename)
                print(f"  {key} <- local/{filename}")
            continue
        kind = cfg["kind"]
        for key, name in cfg["names"].items():
            if kind == "svg-folder":
                svg = fetch(f"{cfg['url']}{name}.svg")
            elif kind == "esm-module":
                # The asset file keeps the kebab-case name (case-insensitive
                # filesystems conflate Palette.svg with palette.svg); the
                # module name is derived from it: notebook-text -> NotebookText.
                module = "".join(w.capitalize() for w in name.split("-"))
                svg = esm_module_to_svg(fetch(f"{cfg['url']}{module}Icon.js"))
            else:
                raise SystemExit(f"unknown kind {kind!r} in section {section!r}")
            svg = normalize_colors(svg)
            if not svg.endswith("\n"):
                svg += "\n"
            filename = f"{name}.svg"
            with open(os.path.join(ASSETS, filename), "w") as f:
                f.write(svg)
            referenced.add(filename)
            print(f"  {key} <- {section}/{name}")

    for filename in sorted(os.listdir(ASSETS)):
        if filename.endswith(".svg") and filename not in referenced:
            os.remove(os.path.join(ASSETS, filename))
            print(f"  removed stale assets/icons/{filename}")

    subprocess.run(
        [sys.executable, os.path.join(HERE, "prepare-assets.py")], check=True
    )


if __name__ == "__main__":
    main()
