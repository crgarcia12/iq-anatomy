"use strict";
const Anatomy = (() => {
  const storage = "iq-anatomy-access";
  const modeStorage = "iq-anatomy-mode";
  const mockOnly = document.documentElement.dataset.mode === "mock-only";
  const mock = mockOnly || localStorage.getItem(modeStorage) === "mock";
  const mast = document.querySelector(".mast");
  const tools = mast.querySelector(".mast-tools") || el(mast,"div",null,"mast-tools");
  const label = el(tools,"label","Mode ","picker");
  const mode = el(label,"select");
  mode.setAttribute("aria-label","Mode");
  if (!mockOnly) mode.add(new Option("Real","real"));
  mode.add(new Option("Mock","mock"));
  mode.value = mock ? "mock" : "real";
  mode.disabled = mockOnly;
  const edition = document.querySelector(".edition-link");
  if (edition) edition.onclick = () => { edition.hash = location.hash; };
  if (!mockOnly) {
    mode.onchange = () => {
      localStorage.setItem(modeStorage,mode.value);
      location.reload();
    };
    window.addEventListener("storage",event => {
      if (event.key === modeStorage) location.reload();
    });
  }
  let requests = 0;
  let key = mockOnly ? null : sessionStorage.getItem(storage);
  if (!mockOnly && /^#[A-Za-z0-9_-]{43}$/.test(location.hash)) {
    key = location.hash.slice(1);
    sessionStorage.setItem(storage,key);
    history.replaceState(null,"",location.pathname + location.search);
  }
  function notice(message) {
    const node = document.querySelector("#locked");
    if (node) { node.textContent = message; node.hidden = false; }
  }
  async function api(route,body = {}) {
    if (mock) return AnatomyMock.reply(route,body);
    requests++; mode.disabled = true;
    try {
      const response = await fetch("/api/" + route,{method:"POST",
        headers:{"Content-Type":"application/json","X-Explorer-Key":key || ""},body:JSON.stringify(body)});
      const reply = await response.json();
      if (response.status === 403) {
        key = null; sessionStorage.removeItem(storage); notice("Reopen Open IQ Anatomy.html to reconnect.");
      }
      if (!response.ok || reply.error) {
        const error = new Error(reply.error || `HTTP ${response.status}`);
        error.exchanges = reply.exchanges || []; throw error;
      }
      return reply;
    } finally { mode.disabled = --requests > 0; }
  }
  async function target(name) {
    if (!mock && !key) { notice("Open the private launcher (Open IQ Anatomy.html) to run live queries."); return null; }
    try {
      const config = await api("config");
      if (!config[name]) notice(`Add ${name} targets to config.local.json and restart to run live queries.`);
      return config[name];
    } catch (error) { notice(error.message); return null; }
  }
  const guide = document.querySelector("#developer-guide");
  if (guide) {
    const toggle = document.querySelector("#guide-toggle"), close = document.querySelector("#guide-close");
    const show = open => {
      guide.hidden = !open; toggle.setAttribute("aria-expanded",String(open)); (open ? close : toggle).focus();
    };
    toggle.onclick = () => show(guide.hidden);
    close.onclick = () => show(false);
    guide.addEventListener("keydown",event=>{ if (event.key === "Escape") show(false); });
  }
  const dialog = document.querySelector("#help");
  if (dialog) {
    dialog.querySelector("button").onclick = () => dialog.close();
    dialog.addEventListener("click",event=>{
      const b = dialog.getBoundingClientRect();
      if (event.target === dialog && (event.clientX < b.left || event.clientX > b.right ||
          event.clientY < b.top || event.clientY > b.bottom)) dialog.close();
    });
  }
  return {api,target,hasKey:()=>!!key,canRun:()=>mock || !!key,isMock:()=>mock,
    specimen:()=>mock ? "Mock specimen" : "Live specimen"};
})();

function el(parent, tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  parent.append(node); return node;
}
function disclosure(parent,label) {
  const block = el(parent,"details"); el(block,"summary",label); return block;
}
function details(parent,label,value) {
  el(disclosure(parent,label),"pre",typeof value === "string" ? value : JSON.stringify(value,null,2));
}
function wire(out,entries,expanded = false) {
  if (!entries.length) return;
  if (expanded) {
    const calls = disclosure(out,`${Anatomy.isMock() ? "Mock HTTP calls - not sent" : "Live HTTP calls"} (${entries.length})`); calls.open = true;
    for (const entry of entries) {
      const request = entry.request;
      const call = disclosure(calls,`${request.body?.params?.name || request.body?.method || request.method} ${new URL(request.url).pathname}`);
      call.open = true;
      el(call,"h4","Sent"); el(call,"pre",JSON.stringify(request,null,2));
      el(call,"h4","Received"); el(call,"pre",JSON.stringify(entry.response || {error:"No response received."},null,2));
    }
    return;
  }
  if (entries.length === 1) return details(out,Anatomy.isMock() ? "Mock request & response - not sent" : "Request & response",entries[0]);
  const block = disclosure(out,`${Anatomy.isMock() ? "Mock requests - not sent" : "Requests"} (${entries.length})`);
  for (const x of entries) {
    const q = x.request;
    details(block,`${q.body?.method || q.method} ${new URL(q.url).pathname} · ${x.response?.http ?? "no response"}`,x);
  }
}
function roman(n) {
  let out = "";
  for (const [value,glyph] of [[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]]) while (n >= value) { out += glyph; n -= value; }
  return out;
}
const esc = value => String(value ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const inline = text => esc(text).replace(/`([^`]+)`/g,"<code>$1</code>").replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>");
// Minimal, escaping Markdown for service answers: paragraphs, lists, tables, headings and fenced code.
function markdown(text) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  let html = '', i = 0;
  const cells = (row) => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
  const special = /^(\s*[-*] |\s*\d+\. |\s*\||```|#{1,6} )/;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('```')) {
      const code = []; i++;
      while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++]);
      i++; html += `<pre>${esc(code.join('\n'))}</pre>`;
    } else if (/^\s*\|/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]);
      const body = rows.filter((row) => row.replace(/[|\s:-]/g, '') !== '');
      const [head, ...rest] = body;
      if (!head) continue;
      html += '<table><thead><tr>' + cells(head).map((c) => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>' +
        rest.map((row) => '<tr>' + cells(row).map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>').join('') + '</tbody></table>';
    } else if (/^\s*[-*] /.test(line) || /^\s*\d+\. /.test(line)) {
      const ordered = /^\s*\d+\. /.test(line), items = [];
      while (i < lines.length && (ordered ? /^\s*\d+\. /.test(lines[i]) : /^\s*[-*] /.test(lines[i]))) items.push(lines[i++].replace(/^\s*([-*]|\d+\.) /, ''));
      html += (ordered ? '<ol>' : '<ul>') + items.map((item) => `<li>${inline(item)}</li>`).join('') + (ordered ? '</ol>' : '</ul>');
    } else if (/^#{1,6} /.test(line)) {
      html += `<p><strong>${inline(line.replace(/^#+ /, ''))}</strong></p>`; i++;
    } else if (!line.trim()) {
      i++;
    } else {
      const paragraph = [];
      while (i < lines.length && lines[i].trim() && !special.test(lines[i])) paragraph.push(lines[i++]);
      html += `<p>${paragraph.map(inline).join('<br>')}</p>`;
    }
  }
  return html;
}

// Both editions render the same structures and highlighted relationships.
const Plate = (() => {
  const NS = "http://www.w3.org/2000/svg";
  const modern = document.documentElement.dataset.edition === "modern";
  function svg(parent, tag, attrs = {}, text) {
    const node = document.createElementNS(NS,tag);
    for (const [k,v] of Object.entries(attrs)) if (v != null) node.setAttribute(k,v);
    if (text != null) node.textContent = text;
    if (parent) parent.append(node);
    return node;
  }
  function defs() {
    if (document.getElementById("plate-defs")) return;
    const root = svg(document.body,"svg",{id:"plate-defs",class:"plate-defs",width:0,height:0,"aria-hidden":"true",focusable:"false"});
    const d = svg(root,"defs");
    for (const [id,angle,gap,tone] of modern ? [] : [["hatch",45,4.4,"ink"],["hatch-red",45,3.3,"red"]]) {
      const p = svg(d,"pattern",{id,width:gap,height:gap,patternUnits:"userSpaceOnUse",patternTransform:`rotate(${angle})`});
      svg(p,"line",{x1:0,y1:0,x2:0,y2:gap,class:"hatch-" + tone});
    }
    for (const [id,tone] of [["arrow","ink"],["arrow-red","red"]]) {
      const m = svg(d,"marker",{id,viewBox:"0 0 12 12",refX:3,refY:6,markerWidth:13,markerHeight:13,markerUnits:"userSpaceOnUse",orient:"auto"});
      svg(m,"path",{d:modern ? "M1,1 L10,6 L1,11 Z" : "M0.5,1 L11.5,6 L0.5,11 L3.4,6 Z",class:"head-" + tone});
    }
  }
  const layers = (g,draw,classes = ["tint","body","outline"]) => classes.forEach(cls => draw(cls));
  const shapes = {
    organ(g,p) {
      const {x,y,rx,ry} = p;
      layers(g,cls => svg(g,"ellipse",{cx:x,cy:y,rx,ry,class:cls}),["tint","body"]);
      const rings = rx > 40 ? 3 : rx > 18 ? 2 : 1;
      for (let i = 1; i <= rings; i++) svg(g,"ellipse",{cx:x + rx * .06 * i,cy:y + ry * .08 * i,rx:rx * (1 - .2 * i),ry:ry * (1 - .2 * i),class:"contour"});
      svg(g,"ellipse",{cx:x,cy:y,rx,ry,class:"outline"});
      return {x,y,rx,ry};
    },
    lobes(g,p) {
      for (const [dx,dy] of p.lobes) shapes.organ(g,{x:p.x + dx,y:p.y + dy,rx:p.r,ry:p.r * .86});
      return {x:p.x,y:p.y,rx:p.r,ry:p.r * .86};
    },
    bust(g,p) {
      const {x,y,s:k} = p;
      const d = `M${x - k * .86},${y + k * .82} C${x - k * .86},${y + k * .04} ${x - k * .46},${y - k * .1} ${x},${y - k * .1} ` +
        `C${x + k * .46},${y - k * .1} ${x + k * .86},${y + k * .04} ${x + k * .86},${y + k * .82} Z`;
      layers(g,cls => svg(g,"path",{d,class:cls}));
      layers(g,cls => svg(g,"circle",{cx:x,cy:y - k * .5,r:k * .34,class:cls}));
      return {x,y,rx:k * .86,ry:k * .84};
    },
    seal(g,p) {
      const {x,y,r} = p;
      layers(g,cls => svg(g,"circle",{cx:x,cy:y,r,class:cls}));
      svg(g,"circle",{cx:x,cy:y,r:r * .64,class:"face"});
      for (let i = 0; i < 20; i++) {
        const c = Math.cos(i * Math.PI / 10), s = Math.sin(i * Math.PI / 10);
        svg(g,"line",{x1:x + c * r * .7,y1:y + s * r * .7,x2:x + c * r * .86,y2:y + s * r * .86,class:"tick"});
      }
      for (const [dy,w] of [[-.22,.62],[0,.78],[.22,.48]]) svg(g,"line",{x1:x - r * .38,y1:y + dy * r,x2:x - r * .38 + w * r,y2:y + dy * r,class:"script"});
      return {x,y,rx:r,ry:r};
    },
    doc(g,p) {
      const {x,y,w,h} = p, f = w * .3;
      const sheet = (ox,oy,extra) => {
        const L = x - w / 2 + ox, T = y - h / 2 + oy, R = L + w, B = T + h;
        const d = `M${L},${T} H${R - f} L${R},${T + f} V${B} H${L} Z`;
        svg(g,"path",{d,class:"sheet" + extra}); svg(g,"path",{d,class:"outline"});
        svg(g,"path",{d:`M${R - f},${T} V${T + f} H${R}`,class:"fold"});
        for (let i = 0; i < 5; i++) {
          const ly = T + f + 5 + i * (h - f - 11) / 4;
          svg(g,"line",{x1:L + 6,y1:ly,x2:R - 6 - (i === 4 ? w * .3 : 0),y2:ly,class:"script"});
        }
      };
      if (p.stack) sheet(8,-8," behind");
      sheet(0,0,"");
      return {x,y,rx:w / 2,ry:h / 2};
    },
    store(g,p) {
      const {x,y,w,h} = p, rx = w / 2, ry = Math.min(w * .12,h * .25), T = y - h / 2 + ry, B = y + h / 2 - ry;
      const d = `M${x - rx},${T} V${B} A${rx},${ry} 0 0 0 ${x + rx},${B} V${T} A${rx},${ry} 0 0 0 ${x - rx},${T} Z`;
      layers(g,cls => svg(g,"path",{d,class:cls}));
      for (const t of [.36,.7]) {
        const yb = T + (B - T) * t;
        svg(g,"path",{d:`M${x - rx},${yb} A${rx},${ry} 0 0 0 ${x + rx},${yb}`,class:"band"});
      }
      svg(g,"ellipse",{cx:x,cy:T,rx,ry,class:"lid"});
      return {x,y,rx,ry:h / 2};
    },
    tablet(g,p) {
      const {x,y,w,h} = p, box = {x:x - w / 2,y:y - h / 2,width:w,height:h,rx:3};
      svg(g,"rect",{...box,class:"sheet"}); svg(g,"rect",{...box,class:"outline"});
      svg(g,"rect",{x:x - w / 2 + 4,y:y - h / 2 + 4,width:w - 8,height:h - 8,rx:2,class:"frame"});
      if (p.glyph) svg(g,"text",{x,y:y + 4,"text-anchor":"middle",class:"glyph"},p.glyph);
      return {x,y,rx:w / 2,ry:h / 2};
    },
    lens(g,p) {
      const {x,y,r} = p, c = Math.SQRT1_2;
      svg(g,"line",{x1:x + c * r,y1:y + c * r,x2:x + c * r * 1.95,y2:y + c * r * 1.95,class:"handle"});
      layers(g,cls => svg(g,"circle",{cx:x,cy:y,r,class:cls}));
      svg(g,"circle",{cx:x,cy:y,r:r * .7,class:"face"});
      svg(g,"path",{d:`M${x - r * .46},${y - r * .08} A${r * .48},${r * .48} 0 0 1 ${x - r * .06},${y - r * .47}`,class:"glint"});
      return {x,y,rx:r,ry:r};
    },
    graph(g,p) {
      const ext = shapes.organ(g,p), pts = p.nodes.map(([name,dx,dy]) => [name,p.x + dx,p.y + dy]);
      for (const [a,b] of p.links) svg(g,"line",{x1:pts[a][1],y1:pts[a][2],x2:pts[b][1],y2:pts[b][2],class:"strand"});
      for (const [name,nx,ny] of pts) {
        svg(g,"circle",{cx:nx,cy:ny,r:6.5,class:"vertex"});
        if (name) svg(g,"text",{x:nx,y:ny + 22,"text-anchor":"middle",class:"label fine"},name);
      }
      return ext;
    },
    cluster(g,p) {
      const {x,y,rx,ry} = p;
      svg(g,"ellipse",{cx:x,cy:y,rx,ry,class:"tint"}); svg(g,"ellipse",{cx:x,cy:y,rx,ry,class:"membrane"});
      p.cells.forEach(([dx,dy],i) => {
        svg(g,"circle",{cx:x + dx,cy:y + dy,r:10,class:"cell"});
        svg(g,"circle",{cx:x + dx + 1.5,cy:y + dy + 1,r:3.4,class:"nucleus"});
        if (!i) svg(g,"circle",{cx:x + dx,cy:y + dy,r:15,class:"ring"});
      });
      return {x,y,rx,ry};
    },
    column(g,p) {
      const {x,y,w,h} = p, box = {x:x - w / 2,y:y - h / 2,width:w,height:h,rx:w / 2};
      layers(g,cls => svg(g,"rect",{...box,class:cls}));
      svg(g,"line",{x1:x + w * .2,y1:y - h / 2 + w * .7,x2:x + w * .2,y2:y + h / 2 - w * .7,class:"contour"});
      return {x,y,rx:w / 2,ry:h / 2};
    },
  };
  function modernShape(g,p) {
    if (p.shape === "column") {
      const top = p.y - p.h / 2;
      svg(g,"rect",{x:p.x - 75,y:top - 38,width:150,height:38,rx:8,class:"modern-node service"});
      svg(g,"line",{x1:p.x,y1:top,x2:p.x,y2:p.y + p.h / 2,class:"modern-lifeline"});
      return {x:p.x,y:p.y,rx:0,ry:p.h / 2,rect:true};
    }
    const rx = Math.max(p.rx || p.r || p.s || p.w / 2 || 30,30);
    const ry = p.shape === "lobes" ? Math.max(p.r,12) :
      Math.min(Math.max(p.ry || p.r || p.s || p.h / 2 || 22,22),66);
    const category = ["doc","store","graph","cluster"].includes(p.shape) ? "data" :
      ["seal","bust"].includes(p.shape) ? "identity" : "service";
    svg(g,"rect",{x:p.x - rx,y:p.y - ry,width:rx * 2,height:ry * 2,rx:12,
      class:"modern-node " + category});
    if (p.shape === "graph") {
      const points = p.nodes.map(([,dx,dy]) => [p.x + dx,p.y + dy]);
      for (const [a,b] of p.links) svg(g,"line",{x1:points[a][0],y1:points[a][1],
        x2:points[b][0],y2:points[b][1],class:"modern-edge"});
      p.nodes.forEach(([name],i) => {
        const [x,y] = points[i];
        svg(g,"circle",{cx:x,cy:y,r:7,class:"modern-vertex"});
        if (name) svg(g,"text",{x,y:y + 24,"text-anchor":"middle",class:"label fine"},name);
      });
    } else if (p.shape === "cluster") {
      p.cells.forEach(([dx,dy]) => svg(g,"circle",{cx:p.x + dx,cy:p.y + dy,r:10,class:"modern-vertex"}));
    } else {
      const glyphs = {organ:"API",lobes:"TOOLS",bust:"USER",seal:"AUTH",doc:"DOCS",
        store:"INDEX",tablet:"MCP",lens:"QUERY"};
      svg(g,"text",{x:p.x,y:p.y + 4,"text-anchor":"middle",class:"glyph"},
        p.glyph || glyphs[p.shape]);
    }
    return {x:p.x,y:p.y,rx,ry,rect:true};
  }
  const rim = (e,tx,ty,grow) => {
    if (e.rect) {
      const dx = tx - e.x, dy = ty - e.y;
      const scale = Math.min(dx ? e.rx / Math.abs(dx) : Infinity,dy ? e.ry / Math.abs(dy) : Infinity);
      return [e.x + dx * scale * grow,e.y + dy * scale * grow];
    }
    const a = Math.atan2((ty - e.y) / e.ry,(tx - e.x) / e.rx);
    return [e.x + Math.cos(a) * e.rx * grow,e.y + Math.sin(a) * e.ry * grow];
  };
  function label(g,part,ext) {
    if (!part.label) return;
    const [lx,ly] = part.at, anchor = part.anchor || "middle", lines = part.label.split("\n");
    const text = svg(g,"text",{x:lx,y:ly,"text-anchor":anchor,class:"label"});
    lines.forEach((line,i) => svg(text,"tspan",{x:lx,dy:i ? "1.15em" : null},line));
    if (part.leader === false) return;
    const [sx,sy] = part.from || (anchor === "end" ? [lx + 5,ly - 5] : anchor === "start" ? [lx - 5,ly - 5] :
      ly > ext.y ? [lx,ly - 15] : [lx,ly + 6 + (lines.length - 1) * 17]);
    const [ex,ey] = part.to || rim(ext,sx,sy,.92);
    svg(g,"line",{x1:sx,y1:sy,x2:ex,y2:ey,class:"leader"});
  }
  function vessel(g,v,ext) {
    const a = ext[v.from], b = ext[v.to];
    const [x0,y0] = rim(a,b.x,b.y,1.08), [xe,ye] = rim(b,a.x,a.y,1.05);
    const len = Math.hypot(xe - x0,ye - y0) || 1, nx = -(ye - y0) / len, ny = (xe - x0) / len, bend = v.bend || 0;
    const cx = (x0 + xe) / 2 + nx * bend, cy = (y0 + ye) / 2 + ny * bend;
    const tl = Math.hypot(xe - cx,ye - cy) || 1, ux = (xe - cx) / tl, uy = (ye - cy) / tl;
    const path = back => `M${x0},${y0} Q${cx},${cy} ${xe - ux * back},${ye - uy * back}`;
    if (v.dashed) svg(g,"path",{d:path(8),class:"duct"});
    else { svg(g,"path",{d:path(8),class:"wall"}); svg(g,"path",{d:path(12),class:"lumen"}); }
    if (v.label) {
      const [lx,ly] = v.at || [.25 * x0 + .5 * cx + .25 * xe - nx * 12,.25 * y0 + .5 * cy + .25 * ye - ny * 12 + 4];
      svg(g,"text",{x:lx,y:ly,"text-anchor":v.anchor || "middle",class:"label fine"},v.label);
    }
  }
  function message(g,m,ext) {
    const a = ext[m.from], b = ext[m.to], dir = Math.sign(b.x - a.x);
    const x1 = a.x + dir * (a.rx + 4), x2 = b.x - dir * (b.rx + 13);
    svg(g,"path",{d:`M${x1},${m.y} H${x2}`,class:m.reply ? "duct" : "wire"});
    svg(g,"text",{x:(x1 + x2) / 2,y:m.y - 7,"text-anchor":"middle",class:m.reply ? "label fine" : "label"},m.label);
  }
  function draw(spec,marks = []) {
    defs();
    const marked = new Set(marks), ext = {}, mark = id => marked.has(id) ? "marked" : null;
    const root = svg(null,"svg",{viewBox:(spec.view || [0,0,spec.w,spec.h]).join(" "),
      class:modern ? "plate-art modern-plate" : "plate-art",role:"img"});
    const partsLayer = svg(root,"g"), vesselLayer = svg(root,"g"), labelLayer = svg(root,"g");
    for (const part of spec.parts)
      ext[part.id] = (modern ? modernShape : shapes[part.shape])(svg(partsLayer,"g",{class:mark(part.id)}),part);
    for (const v of spec.vessels || []) vessel(svg(vesselLayer,"g",{class:mark(v.id)}),v,ext);
    for (const m of spec.messages || []) message(svg(vesselLayer,"g",{class:mark(m.id)}),m,ext);
    for (const part of spec.parts) label(svg(labelLayer,"g",{class:mark(part.id)}),part,ext[part.id]);
    for (const n of spec.notes || []) svg(svg(labelLayer,"g",{class:mark(n.id)}),"text",{x:n.x,y:n.y,"text-anchor":"middle",class:"label numeral"},n.text);
    const names = spec.parts.filter(p => p.label).map(p => p.label.replace(/\n/g," "));
    const shaded = spec.parts.filter(p => p.label && marked.has(p.id)).map(p => p.label.replace(/\n/g," "));
    root.setAttribute("aria-label",`Schematic of ${names.join(", ")}.` +
      (shaded.length ? ` ${modern ? "Highlighted" : "Shaded"}: ${shaded.join(", ")}.` : ""));
    return root;
  }
  function figure(parent,spec,marks,number,caption) {
    const fig = el(parent,"figure",null,"plate");
    fig.append(draw(spec,marks));
    const text = el(fig,"figcaption");
    el(text,"span",`Fig. ${number}.`,"fig-no");
    text.append("—" + caption);
    return fig;
  }
  return {draw,figure};
})();

// A bound book: one concept per spread, animated page turns, and turns between chapters.
const Book = (() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = matchMedia("(max-width: 900px)");
  const ease = "cubic-bezier(.645,.045,.355,1)";
  const home = new URL(document.querySelector(".brand").href,location.href).pathname;
  const order = [home,...["fabric","foundry","workiq","webiq","plugins"].map(chapter => home + chapter + "/")];
  let controller = null;

  function frame(book) {
    if (!book || book.querySelector(":scope > .binding")) return;
    book.prepend(...["binding","edges left","edges right"].map(cls => {
      const node = document.createElement("div");
      node.className = cls; node.setAttribute("aria-hidden","true"); return node;
    }));
  }
  function snapshot(node) {
    const copy = node.cloneNode(true), fields = node.querySelectorAll("textarea,select,input");
    copy.querySelectorAll("textarea,select,input").forEach((field,i) => { field.value = fields[i].value; });
    for (const x of [copy,...copy.querySelectorAll("[id]")]) x.removeAttribute("id");
    copy.hidden = false; copy.classList.remove("lifted","under");
    return copy;
  }
  const scrollers = node => [node,...node.querySelectorAll(".page-body")];
  function leaf(book,kind,faces) {
    const node = document.createElement("div");
    node.className = "leaf " + kind; node.inert = true; node.setAttribute("aria-hidden","true");
    for (const [cls,content,source] of faces) {
      const face = el(node,"div",null,"face " + cls);
      face.append(content); el(face,"div",null,"shade");
    }
    book.append(node);
    for (const [,content,source] of faces) {
      const from = scrollers(source), to = scrollers(content);
      from.forEach((x,i) => { if (to[i]) to[i].scrollTop = x.scrollTop; });
    }
    return node;
  }
  async function turn(book,a,b,dir,duration) {
    b.hidden = false; b.classList.add("under"); book.classList.add("turning");
    const timing = {duration,easing:ease,fill:"forwards"}, runs = [], extras = [];
    if (narrow.matches) {
      const moving = dir > 0 ? a : b, node = leaf(book,"single",[["obverse",snapshot(moving),moving]]);
      if (dir > 0) a.classList.add("lifted");
      const swing = [{transform:"rotateY(0deg)",opacity:1},{transform:"rotateY(-72deg)",opacity:1},{transform:"rotateY(-98deg)",opacity:0}];
      if (dir < 0) swing.reverse();
      swing[1].offset = dir > 0 ? .72 : .28;
      runs.push(node.animate(swing,timing));
      runs.push(node.querySelector(".shade").animate(dir > 0 ? [{opacity:0},{opacity:.7}] : [{opacity:.7},{opacity:0}],timing));
      extras.push(node);
    } else {
      const sideA = a.querySelector(dir > 0 ? ".recto" : ".verso"), sideB = b.querySelector(dir > 0 ? ".verso" : ".recto");
      const node = leaf(book,dir > 0 ? "to-left" : "to-right",[["obverse",snapshot(sideA),sideA],["reverse",snapshot(sideB),sideB]]);
      sideA.classList.add("lifted");
      const [front,back] = node.querySelectorAll(".shade");
      const revealed = el(book,"div",null,"cast " + (dir > 0 ? "right" : "left"));
      const covered = el(book,"div",null,"cast " + (dir > 0 ? "left" : "right"));
      runs.push(node.animate([{transform:"rotateY(0deg)"},{transform:`rotateY(${dir > 0 ? -180 : 180}deg)`}],timing),
        front.animate([{opacity:0},{opacity:.6}],timing), back.animate([{opacity:.6},{opacity:0}],timing),
        revealed.animate([{opacity:1},{opacity:0}],{duration,easing:"ease-in",fill:"forwards"}),
        covered.animate([{opacity:0},{opacity:0,offset:.5},{opacity:.9,offset:.9},{opacity:0}],{duration,fill:"forwards"}));
      extras.push(node,revealed,covered);
    }
    await Promise.all(runs.map(x => x.finished));
    return extras;
  }
  function reset() {
    for (const x of document.querySelectorAll(".leaf,.cast,.spread.blank")) x.remove();
    for (const x of document.querySelectorAll(".lifted,.under")) x.classList.remove("lifted","under");
    for (const x of document.querySelectorAll(".book.turning")) x.classList.remove("turning");
  }
  // Turn the current page over a half-title of the destination, then navigate.
  function leave(href,dir,kicker,title) {
    const book = document.querySelector(".book");
    const a = book && [...book.querySelectorAll(":scope > .spread")].find(s => !s.hidden);
    if (!a || reduce.matches || book.classList.contains("turning")) { location.href = href; return; }
    const blank = el(book,"section",null,"spread blank");
    blank.setAttribute("aria-hidden","true"); blank.hidden = true;
    for (const side of ["verso","recto"]) {
      const page = el(blank,"div",null,"page " + side);
      el(page,"header","\u00a0","running");
      const body = el(page,"div",null,"page-body half-title");
      if (side === (dir > 0 ? "verso" : "recto")) { el(body,"p",kicker || "\u00a0","kicker"); el(body,"p",title,"half"); }
    }
    turn(book,a,blank,dir,900).catch(() => {}).finally(() => { location.href = href; });
  }
  document.addEventListener("click",event => {
    const link = event.target.closest?.("a[data-turn]");
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const url = new URL(link.href,location.href);
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname) {
      if (controller && url.hash) { event.preventDefault(); controller.open(url.hash); }
      return;
    }
    event.preventDefault();
    leave(url.href,order.indexOf(url.pathname) > order.indexOf(location.pathname) ? 1 : -1,link.dataset.kicker,link.dataset.turn);
  });
  addEventListener("pageshow",event => { if (event.persisted) reset(); });

  function create(book) {
    frame(book);
    const pages = [], first = Number(book.dataset.folio || 2), figures = Number(book.dataset.figure || 1);
    const live = document.querySelector("#status"), prev = document.querySelector("#prev"), next = document.querySelector("#next");
    const strip = document.querySelector("#contents"), folios = document.querySelector("#folios");
    let current = -1, pending = null, queued = null;
    const corners = ["prev","next"].map(side => {
      const button = el(book,"button",null,"corner " + side);
      button.tabIndex = -1; button.setAttribute("aria-hidden","true");
      button.onclick = () => step(side === "next" ? 1 : -1);
      return button;
    });
    function add({id,tab,title,guide,section,spread}) {
      const index = pages.length, folio = first + 2 * index;
      if (!spread) {
        spread = el(book,"section",null,"spread");
        for (const side of ["verso","recto"]) {
          const page = el(spread,"div",null,"page " + side), head = el(page,"header",null,"running");
          head.setAttribute("aria-hidden","true");
          if (side === "verso") { el(head,"span",String(folio),"folio"); el(head,"span",book.dataset.title || ""); }
          else { el(head,"span",title); el(head,"span",String(folio + 1),"folio"); }
          el(page,"div",null,"page-body");
        }
      }
      spread.id = "page-" + id; spread.hidden = true;
      spread.setAttribute("aria-label",`Pages ${folio}–${folio + 1}: ${title}`);
      const page = {id,tab:tab || title,title,guide,section:section || id,spread,index,folio,figure:figures + index,
        verso:spread.querySelector(".verso .page-body"),recto:spread.querySelector(".recto .page-body")};
      pages.push(page);
      return page;
    }
    function sections() {
      const out = [];
      for (const page of pages) {
        if (out.at(-1)?.id === page.section) out.at(-1).pages.push(page);
        else out.push({id:page.section,tab:page.tab,pages:[page]});
      }
      return out;
    }
    function update() {
      const page = pages[current];
      prev.disabled = corners[0].disabled = current <= 0;
      next.disabled = corners[1].disabled = current >= pages.length - 1;
      prev.setAttribute("aria-label",current > 0 ? "Previous page: " + pages[current - 1].title : "Previous page");
      next.setAttribute("aria-label",current < pages.length - 1 ? "Next page: " + pages[current + 1].title : "Next page");
      for (const button of strip.querySelectorAll("button")) button.setAttribute("aria-current",String(button.dataset.section === page.section));
      const marker = strip.querySelector('[aria-current="true"]');
      if (marker) strip.scrollLeft = marker.offsetLeft - (strip.clientWidth - marker.offsetWidth) / 2;
      folios.textContent = `pp. ${page.folio}–${page.folio + 1}`;
      book.style.setProperty("--read",String(current / Math.max(1,pages.length - 1)));
      history.replaceState(null,"",location.pathname + location.search + (current ? "#" + page.id : ""));
      const chapter = page.guide && document.getElementById("dev-" + page.guide);
      if (chapter) chapter.open = true;
    }
    async function go(k,quick = false) {
      if (k < 0 || k >= pages.length) return;
      if (pending !== null) { queued = k; return; }
      if (k === current) return;
      const from = pages[current], to = pages[k];
      const focused = from?.spread.contains(document.activeElement);
      pending = k;
      try {
        if (from && !reduce.matches && document.visibilityState === "visible")
          (await turn(book,from.spread,to.spread,k > current ? 1 : -1,quick ? 520 : 950)).forEach(x => x.remove());
      } catch { /* A failed animation must not block navigation. */ }
      finally {
        reset(); for (const page of pages) page.spread.hidden = page !== to;
        current = k; pending = null; update();
        if (live) live.textContent = `Pages ${to.folio}–${to.folio + 1}: ${to.title}`;
        if (focused) to.spread.querySelector(".title")?.focus({preventScroll:true});
      }
      if (queued !== null) { const q = queued; queued = null; go(q,true); }
    }
    const step = delta => go(Math.max(0,Math.min(pages.length - 1,(queued ?? pending ?? current) + delta)));
    const find = hash => {
      const id = decodeURIComponent(hash.replace(/^#/,""));
      return id ? pages.findIndex(p => p.id === id || p.section === id) : -1;
    };
    function toc(list) {
      const entry = (item,page) => {
        const button = el(item,"button",null,"toc-entry");
        el(button,"span",roman(page.index) + ".","toc-no"); el(button,"span",page.title,"toc-title");
        el(button,"span",null,"toc-dots"); el(button,"span",String(page.folio),"toc-folio");
        button.onclick = () => go(page.index);
      };
      for (const section of sections().slice(1)) {
        const item = el(list,"li");
        if (section.pages.length === 1) { entry(item,section.pages[0]); continue; }
        el(item,"p",section.tab,"toc-part");
        const sub = el(item,"ol");
        for (const page of section.pages) entry(el(sub,"li"),page);
      }
    }
    function start() {
      for (const section of sections()) {
        const button = el(el(strip,"li"),"button",section.tab);
        button.dataset.section = section.id;
        button.onclick = () => go(section.pages[0].index);
      }
      prev.onclick = () => step(-1);
      next.onclick = () => step(1);
      document.addEventListener("keydown",event => {
        const delta = {ArrowRight:1,PageDown:1,ArrowLeft:-1,PageUp:-1}[event.key];
        if (!delta || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.target.closest?.("input,textarea,select,[contenteditable]") || document.querySelector("dialog[open]")) return;
        event.preventDefault(); step(delta);
      });
      let touch = null;
      book.addEventListener("pointerdown",event => { touch = event.pointerType === "touch" ? [event.clientX,event.clientY] : null; });
      book.addEventListener("pointercancel",() => { touch = null; });
      book.addEventListener("pointerup",event => {
        if (!touch) return;
        const dx = event.clientX - touch[0], dy = event.clientY - touch[1]; touch = null;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
      });
      addEventListener("hashchange",() => { const k = find(location.hash); if (k >= 0) go(k); });
      const k = find(location.hash);
      go(k >= 0 ? k : 0);
    }
    controller = {add,start,toc,go,open:hash => { const k = find(hash); if (k >= 0) go(k); }};
    return controller;
  }
  document.querySelectorAll(".book").forEach(frame);
  return {create};
})();
