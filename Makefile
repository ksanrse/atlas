# Short entry points for the demo cycle. Nothing here needs pnpm or npm: the
# scripts under scripts/ use only Node's own modules.
#
#   make demo                  demo with hot reload, no Engine
#   make demo-off              the same, but the window goes off screen and
#                              takes no focus (for the agent's screenshots)
#   make demo-watch            rebuild and restart the window on src/ edits too
#   make shot FILE=/tmp/x.png  snapshot of the demo window
#   make run                   the app against a live Engine
#   make demo-app              demo without hot reload
#   make test                  one full Rust test run
#
# Windows has no `make`: use `node scripts/demo-dev.mjs` and
# `node scripts/shot.mjs` there.

FILE ?= /tmp/atlas.png

.PHONY: demo demo-off demo-watch shot run demo-app test

demo:
	node scripts/demo-dev.mjs

demo-off:
	node scripts/demo-dev.mjs --offscreen

demo-watch:
	node scripts/demo-dev.mjs --watch

shot:
	node scripts/shot.mjs $(FILE)

run:
	cargo run --bin atlas

demo-app:
	ATLAS_DEMO=1 cargo run --bin atlas

test:
	scripts/test-all.sh
