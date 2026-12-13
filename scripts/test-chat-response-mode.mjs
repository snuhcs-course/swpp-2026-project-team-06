import assert from "node:assert/strict";
import test from "node:test";
import { chatResponseNotice, effectiveReplyMode } from "../apps/consumer/src/lib/chatResponseMode.ts";

test("FB-02-A/B: AI copy explains registered facts and farmer forwarding without promising time",()=>{
  assert.equal(effectiveReplyMode("AI"),"AI");
  assert.match(chatResponseNotice("AI"),/등록된 정보/);assert.match(chatResponseNotice("AI"),/농가에 전달/);
  assert.doesNotMatch(chatResponseNotice("AI"),/즉시|24시간|분 안/);
});
test("FB-02-B/C: direct-response copy identifies the farmer and differs from AI",()=>{
  assert.equal(effectiveReplyMode("FARM"),"FARM");
  assert.match(chatResponseNotice("FARM"),/농가가 직접 답변/);
  assert.notEqual(chatResponseNotice("FARM"),chatResponseNotice("AI"));
});
for(const unknown of [null,undefined,"AUTO","HUMAN","",true,{},"ai"]){
  test("FB-02-E: unconfirmed mode is neutral: "+JSON.stringify(unknown),()=>{
    assert.equal(effectiveReplyMode(unknown),null);
    assert.match(chatResponseNotice(unknown),/확인하지 못했어요/);
    assert.doesNotMatch(chatResponseNotice(unknown),/먼저 안내|직접 답변/);
  });
}
