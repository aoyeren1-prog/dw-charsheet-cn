/* ============ 数值工具 ============ */
function isFilled(v){
  return v !== undefined && v !== null && v !== "";
}
function parseNumOrNull(v){
  if(typeof v === "number") return Number.isFinite(v) ? Math.trunc(v) : null;
  if(v === undefined || v === null) return null;
  const s = String(v).trim();
  if(!/^-?\d+$/.test(s)) return null;
  return parseInt(s, 10);
}

/* ============ 属性、状态、公式与区域配置查询 ============ */
function statItem(statKey, header){
  const char = activeChar();
  const h = header || headerFor(getClass(char.classId));
  return h.stats.items.find(s => s.id === statKey || s.label === statKey) || null;
}
function statValue(statKey, header){
  const char = activeChar();
  const item = statItem(statKey, header);
  if(!item) return null;
  const v = char.stats[item.id];
  if(v === null) return null;
  if(v === undefined || v === "") return item.default !== undefined ? parseNumOrNull(item.default) : null;
  return parseNumOrNull(v);
}
function rawMod(item, value, header){
  if(value === null || value === undefined) return null;
  const char = activeChar();
  if(item.type !== "score") return value;
  const h = header || headerFor(getClass(char.classId));
  const table = h.stats.modTable;
  if(!table) return 0;
  for(const r of Object.keys(table)){
    const parts = String(r).split("-");
    const lo = parseInt(parts[0], 10);
    const hi = parts.length > 1 ? parseInt(parts[1], 10) : Infinity;
    if(!Number.isNaN(lo) && value >= lo && value <= hi) return table[r];
  }
  return 0;
}
function effModOf(item, header){
  const char = activeChar();
  const h = header || headerFor(getClass(char.classId));
  const value = statValue(item.id, h);
  if(value === null) return null;
  const rm = rawMod(item, value, h);
  return rm === null ? null : rm - statePenalty(item, h);
}
function statePenalty(item, header){
  const char = activeChar();
  const h = header || headerFor(getClass(char.classId));
  let penalty = 0;
  boundFlags(item, h).forEach(c => {
    if(c.effect !== "modPenalty") return;
    if((char.states[c.id] || 0) > 0) penalty += 1;
  });
  return penalty;
}
function boundFlags(item, header){
  const char = activeChar();
  const h = header || headerFor(getClass(char.classId));
  return h.stats.flags.filter(c =>
    c.boundStat !== undefined && (c.boundStat === item.id || c.boundStat === item.label));
}
function repColorFor(item, header){
  const char = activeChar();
  const h = header || headerFor(getClass(char.classId));
  for(const c of boundFlags(item, h)){
    if(c.effect === "colorRep" && (char.states[c.id] || 0) > 0) return c.color || null;
  }
  return null;
}
function fmtMod(m){
  if(m === null || m === undefined) return "—";
  return (m > 0 ? "+" : "") + m;
}
function refreshMods(){
  const char = activeChar();
  const header = headerFor(getClass(char.classId));
  header.stats.items.forEach(item => {
    const el = $q(`[data-mod="${cssEsc(item.id)}"]`);
    if(el){
      const em = effModOf(item, header);
      el.textContent = fmtMod(em);
      el.classList.toggle("penalized", em !== null && statePenalty(item, header) > 0);
    }
  });
}

function findHeaderField(key, header){
  const h = header || headerFor(getClass(activeChar().classId));
  return h.charInfo.concat(h.metrics.fields).find(f => f.id === key || f.label === key) || null;
}
function findRightStatByLabel(label){
  const char = activeChar();
  const cls = getClass(char.classId);
  const keys = new Set(Object.keys(RULES.areas));
  if(cls && cls.areas) Object.keys(cls.areas).forEach(k => keys.add(k));
  for(const areaKey of keys){
    const stats = getAreaHeader(areaKey, cls).rightStats || [];
    const def = stats.find(s => s.label === label);
    if(def) return def;
  }
  return null;
}
function evalFormula(formula, ctx){
  const char = activeChar();
  const terms = String(formula || "").split("+").map(t => t.trim()).filter(t => t !== "");
  if(!terms.length) return null;
  const header = headerFor(getClass(char.classId));
  let sum = 0;
  for(const t of terms){
    if(/^-?\d+$/.test(t)){ sum += parseInt(t, 10); continue; }
    if(statItem(t, header)){
      const sv = statValue(t, header);
      if(sv === null) return null;
      sum += sv;
      continue;
    }
    if(findHeaderField(t, header)){
      const fv = fieldValueByKey(t, header);
      if(fv === null) return null;
      sum += fv;
      continue;
    }
    if(findRightStatByLabel(t)){
      const rv = statValueByLabel(t);
      if(rv === null) return null;
      sum += rv;
      continue;
    }
    return null;
  }
  return sum;
}
function fieldValueByKey(key, header){
  const char = activeChar();
  const def = findHeaderField(key, header);
  if(!def) return null;
  const cur = char.fields[def.id];
  if(cur === null) return null;
  if(isFilled(cur)) return parseNumOrNull(cur);
  return def.default !== undefined ? parseNumOrNull(def.default) : null;
}
function statValueByLabel(label){
  const char = activeChar();
  const def = findRightStatByLabel(label);
  if(!def) return null;
  const cur = char.fields[def.key];
  if(cur === null) return null;
  if(isFilled(cur)) return parseNumOrNull(cur);
  return def.default !== undefined ? parseNumOrNull(def.default) : null;
}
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

function getAreaHeader(areaKey, cls){
  const cacheKey = (cls ? (cls.id || "") : "") + "\0" + areaKey;
  if(RULES.areaCache[cacheKey]) return RULES.areaCache[cacheKey];
  const override = (cls && cls.areas && cls.areas[areaKey]) || {};
  const base = RULES.areas[areaKey];
  const res = !base ? deepMerge({}, override) : deepMerge(base, override);
  RULES.areaCache[cacheKey] = res;
  return res;
}
function findRightStat(areaKey, statKey, cls){
  const h = getAreaHeader(areaKey, cls);
  return (h.rightStats || []).find(s => s.key === statKey) || null;
}
function statDefByKey(statKey, cls){
  const keys = new Set(Object.keys(RULES.areas));
  if(cls && cls.areas) Object.keys(cls.areas).forEach(k => keys.add(k));
  for(const areaKey of keys){
    const d = findRightStat(areaKey, statKey, cls);
    if(d) return d;
  }
  return null;
}
function statFormula(statKey, cls){
  const d = statDefByKey(statKey, cls);
  return d ? d.formula : undefined;
}
function defaultStatValue(statKey, cls){
  const d = statDefByKey(statKey, cls);
  if(!d) return null;
  if(d.formula){
    const v = evalFormula(d.formula);
    if(v != null) return v;
  }
  if(d.default !== undefined) return d.default;
  return null;
}
function defaultFieldValue(field){
  if(field.formula){
    const v = evalFormula(field.formula);
    if(v != null) return v;
  }
  if(field.default !== undefined) return field.default;
  if(field.type === "track") return 0;
  if(field.type === "number") return null;
  return "";
}
function shownFieldValue(def, key){
  const char = activeChar();
  const raw = char.fields[key];
  if(raw === null) return null;
  if(raw !== undefined && raw !== "") return raw;
  return def ? defaultFieldValue(def) : null;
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
