# farmclub 화면 디자인 (I1)

> 현재 구현 시각 기준은 [Figma v6](https://www.figma.com/design/X8RKiRPZbFEEEwi4OhkF0G), 동작 기준은 [UI 1.6](../spec/conversation-ui-1.6.md)이다. 아래 HTML 보드·평가 자료는 이전 I1 디자인 기록으로 보존한다.
>
> 관리자 웹(`scripts/admin-web`)도 Figma v6 '현재 시안 · 관리자' 페이지가 화면 모양 기준이다. 관리자 화면을 바꾸는 PR도 Figma 줄에 '해당 없음'이 아니라 이 페이지 반영 여부를 적는다.


확정일 2026-10-07, 디자인 평가 반영. 2026-10-08 스펙 1.2~1.5(화면 구조 1.3, 물량 승인 1.4, 상세·소식방 1.5)를 구현된 앱(main 309f520) 기준으로 캔버스에 역반영했다(SWPP-83). 구현이 아래 규칙을 어긴 곳은 규칙대로 그렸다. 원본은 Claude Design 캔버스 "farmclub 디자인"이고, 이 폴더는 그 캔버스를 정적 HTML로 내보낸 사본이다. 당시 I1 디자인의 기준은 이 폴더였으며, 현재는 위 Figma/UI 1.6이 우선한다. 당시 화면·문구·크기는 여기를 따르고 동작·API는 [screens.md](../spec/screens.md)를 따른다. 둘이 다르면 아래 "스펙과 다른 점"이 우선한다.

- `screens/*.html` — 프레임 하나가 파일 하나다. 브라우저로 열면 390×844 기준으로 보인다. 세로로 긴 화면은 프레임을 늘려 그렸다.
- `assets/` — 예시 사진(Unsplash 무료 라이선스, 자리 표시용). 실서비스에는 농가 사진을 쓴다.
- 시트 화면은 뒤 배경으로 기본 화면을, 흐름도·PC 화면은 각 화면을 `iframe`으로 불러온다.
- 글꼴 Pretendard는 jsDelivr CDN의 가변 웹폰트를 불러온다(인터넷 연결이 없으면 기기 글꼴로 보인다).

## 현재 디자인 토큰 (UI 1.6)

Pretendard / 주황 #C94F0C. 화면 제목 22/30, 섹션 18/26, 본문 16/24, 보조 14/20, 메타 12/16, 숫자 강조 22/30, 좌우 여백 16(DEV-293 기준표, 당근 SEED 수치). 입력 16px 이상, 터치 48px 이상, 머리 56px, 고정 탭 72px. 소식방 말풍선 최대 272px, 소비자 내 답장은 옅은 주황, 본문 배경 #F5F5F3.

## 이전 I1 디자인 토큰 (보관)

| 구분 | 값 |
| --- | --- |
| 글꼴 | `"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`. Pretendard 가변 웹폰트(한글 서브셋)를 첫 순위로 둬 안드로이드·윈도에서도 같게 보인다. 숫자는 `font-variant-numeric: tabular-nums` |
| 글자 크기 | 22~34 생산자 요약 숫자 · 34 큰 제목 · 22 섹션 제목·상품명 · 17 본문 · 16 입력칸(아이폰 자동 확대 방지, 16 밑 금지) · 15 보조·메타(날짜·칩·탭·‘n명 예약’·시각)·채팅 말풍선. DEV-293 기준표부터 화면 제목·상품명 22, 섹션·하위 화면 머리·시트 제목 18, 본문·채팅 16, 보조 14, 메타 12, 숫자 강조 22(가격 18~20)를 쓴다(Figma v6 동기화는 후속 DEV-292) |
| 굵기 | 400 · 600 · 700 |
| 큰 제목 자간 | 34·22는 -0.02em / -0.01em |
| 색 | 글자 `#111111` · 보조 글자 `#555555`(흰 바탕 7.5:1, 면 6.8:1, 베타 피드백 12/12, `#6B6B6B`는 DEV-609에서 바꿈) · 바탕 `#FFFFFF` · 면 `#F5F5F3` · 구분선 `#E8E8E6` · 강조 `#C94F0C`(흰 글자 4.56:1, 17px 600 이상에만. 예외: 안 읽음 배지 숫자 15 굵게) · 강조 눌림 `#A8420A` · 오류 `#B42318`(오류 글·테두리·반려만) |
| 모서리 | 8 작은 요소·입력 · 16 카드·사진·버튼 · 원형 칩·배지·아바타. 말풍선은 꼬리 쪽 한 모서리만 4 |
| 간격 | 4 단위(4·8·12·16·20·24·32·40). 좌우 여백 16(DEV-293), 섹션 사이 40(주문서처럼 이어지는 섹션은 면색 8 띠 + 24), 입력칸 안쪽 여백 16, 카드 안쪽 12~16. 목록 행 한 줄 56 · 두 줄 72 |
| 그림자 | 없음. 하단 고정 바·시트만 흰 반투명(`rgba(255,255,255,0.82)`) + `backdrop-filter: blur(20px)`. 앱(iOS·Android)은 흐림이 없어 반투명이면 뒤 글자가 비치므로 같은 면을 흰 불투명(`#FFFFFF`, `tokens.color.background`)으로 그린다(DEV-477). 탭 바는 웹·앱 모두 흰 불투명 |
| 아이콘 | 24px, 선 1.75, 둥근 끝. 예외: 칸 안 작은 체크(20px 이하)는 선 2.5 |
| 버튼 높이 | 주요 52(두 앱 같음, DEV-293) · 보조 48 · 칩·작은 버튼 32(hitSlop으로 누르는 영역 48). 글자 버튼은 누르는 영역 48 |
| 입력칸 | 높이 48, 글자 16, 라벨 15 굵게, 안쪽 여백 16. 긴 글 입력은 줄 간격 1.6, 붙여넣기 칸 200 |
| 누르는 영역 | 최소 48(PRD N-02). 보이는 크기는 그대로 두고 여백으로 넓힌다: 사진 위 원형 40 → 48, 사진 빼기 X 32 → 48, 채팅 보내기 원 40 → 48, 송장 줄은 줄 전체 |
| 썸네일 | 104 탐색 목록 · 64 거래 요약(주문서·주문 내역·주문 상세·출하·생산자 목록) · 40 아바타. 소식 사진 7:4(350×200). 사진이 없으면 면색 + 보조색 아이콘(상품 감귤, 농가 집, 사람 이름 첫 글자) |
| 하단 탭 바 | 좌우·아래 12 띄운 둥근 바(높이 64, 글자 15), 선택 탭만 면 색 알약. 안 읽음 배지는 강조색 원형 24, 숫자 15 굵게 |
| 토스트 | 검정 알약 높이 48, 글자 16, 하단 바·탭 바 위 2초 |
| 화면 폭 | 휴대폰 390 기준. PC는 최대 폭 480 가운데 정렬, 바깥 `#F5F5F3`. 탭 바·하단 바·시트·토스트도 이 폭 안. 위·아래 여백에 기기 안전 영역(`env(safe-area-inset-*)`)을 더한다 |
| 화면 모드 | I1은 밝은 화면만(`color-scheme: light`) |

## 컴포넌트 (ds.html)

버튼(주요·테두리·글자·비활성 + 눌림·로딩·키보드 포커스), 입력 필드(기본·포커스 `#111111` 1.5·비활성·오류), 체크박스·라디오(24, 줄 전체가 누르는 영역), 상태 배지(칩은 D-day·품절만, 주문·상품 상태는 글자), 상품 행(썸네일 104, 상품명 17 최대 2줄, 농가·받는 시기 15, 가격 17 굵게 + D-day, 예약 수 15), 상품 카드, 소식 카드(좋아요 토글), 팔로우 토글(팔로우 ↔ 팔로잉), 사진 없음 자리 표시, 세그먼트(칸 48), 접힌 목록, 단계 막대(칸마다 단계/가격/날짜 세 줄, 화면 읽기 라벨 한 문장), 하단 탭(소비자·생산자), 하단 고정 바(요약 한 줄 + 보조 1 : 주요 2), 사진 위 버튼(검정 32% 원형 40, 누르는 영역 48), 사진 아래 안내 띠, 시트, 날짜 기간 선택 시트, 채팅 말풍선(농가 면 색·나 검정·AI 안내 테두리 + 배지), 빈 상태, 로딩 스켈레톤, 토스트, 떠 있는 작성 버튼("+ 소식", "+ 새 상품").

## 규칙

- **강조색은 화면당 주요 버튼 하나.** 나머지 위계는 크기·굵기·여백·사진으로 만든다. 강조색 위 흰 글자는 17px 600 이상에만 쓴다. 예외: 안 읽음 배지 숫자 15 굵게.
- **강조색 예외**: 안 읽음 배지, 반려 라벨, 팔로우하기 전의 "팔로우" 버튼 두 곳(SCR-03 농가 페이지, SCR-12 주문 완료의 팔로우 제안). 팔로잉이 되면 강조색을 뺀다.
- **강조 버튼 위치**: 화면 아래(하단 고정 바, 떠 있는 버튼, 시트)에만 둔다. SCR-03의 팔로우는 하단 바가 없는 화면이라 예외.
- **팔로우 토글**: 팔로우하면 면색 + 체크 + "팔로잉". 다시 누르면 확인 없이 끊고 토스트 "팔로우를 끊었어요 · 되돌리기"(4초). 소식방에서 끊으면 내 답장은 45%로 흐리게 남고, 판매 품목 아래 흰 띠 "팔로우를 끊어 새 소식이 오지 않아요 · 다시 팔로우", 입력칸은 자물쇠 + "다시 팔로우하면 답장할 수 있어요"로 잠그며, 헤더 "팔로우"는 검정 테두리로 낮춘다(DEV-230). 이미 팔로우한 농가면 SCR-12의 팔로우 제안 카드를 숨긴다.
- **탭 바**: 소비자 발견 · 내 주문 · 채팅 · 내 정보, 생산자 현황 · 상품 · 채팅 · 환경설정(1.3). 채팅 배지는 1:1 안 읽음 수. 대화 상세·편집·문의 화면은 탭 바를 숨긴다. 하단 고정 바에 주 행동이 있는 작업 화면(주문서, 배송지 관리, 소개 고치기 등)은 탭 바를 숨긴다. 조회용 하위 화면(주문 내역 등)은 탭 바를 유지한다. 떠 있는 탭이 마지막 내용을 가리지 않게 아래 여백 96.
- **머리(헤더)**:

  | 화면 | 머리 |
  | --- | --- |
  | 탭 첫 화면 | 높이 56, 왼쪽 22 굵은 제목(홈은 워드마크 + 검색, 위 여백 없음, DEV-293) |
  | 하위 화면(목록·작업) | 높이 56, ‹ + 왼쪽 18 굵은 제목. 가운데 정렬 제목은 쓰지 않는다(DEV-293) |
  | 사진 화면 | 사진 위 원형 버튼(뒤로·공유) |
  | 상태 화면(로그인, 주문 완료, 승인 대기, 정지 등) | 큰 제목 |

  닫기 X는 아래에서 올라오는 전체 화면(배송지 입력, 소식 올리기)에만 쓰고, 옆으로 넘어가는 화면은 뒤로를 쓴다.
- **카드는 누르는 것만.** 정보 묶음은 여백과 얇은 구분선으로 나눈다(SCR-26 예약 기간 묶음도 구분선 섹션). 보여 주기만 하는 값은 입력칸이 아니라 글자 줄로 쓴다.
- **같은 정보·사진은 한 화면에 한 번.**
- **시트**: 기본 화면 위에 검정 40%를 깔고, 흰 반투명 + blur 시트를 아래에서 올린다(앱은 흰 불투명, DEV-477). 제목 22.
- **날짜 입력**: 받는 시기·예약 기간은 입력칸을 누르면 달력 시트. 시작일과 끝날을 차례로 누르고, 지난 날짜는 비활성. 기간끼리 겹치면 겹친 날을 오류색으로 표시하고 "이 기간으로"를 끈다.
- **토스트 쓰는 곳**: 소식 올림, 저장, 송장 저장, 배송지 저장·삭제, 예약 취소 완료, 팔로우 해제(되돌리기 버튼, 4초), 링크 복사. 네트워크 오류는 공통 토스트 "연결이 불안정해요 · 다시 시도". 화면 안 오류 상자가 있는 곳은 토스트를 띄우지 않는다.
- **소비자 상태 문구**: 소비자 앱은 "예약 완료 → 수확·포장 중 → 배송 중 → 배송 완료". API 상태값과 생산자 앱 문구(출하 준비·출하)는 그대로.
- **주문서 409 안내(DEV-216·DEV-218)**: 버튼 문구는 409 사유를 따른다. ‘바뀐 금액으로 예약하기’는 가격·기간·중량이 실제로 바뀌고 지금 예약할 수 있을 때만, 판매 중지는 꺼진 ‘예약하기’ + 안내 안 ‘다시 확인하기’, 품절은 ‘옵션 바꾸기’, 기간 종료·전체 소진은 ‘상품으로 돌아가기’. 바뀐 값은 위 안내와 금액 줄 두 곳에만(처음 본 합계 취소선). 제안 보드 [proposals/dev-216-checkout-stage-changed.html](proposals/dev-216-checkout-stage-changed.html)
- **주문 줄 구별(DEV-226)**: 소비자 주문 줄 맨 아래 13 보조색 ‘주문 번호 · ○월 ○일 주문’, 입금 단계는 상품 줄 아래 ‘○일~○일 도착 예정’. 생산자 주문 줄·시트는 ‘이름 · 상품명 옵션 × 수량’. 줄에서 넘치면 상품명만 줄이고 이름·옵션 × 수량은 끝까지. 생산자 주문 줄에는 썸네일을 넣지 않는다. 작성 중 상품 카드는 이름 아래 ‘○월 ○일 오후 H:MM 저장’. 제안 보드 [proposals/dev-226-order-row-identity.html](proposals/dev-226-order-row-identity.html)
- **빈 값(DEV-227)**: 값이 없으면 자리표시자(‘-Brix’·‘0명 예약’·‘마감 ’·‘배송비 ’·오늘 날짜) 대신 라벨째 빼거나 끝난 문장(‘당도 등록 전’·‘받는 시기 확정 전’·‘배송비 확정 전’). 데이터에서 유도한 근사값은 ‘예상’을 붙인다(‘10월 중순 이후 도착 예상’). 예약할 수 없는 상품의 가격 자리·상태 제목은 `availability` 이름 하나(예약 시작 전·이번 기간 품절·전체 물량 품절·판매 일시 중지·예약 종료), 하루 안 시각은 ‘오전 9:40’. 새 부품 없음. 문구표는 screens.md 3장, 제안 보드 [proposals/dev-227-empty-values.html](proposals/dev-227-empty-values.html)
- **원산지 표시제도 안내(DEV-121)**: 새 부품 없이 기존 `ListRow`. 안 읽은 농가는 현황 할 일 맨 위 ‘원산지 표시제도 안내를 읽어 주세요’, 읽으면 현황 맨 아래 ‘원산지 표시제도 안내 · ○월 ○일 확인함’. 안내 화면 `/origin-notice`는 제목 28 + 세 단락(본문 17 굵게 제목, 15 목록) + 예시·도움 면색 상자 + 13 근거 한 줄, 안 읽었을 때만 하단 바 ‘확인했어요’. 원산지 칸 아래 13 한 줄 + 강조색 ‘표시 방법 보기 ›’. 제안 보드 [proposals/dev-121-origin-labeling-notice.html](proposals/dev-121-origin-labeling-notice.html)
- **입금·환불 상태 문구(DEV-207)**: 라벨은 다음 행동을 할 사람을 따른다. 입금 대기 = 알리기 전(소비자 차례, 기한·‘입금해 주세요’·취소), 입금 확인 중 = 알린 뒤(농가 차례, 알린 시각·‘농가에 물어보기’, 기한과 취소 버튼 없음). 환불 대기 = 송금 전, 환불 늦어짐 = 농가 미승인, 환불 완료 = 송금 기록 뒤. 완료형은 돈이 움직인 뒤에만. 제안 보드 [proposals/dev-207-order-status-copy.html](proposals/dev-207-order-status-copy.html)
- **접근성**: 누르는 영역 48 이상. 시스템 글자 200%에서 단계 막대·하단 바·탭 바가 겹치지 않게 줄바꿈 허용. 아이콘만 있는 버튼은 `aria-label`, 단계 막대는 칸마다 한 문장 라벨.
- **생산자 앱**: 소비자와 같은 글자 단계와 부품을 쓴다. 다른 점은 요약 숫자 22~34(할 일 34, 상품별 kg·박스 22, 명·건·박스·kg 단위를 함께), 주요 버튼 56, 목록 줄 최소 56뿐. 떠 있는 버튼은 상품 탭의 "+ 새 상품" 하나다. 소식은 채팅 탭의 자기 소식방 입력창(첨부)에서 쓴다.
- **채팅·소식방(메신저)**: 목록 행은 좌우 20, 원형 아바타 48(사진 없으면 이니셜), 행 간격 16, 이름·최근 메시지 각 한 줄, 시각·배지 오른쪽. 채팅 탭 위 세그먼트(소식방 / 1:1 채팅, 항목 높이 48). 대화는 작은 고정 헤더(뒤로·아바타·이름, 직접 응대 상태는 헤더 + 마지막 질문 아래 상태 줄(DEV-208)), 배경 면색 #F5F5F3, 날짜 구분, 상대 말풍선 흰색 + 아바타 40(연속 메시지는 생략), 내 말풍선 #111111 오른쪽, 최대 폭 80%, AI 안내는 테두리 + 배지 + 근거, 하단 입력창(첨부 48 · 입력 16 · 보내기 48). 소비자에게 다른 소비자의 소식방 답장은 보이지 않는다.
- **판매 설정·물량(1.4)**: 상품 편집에서 "판매 설정"(맨 위 옵션별 박스당 가격 · ‘예약+출하 N박스 / 판매 M박스’ 표(DEV-300), 그 아래 보조 글자로 승인 kg · 실제 판매 한도 kg · 예약 중 / 출하 완료 / 추가 예약 가능 · 한 주문 최대 박스 · 판매 중지/재개 · 물량 추가 신청·철회·반려 사유·이력)과 "예약 기간·가격"을 나눈다. 기간은 날짜 범위가 제목이고 1·2·3단계 칩은 없다. 판매 중지는 보조 버튼 + 확인 시트. 상태는 색만으로 알리지 않고 글자를 함께 쓴다.
- **긴 상세(1.5)**: 농가·상품 상세는 글/사진 블록. 블록 제목 22, 본문 17, 좌우 20. 편집 화면은 내용 편집 / 미리보기 세그먼트, AI 초안 생성, 순서 바꾸기, 명시적 저장.

## 스펙과 다른 점

screens.md 1.0과 다르게 정한 것이다. SWPP-81에서 스펙 1.1에 반영한다.

1. **SCR-01 홈**: ‘농가 소식’ 사진 카드 가로 목록 → ‘농가 둘러보기’ 동그란 사진 가로 목록(누르면 농가 정보, DEV-532) → ‘제철 상품’ 2열 그리드(DEV-293). 헤더 오른쪽 검색 아이콘 → SCR-02 검색칸.
2. **상품 필드 추가**: `reservedCount`(n명 예약, 상품 행·카드)와 `brixRecordCount`(당도 기록 n회, 상품 상세 농가 줄)를 API 응답에 추가한다.
3. **비로그인 관문**: 로그인 화면으로 바로 가지 않고 안내 시트를 먼저 띄운다. 예약은 옵션 시트의 "주문서로"에서 띄우고, 로그인 뒤 고른 옵션·수량 그대로 주문서. 팔로우·채팅은 누른 자리에서 띄우고 로그인 뒤 그 행동을 이어서 한다.
4. **SCR-04 상품 상세**: 사진이 화면 맨 위까지 차고 사진 위에 뒤로·공유(농가 링크) 버튼. 사진 아래 "11월 10일~20일 도착 예정 ›" 띠. 하단 고정 바에 채팅하기(보조) + 예약하기(주요). 예약하기를 누르면 옵션·수량 시트가 먼저 뜬다. 배송비는 가격 아래 한 줄로 펼침. "최신 소식" 칸은 없다.
5. **SCR-10 배송지 입력**: 전체 화면(닫기 X)으로 분리. I1은 우편번호·주소·상세 주소를 직접 입력하고 "우편번호 찾기"는 없다. → DEV-314에서 바뀜: "우편번호 찾기"(웹은 레이어, 앱은 전체 화면 웹뷰)로 채우고 직접 입력도 된다(screens.md 결정 27).
6. **SCR-16 농가 채팅**: "틀렸어요" 버튼 없음(screens.md 결정 5와 같음, I2). → I2에서 구현됨: 지금은 전달되지 않은 AI 안내마다 "틀렸어요"가 있다(screens.md SCR-16, AC-13-5, DEV-167 평가로 확인, DEV-233).
7. **SCR-21 승인 대기**: 새로고침 버튼 대신 들어올 때마다 자동 확인(당겨서 새로고침). "신청 내용 보기"(읽기 전용 시트)와 "로그아웃"을 둔다.
8. **SCR-28 농가 채팅**(1.3에서 질문함을 대체): 소식방 / 1:1 세그먼트, 자기 소식방 즉시 열기 / 1:1 목록 두 선택지만. 답은 소비자별 1:1에서 입력하고 성공하면 직접 응대로 바뀐다.
9. **SCR-29 출하 처리**: 주문마다 고르기 체크. 하나 이상 고르면 하단 바에 "n건 출하로 바꾸기" → 출하 확인 시트(주문별 출하를 반복). 줄의 "택배사·송장 번호 넣기 ›"로 여는 시트에서 택배사(CJ대한통운·우체국택배·한진택배·롯데택배·로젠택배·기타)와 송장 번호(선택)를 넣는다. API에 `carrier`(택배사 코드) 추가.
10. **SCR-14 주문 상세(소비자)**: 상태 문구는 수확·포장 중 / 배송 중. 배송 중이면 "택배사 · 송장 번호 · 복사 · 배송 조회"(택배사 조회 페이지로 이동).
11. **SCR-30 농가**: 프로필은 줄 목록(농가 이름·지역·소개 ›), 누르면 값 하나만 고치는 화면. 농가 링크는 글자 한 줄 + 복사·보내기.
12. **SCR-22 현황**: 큰 제목 대신 농가 사진 띠(200)에 농가 이름과 "오늘 할 일 n". 할 일 3줄은 34 숫자(1.2: 22~34 요약). 예약 수량은 단계마다 옵션별로 보인다. "출하 처리" 버튼은 없고 할 일 "출하할 주문"이 대신한다.
13. **SCR-11 결제**: Mock 성공·실패 토글은 점선 상자에 "개발용 · 실제 서비스에는 없음" 표시.
14. **계정 완전 분리**: 소비자와 생산자는 계정이 따로다. 로그인은 앱별로 소비자 SCR-05(소비자 테스트 계정만), 생산자 SCR-19(생산자 테스트 계정만 + "농가로 가입 신청" 링크). SCR-20 가입 신청이 생산자 계정 만들기를 겸하고 대표자 이름을 함께 받는다. 소비자 SCR-17의 "농가로 시작하기"는 "생산자 앱은 따로 가입해요" 시트를 거쳐 생산자 앱 가입 신청으로 간다.

## 예시 데이터 (보고서 3절 시드 기준)

모든 화면과 Mock 시드는 이 표를 따른다. 오늘 = 2026년 10월 7일(수).

| 항목 | 값 |
| --- | --- |
| 상품 | 강씨네 귤밭(제주 서귀포, 팔로워 128명) · 하우스 감귤, 옵션 5kg / 10kg, 받는 시기 11월 10일~20일, 지연 환불 기한 11월 30일 |
| 10월 1일~12일 (지금) | 5kg 29,000원 · 80박스 / 10kg 55,000원 · 20박스 |
| 10월 13일~11월 5일 | 5kg 33,000원 · 60박스 / 10kg 62,000원 · 25박스 |
| 11월 6일~9일 | 5kg 36,000원 · 40박스 / 10kg 68,000원 · 15박스 |
| 예약 | 37명, 40건. 5kg 34건 38박스(42박스 남음), 10kg 6건 6박스(14박스 남음) |
| 주문 상태 | 예약 완료 30건, 출하 준비 7건, 출하 3건 (합 40) |
| 김민지 주문 | FC-1007-0042, 5kg × 2, 10월 7일 예약, 예약 완료. 출하 준비 목록 예시는 10월 6일까지 들어온 주문만 쓴다 |
| 생산자 현황 | 답변이 필요한 대화 3, 출하할 주문 7, 승인 대기 상품 1 → 오늘 할 일 11 |
| 당도 | 예상 12Brix, 실측 11.8Brix(10월 5일), 당도 기록 5회 |
| 테스트 계정 | 소비자 앱: 김민지, 이서준 · 생산자 앱: 강영수(승인), 오미숙(확인 중), 박순자(반려), 최태호(정지), 신규 생산자(농가 없음, 가입 신청 시험용). 두 앱 계정은 섞이지 않는다 |
| 요일 | 10월 5일 (월), 6일 (화), 7일 (수) |

## 화면 목록

### 소비자 앱

| 프레임 | 파일 | 크기 |
| --- | --- | --- |
| SCR-01 홈·발견 | [screens/scr-01.html](screens/scr-01.html) | 390×1300 |
| SCR-02 농가 목록 | [screens/scr-02.html](screens/scr-02.html) | 390×1040 |
| SCR-03 농가 페이지 | [screens/scr-03.html](screens/scr-03.html) | 390×2060 |
| SCR-04 · 시트 옵션·수량 | [screens/scr-04-sheet.html](screens/scr-04-sheet.html) | 390×844 |
| SCR-04 상품 상세 | [screens/scr-04.html](screens/scr-04.html) | 390×2336 |
| SCR-05 로그인 | [screens/scr-05.html](screens/scr-05.html) | 390×844 |
| SCR-10 주문서 | [screens/scr-10.html](screens/scr-10.html) | 390×1720 |
| SCR-11 결제 | [screens/scr-11.html](screens/scr-11.html) | 390×844 |
| SCR-12 주문 완료 | [screens/scr-12.html](screens/scr-12.html) | 390×1000 |
| SCR-13 내 주문 | [screens/scr-13.html](screens/scr-13.html) | 390×844 |
| SCR-14 주문 상세 | [screens/scr-14.html](screens/scr-14.html) | 390×1140 |
| SCR-15 채팅 (1:1) | [screens/scr-15.html](screens/scr-15.html) | 390×844 |
| SCR-16 농가 1:1 채팅 | [screens/scr-16.html](screens/scr-16.html) | 390×960 |
| SCR-17 내 정보 | [screens/scr-17.html](screens/scr-17.html) | 390×1100 |
| SCR-18 소식방 목록 | [screens/scr-18.html](screens/scr-18.html) | 390×844 |
| SCR-18 · 소식방 | [screens/scr-18-room.html](screens/scr-18-room.html) | 390×1240 |
| SCR-32 주문 문제 문의 | [screens/scr-32.html](screens/scr-32.html) | 390×904 |

### 생산자 앱

| 프레임 | 파일 | 크기 |
| --- | --- | --- |
| SCR-19 로그인 (생산자 앱) | [screens/p-scr-19.html](screens/p-scr-19.html) | 390×844 |
| SCR-20 가입 신청 | [screens/p-scr-20.html](screens/p-scr-20.html) | 390×1300 |
| SCR-21 승인 대기 | [screens/p-scr-21.html](screens/p-scr-21.html) | 390×844 |
| SCR-22 현황 | [screens/p-scr-22.html](screens/p-scr-22.html) | 390×1480 |
| SCR-23 상품 목록 | [screens/p-scr-23.html](screens/p-scr-23.html) | 390×980 |
| SCR-24 AI 상품 초안 | [screens/p-scr-24.html](screens/p-scr-24.html) | 390×844 |
| SCR-24 · 초안 결과 | [screens/p-scr-24-result.html](screens/p-scr-24-result.html) | 390×1200 |
| SCR-25 상품 편집 | [screens/p-scr-25.html](screens/p-scr-25.html) | 390×2340 |
| SCR-25 · 판매 설정 | [screens/p-scr-25-sales.html](screens/p-scr-25-sales.html) | 390×1640 |
| SCR-25 · 상품 상세 편집 | [screens/p-scr-25-detail.html](screens/p-scr-25-detail.html) | 390×2880 |
| SCR-26 예약 기간·가격·물량 | [screens/p-scr-26.html](screens/p-scr-26.html) | 390×2180 |
| SCR-27 소식 올리기 | [screens/p-scr-27.html](screens/p-scr-27.html) | 390×1420 |
| SCR-28 농가 채팅 (1:1) | [screens/p-scr-28.html](screens/p-scr-28.html) | 390×844 |
| SCR-28 · 자기 소식방 | [screens/p-scr-28-room.html](screens/p-scr-28-room.html) | 390×1320 |
| SCR-29 · 시트 출하 확인 | [screens/p-scr-29-sheet.html](screens/p-scr-29-sheet.html) | 390×844 |
| SCR-29 출하 처리 | [screens/p-scr-29.html](screens/p-scr-29.html) | 390×1180 |
| SCR-30 농가 프로필·링크 | [screens/p-scr-30.html](screens/p-scr-30.html) | 390×980 |
| SCR-30 · 농가 상세 편집 | [screens/p-scr-30-detail.html](screens/p-scr-30-detail.html) | 390×1360 |
| SCR-31 AI 응답 설정 | [screens/p-scr-31.html](screens/p-scr-31.html) | 390×2020 |
| SCR-33 환경설정 | [screens/p-scr-33.html](screens/p-scr-33.html) | 390×844 |

### 상태 프레임·시트

| 프레임 | 파일 | 크기 |
| --- | --- | --- |
| SCR-01 · 네트워크 오류 | [screens/s-01-error.html](screens/s-01-error.html) | 390×1260 |
| SCR-01 · 로딩 | [screens/s-01-loading.html](screens/s-01-loading.html) | 390×844 |
| SCR-02 · 검색 결과 없음 | [screens/s-02-noresult.html](screens/s-02-noresult.html) | 390×844 |
| SCR-03 · 찾을 수 없는 농가 | [screens/s-03-notfound.html](screens/s-03-notfound.html) | 390×844 |
| SCR-03 · 팔로우 해제 토스트 | [screens/s-03-unfollowed.html](screens/s-03-unfollowed.html) | 390×844 |
| SCR-03 · 팔로잉 | [screens/s-03-following.html](screens/s-03-following.html) | 390×844 |
| SCR-04 · 판매 중이 아님 | [screens/s-04-ended.html](screens/s-04-ended.html) | 390×844 |
| SCR-04 · 이번 기간 품절 | [screens/s-04-soldout.html](screens/s-04-soldout.html) | 390×844 |
| SCR-05 · 비로그인 관문 | [screens/s-05-gate.html](screens/s-05-gate.html) | 390×844 |
| SCR-10 · 결제 중 기간·가격이 바뀜 | [screens/s-10-stagechanged.html](screens/s-10-stagechanged.html) | 390×1820 |
| SCR-10 · 도서산간 추가 운임 | [screens/s-10-remote.html](screens/s-10-remote.html) | 390×1760 |
| SCR-10 · 동의 전 | [screens/s-10-noconsent.html](screens/s-10-noconsent.html) | 390×1720 |
| SCR-10 · 새 주소 입력 | [screens/s-10-address.html](screens/s-10-address.html) | 390×844 |
| SCR-10 · 첫 주문(배송지 없음) | [screens/s-10-noaddr.html](screens/s-10-noaddr.html) | 390×1720 |
| SCR-11 · 결제 실패 | [screens/s-11-fail.html](screens/s-11-fail.html) | 390×920 |
| SCR-12 · 상세 조회 실패 | [screens/s-12-detailfail.html](screens/s-12-detailfail.html) | 390×1000 |
| SCR-13 · 빈 탭 | [screens/s-13-empty.html](screens/s-13-empty.html) | 390×844 |
| SCR-14 · 받는 시기 변경 | [screens/s-14-window.html](screens/s-14-window.html) | 390×1220 |
| SCR-14 · 배송 완료 | [screens/s-14-delivered.html](screens/s-14-delivered.html) | 390×1140 |
| SCR-14 · 배송 중 | [screens/s-14-shipped.html](screens/s-14-shipped.html) | 390×1180 |
| SCR-14 · 수확·포장 중 | [screens/s-14-preparing.html](screens/s-14-preparing.html) | 390×1140 |
| SCR-14 · 시트 예약 취소 확인 | [screens/s-14-cancelsheet.html](screens/s-14-cancelsheet.html) | 390×844 |
| SCR-14 · 환불됨 | [screens/s-14-refunded.html](screens/s-14-refunded.html) | 390×1140 |
| SCR-15 · 1:1 대화 없음 | [screens/s-15-empty.html](screens/s-15-empty.html) | 390×844 |
| SCR-17 · 배송지 관리 | [screens/s-17-addresses.html](screens/s-17-addresses.html) | 390×844 |
| SCR-17 · 시트 농가로 시작하기 | [screens/s-17-producer.html](screens/s-17-producer.html) | 390×844 |
| SCR-17 · 시트 배송지 삭제 확인 | [screens/s-17-deletesheet.html](screens/s-17-deletesheet.html) | 390×844 |
| SCR-18 · 소식 없음 | [screens/s-18-nofollow.html](screens/s-18-nofollow.html) | 390×844 |
| SCR-19 · 생산자 정지 안내 | [screens/s-19-suspended.html](screens/s-19-suspended.html) | 390×844 |
| SCR-21 · 반려 | [screens/s-21-rejected.html](screens/s-21-rejected.html) | 390×844 |
| SCR-21 · 시트 신청 내용 | [screens/s-21-application.html](screens/s-21-application.html) | 390×844 |
| SCR-23 · 작성 중 필터 | [screens/s-23-filter.html](screens/s-23-filter.html) | 390×960 |
| SCR-24 · AI 실패 | [screens/s-24-fail.html](screens/s-24-fail.html) | 390×900 |
| SCR-24 · AI 처리 중 | [screens/s-24-loading.html](screens/s-24-loading.html) | 390×844 |
| SCR-25 · 공급 물량 신청 꺼짐 | [screens/s-25-disabled.html](screens/s-25-disabled.html) | 390×2320 |
| SCR-25 · 시트 기간 선택 | [screens/s-25-datesheet.html](screens/s-25-datesheet.html) | 390×844 |
| SCR-25 · 시트 받는 시기 변경 안내 | [screens/s-25-windowsheet.html](screens/s-25-windowsheet.html) | 390×844 |
| SCR-25 · 시트 저장 안 하고 나가기 | [screens/s-25-leavesheet.html](screens/s-25-leavesheet.html) | 390×844 |
| SCR-25 · 물량 추가 심사 중 | [screens/s-25-salespending.html](screens/s-25-salespending.html) | 390×1760 |
| SCR-25 · 시트 판매 중지 확인 | [screens/s-25-pausesheet.html](screens/s-25-pausesheet.html) | 390×844 |
| SCR-26 · 검증 오류 | [screens/s-26-error.html](screens/s-26-error.html) | 390×1120 |
| SCR-26 · 시트 기간 겹침 오류 | [screens/s-26-datesheet.html](screens/s-26-datesheet.html) | 390×844 |
| SCR-27 · 첨부 오류 | [screens/s-27-attacherror.html](screens/s-27-attacherror.html) | 390×1560 |
| SCR-28 · 답변 필요 없음 | [screens/s-28-empty.html](screens/s-28-empty.html) | 390×844 |
| SCR-28 · 1:1 상세 | [screens/s-28-chat.html](screens/s-28-chat.html) | 390×1440 |
| SCR-29 · 시트 택배사·송장 번호 입력 | [screens/s-29-invoice.html](screens/s-29-invoice.html) | 390×844 |
| SCR-29 · 출하할 주문 없음 | [screens/s-29-empty.html](screens/s-29-empty.html) | 390×844 |
| SCR-30 · 소개 고치기 | [screens/s-30-edit.html](screens/s-30-edit.html) | 390×844 |
| SCR-30 · 상세 미리보기 | [screens/s-30-detail-preview.html](screens/s-30-detail-preview.html) | 390×1760 |
| 공통 · 권한 오류 | [screens/s-403.html](screens/s-403.html) | 390×844 |

### 흐름도

| 프레임 | 파일 | 크기 |
| --- | --- | --- |
| F-1 생산자 가입·상품 등록 | [screens/f-1.html](screens/f-1.html) | 2980×1120 |
| F-2 소비자 예약 주문 | [screens/f-2.html](screens/f-2.html) | 2380×1120 |
| F-3 질문 · AI 답 · 농가 답장 | [screens/f-3.html](screens/f-3.html) | 1480×1120 |
| F-4 수확 · 출하 · 배송 · 구매 확정 | [screens/f-4.html](screens/f-4.html) | 1780×1120 |
| F-5 취소 · 환불 · 받는 시기 변경 | [screens/f-5.html](screens/f-5.html) | 1180×1120 |

### PC · 공유 미리보기 · 아이콘

| 프레임 | 파일 | 크기 |
| --- | --- | --- |
| PC 화면 · 최대 폭 480 | [screens/pc.html](screens/pc.html) | 1440×960 |
| 공유 미리보기 · 기본 | [screens/share-default.html](screens/share-default.html) | 1200×630 |
| 공유 미리보기 · 농가 링크 | [screens/share-farm.html](screens/share-farm.html) | 1200×630 |
| 앱 아이콘 · 파비콘 | [screens/icons.html](screens/icons.html) | 1400×1480 |

### 기타

| 프레임 | 파일 | 크기 |
| --- | --- | --- |
| 디자인 시스템 | [screens/ds.html](screens/ds.html) | 1400×4700 |
| 표지 · 화면 체크리스트 | [screens/cover.html](screens/cover.html) | 1240×1880 |

### 제안 보드 (승인 전)

원본은 `proposals/`에 있고, 캔버스에는 `screens/proposal-boards/`의 틀이 원본을 불러와 보인다(Easel은 `screens/` 아래만 읽는다). 승인되기 전에는 위 규칙·토큰을 바꾸지 않는다.

| 프레임 | 파일 | 크기 |
| --- | --- | --- |
| 브랜드 아이덴티티 진단 · 방향 A 팬클럽 / B 수확 시계 / C 산지 서명 (DEV-311) | [proposals/dev-311-brand-audit.html](proposals/dev-311-brand-audit.html) · [proposals/dev-311-brand-directions.html](proposals/dev-311-brand-directions.html) | 1320×3300 · 1380×8400 |
| 브랜드 통합안: A 팬클럽 + B 가격 계단, 승인된 DEV-268 UX 위 (DEV-311) | [proposals/dev-311-brand-integrated.html](proposals/dev-311-brand-integrated.html) | 1380×24600 |
| 협업 지도 v2: 진단 · 방향 · 디자인 무브 · 결정 / 시안 캡처 · 전후 / 시안 페이지 (DEV-437) | [proposals/DEV-437/redesign-v2.html](proposals/DEV-437/redesign-v2.html) · [proposals/DEV-437/redesign-v2-compare.html](proposals/DEV-437/redesign-v2-compare.html) · [proposals/DEV-437/redesign-v2-page.html](proposals/DEV-437/redesign-v2-page.html)(한국어판 사본, 원본 `docs/collaboration/ko/index.html`) | 1400×12890 · 1400×15100 · 1280×10200 |
| 협업 지도 영어판(기본) 사본 (DEV-437, 2026-11-27, 원본 `docs/collaboration/index.html`, 공개 `/collaboration/`) | [proposals/DEV-437/redesign-v2-page-en.html](proposals/DEV-437/redesign-v2-page-en.html) | 1280×12280 |
| 협업 지도 단계 이동·EN \| 한국어, 넓은 화면은 아래 가운데 조작부 (DEV-437, 2026-11-27 오너 요청·피드백) | [proposals/DEV-437/nav-and-switch.html](proposals/DEV-437/nav-and-switch.html) | 1400×22420 |
| 소비자 환영 화면(`/welcome`): 지금 \| 시안 A 주황 + 아치 사진(추천) · B 사진 전면 · C 크림 + 일러스트, 흐름·규칙 (DEV-525) | [proposals/dev-525-welcome-screen.html](proposals/dev-525-welcome-screen.html) | 1440×4504 |
| 소비자 홈 ‘농가 둘러보기’ 가로 목록: 지금 \| 시안 A 사진 카드 · B 동그란 사진(결정 12/2), 구현 캡처 (DEV-532) | [proposals/dev-532-home-farm-row.html](proposals/dev-532-home-farm-row.html) | 1440×3300 |
| 생산자 앱 기다리는 화면(첫 실행·현황·주문 목록·채팅): 지금 캡처 \| 안 A 모양 먼저(추천) · B 마지막 값 먼저 · C 틀 + 한 줄 (DEV-583) | [proposals/DEV-583/dev-583-producer-loading.html](proposals/DEV-583/dev-583-producer-loading.html) | 1724×7990 |
| 관리자 웹 ‘농가’ 메뉴: 지금 · 흐름 · 농가 목록 · 농가 상세(운영자 내용·프로필 고치기와 대리 로그인 진입 자리) · 상태 바꾸기 확인 창 · 농가에게 보이는 문장 · 결정 Q1~Q6(12/10 승인, 운영자 판매 일시 중지는 뺌), 7장 (DEV-600) | [proposals/DEV-600/01-now.html](proposals/DEV-600/01-now.html) ~ [07-decisions.html](proposals/DEV-600/07-decisions.html) | 1440×1963 · 1129 · 1418 · 2251 · 2326 · 1665 · 1710 |

## 스펙 1.2~1.5 반영 (SWPP-83)

DEV-3(#38~#45)이 글로 정해 두었던 1.2 레이아웃·1.3 레이아웃·1.4 물량 승인을 위 규칙과 화면 목록에 옮겨 그렸다. 기능 기준은 [1.2 계약](../spec/contracts-1.2.md), [화면 구조 1.3](../spec/navigation-1.3.md), [공급 계약 1.4](../spec/capacity-1.4.md), [상세·소식방 1.5](../spec/storefront-1.5.md)이고, 화면·문구·크기는 이 폴더를 따른다.

- 새 프레임: SCR-18 소식방, SCR-32 주문 문제 문의, SCR-13 빈 탭, SCR-25 판매 설정·상품 상세 편집·물량 추가 심사 중·판매 중지 시트, SCR-23 작성 중 필터, SCR-28 자기 소식방, SCR-30 농가 상세 편집·상세 미리보기, SCR-31 AI 응답 설정, SCR-33 환경설정.
- 없앤 프레임: SCR-03 · 소식 선택(1.5에서 농가 페이지의 소식 탭이 소식방으로 옮겨감).
- 360/390/430/1440px에서 가로 넘침, 긴 상품명·큰 숫자·사진 여러 장·빈 상태·오류·로딩·키보드를 확인한다. 입력창·키보드·탭 바가 메시지나 저장 버튼을 가리지 않게 안전 영역과 실제 하단 높이를 반영한다.

참고: [Bubble 공식 소개](https://www.dear-u.co/en/pages/business_bubble.php)의 대화 구성, [공식 화면 예시](https://www.dear-u.co/images/renew/sub/bubbleApp03_en.jpg). 자산·로고를 복제하지 않고 Farmclub의 비공개 답장 규칙을 적용한다. 판매 총 한도와 구매 한도 구분은 [Coupang 공식 상품 API](https://developers.coupang.com/ko/api/products/querying-product)의 별도 항목을 참고했다. 실제 기능 기준은 [1.2 계약](../spec/contracts-1.2.md)이다.

- **첫 예약 동선 점검(DEV-268, 제안 단계·승인 전)**: 공유 링크·홈 → 상품 → 로그인 → 주문서 → 입금 안내 → 내 주문을 390 비로그인 첫 방문자로 점검한 문제 18개와 개선 제안 7개(before 캡처 | after 목업). 제안 보드 [proposals/dev-268-first-reservation-audit.html](proposals/dev-268-first-reservation-audit.html), 캔버스 보드 `screens/dev-268-first-reservation-audit.html`(원본을 불러오는 틀)
