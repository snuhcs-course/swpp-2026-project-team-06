# DEV-604 정지 안내 문장과 운영팀이 숨긴 상품

기준은 관리자 농가 관리 제안 보드 6 ‘농가에게 보이는 모습’(2026-12-10 대표 승인, 결정 Q2 ⓑ). 캡처는 생산자 앱 웹 Mock(`node scripts/local.mjs start producer`)을 Playwright로 폭 390·높이 844, 2배율로 찍었다. 전은 변경 전 같은 worktree(origin/main `9057e269`)에서 먼저 찍었다. 공용 Mock 상태(`.expo/shared-mock/state.json`)에서 최태호(신례 감귤원) 정지 사유를 운영자 문장 / 테스트 숨김 고정 문구로 바꾸고, 강영수의 ‘하우스 감귤’에 운영자 숨김과 사유 ‘설명과 실제가 달라요’를 넣었다(Mock에는 숨기기 API가 없다).

| 자리 | 전 | 후 |
| --- | --- | --- |
| 정지 안내 · 운영자 정지 | ![](before-suspended-admin.png) | ![](after-suspended-admin.png) |
| 정지 안내 · 테스트 숨김 | ![](before-suspended-test-hidden.png) | ![](after-suspended-test-hidden.png) |
| 상품 탭 · 운영팀이 숨긴 상품 | ![](before-products-hidden.png) | ![](after-products-hidden.png) |

확대: ![](after-products-hidden-zoom.png)

- 정지 안내 본문: 일어나지 않는 주문 취소·환불 대신 ‘지금은 소비자에게 농가와 상품이 보이지 않아요. 정지가 풀리면 그대로 다시 보여요.’
- 테스트 숨김 사유: 내부 작업 번호가 붙은 고정 문구 대신 ‘운영팀이 확인 중이라 잠시 숨겼어요’.
- 문의 안내: ‘사유가 사실과 다르면 운영팀에 알려 주세요. 정지된 동안에도 farmclub 대화방은 열려 있어요.’
- 상품 카드: 전에는 ‘판매 중’으로만 보였다. 후에는 상태 글자 옆 ‘운영팀이 숨김’, 상품 줄 아래 ‘{사유} · 고친 뒤 운영팀에 알려 주세요 ›’(누르면 운영팀 대화방).
- 정지 안내의 농가명 줄이 비어 있는 것은 Mock의 기존 동작이다(정지 농가의 `farms.mine`), 이번 변경과 무관.
