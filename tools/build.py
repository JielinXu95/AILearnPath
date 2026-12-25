# Copyright 2026 Jielin Xu
# SPDX-License-Identifier: Apache-2.0
"""Bundle the local course and labs. No package manager or network needed."""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read(name):
    return (ROOT / name).read_text(encoding="utf-8")


def scripts():
    labs = {p.name: read(p) for p in sorted((ROOT / "labs").glob("*.py"))}
    return "window.LABS = " + json.dumps(labs, ensure_ascii=False, indent=2) + ";\n"


def bundle(out):
    text = scripts()
    (ROOT / "data/scripts.js").write_text(text, encoding="utf-8", newline="\n")
    html = read("index.html").replace('<link rel="stylesheet" href="assets/style.css">',
                                      "<style>" + read("assets/style.css") + "</style>")
    for name in ["data/course.js", "data/scripts.js", "assets/tutor.js", "assets/app.js"]:
        tag = f'<script src="{name}"></script>'
        if html.count(tag) != 1:
            raise ValueError(f"Missing or duplicate script: {name}")
        js = read(name).replace("</script", r"<\/script")
        html = html.replace(tag, f"<script>\n{js}\n</script>")
    notice = read("NOTICE") + "\n" + read("LICENSE")
    html = html.replace("</body>", "<!--\n" + notice + "\n-->\n</body>")
    out.parent.mkdir(exist_ok=True, parents=True)
    out.write_text(html, encoding="utf-8", newline="\n")
    print(out)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "dist/AILearnPath.html")
    bundle(parser.parse_args().output)
