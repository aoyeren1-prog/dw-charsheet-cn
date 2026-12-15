/* ============ 区域渲染（plain / moveList / fillbox）与 moveList 操作 ============ */
function renderAreaHeader(areaKey, cls, extraRight){
  const area = getAreaHeader(areaKey, cls);
  if(!area.title) return "";

  let leftSide = esc(area.title);
  if(area.note) leftSide += ` <small>${esc(area.note)}</small>`;

  const right = (area.rightStats || []).map(s => renderRightStat(s, cls));
  if(extraRight) right.push(extraRight);
  const rightSide = right.length ? `<span class="h3r">${right.join(" ")}</span>` : "";

  return `<h3><span>${leftSide}</span>${rightSide}</h3>`;
}

function renderRightStat(stat, cls){
  const char = activeChar();
  const cur = char.fields[stat.key];
  let val;
  if(cur === null) val = null;
  else if(isFilled(cur)) val = cur;
  else val = defaultStatValue(stat.key, cls);

  let html = `${esc(stat.label)} `;

  if(stat.type === "display"){
    html += `<b>${esc(!isFilled(val) ? "—" : val)}</b>`;
  } else if(STATE.mode === "edit"){
    const type = stat.type === "number" ? "number" : "text";
    html += `<input type="${type}" data-field-scope="field" data-field-key="${esc(stat.key)}" value="${esc(val == null ? "" : val)}"${boundsAttr(stat)}>`;
  } else {
    html += `<b>${esc(!isFilled(val) ? "—" : val)}</b>`;
  }

  if(stat.formula) html += ` <span class="faint">${formulaHint(stat.formula, stat.key)}</span>`;

  return html;
}

/* ============ Plain 区域模板 ============ */
function plainGet(areaKey, key, dflt){
  const char = activeChar();
  const a = char.areaData && char.areaData[areaKey];
  const v = a ? a[key] : undefined;
  return v === undefined ? dflt : v;
}
function plainSet(areaKey, key, val){
  const char = activeChar();
  if(!char.areaData) char.areaData = {};
  if(!char.areaData[areaKey]) char.areaData[areaKey] = {};
  char.areaData[areaKey][key] = val;
}
function getPlainRenderStrategy(el){
  const viewMode = (STATE.mode === "edit") ? "editable" : (el.view || "readonly");
  return {
    shouldRender: viewMode !== "hide",
    isEditable: viewMode === "editable",
    addGreyClass: viewMode === "grey",
    hideUnselected: viewMode === "hideUnselect",
    greyUnselected: viewMode === "greyUnselect"
  };
}

function plainText(areaKey, el, idx){
  const strategy = getPlainRenderStrategy(el);
  if(!strategy.shouldRender) return "";

  const stateKey = el.key || ("_text" + idx);
  const boxKey = "plain::" + areaKey + "::" + stateKey;
  const raw = plainGet(areaKey, stateKey, el.value || "");
  const pb = protectBlanks(raw);
  const content = pb.restore(renderFieldMarkdown(
    pb.text,
    boxKey,
    () => plainGet(areaKey, stateKey, el.value || ""),
    t => plainSet(areaKey, stateKey, t)
  ), areaKey, strategy.isEditable);

  const wrapped = `<div class="md">${content}</div>`;
  return strategy.addGreyClass ? `<div class="grey">${wrapped}</div>` : wrapped;
}

function plainHint(areaKey, el){
  const strategy = getPlainRenderStrategy(el);
  if(!strategy.isEditable) return "";
  return `<div class="hint md">${markdownToHtml(el.value || "")}</div>`;
}

function plainChoices(areaKey, el){
  const strategy = getPlainRenderStrategy(el);
  if(!strategy.shouldRender) return "";

  const selected = plainGet(areaKey, el.key, []);
  const options = el.value || [];

  let visible = options;
  if(!strategy.isEditable && strategy.hideUnselected){
    visible = options.filter(o => selected.includes(o));
    if(!visible.length) return "";
  }

  const useLineLayout = el.layout !== "break";
  const bind = `data-plain-op="choice" data-area-key="${esc(areaKey)}" data-key="${esc(el.key)}"`;

  const boxes = visible.map(o => {
    const checked = selected.includes(o);
    const dis = strategy.isEditable ? "" : " disabled";
    const itemGrey = (strategy.greyUnselected && !checked) ? " grey" : "";
    if(useLineLayout){
      return `<label class="${itemGrey}" style="display:inline-flex;align-items:center;gap:4px;font-size:12.5px"><input type="checkbox" class="chk" value="${esc(o)}" ${bind}${checked ? " checked" : ""}${dis}> ${renderInline(o, areaKey, strategy.isEditable)}</label>`;
    }
    return `<div class="opt${itemGrey}"><label class="optt"><input type="checkbox" class="chk" value="${esc(o)}" ${bind}${checked ? " checked" : ""}${dis}> ${renderInline(o, areaKey, strategy.isEditable)}</label></div>`;
  }).join("");

  if(!el.label){
    const html = useLineLayout ? `<div class="addrow" style="margin-top:0">${boxes}</div>` : boxes;
    return strategy.addGreyClass ? `<div class="grey">${html}</div>` : html;
  }

  if(useLineLayout){
    const content = `<div class="choices-line"><b style="white-space:nowrap">${renderInline(el.label, areaKey, strategy.isEditable)}：</b><div class="choices-line-items">${boxes}</div></div>`;
    return strategy.addGreyClass ? `<div class="grey">${content}</div>` : content;
  } else {
    const content = `<div class="choices-break"><b class="choices-label">${renderInline(el.label, areaKey, strategy.isEditable)}：</b><div>${boxes}</div></div>`;
    return strategy.addGreyClass ? `<div class="grey">${content}</div>` : content;
  }
}

function plainInput(areaKey, el){
  const strategy = getPlainRenderStrategy(el);
  if(!strategy.shouldRender) return "";

  const value = plainGet(areaKey, el.key, el.prefix || "");
  const lab = el.label ? `<b>${renderInline(el.label, areaKey, strategy.isEditable)}</b>：` : "";

  if(strategy.isEditable){
    const hintHtml = el.hint ? `<div class="origin-hint">${esc(el.hint)}</div>` : "";
    return `<div class="origin-line"><div class="origin-row">${lab}<input data-plain-op="input" data-area-key="${esc(areaKey)}" data-key="${esc(el.key)}" value="${esc(value)}" placeholder="${esc(el.tip || "")}"></div>${hintHtml}</div>`;
  } else {
    if(!value) return "";
    const html = `<div class="origin-line">${lab}${esc(value)}</div>`;
    return strategy.addGreyClass ? html.replace(/^<div/, '<div class="grey"') : html;
  }
}

function plainTrack(areaKey, el){
  const strategy = getPlainRenderStrategy(el);
  if(!strategy.shouldRender) return "";
  const dis = strategy.isEditable ? "" : " disabled";
  const segs = el.value || [];

  const labelIdx = [];
  let acc = 0, zeroIndex = -1;
  for(const item of segs){
    if(item.label !== undefined){
      labelIdx.push(acc);
      if(item.zero && zeroIndex < 0) zeroIndex = acc;
    } else if(item.slots !== undefined) acc += item.slots;
  }
  const hasZero = zeroIndex >= 0;
  if(!hasZero) zeroIndex = labelIdx.length ? labelIdx[0] : 0;

  const dual = el.dual === true && hasZero;
  const raw = plainGet(areaKey, el.key, 0);
  const o = dual ? (raw && typeof raw === "object" ? raw : {}) : null;
  const leftFill = dual ? (o.left || 0) : (raw < 0 ? -raw : 0);
  const rightFill = dual ? (o.right || 0) : (raw > 0 ? raw : 0);

  const firstAtLeast = x => { for(let i = 0; i < labelIdx.length; i++) if(labelIdx[i] >= x) return i; return -1; };
  const lastAtMost = x => { for(let i = labelIdx.length - 1; i >= 0; i--) if(labelIdx[i] <= x) return i; return -1; };
  const hl = new Set();
  if(el.highlight === "all") labelIdx.forEach((_, i) => hl.add(i));
  else if(dual){
    const li = firstAtLeast(zeroIndex - leftFill), ri = lastAtMost(zeroIndex + rightFill);
    if(labelIdx[li] === zeroIndex && labelIdx[ri] === zeroIndex) hl.add(li);
    else { if(labelIdx[li] !== zeroIndex) hl.add(li); if(labelIdx[ri] !== zeroIndex) hl.add(ri); }
  } else {
    const cur = raw >= 0 ? lastAtMost(zeroIndex + raw) : firstAtLeast(zeroIndex + raw);
    if(cur >= 0) hl.add(cur);
  }

  const slotOn = gi => (gi >= zeroIndex - leftFill && gi < zeroIndex) || (gi >= zeroIndex && gi < zeroIndex + rightFill);
  let gi = 0, li = 0, html = "";
  for(const item of segs){
    if(item.label !== undefined){
      html += `<span class="trl${hl.has(li) ? " on" : ""}">${renderInline(item.label, areaKey, strategy.isEditable)}</span>`;
      li++;
    } else if(item.slots !== undefined){
      for(let i = 0; i < item.slots; i++){
        html += `<button type="button" class="trc${slotOn(gi) ? " on" : ""}" data-plain-op="track" data-area-key="${esc(areaKey)}" data-key="${esc(el.key)}" data-gi="${gi}" data-zero="${zeroIndex}" data-dual="${dual ? 1 : 0}"${dis}></button>`;
        gi++;
      }
    }
  }

  const trackHtml = `<div class="track">${html}</div>`;
  if(!el.label) return strategy.addGreyClass ? `<div class="grey">${trackHtml}</div>` : trackHtml;
  const content = `<div style="display:flex;align-items:center"><b style="white-space:nowrap">${renderInline(el.label, areaKey, strategy.isEditable)}：</b>${trackHtml}</div>`;
  return strategy.addGreyClass ? `<div class="grey">${content}</div>` : content;
}

function plainInputGroup(areaKey, el){
  const strategy = getPlainRenderStrategy(el);
  if(!strategy.shouldRender) return "";
  let list = plainGet(areaKey, el.key, undefined);
  if(list === undefined){
    list = (el.value || []).slice();
    plainSet(areaKey, el.key, list);
  }
  if(!Array.isArray(list)) list = [];
  const tip = el.tip || el.addLabel || "";
  const rows = list.map((v, i) => {
    if(strategy.isEditable){
      return `<div class="origin-line"><div class="origin-row"><input data-plain-op="ig" data-area-key="${esc(areaKey)}" data-key="${esc(el.key)}" data-idx="${i}" value="${esc(v || "")}" placeholder="${esc(tip)}"><button class="x" data-plain-op="igdel" data-area-key="${esc(areaKey)}" data-key="${esc(el.key)}" data-idx="${i}" title="删除">✕</button></div></div>`;
    }
    if(!v) return "";
    return `<div class="origin-line md">${renderFieldMarkdown(String(v), "ig::" + areaKey + "::" + el.key + "::" + i, () => list[i] || "", t => { list[i] = t; })}</div>`;
  }).join("");
  const add = strategy.isEditable ? `<div class="addrow"><button data-plain-op="igadd" data-area-key="${esc(areaKey)}" data-key="${esc(el.key)}">＋ ${esc(el.addLabel || "添加")}</button></div>` : "";
  const html = rows + add;
  return strategy.addGreyClass ? `<div class="grey">${html}</div>` : html;
}

const PLAIN_RENDERERS = { text: plainText, hint: plainHint, choices: plainChoices, input: plainInput, track: plainTrack, inputGroup: plainInputGroup };

function renderPlainArea(areaKey, cls){
  const area = getAreaHeader(areaKey, cls);
  if(!area || area.type !== "plain") return "";
  const inner = (area.elements || []).map((el, i) => {
    const fn = PLAIN_RENDERERS[el.type];
    const html = fn ? fn(areaKey, el, i) : "";
    return html ? `<div class="plain-el">${html}</div>` : "";
  }).join("");
  if(!inner) return "";
  return `<div class="pb-sec">${renderAreaHeader(areaKey, cls)}${inner}</div>`;
}

/* ============ moveList 区域模板 ============ */
function renderMoveListArea(areaKey, cls){
  const area = getAreaHeader(areaKey, cls);
  if(!area || area.type !== "moveList") return "";
  if(!boundMoveTaken(area)) return "";

  const customMoves = moveListCustomMoves(areaKey);
  const withCustom = g => ({...g, moves: (g.moves || []).concat(customMoves.filter(m => m.group === g.key))});
  const chosenNames = STATE.mode === "edit" ? selectedMoveNames(areaKey) : null;
  let inner = "";

  const groups = (area.groups || []).concat(moveListCustomGroups(areaKey));
  groups.forEach(g => { inner += renderMoveGroup(areaKey, withCustom(g), area, chosenNames); });

  const groupKeys = groups.map(g => g.key);
  let noGroup = (area.moves || []).concat(customMoves.filter(m => !m.group || !groupKeys.includes(m.group)));
  if(STATE.mode === "view") noGroup = noGroup.filter(mv => moveVisibleInView(areaKey, mv, area, false));
  inner += noGroup.map(mv => renderMoveCard(areaKey, mv, area, null, false, false, chosenNames)).join("");

  const globalButtons = (area.buttons || []).filter(btn => btn.position === "global");
  if(globalButtons.length && STATE.mode === "edit"){
    inner += `<div class="addrow">${globalButtons.map(btn => renderMoveButton(areaKey, btn)).join(" ")}</div>`;
  }

  if(!inner) return "";
  return `<div class="pb-sec">${renderAreaHeader(areaKey, cls)}${inner}</div>`;
}

function renderMoveGroup(areaKey, group, area, chosenNames){
  const moves = group.moves || [];
  const locked = groupLocked(group);
  const gSel = groupSelectable(group, area);
  const groupChecked = isMoveGroupSelected(areaKey, group);

  let visible = moves;
  if(STATE.mode === "view"){
    if(gSel && !groupChecked) return "";
    visible = moves.filter(mv => moveVisibleInView(areaKey, mv, area, gSel));
  }
  const inGroupBtns = (area.buttons || []).filter(b => b.position === "inGroup" && (!b.targetGroup || b.targetGroup === group.key));
  if(!visible.length && !gSel && !(STATE.mode === "edit" && inGroupBtns.length)) return "";

  let html = "";

  if(gSel){
    const name = esc(getMoveGroupName(areaKey, group));
    if(STATE.mode === "edit"){
      const delBtn = isCustomGroup(areaKey, group.key)
        ? `<button class="x" data-movelist-op="groupDel" data-area-key="${esc(areaKey)}" data-group-key="${esc(group.key)}" title="删除">✕</button>` : "";
      html += `<div class="adv-tier sel${locked ? " locked" : ""}"><input type="checkbox" class="chk" data-movelist-op="groupToggle" data-area-key="${esc(areaKey)}" data-group-key="${esc(group.key)}"${groupChecked ? " checked" : ""}><input type="text" data-movelist-op="groupName" data-area-key="${esc(areaKey)}" data-group-key="${esc(group.key)}" value="${name}" placeholder="${esc(group.label || "")}">${delBtn}</div>`;
    } else {
      html += `<div class="adv-tier sel"><span class="ck-mark on"></span><span>${name}</span></div>`;
    }
  } else if(group.label){
    html += `<div class="adv-tier${locked ? " locked" : ""}">${esc(group.label)}</div>`;
  }
  if(group.note) html += `<div class="adv-tier-note">${esc(group.note)}</div>`;

  html += visible.map(mv => renderMoveCard(areaKey, mv, area, group, locked, gSel, chosenNames)).join("");

  if(inGroupBtns.length && STATE.mode === "edit"){
    html += `<div class="mv-add">${inGroupBtns.map(b => renderMoveButton(areaKey, b, group.key)).join(" ")}</div>`;
  }

  return html;
}

function groupSelectable(group, area){
  if(group.selectable !== undefined) return !!group.selectable;
  return !!area.selectGroups;
}
function moveSelectable(move, area, covered){
  if(move.selectable !== undefined) return !!move.selectable;
  if(reqList(move).length || repList(move).length) return true;
  if(area.selectMoves || area.viewSelect) return true;
  return !!area.selectGroups && !covered;
}
function viewSelectable(area){
  return !!area.viewSelect;
}
function moveTaken(areaKey, area, move, covered, group){
  if(moveSelectable(move, area, covered)) return isMoveSelected(areaKey, move);
  if(covered) return isMoveGroupSelected(areaKey, group);
  return true;
}
function areaMoveTaken(areaKey, area, name){
  const custom = moveListCustomMoves(areaKey);
  const groups = (area.groups || []).concat(moveListCustomGroups(areaKey));
  for(const g of groups){
    const gSel = groupSelectable(g, area);
    const moves = (g.moves || []).concat(custom.filter(m => m.group === g.key));
    for(const mv of moves){
      if(mv.name === name && moveTaken(areaKey, area, mv, gSel, g)) return true;
    }
  }
  const groupKeys = groups.map(g => g.key);
  const noGroup = (area.moves || []).concat(custom.filter(m => !m.group || !groupKeys.includes(m.group)));
  for(const mv of noGroup){
    if(mv.name === name && moveTaken(areaKey, area, mv, false, null)) return true;
  }
  return false;
}
function boundMoveTaken(area){
  const char = activeChar();
  const name = area.boundMove;
  if(!name) return true;
  const cls = getClass(char.classId);
  if(!cls) return false;
  for(const areaKey of Object.keys(RULES.areas)){
    const a = getAreaHeader(areaKey, cls);
    if(!a || a.type !== "moveList") continue;
    if(areaMoveTaken(areaKey, a, name)) return true;
  }
  return false;
}
function groupLevel(group){
  const char = activeChar();
  const key = group.levelField || "level";
  const v = fieldValueByKey(key, headerFor(getClass(char.classId)));
  return v === null ? null : v;
}
function groupLocked(group){
  if(group.minLevel === undefined && group.maxLevel === undefined) return false;
  const lvl = groupLevel(group);
  if(lvl === null) return false;
  if(group.minLevel !== undefined && lvl < group.minLevel) return true;
  if(group.maxLevel !== undefined && lvl > group.maxLevel) return true;
  return false;
}
function moveVisibleInView(areaKey, move, area, covered){
  if(viewSelectable(area)) return true;
  return !moveSelectable(move, area, covered) || isMoveSelected(areaKey, move);
}
function renderMoveCard(areaKey, move, area, group, locked, covered, chosenNames){
  return STATE.mode === "edit"
    ? mvCard(areaKey, move, area, group, locked, covered, chosenNames)
    : mvViewCard(areaKey, move, area, group, covered);
}
function mvCard(areaKey, move, area, group, locked, covered, chosenNames){
  const selKey = moveSelKey(move);
  const selectable = moveSelectable(move, area, covered);
  const checked = isMoveSelected(areaKey, move);
  const names = chosenNames || selectedMoveNames(areaKey);
  const unmet = reqList(move).some(r => !names.includes(r));
  const disabled = locked || unmet;

  const req = reqList(move).map(r => `<span class="req">需:${esc(r)}</span>`).join("");
  const rep = repList(move).map(r => `<span class="req">替:${esc(r)}</span>`).join("");

  const box = selectable
    ? `<input type="checkbox" class="chk" data-movelist-op="toggle" data-area-key="${esc(areaKey)}" data-move-key="${esc(selKey)}"${checked ? " checked" : ""}${disabled ? " disabled" : ""}>`
    : "";
  const delBtn = move.id ? `<button class="del" data-movelist-op="del" data-area-key="${esc(areaKey)}" data-move-key="${esc(move.id)}" title="删除">✕</button>` : "";
  const off = (selectable && viewSelectable(area) && !checked) ? " spell-off" : "";

  const header = `<div class="mv-h">${box}<div class="mv-n"><input data-movelist-op="name" data-area-key="${esc(areaKey)}" data-move-key="${esc(selKey)}" value="${esc(moveName(areaKey, move))}">${req}${rep}</div>${delBtn}</div>`;
  const textHtml = `<div class="mv-t"><textarea data-movelist-op="text" data-area-key="${esc(areaKey)}" data-move-key="${esc(selKey)}">${esc(moveText(areaKey, move))}</textarea></div>`;

  return `<div class="mv${disabled ? " disabled" : ""}${off}"${moveBarStyle(area, group, move)}>${header}${textHtml}</div>`;
}
function mvViewCard(areaKey, move, area, group, covered){
  const selectable = moveSelectable(move, area, covered);
  const checked = isMoveSelected(areaKey, move);
  if(selectable && viewSelectable(area)){
    const off = checked ? "" : " spell-off";
    return `<div class="mv${off}"${moveBarStyle(area, group, move)}><div class="mv-h"><input type="checkbox" class="chk" data-movelist-op="toggle" data-area-key="${esc(areaKey)}" data-move-key="${esc(moveSelKey(move))}"${checked ? " checked" : ""}><div class="mv-n">${inlineMarkdown(moveName(areaKey, move))}</div></div><div class="mv-t">${renderMoveText(areaKey, move)}</div></div>`;
  }
  const markHtml = selectable ? `<span class="ck-mark on"></span>` : "";
  return `<div class="mv"${moveBarStyle(area, group, move)}><div class="mv-h">${markHtml}<div class="mv-n">${inlineMarkdown(moveName(areaKey, move))}</div></div><div class="mv-t">${renderMoveText(areaKey, move)}</div></div>`;
}

function moveEditKey(areaKey, move){ return `${areaKey}::${move.id || move.name}`; }
function moveName(areaKey, move){
  const char = activeChar();
  const k = moveEditKey(areaKey, move);
  const v = char.moveListNames && char.moveListNames[k];
  return v !== undefined ? v : (move.name || "");
}
function moveText(areaKey, move){
  const char = activeChar();
  const k = moveEditKey(areaKey, move);
  const v = char.moveListTexts && char.moveListTexts[k];
  return v !== undefined ? v : (move.text || "");
}
function renderMoveText(areaKey, move){
  const char = activeChar();
  const k = moveEditKey(areaKey, move);
  return renderFieldMarkdown(moveText(areaKey, move), "movelist::" + k,
    () => moveText(areaKey, move),
    t => { if(!char.moveListTexts) char.moveListTexts = {}; char.moveListTexts[k] = t; });
}
function renderMoveButton(areaKey, btn, groupKey){
  const targetGroup = btn.targetGroup || groupKey || "";
  return `<button data-movelist-op="action" data-area-key="${esc(areaKey)}" data-action="${esc(btn.action)}" data-group-key="${esc(targetGroup)}">＋ ${esc(btn.label)}</button>`;
}
function isCustomGroup(areaKey, groupKey){
  return moveListCustomGroups(areaKey).some(g => g.key === groupKey);
}
function moveListSelections(areaKey){
  const char = activeChar();
  if(!char.moveListSelections) char.moveListSelections = {};
  if(!char.moveListSelections[areaKey]) char.moveListSelections[areaKey] = [];
  return char.moveListSelections[areaKey];
}
function moveSelKey(move){ return move.id || move.name; }
function isMoveSelected(areaKey, move){
  return moveListSelections(areaKey).includes(moveSelKey(move));
}
function selectedMoveNames(areaKey){
  const sel = moveListSelections(areaKey);
  return collectMovesInArea(areaKey).filter(m => sel.includes(moveSelKey(m))).map(m => m.name);
}
function isMoveGroupSelected(areaKey, group){
  return moveListSelections(areaKey).includes(group.key);
}
function getMoveGroupName(areaKey, group){
  const char = activeChar();
  if(!char.moveListGroupNames) char.moveListGroupNames = {};
  const key = `${areaKey}::${group.key}`;
  return char.moveListGroupNames[key] !== undefined ? char.moveListGroupNames[key] : (group.label || "");
}
function moveBarStyle(area, group, move){
  const c = safeCssColor((move && move.color) || (group && group.color) || (area && area.color));
  return c ? ` style="--bar:${c}"` : "";
}

/* ============ moveList 操作函数 ============ */
function customGroupStore(areaKey){
  const char = activeChar();
  if(!char.moveListGroups) char.moveListGroups = {};
  if(!char.moveListGroups[areaKey]) char.moveListGroups[areaKey] = [];
  return char.moveListGroups[areaKey];
}
function ensureMoveListGroup(areaKey, groupKey, label){
  const char = activeChar();
  if(!groupKey) return null;
  const cls = getClass(char.classId);
  const area = cls ? getAreaHeader(areaKey, cls) : null;
  const inTemplate = ((area && area.groups) || []).some(g => g.key === groupKey);
  if(inTemplate) return groupKey;
  const store = customGroupStore(areaKey);
  if(!store.some(g => g.key === groupKey)) store.push({key: groupKey, label: (label !== undefined ? label : groupKey), moves: []});
  return groupKey;
}
function addMoveToMoveList(areaKey, targetGroup){
  const groupKey = ensureMoveListGroup(areaKey, targetGroup);
  moveListCustomMoves(areaKey).push({id: uid(), name: "", text: "", group: groupKey || null});
}
function addGroupToMoveList(areaKey){
  customGroupStore(areaKey).push({key: uid(), label: "", moves: []});
}
function deleteMoveFromMoveList(areaKey, id){
  const custom = moveListCustomMoves(areaKey);
  const i = custom.findIndex(m => m.id === id);
  if(i === -1) return;
  const sel = moveListSelections(areaKey);
  const si = sel.indexOf(moveSelKey(custom[i]));
  if(si !== -1) sel.splice(si, 1);
  custom.splice(i, 1);
}
function deleteGroupFromMoveList(areaKey, groupKey){
  const char = activeChar();
  if(!char.moveListGroups || !char.moveListGroups[areaKey]) return;
  const groups = char.moveListGroups[areaKey];
  if(!groups) return;
  const i = groups.findIndex(g => g.key === groupKey);
  if(i === -1) return;
  const custom = moveListCustomMoves(areaKey);
  const sel = moveListSelections(areaKey);
  for(let j = custom.length - 1; j >= 0; j--){
    if(custom[j].group !== groupKey) continue;
    const si = sel.indexOf(moveSelKey(custom[j]));
    if(si !== -1) sel.splice(si, 1);
    custom.splice(j, 1);
  }
  (groups[i].moves || []).forEach(m => {
    const si = sel.indexOf(moveSelKey(m));
    if(si !== -1) sel.splice(si, 1);
  });
  groups.splice(i, 1);
  const gi = sel.indexOf(groupKey);
  if(gi !== -1) sel.splice(gi, 1);
  if(char.moveListGroupNames) delete char.moveListGroupNames[`${areaKey}::${groupKey}`];
}
function moveListCustomGroups(areaKey){
  const char = activeChar();
  if(!char.moveListGroups) return [];
  return char.moveListGroups[areaKey] || [];
}
function toggleMoveListMove(areaKey, selKey, checked){
  const sel = moveListSelections(areaKey);
  const all = collectMovesInArea(areaKey);
  const move = all.find(m => moveSelKey(m) === selKey);
  if(checked){
    if(!sel.includes(selKey)) sel.push(selKey);
    if(move) repList(move).forEach(r => {
      all.filter(m => m.name === r).forEach(m => {
        const i = sel.indexOf(moveSelKey(m));
        if(i !== -1) sel.splice(i, 1);
      });
    });
  } else {
    const i = sel.indexOf(selKey);
    if(i !== -1) sel.splice(i, 1);
    const name = move ? move.name : selKey;
    for(let j = sel.length - 1; j >= 0; j--){
      const dep = all.find(m => moveSelKey(m) === sel[j]);
      if(dep && reqList(dep).includes(name)) sel.splice(j, 1);
    }
  }
  renderPlaybook(); save();
}
function toggleMoveListGroup(areaKey, groupKey, checked){
  const sel = moveListSelections(areaKey);
  if(checked){
    if(!sel.includes(groupKey)) sel.push(groupKey);
  } else {
    const i = sel.indexOf(groupKey);
    if(i !== -1) sel.splice(i, 1);
  }
  renderPlaybook(); save();
}
function updateMoveListField(areaKey, idOrName, field, value){
  const char = activeChar();
  const mv = moveListCustomMoves(areaKey).find(m => m.id === idOrName);
  if(mv){ mv[field] = value; return; }
  const store = field === "name" ? "moveListNames" : "moveListTexts";
  if(!char[store]) char[store] = {};
  char[store][`${areaKey}::${idOrName}`] = value;
}
function updateMoveListGroupName(areaKey, groupKey, value){
  const char = activeChar();
  if(!char.moveListGroupNames) char.moveListGroupNames = {};
  char.moveListGroupNames[`${areaKey}::${groupKey}`] = value;
}
function collectMovesInArea(areaKey){
  const char = activeChar();
  const cls = getClass(char.classId);
  const area = getAreaHeader(areaKey, cls);
  if(!area || area.type !== "moveList") return [];
  let all = [];
  (area.groups || []).forEach(g => { all = all.concat(g.moves || []); });
  all = all.concat(area.moves || []);
  all = all.concat(moveListCustomMoves(areaKey));
  return all;
}
function moveListCustomMoves(areaKey){
  const char = activeChar();
  if(!char.moveListMoves) char.moveListMoves = {};
  if(!char.moveListMoves[areaKey]) char.moveListMoves[areaKey] = [];
  return char.moveListMoves[areaKey];
}

/* ============ fillbox 区域模板 ============ */
function areaData(areaKey, init){
  const char = activeChar();
  if(!char.areaData) char.areaData = {};
  if(!char.areaData[areaKey]) char.areaData[areaKey] = init;
  return char.areaData[areaKey];
}
function renderCounters(areaKey, declared, data){
  const rows = (declared || []).map(c => {
    const raw = data.counters[c.key];
    const v = raw === null ? "" : (raw !== undefined ? raw : (c.value !== undefined ? c.value : ""));
    return `<div class="origin-line"><div class="origin-row fixed"><span class="cnt-name">${esc(c.label || c.key)}</span><input type="number" class="coins-input" data-area-op="cnt" data-area-key="${esc(areaKey)}" data-key="${esc(c.key)}" value="${esc(v)}" min="0"></div></div>`;
  });
  (data.extra || []).forEach((c, i) => {
    const v = c.value == null ? "" : c.value;
    rows.push(`<div class="origin-line"><div class="origin-row"><input data-area-op="xname" data-area-key="${esc(areaKey)}" data-idx="${i}" value="${esc(c.name || "")}" placeholder="计数器名"><input type="number" class="coins-input" data-area-op="xval" data-area-key="${esc(areaKey)}" data-idx="${i}" value="${esc(v)}" min="0"><button class="x" data-area-op="xdel" data-area-key="${esc(areaKey)}" data-idx="${i}" title="删除">✕</button></div></div>`);
  });
  return rows.length ? `<div class="counters">${rows.join("")}</div>` : "";
}
function renderFillboxArea(areaKey, cls){
  const area = getAreaHeader(areaKey, cls);
  if(!area || area.type !== "fillbox") return "";
  const data = areaData(areaKey, {text: "", counters: {}, extra: []});
  if(!data.counters) data.counters = {};

  const counters = renderCounters(areaKey, area.counters, data);
  const addCounter = area.addCounter
    ? `<div class="addrow counters-add"><button data-area-op="xadd" data-area-key="${esc(areaKey)}">＋ 计数器</button></div>` : "";

  const opts = (STATE.mode === "edit" ? (area.options || []) : []).map(g => {
    if(typeof g === "string"){
      return `<div class="gear-group"><div class="gear-prompt md">${markdownToHtml(g)}</div></div>`;
    }
    const prompt = (g && typeof g === "object") ? (g.prompt || "") : "";
    const optsHtml = ((g && typeof g === "object") ? (g.options || []) : []).map(o => {
      const txt = stripTags(o);
      return `<div class="opt"><button class="gear-add" data-area-op="opt" data-area-key="${esc(areaKey)}" data-val="${esc(txt)}" title="加入">＋</button> <span>${esc(txt)}</span></div>`;
    }).join("");
    const promptHtml = prompt ? `<div class="gear-prompt md">${markdownToHtml(prompt)}</div>` : "";
    return `<div class="gear-group">${promptHtml}${optsHtml}</div>`;
  }).join("");

  return `<div class="pb-sec">${renderAreaHeader(areaKey, cls)}${counters}${addCounter}<textarea class="fillbox" data-area-op="text" data-area-key="${esc(areaKey)}">${esc(data.text || "")}</textarea>${opts}</div>`;
}

/* ============ 区域路由 ============ */
const AREA_RENDERERS = {
  plain: renderPlainArea,
  moveList: renderMoveListArea,
  fillbox: renderFillboxArea,
};
function renderArea(areaKey, cls){
  const area = getAreaHeader(areaKey, cls);
  const fn = area && AREA_RENDERERS[area.type];
  return fn ? fn(areaKey, cls) : "";
}
