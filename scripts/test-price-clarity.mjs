import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { nextPricingBoundary, nextPricingMidnight } from "../apps/consumer/src/lib/pricingBoundary.ts";
import { priceHoldsUntil, priceStair } from "../packages/ui/src/stairSteps.ts";
import { md, won } from "../packages/ui/src/format.ts";
const require = createRequire(import.meta.url);
const { priceDDay, referencePrice } = require("../.expo/mock-build/packages/api/src/productPresentation.js");
const stage=(id,start,end,price)=>({stageId:id,seq:Number(id),startsAt:start,endsAt:end,options:{o:{price,quantity:10,reservedCount:0}}});
const p=()=>({stages:[stage("1","2026-10-01","2026-10-12",100),stage("2","2026-10-13","2026-10-20",100),stage("3","2026-10-21","2026-10-25",200)],currentStageId:"1",dDay:5,soldOut:false,remainingGrams:10000,options:[{optionId:"o",label:"5kg",weightKg:5}]});
test("AC-07-9 FB-10-E: price countdown must not cross a reservation gap",()=>{
 const product=p();product.stages[1].startsAt="2026-10-18";
 assert.equal(priceDDay(product),5);
});
test("AC-07-9 FB-10-A/E: detail price validity stops at a reservation gap",()=>{
 const product=p();product.stages[1].startsAt="2026-10-18";
 assert.equal(priceHoldsUntil(product),"2026-10-12");
 assert.equal(priceStair(product,{md,won}).steps.length,3);
});
test("AC-07-9 FB-10-D: invalid future prices never create a visible comparison",()=>{
 for(const value of [NaN,Infinity,0,-1,1.5]){
  const product=p();product.stages[2].options.o.price=value;
  assert.equal(priceStair(product,{md,won}),null);
  assert.equal(referencePrice(product),null);
 }
});


test("AC-07-9 FB-10-A/C: contiguous equal prices keep API and detail deadlines aligned", () => {
 const product=p();
 assert.equal(priceDDay(product),13);
 assert.equal(priceHoldsUntil(product),"2026-10-20");
 assert.deepEqual(priceStair(product,{md,won}).steps.map(s=>s.price),["100원","200원"]);
});
test("AC-07-9 FB-10-B: flat, single and decreasing schedules make no rising-price claim",()=>{
 for(const prices of [[100],[100,100],[200,100],[100,200,150]]){
  const product=p();product.stages=prices.map((price,i)=>stage(String(i+1),"2026-10-0"+(i+1),"2026-10-0"+(i+1),price));
  assert.equal(priceStair(product,{md,won}),null);
 }
});
test("AC-07-9 FB-10-C/D: missing option and impossible dates cannot invent labels or values",()=>{
 const product=p();delete product.stages[1].options.o;
 assert.equal(priceStair(product,{md,won}),null);
 const invalid=p();invalid.stages[0].endsAt="2026-02-30";invalid.stages[1].startsAt="bad";
 assert.equal(priceDDay(invalid),null);
 assert.equal(priceHoldsUntil(invalid),null);
 assert.equal(priceStair(invalid,{md,won}).steps[0].date,"");
 assert.equal(priceStair(invalid,{md,won}).steps[1].date,"");
});
test("AC-07-9 FB-10-E: refresh uses inclusive Korean period end, even with an equal next price",()=>{
 const product=p();
 const deadline=Date.parse("2026-10-13T00:00:00+09:00");
 assert.equal(nextPricingBoundary(product,deadline-1),deadline);
 assert.equal(nextPricingBoundary(product,deadline),deadline);
 product.currentStageId=null;
 assert.equal(nextPricingBoundary(product,deadline),Date.parse("2026-10-21T00:00:00+09:00"));
});
test("AC-07-9 FB-10-E: malformed or ended schedules cannot invent a refresh deadline",()=>{
 assert.equal(nextPricingBoundary(null,Date.now()),null);
 const product=p();product.stages[0].endsAt="2026-02-30";
 assert.equal(nextPricingBoundary(product,0),null);
 product.currentStageId=null;
 assert.equal(nextPricingBoundary(product,Date.parse("2027-01-01")),null);
});


test("AC-07-9 FB-10-E: home countdown rolls at Korean midnight, including a year boundary",()=>{
 assert.equal(nextPricingMidnight(Date.parse("2026-12-31T23:59:59+09:00")),Date.parse("2027-01-01T00:00:00+09:00"));
 assert.equal(nextPricingMidnight(Date.parse("2027-01-01T00:00:00+09:00")),Date.parse("2027-01-02T00:00:00+09:00"));
});

test("AC-07-9 FB-10-E: fixed-calendar demo never expires against the live device date",()=>{
 const fixture=p();
 const wallClock=Date.parse("2026-12-13T15:00:00+09:00");
 assert.equal(nextPricingBoundary(fixture,wallClock,true),null);
 assert.equal(nextPricingMidnight(wallClock,true),null);
 assert.equal(nextPricingBoundary(fixture,wallClock,false),Date.parse("2026-10-13T00:00:00+09:00"));
});
