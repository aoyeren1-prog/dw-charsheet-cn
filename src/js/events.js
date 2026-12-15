/* ============ 事件处理、导出导入与启动 ============ */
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
      ref.set(toggleTextBox(ref.get(), idx));
      renderPlaybook(); save();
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
  if(d.introToggle !== undefined){ STATE.introCollapsed = !STATE.introCollapsed; renderPlaybook(); save(); return; }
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
    renderPlaybook(); save(); return;
  }
  if(d.fieldTrack !== undefined){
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
    renderPlaybook(); save(); return;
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
    renderPlaybook(); save(); return;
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

function bind(){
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
  $id("btnClearRules").addEventListener("click", clearRules);
  $id("btnPrint").addEventListener("click", () => {
    const prev = STATE.mode; STATE.mode = "view"; renderPlaybook();
    const restore = () => { STATE.mode = prev; renderPlaybook(); window.removeEventListener("afterprint", restore); };
    window.addEventListener("afterprint", restore);
    window.print();
  });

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
  applyData(effectiveRules());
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
