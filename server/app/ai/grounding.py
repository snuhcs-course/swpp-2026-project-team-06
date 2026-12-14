"""AI draft and answer grounding helpers for Korean product facts."""

import calendar
import re
from collections.abc import Iterable
from datetime import date, timedelta
from typing import Any

from app.ai.schemas import DraftExtraction, Evidence
from app.core import masking

_WEIGHT = re.compile(
    r"(?P<value>\d+(?:\.\d+)?)\s*(?:kg|키로그램|킬로그램|키로|킬로)(?![가-힣a-z])",
    re.IGNORECASE,
)
_PRICE = re.compile(
    r"\d+(?:\.\d+)?\s*만\s*원|\d[\d,]*(?:\.\d+)?\s*원|"
    r"(?:가격|할인|흥정|깎아|네고)",
    re.IGNORECASE,
)
_RESERVATION_PERIOD = re.compile(r"예약\s*(?:기간|마감|시작|종료|접수)|\d+\s*차\s*예약")
_CONTACT_OR_ACCOUNT = re.compile(r"(?:연락처|전화|휴대폰|계좌|입금)\s*[:：]?")
_DELIVERY_CONTEXT = re.compile(r"배송|도착|수령|받는|받을|출하")
# 문장·구절 경계. 소수점(5.0키로)과 천 단위 쉼표(3,000)는 나누지 않는다.
_CLAUSE_BREAK = re.compile(r"[\n!?;]|[.,](?!\d)")
# 당도 숫자는 "당도 12", "Brix 12", "브릭스 12", "12브릭스"와 그 범위("11~12브릭스") 형태만 본다.
# 중량·금액·개수·날짜 단위가 붙은 숫자는 제외한다(DEV-228).
_NOT_OTHER_UNIT = r"(?![\d.])(?!\s*(?:kg|키로|킬로|원|개|박스|상자|과|년|월|일|%))"
_BRIX_NUMBER = r"(?<![\d.])(\d+(?:\.\d+)?)"
_BRIX_UNIT = r"(?:브릭스|brix)"
# 단위가 숫자 뒤에 붙은 "12브릭스 내외, 3일" 같은 문장에서 뒤 숫자를 당도로 읽지 않는다.
_BRIX_KEYWORD = r"(?:당도|(?<![\d.])(?<![\d.]\s)" + _BRIX_UNIT + r")"
# 앞서 읽은 범위 자리를 막아 둔 표시. 키워드 뒤 간격이 이 자리를 넘지 않는다.
_BRIX_USED = "\x00"
_BRIX_GAP = r"[^\d\x00]{0,12}"
_BRIX_DASH = r"\s*[~～\-–]\s*"
_BRIX_HIGH = r"(\d+(?:\.\d+)?)"
_BRIX_RANGES = (
    re.compile(
        _BRIX_KEYWORD + _BRIX_GAP + _BRIX_NUMBER + _BRIX_DASH + _BRIX_HIGH + _NOT_OTHER_UNIT,
        re.IGNORECASE,
    ),
    re.compile(
        _BRIX_NUMBER + r"\s*" + _BRIX_UNIT + r"?" + _BRIX_DASH + _BRIX_HIGH + r"\s*" + _BRIX_UNIT,
        re.IGNORECASE,
    ),
)
# 범위로 읽히지 않은 "5-10kg"의 앞 숫자는 값 하나로도 읽지 않는다.
_NOT_RANGE = r"(?!" + _BRIX_DASH + r"\d)"
_BRIX_SINGLES = (
    re.compile(
        _BRIX_KEYWORD + _BRIX_GAP + _BRIX_NUMBER + _NOT_OTHER_UNIT + _NOT_RANGE, re.IGNORECASE
    ),
    re.compile(_BRIX_NUMBER + r"\s*" + _BRIX_UNIT, re.IGNORECASE),
)
_ISO_DATE = re.compile(r"(?P<year>20\d{2})[-./](?P<month>\d{1,2})[-./](?P<day>\d{1,2})")
_KOREAN_DATE = re.compile(
    r"(?:(?P<year>20\d{2})\s*년\s*)?(?P<month>\d{1,2})\s*월\s*(?P<day>\d{1,2})\s*일"
)
_KOREAN_RANGE = re.compile(
    r"(?:(?P<year>20\d{2})\s*년\s*)?(?P<month>\d{1,2})\s*월\s*"
    r"(?P<start>\d{1,2})\s*(?:일)?\s*[~～\-–]\s*(?P<end>\d{1,2})\s*일"
)
_VAGUE_DATE = re.compile(r"(?P<month>\d{1,2})\s*월\s*(?P<bucket>초순|중순|하순)")
_NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?")
_FIRST_PERSON_FARMER = re.compile(
    r"저희\s*(?:가|는|농장|농가)|제가\s*(?:직접|키운|재배)|우리\s*(?:농장|농가)|"
    r"\b(?:our farm|we (?:grow|harvest|ship)|we ourselves)\b",
    re.IGNORECASE,
)
_UNSAFE_MODEL = re.compile(
    r"환불|보상|농약|재배|유기농|항의|불만|흥정|할인|깎|네고|"
    r"파손|상했|썩|맛있|달콤|새콤|신맛|신선|최상|최고급|품질이?\s*(?:좋|나쁘)|"
    r"배송.{0,8}(?:확정|보장|약속)|"
    r"(?:확정|보장|약속).{0,8}(?:배송|도착)"
)
# 근거에 없다고 말하거나 판매자 문의로 돌리는 답은 전달 대상이다(FEAT-13 정상 흐름 3, DEV-47).
_NON_ANSWER = re.compile(
    r"(?:정보|내용|데이터|근거|항목)(?:이|가|에|에는|은|는|도)?\s*(?:[가-힣]+\s+)?"
    r"(?:없(?!이)|부재|명시되어\s*있지\s*않|포함되(?:어\s*있)?지\s*않)|"
    r"(?:답|안내|확인|알려)[가-힣]{0,6}\s*수\s*(?:가\s*)?없|"
    r"(?:판매자|농가|생산자|농장)(?:에게|께|에)\s*(?:직접\s*)?(?:문의|확인|연락)|"
    r"죄송|모르겠|"
    r"\b(?:no information|not (?:provided|available|specified)|cannot answer|"
    r"contact the (?:seller|farm))\b",
    re.IGNORECASE,
)


# 채팅 답에 쓸 수 있는 공개 판매 페이지 섹션과 소비자에게 보이는 섹션 이름(DEV-510, PM 제안 12/3).
# 맛(taste)·품질 근거(qualityEvidence)·재배 과정(productionProcess)은 전달 주제(M-07)라 뺀다.
PAGE_MODULES = {
    "composition": "받으실 구성",
    "pieceCount": "들어 있는 개수",
    "specification": "크기·규격",
    "storage": "보관 방법",
    "delivery": "포장과 배송",
    "appearanceFaq": "겉모습 안내",
    "support": "구매 전 확인",
}
# 섹션 하나에서 모델에 보내는 글 길이 상한(문단 단위). 7.5초 응답 한도(N-04)를 지키기 위해서다
PAGE_TEXT_LIMIT = 800
# 중량이 그 상품의 구성을 뜻하는 섹션. 포장재·아이스팩 무게가 나오는 배송·보관 글은 견주지 않는다
_PAGE_WEIGHT_MODULES = {"composition", "pieceCount", "specification"}
# 페이지 글의 중량은 "3kg입니다"·"2.5kg씩"처럼 한글이 붙어도 읽는다. "1kg당"은 단가라 뺀다
_PAGE_WEIGHT = re.compile(
    r"(?P<value>\d+(?:\.\d+)?)\s*(?:kg|키로그램|킬로그램|키로|킬로)(?![a-z]|당|미터)", re.IGNORECASE
)
# "3만원"·"3천원"·"2천5백원" 같은 한글 금액
_KOREAN_AMOUNT = re.compile(
    r"(?:(?P<man>\d+(?:\.\d+)?)\s*만)?\s*(?:(?P<cheon>\d+)\s*천)?\s*(?:(?P<baek>\d+)\s*백)?\s*원"
)
_NOT_FREE = r"(?!\s*(?:이|은|는|가)?\s*(?:아니|아님|안\s*[돼됩]|불가))"
_FREE_SHIPPING = re.compile(rf"무료\s*배송{_NOT_FREE}|배송비\s*(?:는|가)?\s*(?:없|무료{_NOT_FREE})")
# 배송 기간과 견줄 날짜는 보내는·받는 때를 말하는 구절의 날짜뿐이다(주문 마감일 등은 아님)
_PAGE_DELIVERY_CONTEXT = re.compile(r"배송|발송|출고|출하|도착|수령|받|보내|보냅|보낼|보낸")
_PAGE_KEYWORDS = {
    "composition": re.compile(r"구성|들어|중량|무게|용량|박스|상자|세트|몇\s*(?:kg|키로|킬로)"),
    "pieceCount": re.compile(r"몇\s*(?:개|과|알)|개수|갯수|수량|과수|들어"),
    "specification": re.compile(r"크기|사이즈|규격|등급|품종|원산지|산지|지름|대과|중과|소과"),
    "storage": re.compile(r"보관|냉장|냉동|상온|실온|후숙|숙성|유통\s*기한|오래|며칠"),
    "delivery": re.compile(r"배송|택배|포장|발송|출고|도서|산간|아이스|완충"),
    "appearanceFaq": re.compile(r"얼룩|흠|점이|반점|색|껍질|모양|상처|못난|겉"),
    "support": re.compile(r"문의|교환|반품|확인|주의|유의"),
}


def normalize_units(text: str) -> str:
    return _WEIGHT.sub(lambda match: f"{_plain_number(match.group('value'))}kg", text).lower()


def _compact(text: str) -> str:
    return re.sub(r"[^0-9a-z가-힣.]", "", normalize_units(text))


def _plain_number(value: str) -> str:
    number = value.replace(",", "")
    if "." in number:
        number = number.rstrip("0").rstrip(".")
    return number


def _date_facts(text: str) -> set[tuple[int | None, int, int]]:
    facts: set[tuple[int | None, int, int]] = set()
    for match in _ISO_DATE.finditer(text):
        facts.add((int(match.group("year")), int(match.group("month")), int(match.group("day"))))
    for match in _KOREAN_RANGE.finditer(text):
        year = int(match.group("year")) if match.group("year") else None
        month = int(match.group("month"))
        facts.add((year, month, int(match.group("start"))))
        facts.add((year, month, int(match.group("end"))))
    without_ranges = _KOREAN_RANGE.sub("", text)
    for match in _KOREAN_DATE.finditer(without_ranges):
        year = int(match.group("year")) if match.group("year") else None
        facts.add((year, int(match.group("month")), int(match.group("day"))))
    return facts


def _date_supported(answer_fact: tuple[int | None, int, int], evidence_facts: set) -> bool:
    year, month, day = answer_fact
    matches = [
        (source_year, source_month, source_day)
        for source_year, source_month, source_day in evidence_facts
        if month == source_month
        and day == source_day
        and (year is None or source_year is None or year == source_year)
    ]
    if not matches:
        return False
    return year is not None or len({source_year for source_year, _, _ in matches}) <= 1


def _bucket(day: int, month: int, year: int | None) -> str:
    if day <= 10:
        return "초순"
    if day <= 20:
        return "중순"
    max_day = calendar.monthrange(year or 2024, month)[1]
    if day <= max_day:
        return "하순"
    return "invalid"


def _dates_supported(answer: str, evidence: str) -> bool:
    evidence_facts = _date_facts(evidence)
    if any(not _date_supported(fact, evidence_facts) for fact in _date_facts(answer)):
        return False
    for match in _VAGUE_DATE.finditer(answer):
        month = int(match.group("month"))
        if any(
            int(source.group("month")) == month
            and source.group("bucket") == match.group("bucket")
            for source in _VAGUE_DATE.finditer(evidence)
        ):
            continue
        relevant = [fact for fact in evidence_facts if fact[1] == month]
        years = {year for year, _, _ in relevant}
        outside_bucket = any(
            _bucket(day, month, year) != match.group("bucket") for year, _, day in relevant
        )
        if not relevant or len(years) > 1 or outside_bucket:
            return False
    return True


def _without_dates(text: str) -> str:
    for pattern in (_ISO_DATE, _KOREAN_RANGE, _KOREAN_DATE, _VAGUE_DATE):
        text = pattern.sub(" ", text)
    return text


def _number_facts(text: str) -> set[str]:
    normalized = normalize_units(_without_dates(text))
    facts = set()
    for match in _NUMBER.finditer(normalized):
        end = match.end()
        suffix = normalized[end : end + 8].lstrip()
        unit_match = re.match(r"(kg|브릭스|brix|원|박스|개)", suffix, re.IGNORECASE)
        unit = unit_match.group(1).lower() if unit_match else ""
        if unit == "브릭스":
            unit = "brix"
        facts.add(f"{_plain_number(match.group())}{unit}")
    return facts


def _facts_supported(candidate: str, source: str) -> bool:
    return _number_facts(candidate).issubset(_number_facts(source)) and _dates_supported(
        candidate, source
    )


def _safe_generated_text(candidate: str | None, source: str) -> str | None:
    if not candidate:
        return None
    if (
        _PRICE.search(candidate)
        or _RESERVATION_PERIOD.search(candidate)
        or _CONTACT_OR_ACCOUNT.search(candidate)
        or masking.find_contacts(candidate)
        or not _facts_supported(candidate, source)
    ):
        return None
    return candidate


def _weights(text: str) -> set[str]:
    return {_plain_number(match.group("value")) for match in _WEIGHT.finditer(text)}


def _supported_option(option: str, source: str, source_compact: str) -> bool:
    """중량 옵션은 원문 중량과 값이 정확히 같아야 한다(5kg는 15키로의 일부가 아니다)."""
    weights = _weights(option)
    if weights:
        return weights <= _weights(source)
    return _compact(option) in source_compact


def brix_readings(text: str) -> list[tuple[float, float]]:
    """원문의 당도 표기를 (하한, 상한)으로 읽는다. 값 하나는 하한과 상한이 같다(DEV-228).

    날짜를 먼저 지우고, 범위("11~12브릭스", "당도 11-12")를 읽은 자리는 막아 둔 뒤
    값 하나 표기("당도 11", "브릭스 11", "11브릭스")를 읽는다.
    """
    remaining = _without_dates(text)
    readings: list[tuple[float, float]] = []

    def take_range(match: re.Match) -> str:
        low, high = sorted((float(match.group(1)), float(match.group(2))))
        readings.append((low, high))
        return _BRIX_USED * len(match.group())

    for pattern in _BRIX_RANGES:
        remaining = pattern.sub(take_range, remaining)
    for pattern in _BRIX_SINGLES:
        readings.extend(
            (float(match.group(1)), float(match.group(1))) for match in pattern.finditer(remaining)
        )
    return readings


def single_brix(text: str) -> float | None:
    """원문 당도가 하나로 정해지면 그 값을, 범위면 하한을 돌려준다. 값이 갈리면 None(DEV-228)."""
    lows = {low for low, _ in brix_readings(text)}
    return lows.pop() if len(lows) == 1 else None


def _supported_brix(source: str, value: float | None) -> float | None:
    """당도는 원문의 당도·Brix 옆 숫자와 값이 같을 때만 남긴다(2는 12브릭스의 일부가 아니다).

    범위("11~12브릭스")는 양끝 값을 모두 근거로 본다(DEV-228).
    """
    if value is None:
        return None
    found = {number for reading in brix_readings(source) for number in reading}
    return value if float(value) in found else None


def _supported_delivery(source: str, value: str | None) -> str | None:
    """배송 예정 기간은 배송·수령 문맥이 있는 구절의 날짜로만 확인한다."""
    if not value:
        return None
    clauses = [part for part in _CLAUSE_BREAK.split(source) if _DELIVERY_CONTEXT.search(part)]
    if not clauses:
        return None
    return value if _facts_supported(value, "\n".join(clauses)) else None


def ground_draft(source: str, draft: DraftExtraction) -> DraftExtraction:
    source_compact = _compact(source)

    def exact(value: str | None) -> str | None:
        return value if value and _compact(value) in source_compact else None

    options = [
        option
        for option in (draft.options or [])
        if _supported_option(option, source, source_compact)
    ]
    return DraftExtraction(
        name=_safe_generated_text(draft.name, source),
        variety=exact(draft.variety),
        options=options or None,
        expected_brix=_supported_brix(source, draft.expected_brix),
        grade=exact(draft.grade),
        delivery_window=_supported_delivery(source, draft.delivery_window),
        description=_safe_generated_text(draft.description, source),
    )


def _clean(value: Any, sanitizer) -> Any:
    if isinstance(value, str):
        return sanitizer(value)
    if isinstance(value, list):
        return [_clean(item, sanitizer) for item in value]
    if isinstance(value, tuple):
        return [_clean(item, sanitizer) for item in value]
    if isinstance(value, dict):
        return {key: _clean(item, sanitizer) for key, item in value.items()}
    return value


def page_module_texts(module_detail: dict | None) -> dict[str, str]:
    """공개 판매 페이지(`Product.module_detail`)에서 채팅 답에 쓸 섹션 글만 꺼낸다(DEV-510).

    허용 섹션(PAGE_MODULES)의 글만, 숨긴 섹션과 사진은 빼고, 섹션마다 PAGE_TEXT_LIMIT까지
    문단 단위로 담는다(문단 중간에서 자르지 않는다. 넘치는 문단부터는 담지 않는다).
    저장된 모양이 틀리면 아무 글도 쓰지 않는다: 이 함수는 AI 실패 처리 밖에서 불려서, 예외가 나면
    채팅 전송이 실패한다.
    """
    try:
        return _page_module_texts(module_detail)
    except (AttributeError, KeyError, TypeError):
        return {}


def _page_module_texts(module_detail: dict | None) -> dict[str, str]:
    from app.source_analysis.schemas import hidden_modules

    detail = module_detail or {}
    hidden = hidden_modules(detail.get("hiddenSectionIds") or [])
    found: dict[str, str] = {}
    for module in detail.get("modules") or []:
        key = module.get("id")
        if key not in PAGE_MODULES or key in hidden or key in found:
            continue
        kept: list[str] = []
        for text in module.get("texts") or []:
            value = (text.get("value") or "").strip()
            if not value:
                continue
            if sum(len(v) + 1 for v in kept) + len(value) > PAGE_TEXT_LIMIT:
                break
            kept.append(value)
        if kept:
            found[key] = "\n".join(kept)
    return found


def page_ref(product_id: str, module: str) -> str:
    return f"product:{product_id}:page:{module}"


def relevant_page_modules(question: str, ev: Evidence) -> dict[str, str] | None:
    """질문과 관련 있는 페이지 섹션만 고른다. 그 섹션이 등록 값과 어긋나면 None(전달, M-05).

    어느 낱말에도 안 걸리면 등록 값과 어긋나지 않는 섹션을 전부 보낸다. 어긋나는 글은 어느
    경우에도 모델에 가지 않는다.
    """
    matched = {
        key: text
        for key, text in ev.page_modules.items()
        if key in _PAGE_KEYWORDS and _PAGE_KEYWORDS[key].search(question)
    }
    if matched:
        return None if page_conflicts(ev, matched) else matched
    return {
        key: text for key, text in ev.page_modules.items() if not page_conflicts(ev, {key: text})
    }


def _window_days(window: tuple[str, str]) -> str:
    """배송 기간의 모든 날짜. 기간 안의 날짜("12월 15일쯤 도착")는 어긋나는 것이 아니다."""
    try:
        start, end = (date.fromisoformat(value[:10]) for value in window)
    except (TypeError, ValueError):
        return " ".join(window)
    days = (end - start).days
    if not 0 <= days <= 92:
        return " ".join(window)
    return " ".join((start + timedelta(days=n)).isoformat() for n in range(days + 1))


def _page_weights(text: str) -> set[str]:
    return {_plain_number(match.group("value")) for match in _PAGE_WEIGHT.finditer(text)}


def _page_amounts(text: str) -> set[str]:
    """글에 적힌 금액("3,000원", "3천원", "3만원")을 "3000원" 꼴로 모은다."""
    amounts = {fact for fact in _number_facts(text) if fact.endswith("원")}
    for match in _KOREAN_AMOUNT.finditer(text):
        man, cheon, baek = match.group("man"), match.group("cheon"), match.group("baek")
        if man or cheon or baek:
            total = float(man or 0) * 10000 + int(cheon or 0) * 1000 + int(baek or 0) * 100
            amounts.add(f"{int(total)}원")
    return amounts


def page_conflicts(ev: Evidence, modules: dict[str, str] | None = None) -> set[str]:
    """페이지 글이 등록 상품 정보와 어긋나는 사실의 종류(weight·brix·fee·date).

    등록 값이 있는 사실만 본다. 어긋나면 어느 쪽도 답으로 쓰지 않고 전달한다(M-05).
    """
    modules = ev.page_modules if modules is None else modules
    kinds: set[str] = set()
    registered_weights = {_plain_number(str(weight)) for weight in ev.option_weights}
    brix = ev.measured_brix if ev.measured_brix is not None else ev.expected_brix
    for key, text in modules.items():
        if key in _PAGE_WEIGHT_MODULES and registered_weights:
            if not _page_weights(text) <= registered_weights:
                kinds.add("weight")
        if brix is not None and any(not low <= brix <= high for low, high in brix_readings(text)):
            kinds.add("brix")
        if key != "delivery":
            continue
        if ev.shipping_fee_type:
            fees = {f"{value}원" for value in (ev.shipping_fee, ev.remote_area_fee) if value}
            if ev.shipping_fee_type == "FREE":
                fees.add("0원")
            free_claim = _FREE_SHIPPING.search(text)
            if not _page_amounts(text) <= fees or (free_claim and ev.shipping_fee_type != "FREE"):
                kinds.add("fee")
        if ev.delivery_window:
            timing = "\n".join(
                part for part in _CLAUSE_BREAK.split(text) if _PAGE_DELIVERY_CONTEXT.search(part)
            )
            if not _dates_supported(timing, _window_days(ev.delivery_window)):
                kinds.add("date")
    return kinds


def evidence_payload(
    ev: Evidence, sanitizer, page_modules: dict[str, str] | None = None
) -> tuple[list[dict[str, Any]], dict[str, list[str]]]:
    """모델에 보낼 근거와 sourceRef별 원문. page_modules를 주면 그 페이지 섹션만 보낸다."""
    payload: list[dict[str, Any]] = []
    texts: dict[str, list[str]] = {}

    def add(ref: str, facts: dict[str, Any], fact_texts: Iterable[str]) -> None:
        present = {key: value for key, value in facts.items() if value not in (None, "", [])}
        cleaned = _clean(present, sanitizer)
        if cleaned:
            payload.append({"sourceRef": ref, "facts": cleaned})
            texts[ref] = [sanitizer(text) for text in fact_texts if text]

    if ev.product_id:
        ref = f"product:{ev.product_id}"
        add(
            ref,
            {
                "name": ev.product_name,
                "shippingFeeType": ev.shipping_fee_type,
                "shippingFee": ev.shipping_fee,
                "remoteAreaFee": ev.remote_area_fee,
                "deliveryWindow": ev.delivery_window,
                "measuredBrix": ev.measured_brix,
                "expectedBrix": ev.expected_brix,
            },
            [
                ev.product_name or "",
                f"{ev.shipping_fee or 0}원" if ev.shipping_fee is not None else "",
                f"{ev.remote_area_fee or 0}원" if ev.remote_area_fee is not None else "",
                " ".join(ev.delivery_window or ()),
                f"{ev.measured_brix} Brix" if ev.measured_brix is not None else "",
                f"예상 {ev.expected_brix} Brix" if ev.expected_brix is not None else "",
            ],
        )
    if ev.product_id:
        for key, text in (ev.page_modules if page_modules is None else page_modules).items():
            add(
                page_ref(ev.product_id, key),
                {"section": PAGE_MODULES.get(key, key), "text": text},
                [text],
            )
    if not ev.product_id:
        # 상품이 정해지지 않은 방의 판매 중 상품들(DEV-634). 가격은 넣지 않는다
        for item in ev.farm_products:
            add(
                f"product:{item.id}",
                {
                    "name": item.name,
                    "options": item.options,
                    "shippingFeeType": item.shipping_fee_type,
                    "shippingFee": item.shipping_fee,
                    "remoteAreaFee": item.remote_area_fee,
                    "deliveryWindow": item.delivery_window,
                    "measuredBrix": item.measured_brix,
                    "expectedBrix": item.expected_brix,
                },
                [
                    item.name,
                    *item.options,  # 금액이 적힌 이름은 build_evidence에서 뺐다
                    f"{item.shipping_fee}원" if item.shipping_fee is not None else "",
                    f"{item.remote_area_fee}원" if item.remote_area_fee is not None else "",
                    " ".join(item.delivery_window or ()),
                    f"{item.measured_brix} Brix" if item.measured_brix is not None else "",
                    f"예상 {item.expected_brix} Brix" if item.expected_brix is not None else "",
                ],
            )
    if ev.order_id:
        add(
            f"order:{ev.order_id}",
            {"status": ev.order_status, "deliveryWindow": ev.order_delivery_window},
            [ev.order_status or "", " ".join(ev.order_delivery_window or ())],
        )
    if ev.faqs:
        add(
            "farm:faq",
            {"faqs": ev.faqs},
            [item.get("question", "") for item in ev.faqs]
            + [item.get("answer", "") for item in ev.faqs],
        )
    if ev.small_order_policy:
        add(
            "farm:smallOrderPolicy",
            {"policy": ev.small_order_policy},
            [ev.small_order_policy],
        )
    if ev.reservation_shipping_policy:
        add(
            "farm:reservationShippingPolicy",
            {"policy": ev.reservation_shipping_policy},
            [ev.reservation_shipping_policy],
        )
    return payload, texts


# 이름 바로 뒤에 오면 그 상품을 빼라는 말("감귤 말고", 공백을 지운 글에서 본다)
_EXCLUDING_AFTER = re.compile(r"(?:은|는|이|가|을|를)?(?:말고|빼고|외에|이외|제외)")


def _squash_spaces(text: str) -> str:
    return re.sub(r"\s+", "", text)


_NAME_TAIL = re.compile(
    r"\[[^\]]*\]|\([^)]*\)|\d+(?:\.\d+)?\s*(?:kg|g|키로|킬로|과|개|입|박스|상자|브릭스|brix)",
    re.IGNORECASE,
)


# 제목에서 소비자가 짧게 부를 품종 이름(허용 목록). 판매 문구·지명·택배는 이름으로 쓰지 않는다
_VARIETY_NAMES = (
    "레드향", "천혜향", "한라봉", "황금향", "카라향", "진지향", "하귀향", "청견", "낑깡",
    "노지감귤", "하우스감귤", "조생감귤", "극조생감귤", "비가림감귤", "감귤", "타이벡감귤",
    "레몬", "자몽", "오렌지",
)


def _name_aliases(products: list, keep_ambiguous: bool = False) -> dict[str, object]:
    """소비자가 부를 법한 이름 → 상품. 판매 페이지 제목("[제주] 서귀포 레드향 3kg")은 그대로 말하지
    않으므로 괄호·중량 꼬리를 뗀 이름("서귀포 레드향")과 제목에 든 품종 이름("레드향")도 쓴다.
    같은 이름이 두 상품에 붙거나 다른 상품의 제목 안에 들어 있으면("레드향" ⊂ "레드향 가정용 5kg")
    쓰지 않는다(그 낱말로 물으면 좁히지 않고 상품별 줄로 답한다)."""
    owners: dict[str, list] = {}
    cores = {
        item.id: _squash_spaces(_NAME_TAIL.sub(" ", item.name).split("/")[0]) for item in products
    }
    for item in products:
        names = {_squash_spaces(item.name), cores[item.id]}
        names |= {v for v in _VARIETY_NAMES if v in cores[item.id]}
        for alias in names:
            if len(alias) >= 2 and item not in owners.setdefault(alias, []):
                owners[alias].append(item)
    aliases: dict[str, object] = {}
    for alias, items in owners.items():
        titled = [p for p in items if alias == _squash_spaces(p.name)]
        if titled:
            # 제목 그대로 부른 이름은 그 상품이다(제목이 같은 상품이 둘이면 좁히지 않는다)
            shared, items = len(titled) > 1, titled
        else:
            shared = len(items) > 1 or any(
                p not in items and alias in cores[p.id] for p in products
            )
        if keep_ambiguous or not shared:
            aliases[alias] = items[0]
    return aliases


def mentioned_products(text: str, products: list) -> tuple[list, list]:
    """글에 이름이 나온 상품(DEV-634)과 그중 'OO 말고'로 뺀 상품.

    공백을 지우고 긴 이름부터 찾아, 긴 이름이 차지한 자리 안의 짧은 이름("황금향" ⊂
    "시설하우스 황금향")은 세지 않는다. 다른 자리에 따로 나오면 센다("하우스 황금향이랑 황금향").
    """
    compact = _squash_spaces(text)
    taken = [False] * len(compact)
    named: list = []
    excluded: list = []
    aliases = _name_aliases(products)
    for alias in sorted(aliases, key=len, reverse=True):
        item = aliases[alias]
        for match in re.finditer(re.escape(alias), compact):
            if any(taken[match.start() : match.end()]):
                continue
            taken[match.start() : match.end()] = [True] * (match.end() - match.start())
            bucket = excluded if _EXCLUDING_AFTER.match(compact, match.end()) else named
            if item not in bucket:
                bucket.append(item)
    order = {p.id: i for i, p in enumerate(products)}
    named = sorted((p for p in named if p not in excluded), key=lambda p: order[p.id])
    return named, sorted(excluded, key=lambda p: order[p.id])


def without_product_names(text: str, products: list) -> str:
    """글에서 상품 이름(겹치는 별칭 포함)을 지운다. 목록 질문 꼴을 볼 때 쓴다."""
    out = text
    for alias in sorted(_name_aliases(products, keep_ambiguous=True), key=len, reverse=True):
        spaced = r"\s*".join(re.escape(ch) for ch in alias)
        out = re.sub(spaced, " ", out)
    return out


def is_non_answer(answer: str) -> bool:
    """모델이 ANSWER로 냈지만 실제로는 근거가 없다는 답이면 True."""
    return bool(_NON_ANSWER.search(answer))


def validate_model_answer(
    answer: str,
    refs: list[str],
    source_texts: dict[str, list[str]],
    ev: Evidence,
) -> bool:
    if not refs or len(refs) != len(set(refs)) or any(ref not in source_texts for ref in refs):
        return False
    if _UNSAFE_MODEL.search(answer) or _PRICE.search(answer) or _FIRST_PERSON_FARMER.search(answer):
        return False
    evidence = "\n".join(text for ref in refs for text in source_texts[ref])
    if not _facts_supported(answer, evidence):
        return False
    if not ev.product_id and ev.farm_products:
        # 상품 없는 방(DEV-634): 숫자 검증은 인용한 근거를 합쳐 보므로, 두 상품 이상을 인용하면
        # 한 상품의 숫자를 다른 상품 이야기에 붙여도 통과한다. 상품은 하나만 인용하게 한다
        cited = [ref for ref in refs if ref.startswith("product:")]
        if len(cited) > 1:
            return False
        item = next((p for p in ev.farm_products if f"product:{p.id}" in cited), None)
        others, _ = mentioned_products(answer, ev.farm_products)
        # 상품을 인용하지 않고 농가 FAQ·원칙만 인용한 답은 그 글이 말하는 상품 이름을 옮겨도 된다.
        # 상품을 인용한 답에는 이 예외가 없다(그 상품의 숫자를 다른 상품 이야기에 붙일 수 있다)
        farm_text = "\n".join(
            text for ref in refs if not ref.startswith("product:") for text in source_texts[ref]
        )
        quoted = (
            {p.id for group in mentioned_products(farm_text, ev.farm_products) for p in group}
            if item is None
            else set()
        )
        if any(p is not item and p.id not in quoted for p in others):
            # 인용하지 않은 다른 상품 이름이 답에 나오면 그 상품 이야기에 숫자를 붙인 것일 수 있다
            return False
        if (
            item is not None
            and item.expected_brix is not None
            and item.measured_brix is None
            and re.search(r"당도|브릭스|brix", answer, re.IGNORECASE)
            and "예상" not in answer
        ):
            return False
    product_ref = f"product:{ev.product_id}" if ev.product_id else None
    page_cited = any(":page:" in ref for ref in refs)
    said_brix = re.search(r"당도|브릭스|brix", answer, re.IGNORECASE)
    if page_cited and said_brix:
        # 당도는 등록 값으로만 답한다(M-15). 페이지 글의 당도 숫자는 등록 값과 같을 때만 쓴다
        registered = ev.measured_brix if ev.measured_brix is not None else ev.expected_brix
        if registered is None or any(
            not low <= registered <= high for low, high in brix_readings(answer)
        ):
            return False
    if (
        (product_ref in refs or page_cited)
        and ev.expected_brix is not None
        and ev.measured_brix is None
        and re.search(r"당도|브릭스|brix", answer, re.IGNORECASE)
        and "예상" not in answer
    ):
        return False
    return True
