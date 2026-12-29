"""Where the profiled app's frames go: the `PROF` lines of the app and of the
Metal hook, and what `sample` saw on the main thread."""

import bisect
import re

APP = ("sync", "fit", "surface", "transform", "edges", "nodes", "captions")
ROWS = [
    ("sync", "Чтение положений"),
    ("fit", "Камера: вписать граф"),
    ("surface", "Своя поверхность: буферы и кодирование"),
    ("transform", "Преобразование камеры"),
    ("edges", "Рёбра (с отсечением)"),
    ("nodes", "Кружки (с отсечением)"),
    ("captions", "Подписи"),
    ("app", "Всего в коде графа"),
    ("after", "gpui после графа: сортировка сцены и прочее"),
    ("encode", "Кодирование Metal (CPU)"),
    ("rest", "Остаток (ожидание, простой)"),
    ("interval", "Между кадрами окна на экране"),
    ("graph", "Между кадрами поверхности графа"),
    ("wait", "внутри: ожидание drawable"),
    ("gpu", "параллельно: время GPU"),
    ("cull_probe", "отдельно: одно отсечение"),
    ("hit", "отдельно: узел под курсором"),
]
# Inclusive shares of the main thread, by symbol.
SAMPLES = [
    ("Scene::finish (сортировка)", r"Scene\S*finish|sort_in_drawing_order"),
    ("Scene: вставка примитивов", r"insert_primitive"),
    ("MetalRenderer::draw", r"MetalRenderer\S*draw"),
    ("nextDrawable", r"nextDrawable"),
    ("Формирование строк", r"shape_line|layout_line"),
    ("Поворот и растеризация рёбер", r"paint_svg"),
    ("Сон в цикле событий", r"mach_msg2_trap"),
]


def part(values, share):
    values = sorted(values)
    return values[min(len(values) - 1, int(len(values) * share))]


def frames(log):
    """Per phase, per stage, the values of each frame."""
    painted, marks, shown, phase = [], {"wait": [], "encode": [], "gpu": []}, {}, None
    for line in log.splitlines():
        if found := re.search(r"PROF frame (\w+) ([\d.]+) (.*)", line):
            phase = found[1]
            stages = {k: float(v) for k, v in re.findall(r"(\w+)=([\d.]+)", found[3])}
            painted.append((float(found[2]), phase, stages))
        elif found := re.search(r"PROF (wait|encode|gpu) ([\d.]+) ([\d.]+)", line):
            marks[found[1]].append((float(found[2]), float(found[3])))
        elif (found := re.search(r"PROF present ([\d.]+) (\d+)", line)) and phase:
            shown.setdefault((phase, int(found[2])), []).append(float(found[1]))
    for name in marks:
        marks[name].sort()
    out = {}
    for i, (at, phase, stages) in enumerate(painted):
        until = painted[i + 1][0] if i + 1 < len(painted) else at + 5
        row = dict(stages, app=sum(stages.get(k, 0) for k in APP))
        for name, list_ in marks.items():
            inside = list_[bisect.bisect_left(list_, (at,)) : bisect.bisect_left(list_, (until,))]
            if inside:
                # A frame may hold a small flush buffer beside its own.
                stamp, row[name] = max(inside, key=lambda mark: mark[1])
                if name == "encode":
                    row["after"] = (stamp - at) * 1000
        for name, value in row.items():
            out.setdefault(phase, {}).setdefault(name, []).append(value)
    # The window is the widest layer; the graph's surface is narrower.
    window = max((width for _, width in shown), default=0)
    for (phase, width), times in shown.items():
        times.sort()
        gaps = [(b - a) * 1000 for a, b in zip(times, times[1:])]
        if gaps and phase in out:
            out[phase]["interval" if width == window else "graph"] = gaps
    for stages in out.values():
        if "interval" in stages:
            known = sum(part(stages[k], 0.5) for k in ("app", "after", "encode") if k in stages)
            stages["rest"] = [part(stages["interval"], 0.5) - known]
    return out


def sampled(text):
    """Share of the main thread's samples inside each kind of symbol."""
    graph = text.split("Call graph:", 1)[-1].split("Total number in stack", 1)[0]
    total, held, open_, main = 0, {name: 0 for name, _ in SAMPLES}, [], False
    for line in graph.splitlines():
        found = re.match(r"^([ +!:|]*)(\d+) (.*)", line)
        if not found:
            continue
        depth, count, symbol = len(found[1]), int(found[2]), found[3]
        if symbol.startswith("Thread_"):
            main = "main-thread" in symbol or symbol.endswith(": main")
            total, open_ = (count, []) if main else (total, [])
            continue
        if not main:
            continue
        while open_ and open_[-1][0] >= depth:
            open_.pop()
        above = {name for _, names in open_ for name in names}
        names = {name for name, rule in SAMPLES if re.search(rule, symbol)}
        for name in names - above:
            held[name] += count
        open_.append((depth, names))
    return {name: 100 * count / total for name, count in held.items()} if total else {}


def table(log, sample):
    phases = frames(log)
    order = [p for p in ("layout", "rest", "pan", "zoom", "drag", "after") if p in phases]
    out = ["Время, мс: медиана / p95.", ""]
    out += ["| Этап | " + " | ".join(order) + " |", "|---|" + "---:|" * len(order)]
    for key, label in ROWS:
        cells = []
        for phase in order:
            values = phases[phase].get(key)
            cells.append(f"{part(values, 0.5):.2f} / {part(values, 0.95):.2f}" if values else "-")
        out.append(f"| {label} | " + " | ".join(cells) + " |")
    out.append("| кадров | " + " | ".join(str(len(phases[p].get("app", []))) for p in order) + " |")
    out += ["", "Главный поток во время тура (`sample` 6 с, доли включают вложенное):", ""]
    out += [f"- {name}: {share:.0f}%" for name, share in sampled(sample).items()]
    out += ["", "Поток раскладки (тики, мс):", ""]
    out += [f"- {line}" for line in re.findall(r"PROF layout (.*)", log)] or ["- не остановился"]
    return "\n".join(out)
