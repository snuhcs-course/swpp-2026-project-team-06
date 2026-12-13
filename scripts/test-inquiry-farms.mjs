import assert from "node:assert/strict";
import test from "node:test";
import { loadInquiryFarms, filterInquiryFarms, FARM_LIMIT } from "../apps/consumer/src/lib/inquiryFarms.ts";

const product = (id, farmId = "a", extra = {}) => ({ productId: id, farmId, name: id, soldOut: false, ...extra });
const farm = (id, products = [], name = "같은 농가") => ({ farmId: id, name, isFollowing: true, products });
const reader = (rows, details) => ({ following: async () => ({ items: rows, nextCursor: null }), get: async id => details[id] });

test("FB-01-A/D: repeated cursor records and product joins produce one canonical farm and unique products", async () => {
  const calls = [];
  const api = { following: async q => {
    assert.equal(q.limit, FARM_LIMIT);
    return q.cursor ? { items: [{ farmId: "a" }, { farmId: "b" }], nextCursor: null }
      : { items: [{ farmId: "a" }], nextCursor: "page2" };
  }, get: async id => { calls.push(id); return farm(id, [product("one", id), product("one", id), product("two", id)]); } };
  const result = await loadInquiryFarms(api);
  assert.deepEqual(calls, ["a", "b"]);
  assert.equal(result.farmCount, 2);
  assert.deepEqual(result.groups.map(g => [g.farmId, g.products.map(p => p.productId)]), [["a", ["one", "two"]], ["b", ["one", "two"]]]);
});
test("FB-01-C: different farms with identical names remain separate; detail name is canonical", async () => {
  const r = await loadInquiryFarms(reader([{farmId:"a", name:"old"},{farmId:"b"}], {
    a:farm("a",[product("1")]), b:farm("b",[product("2","b")]),
  }));
  assert.deepEqual(r.groups.map(g=>[g.farmId,g.farmName]), [["a","같은 농가"],["b","같은 농가"]]);
});
test("FB-01-B: foreign farm products and farms unfollowed during retrieval are excluded", async () => {
  const r = await loadInquiryFarms(reader([{farmId:"a"},{farmId:"b"}], {
    a:farm("a",[product("foreign","b"),product("own")]), b:{...farm("b",[product("b","b")]),isFollowing:false},
  }));
  assert.deepEqual(r.groups.map(g=>g.products.map(p=>p.productId)), [["own"]]);
});
test("FB-01-E: no follows differs from followed farms with no products", async () => {
  assert.deepEqual(await loadInquiryFarms(reader([],{})),{farmCount:0,groups:[],failedCount:0});
  assert.deepEqual(await loadInquiryFarms(reader([{farmId:"a"}],{a:farm("a")})),{farmCount:1,groups:[],failedCount:0});
});
test("FB-01-E: total detail failure and initial list failure reject instead of pretending to be empty", async () => {
  await assert.rejects(loadInquiryFarms({following:async()=>{throw Error("offline");},get:async()=>{}}));
  await assert.rejects(loadInquiryFarms({following:async()=>({items:[{farmId:"a"}],nextCursor:null}),get:async()=>{throw Error("offline");}}));
});
test("FB-01-E/D: partial failures are explicit, successful retry is a fresh non-duplicated result", async () => {
  let fail = true;
  const api={following:async()=>({items:[{farmId:"a"},{farmId:"b"}],nextCursor:null}),get:async id=>{
    if(id==="b"&&fail)throw Error("offline"); return farm(id,[product(id,id)]);
  }};
  const first=await loadInquiryFarms(api);assert.equal(first.failedCount,1);assert.equal(first.groups.length,1);
  fail=false;const second=await loadInquiryFarms(api);assert.equal(second.failedCount,0);assert.deepEqual(second.groups.map(g=>g.farmId),["a","b"]);
});
test("FB-01-D: repeating cursors fail rather than looping",async()=>{
  await assert.rejects(loadInquiryFarms({following:async()=>({items:[],nextCursor:"same"}),get:async()=>{}}));
});
test("FB-01-A: detail requests are bounded to five concurrent reads",async()=>{
  let active=0,max=0;
  const ids=Array.from({length:12},(_,i)=>String(i));
  await loadInquiryFarms({following:async()=>({items:ids.map(farmId=>({farmId})),nextCursor:null}),get:async id=>{
    active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,1));active--;return farm(id,[product(id,id)]);
  }});
  assert.equal(max,5);
});
test("FB-01-A: available products are sorted first within each farm",async()=>{
  const r=await loadInquiryFarms(reader([{farmId:"a"}],{a:farm("a",[product("sold","a",{soldOut:true}),product("available")])}));
  assert.deepEqual(r.groups[0].products.map(p=>p.productId),["available","sold"]);
});
test("FB-01-A/E: search keeps grouping, matches canonical farm names, and preserves product context",()=>{
  const groups=[{farmId:"a",farmName:"강씨네 귤밭",products:[product("하우스 감귤"),product("노지 감귤")]}];
  assert.equal(filterInquiryFarms(groups,"강씨네귤밭")[0].products.length,2);
  assert.deepEqual(filterInquiryFarms(groups,"하우스감귤")[0].products.map(p=>p.productId),["하우스 감귤"]);
  assert.deepEqual(filterInquiryFarms(groups,"없는 상품"),[]);
  assert.equal(groups[0].products.length,2);
});
