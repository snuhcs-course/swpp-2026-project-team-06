# DEV-567 수량 상한 안내 · 배송비 포함 금액

- 상태: **승인 2026-12-04 Zahra(PM): 1-A + 2-A**. 로그인 관문 ‘상품 금액’ 카드(배송비 제외)는 그대로. Figma v6 반영은 후속(PR `Figma:` 줄).
- 스펙: FEAT-08 AC-08-3·AC-08-11, 규칙 R-23, 화면 SCR-04 옵션·수량 시트, SCR-10 주문서(`docs/spec/`).
- 보드: `index.html`(안 그림은 main 캡처 위에 바뀌는 부분만 그린 목업, 점선 = 바뀌는 곳).
- UAT 2차(11/23) 의견
  - S2.1 “플러스 버튼을 누르면 ‘최대 한도로 했습니다’ 등의 안내가 뜨면 좋을 것 같습니다.”
  - S2.2 “예약서에서 배송비까지 포함한 금액을 보여주면 좋을 것 같습니다.”

## 확인한 것 (12/4, 390×844, 로컬 스택 시드, 김민지, 하우스 감귤 5kg)

| 장면 | 결과 | 캡처 |
| -- | -- | -- |
| 옵션 시트, 10박스 상한(42박스 남음) | +가 10에서 꺼짐. 캡션 ‘한 번에 최대 10박스’ + ‘10박스 넘게 필요하면 농가에 문의해 주세요’(‘주세/요’로 줄이 끊김) | `captures/before-1-sheet-cap-10.png` |
| 옵션 시트, 3박스 남음 | +가 3에서 꺼짐. 흐린 캡션 ‘한 번에 최대 3박스’뿐, 이유 없음 | `captures/before-2-sheet-3-left.png` |
| 주문서 1박스(무료배송) | 총 입금액 **스크롤 없이 보임**(버튼 위, y≈574 / 버튼 y≈764). 버튼 ‘29,000원 예약하기’ | `captures/before-3-checkout-1-box.png` |
| 주문서 10박스(무료배송) | 총 입금액 **스크롤 없이 보임**. 버튼 ‘290,000원 예약하기’ | `captures/before-4-checkout-10-boxes.png` |
| 주문서 1박스(배송비 4,000원) | 총 입금액 **스크롤 없이 보임**. 버튼 ‘33,000원 예약하기’(배송비 포함) | `captures/before-5-checkout-1-box-shipping.png` |
| 주문서 10박스(배송비 4,000원) | 총 입금액 **스크롤 없이 보임**. 버튼 ‘294,000원 예약하기’(배송비 포함) | `captures/before-6-checkout-10-boxes-shipping.png` |
| 옵션 시트 10박스(배송비 4,000원) | 합계 ‘5kg × 10 · 배송비 4,000원 · 290,000원’ = **배송비 제외** 금액 | `captures/before-7-sheet-cap-10-shipping.png` |
| 주문서 10박스, 모두 동의 후 끝까지 내림 | 총 입금액이 화면 위쪽에 그대로 보임 | `captures/before-8-checkout-10-agreed-scrolled.png` |

- 시드 상품은 모두 무료배송이라 5~8번은 이 브랜치의 로컬 DB에서 하우스 감귤을 ‘배송비 별도 4,000원’으로 바꾸고 찍었다. 3박스 남음은 생산자 API로 이번 기간 5kg 박스 수를 줄였다가 되돌렸다.
- 주문서는 받는 곳이 저장된 상태(김민지 기본 배송지)다. 도서산간 추가 운임 줄이 붙거나 작은 폰(예: 375×667)은 찍지 않았다.
- 테스터가 어느 화면의 금액을 보고 말했는지는 **확인하지 못했다**. 배송비가 빠진 금액이 보이는 곳은 옵션 시트 합계 하나다.

## 1. +가 멈출 때 이유

| 안 | 내용 | 장단점 |
| -- | -- | -- |
| **A (추천)** 캡션이 이유로 바뀜 | 최대에 닿으면 흐린 캡션 ‘한 번에 최대 N박스’가 진한 한 줄로 바뀐다. 남은 박스가 10 이하면 ‘지금 N박스만 남았어요’, 10박스 상한이면 ‘한 주문은 10박스까지예요’. 문의 줄은 ‘더 필요하면 농가에 문의해 주세요 · 농가에 문의하기’로 줄여 한 줄에 맞춘다 | 누르기 전에 보이고, 화면 읽기도 읽는다. 주문서 안내(AC-08-11·12)와 말이 같다. 새 부품 없음 |
| B 누르면 토스트 | 최대에서도 +를 눌리게 두고, 누르면 2초 동안 같은 문구 알림 | 테스터 말 그대로. 누르기 전에는 이유가 없고, 꺼진 듯한 +를 따로 만들어야 하며, 토스트가 사라지면 다시 모른다 |

캡처: `captures/option-1a-sheet-3-left.png`, `captures/option-1a-sheet-cap-10.png`, `captures/option-1b-toast-3-left.png`, `captures/option-1b-toast-cap-10.png`

## 2. 배송비 포함 금액

| 안 | 내용 | 장단점 |
| -- | -- | -- |
| **A (추천)** 옵션 시트 합계를 배송비 포함으로 | 배송비 별도 상품이면 ‘5kg × 10 · 배송비 4,000원 포함’ · 294,000원(= 주문서 총 입금액). 무료배송은 지금 그대로. 주문서는 그대로 | 배송비가 빠진 금액이 보이는 유일한 곳을 고친다. 시트·주문서·버튼 금액이 같아진다 |
| B 주문서 버튼 위 줄에 배송비 | 버튼 위 줄을 ‘배송비 4,000원 포함 · 24시간 안에 입금’(무료면 ‘무료배송 · 24시간 안에 입금’)으로 | 스크롤과 상관없이 보인다. 그러나 390×844에서는 이미 총 입금액이 늘 보여 얻는 것이 작고, ‘누르면 농가 계좌를 알려 드려요’(DEV-356)를 빼야 한다 |

캡처: `captures/option-2a-sheet-total-with-shipping.png`, `captures/option-2b-checkout-bar-shipping.png`

## 추천

**1-A + 2-A.** 둘 다 옵션 시트(`apps/consumer/src/lib/views.tsx` OptionSheet) 한 곳만 바뀐다. 주문서는 바꾸지 않는다.

확인할 것: 로그인 관문 요약 카드는 일부러 ‘상품 금액’(배송비 제외)을 보인다(AC-01-21). 2-A를 고르면 시트(포함)와 카드(제외)가 다르지만 카드에 ‘상품 금액’ 라벨이 있어 그대로 두려 한다.

## 바뀌기 전·후 캡처 (390×844, 같은 장면)

| 장면 | 전 (main) | 후 (이 브랜치) |
| -- | -- | -- |
| 옵션 시트 10박스 상한 | `captures/before-1-sheet-cap-10.png` | `captures/after-1-sheet-cap-10.png` — 캡션 ‘한 주문은 10박스까지예요’, 문의 줄 한 줄 |
| 옵션 시트 3박스 남음 | `captures/before-2-sheet-3-left.png` | `captures/after-2-sheet-3-left.png` — 캡션 ‘지금 3박스만 남았어요’ |
| 옵션 시트 10박스, 배송비 4,000원 | `captures/before-7-sheet-cap-10-shipping.png` | `captures/after-7-sheet-cap-10-shipping.png` — ‘5kg × 10 · 배송비 4,000원 포함’ · 294,000원 |
| 주문서 1박스(무료배송) | `captures/before-3-checkout-1-box.png` | `captures/after-3-checkout-1-box.png` — 그대로, 총 입금액 스크롤 없이 보임 |
| 주문서 10박스(무료배송) | `captures/before-4-checkout-10-boxes.png` | `captures/after-4-checkout-10-boxes.png` — 그대로 |
| 주문서 1박스(배송비 4,000원) | `captures/before-5-checkout-1-box-shipping.png` | `captures/after-5-checkout-1-box-shipping.png` — 그대로 |
| 주문서 10박스(배송비 4,000원) | `captures/before-6-checkout-10-boxes-shipping.png` | `captures/after-6-checkout-10-boxes-shipping.png` — 그대로 |
| 주문서 10박스, 동의 후 끝까지 내림 | `captures/before-8-checkout-10-agreed-scrolled.png` | `captures/after-8-checkout-10-agreed-scrolled.png` — 그대로 |

## 구현

- 옵션 시트(`apps/consumer/src/lib/views.tsx` OptionSheet), 문구는 순수 함수 `apps/consumer/src/lib/quantityLimit.ts`.
- 스펙: FEAT-08 AC-08-3·AC-08-11, SCR-04 옵션 시트 상한·합계 줄, wiki 영문 요약.
- 테스트: `scripts/test-option-sheet-limit.mjs`(Mock), `scripts/e2e/order-cap.spec.ts`.
- Figma v6 옵션 시트는 후속.
