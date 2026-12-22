"use strict";
const $ = selector => document.querySelector(selector);

const anatomy = {w:640,h:400,view:[0,62,640,330],parts:[
  {id:"user",shape:"bust",x:62,y:212,s:34,label:"Signed-in user",at:[62,292]},
  {id:"token",shape:"seal",x:160,y:206,r:27,label:"Delegated token",at:[160,128]},
  {id:"tools",shape:"lobes",x:282,y:164,r:11,lobes:[[-26,8],[0,0],[26,8]],label:"Tools",at:[282,116]},
  {id:"endpoint",shape:"organ",x:282,y:208,rx:46,ry:34,label:"MCP endpoint",at:[250,300]},
  {id:"ontology",shape:"organ",x:462,y:198,rx:84,ry:62,label:"Ontology",at:[404,112]},
  {id:"entities",shape:"organ",x:432,y:190,rx:36,ry:30,label:"Entities",at:[352,290]},
  {id:"rules",shape:"organ",x:503,y:214,rx:25,ry:21,label:"Rules",at:[526,112]},
  {id:"tables",shape:"store",x:462,y:336,w:128,h:44,label:"Lakehouse tables",at:[382,380],anchor:"end"},
  {id:"answer",shape:"doc",x:600,y:128,w:46,h:58,label:"Answer",at:[600,84]},
  {id:"sql",shape:"tablet",x:588,y:262,w:54,h:40,glyph:"SQL",label:"Not executed",at:[588,308]},
  {id:"graph",shape:"graph",x:170,y:350,rx:60,ry:26,nodes:[["",-30,0],["",0,6],["",30,-2]],links:[[0,1],[1,2]],
    label:"Graph",at:[100,322]},
  {id:"catalog",shape:"lens",x:62,y:118,r:18,label:"OneLake discovery",at:[92,84]},
],vessels:[
  {id:"v-user",from:"user",to:"token"},
  {id:"v-request",from:"token",to:"endpoint"},
  {id:"v-call",from:"endpoint",to:"ontology"},
  {id:"v-bind",from:"ontology",to:"tables",label:"bindings",at:[474,294],anchor:"start"},
  {id:"v-answer",from:"ontology",to:"answer"},
  {id:"v-sql",from:"ontology",to:"sql",dashed:true},
  {id:"v-materialize",from:"tables",to:"graph",label:"materialize",at:[314,330]},
  {id:"v-discover",from:"catalog",to:"endpoint",dashed:true},
]};

const steps = [
  {id:"token",tab:"Identity",title:"The delegated token",action:"Get identity",guide:"identity",render:renderToken,
    text:"Inspect selected claims from your Fabric token. The token stays in the helper.",
    caption:"The signed-in user and the delegated token (shaded). Fabric enforces the user's own access on every call.",
    call:"Azure CLI `get-access-token` for the Fabric / Power BI audience",marks:["user","token","v-user"]},
  {id:"discover",tab:"Discover",title:"Endpoint discovery",action:"Discover",guide:"identity",render:renderDiscovery,
    text:"Ask OneLake how to reach this ontology instead of building the URL yourself. One read-only GET returns its engines, hosted MCP servers and the token audience each expects.",
    caption:"Discovery (shaded) returns the ontology's MCP endpoint and its audience. It grants no access by itself.",
    call:"`GET /api/v2/{workspace}/{item}/endpoints` on `onelake.table.fabric.microsoft.com`, with an Azure Storage token",
    marks:["catalog","v-discover","endpoint"]},
  {id:"initialize",tab:"Connect",title:"The handshake",action:"Connect",guide:"session",render:renderConnect,
    text:"Negotiate the MCP version, then send the initialized notification.",
    caption:"The ontology endpoint (shaded) agrees a protocol version before any tool runs.",
    call:"`initialize`, then `notifications/initialized`",marks:["endpoint","v-request"]},
  {id:"tools",tab:"Tools",title:"The tool surface",action:"List tools",guide:"session",render:renderTools,
    text:"Read the tool names and input schemas advertised by this ontology.",
    caption:"The tools (shaded) advertised by the endpoint, each with an input schema.",
    call:"`tools/list`",marks:["tools"]},
  {id:"entities",tab:"Entities",title:"Entities and bindings",action:"List entities",guide:"schema",render:renderEntities,
    text:"Inspect entity keys, data types and backing columns.",
    caption:"Entity types (shaded) and the bindings that tie their properties to lakehouse columns.",
    call:"`tools/call` · `list_ontology_entities`",marks:["entities","v-bind"]},
  {id:"rules",tab:"Rules",title:"Business rules",action:"List rules",guide:"schema",render:renderRules,
    text:"Read the business rules attached to this ontology. They are natural-language context for agents; the ontology neither evaluates nor enforces them.",
    caption:"Rules (shaded): business definitions kept with the ontology as context, not as executable logic.",
    call:"`tools/call` · `list_ontology_rules`",marks:["rules"]},
  {id:"ask",tab:"Question",title:"The question",action:"Ask",guide:"query",render:renderAnswer,query:true,
    text:"Ask the selected ontology a question against its live data.",
    caption:"A question passes through the ontology to its bound tables and returns as an answer (shaded).",
    call:"`tools/call` · `ask_ontology`",marks:["v-call","v-bind","v-answer","answer"]},
  {id:"sql",tab:"SQL",title:"The SQL rendition",action:"Generate SQL",guide:"query",render:renderSql,query:true,
    text:"Generate SQL for the same question. The explorer does not execute it.",
    caption:"The same tool renders SQL (shaded). Nothing executes it.",
    call:"`tools/call` · `ask_ontology`, asking for SQL",marks:["v-sql","sql"]},
  {id:"graph",tab:"Graph",title:"The materialized graph",action:"Run GQL",guide:"graph",render:renderGraph,gql:true,
    text:"Query the graph materialized from this ontology. Entities become nodes and relationships edges; GQL traverses them, read only.",
    caption:"Materialization (shaded) copies bound entities and relationships into a graph model that GQL can traverse.",
    call:"`POST /v1/workspaces/{id}/graphModels/{id}/executeQuery?beta=true` · `query`",marks:["graph","v-materialize","tables"]},
];
const graphExamples = ["MATCH (n) RETURN TO_JSON_STRING(n) AS node LIMIT 10","MATCH (a)-[e]->(b) RETURN a, e, b LIMIT 10"];

let targets = null, busy = false, running = null;
const picker = $("#ontology"), status = $("#status"), views = [], questions = [];
const book = Book.create($("#book"));
const opening = book.add({id:"opening",tab:"Overview",title:"Fabric IQ",spread:$("#page-opening")});
Plate.figure(opening.verso,anatomy,[],opening.figure,"Fabric IQ, general view: the user, the ontology's MCP endpoint and the tables it binds.");

steps.forEach((step,n) => {
  const page = book.add({id:step.id,tab:step.tab,title:step.title,guide:step.guide});
  el(page.verso,"p",`Plate ${roman(n + 1)}`,"kicker");
  el(page.verso,"h2",step.title,"title").tabIndex = -1;
  el(page.verso,"p",step.text,"lede");
  Plate.figure(page.verso,anatomy,step.marks,page.figure,step.caption);
  el(page.verso,"p",null,"call").innerHTML = "Call: " + inline(step.call);

  const head = el(page.recto,"p",null,"specimen");
  el(head,"span",Anatomy.specimen());
  const target = el(head,"span","","target");
  let input = null, help = null;
  if (step.query) {
    input = el(el(page.recto,"div",null,"controls"),"textarea");
    input.rows = 2; input.setAttribute("aria-label","Question");
    input.oninput = () => {
      for (const other of questions) if (other !== input) other.value = input.value;
      for (const view of views) if (view.step.query) view.out.replaceChildren();
    };
    questions.push(input);
  }
  if (step.gql) {
    input = el(el(page.recto,"div",null,"controls"),"textarea",null,"gql");
    input.rows = 3; input.spellcheck = false; input.setAttribute("aria-label","GQL query");
    input.value = graphExamples[0];
  }
  const actions = el(page.recto,"div",null,"actions");
  const run = el(actions,"button",step.action,"primary");
  if (step.query || step.gql || step.id === "initialize") {
    help = el(actions,"button",step.query || step.gql ? "Examples" : "Endpoint","small");
    help.setAttribute("aria-haspopup","dialog");
    help.onclick = () => explain(step,input);
  }
  const hint = step.gql ? el(page.recto,"p","","hint") : null;
  const view = {step,run,input,help,target,hint,out:el(page.recto,"div",null,"result")};
  if (step.gql) input.oninput = () => view.out.replaceChildren();
  views.push(view);
  run.onclick = () => execute(view);
});
book.toc($("#toc"));
book.start();

function paint() {
  const target = targets?.[picker.value];
  picker.disabled = busy || !targets;
  picker.closest(".picker").hidden = !targets;
  for (const view of views) {
    const noGraph = !!view.step.gql && !!target && !target.graphEndpoint;
    view.run.disabled = busy || !targets || !Anatomy.canRun() || noGraph;
    view.run.textContent = view === running ? "Running…" : view.step.action;
    if (view.input) view.input.disabled = busy || !targets;
    if (view.help) view.help.disabled = !targets;
    view.target.textContent = target ? `${target.label} · ${target.workspaceName}` : "No ontology connected";
    if (view.hint) {
      view.hint.textContent = noGraph ? "Add this ontology's GraphModel item GUID as graph in config.local.json and restart." : "";
      view.hint.hidden = !noGraph;
    }
  }
}
function choose() {
  const target = targets[picker.value];
  for (const input of questions) input.value = target.questions[0];
  for (const view of views) if (view.step.gql) view.input.value = (target.graphQueries || graphExamples)[0];
  status.textContent = "";
  for (const view of views) view.out.replaceChildren();
  paint();
}
picker.onchange = choose;
function explain(step,input) {
  const dialog = $("#help"), body = $("#help-content"), target = targets?.[picker.value];
  if (!target) return;
  $("#help-title").textContent = step.query ? "Example questions" : step.gql ? "Example GQL" : "Endpoint";
  body.replaceChildren();
  if (!step.query && !step.gql) {
    el(body,"p","Every request posts JSON-RPC to the selected ontology's endpoint.");
    el(body,"pre",target.endpoint);
  } else for (const q of step.gql ? target.graphQueries || graphExamples : target.questions) {
    const pick = el(body,"button",q,"example"); pick.disabled = busy;
    pick.onclick = () => {input.value = q; input.oninput(); dialog.close(); input.focus();};
  }
  if (step.gql && target.graphEndpoint) el(body,"pre",target.graphEndpoint);
  dialog.showModal();
}
async function execute(view) {
  const {step,run,out,input} = view;
  if (run.disabled) return;
  const q = (input || questions[0]).value.trim();
  out.replaceChildren();
  if (step.query && (Array.from(q).length < 3 || Array.from(q).length > 2000)) {
    el(out,"p","Enter a question of 3 to 2000 characters.","error"); input.focus(); return;
  }
  if (step.gql && !q) { el(out,"p","Enter a MATCH query ending in LIMIT.","error"); input.focus(); return; }
  busy = true; running = view; paint(); status.textContent = "Running";
  let exchanges = [];
  try {
    const reply = await Anatomy.api("fabric/" + step.id,step.gql ? {ontology:picker.value,gql:q} : {ontology:picker.value,question:q});
    exchanges = reply.exchanges;
    out.innerHTML = step.render(reply);
    if (reply.command) details(out,"Azure CLI command",reply.command);
    const copy = out.querySelector("[data-copy]");
    if (copy) copy.onclick = async () => {
      try { await navigator.clipboard.writeText(copy.dataset.copy); copy.textContent = "Copied"; }
      catch { el(out,"p","Clipboard unavailable. Select and copy the SQL instead.","error"); }
    };
    status.textContent = "Result ready";
  } catch (error) {
    const message = /\bCapacityNotActive\b/.test(error.message) ? "Fabric reports that this workspace's capacity is not active." : error.message;
    el(out,"p",message,"error").setAttribute("role","alert"); exchanges = error.exchanges || exchanges;
    status.textContent = "";
  } finally { wire(out,exchanges); busy = false; running = null; paint(); }
}
paint();
Anatomy.target("fabric").then(config=>{
  if (!config) return;
  targets = config;
  for (const [id,t] of Object.entries(targets)) picker.add(new Option(`${t.label} · ${t.workspaceName}`,id));
  choose();
});

const last = (data) => data.exchanges.at(-1).response.body;
const textOf = (result) => (result?.content || []).filter((part) => part.type === 'text').map((part) => part.text).join('\n');
const structured = (data) => { const result = last(data).result; return result.structuredContent || JSON.parse(textOf(result) || '{}'); };

function renderToken(data) {
  const c = data.claims || {};
  const minutes = Math.round((c.exp * 1000 - Date.now()) / 60000);
  const scopes = String(c.scp || '').split(' ').filter(Boolean);
  return `<strong>Fabric user token</strong><details><summary>Identity and permissions</summary><table class="kv">
    <tr><th>Signed in as</th><td><strong>${esc(c.name)}</strong> (${esc(c.upn || c.unique_name)})</td></tr>
    <tr><th>Tenant</th><td><code>${esc(c.tid)}</code></td></tr>
    <tr><th>Token is for</th><td><code>${esc(c.aud)}</code>, the Fabric / Power BI API</td></tr>
    <tr><th>Client application</th><td><code>${esc(c.appid)}</code></td></tr>
    <tr><th>Valid until</th><td>${new Date(c.exp * 1000).toLocaleTimeString()} (about ${minutes} minutes from now)</td></tr>
    <tr><th>Permissions</th><td>${scopes.slice(0, 8).map((s) => `<code>${esc(s)}</code>`).join(' ')}${scopes.length > 8 ? ` and ${scopes.length - 8} more` : ''}${scopes.length === 1 && scopes[0] === 'user_impersonation' ? ': act as you, within your own access' : ''}</td></tr>
  </table></details>`;
}

function renderDiscovery(data) {
  const body = last(data), item = (body.items || [])[0];
  if (!item) throw new Error("OneLake discovery returned no item.");
  const target = targets?.[picker.value];
  const servers = (item.engines || []).flatMap((engine) => engine.mcpServers || []);
  const match = target && servers.find((server) => server.url === target.endpoint);
  const audience = (value) => `<code>${esc(value?.audience || 'not stated')}</code>`;
  let html = `<p><strong>${esc(item.name)}</strong> · ${esc(item.platformType || item.type)} · workspace ${esc(body.workspace?.name || '')}</p>`;
  if (target) html += match ? `<p class="notice">The discovered <code>${esc(match.name)}</code> URL is the endpoint this chapter connects to. Its token audience is ${audience(match.auth)}.</p>` :
    '<p class="notice">No discovered MCP URL equals the endpoint this chapter connects to. Compare them before connecting.</p>';
  for (const engine of item.engines || []) {
    const mcp = engine.mcpServers || [], direct = engine.endpoints || [], skills = engine.skills?.skill || [];
    const skillNote = engine.skills ? `<p class="note">Agent skills, listed and not loaded${engine.skills.repository ? `: <code>${esc(engine.skills.repository)}</code>` : ''}
      ${skills.map((skill) => `<code>${esc(skill.name)}</code>`).join(' ')}</p>` : '';
    html += `<details class="box"${engine.recommended ? ' open' : ''}><summary><strong>${esc(engine.name)}</strong>${engine.recommended ? ' <span class="pill">recommended</span>' : ''}
      ${engine.published != null ? `<span class="pill">${engine.published ? 'published' : 'not published'}</span>` : ''}</summary>${engine.description ? `<p>${esc(engine.description)}</p>` : ''}
      ${mcp.map((server) => `<p><strong>Hosted MCP server</strong> <code>${esc(server.name)}</code> · audience ${audience(server.auth)}${(server.tags || []).length ? ` · ${esc(server.tags.join(', '))}` : ''}</p>
        <pre>${esc(server.url)}</pre>`).join('')}
      ${direct.map((endpoint) => `<p><strong>Direct endpoint</strong> <code>${esc(endpoint.type)}</code> · audience ${audience(endpoint.auth)}</p>
        <pre>${esc(endpoint.data)}</pre>`).join('')}${skillNote}</details>`;
  }
  return html;
}

function renderConnect(data) {
  const hello = data.exchanges[0].response, confirm = data.exchanges[1].response, r = hello.body.result;
  const supports = Object.entries(r.capabilities || {}).map(([name, value]) => name === 'extensions' ? 'extensions: ' + Object.keys(value).join(', ') : name);
  return `<p><code>initialize</code> ${hello.http} · <code>notifications/initialized</code> ${confirm.http}</p>
  <table class="kv">
    <tr><th>Server</th><td><strong>${esc(r.serverInfo?.name)}</strong> version ${esc(r.serverInfo?.version)}</td></tr>
    <tr><th>MCP protocol version</th><td><code>${esc(r.protocolVersion)}</code></td></tr>
    <tr><th>It supports</th><td>${supports.map((s) => `<code>${esc(s)}</code>`).join(' ')}</td></tr>
    <tr><th>Session header</th><td>${hello["Mcp-Session-Id"] ? 'Issued (hidden)' : 'Not issued'}</td></tr>
  </table>`;
}

function limits(property) {
  const parts = [];
  if (property.minLength) parts.push(`min ${property.minLength} characters`);
  if (property.maxLength) parts.push(`max ${property.maxLength} characters`);
  if (property.minItems) parts.push(`at least ${property.minItems}`);
  if (property.maxItems) parts.push(`at most ${property.maxItems}`);
  return parts.length ? ` <span class="pill">${esc(parts.join(', '))}</span>` : '';
}

function renderTools(data) {
  const tools = last(data).result.tools;
  if (!Array.isArray(tools)) throw new Error("Fabric did not return a tool list.");
  return `<p><strong>${tools.length} tools</strong></p>` + tools.map((tool) => {
    const schema = tool.inputSchema || {}, required = new Set(schema.required || []);
    const rows = Object.entries(schema.properties || {}).map(([name, p]) => `<tr><td><code>${esc(name)}</code></td>
      <td>${esc(p.type)}${p.items?.type ? ' of ' + esc(p.items.type) : ''}</td><td>${required.has(name) ? 'yes' : 'no'}</td>
      <td>${esc(p.description)}${limits(p)}</td></tr>`).join('');
    return `<details class="box"><summary>${esc(tool.name)}</summary><p>${esc(tool.description)}</p>
      ${rows ? `<table><thead><tr><th>Input</th><th>Type</th><th>Required</th><th>Meaning</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="note">No input.</p>'}</details>`;
  }).join('');
}

function renderEntities(data) {
  const entities = structured(data).values;
  if (!Array.isArray(entities)) throw new Error("Fabric did not return an entity list.");
  const tables = new Set(entities.map((e) => e.backingTable));
  const count = entities.reduce((total, e) => total + (e.properties || []).length, 0);
  return `<p><strong>${entities.length} entities</strong> · ${count} properties · ${tables.size} tables</p>` +
    entities.map((entity) => {
      const keys = new Set(entity.keyProperties || []);
      const rows = (entity.properties || []).map((p) => {
        const column = p.backingConfiguration?.valueColumn;
        return `<tr><td><code>${esc(p.name)}</code>${keys.has(p.name) ? ' <span class="pill">key</span>' : ''}</td><td>${esc(p.dataType)}</td>
          <td>${column ? `<code>${esc(column.table)}.${esc(column.column)}</code>` : ''}</td><td>${esc(p.description)}</td></tr>`;
      }).join('');
      return `<details class="box"><summary><strong>${esc(entity.name)}</strong><span class="pill">table ${esc(entity.backingTable)}</span>
        <span class="pill">${(entity.properties || []).length} properties</span></summary><p>${esc(entity.description)}</p>
        <table><thead><tr><th>Property</th><th>Type</th><th>Column in the lakehouse</th><th>Meaning</th></tr></thead><tbody>${rows}</tbody></table></details>`;
    }).join('');
}

function renderRules(data) {
  const rules = structured(data).values;
  if (!Array.isArray(rules)) throw new Error("Fabric did not return a rule list.");
  if (!rules.length) return '<p>No business rules.</p>';
  return `<p><strong>${rules.length} rules.</strong></p>` + rules.map((rule) => `<div class="box"><strong>${esc(rule.name || rule.displayName)}</strong>
    <p>${esc(rule.statement || rule.naturalLanguageStatement || rule.description)}</p><details><summary>Definition</summary><pre>${esc(JSON.stringify(rule, null, 2))}</pre></details></div>`).join('');
}

function renderAnswer(data) {
  const text = textOf(last(data).result);
  if (!text.trim()) throw new Error("Fabric returned no answer text.");
  return `<div class="answer">${markdown(text)}</div>`;
}

function renderSql(data) {
  const text = textOf(last(data).result);
  const fenced = text.match(/```[a-zA-Z]*\n([\s\S]*?)```/);
  const sql = (fenced ? fenced[1] : text).trim();
  if (!sql) throw new Error("Fabric returned no SQL text.");
  const rest = fenced ? text.replace(fenced[0], '').trim() : '';
  return `<div class="actions"><strong>Generated SQL</strong><button class="small" data-copy="${esc(sql)}">Copy</button></div>
    <pre>${esc(sql)}</pre>${rest ? `<details><summary>Explanation</summary>${markdown(rest)}</details>` : ''}`;
}

function renderGraph(data) {
  const body = last(data), status = body.status || {}, result = body.result || {};
  const columns = result.columns || [], rows = result.data || [];
  const cell = (value) => value !== null && typeof value === 'object' ? `<code>${esc(JSON.stringify(value))}</code>` : esc(value);
  return `<p><strong>${rows.length} rows</strong> · GQL status <code>${esc(status.code)}</code> ${esc(status.description || '')}</p>` +
    (columns.length ? `<table><thead><tr>${columns.map((c) => `<th>${esc(c.name)}<span class="pill">${esc(c.gqlType)}</span></th>`).join('')}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${columns.map((c) => `<td>${cell(r[c.name])}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '') +
    (status.diagnostics ? `<details><summary>Diagnostics</summary><pre>${esc(JSON.stringify(status.diagnostics, null, 2))}</pre></details>` : '');
}

