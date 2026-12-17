"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const api = require("../js/analytics-production-transport-candidate.js");
const ORIGIN = "https://guyt1225.github.io";
const ENDPOINT = "https://collector.example.test/collect";
const PAYLOAD = {event_type:"page_view",page_path:"/pastelint/"};
const DISPATCHER = {isAllowedEvent: (type, page) =>
  ["page_view", "tool_start", "tool_complete", "output_copy"].includes(type) &&
  (page === "/pastelint/" || (type === "page_view" && page === "/pastelint/second-draft.html"))};
function setup(options={}) {
  const calls = [];
  let stored = options.stored ?? null;
  const browser = {
    location: {href: options.href ?? ORIGIN + "/pastelint/"},
    PasteLintAnalyticsPreferenceDecision: Object.freeze({state:options.decision ?? "included"}),
    localStorage: {getItem(key) {assert.equal(key,"pastelint_internal_analytics");return stored;}},
    fetch: async (...args) => {calls.push(args);return options.fetch ? options.fetch(...args) : {status:202};},
    AbortController,
    setTimeout: (cb, ms) => { assert.equal(ms,10000); return options.schedule ? options.schedule(cb) : 1; },
    clearTimeout: () => {}
  };
  return {browser,calls,exclude() {stored="excluded";}};
}
const conf = {enabled:true,endpoint:ENDPOINT,allowedOrigin:ORIGIN};
const send = (browser, config=conf, dispatcher=DISPATCHER, payload=PAYLOAD) =>
  api.createTransport(browser,config,dispatcher).send(payload);

test("disabled by default, missing endpoint, invalid origin, malformed endpoint, and absent gate never fetch",async()=>{
  for(const config of [null,{}, {...conf,enabled:false},{...conf,endpoint:null},
    {...conf,allowedOrigin:"http://guyt1225.github.io"},
    {...conf,endpoint:"http://collector.example.test/collect"},
    {...conf,endpoint:"https://user:pw@collector.example.test/collect"},
    {...conf,endpoint:ENDPOINT+"?x=1"},
    {...conf,endpoint:ENDPOINT+"#fragment"},
    {...conf,endpoint:"https://collector.example.test/other"}]){
    const {browser,calls}=setup();
    assert.deepEqual(await send(browser,config),{attempted:false,accepted:false,status:null});
    assert.equal(calls.length,0);
  }
  const {browser,calls}=setup();
  assert.deepEqual(await api.createTransport(browser).send(PAYLOAD),{attempted:false,accepted:false,status:null});
  assert.deepEqual(await send(browser,conf,null),{attempted:false,accepted:false,status:null});
  assert.equal(calls.length,0);
});

test("only exact approved two-field payloads can be sent",async()=>{
  const {browser,calls}=setup();
  for(const payload of [null,[],{}, {...PAYLOAD,visitor_id:"123"},
    {...PAYLOAD,page_path:"/pastelint/privacy.html"},
    {event_type:"tool_start",page_path:"/pastelint/privacy.html"},
    {event_type:"bogus",page_path:"/pastelint/"},
    {event_type:12,page_path:"/pastelint/"}]){
    assert.deepEqual(await send(browser,conf,DISPATCHER,payload),{attempted:false,accepted:false,status:null});
  }
  assert.equal(calls.length,0);
});

test("preference exclusion, unresolved decision, wrong origin and query preference fail closed",async()=>{
  for(const opts of [{stored:"excluded"},{decision:"excluded"},{decision:"blocked"},
      {href:"https://other.example.test/pastelint/"},
      {href:ORIGIN+"/pastelint/?analytics=include"},
      {href:ORIGIN+"/pastelint/?analytics=exclude"}]){
    const {browser,calls}=setup(opts);
    assert.equal((await send(browser)).attempted,false);
    assert.equal(calls.length,0);
  }
  const {browser,calls,exclude}=setup();
  assert.equal((await send(browser)).accepted,true);
  exclude();
  assert.equal((await send(browser)).attempted,false);
  assert.equal(calls.length,1);
});

test("accepted request has two fixed fields and privacy-safe fetch options",async()=>{
  const {browser,calls}=setup();
  assert.deepEqual(await send(browser),{attempted:true,accepted:true,status:202});
  assert.equal(calls.length,1);
  const [endpoint,options]=calls[0];
  assert.equal(endpoint,ENDPOINT);
  assert.deepEqual(JSON.parse(options.body),PAYLOAD);
  assert.equal(options.method,"POST");
  assert.equal(options.mode,"cors");
  assert.equal(options.credentials,"omit");
  assert.equal(options.cache,"no-store");
  assert.equal(options.referrerPolicy,"no-referrer");
  assert.deepEqual(options.headers,{"Content-Type":"application/json"});
  assert.ok(options.signal);
});

test("403, offline, and aborted delivery are non-accepted without retries",async()=>{
  for(const [fetch,status] of [
    [async()=>({status:403}),403],
    [async()=>{throw Error("offline");},null]
  ]){
    const {browser,calls}=setup({fetch});
    assert.deepEqual(await send(browser),{attempted:true,accepted:false,status});
    assert.equal(calls.length,1);
  }
  const {browser,calls}=setup({
    schedule: cb => {queueMicrotask(cb);return 1;},
    fetch: (_url, options) => new Promise((_resolve,reject)=>{
      options.signal.addEventListener("abort",()=>reject(new Error("aborted")),{once:true});
    })
  });
  assert.deepEqual(await send(browser),{attempted:true,accepted:false,status:null});
  assert.equal(calls.length,1);
});

test("browser script exports inert API, no side effect or network request on load",()=>{
  const source=fs.readFileSync(path.join(__dirname,"..","js","analytics-production-transport-candidate.js"),"utf8");
  let requests=0;
  const context=vm.createContext({fetch(){requests++;throw Error("unexpected fetch");}});
  vm.runInContext(source,context);
  assert.equal(requests,0);
  assert.equal(typeof context.PasteLintAnalyticsProductionTransportCandidate.createTransport,"function");
  const desc=Object.getOwnPropertyDescriptor(context,"PasteLintAnalyticsProductionTransportCandidate");
  assert.equal(desc.writable,false);
  assert.equal(desc.configurable,false);
});
