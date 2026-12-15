# -*- coding: utf-8 -*-
"""把 app_template.html、style.css、merge_rules.js 与 js/*.js 组装为单文件 HTML，并做 node --check 语法校验。"""
import os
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

with open(TPL, encoding="utf-8") as f:
    tpl = f.read()
with open(CSS, encoding="utf-8") as f:
    css = f.read().rstrip()
with open(MERGE_JS, encoding="utf-8") as f:
    merge_js = f.read().rstrip()

js_parts = []
for name in JS_FILES:
    path = os.path.join(BASE, "js", name)
    with open(path, encoding="utf-8") as f:
        js_parts.append(f"// ===== {name} =====\n" + f.read().rstrip())
app_js = "\n\n".join(js_parts)

assert "__DW_DATA_JSON__" not in tpl, "模板不应再包含 __DW_DATA_JSON__ 占位符"
assert 'src="data.js"' not in tpl, "模板不应再引用 data.js（规则改为导入规则 JSON）"
assert "/*__APP_CSS__*/" in tpl, "模板缺少 /*__APP_CSS__*/ 占位符"
assert "/*__MERGE_RULES_JS__*/" in tpl, "模板缺少 /*__MERGE_RULES_JS__*/ 占位符"
assert "/*__APP_JS__*/" in tpl, "模板缺少 /*__APP_JS__*/ 占位符"

full_script = merge_js + "\n\n" + app_js + "\n"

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
