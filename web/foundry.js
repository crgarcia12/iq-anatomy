"use strict";
let configured = false;

const documentQuestion = "According to starter.txt, what are the names of the two demo tables?";
const liveQuestion = "Which assets are in Maintenance, and at which site?";
const graphQuestion = "Where is Press 7, and who maintains that site?";
const sourceQuestions = {documents:documentQuestion, ontology:liveQuestion, all:liveQuestion};
const sources = [["documents","OneLake documents"],["ontology","Fabric ontology"]];
const learn = "https://learn.microsoft.com/azure/search/";
const docs = {
  retrieve: learn + "agentic-retrieval-how-to-retrieve",
  stream: learn + "agentic-retrieval-how-to-retrieve#stream-retrieve-results",
  entity: learn + "agentic-knowledge-source-how-to-entity-graph",
  topic: learn + "agentic-knowledge-source-how-to-topic-graph",
  retriever: learn + "agentic-retrieval-how-to-use-microsoft-retriever",
  effort: learn + "agentic-retrieval-how-to-set-retrieval-reasoning-effort",
};
const figures = {
  overview:{w:640,h:400,view:[0,34,640,364],parts:[
    {id:"docs",shape:"doc",x:66,y:112,w:46,h:58,stack:true,label:"Documents",at:[70,52]},
    {id:"previews",shape:"lens",x:66,y:226,r:20,label:"Previews",at:[104,232],anchor:"start"},
    {id:"fabric",shape:"organ",x:84,y:330,rx:48,ry:30,label:"Fabric ontology",at:[84,390]},
    {id:"graph",shape:"graph",x:244,y:122,rx:68,ry:46,nodes:[["",-34,-6],["",0,12],["",34,-6]],links:[[0,1],[1,2]],label:"Entity graph",at:[244,56]},
    {id:"kb",shape:"organ",x:380,y:236,rx:66,ry:48,label:"Knowledge base",at:[380,324]},
    {id:"mcp",shape:"organ",x:516,y:236,rx:30,ry:25,label:"MCP",at:[516,176]},
    {id:"agent",shape:"bust",x:604,y:240,s:26,label:"Agent",at:[604,300]},
  ],vessels:[
    {id:"v-extract",from:"docs",to:"graph",label:"extraction",at:[140,96],bend:-14},
    {id:"v-graph",from:"graph",to:"kb",bend:10},
    {id:"v-live",from:"fabric",to:"kb",label:"live query",bend:14},
    {id:"v-mcp",from:"kb",to:"mcp"},
    {id:"v-agent",from:"mcp",to:"agent"},
    {id:"v-index",from:"docs",to:"previews",dashed:true},
  ]},
  graph:{w:640,h:400,view:[0,24,640,372],parts:[
    {id:"reg",shape:"doc",x:58,y:104,w:46,h:58,label:"Asset register",at:[62,52]},
    {id:"sa",shape:"doc",x:58,y:290,w:46,h:58,label:"Service agreement",at:[14,366],anchor:"start",from:[44,352]},
    {id:"extract",shape:"organ",x:196,y:196,rx:40,ry:31,label:"Extraction",at:[196,128]},
    {id:"onto",shape:"tablet",x:196,y:318,w:70,h:44,glyph:"JSON-LD",label:"Ontology",at:[196,386]},
    {id:"graph",shape:"graph",x:380,y:196,rx:92,ry:66,nodes:[["Asset",-52,-16],["Site",0,8],["Supplier",52,-16]],links:[[0,1],[1,2]],label:"Graph index",at:[380,104]},
    {id:"planner",shape:"lens",x:566,y:96,r:24,label:"Planner",at:[566,42]},
    {id:"gql",shape:"tablet",x:566,y:296,w:66,h:42,glyph:"MATCH",label:"GQL",at:[566,354]},
  ],vessels:[
    {id:"v-reg",from:"reg",to:"extract",bend:8},
    {id:"v-sa",from:"sa",to:"extract",bend:-8},
    {id:"v-onto",from:"onto",to:"extract"},
    {id:"v-index",from:"extract",to:"graph"},
    {id:"v-plan",from:"planner",to:"graph",label:"graphSearch",at:[510,150],anchor:"start"},
    {id:"v-gql",from:"gql",to:"graph",label:"search.graph",at:[508,252],anchor:"start"},
  ]},
  knowledge:{w:640,h:400,view:[0,30,640,354],parts:[
    {id:"caller",shape:"bust",x:62,y:206,s:32,label:"Caller",at:[62,284]},
    {id:"kb",shape:"organ",x:236,y:206,rx:76,ry:56,label:"Knowledge base",at:[236,118]},
    {id:"planner",shape:"lens",x:226,y:204,r:20,label:"Planner",at:[196,304]},
    {id:"onelake",shape:"store",x:470,y:108,w:112,h:52,label:"Indexed documents",at:[470,48]},
    {id:"files",shape:"doc",x:600,y:108,w:40,h:52,stack:true,label:"OneLake files",at:[636,190],anchor:"end",from:[598,176]},
    {id:"fabric",shape:"organ",x:476,y:300,rx:56,ry:38,label:"Fabric ontology (live)",at:[476,374]},
  ],vessels:[
    {id:"v-ask",from:"caller",to:"kb"},
    {id:"v-docs",from:"kb",to:"onelake",bend:-10},
    {id:"v-live",from:"kb",to:"fabric",bend:10},
    {id:"v-index",from:"files",to:"onelake",label:"indexer",at:[553,96]},
  ]},
  mcp:{w:640,h:400,view:[0,30,640,340],parts:[
    {id:"client",shape:"column",x:150,y:214,w:30,h:300,label:"Client",at:[150,48],leader:false},
    {id:"server",shape:"column",x:490,y:214,w:30,h:300,label:"MCP endpoint",at:[490,48],leader:false},
  ],messages:[
    {id:"s1",from:"client",to:"server",y:100,label:"initialize"},
    {id:"s1",from:"server",to:"client",y:126,label:"capabilities",reply:true},
    {id:"s2",from:"client",to:"server",y:174,label:"notifications/initialized"},
    {id:"s2",from:"server",to:"client",y:200,label:"HTTP 202, no body",reply:true},
    {id:"s3",from:"client",to:"server",y:248,label:"tools/list"},
    {id:"s3",from:"server",to:"client",y:274,label:"tool schemas",reply:true},
    {id:"s4",from:"client",to:"server",y:322,label:"tools/call"},
    {id:"s4",from:"server",to:"client",y:348,label:"text content",reply:true},
  ],notes:[
    {id:"s1",text:"i.",x:104,y:118},{id:"s2",text:"ii.",x:104,y:192},{id:"s3",text:"iii.",x:104,y:266},{id:"s4",text:"iv.",x:104,y:340},
  ]},
  ignite:{w:640,h:400,view:[0,42,640,344],parts:[
    {id:"ops",shape:"cluster",x:112,y:132,rx:74,ry:50,cells:[[-28,-6],[18,12]],label:"Operations",at:[112,60]},
    {id:"contracts",shape:"cluster",x:270,y:150,rx:56,ry:40,cells:[[0,0]],label:"Maintenance contracts",at:[270,84]},
    {id:"logistics",shape:"cluster",x:168,y:296,rx:60,ry:42,cells:[[4,-2]],label:"Logistics",at:[168,372]},
    {id:"lens",shape:"lens",x:500,y:122,r:28,label:"Retriever 1",at:[500,62]},
    {id:"index",shape:"store",x:500,y:300,w:132,h:58,label:"Document index",at:[500,376]},
  ],vessels:[
    {id:"v-agentic",from:"lens",to:"index",label:"queryType: agentic",at:[490,222],anchor:"end"},
  ]},
};

const book = Book.create(document.querySelector("#book"));
const opening = book.add({id:"opening",tab:"Overview",title:"Foundry IQ",spread:document.querySelector("#page-opening")});
Plate.figure(opening.verso,figures.overview,[],opening.figure,"Foundry IQ, general view: documents and a live Fabric ontology feed one knowledge base, which agents reach over MCP.");
const steps = {}, parts = {};
const dialog = document.querySelector("#help");
const helpBody = document.querySelector("#help-content");
let plates = 0;

function link(parent, label, url) {
  const a = el(parent, "a", label);
  a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
}
function tile(parent, label, text) {
  const node = el(parent, "div", null, "tile");
  el(node, "strong", label);
  if (text) el(node, "span", text);
  return node;
}
function answerParts(content) {
  return (content || []).filter(item => item.type === "text").map(item => item.text).join("\n\n");
}
function part(id, title, guide) {
  parts[id] = {id,title,guide,steps:[],busy:false};
}
function paint(group) {
  for (const step of group.steps) {
    step.run.disabled = group.busy || !step.ready || (!step.options.local && !(configured && Anatomy.canRun()));
    if (step.input) step.input.disabled = group.busy;
    if (step.source) step.source.disabled = group.busy;
    for (const [,node] of step.selects) node.disabled = group.busy;
    if (step.examples) step.examples.disabled = group.busy;
    step.hint.hidden = step.ready;
  }
}
function enable(id, yes, clear = false) {
  const step = steps[id]; step.ready = yes;
  if (clear) { step.out.replaceChildren(); step.state.textContent = ""; }
  paint(step.group);
}
function showError(out, error) {
  let message = error.message;
  if (/failed to connect to fabric ontology/i.test(message)) message = "Fabric ontology is unavailable.";
  if (/agentic retrieval is not available in this region or environment/i.test(message)) message = "Retriever 1 is unavailable on this service.";
  el(out,"p",message,"error").setAttribute("role","alert");
}
function card(groupId, id, label, button, explanation, options) {
  const group = parts[groupId];
  const page = book.add({id,section:groupId,tab:group.title,title:options.title,guide:options.guide || group.guide});
  el(page.verso,"p",`Plate ${roman(++plates)} · ${group.title}`,"kicker");
  el(page.verso,"h2",options.title,"title").tabIndex = -1;
  el(page.verso,"p",explanation,"lede");
  Plate.figure(page.verso,figures[groupId],options.marks,page.figure,options.caption);
  const call = el(page.verso,"p","Call: ","call");
  if (options.call) el(call,"code",options.call); else call.append("none; this walkthrough runs locally.");
  if (options.metered || options.doc) {
    const note = el(page.verso,"p",null,"note");
    if (options.metered) note.append(Anatomy.isMock() ? "Mock mode uses local responses without sign-in or usage charges. " :
      "This live query uses your Azure sign-in and can incur usage charges. ");
    if (options.doc) link(note, options.doc[0], options.doc[1]);
  }

  const head = el(page.recto,"p",null,"specimen");
  el(head,"span",options.local ? "Local walkthrough" : Anatomy.specimen());
  el(head,"span",label,"target");
  const controls = el(page.recto,"div",null,"controls");
  let source, input, examples;
  if (options.sources) {
    source = el(controls,"select"); source.setAttribute("aria-label","Knowledge source");
    for (const [value,name] of options.sources) source.add(new Option(name,value));
  }
  const selects = (options.selects || []).map(([name,label,choices]) => {
    const node = el(controls,"select"); node.setAttribute("aria-label",label);
    for (const [value,text] of choices) node.add(new Option(text,value));
    return [name,node];
  });
  if (options.examples) {
    input = el(controls,"textarea",null,options.gql ? "gql" : "");
    input.setAttribute("aria-label",options.gql ? "GQL traversal" : "Question");
    input.setAttribute("autocomplete","off"); input.name = id;
    input.spellcheck = !options.gql; input.rows = options.gql ? 5 : 2;
    input.value = options.examples[0][1];
  }
  const actions = el(page.recto,"div",null,"actions");
  const run = el(actions,"button",button,"primary");
  if (options.examples?.length > 1) {
    examples = el(actions,"button","Examples","small");
    examples.setAttribute("aria-haspopup","dialog");
    examples.onclick = () => {
      document.querySelector("#help-title").textContent = options.gql ? "Example traversals" : "Example questions";
      helpBody.replaceChildren();
      for (const [name,value] of options.examples) {
        const pick = el(helpBody,"button",name,"example");
        pick.disabled = group.busy;
        pick.onclick = () => {
          input.value = value; input.dispatchEvent(new Event("input"));
          dialog.close(); input.focus();
        };
      }
      dialog.showModal();
    };
  }
  const hint = el(page.recto,"p","Complete the previous plate first.","hint");
  const state = el(page.recto,"span","","sr"); state.setAttribute("role","status");
  const out = el(page.recto,"div",null,"result");
  const step = {id,group,source,selects,input,examples,run,hint,state,out,explanation,options,ready:options.enabled !== false};
  steps[id] = step; group.steps.push(step);
  const clearResult = () => { out.replaceChildren(); state.textContent = ""; };
  if (input) input.oninput = clearResult;
  for (const [,node] of selects) node.onchange = clearResult;
  if (source) source.onchange = () => {
    if (input && Object.values(sourceQuestions).includes(input.value)) input.value = sourceQuestions[source.value];
    clearResult();
  };
  paint(group);
  run.onclick = async () => {
    if (run.disabled) return;
    clearResult();
    const body = {};
    if (source) body.source = source.value;
    for (const [name,node] of selects) body[name] = node.value;
    if (input) {
      if (!options.gql && (!input.value.trim() || Array.from(input.value).length > 400)) {
        showError(out,new Error("Enter a question of 1 to 400 characters.")); input.focus(); return;
      }
      body[options.gql ? "gql" : "question"] = input.value;
    }
    group.busy = true; paint(group); options.begin?.();
    run.textContent = "Running…"; state.textContent = "Running";
    let exchanges = [];
    try {
      if (options.local) options.show(out);
      else {
        const reply = await Anatomy.api("foundry/" + id,body);
        exchanges = reply.exchanges || [];
        options.show(out,exchanges.at(-1).response.body,exchanges);
      }
      state.textContent = "Result ready";
    } catch (error) {
      exchanges = error.exchanges || exchanges;
      if (!Anatomy.hasKey()) Object.values(parts).forEach(paint);
      out.replaceChildren(); state.textContent = ""; showError(out,error);
    } finally {
      wire(out,exchanges); group.busy = false; run.textContent = button; paint(group);
    }
  };
}

function showSync(out,b) {
  const last = b.lastSynchronizationState;
  tile(out,"Schedule",[b.synchronizationStatus,b.synchronizationInterval].filter(Boolean).join(" · ") || "Not reported");
  if (!last) { el(out,"p","No completed sync reported."); return; }
  tile(out,last.endTime ? new Date(last.endTime).toLocaleString() : "End time not reported",
    `${last.itemsUpdatesProcessed ?? "?"} updated · ${last.itemsUpdatesFailed ?? "?"} failed`);
  if (last.errors?.length) details(out,"Sync errors",last.errors);
}
const gqlTwoHops = `MATCH (a:Asset)-[r]->(s:Site)-[m]->(v:Supplier)
WHERE a.name = 'Press 7'
  AND r.predicate = 'locatedAt' AND m.predicate = 'maintainedBy'
RETURN a.name AS asset, s.name AS site, v.name AS supplier
LIMIT 10`;
const gqlLocation = "MATCH (a:Asset)-[e:locatedAt]->(b:Site) RETURN a.name AS asset, e.predicate AS relationship, b.name AS site LIMIT 20";
const gqlService = "MATCH (a:Site)-[e:maintainedBy]->(b:Supplier) RETURN a.name AS site, e.predicate AS relationship, b.name AS supplier LIMIT 20";
function graphResults(out,rows,documents) {
  if (!rows.length) el(out,"p","No matching graph rows.","notice");
  for (const row of rows) {
    const list = el(out,"dl",null,"graph-row");
    for (const [k,v] of Object.entries(row).filter(([k])=>!k.startsWith("@"))) {
      const field = el(list,"div");
      el(field,"dt",k.replace(/_/g," ").replace(/([a-z])([A-Z])/g,"$1 $2"));
      el(field,"dd",typeof v === "object" ? JSON.stringify(v) : String(v));
    }
    if (row["@search.graphProvenance"]) details(out,"Row evidence",row["@search.graphProvenance"]);
  }
  if (documents.length) el(out,"h3","Sources");
  else if (rows.length) el(out,"p","No source excerpts returned.","notice");
  for (const [id,d] of documents) {
    const box = disclosure(out,d.blob_url?.split("/").at(-1) || d.uid || id);
    el(box,"p",d.snippet || "No excerpt returned.");
    if (d.blob_url) el(box,"p",d.blob_url);
  }
}

part("graph","Entity graph","planner");
card("graph","graph-ask","Question","Ask",
  "Search translates your question into GQL and follows relationships extracted from two documents. Expand a source to read the passage, or Executed GQL to see the traversal.",
  {title:"Asking the graph",guide:"planner",marks:["planner","v-plan","graph"],call:"POST /knowledgebases/{graphBase}/retrieve",
    caption:"The planner (shaded) writes GQL from the question and walks the graph index.",
    examples:[["Press 7",graphQuestion],["Meadow Service","Which site does Meadow Service maintain?"]],
    doc:["Entity graph retrieval",docs.entity],metered:true,show:(out,b,exchanges)=>{
      const source = exchanges[0].response.body;
      const index = source.azureBlobParameters.createdResources.graphIndex;
      const calls = b.activity.filter(a=>a.type === "graphSearch" && a.knowledgeSourceName === source.name &&
        a.graphSearchArguments?.graphIndexName === index && a.graphSearchArguments.gql &&
        /^(success|succeeded)$/i.test(a.graphSearchArguments.outcome));
      const ids = new Set(calls.map(a=>a.id));
      const refs = (b.references || []).filter(r=>ids.has(r.activitySource));
      graphResults(out,refs.flatMap(r=>r.sourceData?.rows || []),
        refs.filter(r=>r.sourceData?.snippet).map(r=>[r.id,r.sourceData]));
      for (const a of calls) details(out,"Executed GQL",a.graphSearchArguments.gql);
    }});
card("graph","graph-gql","GQL","Run GQL",
  "Enter a MATCH traversal ending in LIMIT 1 to 100. Search executes it directly and returns rows with their source passages.",
  {title:"Direct traversal",guide:"gql",marks:["gql","v-gql","graph"],call:"POST /indexes('{graphIndex}')/docs/search.graph",
    caption:"Your own GQL (shaded) runs on the graph index and returns rows with their evidence.",
    gql:true,examples:[["Press 7 to supplier",gqlTwoHops],["Asset locations",gqlLocation],["Site suppliers",gqlService]],
    doc:["Entity graph API",docs.entity],show:(out,b)=>graphResults(out,b.value,Object.entries(b["@search.graphProvenanceDocuments"] || {}))});
card("graph","graph-schema","Ontology","Read ontology",
  "Inspect the actual ontology used to extract entities and relationships from the asset register and service agreement.",
  {title:"The extraction ontology",guide:"ingestion",marks:["onto","v-onto"],call:"GET /knowledgesources/{source}",
    caption:"The JSON-LD ontology (shaded) names the classes and predicates extraction may write.",
    show:(out,b)=>{
      const config = b.azureBlobParameters.graphExtraction, value = config.ontology?.value;
      if (!value) { details(out,"Extraction configuration",config); return; }
      const schema = typeof value === "string" ? JSON.parse(value) : value;
      for (const [type,label] of [["owl:Class","Classes"],["owl:ObjectProperty","Relationships"]]) {
        const terms = (schema["@graph"] || []).filter(t=>t["@type"] === type).map(t=>t["@id"]);
        if (terms.length) tile(out,label,terms.join(" · "));
      }
      details(out,"Ontology JSON-LD",schema);
    }});
card("graph","graph-status","Sync","Check sync",
  "Read the last graph extraction run. Query the graph to verify the extracted relationships.",
  {title:"The extraction run",guide:"sync",marks:["extract","v-reg","v-sa","v-index"],call:"GET /knowledgesources/{source}/status",
    caption:"Extraction (shaded) reads both documents and writes the graph index.",show:showSync});

part("knowledge","Knowledge base","knowledge");
card("knowledge","retrieve","Question","Ask",
  "Pick one source to query it exclusively, or let Search choose. OneLake answers from indexed text. Fabric reads current data and needs an active capacity. Evidence and activity come from the same response.",
  {title:"Retrieval",marks:["caller","v-ask","kb","v-docs","v-live"],call:"POST /knowledgebases/{kb}/retrieve",
    caption:"The knowledge base (shaded) plans, then reads indexed documents, live Fabric data, or both.",
    examples:[["Starter document",documentQuestion]],sources:[...sources,["all","Let Search choose"]],metered:true,
    doc:["Knowledge base retrieval",docs.retrieve],show:(out,b)=>{
      const answer = b.response.map(r=>answerParts(r.content)).filter(Boolean).join("\n\n");
      el(out,"p",answer || "No answer text returned.","answer");
      if (!b.references.length) el(out,"p","No source evidence returned.","notice");
      else {
        const refs = disclosure(out,`Evidence (${b.references.length})`);
        for (const r of b.references) {
          const d = r.sourceData;
          const box = disclosure(refs,`[${r.id}] ${d?.doc_url?.split("/").at(-1) || r.type}`);
          el(box,"p",`Activity ${r.activitySource ?? "not reported"} · ${r.type}`);
          if (r.citationUrl) el(box,"p",r.citationUrl);
          el(box,"pre",d?.snippet || JSON.stringify(d ?? r,null,2));
        }
      }
      const activity = disclosure(out,`Activity (${b.activity.length})`);
      for (const a of b.activity) tile(activity,`${a.id}: ${a.type}`,
        [a.knowledgeSourceName,a.model?.modelName,a.elapsedMs != null ? `${a.elapsedMs} ms` : ""].filter(Boolean).join(" · "));
    }});
const effortRuns = [];
const activityTokens = a => (a.inputTokens || 0) + (a.outputTokens || 0) + (a.reasoningTokens || 0);
card("knowledge","effort","Reasoning effort","Retrieve",
  "Send one question at each effort level and compare the activity. Minimal searches the source directly; low and medium add a planning model; auto lets Search choose.",
  {title:"Reasoning effort",guide:"effort",marks:["planner","kb","v-docs","onelake"],
    call:"POST /knowledgebases/{kb}/retrieve · retrievalReasoningEffort, outputMode",
    caption:"The planner (shaded) runs only above minimal; it adds model calls, tokens and time before the sources are searched.",
    examples:[["Starter document",documentQuestion]],metered:true,doc:["Retrieval reasoning effort",docs.effort],
    selects:[["effort","Reasoning effort",[["minimal","Minimal: no planning model"],["low","Low: one planning pass"],
      ["medium","Medium: may iterate once"],["auto","Auto: Search chooses (preview)"]]],
      ["output","Output mode",[["extractiveData","Extractive data"],["answerSynthesis","Answer synthesis"]]]],
    show:(out,b,exchanges)=>{
      const request = exchanges.at(-1).request.body, activity = b.activity || [];
      const question = request.intents?.[0]?.search || "";
      effortRuns.push({question,effort:request.retrievalReasoningEffort.kind,output:request.outputMode,
        activities:activity.length,models:activity.filter(a=>/^model|agenticReasoning/.test(a.type)).length,
        tokens:activity.reduce((sum,a)=>sum + activityTokens(a),0),ms:activity.reduce((sum,a)=>sum + (a.elapsedMs || 0),0),
        references:(b.references || []).length});
      const runs = effortRuns.filter(r=>r.question === question).slice(-8);
      el(out,"h3",runs.length > 1 ? `Compared runs (${runs.length})` : "This run");
      const table = el(out,"table"), head = el(el(table,"thead"),"tr"), rows = el(table,"tbody");
      for (const name of ["Effort","Output","Activities","Model steps","Tokens","Activity ms","References"]) el(head,"th",name);
      for (const r of runs) {
        const tr = el(rows,"tr");
        for (const value of [r.effort,r.output,r.activities,r.models,r.tokens,r.ms,r.references]) el(tr,"td",String(value));
      }
      el(out,"h3",`Activity (${activity.length})`);
      for (const a of activity) tile(out,`${a.id}: ${a.type}`,[a.knowledgeSourceName,a.model?.modelName,
        activityTokens(a) ? `${activityTokens(a)} tokens` : "",a.count != null ? `${a.count} hits` : "",
        a.retrievalReasoningEffort?.kind ? `billed as ${a.retrievalReasoningEffort.kind}` : "",
        a.elapsedMs != null ? `${a.elapsedMs} ms` : ""].filter(Boolean).join(" · "));
      const text = (b.response || []).map(r=>answerParts(r.content)).filter(Boolean).join("\n\n");
      if (request.outputMode === "answerSynthesis") el(out,"p",text || "No answer text returned.","answer");
      else details(out,"Extractive grounding (response text)",(() => { try { return JSON.parse(text); } catch { return text; } })());
    }});
const streamDetail = item => {
  const d = item.data && typeof item.data === "object" ? item.data : {};
  switch (item.event) {
    case "retrieval.started": return [d.outputMode,d.reasoningEffort?.kind && "effort " + d.reasoningEffort.kind].filter(Boolean).join(" · ");
    case "activity.started": return [`activity ${d.id}`,d.type,d.knowledgeSourceName].filter(v => v != null).join(" · ");
    case "activity.completed": return [`activity ${d.id}`,d.type,d.count != null ? `${d.count} hits` : "",
      activityTokens(d) ? `${activityTokens(d)} tokens` : "",d.elapsedMs != null ? `${d.elapsedMs} ms` : ""].filter(Boolean).join(" · ");
    case "references.completed": return `${Array.isArray(item.data) ? item.data.length : 0} references`;
    case "response.completed": return `statusCode ${d.statusCode}`;
    case "error": return d.error?.message || "Retrieval failed after the stream opened.";
    default: return "";
  }
};
card("knowledge","stream","Streaming","Stream",
  "Ask for the same retrieve as server-sent events. Search reports each activity as it starts and completes, then the references and the complete response; it streams progress, not answer tokens.",
  {title:"Streaming retrieval",guide:"stream",marks:["caller","v-ask","kb"],
    call:"POST /knowledgebases/{kb}/retrieve · Accept: text/event-stream",
    caption:"The caller (shaded) receives retrieval progress as server-sent events on the same request.",
    examples:[["Starter document",documentQuestion]],metered:true,doc:["Stream retrieve results",docs.stream],
    show:(out,events,exchanges)=>{
      const received = Array.isArray(events) ? events : [], meta = exchanges.at(-1).response, final = received.at(-1);
      tile(out,"Terminal event",final ? [final.event,final.data?.statusCode].filter(v => v != null).join(" · ") : "None: the stream is incomplete");
      el(out,"p",[`${received.length} events`,meta.heartbeats ? `${meta.heartbeats} heartbeats` : "",
        meta.ms != null ? `${meta.ms} ms` : ""].filter(Boolean).join(" · "));
      const table = el(out,"table"), head = el(el(table,"thead"),"tr"), rows = el(table,"tbody");
      for (const name of ["#","Event","Detail"]) el(head,"th",name);
      received.forEach((item,i) => {
        const tr = el(rows,"tr");
        el(tr,"td",String(i + 1)); el(el(tr,"td"),"code",item.event); el(tr,"td",streamDetail(item));
      });
      const references = final?.event === "response.completed" ? final.data?.response?.references || [] : [];
      if (!references.length) return;
      const refs = disclosure(out,`References (${references.length})`);
      for (const r of references) {
        const box = disclosure(refs,`[${r.id}] ${r.sourceData?.doc_url?.split("/").at(-1) || r.type}`);
        el(box,"p",`Activity ${r.activitySource ?? "not reported"} · ${r.type}${r.rerankerScore != null ? ` · reranker ${r.rerankerScore}` : ""}`);
        if (r.citationUrl) { el(box,"p","Citation URL: GET it with the same Search token to read the cited document."); el(box,"pre",r.citationUrl); }
        el(box,"pre",r.sourceData?.snippet || JSON.stringify(r.sourceData ?? r,null,2));
      }
    }});
card("knowledge","base","Configuration","Read configuration",
  "Inspect the deployed knowledge base, its planner and its source-routing instructions.",
  {title:"The knowledge base",marks:["kb","planner"],call:"GET /knowledgebases/{kb}",
    caption:"Its planner (shaded) reads the routing instructions before it chooses sources.",show:(out,b)=>{
    tile(out,b.name,b.knowledgeSources.map(s=>s.name).join(" + "));
    tile(out,"Planner",[(b.models || []).map(m=>m.azureOpenAIParameters?.modelName || m.kind).join(", "),
      b.retrievalReasoningEffort?.kind,b.outputMode].filter(Boolean).join(" · "));
    if (b.retrievalInstructions) details(out,"Routing instructions",b.retrievalInstructions);
  }});
card("knowledge","source","Sources","Inspect source",
  "Inspect the indexed OneLake source or the live Fabric ontology binding.",
  {title:"Two sources",marks:["onelake","fabric"],call:"GET /knowledgesources/{source}",
    caption:"An indexed OneLake source and a live Fabric ontology source (shaded).",sources,show:(out,b)=>{
    tile(out,b.name,b.kind);
    if (b.kind === "indexedOneLake") tile(out,"Index",b.indexedOneLakeParameters.createdResources?.index || "Not reported");
    else details(out,"Fabric binding",b.fabricOntologyParameters);
  }});
card("knowledge","status","Sync","Check sync",
  "Read the document indexer's last synchronization, not the timestamp of a live Fabric query.",
  {title:"Document synchronization",marks:["files","v-index","onelake"],call:"GET /knowledgesources/{source}/status",
    caption:"The indexer (shaded) carries OneLake files into the document index on a schedule.",show:showSync});

part("mcp","MCP","mcp");
card("mcp","initialize","1. Initialize","Send initialize",
  "Negotiate the MCP version and capabilities. Open Request & response to see the JSON-RPC exchange.",
  {title:"Initialize",marks:["s1"],call:"POST /knowledgebases/{kb}/mcp · initialize",
    caption:"Step i (shaded): the client proposes a protocol version; the endpoint answers with its capabilities.",
    begin:()=>["initialized","tools","ask"].forEach(id=>enable(id,false,true)),show:(out,b)=>{
    const r = b.result; tile(out,r.serverInfo.name,`MCP ${r.protocolVersion}`);
    details(out,"Capabilities",r.capabilities); enable("initialized",true);
  }});
card("mcp","initialized","2. Notify","Send notification",
  "notifications/initialized has no JSON-RPC id. The server acknowledges it with HTTP 202 and no body.",
  {title:"Acknowledge",marks:["s2"],call:"notifications/initialized",
    caption:"Step ii (shaded): a notification without an id, acknowledged by HTTP 202 and no body.",
    enabled:false,show:out=>{
    tile(out,"HTTP 202","No response body"); enable("initialized",false); enable("tools",true);
  }});
card("mcp","tools","3. Tools","List tools",
  "tools/list returns the tools and input schemas advertised by this knowledge base.",
  {title:"Discover tools",marks:["s3"],call:"tools/list",
    caption:"Step iii (shaded): the endpoint lists knowledge_base_retrieve and its input schema.",
    enabled:false,begin:()=>enable("ask",false,true),show:(out,b)=>{
    for (const t of b.result.tools) details(out,t.name,{description:t.description,inputSchema:t.inputSchema});
    enable("ask",true);
  }});
card("mcp","ask","4. Call","Call tool",
  "Call knowledge_base_retrieve with one unchanged question in query_variants. Unlike REST, this tool does not accept a source selector.",
  {title:"Call the tool",marks:["s4"],call:"tools/call · knowledge_base_retrieve",
    caption:"Step iv (shaded): one unchanged question in query_variants; text content returns.",
    enabled:false,metered:true,examples:[["Indexed document",documentQuestion],["Live ontology",liveQuestion]],
    show:(out,b)=>el(out,"p",answerParts(b.result.content),"answer")});

const notes = {
  register: ["Asset register","Press 7 operates at Harbor Mill."],
  contract: ["Service agreement","Meadow Service maintains the equipment at Harbor Mill."],
  shift: ["Shift note","Press 7 was inspected during the night shift."],
  receiving: ["Receiving note","Replacement belts arrive at the east loading dock."]
};
function showNote(out,id) {
  const [name,text]=notes[id];
  tile(out,name,text);
}
part("ignite","Previews","ignite");
card("ignite","topic","Topic graph (local)","Show topics",
  "Sample one mill note per theme. The groups are prepared locally; no Azure query runs. A deployed topic graph can sample across themes in a vector index.",
  {title:"Topic graph",marks:["ops","contracts","logistics"],local:true,doc:["Topic graph retrieval",docs.topic],
    caption:"Notes grouped by theme (shaded); one note is sampled from each.",show:out=>{
    const groups=[["Operations",["register","shift"]],["Maintenance contracts",["contract"]],["Logistics",["receiving"]]];
    for (const [topic,ids] of groups) {el(out,"h3",`${topic} / ${ids.length} ${ids.length===1?"note":"notes"}`);showNote(out,ids[0]);}
    details(out,"Example request (not sent)",{
      method:"POST",path:"/knowledgebases/<topic-kb>/retrieve?api-version=2026-11-01-preview",
      body:{intents:[{type:"semantic",search:"What themes recur across the mill notes?"}],
        retrievalReasoningEffort:{kind:"minimal"},outputMode:"extractiveData",includeActivity:true,
        knowledgeSourceParams:[{kind:"searchIndex",knowledgeSourceName:"<topic-enabled-source>",
          includeReferences:true,includeReferenceSourceData:true,
          topicGraph:{kind:"diverse",diversityFactor:0.1,minDiversityPoolSize:1000}}]}
    });
  }});
card("ignite","retriever","Retriever 1","Search",
  "Run agentic search directly on the document index. Availability depends on the Azure service and region.",
  {title:"Retriever 1",marks:["lens","index","v-agentic"],call:"POST /indexes/{index}/docs/search",
    caption:"Agentic search (shaded) runs directly on the document index.",
    examples:[["Starter document",documentQuestion]],metered:true,doc:["Microsoft Retriever 1",docs.retriever],show:(out,b)=>{
    const diag=b["@search.debug"] || b["@search.debugInfo"] || b["@search.debugInfo.agentic"];
    el(out,"h3",`${b.value.length} document results`);
    if (diag) details(out,"Planner diagnostics",diag);
    for (const row of b.value) tile(out,row.doc_url || row.uid,row.snippet);
  }});

book.toc(document.querySelector("#toc"));
book.start();
Anatomy.target("foundry").then(target=>{configured = !!target; Object.values(parts).forEach(paint);});
