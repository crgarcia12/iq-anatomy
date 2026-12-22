"use strict";
const $ = selector => document.querySelector(selector);

const anatomy = {w:640,h:400,view:[0,30,640,360],parts:[
  {id:"agent",shape:"bust",x:64,y:200,s:30,label:"Agent",at:[64,262]},
  {id:"key",shape:"seal",x:172,y:200,r:24,label:"API key",at:[172,142]},
  {id:"api",shape:"organ",x:334,y:200,rx:68,ry:48,label:"Web IQ API",at:[334,128]},
  {id:"index",shape:"store",x:550,y:112,w:130,h:52,label:"Web index",at:[550,62]},
  {id:"evidence",shape:"doc",x:550,y:292,w:46,h:58,stack:true,label:"Evidence",at:[550,362]},
  {id:"scope",shape:"tablet",x:334,y:330,w:80,h:40,glyph:"SCOPE",label:"Scope",at:[420,356],anchor:"start"},
  {id:"mcp",shape:"tablet",x:172,y:318,w:62,h:38,glyph:"MCP",label:"MCP",at:[172,370]},
],vessels:[
  {id:"v-agent",from:"agent",to:"key"},
  {id:"v-key",from:"key",to:"api",label:"x-apikey",at:[252,188]},
  {id:"v-mcp",from:"mcp",to:"api",label:"/v3/mcp",at:[210,262],anchor:"end"},
  {id:"v-index",from:"api",to:"index",label:"retrieve · rank",at:[452,146],anchor:"start"},
  {id:"v-evidence",from:"api",to:"evidence",label:"passages · citations",at:[470,236],anchor:"start"},
  {id:"v-scope",from:"scope",to:"api",dashed:true,label:"scopeName",at:[346,284],anchor:"start"},
]};

const defaults = {
  web:"How should a warehouse store new, sealed lithium-ion batteries?",
  news:"storm surge warning coastal ports",
  auto:"What is the weather at the coast in Rotterdam, and what storm news is there?",
  scope:"How should a warehouse store new, sealed lithium-ion batteries?",
  "mcp-call":"coastal flood resilience for logistics sites",
};
const steps = [
  {id:"challenge",tab:"Credentials",title:"The credential",action:"Send without a key",guide:"credentials",render:renderChallenge,open:true,
    text:"Call Web IQ without credentials. It refuses with a structured error. Real requests carry an API key in x-apikey, or an Entra app-only bearer token.",
    caption:"The credential (shaded) identifies your application and its Web IQ AppID, not a signed-in user.",
    call:"`POST /v3/search/web` without credentials",marks:["key","v-key","agent","v-agent"]},
  {id:"web",tab:"Web",title:"Web passages",action:"Search the web",guide:"search",render:renderWeb,input:true,freshness:true,
    text:"Search the web for evidence. Each result carries a query-relevant passage and its source; your model writes the answer.",
    caption:"The API (shaded) retrieves and ranks pages from the web index and returns passages with their sources.",
    call:"`POST /v3/search/web` · `contentFormat: passage`, `maxLength`",marks:["api","v-index","index","v-evidence","evidence"]},
  {id:"news",tab:"News",title:"News",action:"Search news",guide:"search",render:renderNews,input:true,freshness:true,
    text:"Search recent news. Each article names its source and when it was updated; freshness narrows the window.",
    caption:"News results (shaded): dated, attributed passages from the same index.",
    call:"`POST /v3/search/news` · `freshness`",marks:["index","v-evidence","evidence"]},
  {id:"auto",tab:"Auto",title:"Typed evidence",action:"Ask Auto",guide:"auto",render:renderAuto,input:true,auto:true,
    text:"Let Auto choose what to retrieve. Each result is typed evidence, such as text, news or weather, with its own citations.",
    caption:"Auto (shaded) assembles typed evidence; every piece carries result-local citations.",
    call:"`POST /v3/auto` · `mode`, `responseFilter`",marks:["api","v-evidence","evidence"]},
  {id:"scope",tab:"Scopes",title:"Scoped search",action:"Compare",guide:"scopes",render:renderScope,input:true,scope:"required",
    text:"Run one query twice: unscoped, then restricted to a named scope of included and excluded sites. Compare where the evidence comes from.",
    caption:"A named scope (shaded) limits which sites may supply evidence; exclusions always win.",
    call:"`POST /v3/search/web` twice, the second with `scopeName` and `failOnMissingScope: true`",marks:["scope","v-scope","api"]},
  {id:"definitions",tab:"Definitions",title:"Scope definitions",action:"Read definitions",guide:"scopes",render:renderDefinitions,scope:"optional",
    text:"Read scope definitions from the management API: the authorized billing account, each scope's sites and the ETag that guards edits.",
    caption:"Scope definitions (shaded) are managed apart from runtime search and propagate asynchronously.",
    call:"`GET /v1/customer/authorized-resources`, then `…/billing-accounts/{id}/scopes`",marks:["scope"]},
  {id:"mcp",tab:"MCP",title:"The MCP surface",action:"List tools",guide:"mcp",render:renderTools,
    text:"Connect to the Web IQ MCP endpoint with the same key and read the tools it advertises for your AppID.",
    caption:"The MCP endpoint (shaded) exposes the same retrieval as tools an agent can call.",
    call:"`initialize`, `notifications/initialized`, then `tools/list` on `/v3/mcp`",marks:["mcp","v-mcp"]},
  {id:"mcp-call",tab:"MCP call",title:"A tool call",action:"Call tool",guide:"mcp",render:renderCall,input:true,tool:true,scope:"optional",
    text:"Call one tool with a query. A scope travels in each call's arguments; MCP has no connection-wide scope.",
    caption:"A tool call (shaded) reaches the same index and returns its evidence as tool content.",
    call:"`tools/call` · `web`, `news` or `auto`",marks:["mcp","v-mcp","api","v-index","index"]},
];

let config = null, busy = false, running = null;
const status = $("#status"), views = [];
const book = Book.create($("#book"));
const opening = book.add({id:"opening",tab:"Overview",title:"Web IQ",spread:$("#page-opening")});
Plate.figure(opening.verso,anatomy,[],opening.figure,
  "Web IQ, general view: an application's credential, the API and its MCP endpoint, the web index, scopes and returned evidence.");

function select(parent,label,options) {
  const node = el(parent,"select"); node.setAttribute("aria-label",label);
  for (const [value,text] of options) node.add(new Option(text,value));
  return node;
}
steps.forEach((step,n) => {
  const page = book.add({id:step.id,tab:step.tab,title:step.title,guide:step.guide});
  el(page.verso,"p",`Plate ${roman(n + 1)}`,"kicker");
  el(page.verso,"h2",step.title,"title").tabIndex = -1;
  el(page.verso,"p",step.text,"lede");
  Plate.figure(page.verso,anatomy,step.marks,page.figure,step.caption);
  el(page.verso,"p",null,"call").innerHTML = "Call: " + inline(step.call);

  const head = el(page.recto,"p",null,"specimen");
  el(head,"span",Anatomy.specimen());
  const view = {step,controls:[],target:el(head,"span","","target")};
  const controls = el(page.recto,"div",null,"controls");
  const clear = () => view.out.replaceChildren();
  if (step.tool) view.tool = select(controls,"MCP tool",[["web","web: passages"],["news","news: articles"],["auto","auto: typed evidence"]]);
  if (step.input) {
    view.input = el(controls,"textarea"); view.input.rows = 2; view.input.spellcheck = true;
    view.input.setAttribute("aria-label","Query"); view.input.value = defaults[step.id];
  }
  if (step.freshness) view.freshness = select(controls,"Freshness",[["","Any time"],["day","Past day"],["week","Past week"],["month","Past month"],["year","Past year"]]);
  if (step.auto) {
    view.mode = select(controls,"Auto mode",[["lite","Lite"],["advanced","Advanced"]]);
    view.filter = select(controls,"Answer types",[["","All answer types"],["web-news","Web and news only"],
      ["weather","Weather only"],["calendar","Calendar only"]]);
  }
  if (step.scope) view.scope = select(controls,"Scope",step.scope === "optional" ? [["","No scope"]] : []);
  for (const control of [view.tool,view.input,view.freshness,view.mode,view.filter,view.scope].filter(Boolean)) {
    control.oninput = control.onchange = clear; view.controls.push(control);
  }
  const actions = el(page.recto,"div",null,"actions");
  view.run = el(actions,"button",step.action,"primary");
  view.run.onclick = () => execute(view);
  if (step.input) {
    const pick = el(actions,"button","Examples","small");
    pick.setAttribute("aria-haspopup","dialog");
    pick.onclick = () => choose(view);
    view.controls.push(pick);
  }
  view.hint = el(page.recto,"p","","hint");
  view.out = el(page.recto,"div",null,"result");
  views.push(view);
});
book.toc($("#toc"));
book.start();

function paint() {
  const live = !!config && Anatomy.canRun();
  for (const view of views) {
    const needsScope = view.step.scope === "required" && !config?.scopes?.length;
    view.run.disabled = busy || !live || needsScope;
    view.run.textContent = view === running ? "Running…" : view.step.action;
    for (const control of view.controls) control.disabled = busy || !config;
    view.target.textContent = !config ? "Not connected" : view.step.open ? "No credential" :
      view.step.id === "definitions" ? `App-only token · ${config.managementTokenEnv || "not configured"}` : `API key · ${config.keyEnv}`;
    const hint = !live ? "" : Anatomy.isMock() ? "Local mock responses. No service requests or keys." : needsScope ?
      "Add your scope names to webiq.scopes in config.local.json and restart." : view.step.open ?
      "Sends one request without credentials." : view.step.id === "definitions" ?
      "Needs an app-only Entra token with CustomerApiAccess; an API key cannot read definitions." :
      "Each query is a billable Web IQ call made with the key in " + config.keyEnv + ".";
    view.hint.textContent = hint; view.hint.hidden = !hint;
  }
}
function choose(view) {
  const dialog = $("#help"), body = $("#help-content");
  $("#help-title").textContent = "Example queries";
  body.replaceChildren();
  for (const value of [...new Set([defaults[view.step.id],...(config?.questions || [])])]) {
    const pick = el(body,"button",value,"example"); pick.disabled = busy;
    pick.onclick = () => { view.input.value = value; view.out.replaceChildren(); dialog.close(); view.input.focus(); };
  }
  dialog.showModal();
}
async function execute(view) {
  const {step,run,out} = view;
  if (run.disabled) return;
  out.replaceChildren();
  const body = {};
  if (view.input) {
    const text = view.input.value.trim();
    if (!text || Array.from(text).length > 1000) { el(out,"p","Enter a query of 1 to 1000 characters.","error"); view.input.focus(); return; }
    body.text = text;
  }
  for (const name of ["tool","freshness","mode","filter","scope"]) if (view[name]) body[name] = view[name].value;
  busy = true; running = view; paint(); status.textContent = "Running";
  let exchanges = [];
  try {
    const reply = await Anatomy.api("webiq/" + step.id,body);
    exchanges = reply.exchanges || [];
    out.innerHTML = step.render(reply);
    status.textContent = "Result ready";
  } catch (error) {
    el(out,"p",error.message,"error").setAttribute("role","alert"); exchanges = error.exchanges || exchanges;
    status.textContent = "";
  } finally { wire(out,exchanges,true); busy = false; running = null; paint(); }
}
paint();
Anatomy.target("webiq").then(value => {
  if (!value) return;
  config = value;
  for (const view of views) if (view.scope) {
    for (const name of config.scopes || []) view.scope.add(new Option(name,name));
    if (view.step.scope === "required" && config.scopes?.length) view.scope.value = config.scopes[0];
  }
  paint();
});

const bodies = data => (data.exchanges || []).map(x => x.response?.body);
const row = (label,value) => `<tr><th>${esc(label)}</th><td>${value}</td></tr>`;
const codes = value => (Array.isArray(value) ? value : [value]).filter(v => v != null && v !== "").map(x => `<code>${esc(x)}</code>`).join(" ");
const when = value => value ? new Date(value).toLocaleString() : "";
const trace = body => body?.traceId ? `<p class="note">traceId <code>${esc(body.traceId)}</code></p>` : "";

function renderChallenge(data) {
  const error = data.refusal && typeof data.refusal === "object" ? data.refusal : {};
  return `<p><strong>HTTP ${esc(data.status)}</strong> · refused without credentials</p><table class="kv">
    ${row("errorCode",codes(error.errorCode))}${row("errorCategory",codes(error.errorCategory))}
    ${row("userMessage",esc(error.userMessage || (typeof data.refusal === "string" ? data.refusal : "")))}
    ${row("requestId",codes(error.requestId))}${row("traceId",codes(error.traceId))}</table>
    <table class="kv">${row("API key","Header <code>x-apikey</code>. Never add <code>APPID</code> to an API-key request.")}
    ${row("Entra app","Bearer token for <code>https://api.microsoft.ai/.default</code>; add <code>?APPID=</code> when the app is bound to several AppIDs.")}</table>`;
}
function passages(items,kind) {
  if (!items.length) return '<p class="notice">No results. An empty list is a scoped miss, not proof the web holds nothing.</p>';
  return items.map(item => `<div class="tile"><strong>${esc(item.title || item.url)}</strong>
    <span>${codes(item.domain || hostOf(item.url))}${kind === "news" && item.source ? " · " + esc(item.source) : ""}
    ${item.lastUpdatedAt || item.crawledAt ? " · " + esc(when(item.lastUpdatedAt || item.crawledAt)) : ""}</span>
    <span>${esc(item.content)}</span><span class="note">${esc(item.url)}</span></div>`).join("");
}
function hostOf(url) { try { return new URL(url).hostname; } catch { return ""; } }
function signals(body) {
  return [body.riskLevel && "risk " + body.riskLevel,body.querySignals?.freshness ? "freshness-sensitive query" : "",
    body.scopeApplied ? "scope applied" : ""].filter(Boolean).map(esc).join(" · ");
}
function renderWeb(data) {
  const body = bodies(data).at(-1) || {}, items = body.webResults || [];
  return `<p><strong>${items.length} results</strong>${signals(body) ? " · " + signals(body) : ""}</p>` + passages(items,"web") + trace(body);
}
function renderNews(data) {
  const body = bodies(data).at(-1) || {}, items = body.newsResults || [];
  return `<p><strong>${items.length} articles</strong>${signals(body) ? " · " + signals(body) : ""}</p>` + passages(items,"news") + trace(body);
}
function evidenceOf(result) {
  const evidence = result.evidence || {}, content = evidence.content;
  const value = typeof content === "string" ? `<span>${esc(content)}</span>` : `<pre>${esc(JSON.stringify(content,null,2))}</pre>`;
  const cites = (result.citations || []).map(c => `<li>${esc(c.title || c.source || c.contentSource)} ${codes([c.contentSource,c.publishedBy])}
    ${c.url ? `<span class="note">${esc(c.url)}</span>` : ""}</li>`).join("");
  return `<div class="tile"><strong>${esc(evidence.type || "evidence")}</strong>${value}${cites ? `<ul>${cites}</ul>` : ""}</div>`;
}
function renderAuto(data) {
  const body = bodies(data).at(-1) || {}, results = body.results || [];
  const types = [...new Set(results.map(r => r.evidence?.type).filter(Boolean))];
  return `<p><strong>${results.length} pieces of evidence</strong>${types.length ? " · " + codes(types) : ""}${signals(body) ? " · " + signals(body) : ""}</p>` +
    (results.length ? results.map(evidenceOf).join("") : '<p class="notice">Auto returned no evidence for this query.</p>') + trace(body);
}
function renderScope(data) {
  const [open,scoped] = bodies(data), count = items => items.reduce((all,item) => {
    const host = item.domain || hostOf(item.url); all[host] = (all[host] || 0) + 1; return all;
  },{});
  if (!open || !scoped) throw new Error("Web IQ did not return both searches.");
  const a = count(open.webResults || []), b = count(scoped.webResults || []);
  const hosts = [...new Set([...Object.keys(a),...Object.keys(b)])].sort();
  return `<p><strong>${(open.webResults || []).length} unscoped</strong> · <strong>${(scoped.webResults || []).length} scoped</strong> ·
    scopeApplied ${codes(String(scoped.scopeApplied ?? "not reported"))}</p>
    <table><thead><tr><th>Domain</th><th>Unscoped</th><th>Scoped</th></tr></thead><tbody>${hosts.map(host =>
      `<tr><td><code>${esc(host)}</code></td><td>${a[host] || 0}</td><td>${b[host] || 0}${!b[host] && a[host] ? " (filtered out)" : ""}</td></tr>`).join("")}</tbody></table>
    <h3>Scoped evidence</h3>${passages(scoped.webResults || [],"web")}`;
}
function renderDefinitions(data) {
  const listed = data.listed?.items || [], account = data.account || {};
  const detail = (data.exchanges || []).find(x => /\/scopes\/[^/?]+$/.test(new URL(x.request.url).pathname));
  return `<table class="kv">${row("Billing account",codes(account.billingAccountId))}${row("Display name",esc(account.displayName))}
    ${row("Scopes",String(listed.length))}${detail?.response?.ETag ? row("ETag of " + (detail.response.body?.name || "scope"),codes(detail.response.ETag)) : ""}</table>` +
    listed.map(scope => `<details class="box" open><summary><strong>${esc(scope.name)}</strong>
      <span class="pill">${esc(scope.includedSiteCount ?? (scope.includeSites || []).length)} included · ${esc(scope.excludedSiteCount ?? (scope.excludeSites || []).length)} excluded</span></summary>
      <table class="kv">${row("Include",codes(scope.includeSites || []) || "All sites not excluded")}${row("Exclude",codes(scope.excludeSites || []) || "None")}
      ${row("Updated",esc(when(scope.updatedAt)))}</table></details>`).join("");
}
function renderTools(data) {
  const tools = data.tools;
  if (!Array.isArray(tools)) throw new Error("Web IQ did not return a tool list.");
  return `<p><strong>${tools.length} tools</strong></p>` + tools.map(tool => {
    const schema = tool.inputSchema || {}, required = new Set(schema.required || []);
    const rows = Object.entries(schema.properties || {}).map(([name,p]) => `<tr><td><code>${esc(name)}</code></td>
      <td>${esc(p.type || (p.enum ? "enum" : ""))}</td><td>${required.has(name) ? "yes" : "no"}</td><td>${esc(p.description)}</td></tr>`).join("");
    return `<details class="box"><summary><strong>${esc(tool.name)}</strong></summary><p>${esc(tool.description)}</p>
      ${rows ? `<table><thead><tr><th>Input</th><th>Type</th><th>Required</th><th>Meaning</th></tr></thead><tbody>${rows}</tbody></table>` : ""}</details>`;
  }).join("");
}
function renderCall(data) {
  const result = bodies(data).at(-1)?.result || {};
  const parts = (result.content || []).map(part => {
    if (part.type !== "text") return `<pre>${esc(JSON.stringify(part,null,2))}</pre>`;
    try {
      const value = JSON.parse(part.text);
      if (value.webResults) return passages(value.webResults,"web");
      if (value.newsResults) return passages(value.newsResults,"news");
      if (value.results) return value.results.map(evidenceOf).join("");
      return `<pre>${esc(JSON.stringify(value,null,2))}</pre>`;
    } catch { return `<div class="answer">${markdown(part.text)}</div>`; }
  });
  if (result.structuredContent) parts.push(`<details><summary>Structured content</summary><pre>${esc(JSON.stringify(result.structuredContent,null,2))}</pre></details>`);
  return parts.join("") || '<p class="notice">The tool returned no content.</p>';
}
