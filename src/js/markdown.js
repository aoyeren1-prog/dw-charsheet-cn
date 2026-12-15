/* ============ 文本、Markdown、标签与内联填空位 ============ */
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
function getTagColor(tagName){
  return RULES.tagColorMap[tagName] || null;
}
function esc(s){
  return String(s == null ? "" : s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
}
function safeCssColor(c){
  const s = String(c == null ? "" : c).trim();
  if(!s) return "";
  if(/^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{2,30}|(?:rgb|rgba|hsl|hsla)\([0-9.,%\s/+-]+\)|var\(--[a-zA-Z0-9_-]+\))$/.test(s)){
    return esc(s);
  }
  return "";
}
function stripTags(html){
  return String(html || "").replace(/<[^>]+>/g, "");
}
function inlineMarkdown(t){
  return esc(t).replace(/\{([^{}]+)\}/g, (match, tagName) => {
    const tagStyle = getTagColor(tagName);
    let style = "";
    if(tagStyle){
      const bg = safeCssColor(tagStyle.color);
      const fg = safeCssColor(tagStyle.textColor);
      if(bg || fg){
        style = ` style="${bg ? `background:${bg};` : ""}${fg ? `color:${fg};` : ""}"`;
      }
    }
    return `<span class="tag"${style}>${tagName}</span>`;
  }).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\*([^*]+)\*/g, "<em>$1</em>");
}
function markdownToHtml(md){
  const lines = String(md || "").split("\n");
  const out = []; let list = []; let para = [];
  const flushList = () => { if(list.length){ out.push("<ul>" + list.map(x => "<li>" + x + "</li>").join("") + "</ul>"); list = []; } };
  const flushPara = () => { if(para.length){ out.push("<p>" + para.map(inlineMarkdown).join("<br>") + "</p>"); para = []; } };
  for(const line of lines){
    const m = line.match(/^\s*[-*]\s+(.*)$/);
    if(m){ flushPara(); list.push(inlineMarkdown(m[1])); continue; }
    if(line.trim() === ""){ flushList(); flushPara(); continue; }
    flushList(); para.push(line.trim());
  }
  flushList(); flushPara();
  return out.join("");
}
function applyBoxes(html, key){
  let idx = 0;
  return String(html || "").replace(/\[([ xX])\]/g, (m, c) => {
    const box = `<input type="checkbox" class="mbox" data-movebox="${esc(key)}" data-box="${idx}"${c !== " " ? " checked" : ""}>`;
    idx++;
    return box;
  });
}
function renderBlank(key, content, areaKey, editable){
  const val = plainGet(areaKey, key, "");
  if(!editable) return val ? inlineMarkdown(val) : (content ? esc(content) : "＿");
  return `<span class="blank-wrap"><input class="blank" data-plain-op="blank" data-area-key="${esc(areaKey)}" data-key="${esc(key)}" value="${esc(val)}" placeholder="${esc(content || "")}"><span class="blank-sizer" aria-hidden="true"></span></span>`;
}
function protectBlanks(text){
  const blanks = [];
  const t = String(text || "").replace(/\[\[([^:\]]+)(?::([^\]]*))?\]\]/g, (m, key, content) => {
    blanks.push({key, content});
    return `\uE000${blanks.length - 1}\uE001`;
  });
  return {
    text: t,
    restore(html, areaKey, editable){
      return String(html).replace(/\uE000(\d+)\uE001/g, (m, i) => {
        const b = blanks[+i];
        return b ? renderBlank(b.key, b.content, areaKey, editable) : "";
      });
    }
  };
}
function renderInline(text, areaKey, editable){
  const pb = protectBlanks(text);
  return pb.restore(inlineMarkdown(pb.text), areaKey, editable);
}
function toggleTextBox(md, index){
  let i = 0;
  return String(md || "").replace(/\[([ xX])\]/g, (m, c) => {
    if(i === index){ i++; return c === " " ? "[x]" : "[ ]"; }
    i++;
    return m;
  });
}
function renderFieldMarkdown(md, key, get, set){
  STATE.boxReg[key] = {get, set};
  return applyBoxes(markdownToHtml(md), key);
}
