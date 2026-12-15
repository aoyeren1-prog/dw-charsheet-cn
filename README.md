# 地城世界 · 车卡工具（Dungeon World Digital Character Sheet CN）

纯前端、可离线使用的 TRPG 角色卡工具（简体中文），目前通过规则 JSON 支持《地城世界》(Dungeon World) 与《无限地城》(Unlimited Dungeons) 两种规则。单个 HTML 文件，`file://` 双击打开即可。

- 左侧角色卡 + 右侧资料边栏
- 编辑 / 查看双模式（导出 PDF 功能暂不可用）
- 规则分层：底层规则 + 支持房规 JSON 叠加，上层覆盖下层
- 属性、区域、资料边栏全部由规则 JSON 定义，代码本身只提供模板——可拓展到绝大多数不引入新机制的 PbtA 规则

---

## 快速开始

1. 下载 `地城世界车卡工具.html`，以及规则数据（`DW.json` 地城世界 / `UD.json` 无限地城），或在 **Releases** 页面获取
2. 双击打开 HTML，点左上角 **「📥 导入规则」** 选择对应的规则 JSON（如 `DW.json` 或 `UD.json`），或直接将规则 JSON 拖放到「🗂 规则栈」面板中。
3. 开始车卡。规则会自动存进浏览器，刷新后无需重新导入。

> 角色数据存 `localStorage`，换浏览器/清缓存会丢；重要角色请用工具内「导出」备份成 JSON。

---

## 规则 JSON 格式

规则数据是一个 JSON 文件，顶层含 `meta`（配置）、`classes`（职业）、`reference`（资料边栏内容）。所有板块名、动作分类、属性模型都由 `meta` 驱动。

- 只想**改几个字段**：看 `DW-HouseRuleTest.json` 示例即可。
- 想**导入 / 定制整套规则**：见 [`document/rules-format.md`](document/rules-format.md)（完整字段、类型、标记语法、公式、分层合并）。

---

## 构建流程

环境需 Python 3 与 Node.js。

> `src\app_template.html` 是含占位符的模板，不能直接双击使用；需经 `build.py` 内联 `style.css`、`merge_rules.js` 与 `js\*.js` 组装出成品 `地城世界车卡工具.html`（构建时会自动调用 `node --check` 校验合并后的 JS 语法）。

```powershell
# 1) 把模板与源码组装成最终 HTML
python src\build.py

# 2) 把底层 + 规则包深合并成一份稳定规则
node src\merge_rules.js DW.json my-classpack.json -o merged.json
```

---

## 目录结构

```
├─ src\                         ← 源码与脚本
│   ├─ app_template.html        ← HTML 模板骨架
│   ├─ style.css                ← 样式表
│   ├─ js\                      ← 前端逻辑模块（state / markdown / formula / render_* / events）
│   ├─ build.py                 ← 模板 → 成品 组装与语法校验脚本
│   └─ merge_rules.js           ← 合并规则脚本（deepMerge 唯一实现，内联进成品）
├─ document\                    ← 文档
│   ├─ rules-format.md          ← 规则 JSON 格式完整参考
│   └─ rule-empty-template.json ← 规则 JSON 模板
├─ tool\                        ← 辅助工具
│   └─ compact-rule.py          ← 规则 JSON 压缩格式化脚本
├─ 地城世界车卡工具.html         ← 成品工具
├─ DW.json                      ← 地城世界 Dungeon World 规则
├─ DW-HouseRuleTest.json        ← 房规示例
├─ UD.json                      ← 无限地城 Unlimited Dungeons 规则
├─ UD-DistantShoresPack.json    ← 远岸补充包 Distant Shores Pack 规则
├─ README.md / LICENSE / .gitignore / ...
```

---

## 提交规范（Commit）

| 前缀 | 用途 |
|---|---|
| `feat` | 新功能 |
| `fix` | 修 bug |
| `refactor` | 重构（不改行为） |
| `data` | 数据变更 |
| `docs` | 文档 |
| `build` | 构建脚本 |
| `chore` | 杂项 |

格式：`<前缀>: <中文简短描述>`，如 `fix: 清空规则栈后边栏残留旧数据`。

---

## 参考资料

**《Dungeon World》** 由 Sage LaTorra 与 Adam Koebel 创作（Sage Kobold Productions, 2012）。
官网：https://www.dungeon-world.com/
原始源：https://github.com/Sagelt/Dungeon-World

**《无限地城 Unlimited Dungeons》**——《地城世界》的规则魔改（地城世界粉丝社群的衍生同人作品，无单一作者署名），采用 CC BY-SA 4.0 授权。
原文：https://drive.google.com/file/d/1pv6kVVJhbJi1vr8hVeWh1NqrDQJKgY1B/view?usp=drivesdk

**Dungeon World HTML SRD**（英文）由 flyingturtle（Andrew Codispoti, 2013）制作：
https://github.com/flyingturtle/Dungeon-World-HTML-SRD

**中文繁体汉化** 由 Hazmole 等翻译：
https://hazmole.github.io/Dungeon-World-HTML-SRD-release

**繁转简** 使用 OpenCC。

**第三方 Playbook LaTeX 模板**（制作职业卡排版用）：
https://github.com/rfkeepers/dw-playbooks-tex

---

## TODO

众所周知，工具这玩意是越更新，待办事项越多。

### 0. UD.json 校对

目前我的 UD 翻译校对工作还在进行中，完成后要把 UD.json 与最终发布版译稿对齐。

### 1. 微调资料边栏样式

- 现状：资料边栏的所有动作、组合全都是同一配色，看起来容易眼花。
- 后续有空时应该修改配色，让各种条目之间有些许差别，降低阅读负担。
- 现状：playbook 内已支持定义 color，**但边栏暂未支撑**。

### 2. fillbox 支持富文本

- 现状：fillbox组件要求**编辑模式下仍可直接编辑文本**，因此是 textarea 直出、**不做 markdown 渲染**，其中的 `{标签名}` 语法不生效。
- 影响不大，但装备描述里不会渲染标签，因此输入“{1 重量}”也没有任何用。把文本框改成富文本格式有点费时费力，而且对实时修改是否真的友好还有待商榷，可能短期内这个问题解决不了。

### 3. 导出 PDF 功能（按钮已暂时隐藏）

- 现状：「导出 PDF」按钮（`btnPrint`）已加 `hidden` 类暂时隐藏，待重新设计后再恢复。
- 导出的 PDF 常被截断成多页，分页/排版不对。且目前走的是**查看模式**渲染（`window.print()` 前把 `mode` 临时切到 `view`），查看模式会隐藏未选中项、置灰等，导致大量内容丢失。
- 后续需要针对视觉需求，完全重新设计 `btnPrint` 的导出/打印逻辑（`bind()` 里对应的事件处理一并调整）。可能会参考对应的 Latex 模板设计视觉。

### 4. intro 展示美化

- 现状：intro 是纯文字全宽铺开，中文行长过长；若限宽（如 75ch）又会在卡片两侧留下大量留白。
- 目标：用一个异色圆角矩形容器包裹 intro 文字，缩到约 60% 宽并居中，再用极简装饰元素填充左右空白。
- 本质是美观问题。通用、简单又美观的装饰元素感觉不是我这个前端设计的纯文盲能设计出来的啊。

### 5. 其他笔记

以下内容在现状下不会对使用造成明显影响，但可能在后续开发时遇到，记录下来作为备忘：

- **资料边栏导入的动作丢失 `requires` / `replaces`**。现状：`refSections`（资料边栏）里的 move 若写了 `requires` / `replaces`，从边栏「＋ 导入」到角色卡后，这两个字段被丢弃、不生效。（导入链路三处都未透传——`createMoveItem`（边栏渲染建立条目）、`sectionSearchItems` 的 `addMove`（搜索建立条目）只提取 `importArea/name/text/importGroup`；`importSearchItem` 导入时只写 `{id, name, text, group}`）导入后动作不显示「需 / 替」标记，也不触发「前置未满足禁用」「勾选时移除被替代动作」的行为。
- **moveList 的 group 的 minLevel 和 maxLevel 写死只提取一个字段**。如果一个动作类别有复数个变量前置条件，则本工具暂时无法满足其自动化需求，直接写动作文本里吧。