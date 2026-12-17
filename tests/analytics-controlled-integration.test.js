"use strict";

// 16E.16H: test-only wiring of existing browser lifecycle to inert transport.
// This file is never loaded by the website and uses an in-memory fake fetch.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dispatcher = require("../js/analytics-event-dispatcher.js");
const operations = require("../js/analytics-operation-instrumentation.js");
const lifecycleApi = require("../js/analytics-browser-bootstrap.js");
const transportApi = require("../js/analytics-production-transport-candidate.js");

const ORIGIN = "https://guyt1225.github.io";
const ENDPOINT = "https://synthetic.example.test/collect";
const CONFIG = Object.freeze({enabled:true,allowedOrigin:ORIGIN,endpoint:ENDPOINT});
function fixture({excluded=false,decision="included",httpStatus=202}={}) {
  const requests=[];
  let saved=excluded?"excluded":null;
  const preferenceDecision=Object.freeze({state:decision});
  const browser={
    document:{},
    location:{href:ORIGIN+"/pastelint/"},
    localStorage:{getItem(key){assert.equal(key,dispatcher.ANALYTICS_PREFERENCE_KEY);return saved;}},
    PasteLintAnalyticsPreferenceDecision:preferenceDecision,
    AbortController,
    setTimeout,
    clearTimeout,
    fetch:async(url,options)=>{
      requests.push({url,options});
      return {status:httpStatus};
    }
  };
  const deps={preferenceDecision,dispatcherApi:dispatcher,operationAdapter:operations};
  function connect({browserEnabled=false,transportEnabled=false,emitPageView=false,endpoint=ENDPOINT}={}) {
    const transport=transportApi.createTransport(browser,{
      ...CONFIG,enabled:transportEnabled,endpoint
    },dispatcher);
    const deliveries=[];
    const sink=payload=>{deliveries.push(transport.send(payload));};
    const lifecycle=lifecycleApi.initialize(browser,deps,{
      enabled:browserEnabled,allowedOrigin:ORIGIN
    },sink,{emitPageView});
    return {lifecycle,deliveries,transport};
  }
  return {browser,requests,connect,exclude(){saved="excluded";}};
}

test("disabled browser lifecycle never delivers even with a mock transport",async()=>{
  const f=fixture();
  const x=f.connect({browserEnabled:false,transportEnabled:true,emitPageView:true});
  x.lifecycle.operations.beginOperation().complete();
  x.lifecycle.operations.recordCopy();
  assert.equal(x.deliveries.length,0);
  assert.equal(f.requests.length,0);
});

test("disabled transport never performs fetch even when mock lifecycle is enabled",async()=>{
  const f=fixture();
  const x=f.connect({browserEnabled:true,transportEnabled:false,emitPageView:true});
  x.lifecycle.operations.beginOperation().complete();
  const results=await Promise.all(x.deliveries);
  assert.equal(results.length,3);
  assert.ok(results.every(r=>r.attempted===false));
  assert.equal(f.requests.length,0);
});

test("synthetic enabled integration emits one page view plus operation events",async()=>{
  const f=fixture();
  const x=f.connect({browserEnabled:true,transportEnabled:true,emitPageView:true});
  assert.equal(x.lifecycle.dispatcher.dispatch("page_view"),false);
  const op=x.lifecycle.operations.beginOperation();
  assert.equal(op.complete(),true);
  assert.equal(op.complete(),false);
  assert.equal(x.lifecycle.operations.recordCopy(),true);
  const out=await Promise.all(x.deliveries);
  assert.equal(out.length,4);
  assert.ok(out.every(r=>r.attempted===true && r.accepted===true && r.status===202));
  assert.deepEqual(f.requests.map(r=>JSON.parse(r.options.body)),[
    {event_type:"page_view",page_path:"/pastelint/"},
    {event_type:"tool_start",page_path:"/pastelint/"},
    {event_type:"tool_complete",page_path:"/pastelint/"},
    {event_type:"output_copy",page_path:"/pastelint/"}
  ]);
  assert.ok(f.requests.every(r=>r.url===ENDPOINT && r.options.credentials==="omit" && r.options.referrerPolicy==="no-referrer"));
});

test("excluded or blocked browser never invokes synthetic transport",async()=>{
  for(const config of [{excluded:true},{decision:"excluded"},{decision:"blocked"}]){
    const f=fixture(config);
    const x=f.connect({browserEnabled:true,transportEnabled:true,emitPageView:true});
    x.lifecycle.operations.beginOperation().complete();
    assert.equal(x.deliveries.length,0);
    assert.equal(f.requests.length,0);
  }
});

test("exclusion after first event suppresses subsequent synthetic delivery",async()=>{
  const f=fixture();
  const x=f.connect({browserEnabled:true,transportEnabled:true});
  const op=x.lifecycle.operations.beginOperation();
  await Promise.all(x.deliveries);
  assert.equal(f.requests.length,1);
  f.exclude();
  assert.equal(op.complete(),false);
  assert.equal(x.lifecycle.operations.recordCopy(),false);
  assert.equal(f.requests.length,1);
});

test("missing endpoint or denied network response cannot claim acceptance",async()=>{
  const missing=fixture();
  const a=missing.connect({browserEnabled:true,transportEnabled:true,endpoint:null,emitPageView:true});
  assert.deepEqual(await Promise.all(a.deliveries),[{attempted:false,accepted:false,status:null}]);
  assert.equal(missing.requests.length,0);
  const rejected=fixture({httpStatus:403});
  const b=rejected.connect({browserEnabled:true,transportEnabled:true,emitPageView:true});
  assert.deepEqual(await Promise.all(b.deliveries),[{attempted:true,accepted:false,status:403}]);
});

test("production browser entry and analytics loader stay inactive",()=>{
  const root=path.resolve(__dirname,"..");
  const bootstrap=fs.readFileSync(path.join(root,"js","analytics-browser-bootstrap.js"),"utf8");
  const loader=fs.readFileSync(path.join(root,"js","analytics-loader.js"),"utf8");
  assert.match(bootstrap,/enabled: false/);
  assert.match(bootstrap,/emitPageView: false/);
  assert.match(bootstrap,/\r?\n    null,\r?\n/);
  assert.match(loader,/Usage analytics paused/);
  for(const source of [bootstrap,loader]){
    assert.doesNotMatch(source,/analytics-production-transport-candidate\.js/);
  }
});
