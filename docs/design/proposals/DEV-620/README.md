# 상품 정보 입력 · 공개 전 확인

2026-12-13 사용자가 필드 표/롤아웃과 이 폴더의 HTML 제안 구성을 승인했다. 구현 PR의 최종 검토·머지는 별도 확인한다.

기존 상품 정보에 품목/기타 작물명, 품질·선별 기준, 포장 구성, 선택 실제 측정일과 직접 확인을 모았다. 기존 상품명·품종·원산지·보관 입력을 유지한다. private 저장은 필수 누락과 부분 날짜를 보존하고, 공개 오류는 칸 옆에 표시해 첫 오류로 이동한다. 운임/중량 오류는 기존 판매 조건 카드와 입력에서 복구한다.

캡처는 private local API와 seed/명시적 시험 사실을 사용하는 390×844 브라우저다. 실제 판매 상품의 품질을 주장하지 않는다.

- [before-390.png](before-390.png): 변경 전 상품 정보.
- [after-enabled-390.png](after-enabled-390.png) / [after-disabled-390.png](after-disabled-390.png): 같은 새 정보 칸의 양 모드 구현.
- [error-enabled-390.png](error-enabled-390.png) / [error-disabled-390.png](error-disabled-390.png): 첫 누락 칸의 오류와 입력 보존.
- [confirmation-enabled-390.png](confirmation-enabled-390.png) / [confirmation-disabled-390.png](confirmation-disabled-390.png): 실제 측정일·직접 확인 영역.

새 필드는 자동 AI 확인값으로 채우지 않는다. 예상 Brix를 저장해도 측정값으로 바꾸지 않으며 등록일을 측정일로 쓰지 않는다. Unicode 길이는 code point로 센다. radio/checkbox의 선택은 체크 표시와 aria-checked로 전달한다. 키보드로 입력·선택하고 첫 오류에 focus/scroll할 수 있다.

Figma v6 동기화는 기존 베타 화면 후속 이슈에 범위를 추가했다. 동기화 완료를 주장하지 않는다. 소비자 상세 정보 배치는 별도 표시 작업 범위다.
