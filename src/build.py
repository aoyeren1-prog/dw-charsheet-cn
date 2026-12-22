# -*- coding: utf-8 -*-
"""把 app_template.html、style.css、merge_rules.js 与 js/*.js 组装为单文件 HTML，并做 node --check 语法校验。"""
import os
import re
import subprocess
import sys
import tempfile

sys.stdout.reconfigure(encoding="utf-8")

BASE = os.path.dirname(os.path.abspath(__file__))
WORKSPACE = os.path.dirname(BASE)
TPL = os.path.join(BASE, "app_template.html")
CSS = os.path.join(BASE, "style.css")
MERGE_JS = os.path.join(BASE, "merge_rules.js")
JS_FILES = [
    "state.js",
    "markdown.js",
    "formula.js",
    "render_header.js",
    "render_areas.js",
    "render_ref.js",
    "events.js",
]
OUT = os.path.join(WORKSPACE, "地城世界车卡工具.html")

# 单向依赖分层（与拼接顺序一致）。规则：每个文件只能调用「同层或更下层」文件里定义的函数，
# 越层向上调用（下层调上层）视为构建失败。斜杠分组 = 同一层，层内允许互调。
LAYER_GROUPS = [
    ["merge_rules.js"],
    ["state.js"],
    ["markdown.js", "formula.js"],
    ["render_header.js", "render_areas.js", "render_ref.js"],
    ["events.js"],
]

with open(TPL, encoding="utf-8") as f:
    tpl = f.read()
with open(CSS, encoding="utf-8") as f:
    css = f.read().rstrip()
with open(MERGE_JS, encoding="utf-8") as f:
    merge_js = f.read().rstrip()

js_parts = []
js_src = {}
for name in JS_FILES:
    path = os.path.join(BASE, "js", name)
    with open(path, encoding="utf-8") as f:
        src = f.read().rstrip()
    js_src[name] = src
    js_parts.append(f"// ===== {name} =====\n" + src)
app_js = "\n\n".join(js_parts)

assert "__DW_DATA_JSON__" not in tpl, "模板不应再包含 __DW_DATA_JSON__ 占位符"
assert "/*__APP_CSS__*/" in tpl, "模板缺少 /*__APP_CSS__*/ 占位符"
assert "/*__MERGE_RULES_JS__*/" in tpl, "模板缺少 /*__MERGE_RULES_JS__*/ 占位符"
assert "/*__APP_JS__*/" in tpl, "模板缺少 /*__APP_JS__*/ 占位符"

full_script = merge_js + "\n\n" + app_js + "\n"

# ============ 跨文件单向依赖校验 ============
def _strip_comments(text):
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    text = re.sub(r"//[^\n]*", "", text)
    return text

def _func_defs(text):
    return set(re.findall(r"(?m)^\s*function\s+([A-Za-z_$][\w$]*)\s*\(", text))

def _func_calls(text):
    # 先把「function 名(」屏蔽掉，避免把函数声明当成对自己的调用
    masked = re.sub(r"\bfunction\s+[A-Za-z_$][\w$]*\s*\(", "function (", text)
    calls = []
    for ln, line in enumerate(masked.split("\n"), 1):
        for m in re.finditer(r"(?<![A-Za-z0-9_$.])([A-Za-z_$][\w$]*)\s*\(", line):
            calls.append((m.group(1), ln))
    return calls

def check_dependencies():
    layer_of = {}
    for li, names in enumerate(LAYER_GROUPS):
        for n in names:
            layer_of[n] = li
    ordered = [("merge_rules.js", merge_js)] + [(name, js_src[name]) for name in JS_FILES]

    defs_by_file = {name: _func_defs(content) for name, content in ordered}
    def_file = {}
    for name, _ in ordered:
        for fn in defs_by_file[name]:
            if fn in def_file:
                sys.stderr.write(f"依赖校验失败：函数 {fn}() 在 {def_file[fn]} 与 {name} 重复定义\n")
                sys.exit(1)
            def_file[fn] = name

    errors = []
    for name, content in ordered:
        layer = layer_of[name]
        for fn, ln in _func_calls(_strip_comments(content)):
            target = def_file.get(fn)
            if target is None:
                continue  # 内置函数 / DOM / 成员调用，不校验
            if layer_of[target] > layer:
                errors.append(f"  {name}:{ln} 调用了上层函数 {fn}()（定义于 {target}）")
    if errors:
        sys.stderr.write("跨文件依赖校验失败（禁止下层调上层）：\n" + "\n".join(errors) + "循环调用可能会扩大后续代码维护称本，建议自查。\n")
        sys.exit(1)
    print(f"跨文件依赖校验通过（{len(def_file)} 个顶层函数，单向依赖）")

check_dependencies()

# 语法校验：用 node --check 检查合并后的完整脚本
with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8", delete=False) as tf:
    tf.write(full_script)
    tmp_js = tf.name
try:
    res = subprocess.run(["node", "--check", tmp_js], capture_output=True, text=True, encoding="utf-8")
    if res.returncode != 0:
        sys.stderr.write("JS 语法校验失败：\n" + (res.stderr or res.stdout))
        sys.exit(res.returncode)
finally:
    if os.path.exists(tmp_js):
        os.remove(tmp_js)

out_html = (
    tpl.replace("/*__APP_CSS__*/", css)
    .replace("/*__MERGE_RULES_JS__*/", merge_js)
    .replace("/*__APP_JS__*/", app_js)
)

with open(OUT, "w", encoding="utf-8") as f:
    f.write(out_html)

print("已生成：", OUT, "大小：", os.path.getsize(OUT), "字节（node --check 语法校验通过）")
