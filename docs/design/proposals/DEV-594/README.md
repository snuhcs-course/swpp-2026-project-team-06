# DEV-594 못 읽은 자료 안내 카드

확인 화면(composer) 맨 위, 판매 요청을 막는 "못 읽은 자료" 카드. 캡처는 `scripts/e2e/source-unreadable-material.spec.ts`가 같은 데이터(분석 자료 사진 1장이 `IMAGE_LIMIT`로 실패)로 찍었다(`FARMCLUB_CAPTURE_DIR`, 폭 430, 2배율, `FARMCLUB_CAPTURE_SCREEN=1`이면 화면 전체도).

| 전 | 후 |
| --- | --- |
| ![before](before.png) | ![after](after.png) |
| ![before screen](before-screen.png) | ![after screen](after-screen.png) |

- 전: 어느 파일인지 말하지 않고, 다시 읽을 수 없는 오류라 회색 버튼만 남는다. 농가가 빠져나갈 길이 없다.
- 후: 썸네일, 파일 이름과 쉬운 사유, 자료마다 '이 자료 빼기'. 다시 읽을 부분이 있을 때만 '다 못 읽은 부분 다시 읽기'가 보인다.
- 승인: 진우(작성자)가 12/8 대화에서 파일 이름을 보이고 카드에서 바로 빼는 방향을 승인했다. 썸네일은 진우가 다시 요청해 넣었다(준비 전에 실패한 사진은 올린 파일로 그림). 판매 요청을 막지 않게 바꾸는 일은 범위 밖(PM 결정 필요).
