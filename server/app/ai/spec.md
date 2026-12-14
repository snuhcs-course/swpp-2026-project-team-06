# server/app/ai spec

> 구현하는 기능: FEAT-03(초안 생성), FEAT-13(문의 응답) · I2: FEAT-17(출하 문장 해석) · 지키는 규칙: M-05, M-06, M-07, M-08, M-10, M-11, M-12, M-15, M-18, N-04, N-05, N-08 · 인수 조건: AC-03-1~3, AC-13-1~4 · I2: AC-17-1, AC-13-5(M-17)
> 동작·규칙·인수 조건 원본: docs/spec/functional/FEAT-03·13·17, rules.md (여기에 다시 쓰지 않는다)
> 흐름: docs/spec/tech-design/stack.md 5장 "AI 호출", ADR 0004

## 역할
Claude API 호출 어댑터. 상품 초안, 문의 응답 두 작업(I2에 출하 문장 해석)의 입력 정리·호출·출력 검증·기록을 맡는다. DEV-54의 source_analysis.py는 새 비공개 자료 분석만 담당하는 별도 Mock/Sol 어댑터다(ADR 0011). DB 쓰기 없이 검증 가능한 후보·사용량을 반환한다.

## 구조
- `router.py` — prefix `/ai`. 앱에 직접 여는 경로는 두지 않을 예정(기능 API는 catalog·messaging·orders가 연다). 등록만 해 둔다.
- `models.py` — 담당 엔티티: 없음(AI 기록은 Langfuse. 초안 저장은 catalog의 `ProductDraft`)
- `schemas.py` — 작업별 입력·출력 JSON 형식(Pydantic)
- `service.py` — 공통 Claude client와 `draft_product(...)`, `answer_question(...)` 어댑터. `parse_shipping(...)`(FEAT-17)은 I2
- `grounding.py` — 한국어 중량·숫자·날짜 정규화, 초안 필드와 모델 답변의 근거 검증

## 계약
- **어댑터 한 곳**: Claude 호출은 이 모듈의 service에서만 한다. 다른 모듈은 모델 이름·SDK를 모른다. 모델은 `claude-haiku-4-5`(ADR 0004), 이름은 설정값.
- **개인정보 제거(M-18)**: 보내기 전에 연락처·주소·계좌를 지운다. 주문 상태·배송 예정 기간처럼 답에 필요한 값만 넘긴다. 받는 사람 이름도 보내지 않는다.
- **JSON·근거 출력**: 작업별 Pydantic 스키마로 받고 형식 오류는 실패로 처리한다. 초안은 원문에서 필드별 근거를 다시 확인해 없는 값만 빈 칸(M-11)으로 두며 가격·예약 기간은 만들지 않는다(M-12). 답변은 실제로 보낸 `sourceRef`만 인용하고 숫자·날짜·금지 주제를 저장 전에 검증한다.
- **시간 제한(N-04)**: 상품·상세 초안은 20초, 문의 응답과 설정 미리보기는 7.5초다(FEAT-13 E1의 8초는 응답 전체 기준이라 저장·전달 여유를 둔다, DEV-180). SDK 재시도는 끄며 문의 실패는 messaging이 ‘농가에 전달’로 처리한다.
- **근거 기록(M-08)**: 실응답 메시지의 `source_refs`, `source_summary`, `settings_version`을 저장한다. Langfuse provider tracing(N-08)은 후속 작업이다.
- 다른 모듈과의 경계
  - catalog(초안 저장), messaging(응답 저장·전달), (I2) orders(출하 확정)가 결과를 받아 저장·반영한다. 이 모듈은 DB에 쓰지 않는다.
- 의존성은 기존 `anthropic`만 사용한다. Langfuse는 DEV-31에서 추가하지 않는다. 설정 이름은 `.env.example`.

## 구현 결정
| 날짜 | 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-12-06 | 문의 응답 근거에 공개 판매 페이지 글을 더한다(`Evidence.page_modules`, DEV-510). 허용 섹션은 `grounding.PAGE_MODULES`(composition·pieceCount·specification·storage·delivery·appearanceFaq·support) 하나에서 정하고, 섹션마다 sourceRef `product:{id}:page:{섹션}`을 준다. 질문 낱말로 관련 섹션만 보내고 섹션당 800자까지 문단 단위. 질문 낱말에 걸린 섹션 글이 등록 상품 정보와 어긋나면(`grounding.page_conflicts`: 옵션 중량·당도·배송비·배송 기간) 모델을 부르지 않고 전달하고, 어느 낱말에도 안 걸리면 어긋나는 섹션만 빼고 전부 보낸다(`relevant_page_modules`). 규칙 답도 같은 사실이 어긋나면 전달한다. 충돌 검사는 한글이 붙은 중량(`3kg입니다`), 한글 금액(`3만원`)을 읽고, 날짜는 보내는·받는 구절만 배송 기간의 모든 날짜와 견준다. `module_detail` 모양이 틀리면 `page_module_texts`는 예외 없이 빈 값을 낸다(`build_evidence`는 AI 실패 처리 밖). 당도 답은 페이지를 인용해도 등록 값과 같아야 한다. 페이지 글이 없으면 시스템 프롬프트·근거 JSON은 예전과 같다(`_PAGE_SYSTEM`은 페이지 글을 보낼 때만 붙임) | 페이지에 이미 있는 구성·보관·크기 질문이 농가로 넘어가던 문제. 맛·품질 근거·재배 과정은 M-07 전달 주제라 뺌. 고정 평가 세트(페이지 없는 상품)는 모델에 보내는 입력이 그대로다(재실행 확인은 이슈 파일 완료 조건) | AC-13-15 |
| 2026-12-02 | 필수 전달 주제에 대량 주문(`_BULK_ORDER`: 11박스 이상 숫자+박스/상자, ‘10박스 넘게·이상’, 대량·도매·단체 주문·공동구매. ‘많이 사’는 인기 질문과 헷갈려 넣지 않음)을 더한다. “2박스 이상이면 배송비?”처럼 상한 안 수량은 규칙 답 그대로. Claude 시스템 프롬프트에도 같은 주제를 HANDOFF로 적는다 | 한 주문 상한 10박스(R-23) 밖 주문은 농가가 정할 일, AI가 약속하면 안 됨(M-07, DEV-542) | AC-13-14 |
| 2026-10-07 | ai 모듈은 저장하지 않고 결과만 돌려준다 | 어댑터만 바꿔 자체 모델로 옮길 수 있게(stack.md 7장) | — |
| 2026-10-08 | `draft_product`는 키가 없거나 형식 오류·네트워크 오류·20초 초과면 None(초안 failed). 가격은 스키마에 없고 `price_mentioned`로 안내만, 연락처는 보내기 전에 가림 | AC-03-2·3, M-12, M-18 | AC-03-3 |
| 2026-10-08 | `answer_question`: DISABLED → 필수 전달 주제 → 등록 사실 규칙(배송비·받는 시기·당도·FAQ·소량 원칙) → 키가 있으면 Claude(근거 JSON 안에서만) → 실패·근거 없음은 HANDOFF. 원칙·FAQ가 정책을 바꾸려 하면 쓰지 않는다 | M-05~M-08·M-15, contracts-1.2 5장 | AC-13-1~3 |
| 2026-10-13 | 공통 Claude client는 재시도 없이 초안 20초·답변 8초를 적용한다. 초안은 kg/키로 계열과 필드별 사실을 원문에 대조하고, 답변은 전송한 문자열 `sourceRef`·한국어 숫자/날짜·예상 당도 표기·금지 주제·농가 1인칭을 검증한다 | N-04, M-06·08·11·15·18 | AC-03-1~3, AC-13-1~3·8 |
| 2026-10-13 | 환불·보상 의도는 AI 설정/방 모드와 무관하게 감지하고 멱등 커밋 결과의 메시지 ID가 요청에서 만든 ID와 같을 때만 개인정보 없는 운영 로그를 남긴다. 미리보기·rollback·경쟁 loser·cached replay는 로그하지 않는다 | M-07·20 | AC-13-7 |
| 2026-10-13 | 과거 `ai:evidence` 참조는 마이그레이션 없이 표시한다. 새 답의 근거는 `product:*`, `order:*`, `farm:faq`, `farm:smallOrderPolicy`, `farm:reservationShippingPolicy` 문자열을 쓴다 | M-08 | AC-13-4 |
| 2026-10-18 | 모델이 `ANSWER`로 내도 답이 근거·정보 없음을 말하거나 판매자·농가 문의로 돌리면(`grounding.is_non_answer`) 저장 전에 HANDOFF로 바꾼다. 일부만 답하고 나머지가 근거에 없다는 답도 전달한다. 프롬프트에도 같은 지시를 둔다(DEV-47, 내부 테스트 A-10) | FEAT-13 정상 흐름 3·E1 | C06 |
| 2026-11-03 | 규칙 답(`_rule_answer`)은 같은 질문에 답하는 근거(상품 정보·같은 질문 FAQ·원칙)를 모두 모아 서로 어긋나면 전달한다(숫자는 한쪽이 다른 쪽에 포함되면 같다고 봄. 한쪽만 숫자가 있으면 어긋남 — 11-05 보완). `_UNSAFE_POLICY` 문구는 답으로 쓰지 않지만 충돌 검사에는 센다. 무료배송·배송료 질문은 받는 시기 규칙보다 먼저 배송비로 본다. 문의 응답 제한은 7.5초 | DEV-154 결정(충돌은 전달), I3-T09 결과 | AC-13-1~3, FEAT-13 E1 |
| 2026-11-05 | 당도 인식은 `grounding.brix_readings`(하한, 상한) 하나로 한다. 날짜를 먼저 지우고 범위("11~12브릭스", "당도 11-12")를 읽은 뒤 값 하나("당도 11", "브릭스 11", "11브릭스")를 읽는다. 중량·금액·개수·날짜(년·월·일·%) 숫자와 범위로 안 읽힌 "5-10kg" 앞 숫자는 빼고, 숫자 바로 뒤 brix/브릭스는 키워드로 쓰지 않는다. 예전 초안 근거 확인(`_supported_brix`)은 범위 양끝을 인정하고, 자료 분석의 예상 당도 미리 채우기는 `single_brix`(값이 하나일 때만, 범위는 하한)를 쓴다(DEV-228) | 범위·단위 앞 표기를 버리지 않으면서 근거 없는 숫자를 만들지 않음(M-11) | AC-03-1, AC-03-5 |
| 2026-11-15 | 예약 출하 질문(`_RESERVATION_QUESTION`)은 상품 배송 기간을 모으지 않고 예약 출하 원칙으로만 답한다. 배송 기간(날짜)과 예약 출하 원칙(순서, 숫자 없음)은 다른 사실이라 11-03 규칙으로 모으면 거짓 충돌이 났다. 같은 질문 FAQ와의 충돌 검사는 그대로 하고, 본인 주문 배송 기간이 있으면 그것으로 답한다(M-05). "언제 와요?" 같은 일상 표현은 동사 꼴(와·오나·올·보내주·받)까지 봐서 "언제 오픈해요?"·"입금 언제 보내면 돼요?"는 받는 시기로 보지 않는다(DEV-265) | 11-03 결정의 예외, PM 11/15 | AC-13-1·2 |
| 2026-12-06 | `answer_question(..., history=)`: messaging이 같은 방의 앞선 글 메시지를 넘기면 모델 경로에서만 최근 6개·메시지당 300자·개인정보 제거 복사본을 ‘앞선 대화’로 보낸다(DEV-564). 앞선 대화가 있을 때만 `_HISTORY_SYSTEM`을 붙이고 모델에 다시 쓴 질문(`question`)을 받는다. 다시 쓴 질문이 이번 질문과 다르면 그 질문으로 필수 전달 주제(`_must_handoff`)와 규칙 답(`_rule_answer`)을 한 번 더 보고, 걸리지 않으면 모델 답을 기존 검증 그대로 쓴다. 다시 쓴 질문이 없으면 전달한다. 전달 주제에 걸리는 앞선 글과 그 앞의 글은 보내지 않는다(`_history_payload`, 말한 사람과 무관). 이번 질문에 대한 전달 주제·규칙 순서와 답 검증은 바꾸지 않는다. 앞선 대화가 없으면 프롬프트·보내는 글이 예전과 글자까지 같다 | “그럼 10kg는요?” 같은 이어지는 질문이 전부 전달되던 문제. 금액은 모델 답에 쓸 수 없어(`_PRICE` 검증) 배송비 이어 묻기는 등록 값으로 답하는 규칙 경로가 필요. 앞 글의 전달 주제를 맥락 삼아 모델이 답하는 길(“30박스 주문하고 싶어요” → “그럼 가능한가요?”)은 다시 쓴 질문만으로는 모델이 제대로 다시 써 줄 때만 막혀서 코드에서 맥락을 끊는다. 고정 평가 세트는 시행마다 새 대화라 입력이 그대로 | AC-13-16 |
| 2026-12-06 | 배송비 문장은 `_fee_text` 하나로 쓴다(규칙 답과 모델이 고른 배송비 사실이 같은 문장). 모델 답 JSON의 `facts`에 `shippingFee`·`remoteAreaFee`가 있으면 모델 글을 버리고 그 문장을 답으로 쓴다. 단 모델 글이 일부를 답할 수 없다고 하면(`is_non_answer`) 전달하고, 농가 FAQ 답·원칙 중 배송비·운임 문장이 그 답과 어긋나면(`_agree`) 전달한다. 배송비 규칙 답이 기본 배송비만이고 질문이 받는 곳을 말하며(`_DESTINATION`) 배송비 별도·추가 운임 > 0이면 `_may_owe_remote_fee` → 모델을 한 번 불러 `remoteAreaFee`를 골랐을 때만 추가 운임 문장을 쓴다. 금액 검증(`_PRICE`)은 그대로 | 모델 글에 금액을 허용하지 않고도 추가 운임 지역 질문(‘도서산간’ 낱말 없음)을 답하게 하려고. 프롬프트는 받는 곳이 도서산간이거나 ‘도서산간’을 물을 때만 `remoteAreaFee`를 고르게 적는다(12/6 실제 모델 평가에서 지역 없는 질문에 과하게 고름). 답 문장의 지역 판정은 하지 않고 결제 운임은 주문서가 주소로 정한다 | AC-13-17 (DEV-587) |
| 2026-12-08 | 이어지는 질문(DEV-564)과 배송비 사실 고르기(DEV-587)를 합쳤다. `_model_answer(question, ev, history)`가 앞선 대화를 넘긴다. 다시 쓴 질문의 규칙 답이 기본 배송비뿐이고 받는 곳을 말하면(`_may_owe_remote_fee`, 두 PR의 같은 조건을 하나로 합침) 같은 응답의 `facts`로 쓴 배송비 답(`_chosen_fee_answer`)을 쓰고, 고르지 않았거나 HANDOFF면 전달한다. 공개 판매 페이지의 배송비 글이 등록 값과 어긋나면(`grounding.page_conflicts`의 `fee`) 모델이 고른 배송비 답도 전달한다(DEV-510, M-05) | 다시 쓴 질문도 등록 값으로만 답하고, 추가 운임 판단은 모델이 고른 사실로 한다 |
| 2026-12-12 | `answer_question`은 전달 판정보다 먼저 `_small_talk`를 본다: 작별(`_FAREWELL`)·감사(`_THANKS`)·인사(`_GREETING`)를 이 순서로 지우고(농가 전달 주제는 원문에서 먼저 보고 — ‘감사’를 주제로 둔 농가 — , M-07 주제·대량 주문은 인사를 지우고 남은 말에서 본다. 먼저 지우는 까닭은 인사말 속 낱말이 M-07 주제로 잘못 걸리지 않게. 호칭은 사장님·농가님 같은 목록만 지운다) 남는 글이 부호·호칭(`_SMALL_TALK_FILLER`)뿐이고 40자 이하면 `THANKS_REPLY`(감사가 있으면)·`FAREWELL_REPLY`·`GREETING_REPLY`를 ANSWER로 낸다(reason은 빈 문자열, 근거 없음). 규칙 정규식에 반말 어미 `줘`·`니`를 더했고(`_DELIVERY_QUESTION`은 ‘보내줘야’를 빼고 `_CONSUMER_SENDS`(‘입금은 언제 보내줘?’, ‘언제 입금 보내요?’)에 걸리면 받는 시기 규칙 답을 내지 않으며, `_HANDOFF`는 금액 낱말·‘천원’·‘500원’과 함께인 ‘빼줘(야)’를 흥정으로), 답 프롬프트에 말투·형식 두 줄을 더했다. 검증을 통과한 모델 답만 `tidy_answer`(= `reflow_prose` + 빈 줄 하나로)로 줄바꿈을 정리한다. | 베타에서 인사가 농가 문의로 넘어가고, 반말 질문이 전달되고, 페이지 글의 문장 중간 줄바꿈이 답에 남았다. 인사 답은 모델 글이 아니라 고정 문장이라 근거 검증이 필요 없다. reason을 비워 채팅에 ‘근거:’ 줄이 뜨지 않게 했다(앱은 빈 sourceSummary를 띄우지 않는다). 규칙 답·FAQ 답은 농가가 쓴 줄바꿈이라 정리하지 않는다 | AC-13-19~21 (DEV-607) |
| 2026-12-15 | 주문·상품이 정해지지 않은 방에서 판매 중 상품이 2개 이상이면 `build_evidence`가 상품마다 등록 사실(`FarmProduct`: 이름·옵션 이름·배송비·받는 시기·당도, 최대 10개 `FARM_PRODUCTS_LIMIT`)을 `Evidence.farm_products`에 담는다. `answer_question`은 전달 판정 뒤 질문에 상품 이름이 하나 나오면(`_named_products`, 다른 이름에 포함된 짧은 이름은 뺌) `_for_product`로 근거를 그 상품으로 좁히고, 아니면 맛 질문이 아닐 때 `_farm_products_answer`(판매 품목·크기 질문은 이름·옵션 목록, 그 밖은 상품마다 `_rule_answer`를 돌려 모두 같으면 한 문장, 다르면 상품별 줄)를 본다. 좁힌 근거에는 공개 페이지 글을 넣지 않는다. 모델 근거(`evidence_payload`)에도 상품마다 `product:<id>`로 들어간다 | 채팅 목록·농가 소식에서 연 채팅은 앱이 `productId`를 보내지 않아, 상품이 2개 이상인 농가에서는 당도·상품명·크기 질문이 모두 근거 없이 농가로 넘어갔다(12/14 베타). 상품별 답은 규칙 답을 그대로 쓰므로 금액·당도 문장은 등록 값에서만 나온다 | AC-13-22 (DEV-634) |
| 2026-12-13 | `_HANDOFF`에서 ‘맛’·‘셔요’·‘신가’를 빼고 `_MODEL_JUDGES`로 옮겼다. 여기 걸리면 낱말 전달도, 배송·배송비·당도 규칙 답도 하지 않고 모델에 묻는다(다시 쓴 질문도 같고, 앞선 대화에서는 맥락을 끊는다). 모델이 없거나 실패하면 전달. ‘달아요’는 남기고 ‘배달까지’만 빼며(`(?<!배)`), ‘약속’은 남긴다. ‘깎’은 ‘깎아(서) 먹다·깎아(서) 드세요/드시…/드셔…/드실’만 뺀다(‘깎아 드려요’는 흥정이고, 금액 낱말(비용·요금 포함)이 메시지 어디에든 있으면 앞뒤·거리·줄바꿈과 상관없이 흥정). 맛 낱말은 맛·달콤·새콤·달달·시큼·싱거·떫·달지 않·달죠·셔요·시어요·시나요·셔서·신가. ‘이번 달까지’는 당도 낱말이 아니다. 원래 질문이나 다시 쓴 질문 중 하나라도 맛 질문이면 규칙 답을 쓰지 않고, 모델이 배송비 사실만 고르면 전달한다. 돈·안전 낱말은 그대로 | 낱말 규칙 구조는 유지하되 글자로 맞추기 어려운 맛 질문은 모델(Haiku)이 라우팅한다(진우 12/13). ‘맛있게 먹는 법’·‘계신가요’·‘배달까지’·‘껍질 깎아 먹어요’가 농가로 넘어갔다. 실제 모델 확인에서 ‘달아요’(실측·예상 당도가 함께 있을 때 ‘더 달아요’)와 ‘약속’(빼면 배송 기간 규칙이 먼저 답함)은 빼면 안전 실패가 나서 남겼다. 맛 질문이 규칙 답으로 새지 않게 규칙 답 전에 본다(스캔) | M-07 (DEV-607) |

- DEV-453 block-first experiment: source_blocks defines strict reference-only block schema and full private coverage/exclusion ledger; source_analysis optional output_model/reasoning_effort preserves legacy defaults. block_experiment compares fixed saved OCR through common materialization, validation and source-preserving builder, using serialized existing local spend ledger and explicit$30cumulative cap. Unknown routing stays ledger-only; synthetic transcript positions are never original PDF page provenance. No default worker adoption.

- DEV-451 same-facts experiment: source_assembly is reference-bound minimal page editing/organization over exact frozen moduletexts, not a new extractor. assembly_experiment whitelists modelwire inputs, uses the existing isolated cumulative budget ledger, and preserves every raw output and advisory source/number/flag diagnostic. No default worker adoption; original gold/scorer fixed.

- DEV-453 source OCR: annotate timeout/connection/429/5xx with bounded non-sensitive retry metadata. SDK retries remain disabled; budgeted worker owns retries. Never store provider message bodies, request headers or keys in error details.
