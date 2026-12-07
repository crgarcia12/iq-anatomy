"use strict";
// Authored local fixtures, not captured service responses. This module never uses transport.
const AnatomyMock = (() => {
  const tenant = "00000000-0000-4000-8000-000000000001";
  const user = "carlos@caldova.example";
  const search = "https://caldova-demo.search.windows.net";
  const endpoint = "https://workiq.svc.cloud.microsoft/mcp";
  const fabricEndpoint = "https://api.fabric.microsoft.com/v1/mcp/dataPlane/workspaces/" +
    tenant + "/items/00000000-0000-4000-8000-000000000002/ontologyEndpoint";
  const version = "?api-version=2026-11-01-preview";
  const protocol = "2025-03-26";
  const documentQuestion = "According to starter.txt, what are the names of the two demo tables?";
  const assetQuestion = "Which assets are in Maintenance, and at which site?";
  const underwritingQuestion = "Can Caldova insure a coastal warehouse storing new sealed lithium-ion batteries, and which approvals are required?";
  const underwritingPolicies = {
    "UW-001":{title:"Caldova Commercial Property Underwriting Appetite",file:"commercial-property-appetite",
      content:"A coastal warehouse storing new, sealed lithium-ion batteries is a conditional referral, not an automatic decline. " +
        "Senior Property Underwriter and Risk Engineering approval are required. Reinsurance Manager approval is also required " +
        "when location TIV exceeds EUR 10 million or PML exceeds EUR 5 million. Chief Underwriting Officer approval is required " +
        "above EUR 25 million TIV or for a permitted exception. Accepted flood and battery assessments and mandatory improvements " +
        "are required before binding; a referral is not bound insurance."},
    "UW-002":{title:"Caldova Coastal Flood and Storm-Surge Referrals",file:"coastal-flood-referrals",
      content:"A site within 1 kilometre of the coastline or in a mapped coastal storm-surge zone requires referral. " +
        "Obtain a site-specific coastal-flood assessment dated within the last 12 months and Risk Engineering acceptance. " +
        "A missing assessment or an outstanding mandatory flood improvement blocks flood-inclusive binding. " +
        "The broker's promise to obtain a report after inception does not remove that block."},
    "UW-004":{title:"Caldova Property Approval and Binding Authority",file:"approval-authority",
      content:"For Harbor Quay's coastal sealed-battery warehouse with TIV EUR 12 million and PML EUR 4 million, obtain " +
        "Senior Property Underwriter, Risk Engineering, and Reinsurance Manager approval. Either TIV above EUR 10 million " +
        "or PML above EUR 5 million triggers reinsurance. Chief Underwriting Officer approval is required above EUR 25 million " +
        "TIV or for a permitted policy exception. Exactly EUR 10 million TIV and EUR 5 million PML do not trigger reinsurance " +
        "by themselves. Approval to quote is not binding; brokers and agents cannot bind."},
    "UW-005":{title:"Caldova Warehouse Coverage and Deductible Rules",file:"coverage-and-deductibles",
      content:"The coastal-flood deductible is 5% of the covered flood loss, with a EUR 100,000 minimum and EUR 500,000 maximum. " +
        "A EUR 8 million covered flood loss has a EUR 400,000 deductible. A EUR 400,000 loss uses the EUR 100,000 minimum; " +
        "a EUR 12 million loss uses the EUR 500,000 cap. The percentage is not applied to TIV or premium. " +
        "Premium rates and a pricing formula are not published; refer pricing to the authorised Property Underwriter."},
    "UW-007":{title:"Caldova Coastal Warehouse Underwriting Casebook",file:"underwriting-casebook",
      content:"Harbor Quay is 400 metres from the coastline and stores new, sealed lithium-ion batteries without charging or processing. " +
        "TIV is EUR 12 million and PML EUR 4 million. It needs Senior Property Underwriter, Risk Engineering, and Reinsurance Manager approval. " +
        "Obtain the coastal-flood assessment, five-year loss history, battery inventory, accepted protection design, and completed improvements. " +
        "It cannot be bound until the evidence and approvals are complete. This is a decision walkthrough, not a binding confirmation."},
    "UW-008":{title:"Caldova Underwriting Exceptions and Audit Trail",file:"exception-governance",
      content:"Damaged or recalled batteries, unidentified mixed returns, recycling, and thermal processing are hard declines " +
        "under the warehouse product. A higher deductible or sales-manager sign-off cannot waive those restrictions. " +
        "Charging and second-life assembly require a separately assessed product. A permitted change to a policy term " +
        "requires Chief Underwriting Officer approval, without replacing other mandatory approvals. " +
        "Policies and automated answers do not demonstrate an actual approval record."}
  };
  const starter = "The two demo tables in starter.txt are Asset and Site.";
  const assets = "| Asset | Status | Site |\n|---|---|---|\n| Press 7 | Maintenance | Harbor Mill |";
  const missing = "No matching mock evidence. Choose one of the example questions.";
  const reference = {$type:"FoundryIQKnowledgeBaseReference",foundryIQService:"caldova-demo",
    knowledgeBaseName:"caldova-underwriting",apiVersion:"2026-04-01"};
  const plugin = {identifier:"urn:iq-anatomy:mock:caldova-underwriting",name:"Caldova Property Underwriting",
    summary:"Commercial property underwriting for coastal warehouses and lithium batteries: appetite, approvals, evidence, and deductibles.",
    reference,allowed:true};
  const config = {
    fabric:{"caldova-assets":{label:"Caldova assets",workspaceName:"Caldova",
      ontologyName:"Asset operations",endpoint:fabricEndpoint,questions:[assetQuestion,"Where is Press 7?"]}},
    foundry:true,workiq:{account:user,questions:[underwritingQuestion,
      "For Harbor Quay, with TIV EUR 12 million and PML EUR 4 million, who must approve the coastal battery warehouse?"],pluginKnowledge:true}
  };
  const graphSource = {name:"mill-documents",kind:"azureBlob",azureBlobParameters:{
    createdResources:{graphIndex:"mill-graph"},graphExtraction:{ontology:{value:JSON.stringify({
      "@context":{owl:"http://www.w3.org/2002/07/owl#",rdfs:"http://www.w3.org/2000/01/rdf-schema#"},
      "@graph":[...["Asset","Site","Supplier"].map(name=>({"@id":name,"@type":"owl:Class"})),
        ...["locatedAt","maintainedBy"].map(name=>({"@id":name,"@type":"owl:ObjectProperty"}))]
    })}}}};
  const documents = {register:{uid:"register",blob_url:"https://caldova.example/asset-register.txt",
    snippet:"Press 7 operates at Harbor Mill."},
    contract:{uid:"contract",blob_url:"https://caldova.example/service-agreement.txt",
      snippet:"Meadow Service maintains the equipment at Harbor Mill."}};
  const graphRow = {asset:"Press 7",site:"Harbor Mill",supplier:"Meadow Service",
    "@search.graphProvenance":[{documentId:"register",predicate:"locatedAt"},
      {documentId:"contract",predicate:"maintainedBy"}]};
  const gql = "MATCH (a:Asset)-[r]->(s:Site)-[m]->(v:Supplier)\n" +
    "WHERE a.name = 'Press 7' AND r.predicate = 'locatedAt' AND m.predicate = 'maintainedBy'\n" +
    "RETURN a.name AS asset, s.name AS site, v.name AS supplier\nLIMIT 10";
  const sourceNames = {documents:"starter-documents",ontology:"asset-ontology"};
  const sourceKinds = {documents:"indexedOneLake",ontology:"fabricOntology"};
  const sync = {synchronizationStatus:"active",synchronizationInterval:"PT1H",
    lastSynchronizationState:{endTime:"2026-01-01T12:00:00Z",itemsUpdatesProcessed:2,itemsUpdatesFailed:0,errors:[]}};
  const schema = (properties = {},required = []) => ({type:"object",properties,required});
  const string = description => ({type:"string",description});
  const tool = (name,description,inputSchema = schema(),read = true) =>
    ({name,description,inputSchema,annotations:{readOnlyHint:read,destructiveHint:!read},read});
  const workTools = [
    tool("discover","Find matching business plugins.",schema({intent:string("Capability to find"),top:{type:"integer"}},["intent"])),
    tool("retrieve","Retrieve workplace evidence.",schema({query:string("Question"),strategy:{type:"string",enum:["grounding","copilot"]}},["query","strategy"])),
    tool("ask","Read a Copilot answer.",schema({question:string("Question")},["question"])),
    tool("list_agents","List delegation targets."),
    tool("search_paths","Find entity paths.",schema({query:string("Data to find")},["query"])),
    tool("fetch","Read exact entities.",schema({entityUrls:{type:"array",items:{type:"string"}}},["entityUrls"])),
    tool("get_schema","Describe an entity schema."),
    tool("create_entity","Write tool, not called.",schema(),false)
  ];
  const fabricTools = ["list_ontology_entities","list_ontology_rules","ask_ontology"].map(name =>
    tool(name,"Read the asset ontology.",name === "ask_ontology" ? schema({request:string("Question or SQL request")},["request"]) : schema()));
  const kbTool = tool("knowledge_base_retrieve","Retrieve knowledge evidence.",
    schema({query_variants:{type:"array",items:{type:"string"},minItems:1,maxItems:3}},["query_variants"]));
  const fabricSessions = new Set();
  let workConnected = false, workCatalog = false, discovered = false;

  function exchange(url,body,response,http = 200) {
    return {request:{method:body == null ? "GET" : "POST",url,
      headers:{"Content-Type":"application/json"},...(body == null ? {} : {body})},
      response:{http,body:response}};
  }
  function rpc(url,method,params,result,id = 1) {
    return exchange(url,{jsonrpc:"2.0",id,method,...(params == null ? {} : {params})},
      {jsonrpc:"2.0",id,result});
  }
  function call(url,name,args,result) {
    return rpc(url,"tools/call",{name,arguments:args},result,3);
  }
  function hello(url,name) {
    return [rpc(url,"initialize",{protocolVersion:protocol,capabilities:{},
      clientInfo:{name:"iq-anatomy",version:"1"}},
      {protocolVersion:protocol,serverInfo:{name,version:"1"},capabilities:{tools:{}}}),
      exchange(url,{jsonrpc:"2.0",method:"notifications/initialized"},null,202)];
  }
  const text = value => ({content:[{type:"text",text:value}]});
  function underwritingEvidence(question) {
    const q = String(question || "");
    const ids = /damaged|recalled|returns|charging|second-life/i.test(q) ? ["UW-008"] :
      /premium|deductible|covered loss/i.test(q) ? ["UW-005"] :
      /assessment|before.*complete|missing.*report|survey/i.test(q) ? ["UW-002"] :
      /Harbor Quay/i.test(q) ? ["UW-007","UW-004"] :
      /coastal|warehouse|lithium|underwriting|battery/i.test(q) ? ["UW-001","UW-004"] : [];
    return ids.map(id=>({policy_id:id,...underwritingPolicies[id]}));
  }
  function answer(question) {
    if (/starter|demo tables/i.test(question)) return starter;
    if (/maintenance|assets|press 7/i.test(question)) return assets;
    const evidence = underwritingEvidence(question);
    if (evidence.length) return evidence.map(p=>`**[${p.policy_id}] ${p.title}**\n\n${p.content}`).join("\n\n");
    return missing;
  }
  function claims(audience,scope) {
    return {name:"Carlos Garcia",upn:user,preferred_username:user,tid:tenant,aud:audience,
      appid:"00000000-0000-4000-8000-000000000003",scp:scope,exp:Math.floor(Date.now()/1000)+3600};
  }
  function fabric(action,args) {
    if (!config.fabric[args.ontology]) throw new Error("Choose a mock ontology.");
    if (action === "token") return {claims:claims("https://analysis.windows.net/powerbi/api","user_impersonation"),exchanges:[]};
    const exchanges = [];
    if (action === "initialize" || !fabricSessions.has(args.ontology)) {
      exchanges.push(...hello(fabricEndpoint,"Fabric ontology")); fabricSessions.add(args.ontology);
    }
    if (action === "tools") exchanges.push(rpc(fabricEndpoint,"tools/list",null,{tools:fabricTools},2));
    else if (action === "entities") {
      const values = ["Asset","Site"].map(name=>({name,backingTable:name,keyProperties:["id"],
        description:name === "Asset" ? "Equipment in Caldova's mills." : "Operating locations.",
        properties:["id","name",...(name === "Asset" ? ["status","siteId"] : [])].map(property=>({
          name:property,dataType:"String",description:property,
          backingConfiguration:{valueColumn:{table:name,column:property}}}))}));
      exchanges.push(call(fabricEndpoint,"list_ontology_entities",{}, {structuredContent:{values}}));
    } else if (action === "rules") {
      exchanges.push(call(fabricEndpoint,"list_ontology_rules",{},
        {structuredContent:{values:[{name:"Maintenance",statement:"Assets with status Maintenance need service before production."}]}}));
    } else if (action === "ask" || action === "sql") {
      const value = answer(args.question || "") === assets ? assets : missing;
      if (action === "sql" && value === missing) throw new Error("No matching mock SQL. Choose an asset example question.");
      const sql =
        "```sql\nSELECT a.name AS asset, a.status, s.name AS site\nFROM Asset a JOIN Site s ON a.siteId = s.id\n" +
        (/\bwhere is\b/i.test(args.question) ? "WHERE a.name = 'Press 7';" : "WHERE a.status = 'Maintenance';") + "\n```";
      exchanges.push(call(fabricEndpoint,"ask_ontology",
        {request:(action === "sql" ? "queryLanguage: SQL. Return the SQL query: " : "") + args.question},
        text(action === "sql" ? sql : value)));
    } else if (action !== "initialize") throw new Error("Unknown mock Fabric action.");
    return {exchanges};
  }
  function source(which) {
    if (!(which in sourceNames)) throw new Error("Choose documents or ontology.");
    return which === "documents" ? {name:sourceNames[which],kind:sourceKinds[which],
      indexedOneLakeParameters:{createdResources:{index:"starter-index"}}} :
      {name:sourceNames[which],kind:sourceKinds[which],fabricOntologyParameters:{ontologyName:"Asset operations"}};
  }
  function retrieval(question,scope) {
    const value = answer(question);
    const which = scope === "all" ? (/starter/i.test(question) ? "documents" : "ontology") : scope;
    const matched = value !== missing &&
      (which === "documents" ? value === starter : value === assets);
    return {response:[{role:"assistant",...text(matched ? value : missing)}],
      references:matched ? [{id:"0",type:sourceKinds[which],activitySource:1,
        sourceData:{doc_url:"https://caldova.example/starter.txt",snippet:value}}] : [],
      activity:[{id:1,type:matched ? "search" : "noResults",knowledgeSourceName:sourceNames[which],elapsedMs:8}]};
  }
  function foundry(action,args) {
    const url = path => search + path + version;
    const base = "/knowledgebases/mill-knowledge";
    const graphPath = "/knowledgesources/" + graphSource.name;
    let exchanges;
    if (action === "graph-schema") exchanges = [exchange(url(graphPath),null,graphSource)];
    else if (action === "graph-status") exchanges = [exchange(url(graphPath+"/status"),null,sync)];
    else if (action === "graph-gql") {
      if (typeof args.gql !== "string" || !/^MATCH\s/i.test(args.gql.trim()) ||
          !/\bLIMIT\s+(?:[1-9]\d?|100)\s*;?\s*$/i.test(args.gql) || args.gql.length > 1800)
        throw new Error("Enter a MATCH traversal ending in LIMIT 1 through 100.");
      // Only the three traversals offered by the UI have authored row evidence.
      let rows = [];
      if (args.gql.trim() === gql || args.gql.trim() ===
          "MATCH (a:Asset)-[r]->(s:Site)-[m]->(v:Supplier)\nWHERE a.name = 'Press 7'\n  AND r.predicate = 'locatedAt' AND m.predicate = 'maintainedBy'\nRETURN a.name AS asset, s.name AS site, v.name AS supplier\nLIMIT 10")
        rows = [graphRow];
      else if (args.gql.trim() === "MATCH (a:Asset)-[e:locatedAt]->(b:Site) RETURN a.name AS asset, e.predicate AS relationship, b.name AS site LIMIT 20")
        rows = [{asset:"Press 7",relationship:"locatedAt",site:"Harbor Mill","@search.graphProvenance":[{documentId:"register"}]}];
      else if (args.gql.trim() === "MATCH (a:Site)-[e:maintainedBy]->(b:Supplier) RETURN a.name AS site, e.predicate AS relationship, b.name AS supplier LIMIT 20")
        rows = [{site:"Harbor Mill",relationship:"maintainedBy",supplier:"Meadow Service","@search.graphProvenance":[{documentId:"contract"}]}];
      exchanges = [exchange(url(graphPath),null,graphSource),exchange(url("/indexes('mill-graph')/docs/search.graph"),
        {gql:args.gql,includeStatistics:true,includeDiagnostics:true,provenance:{kind:"hydrate"}},
        {value:rows,"@search.graphProvenanceDocuments":rows.length ? documents : {}})];
    } else if (action === "graph-ask") {
      const matched = /press 7|meadow service/i.test(args.question);
      const activity = matched ? [{id:1,type:"graphSearch",knowledgeSourceName:graphSource.name,
        graphSearchArguments:{graphIndexName:"mill-graph",gql,outcome:"success"}}] : [];
      const references = matched ? [{id:"row",activitySource:1,sourceData:{rows:[graphRow]}},
        ...Object.values(documents).map(d=>({id:d.uid,activitySource:1,sourceData:d}))] : [];
      exchanges = [exchange(url(graphPath),null,graphSource),exchange(url("/knowledgebases/mill-graph/retrieve"),
        {messages:[{role:"user",...text(args.question)}],includeActivity:true,outputMode:"extractiveData"},
        {response:[],activity,references})];
    } else if (action === "base") exchanges = [exchange(url(base),null,
      {name:"mill-knowledge",knowledgeSources:Object.values(sourceNames).map(name=>({name})),
        retrievalReasoningEffort:{kind:"minimal"},outputMode:"extractiveData",
        retrievalInstructions:"Use documents for starter.txt and the ontology for current assets."})];
    else if (action === "source") {
      const definition = source(args.source); exchanges = [exchange(url("/knowledgesources/"+definition.name),null,definition)];
    } else if (action === "status") exchanges = [exchange(url("/knowledgesources/starter-documents/status"),null,sync)];
    else if (action === "retrieve") {
      const scope = args.source || "all";
      if (!["documents","ontology","all"].includes(scope)) throw new Error("Choose documents, ontology or all.");
      const params = Object.entries(sourceNames).map(([which,name])=>({knowledgeSourceName:name,kind:sourceKinds[which],
        ...(scope !== "all" && scope !== which ? {neverQuerySource:true} :
          {includeReferences:true,includeReferenceSourceData:true,failOnError:true,...(scope === which ? {alwaysQuerySource:true} : {})})}));
      exchanges = [exchange(url(base+"/retrieve"),{messages:[{role:"user",...text(args.question)}],
        includeActivity:true,maxRuntimeInSeconds:90,knowledgeSourceParams:params},retrieval(args.question,scope))];
    } else if (action === "initialize") exchanges = [hello(url(base+"/mcp"),"Foundry IQ")[0]];
    else if (action === "initialized") exchanges = [hello(url(base+"/mcp"),"Foundry IQ")[1]];
    else if (action === "tools") exchanges = [rpc(url(base+"/mcp"),"tools/list",null,{tools:[kbTool]})];
    else if (action === "ask") exchanges = [call(url(base+"/mcp"),"knowledge_base_retrieve",
      {query_variants:[args.question]},text(/starter|maintenance|assets|press 7/i.test(args.question) ? answer(args.question) : missing))];
    else if (action === "retriever") {
      const matched = /starter|demo tables/i.test(args.question);
      exchanges = [exchange(url("/knowledgesources/starter-documents"),null,source("documents")),
        exchange(url("/indexes/starter-index"),null,{name:"starter-index",fields:[]}),
        exchange(url("/indexes/starter-index/docs/search"),{search:args.question,queryType:"agentic",top:3},
          {value:matched ? [{uid:"starter",doc_url:"https://caldova.example/starter.txt",snippet:starter}] : [],
            "@search.debug":{planner:"Mock local document lookup"}})];
    } else throw new Error("Unknown mock Foundry action.");
    return {exchanges};
  }
  function workSetup(exchanges) {
    if (!workConnected) { exchanges.push(...hello(endpoint,"Work IQ")); workConnected = true; }
    if (!workCatalog) { exchanges.push(rpc(endpoint,"tools/list",null,{tools:workTools},2)); workCatalog = true; }
  }
  function discover(exchanges,intent) {
    exchanges.push(call(endpoint,"discover",{intent,top:10},{structuredContent:{entries:[{
      identifier:plugin.identifier,mediaType:"application/vnd.microsoft.agent-instructions+json",
      data:{uri:reference,summary:plugin.summary}}]}}));
    discovered = true;
  }
  function workResult(name,args) {
    if (name === "retrieve") {
      const value = answer(args.query || "");
      return {structuredContent:{"application/vnd.ms-workiq.retrieval":{
        results:value === missing ? [] : [{markdown:value}],resultCount:value === missing ? 0 : 1,
        searchMetadata:{strategy:args.strategy},stoppedReason:"complete"}}};
    }
    if (name === "ask") return text(answer(args.question || ""));
    if (name === "list_agents") return text(JSON.stringify([{id:"mock-caldova-underwriting",name:"Caldova Property Underwriting"}]));
    if (name === "search_paths") return text(JSON.stringify([{path:"/me/messages",description:"Email"},
      {path:"/me/events",description:"Calendar"},{path:"/me/people",description:"People"}]));
    if (name === "fetch") {
      const path = args.entityUrls?.[0];
      if (!path?.startsWith("/me")) throw new Error("Choose a mock /me entity path.");
      if (path === "/me") return text(JSON.stringify({displayName:"Carlos Garcia",userPrincipalName:user}));
      if (path.startsWith("/me/messages")) return text(JSON.stringify({value:[{
        id:"mock-mail-1",subject:"Harbor Quay underwriting referral",from:{emailAddress:{name:"Property Underwriting",address:"underwriting@caldova.example"}},
        receivedDateTime:"2026-01-01T09:00:00Z"}]}));
      if (path.startsWith("/me/events")) return text(JSON.stringify({value:[{
        id:"mock-event-1",subject:"Coastal battery warehouse risk review",start:{dateTime:"2026-01-05T10:00:00",timeZone:"UTC"},
        end:{dateTime:"2026-01-05T10:30:00",timeZone:"UTC"}}]}));
      if (path.startsWith("/me/people")) return text(JSON.stringify({value:[{displayName:"Property Underwriting",department:"Commercial Property"}]}));
      if (path === "/me/joinedTeams") return text(JSON.stringify({value:[{id:"mock-underwriting-team",displayName:"Caldova Property Underwriting"}]}));
      return text(JSON.stringify({value:[]}));
    }
    if (name === "get_schema") return text(JSON.stringify({entity:"Employee",properties:{displayName:"string",department:"string"}}));
    throw new Error("No callable mock fixture for this tool.");
  }
  function workiq(action,args) {
    const exchanges = [];
    if (action === "token") {
      if (args.switch) { workConnected = false; workCatalog = false; discovered = false; }
      return {claims:claims("Work IQ","WorkIQAgent.Ask"),exchanges};
    }
    if (action === "challenge") {
      const metadataUrl = "https://workiq.svc.cloud.microsoft/.well-known/oauth-protected-resource/mcp";
      const challenge = `Bearer resource_metadata="${metadataUrl}"`;
      const metadata = {resource:endpoint,resource_name:"Work IQ",
        authorization_servers:[`https://login.microsoftonline.com/${tenant}/v2.0`],
        scopes_supported:["WorkIQAgent.Ask"],bearer_methods_supported:["header"]};
      exchanges.push(exchange(endpoint,{jsonrpc:"2.0",id:1,method:"initialize"},{error:"Unauthorized"},401),
        exchange(metadataUrl,null,metadata));
      exchanges[0].response["WWW-Authenticate"] = challenge;
      return {challenge,metadata,exchanges};
    }
    if (action === "initialize") {
      workConnected = true; workCatalog = false;
      return {exchanges:hello(endpoint,"Work IQ")};
    }
    workSetup(exchanges);
    if (action === "tools") {
      if (exchanges.at(-1)?.request.body?.method !== "tools/list")
        exchanges.push(rpc(endpoint,"tools/list",null,{tools:workTools},2));
      return {tools:workTools,exchanges};
    }
    if (action === "discover") {
      discover(exchanges,args.text); return {plugins:[plugin],exchanges};
    }
    if (action === "plugin-query") {
      if (args.plugin && args.plugin !== plugin.identifier) throw new Error("Choose the mock Caldova underwriting plugin.");
      if (!discovered) discover(exchanges,args.text);
      const old = "?api-version=" + reference.apiVersion, path = "/knowledgebases/caldova-underwriting";
      const evidence = underwritingEvidence(args.text);
      const knowledge = {response:evidence.length ? [{role:"assistant",...text(JSON.stringify(
        evidence.map((p,n)=>({title:p.title,content:p.content,ref_id:String(n)}))))}] : [],
        references:evidence.map((p,n)=>({id:String(n),docKey:p.file,sourceData:{policy_id:p.policy_id}})),
        activity:[{id:1,type:"search",knowledgeSourceName:"caldova-underwriting-policies"}]};
      exchanges.push(exchange(search+path+old,null,{name:"caldova-underwriting",knowledgeSources:[{name:"caldova-underwriting-policies"}]}),
        exchange(search+"/knowledgesources/caldova-underwriting-policies"+old,null,
          {name:"caldova-underwriting-policies",kind:"searchIndex",searchIndexParameters:{searchIndexName:"caldova-underwriting-policies"}}),
        exchange(search+path+"/retrieve"+old,{intents:[{type:"semantic",search:args.text}],includeActivity:true,
          maxRuntimeInSeconds:60,knowledgeSourceParams:[{knowledgeSourceName:"caldova-underwriting-policies",kind:"searchIndex",
            includeReferences:true,includeReferenceSourceData:true}]},knowledge));
      return {knowledge,reference,identity:"admin@caldova.example",plugins:[plugin],exchanges};
    }
    const names = {retrieve:"retrieve",ask:"ask",agents:"list_agents",paths:"search_paths",fetch:"fetch"};
    const name = action === "call" ? args.tool : names[action];
    if (!workTools.some(t=>t.name === name && t.read)) throw new Error("Choose an advertised read-only mock tool.");
    const argumentsFor = action === "call" ? args.arguments : action === "retrieve" ? {query:args.text,strategy:args.strategy} :
      action === "ask" ? {question:args.text} : action === "paths" ? {query:args.text} :
      action === "fetch" ? {entityUrls:[args.text]} : {};
    if (!argumentsFor || typeof argumentsFor !== "object" || Array.isArray(argumentsFor))
      throw new Error("Arguments must be one JSON object.");
    if (name === "discover") { discover(exchanges,argumentsFor.intent); return {plugins:[plugin],exchanges}; }
    exchanges.push(call(endpoint,name,argumentsFor,workResult(name,argumentsFor)));
    return {exchanges};
  }
  function reply(route,args = {}) {
    if (route === "config") return structuredClone(config);
    const [chapter,action,...extra] = route.split("/");
    if (extra.length) throw new Error("Unknown mock route.");
    const handler = {fabric,foundry,workiq}[chapter];
    if (!handler) throw new Error("Unknown mock chapter.");
    return structuredClone(handler(action,args));
  }
  return {reply};
})();
