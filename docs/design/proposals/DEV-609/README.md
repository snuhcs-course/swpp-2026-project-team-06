# DEV-609 보조 글자색 대비 올리기

베타 피드백(12/12): 회색 글씨가 회색 배경 위에 있거나 비슷한 회색이 이어져 구분이 어렵다.

보조 글자 토큰 `tokens.color.textMuted`만 `#6B6B6B` → `#555555`로 바꾼다. 소비자·생산자 앱이 같은 토큰(`packages/ui/src/tokens.ts`)을 쓰므로 두 앱의 보조 글자(시각, 근거 줄, 탭 개수, 상태 칩, 공지 띠, 설명 문장 등)가 함께 진해진다. 레이아웃·크기·굵기는 그대로다.

| 바탕 | 전 `#6B6B6B` | 후 `#555555` |
| --- | --- | --- |
| 흰색 `#FFFFFF` | 5.3:1 | 7.5:1 |
| 면 `#F5F5F3` | 4.9:1 | 6.8:1 |
| 구분선 `#E8E8E6` | 4.3:1 (AA 미달) | 6.0:1 |

캡처는 소비자 앱 웹 Mock(`npm run dev:mock`, 김민지)을 Playwright로 폭 390·높이 844, 2배율로 찍었다. 전은 origin/main(`c31fa1ae`), 후는 토큰만 바꾼 같은 worktree이고, 두 번 모두 Mock 상태를 새로 시작했다. 픽셀 값으로 보조 글자가 (107,107,107) → (85,85,85)인 것을 확인했다.

확대(왼쪽 전, 오른쪽 후):

| 자리 | 비교 |
| --- | --- |
| 채팅방 공지 띠·근거 줄·시각 | ![](zoom-chat-room.png) |
| 도전과제 설명·‘도전 중’ 칩 | ![](zoom-achievements.png) |
| 내 주문 탭 개수 칩 | ![](zoom-orders.png) |

전체 화면:

| 화면 | 전 | 후 |
| --- | --- | --- |
| 내 주문 | ![](before-orders.png) | ![](after-orders.png) |
| 주문 상세 | ![](before-order-detail.png) | ![](after-order-detail.png) |
| 채팅 목록 | ![](before-chats.png) | ![](after-chats.png) |
| 채팅방 | ![](before-chat-room.png) | ![](after-chat-room.png) |
| 도전과제 | ![](before-achievements.png) | ![](after-achievements.png) |
| 농가 | ![](before-farm.png) | ![](after-farm.png) |
| 상품 | ![](before-product.png) | ![](after-product.png) |

## 검토할 것
1. 차이가 눈에 크게 띄지는 않는다. 대비 수치는 AA를 넉넉히 넘지만, 테스터가 말한 ‘회색 위 회색’이 주로 면 색 상자 안 보조 글자라면 상자 배경(면 `#F5F5F3`)을 흰색+테두리로 바꾸는 것까지 갈지 정해야 한다. 이번 PR은 토큰만 바꾼다.
2. 생산자 앱에서 `textMuted`를 테두리 색으로 쓰는 곳(점선 사진 칸, 입력 포커스 등 8곳)도 조금 진해진다. 의도와 맞는지 생산자 화면에서 한 번 확인이 필요하다.
