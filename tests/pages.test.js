"use strict";
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function runtime({staticOnly = true, storedMode = "real"} = {}) {
  const nodes = [], events = {}, writes = [], requests = [];
  const node = tag => {
    const element = {tag,options:[],children:[],append(...children) { this.children.push(...children); },
      setAttribute() {},add(option) { this.options.push(option); },querySelector() { return null; }};
    nodes.push(element);
    return element;
  };
  const mast = node("header"), origin = "https://example.github.io";
  const document = {
    documentElement:{dataset:{mode:staticOnly ? "mock-only" : ""}},
    querySelector(selector) {
      if (selector === ".mast") return mast;
      if (selector === ".brand") return {href:origin + "/iq-anatomy/"};
      return null;
    },
    querySelectorAll() { return []; },
    createElement:node,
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
    location:{origin,href:origin + "/iq-anatomy/workiq/",pathname:"/iq-anatomy/workiq/",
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
    requests,writes,events,context};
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

test("all chapter API plates return authored mocks without transport", async () => {
  const app = runtime();
  const question = "Which assets are in Maintenance, and at which site?";
  const underwriting = "Can Caldova insure a coastal warehouse storing new sealed lithium-ion batteries, and which approvals are required?";
  for (const action of ["token","initialize","tools","entities","rules","ask","sql"])
    await app.api.api("fabric/" + action,{ontology:"caldova-assets",question});
  for (const action of ["graph-schema","graph-status","graph-gql","graph-ask","base","source","status",
    "retrieve","initialize","initialized","tools","ask","retriever"])
    await app.api.api("foundry/" + action,{question:"Where is Press 7, and who maintains that site?",
      source:"documents",gql:"MATCH (a:Asset)-[e:locatedAt]->(b:Site) RETURN a.name AS asset, e.predicate AS relationship, b.name AS site LIMIT 20"});
  for (const action of ["challenge","token","initialize","tools","discover","plugin-query","retrieve",
    "ask","agents","paths","fetch","call"])
    await app.api.api("workiq/" + action,{text:action === "fetch" ? "/me" : underwriting,
      strategy:"grounding",tool:"get_schema",arguments:{}});
  const reply = await app.api.api("workiq/plugin-query",{text:underwriting});
  assert.match(JSON.stringify(reply.knowledge),/Senior Property Underwriter/);
  assert.match(JSON.stringify(reply.knowledge),/conditional referral/);
  assert.equal(reply.reference.knowledgeBaseName,"caldova-underwriting");
  assert.equal(app.requests.length,0);
  await assert.rejects(app.api.api("workiq/delete_entity"),/read-only/);
  await assert.rejects(app.api.api("unknown/action"),/Unknown mock chapter/);
  const unmatched = await app.api.api("workiq/plugin-query",{text:"Does Caldova cover my pet?"});
  assert.equal(unmatched.knowledge.references.length,0);
  assert.equal(app.requests.length,0);
});

test("static cross-chapter navigation retains the repository prefix and hash", () => {
  const app = runtime();
  const link = {href:"https://example.github.io/iq-anatomy/foundry/#graph",dataset:{}};
  let prevented = false;
  app.events.click({target:{closest:()=>link},preventDefault() { prevented = true; }});
  assert.equal(prevented,true);
  assert.equal(app.context.location.href,link.href);
});

test("local Real and Mock modes preserve their distinct transports", async () => {
  const real = runtime({staticOnly:false});
  assert.equal(real.api.isMock(),false);
  assert.deepEqual(real.select.options.map(o=>o.value),["real","mock"]);
  assert.equal((await real.api.api("config")).workiq.account,"real-user");
  assert.equal(real.requests[0].options.headers["X-Explorer-Key"],"local-launcher-key");
  assert.equal(real.select.disabled,false);
  const mock = runtime({staticOnly:false,storedMode:"mock"});
  assert.equal((await mock.api.api("config")).workiq.account,"carlos@caldova.example");
  assert.equal(mock.requests.length,0);
});
