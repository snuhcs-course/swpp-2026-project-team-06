# 상품 정보 계약 — 현재 동작 근거

> DEV-619 승인안 조사를 위한 기록. 아래는 현재 코드·실행 결과이고, [제안](./product-information-v1.md)의 새 요구와 구분한다. 실제 운영 DB·실제 농가 정보는 조사·수정하지 않았다.

## 현재 코드에서 확인한 것

| 근거 | 현재 동작 | 계약 결정에 주는 의미 |
| --- | --- | --- |
| server/app/catalog/service.py missing_fields | 상품명·품종·원산지·보관·중량 옵션·받는 시기·최대 지연일·모든 기간 가격의 존재 검사. 설명·품질·포장·Brix는 필수가 아님 | 본문이 빈약해도 이 검사만으로는 걸리지 않음. 이야기를 단순 필수화할지 구매 사실을 요구할지 결정 필요 |
| 같은 함수의 문자열 검사 | name/variety/origin은 trim, storage는 truthiness 검사 | 공백 storage는 누락으로 잡히지 않는 차이가 있음. 제안은 모든 필수 문자열의 trim 의미를 통일 |
| 같은 파일 create_product | 농가 지역/이름을 원산지/생산자에 복사하고 '출하 당일'·일반 보관 안내를 기본값으로 둠 | 필드 존재가 생산자 확인을 증명하지 않음. 출처·확인과 자동 기본값을 구분해야 함 |
| 같은 파일 apply_patch | measured_brix 변경 시 measured_brix_at=now() | 현재 타임스탬프는 저장 시각이다. 실제 측정일로 추정해 소급 작성하면 안 됨 |
| server/app/catalog/schemas.py ProductPatch/ProductInfo | categoryCode·qualitySummary·packagingSummary·measuredBrixOn 필드는 없음. 원산지/보관 등은 문자열, 판매 설정은 별도 | 제안의 새 필드/API는 아직 구현되지 않음. 이름만 붙인다고 데이터가 생기지 않음 |
| server/app/source_analysis/schemas.py | qualityEvidence/productionProcess/packagePhoto/delivery/storage 등 선택 모듈과 숨김 그룹 | 숨긴 모듈·제목·사진만으로 필수 품질/포장 사실의 공개 표시를 보장할 수 없음 |
| packages/ui/src/ProductPage.tsx | moduleDetail이 있으면 ModuleStory, 아니면 detailContent/description fallback | 데이터가 없는 문제와 있는 정보의 표시/숨김 문제를 따로 점검해야 함 |
| server/app/core/detail.py | text 제목 또는 본문, 최대 30블록/제목100/본문3000/alt200. 제목만 있는 블록도 유효 | 블록 존재 검사만 새 필수 사실을 증명하지 못함 |
| server/app/catalog/service.py validate_stages | 같은 옵션의 새 저장 가격은 엄격히 증가, 기간 겹침 금지·마지막 예약<배송 시작 | 구형 같은 가격 표시 방어를 새 저장 허용 정책으로 해석하지 않음 |
| FEAT-04 / source-integration / capacity-1.4 | 첫 공급 신청·대표사진 검사·공개 apply-all/직접 fallback·기존 주문 잠금/버전 등 경로가 나뉨 | 검사 하나만 추가해서는 경로 일치를 보장하지 못함. 모든 공개 진입 경로를 후속 검증 표에 포함 |

## 실행한 진단

현재 service.missing_fields를 그대로 불러와 가상의 메모리 객체를 전달했다. DB 저장·운영 요청은 없다. 구매 필드의 존재를 갖춘 같은 객체에서 설명·품질·포장·대표사진을 넣지 않았고, 보관 값만 바꿨다.

| 가상 입력 | 현재 missingFields 결과 |
| --- | --- |
| 설명/품질/포장/사진 없음, 기존 8개 검사에 필요한 값만 존재 | 빈 배열 |
| 보관="" | 보관 방법 |
| 보관="   " | 빈 배열 |

이 진단은 missing_fields 하나의 범위만 확인한다. 대표사진 검사는 다른 공개 반영 경로에 있으므로 **'모든 공개 경로가 사진 없이 통과한다'는 결론이 아니다.** 진단은 새 v1 검증의 테스트가 아니다.

## 기존 회귀 검증

- 환경: 전용 로컬 PostgreSQL/DB와 설치된 의존성. 외부 AI 공급자 호출이나 운영 데이터 쓰기 없음.
- `cd server && uv run pytest tests/test_catalog.py tests/test_source_integration.py -q`: **74 passed**, 직후 같은 묶음 재실행 **74 passed**. 최초 조사 기준은 main a0261d07이며, 이후 main을 통합하면 API 파일 변경 여부와 브라우저 결과를 함께 기록한다.
- 이 테스트는 현재 상품 편집·공개·대표사진·권한·원문·주문 보존 계약의 회귀 근거다. 새 품목별 필수 정보 규칙을 구현했다고 해석하지 않는다.
- 기존 브라우저 흐름 반복 결과와 PR 문서 리뷰는 최종 검증 후 아래에 덧붙인다.

## 확인하지 않은 것

- 실제 베타 상품의 DB 값·사실 여부·실제 판매 상태.
- 새 필수 정보 API/화면/마이그레이션의 구현·검증·배포.
- 생산자 사실 확인이나 제품·엔지니어링의 계약 승인. 문서의 추천안을 승인 완료로 취급하지 않는다.
