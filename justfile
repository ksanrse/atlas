# Короткие команды демо-цикла. Ничего ставить сверх `just`, Node и cargo не надо:
# скрипты в `scripts/` используют только встроенные модули Node.
#
#   just demo                  демо + hot reload экранов, без Engine
#   just demo-engine           демо на настоящем Engine с тестовой базой
#   just shot /tmp/x.png       снимок демо-окна
#   just run                   приложение против живого Engine
#   just package               готовое приложение в target/package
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

# Снимок окна: just shot /tmp/снимок.png
shot file="/tmp/atlas.png":
    node scripts/shot.mjs {{file}}

# Приложение против живого Engine.
run:
    cd ui && ~/.nsh/bin/nsh run

# Готовое приложение в target/package.
package:
    ~/.nsh/bin/nsh package "$PWD/ui" --target macos --sign - -o target/package

# Полный прогон Rust-тестов, с пределом 15 минут (первый прогон собирает раннер).
[unix]
test:
    scripts/test-all.sh
