# Короткие команды демо-цикла. Ничего ставить сверх `just`, Node и cargo не надо:
# скрипты в `scripts/` используют только встроенные модули Node.
#
#   just demo                  демо + hot reload экранов, без Engine
#   just demo-engine           демо на настоящем Engine с тестовой базой
#   just demo-off              то же, но окно вне экрана и без фокуса
#   just demo-watch            пересборка окна при правках в src/, assets/, windows/
#   just shot /tmp/x.png       снимок демо-окна
#   just run                   приложение против живого Engine
#   just demo-app              демо без hot reload
#   just test                  полный прогон Rust-тестов
#
# `just` не дописывает лишние флаги в конец рецепта, поэтому у каждой формы
# вызова своя задача.

# Демо с горячей перезагрузкой экранов: поднимает dev-сервер и запускает Atlas.
demo:
    node scripts/demo-dev.mjs

# Демо на настоящем Engine: своя наполненная база в .dev/engine.
# `just demo-engine --reset` наполняет её заново.
demo-engine *flags:
    node scripts/demo-dev.mjs --engine {{flags}}

# То же, но окно уходит за край экрана и не берёт фокус: для снимков агента.
demo-off:
    node scripts/demo-dev.mjs --offscreen

# Демо, которое пересобирает и перезапускает окно на правках в src/.
demo-watch:
    node scripts/demo-dev.mjs --watch

# Снимок окна: just shot /tmp/снимок.png
shot file="/tmp/atlas.png":
    node scripts/shot.mjs {{file}}

# Приложение против живого Engine.
run:
    cargo run --bin atlas

# Демо без hot reload и без dev-сервера.
[unix]
demo-app:
    ATLAS_DEMO=1 cargo run --bin atlas

# То же в Windows: `set` ставит переменную для этой строки.
[windows]
demo-app:
    cmd /c "set ATLAS_DEMO=1&& cargo run --bin atlas"

# Полный прогон Rust-тестов, с пределом 180 с.
[unix]
test:
    scripts/test-all.sh
