"use strict";
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function runtime({staticOnly = true, storedMode = "real", edition = "classic", chapter = "workiq"} = {}) {
  const nodes = [], events = {}, writes = [], requests = [];
  const node = tag => {
    const element = {tag,attrs:{},options:[],children:[],append(...children) { this.children.push(...children); },
      setAttribute(name,value) { this.attrs[name] = String(value); },
      add(option) { this.options.push(option); if (this.options.length === 1) this.value = option.value; },
      replaceChildren(...children) {
        this.children = children;
        if (tag === "select") { this.options = children; this.value = children[0]?.value || ""; }
      },querySelector() { return null; }};
    nodes.push(element);
    return element;
  };
  const mast = node("header"), origin = "https://example.github.io";
  const home = origin + "/iq-anatomy/" + (edition === "modern" ? "modern/" : "");
  const editionLink = new URL(origin + "/iq-anatomy/" + (edition === "classic" ? "modern/" : "") + chapter + "/");
  const document = {
    documentElement:{dataset:{mode:staticOnly ? "mock-only" : "",edition,chapter}},
    body:node("body"),
    getElementById(id) { return nodes.find(n=>n.attrs.id === id); },
    querySelector(selector) {
      if (selector === ".mast") return mast;
      if (selector === ".brand") return {href:home};
      if (selector === ".edition-link") return editionLink;
      return null;
    },
    querySelectorAll() { return []; },
    createElement:node,
    createElementNS:(namespace,tag)=>node(tag),
    addEventListener(name, handler) { events[name] = handler; },
  };
  const storage = {
    getItem(key) {
      if (staticOnly) throw new Error("Static book must not read stored credentials or mode.");
      return key === "iq-anatomy-mode" ? storedMode : "local-launcher-key";
    },
    setItem(key, value) { writes.push([key,value]); },
    removeItem() {},
  };
  const context = vm.createContext({
    document,localStorage:storage,sessionStorage:storage,URL,structuredClone,
    Option:function(text,value) { this.text = text; this.value = value; },
    location:{origin,href:home + chapter + "/",pathname:new URL(home).pathname + chapter + "/",
      search:"",hash:staticOnly ? "#" + "x".repeat(43) : "",reload() {}},
    history:{replaceState() { throw new Error("Static book must not consume a launcher fragment."); }},
    window:{addEventListener() {}},addEventListener() {},matchMedia:()=>({matches:true}),
    fetch:async (url, options) => {
      requests.push({url,options});
      if (staticOnly || storedMode === "mock") throw new Error("Mock must not use fetch.");
      return {ok:true,status:200,json:async()=>({workiq:{account:"real-user"}})};
    },
  });
  for (const name of ["mock.js","series.js"])
    vm.runInContext(readFileSync(path.join(__dirname,"..","web",name),"utf8"),context,{filename:name});
  return {api:vm.runInContext("Anatomy",context),select:nodes.find(n=>n.tag === "select"),
    requests,writes,events,context,editionLink,home,node};
}

test("static mode ignores live preferences and keys, with no Real option", async () => {
  const app = runtime();
  assert.equal(app.api.isMock(),true);
  assert.equal(app.api.hasKey(),false);
  assert.equal(app.api.canRun(),true);
  assert.deepEqual(app.select.options.map(o=>o.value),["mock"]);
  assert.equal(app.select.disabled,true);
  assert.equal((await app.api.target("workiq")).account,"carlos@caldova.example");
  assert.equal(app.requests.length,0);
  assert.equal(app.writes.length,0);
});

for (const edition of ["classic","modern"]) test(`${edition} chapter API plates return authored mocks without transport`, async () => {
  const app = runtime({edition});
  const question = "Which assets are in Maintenance, and at which site?";
  const underwriting = "Can Caldova insure a coastal warehouse storing new sealed lithium-ion batteries, and which approvals are required?";
  for (const action of ["token","discover","initialize","tools","entities","rules","ask","sql"])
    await app.api.api("fabric/" + action,{ontology:"caldova-assets",question});
  const graph = await app.api.api("fabric/graph",{ontology:"caldova-assets",
    gql:"MATCH (a:Asset)-[:LocatedAt]->(s:Site) RETURN a.AssetName AS asset, s.SiteName AS site LIMIT 20"});
  assert.equal(graph.exchanges[0].response.body.result.kind,"TABLE");
  await assert.rejects(app.api.api("fabric/graph",{ontology:"caldova-assets",gql:"MATCH (n) DETACH DELETE n LIMIT 1"}),/read-only/);
  for (const effort of ["minimal","low","medium","auto"]) {
    const run = await app.api.api("foundry/effort",{question:"According to starter.txt, what are the names of the two demo tables?",
      effort,output:"extractiveData"});
    const sent = run.exchanges[0].request.body, activity = run.exchanges[0].response.body.activity;
    assert.deepEqual(sent.retrievalReasoningEffort,{kind:effort});
    assert.ok(sent.intents && !sent.messages);
    assert.equal(activity.some(a=>a.type === "modelQueryPlanning"),effort !== "minimal");
  }
  const streamed = await app.api.api("foundry/stream",{question:"According to starter.txt, what are the names of the two demo tables?"});
  const events = streamed.exchanges[0].response.body;
  assert.equal(streamed.exchanges[0].request.headers.Accept,"text/event-stream");
  assert.equal(events.at(-1).event,"response.completed");
  assert.match(events.at(-1).data.response.references[0].citationUrl,/\/docs\//);
  for (const action of ["graph-schema","graph-status","graph-gql","graph-ask","base","source","status",
    "retrieve","initialize","initialized","tools","ask","retriever"])
    await app.api.api("foundry/" + action,{question:"Where is Press 7, and who maintains that site?",
      source:"documents",gql:"MATCH (a:Asset)-[e:locatedAt]->(b:Site) RETURN a.name AS asset, e.predicate AS relationship, b.name AS site LIMIT 20"});
  for (const action of ["challenge","token","initialize","tools","discover","skill","plugin-query","retrieve",
    "ask","agents","paths","fetch","call","a2a"])
    await app.api.api("workiq/" + action,{text:action === "fetch" ? "/me" : underwriting,
      strategy:"grounding",tool:"get_schema",arguments:{}});
  const inspected = await app.api.api("workiq/untrusted",{text:"/me/messages?$top=3",query:"Summarize my requests."});
  const meta = inspected.exchanges.at(-1).response.body.result._meta["workiq/contentSanitization"];
  assert.equal(meta.tool,"fetch");
  const reply = await app.api.api("workiq/plugin-query",{text:underwriting});
  assert.match(JSON.stringify(reply.knowledge),/Senior Property Underwriter/);
  assert.match(JSON.stringify(reply.knowledge),/conditional referral/);
  assert.equal(reply.reference.knowledgeBaseName,"caldova-underwriting");
  assert.equal(app.requests.length,0);
  await assert.rejects(app.api.api("workiq/delete_entity"),/read-only/);
  await assert.rejects(app.api.api("unknown/action"),/Unknown mock chapter/);
  const unmatched = await app.api.api("workiq/plugin-query",{text:"Does Caldova cover my pet?"});
  assert.equal(unmatched.knowledge.references.length,0);
  const found = await app.api.api("workiq/discover",{text:underwriting});
  assert.equal(found.skills[0].url,undefined);
  const pkg = await app.api.api("workiq/skill",{text:underwriting,skill:found.skills[0].identifier});
  assert.equal(pkg.artifact.contentType,"application/zip");
  assert.match(pkg.artifact.files[0].text,/conditional referral/);
  await assert.rejects(app.api.api("workiq/skill",{text:underwriting,skill:"urn:other"}),/mock skill/);
  assert.equal(app.requests.length,0);
});

for (const edition of ["classic","modern"]) for (const chapter of ["workiq","plugins"])
test(`${edition} ${chapter} cross-chapter and edition links retain chapter and hash`, () => {
  const app = runtime({edition,chapter});
  const link = {href:app.home + "foundry/#graph",dataset:{}};
  let prevented = false;
  app.events.click({target:{closest:()=>link},preventDefault() { prevented = true; }});
  assert.equal(prevented,true);
  assert.equal(app.context.location.href,link.href);
  app.context.location.hash = "#plugin-query";
  app.editionLink.onclick();
  assert.equal(app.editionLink.hash,"#plugin-query");
  assert.equal(app.editionLink.pathname,
    "/iq-anatomy/" + (edition === "classic" ? "modern/" : "") + chapter + "/");
});

function descendants(node) {
  return [node,...node.children.flatMap(child=>typeof child === "object" ? descendants(child) : [])];
}

test("modern diagrams preserve every authored structure, edge, highlight and sequence", () => {
  for (const chapter of ["fabric","foundry","workiq","plugins","webiq"]) {
    const source = readFileSync(path.join(__dirname,"..","web",(chapter === "plugins" ? "workiq" : chapter) + ".js"),"utf8");
    const drawings = edition => {
      const app = runtime({edition,chapter});
      const stopped = new Error("Diagram specifications loaded.");
      app.context.stopRendering = () => { throw stopped; };
      vm.runInContext("Book.create = stopRendering",app.context);
      assert.throws(()=>vm.runInContext(source,app.context,{filename:chapter + ".js"}),error=>error === stopped);
      const specs = chapter === "foundry" ? "Object.values(figures)" :
        chapter === "plugins" ? "[pluginAnatomy,...steps.map(s=>s.anatomy)]" :
        "[anatomy,...steps.map(s=>s.anatomy || anatomy)]";
      return vm.runInContext(
        `(${specs})
        .map(spec=>Plate.draw(spec,[...spec.parts,...(spec.vessels || []),...(spec.messages || [])].map(p=>p.id)))`,
        app.context);
    };
    const classic = drawings("classic"), modern = drawings("modern");
    assert.equal(modern.length,classic.length);
    modern.forEach((root,i) => {
      const current = descendants(root), original = descendants(classic[i]);
      assert.equal(root.attrs.class,"plate-art modern-plate");
      assert.equal(root.attrs.viewBox,classic[i].attrs.viewBox);
      assert.equal(root.attrs["aria-label"].replace("Highlighted:","Shaded:"),classic[i].attrs["aria-label"]);
      const count = (nodes,cls)=>nodes.filter(n=>n.attrs.class === cls).length;
      for (const cls of ["marked","duct","wall","wire"]) assert.equal(count(current,cls),count(original,cls));
      assert.equal(count(current,"modern-edge"),count(original,"strand"));
      assert.equal(count(current,"modern-vertex"),count(original,"vertex") + count(original,"cell"));
      assert.equal(count(current,"modern-lifeline"),original.filter(n=>n.tag === "rect" && n.attrs.class === "tint").length);
      assert.equal(count(current,"body"),0);
      for (const node of current) {
        for (const value of Object.values(node.attrs)) assert.doesNotMatch(value,/NaN|Infinity|undefined/);
        if (node.tag === "rect") {
          assert.ok(Number(node.attrs.width) > 0);
          assert.ok(Number(node.attrs.height) > 0);
        }
      }
    });
  }
});

for (const edition of ["classic","modern"]) test(`${edition} chapter pages run every new demo in mock mode`, async () => {
  const chapters = {
    fabric:{script:"fabric.js",title:"Fabric IQ",expected:{discover:/is the endpoint this chapter connects to/}},
    foundry:{script:"foundry.js",title:"Foundry IQ",expected:{stream:/response\.completed · 200[\s\S]*Citation URL/}},
    workiq:{script:"workiq.js",title:"Work IQ",expected:{tools:/read-only/,providers:/microsoft-iq/,
      retrieve:/relevance [\d.]+[\s\S]*Senior Property Underwriter/,
      untrusted:/Transform/,a2a:/JSONRPC · A2A 1\.0/}},
    plugins:{script:"workiq.js",title:"Business Plugins",expected:{structure:/Coastal warehouses/,discover:/Entry anatomy/,
      "iq-retrieve":/Lexical match/,skills:/Senior Property Underwriter and Risk Engineering/,"plugin-query":/conditional referral/}},
    webiq:{script:"webiq.js",title:"Web IQ",expected:{challenge:/HTTP 401/,web:/battery-safety\.example/,news:/Harbor News/,
      auto:/structured\/weather/,scope:/filtered out/,definitions:/caldova-underwriting-sources/,mcp:/3 tools/,
      "mcp-call":/flood-guidance\.example/}},
  };
  for (const [chapter,{script,title,expected}] of Object.entries(chapters)) {
    const app = runtime({edition,chapter}), pages = [];
    const nodes = Object.fromEntries(["book","page-opening","toc","status","account","specimen","help","help-content","help-title","ontology"]
      .map(id=>["#" + id,app.node("div")]));
    nodes["#ontology"].closest = () => app.node("div");
    const query = app.context.document.querySelector;
    app.context.document.querySelector = selector=>nodes[selector] || query(selector);
    app.context.chapterBook = {
      add(data) {
        const page = {...data,verso:app.node("div"),recto:app.node("div"),figure:pages.length + 1};
        pages.push(page); return page;
      },toc() {},start() {},open() {},
    };
    vm.runInContext("Book.create = () => chapterBook",app.context);
    vm.runInContext(readFileSync(path.join(__dirname,"..","web",script),"utf8"),app.context);
    await new Promise(setImmediate);
    const ids = pages.map(p=>p.id);
    assert.equal(pages[0].title,title);
    assert.deepEqual(ids.slice(1).filter(id=>id in expected),Object.keys(expected).filter(id=>ids.includes(id)));
    for (const id of Object.keys(expected)) assert.ok(ids.includes(id),`${chapter} lacks ${id}`);
    if (chapter === "workiq") for (const id of ["structure","discover","skills","plugin-query"]) assert.ok(!ids.includes(id));
    for (const [id,pattern] of Object.entries(expected)) {
      // Fabric, Work IQ and Web IQ plates run through views/execute; Foundry cards run their own button handler.
      const result = await vm.runInContext(`(async () => {
        const id = ${JSON.stringify(id)}, paged = typeof views !== "undefined";
        const view = paged ? views.find(v=>v.step.id === id) : steps[id];
        if (view.run.disabled) throw new Error("Action unavailable: " + id);
        if (paged) await execute(view); else await view.run.onclick();
        const all = node => [node,...(node.children || []).flatMap(all)];
        return {html:all(view.out).map(n=>[n.innerHTML,n.textContent].filter(Boolean).join("\\n")).join("\\n"),
          errors:all(view.out).filter(n=>n.className === "error").map(n=>n.textContent)};
      })()`,app.context);
      assert.equal(result.errors.length,0,`${chapter}/${id}: ${result.errors.join("\n")}`);
      assert.match(result.html,pattern,`${chapter}/${id}`);
    }
    assert.equal(app.requests.length,0);
  }
});

for (const edition of ["classic","modern"]) test(`${edition} local Real and Mock modes preserve their distinct transports`, async () => {
  const real = runtime({staticOnly:false,edition});
  assert.equal(real.api.isMock(),false);
  assert.deepEqual(real.select.options.map(o=>o.value),["real","mock"]);
  assert.equal((await real.api.api("config")).workiq.account,"real-user");
  assert.equal(real.requests[0].options.headers["X-Explorer-Key"],"local-launcher-key");
  assert.equal(real.select.disabled,false);
  const mock = runtime({staticOnly:false,storedMode:"mock",edition});
  assert.equal((await mock.api.api("config")).workiq.account,"carlos@caldova.example");
  assert.equal(mock.requests.length,0);
});
