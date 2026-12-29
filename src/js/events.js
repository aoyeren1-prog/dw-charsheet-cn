/* ============ 事件处理、导出导入与启动 ============ */
/* ===== 角色簿 / 规则栈编排（改状态 + 重渲染 + 存盘） ===== */
function afterRosterChange(){
  renderCharSelect();
  renderClassSelect();
  renderPlaybook();
  renderRef();
  renderRosterPanel();
  save();
}
function switchChar(id){
  const rec = STATE.roster.find(r => r.id === id);
  if(!rec || id === STATE.activeId) return;
  STATE.activeId = id;
  afterRosterChange();
}
function addNewChar(){
  const rec = newCharRecord();
  STATE.roster.unshift(rec);
  STATE.activeId = rec.id;
  normalizeChar();
  afterRosterChange();
}
function deleteChar(id){
  const rec = STATE.roster.find(r => r.id === id);
  if(!rec) return;
  STATE.roster.splice(STATE.roster.indexOf(rec), 1);
  if(STATE.activeId === id){
    if(!STATE.roster.length) STATE.roster.push(newCharRecord());
    STATE.activeId = STATE.roster[0].id;
    normalizeChar();
  }
  afterRosterChange();
}
function clearRoster(){
  STATE.roster = [newCharRecord()];
  STATE.activeId = STATE.roster[0].id;
  normalizeChar();
  afterRosterChange();
}

/* 规则数据生效：写 RULES + 重建标签映射与搜索索引（buildTagMap/buildSearchIndex 属 render_ref） */
function applyRulesData(data){
  applyData(data);
  buildTagMap();
  buildSearchIndex();
}
function applyEffective(){
  applyRulesData(effectiveRules());
  ensureChar();
  if(!RULES.data || !RULES.data.classes || !RULES.data.classes.length){
    renderNoRules();
    save();
    return;
  }
  renderCharSelect(); renderClassSelect(); renderPlaybook(); renderRef(); renderRosterPanel(); save();
}
function checkAffected(after){
  const char = activeChar();
  const items = [];
  const cls = (after.classes || []).find(c => c.id === char.classId);
  if(!cls){
    if(char.classId) items.push(`· 当前${getClassLabel()}「${char.classId}」`);
    return items;
  }
  const areas = (after.meta && after.meta.areas) || {};
  for(const areaKey of Object.keys(char.moveListSelections || {})){
    const sel = char.moveListSelections[areaKey] || [];
    if(!sel.length) continue;
    const base = areas[areaKey];
    const override = (cls.areas && cls.areas[areaKey]) || {};
    const area = deepMerge(base, override);
    const title = area.title || areaKey;
    const label = n => (char.moveListGroupNames && char.moveListGroupNames[`${areaKey}::${n}`]) || n;

    if(!area || area.type !== "moveList"){
      sel.forEach(n => items.push("· " + title + "「" + label(n) + "」"));
      continue;
    }
    const keys = [];
    (area.groups || []).forEach(g => { keys.push(g.key); (g.moves || []).forEach(m => keys.push(moveSelKey(m))); });
    (area.moves || []).forEach(m => keys.push(moveSelKey(m)));
    moveListCustomGroups(areaKey).forEach(g => keys.push(g.key));
    moveListCustomMoves(areaKey).forEach(m => keys.push(moveSelKey(m)));
    sel.forEach(n => { if(!keys.includes(n)) items.push("· " + title + "「" + label(n) + "」"); });
  }
  return items;
}
function confirmRuleChange(actionName, layerName, newStack){
  const after = newStack.reduce((acc, l) => deepMerge(acc, l.data), {});
  const affected = checkAffected(after);
  let msg = "确定" + actionName + "「" + layerName + "」？";
  if(affected.length) msg = "检测到" + actionName + "后你角色卡里的以下条目可能受影响：\n\n" + affected.join("\n") + "\n\n确定" + actionName + "？";
  return confirm(msg);
}
function removeRule(index){
  const layer = STATE.ruleStack[index];
  if(!layer) return;
  const afterStack = STATE.ruleStack.filter((_, i) => i !== index);
  if(!confirmRuleChange("移除", layer.name, afterStack)) return;
  STATE.ruleStack = afterStack;
  saveRules();
  applyEffective();
  renderRulesPanel();
}
function reloadRule(index){
  const layer = STATE.ruleStack[index];
  if(!layer) return;
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  input.onchange = e => {
    const f = e.target.files[0];
    if(!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try{
        const newData = JSON.parse(String(reader.result || ""));
        const tempStack = STATE.ruleStack.map((l, i) => i === index ? {name: f.name, data: newData} : l);
        if(!confirmRuleChange("重载", layer.name, tempStack)) return;
        STATE.ruleStack[index] = {name: f.name, data: newData};
        saveRules();
        applyEffective();
        renderRulesPanel();
      }catch(err){ alert("规则 JSON 解析失败：" + err.message); }
    };
    reader.readAsText(f);
  };
  input.click();
}
function clearRules(){
  if(STATE.ruleStack.length && !confirm("确定清空整个规则栈（移除全部 " + STATE.ruleStack.length + " 层）？")) return;
  STATE.ruleStack = [];
  saveRules();
  applyRulesData(null);
  renderNoRules();
  save();
}
function importRulesFile(f){
  if(!f) return;
  const reader = new FileReader();
  reader.onload = () => {
    try{
      const data = JSON.parse(String(reader.result || ""));
      if(STATE.ruleStack.length === 0 && (!data || !data.classes || !data.classes.length)){
        alert("第一份导入的规则（底层）应包含 classes 数组。"); return;
      }
      STATE.ruleStack.push({name: f.name, data});
      saveRules();
      applyEffective();
      renderRulesPanel();
    }catch(err){ alert("规则 JSON 解析失败：" + err.message); }
  };
  reader.readAsText(f);
}
function importRules(e){
  importRulesFile(e.target.files[0]);
  e.target.value = "";
}

/* ===== 数值写入动作（自 formula.js 上移：改值后需要重渲染） ===== */
// TODO(局部渲染): applyFormula/stepField 暂保持全量渲染——写入的字段/属性可被
//  metric/rightStat 公式或 group levelField 引用，跨 header↔area 联动；待建立公式依赖图后再局部化。
function applyFormula(target){
  const char = activeChar();
  const cls = getClass(char.classId);
  if(!cls) return;
  const field = headerFor(cls).metrics.fields.find(f => f.id === target);
  const formula = field ? field.formula : (statDefByKey(target, cls) || {}).formula;
  if(!formula) return;
  const v = evalFormula(formula);
  if(v != null) char.fields[target] = v;
  renderPlaybook(); save();
}
function stepField(scope, key, dir){
  const char = activeChar();
  const delta = parseInt(dir, 10) || 0;
  const header = headerFor(getClass(char.classId));

  let def, cur;
  if(scope === "stat"){
    def = header.stats.items.find(s => s.id === key);
    cur = statValue(key, header);
  } else {
    def = header.charInfo.concat(header.metrics.fields).find(f => f.id === key);
    cur = shownFieldValue(def, key);
  }
  if(!def) return;

  const base = parseNumOrNull(cur);
  let next = (base === null ? 0 : base) + delta;
  if(def.min !== undefined) next = Math.max(parseInt(def.min, 10), next);
  if(def.max !== undefined) next = Math.min(parseInt(def.max, 10), next);

  if(scope === "stat") char.stats[key] = next;
  else char.fields[key] = next;
  renderPlaybook(); save();
}

function onClassChange(){
  const char = activeChar();
  const newId = $id("classSelect").value;
  if(newId !== char.classId){
    const prevCls = getClass(char.classId);
    const prevHeader = headerFor(prevCls);
    char.classId = newId;
    const allAreaKeys = new Set(Object.keys(RULES.areas));
    if(prevCls && prevCls.areas) Object.keys(prevCls.areas).forEach(k => allAreaKeys.add(k));
    Object.keys(char.areaData || {}).forEach(k => allAreaKeys.add(k));
    Object.keys(char.moveListSelections || {}).forEach(k => allAreaKeys.add(k));
    Object.keys(char.moveListMoves || {}).forEach(k => allAreaKeys.add(k));
    Object.keys(char.moveListGroups || {}).forEach(k => allAreaKeys.add(k));
    const keepMove = new Set();
    allAreaKeys.forEach(k => {
      const a = prevCls ? getAreaHeader(k, prevCls) : (RULES.areas[k] || {});
      if(a && a.type === "moveList" && a.resetOnClassChange === false) keepMove.add(k);
    });
    const moveAreaOf = k => k.split("::")[0];
    char.moveListSelections = Object.fromEntries(Object.entries(char.moveListSelections || {}).filter(([k]) => keepMove.has(k)));
    char.moveListMoves = Object.fromEntries(Object.entries(char.moveListMoves || {}).filter(([k]) => keepMove.has(k)));
    char.moveListGroups = Object.fromEntries(Object.entries(char.moveListGroups || {}).filter(([k]) => keepMove.has(k)));
    char.moveListNames = Object.fromEntries(Object.entries(char.moveListNames || {}).filter(([k]) => keepMove.has(moveAreaOf(k))));
    char.moveListTexts = Object.fromEntries(Object.entries(char.moveListTexts || {}).filter(([k]) => keepMove.has(moveAreaOf(k))));
    char.moveListGroupNames = Object.fromEntries(Object.entries(char.moveListGroupNames || {}).filter(([k]) => keepMove.has(moveAreaOf(k))));
    Object.keys(char.areaData || {}).forEach(k => {
      const a = prevCls ? getAreaHeader(k, prevCls) : (RULES.areas[k] || {});
      if(!a || a.resetOnClassChange !== false) delete char.areaData[k];
    });
    prevHeader.charInfo.forEach(f => {
      if(fieldResets(f, undefined)) delete char.fields[f.id];
    });
    prevHeader.stats.items.forEach(s => {
      if(fieldResets(s, prevHeader.stats.resetOnClassChange)) delete char.stats[s.id];
    });
    prevHeader.stats.flags.forEach(f => {
      if(fieldResets(f, prevHeader.stats.resetOnClassChange)) delete char.states[f.id];
    });
    prevHeader.metrics.fields.forEach(f => {
      if(fieldResets(f, prevHeader.metrics.resetOnClassChange)) delete char.fields[f.id];
    });
    allAreaKeys.forEach(areaKey => {
      const a = prevCls ? getAreaHeader(areaKey, prevCls) : (RULES.areas[areaKey] || {});
      if(a && a.resetOnClassChange !== false){
        (a.rightStats || []).forEach(s => { if(s.key) delete char.fields[s.key]; });
      }
    });
  }
  const cls = getClass(char.classId);
  if(!cls){ renderPlaybook(); renderRosterPanel(); return; }
  const newHeader = headerFor(cls);
  newHeader.metrics.fields.forEach(f => {
    if(!fieldResets(f, newHeader.metrics.resetOnClassChange)) return;
    if(isFilled(char.fields[f.id])) return;
    const v = defaultFieldValue(f);
    if(isFilled(v)) char.fields[f.id] = v;
  });
  seedChar(char, newHeader);
  renderPlaybook(); renderRosterPanel(); save();
}

let refSearchTimer = null;
APP_ROOT.addEventListener("input", e => {
  const char = activeChar();
  const t = e.target, d = t.dataset || {};
  if(t.id === "refSearch"){
    STATE.searchKw = t.value;
    clearTimeout(refSearchTimer);
    refSearchTimer = setTimeout(() => {
      const r = $id("refSearchResults");
      if(r) r.innerHTML = searchResultsHtml(STATE.searchKw);
    }, 120);
    return;
  }
  if(d.rosterName !== undefined){
    const rec = STATE.roster.find(r => r.id === d.rosterName);
    if(rec){ rec.name = t.value; renderCharSelect(); }
    autosizeRosterName(t);
    save(); return;
  }
  if(d.fieldScope !== undefined && d.fieldKey !== undefined){
    const scope = d.fieldScope, key = d.fieldKey;
    if(scope === "stat"){
      char.stats[key] = parseNumOrNull(t.value);
    } else {
      char.fields[key] = t.type === "number" ? parseNumOrNull(t.value) : t.value;
    }
    if(t.tagName === "TEXTAREA") autosize(t);
    refreshMods();
    save(); return;
  }
  if(d.areaOp !== undefined){
    const op = d.areaOp, areaKey = d.areaKey;
    const data = char.areaData && char.areaData[areaKey];
    if(!data) return;
    const num = () => parseNumOrNull(t.value);
    if(op === "text"){ data.text = t.value; autosize(t); }
    else if(op === "cnt"){ data.counters[d.key] = num(); }
    else if(op === "xname"){ data.extra[+d.idx].name = t.value; }
    else if(op === "xval"){ data.extra[+d.idx].value = num(); }
    else return;
    save(); return;
  }

  if(d.movelistOp === "name"){
    updateMoveListField(d.areaKey, d.moveKey, "name", t.value);
    save(); return;
  }
  if(d.movelistOp === "text"){
    updateMoveListField(d.areaKey, d.moveKey, "text", t.value);
    autosize(t); save(); return;
  }
  if(d.movelistOp === "groupName"){
    updateMoveListGroupName(d.areaKey, d.groupKey, t.value);
    save(); return;
  }

  if(d.plainOp === "input"){
    plainSet(d.areaKey, d.key, t.value);
    save(); return;
  }
  if(d.plainOp === "blank"){
    plainSet(d.areaKey, d.key, t.value);
    autosizeBlank(t);
    save(); return;
  }
  if(d.plainOp === "ig"){
    const arr = plainGet(d.areaKey, d.key, []);
    if(Array.isArray(arr)) arr[+d.idx] = t.value;
    save(); return;
  }
});

APP_ROOT.addEventListener("change", e => {
  const char = activeChar();
  const t = e.target, d = t.dataset || {};
  if(t.id === "charSelect"){ switchChar(t.value); return; }
  if(t.id === "classSelect"){ onClassChange(); return; }
  if(d.fieldScope === "field" && d.fieldKey !== undefined && t.type === "number"){
    const key = d.fieldKey;
    if(headerFor(getClass(char.classId)).charInfo.some(f => f.id === key)){
      renderPlaybook(); return;
    }
  }
  if(d.plainOp === "choice"){
    let arr = plainGet(d.areaKey, d.key, []);
    if(t.checked){ if(!arr.includes(t.value)) arr.push(t.value); }
    else { arr = arr.filter(x => x !== t.value); }
    plainSet(d.areaKey, d.key, arr);
    save(); return;
  }

  if(d.movelistOp === "toggle"){
    toggleMoveListMove(d.areaKey, d.moveKey, t.checked);
    return;
  }
  if(d.movelistOp === "groupToggle"){
    toggleMoveListGroup(d.areaKey, d.groupKey, t.checked);
    return;
  }

  if(d.movebox !== undefined){
    const key = d.movebox, idx = parseInt(d.box) || 0;
    const ref = STATE.boxReg[key];
    if(ref){
      // 勾选框由浏览器自行切换，[ ]/[x] 只进文本存储，无公式/逻辑读取——只写回并保存，无需重渲染
      ref.set(toggleTextBox(ref.get(), idx));
      save();
    }
    return;
  }
});

function closeSelectMenus(except){
  $qa(".sel-menu").forEach(m => {
    if(m !== except) m.classList.add("hidden");
  });
}
APP_ROOT.addEventListener("keydown", e => {
  if(e.key === "Escape") closeSelectMenus();
});

APP_ROOT.addEventListener("click", e => {
  const char = activeChar();
  const t = e.target, d = t.dataset || {};
  if(!t.closest(".sel-wrap")) closeSelectMenus();
  if(d.rosterName !== undefined){ return; }
  if(d.rosterImport !== undefined){ importCharIntoSlot(d.rosterImport); return; }
  if(d.rosterExport !== undefined){ exportCharRecord(d.rosterExport); return; }
  if(d.rosterDel !== undefined){
    const rec = STATE.roster.find(r => r.id === d.rosterDel);
    if(rec && confirm("确定删除「" + rosterLabel(rec) + "」？")) deleteChar(d.rosterDel);
    return;
  }
  const rs = t.closest("[data-roster-switch]");
  if(rs){ switchChar(rs.dataset.rosterSwitch); return; }
  if(d.introToggle !== undefined){ STATE.introCollapsed = !STATE.introCollapsed; rerenderHeader(); save(); return; }
  if(d.fieldMenu !== undefined){
    const menu = t.parentNode.querySelector(".sel-menu");
    if(menu){
      const willOpen = menu.classList.contains("hidden");
      closeSelectMenus(menu);
      menu.classList.toggle("hidden", !willOpen);
    }
    return;
  }
  if(d.fieldPick !== undefined){
    // TODO(局部渲染): 暂保持全量渲染——字段值可能被 metric/rightStat 公式或 group levelField 引用，需先建公式依赖图再局部化
    char.fields[d.fieldPick] = d.val;
    renderPlaybook(); save(); return;
  }
  if(d.fieldStep !== undefined){ stepField(d.fieldScope, d.fieldKey, d.fieldStep); return; }
  if(d.setformula !== undefined){ applyFormula(d.setformula); return; }
  if(d.ruleDel !== undefined){ removeRule(+d.ruleDel); return; }
  if(d.ruleReload !== undefined){ reloadRule(+d.ruleReload); return; }
  if(t.closest("[data-ref-tab]")){ STATE.refTab = t.closest("[data-ref-tab]").dataset.refTab; renderRef(); save(); return; }
  if(d.imp !== undefined){ importSearchItem(+d.imp); return; }
  if(d.state !== undefined){
    const flag = headerFor(getClass(char.classId)).stats.flags.find(c => c.id === d.state);
    if(!flag) return;
    const cur = char.states[d.state] || 0;
    char.states[d.state] = (cur + 1) % stateCount(flag);
    rerenderHeader(); save(); return;
  }
  if(d.fieldTrack !== undefined){
    // TODO(局部渲染): 暂保持全量渲染（同 fieldPick：track 字段值可被公式/levelField 引用）
    const key = d.fieldTrack;
    const k = parseInt(d.idx, 10);
    const cur = char.fields[key] || 0;
    char.fields[key] = (k < cur) ? k : (k + 1);
    renderPlaybook(); save(); return;
  }
  if(d.plainOp === "track"){
    const areaKey = d.areaKey, key = d.key;
    const gi = parseInt(d.gi, 10), zeroIndex = parseInt(d.zero, 10);
    const dual = d.dual === "1";
    const raw = plainGet(areaKey, key, 0);
    const d0 = gi - zeroIndex;
    if(dual){
      const obj = (raw && typeof raw === "object") ? raw : {};
      let left = obj.left || 0, right = obj.right || 0;
      if(d0 >= 0){ const t = d0 + 1; right = (right >= t) ? t - 1 : t; }
      else { const t = -d0; left = (left >= t) ? t - 1 : t; }
      plainSet(areaKey, key, {left, right});
    } else {
      const cur = typeof raw === "number" ? raw : 0;
      const nv = d0 >= 0 ? (d0 < cur ? d0 : d0 + 1) : (d0 >= cur ? d0 + 1 : d0);
      plainSet(areaKey, key, nv);
    }
    rerenderArea(areaKey); save(); return;
  }
  if(d.plainOp === "igadd"){
    const arr = plainGet(d.areaKey, d.key, []);
    if(Array.isArray(arr)) arr.push("");
    renderPlaybook(); save(); return;
  }
  if(d.plainOp === "igdel"){
    const arr = plainGet(d.areaKey, d.key, []);
    if(Array.isArray(arr)) arr.splice(+d.idx, 1);
    renderPlaybook(); save(); return;
  }
  if(d.areaOp !== undefined){
    const op = d.areaOp, areaKey = d.areaKey;
    const data = char.areaData && char.areaData[areaKey];
    if(!data) return;
    if(op === "opt"){ data.text = (data.text ? data.text + "\n" : "") + d.val; }
    else if(op === "xadd"){ (data.extra = data.extra || []).push({name: "", value: null}); }
    else if(op === "xdel"){ data.extra.splice(+d.idx, 1); }
    else return;
    rerenderArea(areaKey); save(); return;
  }

  if(d.movelistOp === "action"){
    if(d.action === "addMove"){
      addMoveToMoveList(d.areaKey, d.groupKey || null);
    } else if(d.action === "addGroup"){
      addGroupToMoveList(d.areaKey);
    }
    renderPlaybook(); save(); return;
  }
  if(d.movelistOp === "del"){
    deleteMoveFromMoveList(d.areaKey, d.moveKey);
    renderPlaybook(); save(); return;
  }
  if(d.movelistOp === "groupDel"){
    deleteGroupFromMoveList(d.areaKey, d.groupKey);
    renderPlaybook(); save(); return;
  }
});

const THEME_PRESETS = [{id:"default", name:"默认深色"}, {id:"parchment", name:"暖纸浅色"}];
const THEME_BASE_VARS = ["--bg","--panel","--panel2","--panel3","--line","--text","--muted","--accent","--accent-hover","--accent-ink","--accent2","--accent2-dim","--accent2-ink","--accent2-line","--paper","--paper-2","--ink","--ink-2","--ink-3","--ink-4","--ink-5","--paperline","--paper-accent","--paper-accent-soft","--paperline-strong","--line-2","--line-3","--line-4","--line-5","--warn","--danger","--danger-bg","--tag-bg","--tag-ink","--on-ink"];
let activeThemeColors = {};

function themeColorHex(name){
  const rgb = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if(/^#[0-9a-f]{6}$/i.test(rgb)) return rgb;
  const m = rgb.match(/^rgba?\((\d+)[, ]+\s*(\d+)[, ]+\s*(\d+)/i);
  return m ? "#" + m.slice(1, 4).map(n => (+n).toString(16).padStart(2, "0")).join("") : "#000000";
}
function renderThemePicker(){
  $id("themePresets").innerHTML = THEME_PRESETS.map(theme => `<button type="button" class="theme-preset${theme.id === (activeThemeColors.id || "default") ? " active" : ""}" data-theme-id="${theme.id}"><span class="theme-swatch" data-theme-preview="${theme.id}"><i></i><i></i><i></i></span><span class="theme-preset-name">${theme.name}</span></button>`).join("");
  $qa("[data-theme-color]").forEach(input => { input.value = themeColorHex(input.dataset.themeColor); });
}
function persistTheme(){
  try{ localStorage.setItem("dw-theme", JSON.stringify(activeThemeColors)); }
  catch(e){}
}
function applyTheme(id){
  const theme = THEME_PRESETS.find(item => item.id === id) || THEME_PRESETS[0];
  activeThemeColors = {id: theme.id, colors:{}};
  document.documentElement.dataset.theme = theme.id;
  THEME_BASE_VARS.forEach(name => document.documentElement.style.removeProperty(name));
  renderThemePicker();
  persistTheme();
}
function applyThemeColor(name, value){
  document.documentElement.style.setProperty(name, value);
  const base = activeThemeColors.id === "custom" ? activeThemeColors.base : activeThemeColors.id || "default";
  document.documentElement.dataset.theme = base;
  activeThemeColors.base = base;
  activeThemeColors.id = "custom";
  activeThemeColors.colors[name] = value;
  renderThemePicker();
  persistTheme();
}
function initThemePicker(){
  let stored = null;
  try{ stored = JSON.parse(localStorage.getItem("dw-theme") || "null"); }catch(e){}
  const preset = stored && THEME_PRESETS.find(item => item.id === stored.id);
  if(preset) applyTheme(preset.id);
  else if(stored && stored.id === "custom" && stored.colors){
    activeThemeColors = {id:"custom", colors:{}};
    document.documentElement.dataset.theme = THEME_PRESETS.some(theme => theme.id === stored.base) ? stored.base : "default";
    THEME_BASE_VARS.forEach(name => document.documentElement.style.removeProperty(name));
    Object.entries(stored.colors).forEach(([name, value]) => {
      if(THEME_BASE_VARS.includes(name) && /^#[0-9a-f]{6}$/i.test(value)){
        document.documentElement.style.setProperty(name, value);
        activeThemeColors.colors[name] = value;
      }
    });
    renderThemePicker();
  } else applyTheme("default");
}

function bind(){
  initThemePicker();
  $id("btnMode").addEventListener("click", () => {
    const ds = refDetailsState();
    STATE.mode = STATE.mode === "edit" ? "view" : "edit";
    renderPlaybook();
    renderRef();
    restoreRefDetails(ds);
    save();
  });
  $id("btnAddChar").addEventListener("click", addNewChar);
  $id("btnRosterPanel").addEventListener("click", () => {
    $id("rosterPanel").classList.toggle("hidden");
    renderRosterPanel();
  });
  $id("btnImportRules").addEventListener("click", () => $id("fileRules").click());
  $id("fileRules").addEventListener("change", importRules);
  $id("btnRulesPanel").addEventListener("click", () => {
    $id("rulesPanel").classList.toggle("hidden");
  });
  $id("btnTheme").addEventListener("click", () => $id("themePanel").classList.toggle("hidden"));
  $id("btnThemeClose").addEventListener("click", () => $id("themePanel").classList.add("hidden"));
  $id("themePresets").addEventListener("click", e => {
    const button = e.target.closest("[data-theme-id]");
    if(button) applyTheme(button.dataset.themeId);
  });
  $qa("[data-theme-color]").forEach(input => input.addEventListener("input", () => applyThemeColor(input.dataset.themeColor, input.value)));
  $id("btnClearRules").addEventListener("click", clearRules);
  $id("btnPrint").addEventListener("click", () => window.print());
  window.addEventListener("beforeprint", preparePrint);
  window.addEventListener("afterprint", () => $q(".print-sheet")?.remove());

  // ===== 角色簿面板 =====
  $id("btnRosterNew").addEventListener("click", addNewChar);
  $id("btnRosterImport").addEventListener("click", importBinder);
  $id("btnRosterExport").addEventListener("click", exportBinder);
  $id("btnClearRoster").addEventListener("click", () => {
    if(confirm("确定清空整个角色簿（删除全部角色）？")) clearRoster();
  });

  // ===== 拖放导入 =====
  const dropOverlay = $id("dropOverlay");
  const playbook = $id("playbook");
  const rulesDrop = $id("rulesDrop");
  const rosterDrop = $id("rosterDrop");
  let dragDepth = 0;
  function showDropOverlay(){
    const r = playbook.getBoundingClientRect();
    const tb = $q(".toolbar").getBoundingClientRect();
    const top = Math.max(r.top, tb.bottom);
    const left = Math.max(r.left, 0);
    const right = Math.min(r.right, window.innerWidth);
    const bottom = Math.min(r.bottom, window.innerHeight);
    dropOverlay.style.left = left + "px";
    dropOverlay.style.top = top + "px";
    dropOverlay.style.width = Math.max(0, right - left) + "px";
    dropOverlay.style.height = Math.max(0, bottom - top) + "px";
    dropOverlay.classList.remove("hidden");
  }
  function hideDropOverlay(){
    dragDepth = 0;
    dropOverlay.classList.add("hidden");
  }
  window.addEventListener("dragenter", e => {
    const dt = e.dataTransfer;
    if(!dt || !dt.types || !Array.from(dt.types).includes("Files")) return;
    e.preventDefault();
    dragDepth++;
    if(dragDepth === 1) showDropOverlay();
  });
  window.addEventListener("dragover", e => e.preventDefault());
  window.addEventListener("dragleave", () => {
    dragDepth--;
    if(dragDepth <= 0) hideDropOverlay();
  });
  window.addEventListener("drop", e => { e.preventDefault(); hideDropOverlay(); });
  dropOverlay.addEventListener("dragover", e => e.preventDefault());
  dropOverlay.addEventListener("drop", e => {
    e.preventDefault();
    e.stopPropagation();
    hideDropOverlay();
    Array.from(e.dataTransfer.files).forEach(importCharFile);
  });
  rulesDrop.addEventListener("dragover", e => { e.preventDefault(); rulesDrop.classList.add("drag-over"); });
  rulesDrop.addEventListener("dragleave", () => rulesDrop.classList.remove("drag-over"));
  rulesDrop.addEventListener("drop", e => {
    e.preventDefault();
    e.stopPropagation();
    rulesDrop.classList.remove("drag-over");
    hideDropOverlay();
    Array.from(e.dataTransfer.files).forEach(importRulesFile);
  });
  rosterDrop.addEventListener("dragover", e => { e.preventDefault(); rosterDrop.classList.add("drag-over"); });
  rosterDrop.addEventListener("dragleave", () => rosterDrop.classList.remove("drag-over"));
  rosterDrop.addEventListener("drop", e => {
    e.preventDefault();
    e.stopPropagation();
    rosterDrop.classList.remove("drag-over");
    Array.from(e.dataTransfer.files).forEach(importCharFile);
  });
}

/* ============ 导出 / 导入 ============ */
function downloadJSON(payload, filename){
  const text = JSON.stringify(payload, null, 2);
  const blob = new Blob([text], {type: "application/json"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
function exportCharRecord(id){
  const rec = STATE.roster.find(r => r.id === id);
  if(!rec) return;
  const prefix = isDefaultRosterName(rec.name) ? "" : rec.name.trim();
  downloadJSON({kind: "dw-card-export", version: 5, name: rec.name, character: pruneChar(rec.char), custom: pruneCustom(STATE.customData), exportedAt: new Date().toISOString()},
    (prefix ? prefix + "-" : "") + "角色卡.json");
}
function exportBinder(){
  downloadJSON({kind: "dw-binder-export", version: 1,
    characters: STATE.roster.map(r => ({id: r.id, name: r.name, char: pruneChar(r.char)})),
    custom: pruneCustom(STATE.customData), exportedAt: new Date().toISOString()},
    "角色簿-整册.json");
}
function readJSONFile(f, cb){
  const reader = new FileReader();
  reader.onload = () => {
    try{ cb(JSON.parse(String(reader.result || "")), null); }
    catch(err){ cb(null, err); }
  };
  reader.readAsText(f);
}
function extractChar(data){
  if(data && data.kind === "dw-card-export" && isObj(data.character)){
    return {name: data.name || "", char: data.character, classes: (data.custom && data.custom.classes) || []};
  }
  return null;
}
function appendCharRecord(name, charObj, classes){
  if(classes && classes.length) mergeClasses(classes);
  const c = Object.assign(defaultChar(), charObj);
  const rec = {id: uid(), name: (name && name.trim()) || defaultRosterName(), char: c};
  STATE.roster.unshift(rec);
  STATE.activeId = rec.id;
  normalizeChar();
  afterRosterChange();
}
function applyBinder(data){
  if(!data || data.kind !== "dw-binder-export" || !Array.isArray(data.characters)) return false;
  if(!confirm("将用整册文件替换当前名册（共 " + data.characters.length + " 个角色）？")) return true;
  STATE.roster = data.characters.map(r => ({id: (r && r.id) || uid(), name: (r && r.name) || "", char: Object.assign(defaultChar(), (r && r.char) || {})}));
  if(data.custom && Array.isArray(data.custom.classes)) STATE.customData.classes = data.custom.classes;
  normalizeCustomData();
  STATE.activeId = null;
  ensureChar();
  afterRosterChange();
  return true;
}
function importCharFile(f){
  if(!f) return;
  readJSONFile(f, (data, err) => {
    if(err || !data){ alert("无法识别的角色文件（应为 JSON）。"); return; }
    if(applyBinder(data)) return;
    const ex = extractChar(data);
    if(ex){ appendCharRecord(ex.name, ex.char, ex.classes); return; }
    if(Array.isArray(data.classes)){ mergeClasses(data.classes); afterRosterChange(); return; }
    alert("无法识别的角色文件。");
  });
}
function importBinder(){
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.onchange = e => {
    const f = e.target.files[0];
    if(!f) return;
    readJSONFile(f, (data, err) => {
      if(err || !data){ alert("无法识别的整册文件（应为 JSON）。"); return; }
      if(!applyBinder(data)) alert("请选择整册文件（dw-binder-export）。");
    });
  };
  input.click();
}
function importCharIntoSlot(id){
  const rec = STATE.roster.find(r => r.id === id);
  if(!rec) return;
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.onchange = e => {
    const f = e.target.files[0];
    if(!f) return;
    readJSONFile(f, (data, err) => {
      if(err || !data){ alert("无法识别的角色文件（应为 JSON）。"); return; }
      const ex = extractChar(data);
      if(!ex){ alert("请选择单角色卡文件（dw-card-export）。"); return; }
      const c = Object.assign(defaultChar(), ex.char);
      if(confirm("将用「" + (ex.name || "未命名角色") + "」覆盖「" + rosterLabel(rec) + "」？")){
        rec.char = c;
        if(ex.name && ex.name.trim()) rec.name = ex.name;
        if(ex.classes && ex.classes.length) mergeClasses(ex.classes);
        normalizeChar(rec.char);
        afterRosterChange();
      }
    });
  };
  input.click();
}

/* ============ 启动 ============ */
function init(){
  loadRules();
  applyRulesData(effectiveRules());
  load();
  if(!RULES.data || !RULES.data.classes || !RULES.data.classes.length){
    renderNoRules();
    bind();
    return;
  }
  renderCharSelect();
  renderClassSelect();
  renderPlaybook();
  renderRef();
  bind();
  renderRulesPanel();
  renderRosterPanel();
}
init();
