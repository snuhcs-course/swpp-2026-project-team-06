# DEV-518 · DEV-523 소식 게시판·채팅 탭 정리 디자인 제안

- 승인: 2026-12-02 진우(PM 결정 B안 위에서 화면 확정)
- 원본 보드: claude.ai 디자인 캔버스 아티팩트(작성자 계정 비공개 링크). 이 폴더는 그 캔버스의 보드 파일 사본이다. 사진은 아티팩트 저장소(`/_blob/…`)를 가리켜 이 폴더만으로는 보이지 않는다. 화면 확인은 PR 본문의 캡처를 본다
- `canvas.json`: 보드 배치·메모. `*.dc.html`: 보드 한 장씩

| 보드 | 내용 | 이번 PR |
| -- | -- | -- |
| `Main` | 반복된 의견, 지금 → 제안 흐름, 읽는 순서 | — |
| `F1-home` · `F1-news` · `F1-post` · `F1-farm` | ① 홈 → 소식 화면(스토리형 농가 줄) → 게시물·댓글 → 농가 게시판 | 후속(구조 변경) |
| `F2-chats` · `F2-start` · `F2-chat-ai` · `F2-chat-human` | ② 채팅 탭 1:1만 → 상품 문의 시트 → 1:1 방(‘24시간 상담’ 칩) | 이번 |
| `C523` | DEV-523 판매 줄·주의 띠 지금 / 베타 전 / B안 | 이번 |
| `Composers` | 입력칸 위 ‘누가 봐요’ 한 줄 | 이번 |
| `Decisions` | PM 결정 7개(댓글 공개 범위 등)와 서버 범위 | 후속 |
| `A1-news-list` · `A2-room` | 베타 전 이름표·이동: 소식 목록 `/news`, 소식방 | 이번 |

## 바뀌기 전·후 캡처 (구현 PR #951, 390px, 실제 스택 시드 김민지)

| 화면 | 전 (main) | 후 (이 브랜치) |
| -- | -- | -- |
| 채팅 탭 | `captures/before/1-chat-tab.png`(소식방 탭) · `2-chat-private.png` | `captures/after/1-chat-tab.png`(1:1만, 새 문의 아이콘) |
| 소식 목록 | (채팅 탭 안) | `captures/after/2-news-list.png`(`/news`, 발견 탭) |
| 상품 문의 시트 | 없음 | `captures/after/3-inquiry-sheet.png` |
| 소식방 | `captures/before/4-news-room.png` | `captures/after/4-news-room.png`(판매 줄 강조, 정보 띠, 아이콘 반응, ‘농가 운영자만 봐요’) |
| AI 1:1 방 | `captures/before/5-chat-ai-room.png` | `captures/after/5-chat-ai-room.png`(‘24시간 상담’ 칩) |
| 농가 응대 1:1 방 | `captures/before/6-chat-farm-room.png` | `captures/after/6-chat-farm-room.png` |
