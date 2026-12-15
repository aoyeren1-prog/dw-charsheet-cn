/* ============ DOM 根 ============ */
/* 所有「找元素」与「UI 事件委托」都从这里出发，不再直接用 document。
   单页运行时 APP_ROOT 就是 document.body；
   将来如果考虑嵌入 Foundry VTT 等工具，理论上只需把 APP_ROOT 指向
   应用自身的根元素，其余代码一律不变。 */
const APP_ROOT = document.body;
function $id(id){ return APP_ROOT.querySelector("#" + id); }
function $q(sel){ return APP_ROOT.querySelector(sel); }
function $qa(sel){ return APP_ROOT.querySelectorAll(sel); }

/* ============ 全局状态容器 ============ */
const RULES = {
  data: null,
  meta: {},
  header: {charInfo:[], stats:{}, metrics:{}},
  headerCache: {},
  areaCache: {},
  refSections: [],
  areas: {},
  tagColorMap: {},
  searchIndex: null,
};

const STATE = {
  mode: "edit",
  refTab: null,          // 实际值由 refSections 的第一个页签决定
  introCollapsed: true,  // playbook 名下的 intro 是否折叠（默认折叠）
  searchKw: "",
  lastSearchItems: [],
  boxReg: {},
  ruleStack: [],
  roster: [],            // 名册：[{id, name, char}]
  activeId: null,        // 当前角色记录 id
  customData: {classes:[]}, // 全局：仅自定义职业定义（动作/分组已随角色存）
  storageWarned: false,
};

function uid(){ return "c" + Math.random().toString(36).slice(2, 9); }

function activeRecord(){
  return STATE.roster.find(r => r.id === STATE.activeId) || null;
}
function activeChar(){
  const rec = activeRecord();
  return rec ? rec.char : null;
}

/* ============ 规则应用与配置解析 ============ */
function applyData(data){
  RULES.data = data || {};
  RULES.meta = RULES.data.meta || {};
  RULES.header = resolveHeader(RULES.meta.header);
  RULES.headerCache = {};
  RULES.areaCache = {};
  RULES.areas = RULES.meta.areas || {};
  RULES.refSections = RULES.meta.refSections || [];
  if(!RULES.refSections.some(s => s.id === STATE.refTab)){
    STATE.refTab = RULES.refSections[0] ? RULES.refSections[0].id : null;
  }
  buildTagMap();
  buildSearchIndex();
}

function getClassLabel(){ return RULES.meta.classLabel || "职业"; }

function resolveHeader(h){
  const src = isObj(h) ? h : {};
  const stats = isObj(src.stats) ? src.stats : {};
  const metrics = isObj(src.metrics) ? src.metrics : {};
  return {
    charInfo: Array.isArray(src.charInfo) ? src.charInfo : [],
    stats: {
      prompt: stats.prompt || "",
      modTable: isObj(stats.modTable) ? stats.modTable : null,
      items: Array.isArray(stats.items) ? stats.items : [],
      flags: Array.isArray(stats.flags) ? stats.flags : [],
      resetOnClassChange: stats.resetOnClassChange
    },
    metrics: {
      columns: metrics.columns || 2,
      fields: Array.isArray(src.metrics && src.metrics.fields) ? src.metrics.fields : [],
      resetOnClassChange: metrics.resetOnClassChange
    }
  };
}

function headerFor(cls){
  if(!cls || !isObj(cls.header)) return RULES.header;
  const k = cls.id || "";
  if(!RULES.headerCache[k]) RULES.headerCache[k] = resolveHeader(deepMerge(RULES.meta.header || {}, cls.header));
  return RULES.headerCache[k];
}

function resolveAreaLayout(layout, cls){
  const hasArea = k => !!RULES.areas[k] || !!(cls && cls.areas && cls.areas[k]);
  const pick = side => (layout[side] || []).filter(hasArea);
  if(!layout){
    const keys = Object.keys(RULES.areas);
    if(cls && cls.areas) Object.keys(cls.areas).forEach(k => { if(!keys.includes(k)) keys.push(k); });
    return { left: keys, right: [] };
  }
  const left = pick("left");
  const right = pick("right").filter(k => !left.includes(k));
  return { left, right };
}

function mergedClasses(){ return (RULES.data.classes || []).concat(STATE.customData.classes || []); }
function getClass(id){ return mergedClasses().find(c => c.id === id); }
function reqList(mv){ return mv.requires ? (Array.isArray(mv.requires) ? mv.requires : [mv.requires]) : []; }
function repList(mv){ return mv.replaces ? (Array.isArray(mv.replaces) ? mv.replaces : [mv.replaces]) : []; }

function cssEsc(s){
  if(window.CSS && CSS.escape) return CSS.escape(String(s));
  return String(s).replace(/["\\]/g, "\\$&");
}
function stateCount(c){ return Math.max(2, parseInt(c.states, 10) || 2); }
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

/* ============ 角色数据 ============ */
function defaultChar(){
  return {
    classId:"", fields:{}, stats:{}, states:{},
    areaData:{}, moveListSelections:{}, moveListGroupNames:{}, moveListNames:{}, moveListTexts:{},
    moveListMoves:{}, moveListGroups:{}
  };
}
function seedChar(c, header){
  header.charInfo.forEach(f => {
    if(c.fields[f.id] === undefined){
      const seed = fieldSeed(f);
      if(seed !== undefined) c.fields[f.id] = seed;
    }
  });
  header.stats.items.forEach(s => {
    if(c.stats[s.id] === undefined && s.default !== undefined){
      c.stats[s.id] = s.default;
    }
  });
}
function fieldSeed(f){
  if(f.default !== undefined) return f.default;
  if(f.type === "track") return 0;
  if(f.type === "number") return undefined;
  return "";
}
function fieldResets(field, subBlockFlag){
  if(field && field.resetOnClassChange !== undefined) return !!field.resetOnClassChange;
  if(subBlockFlag !== undefined) return !!subBlockFlag;
  return true;
}

/* ============ 持久化 ============ */
function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function lsSet(k, v){
  try{
    localStorage.setItem(k, v);
  }catch(e){
    if(!STATE.storageWarned){
      STATE.storageWarned = true;
      alert("本地存储写入失败（可能是浏览器存储空间已满或隐私模式禁用了 localStorage）。\n\n本次及后续修改可能无法在刷新后保留，建议立即使用「角色簿 → 导出」备份角色 JSON。");
    }
  }
}

const PRUNE_PROTECT = ["fields", "stats", "states"];
function pruneEmpty(o, protect){
  if(Array.isArray(o)) return o;
  if(o && typeof o === "object"){
    for(const k of Object.keys(o)){
      const v = o[k];
      if(Array.isArray(v) && v.length === 0){ delete o[k]; continue; }
      if(v && typeof v === "object" && !Array.isArray(v)){
        pruneEmpty(v, protect);
        if(Object.keys(v).length === 0 && !(protect && protect.includes(k))) delete o[k];
      }
    }
  }
  return o;
}
function pruneChar(c){ return pruneEmpty(cloneDeep(c), PRUNE_PROTECT); }
function pruneCustom(c){ return pruneEmpty(cloneDeep(c)); }
function save(){
  lsSet("dw-roster", JSON.stringify(STATE.roster.map(r => ({id: r.id, name: r.name, char: pruneChar(r.char)}))));
  lsSet("dw-active", JSON.stringify(STATE.activeId));
  lsSet("dw-custom", JSON.stringify(pruneCustom(STATE.customData)));
  lsSet("dw-ui", JSON.stringify({mode: STATE.mode, refTab: STATE.refTab, introCollapsed: STATE.introCollapsed}));
}
function saveRules(){ lsSet("dw-rules-stack", JSON.stringify(STATE.ruleStack)); }
function loadRules(){
  const s = lsGet("dw-rules-stack");
  if(s !== null){
    try{ const arr = JSON.parse(s); if(Array.isArray(arr)) STATE.ruleStack = arr; }catch(e){}
    return;
  }
}
function normalizeCustomData(){
  STATE.customData.classes = STATE.customData.classes || [];
}
function normalizeChar(c){
  const char = c || activeChar();
  if(!char) return;
  char.fields = char.fields || {};
  char.stats = char.stats || {};
  char.states = char.states || {};
  char.areaData = char.areaData || {};
  char.moveListSelections = char.moveListSelections || {};
  char.moveListGroupNames = char.moveListGroupNames || {};
  char.moveListNames = char.moveListNames || {};
  char.moveListTexts = char.moveListTexts || {};
  char.moveListMoves = char.moveListMoves || {};
  char.moveListGroups = char.moveListGroups || {};
  Object.values(char.moveListMoves).forEach(arr => (arr || []).forEach(m => { if(!m.id) m.id = uid(); }));
  Object.values(char.moveListGroups).forEach(arr => (arr || []).forEach(g => { if(!g.key) g.key = uid(); }));
  seedChar(char, headerFor(getClass(char.classId)));
}

/* ============ 名册（多角色） ============ */
function defaultRosterName(){
  if(!STATE.roster.some(r => r.name === "未命名角色")) return "未命名角色";
  let i = 2;
  while(STATE.roster.some(r => r.name === ("未命名角色" + i))) i++;
  return "未命名角色" + i;
}
function isDefaultRosterName(n){
  return !n || n === "未命名角色" || /^未命名角色\d+$/.test(n);
}
function newCharRecord(){
  return {id: uid(), name: defaultRosterName(), char: defaultChar()};
}
function rosterLabel(rec){
  return (rec.name && rec.name.trim()) || "未命名角色";
}
function ensureChar(){
  if(!STATE.roster.length) STATE.roster.push(newCharRecord());
  if(!STATE.roster.find(r => r.id === STATE.activeId)) STATE.activeId = STATE.roster[0].id;
  normalizeChar();
}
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
function mergeClasses(classes){
  const seen = new Set(STATE.customData.classes.map(x => x.id));
  STATE.customData.classes = STATE.customData.classes.concat((classes || []).filter(x => x && x.id && !seen.has(x.id)));
}
function load(){
  try{
    const rs = lsGet("dw-roster");
    if(rs !== null){
      const arr = JSON.parse(rs);
      if(Array.isArray(arr)){
        STATE.roster = arr.map(r => ({id: (r && r.id) || uid(), name: (r && r.name) || "", char: Object.assign(defaultChar(), (r && r.char) || {})}));
      }
    }
    const act = lsGet("dw-active");
    if(act !== null){ try{ STATE.activeId = JSON.parse(act); }catch(e){} }
    const cu = lsGet("dw-custom"); if(cu){ try{ STATE.customData = JSON.parse(cu); }catch(e){} }
    const ui = lsGet("dw-ui");
    if(ui){
      try{
        const u = JSON.parse(ui);
        if(u.mode === "view" || u.mode === "edit") STATE.mode = u.mode;
        if(u.refTab && RULES.refSections.some(s => s.id === u.refTab)) STATE.refTab = u.refTab;
        if(typeof u.introCollapsed === "boolean") STATE.introCollapsed = u.introCollapsed;
      }catch(e){}
    }
  }catch(e){}
  normalizeCustomData();
  ensureChar();
}

/* ============ 规则栈 ============ */
function effectiveRules(){
  return STATE.ruleStack.reduce((acc, layer) => deepMerge(acc, layer.data), {});
}
function applyEffective(){
  applyData(effectiveRules());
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
  applyData(null);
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
