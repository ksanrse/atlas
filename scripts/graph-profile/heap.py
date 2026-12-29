"""Who holds the profiled app's memory: live allocations from `malloc_history`
sorted by owner, and the regions `footprint` reports outside the heap."""

import re
import subprocess

MIB = 1 << 20
# The first rule that matches anywhere in the stack owns the allocation.
RULES = [
    ("Проверка: добавленный балласт", r"graph_profile7ballast|graph_profile::ballast|ballast@graph_profile"),
    ("Сцена gpui (примитивы, копии, дерево границ)", r"5scene|[ @]scene\.rs|11bounds_tree|bounds_tree\.rs"),
    ("Metal: данные отрисовки в куче", r"metal_renderer|AGXMetal|IOGPU"),
    ("JS: копии заметок, переданные экрану", r"json_value|payload_object|dispatch_event"),
    ("JS: прочее (код экрана)", r"nsh_js|JS_[A-Z]|quickjs"),
    ("Тексты заметок в Rust (дерево serde_json)", r"demo_doc|stress_notes|demo_notes|5store5notes"),
    ("Расчёт сил (graph_sim, поток раскладки)", r"graph_sim|graph_layout"),
    ("Граф: лента (id, подписи, связи, карты)", r"graph_feed"),
    ("Граф: модель (копии id и подписей, соседи, радиусы)", r"graph_model|graph_widget|graph_paint|5graph"),
    ("Передача заметок экрану: временный JSON", r"emit_notes|note_json|serde_json"),
    ("Текст и шрифты", r"text_system|line_layout|CoreText|CTFont|libicu|HarfBuzz"),
    ("gpui и nsh: прочее", r"4gpui|8nsh_base|nsh_platform"),
    ("macOS и прочее", r"."),
]


def owners(history):
    held = {}
    for line in history.splitlines():
        found = re.match(r"\d+ calls? for (\d+) bytes: (.*)", line)
        # Only heap calls: GPU buffers and mapped files are counted as regions.
        if not found or "libsystem_malloc" not in found[2].rstrip().split(" | ")[-1]:
            continue
        name = next(name for name, rule in RULES if re.search(rule, found[2]))
        held[name] = held.get(name, 0) + int(found[1])
    return held


def regions(pid):
    """Dirty MiB by category, and the footprint, as `footprint` reports them."""
    text = subprocess.run(["footprint", "-p", str(pid)], capture_output=True, text=True).stdout
    unit = {"B": 1 / MIB, "KB": 1 / 1024, "MB": 1, "GB": 1024}
    total = re.search(r"Footprint: ([\d.]+) (B|KB|MB|GB)", text)
    dirty = {}
    for size, scale, name in re.findall(
        r"^ *([\d.]+) (B|KB|MB|GB) +[\d.]+ \w+ +[\d.]+ \w+ +\d+ +(.+)$", text, re.M
    ):
        # The closing row repeats the sum of the others.
        if name.strip() != "TOTAL":
            dirty[name.strip()] = float(size) * unit[scale]
    return float(total[1]) * unit[total[2]], dirty


def table(history, footprint, dirty, counted, notes):
    held = {name: size / MIB for name, size in owners(history).items()}
    heap_dirty = sum(dirty.pop(name, 0) for name in ("Malloc Small", "Malloc Large", "Malloc Tiny", "Malloc Nano"))
    rows = sorted(held.items(), key=lambda row: -row[1])
    rows.append(("Аллокатор: занято минус запрошено", heap_dirty - sum(held.values())))
    for name, label in (
        ("IOAccelerator (graphics)", "Память GPU (буферы Metal, текстуры)"),
        ("IOSurface", "IOSurface (кадры окна)"),
        ("Owned physical footprint (unmapped)", "Unmapped, владелец не опознан"),
        ("Performance Tool Data", "Учёт самого замера"),
    ):
        rows.append((label, dirty.pop(name, 0)))
    rows.append(("Прочие области (код, стеки, метаданные)", sum(dirty.values())))
    rows.append(("Неучтённый остаток", footprint - sum(size for _, size in rows)))
    out = ["| Владелец | МиБ | байт на заметку |", "|---|---:|---:|"]
    out += [f"| {name} | {size:.1f} | {size * MIB / notes:.0f} |" for name, size in rows]
    out.append(f"| Всего (footprint) | {footprint:.0f} | {footprint * MIB / notes:.0f} |")
    out += ["", "Счётчики в коде (запрошенные байты, входят в строки выше):", ""]
    out += ["| Структура | МиБ | байт на заметку |", "|---|---:|---:|"]
    out += [f"| {name} | {size / MIB:.1f} | {size / notes:.0f} |" for name, size in counted]
    return "\n".join(out)
