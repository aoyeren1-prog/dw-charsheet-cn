/* ============ 页首、工具栏与面板渲染 ============ */
function renderClassSelect(){
  const char = activeChar();
  const el = $id("classSelect");
  el.innerHTML = [`<option value="">—— 选择${esc(getClassLabel())} ——</option>`]
    .concat(mergedClasses().map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`)).join("");
  el.value = (char && char.classId) || "";
}

function renderCharSelect(){
  const el = $id("charSelect");
  if(!el) return;
  el.innerHTML = STATE.roster.map(r =>
    `<option value="${esc(r.id)}"${r.id === STATE.activeId ? " selected" : ""}>${esc(rosterLabel(r))}</option>`
  ).join("");
}

function renderRosterPanel(){
  const list = $id("rosterList");
  if(!list) return;
  if(!STATE.roster.length){
    list.innerHTML = '<div class="hint">（空）尚无角色。</div>';
    return;
  }
  list.innerHTML = STATE.roster.map(r => {
    const cls = getClass(r.char.classId);
    const clsName = cls ? cls.name : "";
    const cur = r.id === STATE.activeId;
    return `<div class="rule-layer roster-item${cur ? " current" : ""}" data-roster-switch="${esc(r.id)}" title="点击空白处切换到该角色">
      <span class="roster-left">
        <span class="roster-name-wrap">
          <input class="roster-name" type="text" data-roster-name="${esc(r.id)}" value="${esc(r.name || "")}" placeholder="未命名角色" title="角色簿短名（独立于卡内姓名）">
          <span class="roster-name-sizer" aria-hidden="true"></span>
        </span>
        ${clsName ? `<span class="roster-class">（${esc(clsName)}）</span>` : ""}
      </span>
      <button class="roster-btn" data-roster-import="${esc(r.id)}" title="导入文件覆盖此角色">导入</button>
      <button class="roster-btn" data-roster-export="${esc(r.id)}" title="导出此角色">导出</button>
      <button class="roster-btn del" data-roster-del="${esc(r.id)}" title="删除此角色">✕</button>
    </div>`;
  }).join("");
  autosizeRosterNames();
}

function autosizeRosterName(inp){
  const sizer = inp.parentNode.querySelector(".roster-name-sizer");
  if(!sizer) return;
  sizer.textContent = inp.value || inp.placeholder || " ";
  inp.style.width = (sizer.offsetWidth + 2) + "px";
}
function autosizeRosterNames(){ $qa(".roster-name").forEach(autosizeRosterName); }

function autosize(ta){ ta.style.height = "auto"; ta.style.height = (ta.scrollHeight + 2) + "px"; }
function autosizeAll(){ $qa("textarea").forEach(autosize); }
function autosizeBlank(inp){
  const sizer = inp.parentNode.querySelector(".blank-sizer");
  if(!sizer) return;
  sizer.textContent = inp.value || inp.placeholder || "＿";
  inp.style.width = (sizer.offsetWidth + 2) + "px";
}
function autosizeBlanks(){ $qa("input.blank").forEach(autosizeBlank); }
function autosizeIn(el){
  el.querySelectorAll("textarea").forEach(autosize);
  el.querySelectorAll("input.blank").forEach(autosizeBlank);
}

function renderPlaybook(){
  const char = activeChar();
  const root = $id("playbook");
  STATE.boxReg = {};
  const cls = getClass(char.classId);
  const btnMode = $id("btnMode");
  btnMode.textContent = STATE.mode === "edit" ? "👁 查看模式" : "✏️ 编辑模式";
  btnMode.classList.toggle("view", STATE.mode === "view");
  if(!cls){ root.innerHTML = `<div class="empty">↑ 在左上角选择一个${esc(getClassLabel())}开始车卡</div>`; return; }
  root.innerHTML = playbookHtml(cls, false);
  autosizeAll();
  autosizeBlanks();
}

function playbookHtml(cls, printing){
  const layout = resolveAreaLayout(deepMerge(RULES.meta.areaLayout || {}, (cls && isObj(cls.areaLayout)) ? cls.areaLayout : {}), cls);
  const col = keys => keys.map(k => `<div class="pb-area" data-area="${esc(k)}">${renderArea(k, cls)}</div>`).join("");
  if(printing) return renderHeader(cls) + `<div class="pb-cols">${col(layout.left.concat(layout.right))}</div>`;
  return `<div id="pb-header">${renderHeader(cls)}</div>` +
    `<div class="pb-cols">
      <div class="pb-left">${col(layout.left)}</div>
      <div class="pb-right">${col(layout.right)}</div>
    </div>`;
}

// 打印独立副本：部分区域渲染时会初始化角色字段或注册勾选框。
function preparePrint(){
  const record = activeRecord();
  const cls = record && getClass(record.char.classId);
  if(!cls) return;
  const sheet = document.createElement("div");
  sheet.className = "playbook print-sheet";
  const {mode, boxReg} = STATE;
  const char = record.char;
  try{
    record.char = structuredClone(char);
    STATE.mode = "edit";
    STATE.boxReg = {};
    sheet.innerHTML = playbookHtml(cls, true);
  } finally {
    record.char = char;
    STATE.mode = mode;
    STATE.boxReg = boxReg;
  }

  // 屏幕 textarea 的像素高度不适用于纸张栏宽；普通文本块可自然换行、跨栏。
  for(const field of sheet.querySelectorAll('textarea, input:not([type="checkbox"]):not([type="hidden"])')){
    const block = field.tagName === "TEXTAREA";
    const out = document.createElement(block ? "div" : "span");
    if(block && field.closest(".mv-t")){
      out.className = "md";
      out.innerHTML = markdownToHtml(field.value);
    } else {
      out.className = block ? "print-fill" : "print-value";
      out.textContent = field.value || field.placeholder;
    }
    field.replaceWith(out);
  }
  for(const link of sheet.querySelectorAll(".formula-link")) link.replaceWith(link.textContent);
  $q(".print-sheet")?.remove();
  APP_ROOT.append(sheet);
}

/* 局部重渲染：只替换 header / 单个区域，不触发全量 renderPlaybook。
   注意：仅用于「确认无跨区/公式联动」的局部操作，其余仍走 renderPlaybook。 */
function rerenderHeader(){
  const cls = getClass(activeChar().classId);
  const el = $id("pb-header");
  if(!el || !cls) return;
  el.innerHTML = renderHeader(cls);
  autosizeIn(el);
}
function rerenderArea(areaKey){
  const cls = getClass(activeChar().classId);
  const el = [...$qa(".pb-area")].find(a => a.dataset.area === areaKey);
  if(!el || !cls) return;
  el.innerHTML = renderArea(areaKey, cls);
  autosizeIn(el);
}

function renderHeader(cls){
  const header = headerFor(cls);
  const intro = cls.intro
    ? `<div class="pb-intro${STATE.introCollapsed ? " collapsed" : ""}">${markdownToHtml(cls.intro)}</div>`
    : "";
  const toggle = cls.intro
    ? `<button type="button" class="intro-toggle" data-intro-toggle title="${STATE.introCollapsed ? "展开简介" : "折叠简介"}">${STATE.introCollapsed ? "▸" : "▾"}</button>`
    : "";
  return `<div class="pb-head">
    <div class="pb-class">${esc(cls.name)}${toggle}</div>
    ${renderCharInfo(header)}
  </div>
  ${intro}
  <div class="pb-stats">
    ${renderStatsBlock(header)}
    ${renderMetricsBlock(header)}
  </div>`;
}

function fieldEditable(f){ return STATE.mode === "edit" || f.view === "editable"; }

function renderCharInfo(header){
  const char = activeChar();
  if(!header.charInfo.length) return "";
  const items = header.charInfo.map(f => {
    const raw = char.fields[f.id];
    const val = raw === null ? null : (raw === undefined ? fieldSeed(f) : raw);
    const n = parseFloat(f.flex);
    const w = (n > 0 && f.type !== "track")
      ? ` style="width:calc(var(--info-w) * ${n})"` : "";
    const cls = f.type === "track" ? "it it-track" : "it";
    return `<div class="${cls}"${w}><span class="k">${esc(f.label || f.id)}</span>${renderFieldControl(f, val)}</div>`;
  }).join("");
  return `<div class="pb-info">${items}</div>`;
}

function boundsAttr(f){
  let out = "";
  if(f.min !== undefined) out += ` min="${esc(f.min)}"`;
  if(f.max !== undefined) out += ` max="${esc(f.max)}"`;
  return out;
}
function numBounds(f){
  if(f.min !== undefined || f.max !== undefined) return boundsAttr(f);
  return ' min="-9999" max="99999"';
}

function numberControl(f, val, scope, key){
  const btn = (dir, label) =>
    `<button type="button" data-field-step="${dir}" data-field-scope="${esc(scope)}" data-field-key="${esc(key)}" title="${dir > 0 ? "+1" : "-1"}">${label}</button>`;
  return `<span class="num-wrap">`
    + `<input type="number" data-field-scope="${esc(scope)}" data-field-key="${esc(key)}" value="${esc(val == null ? "" : val)}"${numBounds(f)}>`
    + `<span class="num-step">${btn(1, "▲")}${btn(-1, "▼")}</span></span>`;
}

function renderFieldControl(f, val){
  if(f.type === "track") return renderFieldTrack(f, val);
  if(f.type === "fillbox"){
    return `<textarea class="fillbox" data-field-scope="field" data-field-key="${esc(f.id)}" placeholder="${esc(f.tip || "")}">${esc(val == null ? "" : val)}</textarea>`;
  }
  if(!fieldEditable(f)) return `<span class="v">${esc(!isFilled(val) ? "—" : val)}</span>`;

  const bind = `data-field-scope="field" data-field-key="${esc(f.id)}"`;
  if(f.type === "number"){
    return numberControl(f, val, "field", f.id);
  }
  if(f.type === "select"){
    const opts = (f.options || []).map(o =>
      `<button type="button" class="sel-opt" data-field-pick="${esc(f.id)}" data-val="${esc(o)}">${esc(o)}</button>`).join("");
    return `<span class="sel-wrap">`
      + `<input ${bind} value="${esc(val == null ? "" : val)}" placeholder="${esc(f.tip || "")}">`
      + `<button type="button" class="sel-caret" data-field-menu="${esc(f.id)}" title="选择">▼</button>`
      + `<span class="sel-menu hidden">${opts}</span></span>`;
  }
  return `<input ${bind} value="${esc(val == null ? "" : val)}" placeholder="${esc(f.tip || "")}">`;
}

function renderFieldTrack(f, val){
  const slots = Math.max(0, parseInt(f.slots, 10) || 0);
  if(!slots) return "";
  const dis = fieldEditable(f) ? "" : " disabled";
  const cells = Array.from({length: slots}, (_, i) =>
    `<button type="button" class="trc${i < (val || 0) ? " on" : ""}" data-field-track="${esc(f.id)}" data-idx="${i}"${dis}></button>`).join("");
  return `<div class="track" style="--trc-n:${slots}">${cells}</div>`;
}

function renderStatsBlock(header){
  const cfg = header.stats;
  if(!cfg.items.length) return "<div></div>";
  const prompt = cfg.prompt ? `<div class="stat-prompt">${esc(cfg.prompt)}</div>` : "";
  const cards = cfg.items.map(item => renderStatCard(item, header)).join("");
  const loose = cfg.flags.filter(c => c.boundStat === undefined)
    .map(c => renderFlagBtn(c)).join("");
  const looseHtml = loose ? `<div class="loose-flags">${loose}</div>` : "";
  return `<div class="stat-block">${prompt}<div class="stat-grid">${cards}</div>${looseHtml}</div>`;
}

function renderStatCard(item, header){
  const value = statValue(item.id, header);
  const em = fmtMod(effModOf(item, header));
  const isMod = item.type !== "score";
  const penalized = (value !== null && statePenalty(item, header) > 0) ? " penalized" : "";
  const repColor = safeCssColor(repColorFor(item, header));
  const rep = repColor ? " rep" : "";
  const repStyle = repColor ? ` style="--rep-color:${repColor}"` : "";
  const val = STATE.mode === "edit"
    ? numberControl(item, value, "stat", item.id)
    : `<div class="v${isMod ? penalized : ""}"${isMod ? ` data-mod="${esc(item.id)}"` : ""}>${isMod ? em : esc(value === null ? "—" : value)}</div>`;
  const modRow = isMod ? "" : `<div class="m${penalized}" data-mod="${esc(item.id)}">${em}</div>`;
  const flags = boundFlags(item, header).map(c => renderFlagBtn(c)).join("");
  return `<div class="stat-card${rep}"${repStyle}><div class="n">${esc(item.label || item.id)}</div>${val}${modRow}${flags}</div>`;
}

function renderFlagBtn(c){
  const char = activeChar();
  const st = char.states[c.id] || 0;
  const n = stateCount(c);
  const syms = Array.isArray(c.symbols) && c.symbols.length >= n ? c.symbols : null;
  const mark = syms
    ? `<span class="flag-mark flag-sym">${esc(syms[st])}</span>`
    : `<span class="flag-mark" style="--fill:${Math.round(st / (n - 1) * 100)}%"></span>`;
  return `<button type="button" class="flag${st ? " on" : ""}" data-state="${esc(c.id)}" data-m="${st}" title="${esc(c.label || c.id)}">${mark} ${esc(c.label || c.id)}</button>`;
}

function renderMetricsBlock(header){
  const cfg = header.metrics;
  if(!cfg.fields.length) return "";
  const cols = Math.max(1, parseInt(cfg.columns, 10) || 1);
  const fields = cfg.fields.map(f => {
    const hint = f.formula ? `<div class="formula">${formulaHint(f.formula, f.id)}</div>` : "";
    const isTrack = f.type === "track";
    const cls = isTrack ? "metric-field is-track"
      : (f.type === "fillbox" ? "metric-field is-fillbox" : "metric-field");
    const slots = isTrack ? Math.max(0, parseInt(f.slots, 10) || 0) : 0;
    const style = slots
      ? ` style="--trc-w:calc(${slots} * var(--trc-size) + (${slots} - 1) * var(--trc-gap) + var(--metric-pad))"`
      : "";
    return `<div class="${cls}"${style}><div class="k">${esc(f.label || f.id)}</div>${renderMetricControl(f)}${hint}</div>`;
  }).join("");
  return `<div class="metrics-grid" style="--metric-cols:${cols}">${fields}</div>`;
}

function renderMetricControl(f){
  return renderFieldControl(f, shownFieldValue(f, f.id));
}

function formulaHint(txt, setter){
  if(!txt) return "";
  const body = esc(txt);
  if(setter && STATE.mode === "edit"){
    return `<span class="formula-hint">（<button type="button" class="formula-link" data-setformula="${esc(setter)}" title="设为默认值">${body}</button>）</span>`;
  }
  return `<span class="formula-hint">（${body}）</span>`;
}

function renderRulesPanel(){
  const list = $id("rulesList");
  if(!list) return;
  if(!STATE.ruleStack.length){
    list.innerHTML = '<div class="hint">（空）尚无规则，请点「📥 导入规则」导入底层规则。</div>';
  } else {
    list.innerHTML = STATE.ruleStack.map((layer, i) => ({layer, i})).reverse().map(({layer, i}) =>
      `<div class="rule-layer"><span class="rule-layer-name">${esc(layer.name)}</span>${i === 0 ? '<span class="rule-tag">底层</span>' : ''}<button class="x" data-rule-reload="${i}" title="重新加载该层">⟳</button><button class="x" data-rule-del="${i}" title="撤销该层">✕</button></div>`
    ).join("");
  }
}

function renderNoRules(){
  $id("playbook").innerHTML = '<div class="empty">⚠️ 未加载规则<br><br>请点「📥 导入规则」导入第一份规则 JSON（底层，需包含 classes）。之后可继续导入规则包叠加。</div>';
  const sel = $id("classSelect");
  if(sel) sel.innerHTML = `<option value="">—— 选择${esc(getClassLabel())} ——</option>`;
  renderCharSelect();
  renderRef();
  renderRulesPanel();
  renderRosterPanel();
}
