/* ============ 参考资料边栏与搜索 ============ */
/* 标签映射构建（自 markdown.js 上移；标签属 reference 域） */
function tagSectionData(){
  return RULES.refSections.filter(s => s.type === "tags").map(s => refSectionData(s.id));
}
function buildTagMap(){
  RULES.tagColorMap = {};
  for(const tagsData of tagSectionData()){
    (tagsData.tags || []).forEach(tag => {
      if(tag.name && tag.color){
        RULES.tagColorMap[tag.name] = {
          color: tag.color,
          textColor: tag.textColor || null
        };
      }
    });
    (tagsData.groups || []).forEach(g => {
      (g.tags || []).forEach(tag => {
        if(tag.name && tag.color){
          RULES.tagColorMap[tag.name] = {
            color: tag.color,
            textColor: tag.textColor || null
          };
        }
      });
    });
  }
}

function renderRefTabs(){
  const tabs = $id("refTabs");
  if(!tabs) return;
  tabs.innerHTML = RULES.refSections.map(s =>
    `<button class="ref-tab ${s.id === STATE.refTab ? "active" : ""}" data-ref-tab="${esc(s.id)}">${esc(s.title)}</button>`
  ).join("");
}
function renderRef(){
  const panel = $id("refPanel");
  const cols = $id("mainCols");
  const show = RULES.refSections.length > 0;
  if(panel) panel.classList.toggle("hidden", !show);
  if(cols) cols.classList.toggle("no-ref", !show);
  if(!show) return;

  renderRefTabs();
  const body = $id("refBody");
  STATE.lastSearchItems = [];
  if(!RULES.data || !RULES.data.classes || !RULES.data.classes.length){
    body.innerHTML = '<div class="ref-empty">未加载规则。</div>';
    return;
  }
  const sec = RULES.refSections.find(s => s.id === STATE.refTab);
  if(!sec){
    body.innerHTML = "";
    return;
  }

  if(sec.type === "search"){
    body.innerHTML = renderRefSearch(STATE.searchKw);
  } else if(sec.type === "moves"){
    body.innerHTML = renderRefMoves(sec);
  } else if(sec.type === "tags"){
    body.innerHTML = renderRefTags(sec);
  } else {
    body.innerHTML = '<div class="ref-empty">未知类型。</div>';
  }
}

function refSectionData(sectionId){
  return (RULES.data.reference && RULES.data.reference[sectionId]) || {};
}

function renderRefMoves(sec){
  const data = refSectionData(sec.id);
  if(!data.moves && !data.groups) return '<div class="ref-empty">暂无内容。</div>';

  let html = "";
  html += renderMovesList(data.moves || [], sec, sec);
  for(const g of (data.groups || [])){
    const inner = renderMovesList(g.moves || [], g, sec);
    html += g.title ? `<details class="ref-grp" open><summary>${esc(g.title)}</summary>${inner}</details>` : inner;
  }
  return html || '<div class="ref-empty">暂无内容。</div>';
}

function refItemHtml(item, renderObj){
  return typeof item === "string" ? `<div class="md">${markdownToHtml(item)}</div>` : renderObj(item);
}

function renderMovesList(moves, context, sec){
  return moves.map(m => refItemHtml(m, mv => refMoveCard(createMoveItem(mv, context, sec)))).join("");
}

function createMoveItem(move, context, sec){
  return {
    kind: move.importArea || context.importArea || sec.importArea || null,
    name: move.name,
    html: move.text,
    source: context.title || sec.title,
    group: move.importGroup || context.importGroup || sec.importGroup || null
  };
}

function renderRefTags(sec){
  const data = refSectionData(sec.id);
  if(!data.tags && !data.groups) return '<div class="ref-empty">未定义标签</div>';

  const item = t => refItemHtml(t, tagItemHtml);
  let html = "";
  if(data.tags && data.tags.length){
    html += data.tags.map(item).join("");
  }
  for(const g of (data.groups || [])){
    html += `<details class="ref-grp" open><summary>${esc(g.title)}</summary>${(g.tags || []).map(item).join("")}</details>`;
  }
  return html || '<div class="ref-empty">未定义标签</div>';
}

function refDetailsState(){
  const body = $id("refBody");
  return body ? [...body.querySelectorAll("details")].map(d => d.open) : [];
}
function restoreRefDetails(state){
  const body = $id("refBody");
  if(!body) return;
  [...body.querySelectorAll("details")].forEach((d, i) => { if(i < state.length) d.open = state[i]; });
}

function importTarget(kind){
  const area = kind && RULES.areas[kind];
  return (area && area.type === "moveList") ? area : null;
}
function refCard(item){
  const idx = importTarget(item.kind) ? STATE.lastSearchItems.push(item) - 1 : -1;
  const src = item.source ? `<span class="src">${esc(item.source)}</span>` : "";
  const btn = (idx >= 0 && STATE.mode === "edit")
    ? `<div class="rmv-foot"><button class="rmv-b" data-imp="${idx}">＋ 导入</button></div>` : "";
  return `<details class="rmv"><summary>${inlineMarkdown(item.name || "")}${src}</summary><div class="rmv-t">${markdownToHtml(item.html)}</div>${btn}</details>`;
}
function refMoveCard(item){
  const idx = importTarget(item.kind) ? STATE.lastSearchItems.push(item) - 1 : -1;
  const btn = (idx >= 0 && STATE.mode === "edit") ? `<button class="mv-imp" data-imp="${idx}">＋ 导入</button>` : "";
  return `<div class="mv"><div class="mv-h"><div class="mv-n">${inlineMarkdown(item.name || "")}</div>${btn}</div><div class="mv-t">${markdownToHtml(item.html)}</div></div>`;
}
function tagItemHtml(tag){
  const desc = tag.description ? ` ${inlineMarkdown(tag.description)}` : "";
  return `<div class="tag-item">${inlineMarkdown(`{${tag.name}}`)}${desc}</div>`;
}
function renderRefSearch(kw){
  return `<input class="ref-search" id="refSearch" placeholder="搜索动作、${esc(getClassLabel())}、分组、法术…" value="${esc(kw || "")}"><div id="refSearchResults">${searchResultsHtml(kw || "")}</div>`;
}
function areaFor(cls, areaKey){
  return getAreaHeader(areaKey, cls);
}
function moveListAreaKeys(cls){
  return Object.keys(RULES.areas).filter(k => { const a = areaFor(cls, k); return a && a.type === "moveList"; });
}
function collectGroupLabels(){
  const out = [];
  const seen = new Set();
  (RULES.data.classes || []).forEach(c => {
    moveListAreaKeys(c).forEach(areaKey => {
      const a = areaFor(c, areaKey);
      (a.groups || []).forEach(g => {
        if(!g.label) return;
        const k = areaKey + "::" + g.key + "::" + g.label;
        if(seen.has(k)) return;
        seen.add(k);
        out.push({label: g.label, key: g.key, areaKey});
      });
    });
  });
  return out;
}
function classMovesFlat(c){
  const items = [];
  moveListAreaKeys(c).forEach(areaKey => {
    const a = areaFor(c, areaKey);
    const kind = a.exportArea || areaKey;
    const expGroup = a.exportGroup;
    (a.groups || []).forEach(g => (g.moves || []).forEach(m => items.push({kind, name: m.name, html: m.text, source: c.name, group: (expGroup || g.key), classId: c.id})));
    (a.moves || []).forEach(m => items.push({kind, name: m.name, html: m.text, source: c.name, group: expGroup, classId: c.id}));
  });
  return items;
}
function sectionSearchItems(sec){
  if(sec.type !== "moves") return [];
  const data = refSectionData(sec.id);
  const items = [];
  const addMove = (m, context) => {
    if(typeof m === "string") return;
    items.push({
      kind: m.importArea || context.importArea || sec.importArea || null,
      name: m.name,
      html: m.text,
      source: sec.title,
      group: m.importGroup || context.importGroup || sec.importGroup || null
    });
  };
  (data.moves || []).forEach(m => addMove(m, sec));
  for(const g of (data.groups || [])){
    (g.moves || []).forEach(m => addMove(m, g));
  }
  return items;
}
function buildSearchIndex(){
  const classes = (RULES.data && RULES.data.classes) || [];
  const classEntries = classes.map(c => ({ cls: c, moves: classMovesFlat(c) }));
  const searchable = [];
  classEntries.forEach(e => {
    e.moves.forEach(it => {
      it.plain = stripTags(it.html);
      searchable.push(it);
    });
  });
  RULES.refSections.forEach(sec => {
    sectionSearchItems(sec).forEach(it => {
      it.plain = stripTags(it.html);
      searchable.push(it);
    });
  });
  const groupLabels = collectGroupLabels();
  const ref = (RULES.data && RULES.data.reference) || {};
  const refGroups = [];
  const allTags = [];
  for(const sectionId of Object.keys(ref)){
    const sec = RULES.refSections.find(s => s.id === sectionId);
    if(!sec || (sec.type !== "moves" && sec.type !== "tags")) continue;
    const data = ref[sectionId];
    (data.groups || []).forEach(g => {
      if(g.title) refGroups.push({ sec, group: g });
    });
    if(sec.type === "tags"){
      (data.tags || []).forEach(tag => {
        if(typeof tag === "object" && tag !== null) allTags.push(tag);
      });
      (data.groups || []).forEach(g => {
        (g.tags || []).forEach(tag => {
          if(typeof tag === "object" && tag !== null) allTags.push(tag);
        });
      });
    }
  }
  RULES.searchIndex = { classEntries, searchable, groupLabels, refGroups, allTags };
}
function searchResultsHtml(kw){
  kw = (kw || "").trim();
  STATE.lastSearchItems = [];
  if(!kw) return `<div class="ref-empty">输入关键词，可搜动作名/正文、${esc(getClassLabel())}名、分组名、法术。</div>`;
  if(!RULES.searchIndex) buildSearchIndex();
  const idx = RULES.searchIndex;
  const parts = [];
  // 1. 职业
  const classMatches = idx.classEntries.filter(e => e.cls.name.includes(kw));
  classMatches.forEach(({ cls: c, moves }) => {
    const intro = c.intro ? `<div class="ref-intro">${markdownToHtml(c.intro)}</div>` : "";
    const cards = moves.map(refCard).join("");
    parts.push(`<div class="ref-sec">${esc(getClassLabel())}：${esc(c.name)}</div>${intro}${cards}`);
  });
  // 2. 分组名
  const matchedGroups = idx.groupLabels.filter(g => g.label.includes(kw));
  const matchedGroupKeys = new Set(matchedGroups.map(g => g.areaKey + "::" + g.key));
  const inMatchedGroup = it => !!it.group && matchedGroupKeys.has(it.kind + "::" + it.group);
  if(matchedGroups.length){
    const byArea = {};
    matchedGroups.forEach(g => { (byArea[g.areaKey] = byArea[g.areaKey] || []).push(g.label); });
    for(const areaKey of Object.keys(byArea)){
      const items = idx.searchable.filter(it => it.kind === areaKey && inMatchedGroup(it));
      if(!items.length) continue;
      const cards = items.map(refCard).join("");
      const title = (RULES.areas[areaKey] && RULES.areas[areaKey].title) || areaKey;
      parts.push(`<div class="ref-sec">${esc(title)}：${esc(byArea[areaKey].join("、"))}</div>${cards}`);
    }
  }
  // 2b. reference 中 group title 的搜索
  idx.refGroups.forEach(({ sec, group: g }) => {
    if(!g.title.includes(kw)) return;
    let inner = "";
    if(sec.type === "moves"){
      inner = (g.moves || []).map(m => refItemHtml(m, mv => refCard(createMoveItem(mv, g, sec)))).join("");
    } else {
      inner = (g.tags || []).map(t => refItemHtml(t, tagItemHtml)).join("");
    }
    if(inner){
      parts.push(`<div class="ref-sec">${esc(sec.title)}：${esc(g.title)}</div>${inner}`);
    }
  });
  // 3. 标签词条
  const tagMatches = idx.allTags.filter(tag =>
    (tag.name || "").includes(kw) || (tag.description || "").includes(kw)
  );
  // 4. 关键词匹配（去重）
  const matchedClassIds = new Set(classMatches.map(e => e.cls.id));
  const kwItems = idx.searchable.filter(it => {
    if(!((it.name || "").includes(kw) || (it.plain || "").includes(kw))) return false;
    if(it.classId && matchedClassIds.has(it.classId)) return false;
    if(inMatchedGroup(it)) return false;
    return true;
  });
  if(tagMatches.length || kwItems.length){
    const tags = tagMatches.map(tagItemHtml).join("");
    const cards = kwItems.map(refCard).join("");
    parts.push(`<div class="ref-sec">关键词匹配</div>${tags}${cards}`);
  }
  if(!parts.length) return `<div class="ref-empty">没有找到匹配「${esc(kw)}」的内容。</div>`;
  return parts.join("");
}
function importSearchItem(idx){
  const char = activeChar();
  const item = STATE.lastSearchItems[idx];
  if(!item) return;
  const cls = getClass(char.classId);
  const areaKey = item.kind;
  const area = cls ? areaFor(cls, areaKey) : null;

  if(!area || area.type !== "moveList"){
    alert(areaKey ? `当前规则里没有可接收的「${areaKey}」动作区域。` : "该条目没有声明导入目标。");
    return;
  }
  if(!boundMoveTaken(area)){
    const need = area.boundMove;
    const title = (RULES.areas[areaKey] && RULES.areas[areaKey].title) || areaKey;
    alert(`「${title}」要先取得「${need}」才会出现，现在导入会看不到。`);
    return;
  }
  const groupKey = ensureMoveListGroup(areaKey, item.group || null);
  moveListCustomMoves(areaKey).push({id: uid(), name: item.name, text: item.html, group: groupKey || null});
  renderPlaybook(); save();
}
