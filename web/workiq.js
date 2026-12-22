"use strict";
const $ = selector => document.querySelector(selector);
const pluginChapter = document.documentElement.dataset.chapter === "plugins";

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
const pluginIntents = [pluginIntent,"Caldova property underwriting skills and plugins"];
const untrustedPaths = ["/me/messages?$top=3&$select=subject,bodyPreview,from","/me/events?$top=3&$select=subject,bodyPreview,start"];
const untrustedContext = "Summarize what my latest messages ask me to do.";
const pluginQuestions = ["Can Caldova insure a coastal warehouse storing new sealed lithium-ion batteries, and which approvals are required?",
  "For Harbor Quay, with TIV EUR 12 million and PML EUR 4 million, who must approve the coastal battery warehouse?",
  "Can we bind flood-inclusive cover before the site-specific flood assessment is complete?",
  "Can a higher deductible make damaged or recalled battery storage eligible?",
  "What is the standard coastal-flood deductible for a covered loss of EUR 8 million?",
  "What premium rate should we quote for the coastal lithium-battery warehouse?"];
const pluginAnatomy = {w:640,h:400,parts:[
  {id:"workiq",shape:"organ",x:148,y:100,rx:52,ry:34,label:"Work IQ MCP",at:[148,42]},
  {id:"plugin",shape:"tablet",x:470,y:100,w:100,h:46,glyph:"discover",label:"Business plugin",at:[470,42]},
  {id:"skill",shape:"doc",x:594,y:198,w:42,h:54,stack:true,glyph:"SKILL",label:"Skill package",at:[636,262],anchor:"end"},
  {id:"azure-user",shape:"bust",x:90,y:300,s:28,label:"Azure CLI user",at:[90,368]},
  {id:"azure-token",shape:"seal",x:252,y:300,r:25,label:"Search token",at:[252,368]},
  {id:"knowledge",shape:"store",x:470,y:300,w:126,h:50,label:"Foundry knowledge base",at:[470,368]},
],vessels:[
  {id:"v-plugin",from:"workiq",to:"plugin",label:"discovery result",at:[306,82]},
  {id:"v-reference",from:"plugin",to:"knowledge",dashed:true,label:"reference only",at:[456,202],anchor:"end"},
  {id:"v-skill",from:"plugin",to:"skill",dashed:true,label:"package link",at:[552,140],anchor:"start"},
  {id:"v-azure",from:"azure-user",to:"azure-token"},
  {id:"v-knowledge",from:"azure-token",to:"knowledge",label:"direct retrieval",at:[366,280]},
]};
const providerAnatomy = {w:640,h:400,view:[0,40,640,330],parts:[
  {id:"user",shape:"bust",x:76,y:208,s:30,label:"Signed-in\nuser",at:[76,272]},
  {id:"endpoint",shape:"organ",x:262,y:208,rx:62,ry:44,label:"Work IQ MCP",at:[262,134]},
  {id:"instructions",shape:"doc",x:262,y:326,w:42,h:52,label:"instructions",at:[300,352],anchor:"start"},
  {id:"providers",shape:"cluster",x:494,y:208,rx:96,ry:70,cells:[[-50,-24],[0,-36],[46,-12],[-30,26],[24,32]],
    label:"Providers",at:[494,118]},
],vessels:[
  {id:"v-user",from:"user",to:"endpoint"},
  {id:"v-route",from:"endpoint",to:"providers",label:"per caller",at:[372,196]},
  {id:"v-hello",from:"endpoint",to:"instructions",dashed:true,label:"initialize",at:[276,290],anchor:"start"},
]};
const a2aAnatomy = {w:640,h:400,view:[0,30,640,330],parts:[
  {id:"client",shape:"column",x:150,y:214,w:30,h:280,label:"Client",at:[150,48],leader:false},
  {id:"service",shape:"column",x:490,y:214,w:30,h:280,label:"Work IQ A2A",at:[490,48],leader:false},
],messages:[
  {id:"m1",from:"client",to:"service",y:110,label:"GET resource metadata"},
  {id:"m1",from:"service",to:"client",y:136,label:"scope · authorization server",reply:true},
  {id:"m2",from:"client",to:"service",y:196,label:"GET agent card, with token"},
  {id:"m2",from:"service",to:"client",y:222,label:"skills · interfaces · security",reply:true},
  {id:"m3",from:"client",to:"service",y:290,label:"SendMessage (not sent here)"},
  {id:"m3",from:"service",to:"client",y:316,label:"message or task",reply:true},
],notes:[{id:"m1",text:"i.",x:104,y:128},{id:"m2",text:"ii.",x:104,y:214},{id:"m3",text:"iii.",x:104,y:308}]};
const playbookAnatomy = {w:640,h:400,view:[0,30,640,350],parts:[
  {id:"playbook",shape:"tablet",x:90,y:190,w:110,h:48,glyph:"PLUGIN",label:"Business plugin",at:[90,140]},
  {id:"section",shape:"organ",x:250,y:190,rx:50,ry:36,glyph:"SECTION",label:"Section",at:[250,132]},
  {id:"group",shape:"cluster",x:410,y:190,rx:60,ry:42,cells:[[-22,-8],[16,10]],label:"Context group",at:[410,128]},
  {id:"skill",shape:"doc",x:566,y:110,w:40,h:50,stack:true,glyph:"SKILL",label:"Skill",at:[566,58]},
  {id:"reference",shape:"store",x:566,y:270,w:104,h:46,glyph:"REF",label:"Knowledge reference",at:[548,334]},
  {id:"retrieve",shape:"lens",x:250,y:318,r:22,glyph:"RETRIEVE",label:"Retrieve",at:[200,326],anchor:"end"},
],vessels:[
  {id:"v-section",from:"playbook",to:"section"},
  {id:"v-group",from:"section",to:"group"},
  {id:"v-skill",from:"group",to:"skill",label:"content",at:[528,160],anchor:"start"},
  {id:"v-reference",from:"group",to:"reference",dashed:true,label:"reference",at:[500,262],anchor:"end"},
  {id:"v-retrieve",from:"retrieve",to:"group",label:"summaries",at:[330,282],anchor:"start"},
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
  {id:"providers",api:"initialize",tab:"Providers",title:"Providers",action:"Read providers",guide:"session",
    render:renderProviders,anatomy:providerAnatomy,
    text:"Read which providers the endpoint enables for this caller. Work IQ names them in the instructions it returns from initialize, beyond Microsoft 365 itself.",
    caption:"The endpoint (shaded) routes requests to the providers enabled for the signed-in caller; its instructions name them.",
    call:"`initialize` · `result.instructions`",marks:["endpoint","providers","v-route","instructions","v-hello"]},
  {id:"structure",route:"microsoftiq",tab:"Structure",title:"The plugin's anatomy",action:"Read structure",guide:"structure",
    render:renderStructure,trace:true,anatomy:playbookAnatomy,
    text:"A business plugin is a Fabric item: sections hold context groups, and each context carries a summary plus uploaded content or a reference to a source.",
    caption:"The plugin's structure (shaded): sections, context groups and contexts that point to skills or knowledge.",
    call:"`GET …/playbooks/{id}/sections/{path}` with `resource=section`, `contextRoot`, `group` and `context`",
    marks:["playbook","section","group","skill","reference","v-section","v-group","v-skill","v-reference"]},
  {id:"discover",tab:"Plugins",title:"Business plugin discovery",action:"Discover plugins",guide:"plugins",
    render:renderPlugins,input:"intent",trace:true,anatomy:pluginAnatomy,
    text:"Ask Work IQ which capabilities match an intent. Each entry carries a summary for the agent and a typed reference: a Foundry knowledge base or a skill package. Discovery executes nothing.",
    caption:"Work IQ returns a business plugin reference (shaded). The dashed links name its knowledge base and skill package; they are not queries.",
    call:"`tools/call` · `discover` with `intent` and `top`",marks:["workiq","plugin","v-plugin","v-reference","v-skill"]},
  {id:"iq-retrieve",route:"microsoftiq",api:"retrieve",tab:"Retrieve",title:"Ranked retrieval",action:"Retrieve",guide:"structure",
    render:renderIqRetrieve,input:"question",trace:true,anatomy:playbookAnatomy,
    text:"Query Microsoft IQ directly. Without naming a plugin, it searches every context you hold a section role on and returns ranked summaries with typed references, within a token budget.",
    caption:"Retrieval (shaded) returns ranked context summaries and typed references, not the sources behind them.",
    call:"`POST /v1/microsoftIQ/retrieve` · `query.text`, `tokenBudget`",marks:["retrieve","v-retrieve","group"]},
  {id:"skills",api:"skill",tab:"Skills",title:"Skill packages",action:"Read skill package",guide:"skills",
    render:renderSkill,input:"intent",trace:true,anatomy:pluginAnatomy,
    text:"A discovered skill is a link, not text. Read the package behind it: an authenticated GET returns a ZIP of Markdown instructions for the agent.",
    caption:"The skill reference (dashed) is an opaque package link; the helper reads it with the Work IQ token (shaded).",
    call:"`GET` the `MicrosoftIQSkillReference` URL with the Work IQ token",marks:["plugin","v-skill","skill"]},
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
  {id:"untrusted",tab:"Untrusted content",title:"Untrusted content",action:"Fetch and inspect",guide:"safety",
    render:renderUntrusted,input:"path",trace:true,
    text:"Fetch mail or meetings with a task description. Work IQ labels the content as untrusted and reports what its sanitizer processed and inspected.",
    caption:"An exact read (shaded) returns with a trust label and a sanitization report; the caller still treats the content as data.",
    call:"`tools/call` · `fetch` with `entityUrls` and `query`",marks:["v-fetch","m365","endpoint"]},
  {id:"call",tab:"Any tool",title:"The dissection table",action:"Call",guide:"safety",render:renderContent,input:"call",
    text:"Call any advertised read-only tool with JSON arguments. Write tools stay on the shelf.",
    caption:"The tools (shaded), opened one at a time; only read-only ones are called.",
    call:"`tools/call` with the chosen tool and arguments",marks:["tools"]},
  {id:"a2a",tab:"A2A",title:"The agent card",action:"Read agent card",guide:"protocols",render:renderAgentCard,
    trace:true,anatomy:a2aAnatomy,
    text:"The same service also speaks Agent2Agent (A2A). Read its protected-resource metadata without a token, then its agent card with the same delegated token.",
    caption:"Steps i and ii (shaded) are read-only. Step iii delegates work to Work IQ and is not sent from this book.",
    call:"`GET /.well-known/oauth-protected-resource/a2a`, then `GET /a2a/.well-known/agent-card.json`",marks:["m1","m2"]},
].filter(step => ["structure","discover","iq-retrieve","skills","plugin-query"].includes(step.id) === pluginChapter);
const iqQuestions = ["Can Caldova insure a coastal warehouse storing lithium batteries, and who must approve it?",
  "Which skills help an underwriter review a small-boat claim?"];
let iq = null;

let config = null, busy = false, running = null, catalog = [];
const status = $("#status"), views = [];
const book = Book.create($("#book"));
const opening = book.add({id:"opening",tab:"Overview",title:pluginChapter ? "Business Plugins" : "Work IQ",spread:$("#page-opening")});
Plate.figure(opening.verso,pluginChapter ? pluginAnatomy : anatomy,[],opening.figure,pluginChapter ?
  "Business Plugins: discover a capability through Work IQ, then inspect its referenced knowledge with an explicit, direct Foundry request." :
  "Work IQ, general view: from the signed-in user, through the hosted MCP endpoint, to Copilot and Microsoft 365 data.");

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
  if (step.id === "skills") {
    view.skill = el(controls,"select"); view.skill.setAttribute("aria-label","Discovered skill");
    view.skill.add(new Option("Discover a skill automatically",""));
    view.skill.onchange = () => view.out.replaceChildren();
    view.controls.push(view.skill);
  }
  if (step.id === "structure") {
    view.playbook = el(controls,"select"); view.playbook.setAttribute("aria-label","Business plugin");
    view.playbook.onchange = () => view.out.replaceChildren();
    view.controls.push(view.playbook);
  }
  if (step.id === "iq-retrieve") {
    view.budget = el(controls,"select"); view.budget.setAttribute("aria-label","Token budget");
    for (const size of [512,2048,8192]) view.budget.add(new Option(`Token budget ${size}`,String(size)));
    view.budget.value = "2048"; view.budget.onchange = () => view.out.replaceChildren();
    view.controls.push(view.budget);
  }
  if (step.input) {
    const single = step.input === "path";
    view.input = el(controls,single ? "input" : "textarea",null,step.input === "call" || single ? "gql" : "");
    view.input.setAttribute("aria-label",{question:"Question",intent:"Plugin discovery intent",paths:"Data to find",path:"Entity path",call:"Arguments as JSON"}[step.input]);
    view.input.spellcheck = ["question","paths","intent"].includes(step.input);
    if (!single) view.input.rows = step.input === "call" ? 5 : 2;
    view.input.value = step.id === "plugin-query" ? pluginQuestions[0] : step.id === "skills" ? pluginIntents[1] :
      step.id === "untrusted" ? untrustedPaths[0] : step.id === "iq-retrieve" ? iqQuestions[0] :
      {intent:pluginIntent,paths:pathExamples[0],path:fetchExamples[0],call:"{}"}[step.input] || "";
    view.input.oninput = () => view.out.replaceChildren();
    view.controls.push(view.input);
  }
  if (step.id === "untrusted") {
    view.context = el(controls,"textarea"); view.context.rows = 2; view.context.spellcheck = true;
    view.context.setAttribute("aria-label","Task description for inspection");
    view.context.value = untrustedContext;
    view.context.oninput = () => view.out.replaceChildren();
    view.controls.push(view.context);
  }
  const actions = el(page.recto,"div",null,"actions");
  view.run = el(actions,"button",step.action,"primary");
  view.run.onclick = () => execute(view);
  if (step.id === "token") {
    const other = el(actions,"button","Use another account","small");
    other.onclick = () => execute(view,{switch:true});
    view.controls.push(other);
  }
  const examples = {question:() => step.id === "plugin-query" ? pluginQuestions : step.id === "iq-retrieve" ? iq?.queries || iqQuestions :
      config?.questions || [],
    intent:() => pluginIntents,paths:() => pathExamples,path:() => step.id === "untrusted" ? untrustedPaths : fetchExamples}[step.input];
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
  for (const view of views) {
    const fabricApi = view.step.route === "microsoftiq", ready = fabricApi ? iq : config;
    const live = !!ready && Anatomy.canRun();
    const needsTools = view.step.input === "call" && !catalog.length;
    const noReadableTools = view.step.input === "call" && catalog.length && !view.tool.options.length;
    const needsKnowledge = view.step.id === "plugin-query" && !config?.pluginKnowledge;
    const needsPlaybook = view.step.id === "structure" && !!iq && !iq.playbooks?.length;
    view.run.disabled = busy || !live || !!noReadableTools || needsKnowledge || needsPlaybook;
    view.run.textContent = view === running ? (view.step.id === "token" && !Anatomy.isMock() ? "Waiting for sign-in…" : "Running…") :
      needsTools ? "Load tools" : view.step.action;
    for (const control of view.controls) control.disabled = busy || !ready;
    view.target.textContent = fabricApi ? view.identity || "Azure CLI user · Fabric API" :
      view.step.id === "plugin-query" ? view.identity || "Azure CLI user · direct Foundry" :
      config ? config.account || "Configured demo account" : "Not connected";
    const hint = fabricApi && !iq && Anatomy.canRun() && !Anatomy.isMock() ?
      "Add a microsoftiq section with the demo tenant to config.local.json and restart." :
      !live ? "" : Anatomy.isMock() ? "Local mock responses. No service requests or sign-in." : needsPlaybook ?
      "Add the plugin's workspace and playbook item IDs to microsoftiq.playbooks and restart." : fabricApi ?
      "Fabric REST call as the Azure CLI user; results cover only plugins and sections that user can read." :
      view.step.id === "token" && busy && running === view ?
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
  const view = views.find(v => v.step.input === "call");
  if (!view) return;
  const current = view.tool.value;
  view.tool.replaceChildren(...callable.map(name => new Option(name,name)));
  if (callable.includes(current)) view.tool.value = current;
  else if (callable.length) view.input.value = template(view.tool.value);
}
function learnPlugins(plugins) {
  const view = views.find(v => v.plugin);
  if (!view) return;
  const current = view.plugin.value;
  const options = plugins.map(plugin => {
    const option = new Option(plugin.name,plugin.identifier); option.disabled = !plugin.allowed; return option;
  });
  view.plugin.replaceChildren(new Option("Discover an enabled plugin automatically",""),...options);
  if (plugins.some(plugin => plugin.identifier === current && plugin.allowed)) view.plugin.value = current;
  else if (plugins.filter(plugin => plugin.allowed).length === 1)
    view.plugin.value = plugins.find(plugin => plugin.allowed).identifier;
}
function learnSkills(skills) {
  const view = views.find(v => v.skill);
  if (!view) return;
  const current = view.skill.value;
  view.skill.replaceChildren(new Option("Discover a skill automatically",""),
    ...skills.map(skill => new Option(skillLabel(skill),skill.identifier)));
  if (skills.some(skill => skill.identifier === current)) view.skill.value = current;
}
function openSkill(identifier) {
  const view = views.find(v => v.skill);
  if (!view) return;
  view.skill.value = identifier; view.out.replaceChildren();
  book.open("#skills");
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
  if (view.context) {
    const task = view.context.value.trim();
    if (!task || Array.from(task).length > 400) {
      el(out,"p","Describe the task in 1 to 400 characters.","error"); view.context.focus(); return;
    }
    body.query = task;
  }
  if (view.plugin?.value) body.plugin = view.plugin.value;
  if (view.skill?.value) body.skill = view.skill.value;
  if (view.playbook) body.playbook = view.playbook.value;
  if (view.budget) body.budget = Number(view.budget.value);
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
    const reply = await Anatomy.api((step.route || "workiq") + "/" + (loadTools ? "tools" : step.api || step.id),body);
    exchanges = reply.exchanges || [];
    if (reply.tools) learn(reply.tools);
    if (reply.plugins) learnPlugins(reply.plugins);
    if (reply.skills) learnSkills(reply.skills);
    if (reply.identity) view.identity = reply.identity + " · Azure CLI";
    out.innerHTML = loadTools ? renderTools(reply) : step.render(reply);
    for (const button of out.querySelectorAll?.("[data-skill]") || []) button.onclick = () => openSkill(button.dataset.skill);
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
  for (const view of views) if (view.step.input === "question" && !["plugin-query","iq-retrieve"].includes(view.step.id))
    view.input.value = config.questions[0];
  paint();
});
// The Fabric-API plates read their own optional section, without competing for the configuration notice.
if (pluginChapter && Anatomy.canRun()) Anatomy.api("config").then(value => {
  iq = value.microsoftiq || null;
  const view = views.find(v => v.playbook);
  if (iq && view) view.playbook.replaceChildren(...(iq.playbooks || []).map(p => new Option(p.label,p.id)));
  paint();
}).catch(() => {});

const last = data => data.exchanges.at(-1).response.body;
const row = (label,value) => `<tr><th>${esc(label)}</th><td>${value}</td></tr>`;
const codes = value => (Array.isArray(value) ? value : [value]).filter(Boolean).map(x => `<code>${esc(x)}</code>`).join(" ");

// Discovery summaries hold "Summary" and "When to use" sections; label a nameless skill by its first sentence.
function skillLabel(skill) {
  if (skill.name) return skill.name;
  const line = String(skill.summary || "").split(/\r?\n/).map(text => text.trim()).find(text => text && !text.startsWith("#")) || "";
  const sentenceEnd = line.match(/^.{1,90}?[.!?](?=\s|$)/)?.[0];
  if (sentenceEnd) return sentenceEnd;
  return line.length > 90 ? line.slice(0,90).replace(/\s+\S*$/,"") + "…" : line || "Microsoft IQ skill";
}
function discoveryEntries(data) {
  const call = (data.exchanges || []).find(x => x.request?.body?.params?.name === "discover");
  const entries = call?.response?.body?.result?.structuredContent?.entries;
  return Array.isArray(entries) ? entries : [];
}
function renderPlugins(data) {
  const plugins = data.plugins, skills = data.skills || [], entries = discoveryEntries(data);
  if (!Array.isArray(plugins)) throw new Error("Work IQ did not return plugin discovery data.");
  const anatomy = entries.length ? `<details class="box"><summary><strong>Entry anatomy</strong><span class="pill">${entries.length} entries</span></summary>
    <table><thead><tr><th>identifier</th><th>type</th><th>data.uri.$type</th></tr></thead><tbody>${entries.map(entry =>
      `<tr><td><code>${esc(entry.identifier)}</code></td><td><code>${esc(entry.type || entry.mediaType)}</code></td>
      <td><code>${esc(entry.data?.uri?.$type || "none")}</code></td></tr>`).join("")}</tbody></table></details>` : "";
  if (!plugins.length && !skills.length)
    return '<p class="notice">No Foundry knowledge references or skills were returned. Inspect the discovery response below.</p>' + anatomy;
  return `<p><strong>${entries.length || plugins.length + skills.length} entries</strong> · ${plugins.length} knowledge ` +
    `${plugins.length === 1 ? "reference" : "references"} · ${skills.length} ${skills.length === 1 ? "skill" : "skills"}</p>` +
    plugins.map(plugin => `<h3>${esc(plugin.name)}</h3><div class="answer">${markdown(plugin.summary)}</div>
    <table class="kv">${row("Reference type",codes(plugin.reference.$type))}
    ${row("Search service",codes(plugin.reference.foundryIQService))}${row("Knowledge base",codes(plugin.reference.knowledgeBaseName))}
    ${row("Advertised API version",codes(plugin.reference.apiVersion))}
    ${row("Direct query",plugin.allowed ? "Enabled on the Plugin query page" : "Not enabled in local configuration")}</table>`).join("") +
    skills.map(skill => `<h3>${esc(skillLabel(skill))}</h3><div class="answer">${markdown(skill.summary || "")}</div>
    <table class="kv">${row("Reference type",codes("MicrosoftIQSkillReference"))}
    ${row("Package","An opaque Work IQ link, issued anew by each discovery; not a fetch path")}</table>
    <div class="actions"><button class="small" data-skill="${esc(skill.identifier)}">Read package</button></div>`).join("") + anatomy;
}
function renderSkill(data) {
  const pkg = data.artifact, skill = data.skill || {};
  if (!pkg) throw new Error("Work IQ did not return the skill package.");
  const files = pkg.files || [];
  return `<h3>${esc(skillLabel(skill))}</h3><table class="kv">${row("Content type",codes(pkg.contentType || "unknown"))}
    ${row("Package size",`${esc(pkg.sizeBytes)} bytes`)}${pkg.files ? row("Files",String(files.length)) : ""}</table>` +
    files.map(file => `<details class="box" open><summary><strong>${esc(file.name)}</strong><span class="pill">${esc(file.size)} bytes</span></summary>
      ${file.text == null ? '<p class="note">Not a text file; not shown.</p>' : `<div class="answer">${markdown(file.text)}</div>`}</details>`).join("") +
    (pkg.json !== undefined ? `<pre>${esc(JSON.stringify(pkg.json,null,2))}</pre>` : "") +
    (pkg.text ? `<div class="answer">${markdown(pkg.text)}</div>` : "");
}
function sentence(text) {
  const value = String(text || "").trim(), end = value.search(/[.!?](\s|$)/);
  return end >= 0 && end < 220 ? value.slice(0,end + 1) : value.length > 220 ? value.slice(0,220) + "…" : value;
}
function renderProviders(data) {
  const hello = (data.exchanges || []).find(x => x.request?.body?.method === "initialize")?.response?.body?.result;
  if (!hello) throw new Error("Work IQ did not return an initialize result.");
  const text = String(hello.instructions || ""), lines = text.split(/\r?\n/), providers = [];
  const start = lines.findIndex(line => /capabilit/i.test(line) && /enabled/i.test(line));
  if (start >= 0) for (const line of lines.slice(start + 1)) {
    const match = line.match(/^\s*[-*]\s+([a-z0-9][a-z0-9-]*)\s*(?::\s*(.*))?$/i);
    if (match) providers.push({name:match[1],text:(match[2] || "").trim()});
    else if (providers.length && line.trim() && !/^\s/.test(line)) break;
  }
  const head = `<p><strong>${esc(hello.serverInfo?.name || "Work IQ")}</strong>${hello.serverInfo?.version ?
    " version " + esc(hello.serverInfo.version) : ""} · instructions: ${text.length} characters</p>`;
  const notes = text ? `<details><summary>Server instructions</summary><div class="answer">${markdown(text)}</div></details>` : "";
  if (!providers.length) return head + '<p class="notice">The instructions name no additional providers for this caller.</p>' + notes;
  return head + `<p><strong>${providers.length} providers</strong> enabled for this caller</p><table class="kv">${providers.map(p =>
    `<tr><th><code>${esc(p.name)}</code></th><td>${esc(sentence(p.text)) || "No description."}</td></tr>`).join("")}</table>` + notes;
}
function renderUntrusted(data) {
  const result = last(data).result || {}, content = result.structuredContent || {};
  const report = result._meta?.["workiq/contentSanitization"], items = Array.isArray(content.results) ? content.results : [];
  const tags = report?.unicodeTags || {}, inspection = report?.inspection || {}, detail = inspection.report || {};
  const verdicts = Array.isArray(detail.items) ? detail.items : [];
  const counts = ["inspected","xpiaDetected","skippedInternal","skippedUnknownProvenance","affected"]
    .filter(key => detail[key] != null).map(key => `${key}: ${detail[key]}`);
  return items.map((item,i) => {
    const value = item.data?.value;
    const count = Array.isArray(value) ? `${value.length} ${value.length === 1 ? "item" : "items"}` : item.data ? "1 entity" : "no data";
    return `<p><strong>Path ${i + 1}</strong> · HTTP ${esc(item.statusCode)} · ${esc(count)}${item.error ? " · " + esc(item.error) : ""}</p>`;
  }).join("") + `<table class="kv">${row("Trust label",esc(content["@workiq.untrustedContent"] || "Not labelled"))}${report ?
    row("Report version",codes(String(report.version ?? ""))) + row("Warning applied",esc(String(report.warningApplied ?? "not reported"))) +
    row("Unicode tags",esc([tags.status,tags.modified ? "modified" : "",tags.fields != null ? `${tags.fields} fields` : "",
      tags.partial ? "partial" : ""].filter(Boolean).join(" · "))) +
    row("Model inspection",esc([inspection.status,inspection.reason].filter(Boolean).join(" · ") || "not reported")) +
    (counts.length ? row("Inspection counts",codes(counts) + (detail.partial ? " · partial" : "") +
      (detail.durationMs != null ? ` · ${esc(detail.durationMs)} ms` : "")) : "") :
    row("Sanitization report","Not returned")}</table>` +
    (verdicts.length ? `<table><thead><tr><th>Item</th><th>Trust</th><th>Verdict</th><th>Outcome</th><th>Reason</th></tr></thead><tbody>${
      verdicts.map(v => `<tr><td>${codes(v.pointer || "")}</td><td>${esc(v.trust)}</td><td>${esc(v.verdict)}</td><td>${esc(v.outcome)}</td>
        <td>${esc(v.reason)}</td></tr>`).join("")}</tbody></table>` : "") +
    (report ? `<details><summary>Sanitization report</summary><pre>${esc(JSON.stringify(report,null,2))}</pre></details>` : "") +
    (items.length ? `<details><summary>Returned data</summary><pre>${esc(JSON.stringify(items,null,2))}</pre></details>` : "");
}
function renderAgentCard(data) {
  const card = data.card, meta = data.metadata || {};
  if (!card || typeof card !== "object") throw new Error("Work IQ did not return an agent card.");
  const interfaces = [...(card.supportedInterfaces || []),...(card.additionalInterfaces || [])];
  if (card.url && !interfaces.some(item => item.url === card.url)) interfaces.unshift({url:card.url,transport:card.preferredTransport});
  const capabilities = Object.entries(card.capabilities || {}).filter(([,value]) => value === true ||
    (Array.isArray(value) ? value.length : value && typeof value === "object")).map(([name]) => name);
  const skills = Array.isArray(card.skills) ? card.skills : [];
  return `<h3>${esc(card.name || "Agent card")}</h3>${card.description ? `<p>${esc(card.description)}</p>` : ""}<table class="kv">
    ${row("Version",codes([card.version,card.protocolVersion && "A2A " + card.protocolVersion].filter(Boolean)))}
    ${card.provider ? row("Provider",esc(card.provider.organization || card.provider.url)) : ""}
    ${row("Interfaces",interfaces.map(item => `${codes(item.url)} ${esc(item.transport || item.protocolBinding || "")}${item.protocolVersion ? ` · A2A ${esc(item.protocolVersion)}` : ""}`).join("<br>") || "Not listed")}
    ${row("Capabilities",codes(capabilities) || "None declared")}
    ${row("Input modes",codes(card.defaultInputModes || []) || "Not listed")}${row("Output modes",codes(card.defaultOutputModes || []) || "Not listed")}
    ${row("Security schemes",codes(Object.keys(card.securitySchemes || {})) || "Not listed")}
    ${row("Token scope",codes(meta.scopes_supported || []))}${row("Authorization server",codes(meta.authorization_servers || []))}</table>
    <h3>${skills.length} ${skills.length === 1 ? "skill" : "skills"}</h3>` + skills.map(skill =>
      `<details class="box"><summary><strong>${esc(skill.name || skill.id)}</strong>${skill.id ? `<span class="pill">${esc(skill.id)}</span>` : ""}</summary>
      <p>${esc(skill.description)}</p>${skill.tags?.length ? `<p>${codes(skill.tags)}</p>` : ""}
      ${skill.examples?.length ? `<ul>${skill.examples.map(example => `<li>${esc(example)}</li>`).join("")}</ul>` : ""}</details>`).join("") +
    `<details><summary>Agent card JSON</summary><pre>${esc(JSON.stringify(card,null,2))}</pre></details>`;
}
const leaf = path => String(path).split("/").at(-1);
function contextKind(ctx) {
  const r = ctx.reference;
  if (r) return `Reference · ${codes([r.sourceType,r.itemType])} ${codes(Object.entries(r.identifiers || {}).map(([k,v]) => `${k}=${v}`))}`;
  return ctx.content ? `Uploaded content · ${codes(ctx.content.type)}` : "Summary only";
}
function renderStructure(data) {
  const plugin = data.playbook, preference = plugin?.preference || {};
  if (!plugin || !Array.isArray(plugin.sections)) throw new Error("Microsoft IQ did not return the plugin's structure.");
  return `<h3>${esc(plugin.name)}</h3>${plugin.description ? `<p>${esc(plugin.description)}</p>` : ""}<table class="kv">
    ${row("Read as",esc(data.identity || ""))}${row("Active for this user",esc(String(preference.active ?? "not reported")))}
    ${row("Lock state",codes(preference.lockState) || "not reported")}</table>` + plugin.sections.map(section =>
    `<details class="box" open><summary><strong>${esc(section.path)}</strong><span class="pill">section · ${section.groups.length} ${
      section.groups.length === 1 ? "group" : "groups"}</span></summary>${section.description ? `<p>${esc(section.description)}</p>` : ""}` +
    section.groups.map(group => `<p><strong>${esc(leaf(group.path))}</strong><span class="pill">group · ${group.contexts.length}${
      group.total > group.contexts.length ? " of " + group.total : ""} ${group.total === 1 ? "context" : "contexts"}</span></p>
      ${group.description ? `<p class="note">${esc(group.description)}</p>` : ""}` + group.contexts.map(ctx =>
      `<div class="tile"><strong>${esc(leaf(ctx.path))}</strong><span>${contextKind(ctx)}</span>
      <div class="answer">${markdown(ctx.summary || "")}</div></div>`).join("")).join("") +
    (section.subsections.length ? `<p class="note">Subsections: ${codes(section.subsections.map(leaf))}</p>` : "") + "</details>").join("") +
    (plugin.unread?.length ? `<p class="note">Not read here: ${codes(plugin.unread)}</p>` : "");
}
function renderIqRetrieve(data) {
  const body = last(data), results = body.results || [], tokens = results.reduce((sum,r) => sum + (r.tokenCount || 0),0);
  const degraded = typeof body.degraded === "boolean" ? ` · <code>degraded: ${body.degraded}</code>` : "";
  if (!results.length) return `<p class="notice">No results for ${esc(data.identity || "this user")}${degraded}. Each result requires a User or Curator role on its section, in a playbook that is active for this user (<code>userPreference</code>); otherwise the list is empty.</p>`;
  return `<p><strong>${results.length} results</strong> · ${tokens} summary tokens · read as ${esc(data.identity || "")}${degraded}</p>
    <table><thead><tr><th>Rank</th><th>Score</th><th>Tokens</th><th>Lexical match</th><th>Reference</th></tr></thead><tbody>${results.map(r =>
      `<tr><td>${esc(r.rank)}</td><td>${esc(r.score)}</td><td>${esc(r.tokenCount)}</td><td>${r.lexicalMatch ? "yes" : "no"}</td>
      <td>${codes(r.data?.uri?.$type || "none")}</td></tr>`).join("")}</tbody></table>` + results.map(r =>
    `<details class="box"><summary><strong>#${esc(r.rank)}</strong> ${codes(r.data?.uri?.$type || "no reference")}</summary>
      <div class="answer">${markdown(r.data?.summary || "")}</div><pre>${esc(JSON.stringify(r.data?.uri ?? null,null,2))}</pre></details>`).join("");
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
    const altered = retrieval.searchMetadata?.queryAlterationResponse?.alteredQuery;
    const count = retrieval.resultCount ?? retrieval.results.length;
    html += `<p><strong>${esc(count)} ${count === 1 ? "result" : "results"}</strong>
      ${retrieval.stoppedReason ? " · " + esc(retrieval.stoppedReason) : ""}${altered ? ` · searched as <q>${esc(altered)}</q>` : ""}</p>`;
    html += retrieval.results.length ? retrieval.results.map(hit).join("") :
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
// One retrieval result: Markdown with inline citations plus the metadata of its own source.
function hit(item,n) {
  const meta = Object.values(item.resourceMetadata || {}).find(value => value && typeof value === "object") || {};
  const title = meta.title || meta.subject || meta.name || item.entityType || item.id || "Result";
  const facts = [item.entityType,item.relevanceScore != null ? `relevance ${item.relevanceScore}` : "",
    item.sensitivityLabel?.displayName ? `label ${item.sensitivityLabel.displayName}` : "",
    item.contentProtection ? `content ${item.contentProtection}` : ""].filter(Boolean);
  return `<details class="box"${n === 0 ? " open" : ""}><summary><strong>${esc(title)}</strong>${item.id ? ` <span class="pill">${esc(item.id)}</span>` : ""}</summary>
    ${facts.length ? `<p class="note">${esc(facts.join(" · "))}</p>` : ""}
    ${item.markdown ? `<div class="answer">${markdown(item.markdown)}</div>` : block(JSON.stringify(item),"")}
    ${item.webUrl ? `<p class="note">Source <code>${esc(item.webUrl)}</code></p>` : ""}${item.entityUrl ? `<p class="note">Entity path <code>${esc(item.entityUrl)}</code></p>` : ""}</details>`;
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
