"use strict";
const $ = selector => document.querySelector(selector);

const anatomy = {w:640,h:400,view:[0,20,640,380],parts:[
  {id:"entra",shape:"organ",x:150,y:84,rx:46,ry:26,label:"Entra ID",at:[150,44]},
  {id:"metadata",shape:"tablet",x:470,y:84,w:96,h:38,glyph:"RFC 9728",label:"Resource metadata",at:[470,44]},
  {id:"user",shape:"bust",x:50,y:228,s:30,label:"Signed-in\nuser",at:[48,292]},
  {id:"token",shape:"seal",x:150,y:222,r:25,label:"Delegated\ntoken",at:[150,292]},
  {id:"tools",shape:"lobes",x:296,y:183,r:9,lobes:[[-28,9],[-14,2],[0,-1],[14,-1],[28,1]],label:"Tools",at:[296,134]},
  {id:"endpoint",shape:"organ",x:304,y:224,rx:52,ry:38,label:"Work IQ MCP",at:[304,312]},
  {id:"copilot",shape:"lens",x:528,y:196,r:24,label:"Copilot",at:[528,148]},
  {id:"m365",shape:"store",x:500,y:330,w:132,h:46,label:"Microsoft 365 data",at:[500,392]},
],vessels:[
  {id:"v-user",from:"user",to:"token"},
  {id:"v-signin",from:"entra",to:"token",label:"PKCE",at:[160,158],anchor:"start"},
  {id:"v-request",from:"token",to:"endpoint"},
  {id:"v-challenge",from:"endpoint",to:"metadata",dashed:true,label:"401",at:[404,154],anchor:"start"},
  {id:"v-discover",from:"metadata",to:"entra",dashed:true,label:"authorization server",at:[310,74]},
  {id:"v-retrieve",from:"endpoint",to:"copilot",label:"retrieve · ask",at:[430,197]},
  {id:"v-fetch",from:"endpoint",to:"m365",label:"fetch · search_paths",at:[418,268],anchor:"start"},
]};

const pathExamples = ["Calendar events and meetings","Recent email messages and replies","Teams chats and channel messages","Planner plans and tasks","/me/people"];
const fetchExamples = ["/me","/me/messages?$top=5&$select=subject,from,receivedDateTime","/me/events?$top=5&$select=subject,start,end",
  "/me/joinedTeams","/me/people?$top=10"];
const pluginIntent = "Caldova commercial property underwriting: coastal warehouses, lithium batteries, risk appetite and approval authority";
const pluginQuestions = ["Can Caldova insure a coastal warehouse storing new sealed lithium-ion batteries, and which approvals are required?",
  "For Harbor Quay, with TIV EUR 12 million and PML EUR 4 million, who must approve the coastal battery warehouse?",
  "Can we bind flood-inclusive cover before the site-specific flood assessment is complete?",
  "Can a higher deductible make damaged or recalled battery storage eligible?",
  "What is the standard coastal-flood deductible for a covered loss of EUR 8 million?",
  "What premium rate should we quote for the coastal lithium-battery warehouse?"];
const pluginAnatomy = {w:640,h:400,parts:[
  {id:"workiq",shape:"organ",x:148,y:100,rx:52,ry:34,label:"Work IQ MCP",at:[148,42]},
  {id:"plugin",shape:"tablet",x:470,y:100,w:100,h:46,glyph:"discover",label:"Business plugin",at:[470,42]},
  {id:"azure-user",shape:"bust",x:90,y:300,s:28,label:"Azure CLI user",at:[90,368]},
  {id:"azure-token",shape:"seal",x:252,y:300,r:25,label:"Search token",at:[252,368]},
  {id:"knowledge",shape:"store",x:470,y:300,w:126,h:50,label:"Foundry knowledge base",at:[470,368]},
],vessels:[
  {id:"v-plugin",from:"workiq",to:"plugin",label:"discovery result",at:[306,82]},
  {id:"v-reference",from:"plugin",to:"knowledge",dashed:true,label:"reference only",at:[484,202],anchor:"start"},
  {id:"v-azure",from:"azure-user",to:"azure-token"},
  {id:"v-knowledge",from:"azure-token",to:"knowledge",label:"direct retrieval",at:[366,280]},
]};
const steps = [
  {id:"challenge",tab:"Challenge",title:"The challenge",action:"Probe",guide:"discovery",render:renderChallenge,open:true,
    text:"Call the endpoint without a token. Its 401 names the metadata that tells a client which authority to ask, and for which scope.",
    caption:"The challenge (shaded): the endpoint points to its resource metadata, which names Entra ID as the authorization server.",
    call:"`POST /mcp` without a token, then `GET /.well-known/oauth-protected-resource/mcp`",marks:["metadata","v-challenge","v-discover"]},
  {id:"token",tab:"Identity",title:"The delegated token",action:"Sign in",guide:"token",render:renderToken,open:true,
    text:"Sign in as the demo user. The helper opens the configured browser profile, completes PKCE and keeps the token; this page sees selected claims only.",
    caption:"The user, Entra ID and the delegated token (shaded), scoped to WorkIQAgent.Ask in one tenant.",
    call:"Entra `authorize` and `token`: authorization code with PKCE",marks:["user","entra","token","v-user","v-signin"]},
  {id:"initialize",tab:"Connect",title:"The handshake",action:"Connect",guide:"session",render:renderConnect,
    text:"Negotiate the MCP version and capabilities, then send the initialized notification.",
    caption:"The Work IQ endpoint (shaded) agrees a protocol version before any tool runs.",
    call:"`initialize`, then `notifications/initialized`",marks:["endpoint","v-request"]},
  {id:"tools",tab:"Tools",title:"The tool surface",action:"List tools",guide:"session",render:renderTools,
    text:"Read the tools this tenant's endpoint advertises, with their input schemas and read or write annotations.",
    caption:"The tools (shaded): evidence, delegation, entity reads and writes, each with a schema.",
    call:"`tools/list`",marks:["tools"]},
  {id:"discover",tab:"Plugins",title:"Business plugin discovery",action:"Discover plugins",guide:"plugins",
    render:renderPlugins,input:"intent",trace:true,anatomy:pluginAnatomy,
    text:"Ask Work IQ which capabilities match an intent. Inspect the returned instructions and Foundry knowledge reference; discovery does not execute the plugin.",
    caption:"Work IQ returns a business plugin reference (shaded). The dashed link names its knowledge base; it is not a query.",
    call:"`tools/call` · `discover` with `intent` and `top`",marks:["workiq","plugin","v-plugin","v-reference"]},
  {id:"plugin-query",tab:"Plugin query",title:"The underwriting rules",action:"Query Foundry",guide:"plugins",
    render:renderPluginKnowledge,input:"question",trace:true,anatomy:pluginAnatomy,
    text:"Can Caldova insure a coastal warehouse storing lithium batteries? Follow the discovered underwriting reference to its policy evidence and required approvals. This direct Foundry query uses the Azure CLI user's Search token, not the Work IQ token.",
    caption:"A separate, direct Foundry request (shaded), authenticated as the Azure CLI user. It is not a Work IQ answer.",
    call:"`GET` the referenced base and sources, then `POST /knowledgebases/{name}/retrieve`",
    marks:["azure-user","azure-token","knowledge","v-azure","v-knowledge"]},
  {id:"retrieve",tab:"Retrieve",title:"Evidence",action:"Retrieve",guide:"retrieve",render:renderContent,input:"question",trace:true,
    text:"Retrieve workplace evidence for a question. Grounding searches known Microsoft 365 content; copilot also reaches connected sources.",
    caption:"Retrieval (shaded) gathers cited evidence from Microsoft 365; the caller writes the answer.",
    call:"`tools/call` · `retrieve`",marks:["v-retrieve","copilot","m365"]},
  {id:"ask",tab:"Ask",title:"Delegation",action:"Ask Copilot",guide:"retrieve",render:renderContent,input:"question",
    text:"Delegate the question to Microsoft 365 Copilot and read its answer, with any citations and conversation ID.",
    caption:"Delegation (shaded): Copilot writes the answer itself.",
    call:"`tools/call` · `ask`",marks:["v-retrieve","copilot"]},
  {id:"agents",tab:"Agents",title:"Agents",action:"List agents",guide:"retrieve",render:renderContent,
    text:"List the agents this user can delegate to. Pass an agent's exact ID to ask; never guess one from a name.",
    caption:"Copilot and its agents (shaded), each addressable by exact ID.",
    call:"`tools/call` · `list_agents`",marks:["copilot"]},
  {id:"paths",tab:"Paths",title:"Entity paths",action:"Search paths",guide:"entities",render:renderContent,input:"paths",
    text:"Describe a kind of Microsoft 365 data. The endpoint returns the supported entity paths and operations.",
    caption:"The entity catalog (shaded) behind exact reads.",
    call:"`tools/call` · `search_paths`",marks:["m365"]},
  {id:"fetch",tab:"Fetch",title:"Entity reads",action:"Fetch",guide:"entities",render:renderContent,input:"path",
    text:"Read one exact entity or collection by its server-relative path, without semantic retrieval.",
    caption:"An exact read (shaded) of Microsoft 365 data, returned as JSON.",
    call:"`tools/call` · `fetch` with `entityUrls`",marks:["v-fetch","m365"]},
  {id:"call",tab:"Any tool",title:"The dissection table",action:"Call",guide:"safety",render:renderContent,input:"call",
    text:"Call any advertised read-only tool with JSON arguments. Write tools stay on the shelf.",
    caption:"The tools (shaded), opened one at a time; only read-only ones are called.",
    call:"`tools/call` with the chosen tool and arguments",marks:["tools"]},
];

let config = null, busy = false, running = null, catalog = [];
const status = $("#status"), views = [];
const book = Book.create($("#book"));
const opening = book.add({id:"opening",tab:"Overview",title:"Work IQ",spread:$("#page-opening")});
Plate.figure(opening.verso,anatomy,[],opening.figure,"Work IQ, general view: from the signed-in user, through the hosted MCP endpoint, to Copilot and Microsoft 365 data.");

steps.forEach((step,n) => {
  const page = book.add({id:step.id,tab:step.tab,title:step.title,guide:step.guide});
  el(page.verso,"p",`Plate ${roman(n + 1)}`,"kicker");
  el(page.verso,"h2",step.title,"title").tabIndex = -1;
  el(page.verso,"p",step.text,"lede");
  Plate.figure(page.verso,step.anatomy || anatomy,step.marks,page.figure,step.caption);
  el(page.verso,"p",null,"call").innerHTML = "Call: " + inline(step.call);

  const head = el(page.recto,"p",null,"specimen");
  el(head,"span",Anatomy.specimen());
  const target = el(head,"span","","target");
  const view = {step,target,controls:[],out:null};
  const controls = el(page.recto,"div",null,"controls");
  if (step.id === "retrieve") {
    view.strategy = el(controls,"select"); view.strategy.setAttribute("aria-label","Retrieval strategy");
    view.strategy.add(new Option("Grounding: known Microsoft 365 content","grounding"));
    view.strategy.add(new Option("Copilot: unknown, connected or mixed sources","copilot"));
    view.controls.push(view.strategy);
  }
  if (step.input === "call") {
    view.tool = el(controls,"select"); view.tool.setAttribute("aria-label","Read-only tool");
    view.tool.onchange = () => { view.input.value = template(view.tool.value); view.out.replaceChildren(); };
    view.controls.push(view.tool);
  }
  if (step.id === "plugin-query") {
    view.plugin = el(controls,"select"); view.plugin.setAttribute("aria-label","Discovered Foundry plugin");
    view.plugin.add(new Option("Discover an enabled plugin automatically",""));
    view.plugin.onchange = () => view.out.replaceChildren();
    view.controls.push(view.plugin);
  }
  if (step.input) {
    const single = step.input === "path";
    view.input = el(controls,single ? "input" : "textarea",null,step.input === "call" || single ? "gql" : "");
    view.input.setAttribute("aria-label",{question:"Question",intent:"Plugin discovery intent",paths:"Data to find",path:"Entity path",call:"Arguments as JSON"}[step.input]);
    view.input.spellcheck = ["question","paths","intent"].includes(step.input);
    if (!single) view.input.rows = step.input === "call" ? 5 : 2;
    view.input.value = step.id === "plugin-query" ? pluginQuestions[0] :
      {intent:pluginIntent,paths:pathExamples[0],path:fetchExamples[0],call:"{}"}[step.input] || "";
    view.input.oninput = () => view.out.replaceChildren();
    view.controls.push(view.input);
  }
  const actions = el(page.recto,"div",null,"actions");
  view.run = el(actions,"button",step.action,"primary");
  view.run.onclick = () => execute(view);
  if (step.id === "token") {
    const other = el(actions,"button","Use another account","small");
    other.onclick = () => execute(view,{switch:true});
    view.controls.push(other);
  }
  const examples = {question:() => step.id === "plugin-query" ? pluginQuestions : config?.questions || [],
    intent:() => [pluginIntent],paths:() => pathExamples,path:() => fetchExamples}[step.input];
  if (examples) {
    const pick = el(actions,"button","Examples","small");
    pick.setAttribute("aria-haspopup","dialog");
    pick.onclick = () => choose(view,examples());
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
    const needsTools = view.step.input === "call" && !catalog.length;
    const noReadableTools = view.step.input === "call" && catalog.length && !view.tool.options.length;
    const needsKnowledge = view.step.id === "plugin-query" && !config?.pluginKnowledge;
    view.run.disabled = busy || !live || !!noReadableTools || needsKnowledge;
    view.run.textContent = view === running ? (view.step.id === "token" && !Anatomy.isMock() ? "Waiting for sign-in…" : "Running…") :
      needsTools ? "Load tools" : view.step.action;
    for (const control of view.controls) control.disabled = busy || !config;
    view.target.textContent = view.step.id === "plugin-query" ? view.identity || "Azure CLI user · direct Foundry" :
      config ? config.account || "Configured demo account" : "Not connected";
    const hint = !live ? "" : Anatomy.isMock() ? "Local mock responses. No service requests or sign-in." : view.step.id === "token" && busy && running === view ?
      "Complete the sign-in in the browser window that opened." : noReadableTools ?
      "This catalog has no read-only tools to call." : needsTools ?
      "Load the catalog here, then choose a read-only tool and its arguments." : needsKnowledge ?
      "Enable the plugin's service and name in workiq.plugin_knowledge_bases and restart." : view.step.id === "plugin-query" ?
      "Direct Foundry call using a separate Azure CLI user sign-in. No automatic fallback from Work IQ." : !view.step.open ?
      "Sign-in and connection run automatically when needed." : "";
    view.hint.textContent = hint; view.hint.hidden = !hint;
  }
}
function choose(view,list) {
  const dialog = $("#help"), body = $("#help-content");
  $("#help-title").textContent = view.step.input === "path" ? "Example paths" : "Examples";
  body.replaceChildren();
  for (const value of list) {
    const pick = el(body,"button",value,"example"); pick.disabled = busy;
    pick.onclick = () => { view.input.value = value; view.input.oninput(); dialog.close(); view.input.focus(); };
  }
  dialog.showModal();
}
function template(name) {
  const tool = catalog.find(t => t.name === name), schema = tool?.inputSchema || {}, out = {};
  const blank = p => p.enum ? p.enum[0] : {array:[],object:{},number:0,integer:0,boolean:false}[p.type] ?? "";
  for (const key of schema.required || []) out[key] = blank((schema.properties || {})[key] || {});
  return JSON.stringify(out,null,2);
}
function learn(tools) {
  catalog = tools;
  const callable = tools.filter(t => t.read).map(t => t.name).sort();
  const view = views.find(v => v.step.input === "call"), current = view.tool.value;
  view.tool.replaceChildren(...callable.map(name => new Option(name,name)));
  if (callable.includes(current)) view.tool.value = current;
  else if (callable.length) view.input.value = template(view.tool.value);
}
function learnPlugins(plugins) {
  const view = views.find(v => v.plugin), current = view.plugin.value;
  const options = plugins.map(plugin => {
    const option = new Option(plugin.name,plugin.identifier); option.disabled = !plugin.allowed; return option;
  });
  view.plugin.replaceChildren(new Option("Discover an enabled plugin automatically",""),...options);
  if (plugins.some(plugin => plugin.identifier === current && plugin.allowed)) view.plugin.value = current;
  else if (plugins.filter(plugin => plugin.allowed).length === 1)
    view.plugin.value = plugins.find(plugin => plugin.allowed).identifier;
}
async function execute(view,extra = {}) {
  const {step,run,out,input} = view;
  if (run.disabled) return;
  out.replaceChildren();
  const body = {...extra};
  const loadTools = step.input === "call" && !catalog.length;
  if (input && step.input !== "call") {
    const text = input.value.trim();
    const limit = step.id === "plugin-query" ? 400 : 2000;
    if (!text || Array.from(text).length > limit) { el(out,"p",`Enter text of 1 to ${limit} characters.`,"error"); input.focus(); return; }
    body.text = text;
  }
  if (view.plugin?.value) body.plugin = view.plugin.value;
  if (view.strategy) body.strategy = view.strategy.value;
  if (step.input === "call" && !loadTools) {
    let args = null;
    try { args = JSON.parse(input.value || "{}"); } catch { /* reported below */ }
    if (!args || typeof args !== "object" || Array.isArray(args)) { el(out,"p","Arguments must be one JSON object.","error"); input.focus(); return; }
    body.tool = view.tool.value; body.arguments = args;
  }
  busy = true; running = view; paint();
  status.textContent = step.id === "token" && !Anatomy.isMock() ? "Waiting for sign-in" : "Running";
  let exchanges = [];
  try {
    const reply = await Anatomy.api("workiq/" + (loadTools ? "tools" : step.id),body);
    exchanges = reply.exchanges || [];
    if (reply.tools) learn(reply.tools);
    if (reply.plugins) learnPlugins(reply.plugins);
    if (reply.identity) view.identity = reply.identity + " · Azure CLI";
    out.innerHTML = loadTools ? renderTools(reply) : step.render(reply);
    status.textContent = "Result ready";
  } catch (error) {
    el(out,"p",error.message,"error").setAttribute("role","alert"); exchanges = error.exchanges || exchanges;
    status.textContent = "";
  } finally { wire(out,exchanges,!!step.trace); busy = false; running = null; paint(); }
}
paint();
Anatomy.target("workiq").then(value => {
  if (!value) return;
  config = value;
  $("#account").textContent = config.account || "configured demo account";
  $("#specimen").hidden = false;
  for (const view of views) if (view.step.input === "question" && view.step.id !== "plugin-query") view.input.value = config.questions[0];
  paint();
});

const last = data => data.exchanges.at(-1).response.body;
const row = (label,value) => `<tr><th>${esc(label)}</th><td>${value}</td></tr>`;
const codes = value => (Array.isArray(value) ? value : [value]).filter(Boolean).map(x => `<code>${esc(x)}</code>`).join(" ");

function renderPlugins(data) {
  const plugins = data.plugins;
  if (!Array.isArray(plugins)) throw new Error("Work IQ did not return plugin discovery data.");
  if (!plugins.length) return '<p class="notice">No Foundry knowledge references were returned. Inspect the discovery response below.</p>';
  return plugins.map(plugin => `<h3>${esc(plugin.name)}</h3><div class="answer">${markdown(plugin.summary)}</div>
    <table class="kv">${row("Reference type",codes(plugin.reference.$type))}
    ${row("Search service",codes(plugin.reference.foundryIQService))}${row("Knowledge base",codes(plugin.reference.knowledgeBaseName))}
    ${row("Advertised API version",codes(plugin.reference.apiVersion))}
    ${row("Direct query",plugin.allowed ? "Enabled on the Plugin query page" : "Not enabled in local configuration")}</table>`).join("");
}
function renderPluginKnowledge(data) {
  const body = data.knowledge, reference = data.reference;
  if (!body || !reference) throw new Error("Foundry did not return knowledge evidence and its reference.");
  const content = body.response.flatMap(message => message.content || []).filter(part => part.type === "text" && part.text);
  return `<p class="notice"><strong>${Anatomy.isMock() ? "Mock Foundry retrieval" : "Direct Foundry retrieval"}</strong> · Not a Work IQ answer.</p><table class="kv">
    ${row("Azure CLI user",esc(data.identity))}${row("Search service",codes(reference.foundryIQService))}
    ${row("Knowledge base",codes(reference.knowledgeBaseName))}${row("API version",codes(reference.apiVersion))}</table>
    <h3>Returned evidence</h3>${content.length ? content.map(part => block(part.text,"")).join("") :
      '<p class="notice">Foundry returned no evidence for this question.</p>'}
    <h3>References (${body.references.length})</h3><table class="kv">${body.references.map(ref =>
      row(String(ref.id),`${esc(ref.title || ref.docKey)} ${codes(ref.sourceData?.policy_id)}`)).join("")}</table>`;
}

function renderChallenge(data) {
  const p = {}, m = data.metadata || {};
  for (const [,key,value] of String(data.challenge).matchAll(/(\w+)="([^"]*)"/g)) p[key] = value;
  return `<p><strong>HTTP 401</strong> · <code>WWW-Authenticate: Bearer</code></p><table class="kv">
    ${row("Resource metadata",codes(p.resource_metadata))}${row("Resource application",codes(p.client_id))}
    ${row("Legacy authorize hint",codes(p.authorization_uri))}</table>
    <h3>Protected-resource metadata</h3><table class="kv">
    ${row("Resource",codes(m.resource))}${row("Name",esc(m.resource_name))}${row("Authorization server",codes(m.authorization_servers))}
    ${row("Scopes",codes(m.scopes_supported))}${row("Bearer methods",codes(m.bearer_methods_supported))}</table>`;
}

function renderToken(data) {
  const c = data.claims || {}, minutes = Math.round((c.exp * 1000 - Date.now()) / 60000);
  return `<strong>Work IQ user token</strong><table class="kv">
    ${row("Signed in as",`<strong>${esc(c.name)}</strong> (${esc(c.preferred_username || c.upn)})`)}
    ${row("Tenant",codes(c.tid))}${row("Token is for",`${codes(c.aud)}, the Work IQ resource`)}
    ${row("Client application",`${codes(c.azp || c.appid)}${(c.azp || c.appid) === "ba081686-5d24-4bc6-a0d6-d034ecffed87" ? ", Work IQ CLI" : ", configured client"}`)}
    ${row("Delegated scope",codes(String(c.scp || "").split(" ").filter(Boolean)))}
    ${row("Valid until",`${new Date(c.exp * 1000).toLocaleTimeString()} (about ${minutes} minutes from now)`)}</table>`;
}

function renderConnect(data) {
  const hello = data.exchanges[0].response, confirm = data.exchanges[1].response, r = hello.body.result;
  return `<p><code>initialize</code> ${hello.http} · <code>notifications/initialized</code> ${confirm.http}</p><table class="kv">
    ${row("Server",`<strong>${esc(r.serverInfo?.name)}</strong>${r.serverInfo?.version ? " version " + esc(r.serverInfo.version) : ""}`)}
    ${row("MCP protocol version",codes(r.protocolVersion))}${row("It supports",codes(Object.keys(r.capabilities || {})))}
    ${row("Session header",hello["Mcp-Session-Id"] ? "Issued (hidden)" : "Not issued")}</table>
    ${r.instructions ? `<details><summary>Server instructions (${r.instructions.length} characters)</summary><div class="answer">${markdown(r.instructions)}</div></details>` : ""}`;
}

function renderTools(data) {
  const tools = data.tools;
  if (!Array.isArray(tools)) throw new Error("Work IQ did not return a tool list.");
  const callable = tools.filter(t => t.read).length;
  return `<p><strong>${tools.length} tools</strong> · ${callable} read-only · ${tools.length - callable} not called here</p>` + tools.map(tool => {
    const notes = tool.annotations || {}, schema = tool.inputSchema || {}, required = new Set(schema.required || []);
    const pills = [tool.read ? "read-only" : "writes or unmarked, not called", notes.destructiveHint ? "destructive" : "",
      notes.idempotentHint ? "idempotent" : "", notes.openWorldHint ? "open world" : ""].filter(Boolean);
    const rows = Object.entries(schema.properties || {}).map(([name,p]) => `<tr><td><code>${esc(name)}</code></td>
      <td>${esc(p.type || (p.enum ? "enum" : ""))}${p.items?.type ? " of " + esc(p.items.type) : ""}</td><td>${required.has(name) ? "yes" : "no"}</td>
      <td>${esc(p.description)}${p.enum ? ` <span class="pill">${esc(p.enum.join(" · "))}</span>` : ""}</td></tr>`).join("");
    return `<details class="box"><summary><strong>${esc(tool.name)}</strong>${pills.map(x => `<span class="pill">${esc(x)}</span>`).join("")}</summary>
      ${markdown(tool.description || "")}
      ${rows ? `<table><thead><tr><th>Input</th><th>Type</th><th>Required</th><th>Meaning</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="note">No input.</p>'}</details>`;
  }).join("");
}

// Tool results: text, embedded resources and structured content, including Work IQ's retrieval envelope.
function renderContent(data) {
  const result = last(data).result;
  let html = "";
  const retrieval = result.structuredContent?.["application/vnd.ms-workiq.retrieval"];
  if (retrieval) {
    if (!Array.isArray(retrieval.results)) throw new Error("Work IQ did not return a retrieval results list.");
    html += `<p><strong>${esc(retrieval.resultCount ?? retrieval.results.length)} results</strong>
      ${retrieval.stoppedReason ? " · " + esc(retrieval.stoppedReason) : ""}</p>`;
    html += retrieval.results.length ? retrieval.results.map(item => block(item.markdown || JSON.stringify(item),"")).join("") :
      '<p class="notice">Work IQ returned no evidence. This does not establish that the business plugin was queried.</p>';
  }
  for (const part of result.content || []) {
    if (part.type === "text") html += block(part.text,"");
    else if (part.type === "resource") html += block(part.resource?.text ?? JSON.stringify(part.resource,null,2),part.resource?.mimeType || "");
    else html += `<details><summary>${esc(part.type)} content</summary><pre>${esc(JSON.stringify(part,null,2))}</pre></details>`;
  }
  if (result.structuredContent) html += `<details><summary>Structured content</summary><pre>${esc(JSON.stringify(result.structuredContent,null,2))}</pre></details>`;
  return html || '<p class="notice">The tool returned no content.</p>';
}
function block(text,mime) {
  const label = mime ? `<p class="pill">${esc(mime)}</p>` : "";
  const trimmed = String(text ?? "").trim();
  if (/^[[{]/.test(trimmed)) {
    try {
      const value = JSON.parse(trimmed);
      if (Array.isArray(value) && value.length && value.every(item => item && typeof item.content === "string" && typeof item.title === "string"))
        return label + value.map((item,n) => `<details class="box"${n === 0 ? " open" : ""}><summary>${esc(item.title)}
          ${item.ref_id != null ? " · reference " + esc(item.ref_id) : ""}</summary><div class="answer">${markdown(item.content)}</div></details>`).join("");
      return label + (evidence(value) || `<pre>${esc(JSON.stringify(value,null,2))}</pre>`);
    }
    catch { /* not JSON: render as text */ }
  }
  return label + `<div class="answer">${markdown(trimmed)}</div>`;
}
function evidence(value) {
  if (!value || typeof value !== "object" || typeof value.markdown !== "string") return "";
  const meta = [value.resultCount != null ? `${value.resultCount} results` : "",value.stoppedReason ? `stopped: ${value.stoppedReason}` : ""].filter(Boolean);
  const rest = Object.fromEntries(Object.entries(value).filter(([k]) => k !== "markdown"));
  return (meta.length ? `<p><strong>${esc(meta.join(" · "))}</strong></p>` : "") + `<div class="answer">${markdown(value.markdown)}</div>` +
    `<details><summary>Envelope fields</summary><pre>${esc(JSON.stringify(rest,null,2))}</pre></details>`;
}
