"""farms 모듈 업무 로직. 다른 모듈은 이 파일의 함수로만 부른다."""

from typing import TYPE_CHECKING, Union

from sqlalchemy import ColumnElement, exists, select
from sqlalchemy.orm import Session

from app.catalog.schemas import ProductCard
from app.core.clock import now
from app.core.config import get_settings
from app.core.detail import DetailDraft, DetailDraftInput, detail_content
from app.core.errors import conflict, forbidden, invalid, not_found
from app.core.ids import new_id
from app.farms.models import (
    Farm,
    FarmAiSettings,
    FarmAiSettingsHistory,
    Follow,
    ProducerDecisionHistory,
)
from app.farms.schemas import (
    AiPreview,
    AiPreviewInput,
    AiSettings,
    DepositAccount,
    FaqItem,
    FarmCard,
    FarmDetail,
    FarmPatch,
    FarmSummary,
    FeaturedProduct,
    FollowState,
    Hero,
    Home,
    MyFarm,
    SellerInfo,
)

if TYPE_CHECKING:
    from app.accounts.models import User

# 시즌 히어로 문구는 서버 설정 값이다(screens.md 결정 19). 운영자 관리는 I2.
HERO = {
    "label": "10월 · 수확 전 예약",
    "title": "서귀포 하우스 귤이\n지금 익어가고 있어요",
    "caption": "강씨네 귤밭 · 하우스 감귤 5kg 보러 가기",
    "photo": "/photos/orchard-crate.jpg",
}


def list_applications(db: Session, status: str | None) -> list[Farm]:
    """운영자 가입 신청 목록(DEV-82). status가 없으면 전부. 신청 최신순."""
    query = select(Farm).order_by(Farm.applied_at.desc(), Farm.id)
    if status:
        query = query.where(Farm.approval_status == status)
    return list(db.scalars(query))


def get_farm_of_producer(db: Session, producer_id: str) -> Farm | None:
    return db.scalar(select(Farm).where(Farm.producer_id == producer_id))


def submit_application(
    db: Session,
    producer_id: str,
    name: str,
    region: str,
    main_items: str,
    contact_phone: str,
) -> Farm:
    farm = db.scalar(select(Farm).where(Farm.producer_id == producer_id).with_for_update())
    if farm is None:
        farm = Farm(
            id=new_id("f"),
            producer_id=producer_id,
            name=name,
            region=region,
            intro="",
            detail_content=None,
            photo=None,
            main_items=main_items,
            contact_phone=contact_phone,
            approval_status="PENDING",
            reject_reason=None,
            suspend_reason=None,
            follower_count=0,
            applied_at=now(),
            decided_at=None,
        )
        db.add(farm)
    elif farm.approval_status == "REJECTED":
        farm.name = name
        farm.region = region
        farm.main_items = main_items
        farm.contact_phone = contact_phone
        farm.approval_status = "PENDING"
        farm.reject_reason = None
        farm.suspend_reason = None
        farm.applied_at = now()
        farm.decided_at = None
    else:
        raise conflict("INVALID_TRANSITION", "이미 신청했어요.")
    db.flush()
    return farm


def decide_application(
    db: Session,
    farm_id: str,
    approved: bool,
    manager_id: str,
    reason: str | None = None,
) -> Farm:
    farm = db.scalar(select(Farm).where(Farm.id == farm_id).with_for_update())
    if farm is None:
        raise not_found("신청 농가를 찾을 수 없어요.")
    if farm.approval_status != "PENDING":
        raise conflict("INVALID_TRANSITION", "대기 중인 신청만 처리할 수 있어요.")

    reject_reason = (reason or "").strip()
    if not approved and not reject_reason:
        raise invalid({"reason": "반려 사유를 적어 주세요"})

    decision = "APPROVED" if approved else "REJECTED"
    decided_at = now()
    db.add(
        ProducerDecisionHistory(
            id=new_id("producer-decision"),
            farm_id=farm.id,
            application_at=farm.applied_at,
            decision=decision,
            reason=None if approved else reject_reason,
            manager_id=manager_id,
            decided_at=decided_at,
        )
    )
    farm.approval_status = decision
    farm.reject_reason = None if approved else reject_reason
    farm.suspend_reason = None
    farm.decided_at = decided_at
    db.flush()
    return farm


def decision_history(db: Session, farm_id: str):
    from app.accounts.schemas import ProducerDecisionHistoryView

    if db.get(Farm, farm_id) is None:
        raise not_found("신청 농가를 찾을 수 없어요.")
    rows = db.scalars(
        select(ProducerDecisionHistory)
        .where(
            ProducerDecisionHistory.farm_id == farm_id,
            # 정지·풀기·되돌리기(DEV-307)는 GET /admin/farms/{id}/history에서 본다
            ProducerDecisionHistory.decision.in_(("APPROVED", "REJECTED")),
        )
        .order_by(ProducerDecisionHistory.decided_at.desc(), ProducerDecisionHistory.id.desc())
    )
    return [
        ProducerDecisionHistoryView(
            decision_id=row.id,
            farm_id=row.farm_id,
            application_at=row.application_at,
            decision=row.decision,
            reason=row.reason,
            manager_id=row.manager_id,
            decided_at=row.decided_at,
        )
        for row in rows
    ]


def get_farm_shared(db: Session, farm_id: str) -> Farm | None:
    """농가 행을 공유 잠금(FOR SHARE)으로 읽는다. 운영자 정지(DEV-307)의 FOR UPDATE를 기다린다."""
    query = select(Farm).where(Farm.id == farm_id).with_for_update(read=True)
    return db.scalar(query.execution_options(populate_existing=True))


# ---------------- 공개 범위 (DEV-472, R-29) ----------------
# 테스트 농가 = 생산자 계정이 시드 테스트 계정(is_test_account)이거나 운영 검증 계정(ops_tester)인
# 농가. 테스트 농가와 그 상품·소식은 테스트 계정으로 로그인한 사람에게만 공개 경로에 나오고
# 주문도 그 사람만 할 수 있다. 비로그인·일반 사용자에게는 정지 농가처럼 없는 것으로 보인다.
# 공개 경로는 모두 아래 public_farm_clause 하나로 거른다(목록은 SQL 조건, 한 농가는 그 조건으로
# 다시 조회).
# 로컬(APP_ENV=local)이면서 시드 선택 로그인(MOCK_LOGIN_ENABLED)이 켜진 환경(로컬 시드·데모·
# pytest·Playwright)은 데모 농가 주인부터 시드 테스트 계정이라 거르지 않는다. 운영은
# APP_ENV=production이라 UAT 때 MOCK_LOGIN_ENABLED를 켜도(DEV-305) 거른다.


class _AnyViewer:
    """보는 사람을 알 수 없는 내부 확인(인증 헤더 없는 공개 사진 <img>). 승인만 본다."""


ANY_VIEWER = _AnyViewer()

# 로그인 사용자, 사용자 ID(이미 인증한 요청의 ID라 세션에 있는 행을 다시 쓴다), None(비로그인)
Viewer = Union["User", str, None, _AnyViewer]


def _seed_demo_env() -> bool:
    settings = get_settings()
    return settings.app_env == "local" and settings.mock_login_enabled


def sees_test_farms(db: Session, viewer: Viewer) -> bool:
    from app.accounts import service as accounts

    if isinstance(viewer, _AnyViewer) or _seed_demo_env():
        return True
    if isinstance(viewer, str):
        viewer = accounts.get_user(db, viewer)
    return viewer is not None and accounts.account_kind(viewer) != "REAL"


def _test_owner() -> ColumnElement[bool]:
    from app.accounts import service as accounts
    from app.accounts.models import User

    return exists().where(User.id == Farm.producer_id, accounts.test_account_clause())


def public_farm_clause(db: Session, viewer: Viewer) -> ColumnElement[bool]:
    """공개 경로에 보일 농가의 SQL 조건: 승인됐고, 테스트 농가면 보는 사람도 테스트 계정."""
    approved = Farm.approval_status == "APPROVED"
    return approved if sees_test_farms(db, viewer) else approved & ~_test_owner()


def public_farm(db: Session, farm_id: str, viewer: Viewer) -> Farm | None:
    return db.scalar(select(Farm).where(Farm.id == farm_id, public_farm_clause(db, viewer)))


def public_farms(db: Session, farm_ids: list[str], viewer: Viewer) -> dict[str, Farm]:
    if not farm_ids:
        return {}
    query = select(Farm).where(Farm.id.in_(farm_ids), public_farm_clause(db, viewer))
    return {f.id: f for f in db.scalars(query)}


def public_farm_names(db: Session, farm_ids: list[str], viewer: Viewer) -> dict[str, str]:
    return {fid: f.name for fid, f in public_farms(db, farm_ids, viewer).items()}


def share_url(farm: Farm) -> str:
    """서버 공유 주소(ADR 0006). OG 페이지 /s/farms/<id>는 Should 범위."""
    return f"/s/farms/{farm.id}"


def _summary(f: Farm) -> dict:
    return dict(
        farm_id=f.id, name=f.name, region=f.region, photo=f.photo, follower_count=f.follower_count
    )


# AC-07-3(DEV-327, PM 11/15): 농가 대표에는 예약 가능 상품과 품절 상품만 둔다.
# 판매 중지·예약 시작 전·예약 종료는 빠진다(상세·농가 판매 품목에는 남는다, R-27).
LISTED_AVAILABILITY = ("AVAILABLE", "TOTAL_SOLD_OUT", "PERIOD_SOLD_OUT")

# AC-07-3(DEV-541, 대표 12/02): 홈 '제철 상품'은 판매 중 → 예약 시작 전 → 품절 → 판매 완료
# 순서로 모두 둔다. 판매 일시 중지는 계속 뺀다(DEV-215).
HOME_GROUPS = {
    "AVAILABLE": 0,
    "NOT_OPEN": 1,
    "TOTAL_SOLD_OUT": 2,
    "PERIOD_SOLD_OUT": 2,
    "ENDED": 3,
}


def listed_cards(cards: list[ProductCard]) -> list[ProductCard]:
    """농가 대표 후보. 예약 가능 상품이 마감 임박순으로 먼저, 품절 상품은 그 뒤."""
    from app.catalog import service as catalog

    return [c for c in catalog.by_deadline(cards) if c.availability in LISTED_AVAILABILITY]


def _home_sort_key(card: ProductCard) -> tuple:
    group = HOME_GROUPS[card.availability]
    if group == 0:
        # 판매 중: 지금 기간이 가장 일찍 끝나는 것이 위(FEAT-06).
        return (group, card.d_day if card.d_day is not None else 10**6)
    if group == 1:
        # 예약 시작 전: 예약이 가장 일찍 열리는 것이 위. 날짜가 없으면 아래.
        starts = card.next_stage_starts_at
        return (group, starts is None, starts.toordinal() if starts else 0)
    if group == 2:
        # 품절: DEV-327 때와 같은 순서(지금 기간이 일찍 끝나는 것이 위).
        return (group, card.d_day if card.d_day is not None else 10**6)
    # 판매 완료: 예약이 늦게 끝난(최근에 마감한) 것이 위. 날짜가 없으면 아래.
    ended = card.sales_ended_at
    return (group, ended is None, -ended.toordinal() if ended else 0)


def home_cards(cards: list[ProductCard]) -> list[ProductCard]:
    """홈 '제철 상품'(SCR-01). 개수 한도 없이 판매 일시 중지만 빼고 네 묶음 순서로 준다."""
    return sorted((c for c in cards if c.availability in HOME_GROUPS), key=_home_sort_key)


def _featured_sort_key(card: FarmCard) -> tuple[bool, bool, int]:
    """FEAT-06: 예약 가능 대표가 있는 농가(마감 임박순) → 대표가 품절인 농가 → 대표 없는 농가."""
    f = card.featured
    return (f is None, f is not None and f.availability != "AVAILABLE", f.d_day if f else 0)


def farm_cards(db: Session, viewer: Viewer) -> list[FarmCard]:
    """공개 농가 카드(DEV-472). 지금 단계가 가장 일찍 끝나는 농가가 위(FEAT-06)."""
    from app.catalog import service as catalog

    farms = list(db.scalars(select(Farm).where(public_farm_clause(db, viewer))))
    grouped = catalog.group_by_farm(
        catalog.published_cards(db, [f.id for f in farms], viewer=viewer)
    )
    cards = []
    for f in farms:
        listed = listed_cards(grouped.get(f.id, []))
        top = listed[0] if listed else None
        featured = (
            FeaturedProduct(
                product_id=top.product_id,
                name=top.name,
                current_price=top.current_price or 0,
                d_day=top.d_day or 0,
                availability=top.availability,
            )
            if top
            else None
        )
        cards.append(FarmCard(**_summary(f), featured=featured))
    return sorted(cards, key=_featured_sort_key)


# AC-06-13(DEV-566, PM 12/04): 지금 제철 품목(감귤류)의 이름. 상품명이나 품종에 하나라도
# 들어 있으면(공백 무시 부분 일치) 감귤 상품으로 본다. 상품 분류 칸이 없어 이름으로 정한다.
# 제철이 바뀌면 바꾼다.
SEASONAL_ITEM_WORDS = (
    "귤",  # 감귤·하귤·영귤·금귤·귤로향
    "밀감",
    "만감",
    "조생",
    "한라봉",
    "천혜향",
    "레드향",
    "황금향",
    "카라향",
    "청견",
    "진지향",
    "남진해",
    "세토카",
    "신예감",
    "한라향",
)


def is_seasonal_item(text: str) -> bool:
    compact = "".join(text.split())
    return any(word in compact for word in SEASONAL_ITEM_WORDS)


def home_farm_cards(db: Session, viewer: Viewer, published: list[ProductCard]) -> list[FarmCard]:
    """홈 농가 둘러보기 순서(AC-06-13, DEV-566).

    감귤 상품이 있는 농가 → 공개 상품이 없는 농가 → 감귤 아닌 상품만 있는 농가. 묶음 안은 팬 수
    많은 순, 같으면 farm_cards 순서. `published`는 홈이 이미 읽은 공개 상품(판매 일시 중지·판매
    완료 포함)이다. 농가 목록·검색(search_farms)은 이 순서를 쓰지 않는다.
    """
    from app.catalog import service as catalog

    cards = farm_cards(db, viewer)
    grouped = catalog.group_by_farm(published)
    names = {farm_id: [c.name for c in items] for farm_id, items in grouped.items()}
    for farm_id, varieties in catalog.published_varieties(db, list(names)).items():
        names[farm_id] += varieties

    def group(card: FarmCard) -> int:
        texts = names.get(card.farm_id)
        if not texts:
            return 1
        return 0 if any(is_seasonal_item(t) for t in texts) else 2

    return sorted(cards, key=lambda c: (group(c), -c.follower_count))


def search_farms(db: Session, q: str | None, viewer: Viewer) -> list[FarmCard]:
    """농가 목록·검색(SCR-02, FEAT-06).

    정렬은 farm_cards와 같고, q는 농가명·지역·주 품목·판매 중 상품의 상품명·품종 부분 일치
    (AC-06-2). 미게시·반려·종료 상품은 보지 않는다(DEV-217).
    """
    from app.catalog import service as catalog

    cards = farm_cards(db, viewer)
    needle = (q or "").strip()
    if not needle:
        return cards
    farms = get_farms(db, [c.farm_id for c in cards])
    grouped = catalog.group_by_farm(catalog.published_cards(db, list(farms), viewer=viewer))
    varieties = catalog.published_varieties(db, list(farms))
    matched = []
    for card in cards:
        farm = farms[card.farm_id]
        haystack = " ".join(
            [farm.name, farm.region, farm.main_items or ""]
            + [c.name for c in grouped.get(card.farm_id, [])]
            + varieties.get(card.farm_id, [])
        )
        if needle in haystack:
            matched.append(card)
    return matched


def following_farms(db: Session, consumer_id: str) -> list[FarmSummary]:
    """팔로우한 농가(내 정보 SCR-17, AC-06-3). 최근 팔로우가 위, 공개가 아닌 농가는 뺀다.

    승인 취소된 농가와, 일반 소비자에게는 테스트 농가(DEV-472)도 빠진다.
    """
    rows = db.execute(
        select(Farm)
        .join(Follow, Follow.farm_id == Farm.id)
        .where(Follow.consumer_id == consumer_id, public_farm_clause(db, consumer_id))
        .order_by(Follow.created_at.desc(), Farm.id)
    ).scalars()
    return [summary(f) for f in rows]


def home(db: Session, viewer: Viewer) -> Home:
    """홈·발견(SCR-01): 시즌 히어로, 제철 상품(한도 없음, DEV-541), 농가 둘러보기(상위 N, 제철
    품목 농가 먼저, DEV-566)."""
    from app.catalog import service as catalog

    settings = get_settings()
    limit = settings.home_recommend_limit
    published = catalog.published_cards(db, viewer=viewer)
    cards = home_cards(published)
    hero_id = settings.home_hero_product_id
    # 히어로는 예약 가능한 상품만(품절이면 비운다, DEV-327).
    hero_product = (
        hero_id
        if any(c.product_id == hero_id and c.availability == "AVAILABLE" for c in cards)
        else None
    )
    hero = dict(HERO)
    # 문구가 히어로 상품의 농가·상품 이름이다. 보는 사람에게 공개가 아닌 상품이면(테스트 농가,
    # 판매 종료) 이름을 드러내지 않게 비운다(DEV-472). 소비자 앱은 hero를 그리지 않는다
    if not any(c.product_id == hero_id for c in published):
        hero["caption"] = ""
    return Home(
        hero=Hero(**hero, product_id=hero_product),
        recommended=cards,
        farms=home_farm_cards(db, viewer, published)[:limit],
    )


def is_following(db: Session, consumer_id: str, farm_id: str) -> bool:
    return db.get(Follow, (consumer_id, farm_id)) is not None


def farm_detail(db: Session, farm_id: str, user: Viewer) -> FarmDetail:
    from app.catalog import service as catalog

    farm = public_farm(db, farm_id, user)
    if farm is None:
        raise not_found("찾을 수 없는 농가예요.")
    following = bool(user and user.role == "CONSUMER" and is_following(db, user.id, farm.id))
    return FarmDetail(
        **_summary(farm),
        intro=farm.intro,
        detail_content=detail_content(farm.detail_content),
        is_following=following,
        products=catalog.by_deadline(catalog.published_cards(db, [farm.id], viewer=user)),
        share_url=share_url(farm),
    )


def _my_farm_view(db: Session, farm: Farm) -> MyFarm:
    # 공유 링크는 누구나(로그인 없이) 여는 페이지라 비로그인에게 공개인 농가만 준다. 테스트
    # 농가는 링크가 404라 비운다(R-29, DEV-472). 생산자 앱은 값이 없으면 링크 칸·공유 막대를 숨긴다
    return MyFarm(
        **_summary(farm),
        intro=farm.intro,
        bank_name=farm.bank_name,
        account_number=farm.account_number,
        account_holder=farm.account_holder,
        detail_content=detail_content(farm.detail_content),
        status=farm.approval_status,
        share_url=share_url(farm) if public_farm(db, farm.id, None) else None,
    )


def my_farm(db: Session, producer_id: str) -> MyFarm:
    farm = get_farm_of_producer(db, producer_id)
    if farm is None:
        raise forbidden("생산자만 볼 수 있어요.")
    return _my_farm_view(db, farm)


def patch_my_farm(db: Session, producer_id: str, body: FarmPatch) -> MyFarm:
    farm = get_farm_of_producer(db, producer_id)
    if farm is None:
        raise forbidden("생산자만 수정할 수 있어요.")
    data = body.model_dump(exclude_unset=True)
    fields = {}
    if "name" in data and not (body.name or "").strip():
        fields["name"] = "농가 이름을 적어 주세요"
    if "region" in data and not (body.region or "").strip():
        fields["region"] = "지역을 적어 주세요"
    if fields:
        raise invalid(fields)
    for key in ("name", "region", "intro", "photo"):
        if key in data:
            setattr(farm, key, data[key])
    if body.account_number is not None:
        # 세 칸이 함께 온 것은 스키마가 보장한다. 공백만 있으면 저장하지 않는다(삭제 경로는 없다)
        bank = (body.bank_name or "").strip()
        holder = (body.account_holder or "").strip()
        if not bank or not holder:
            raise invalid(
                {"bankName": "은행을 적어 주세요"}
                if not bank
                else {"accountHolder": "예금주를 적어 주세요"}
            )
        farm.bank_name = bank
        farm.account_number = body.account_number.strip()
        farm.account_holder = holder
        farm.account_updated_at = now()
    if "detail_content" in data:
        farm.detail_content = body.detail_content.model_dump(by_alias=True)
    db.flush()
    return _my_farm_view(db, farm)


def create_detail_draft(farm: Farm, body: DetailDraftInput) -> DetailDraft:
    from app.ai import service as ai

    return ai.detail_draft(
        body,
        name=farm.name,
        description=farm.intro,
        registered_photos=[farm.photo] if farm.photo else [],
        facts=[farm.region],
    )


def set_follow(db: Session, consumer_id: str, farm_id: str, on: bool) -> FollowState:
    """팔로우·해제(FEAT-06). 팔로워 수는 같은 트랜잭션에서 바꾼다."""
    farm = db.scalar(
        select(Farm)
        .where(Farm.id == farm_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if farm is None or public_farm(db, farm_id, consumer_id) is None:
        raise not_found("찾을 수 없는 농가예요.")
    from app.engagement.service import follow_receipt

    existing = db.get(Follow, (consumer_id, farm_id))
    receipt, first = follow_receipt(
        db, consumer_id, farm_id, was_following=existing is not None, on=on
    )
    if on and existing is None:
        db.add(Follow(consumer_id=consumer_id, farm_id=farm_id, created_at=now()))
        farm.follower_count += 1
    elif not on and existing is not None:
        db.delete(existing)
        farm.follower_count = max(0, farm.follower_count - 1)
    db.flush()
    return FollowState(
        following=on,
        follower_count=farm.follower_count,
        first_follow=first,
        fan_number=receipt.fan_number if receipt else None,
    )


def summary(farm: Farm) -> FarmSummary:
    return FarmSummary(**_summary(farm))


def get_farm(db: Session, farm_id: str) -> Farm | None:
    return db.get(Farm, farm_id)


def followed_farm_ids(db: Session, consumer_id: str) -> list[str]:
    return list(db.scalars(select(Follow.farm_id).where(Follow.consumer_id == consumer_id)))


def follower_ids(db: Session, farm_id: str) -> set[str]:
    return set(db.scalars(select(Follow.consumer_id).where(Follow.farm_id == farm_id)))


def get_farms(db: Session, farm_ids: list[str]) -> dict[str, Farm]:
    if not farm_ids:
        return {}
    return {f.id: f for f in db.scalars(select(Farm).where(Farm.id.in_(farm_ids)))}


def ai_settings(db: Session, farm_id: str, fresh: bool = False) -> FarmAiSettings:
    """농가 AI 응답 설정. 행이 없으면 저장하지 않은 기본값(켜짐, version 1).

    fresh=True면 세션 캐시를 건너뛰고 DB의 최신 값을 읽는다(AI 답 저장 직전 재확인).
    """
    row = db.get(FarmAiSettings, farm_id, populate_existing=fresh)
    if row is None:
        row = FarmAiSettings(
            farm_id=farm_id,
            enabled=True,
            version=1,
            small_order_policy="",
            reservation_shipping_policy="",
            faqs=[],
            handoff_topics=[],
        )
    return row


# ---------------- 농가 AI 응답 설정 (FEAT-32, contracts-1.2 5장) ----------------


def ai_settings_view(row: FarmAiSettings) -> AiSettings:
    return AiSettings(
        enabled=row.enabled,
        version=row.version,
        small_order_policy=row.small_order_policy,
        reservation_shipping_policy=row.reservation_shipping_policy,
        faqs=[FaqItem(**f) for f in row.faqs],
        handoff_topics=list(row.handoff_topics),
    )


def save_ai_settings(db: Session, farm, user_id: str, body: AiSettings) -> AiSettings:
    """버전이 다르면 409 STALE_VERSION(AC-32-4). 저장하면 version+1, 이력을 남기고 바로 쓴다."""
    row = db.scalar(
        select(FarmAiSettings).where(FarmAiSettings.farm_id == farm.id).with_for_update()
    )
    current = row.version if row else 1
    if body.version != current:
        raise conflict("STALE_VERSION", "최신 AI 설정을 다시 불러와 주세요.", version=current)
    faqs = [
        {"id": f.id or new_id("faq"), "question": f.question.strip(), "answer": f.answer.strip()}
        for f in body.faqs
    ]
    if row is None:
        row = FarmAiSettings(farm_id=farm.id)
        db.add(row)
    row.enabled = body.enabled
    row.version = current + 1
    row.small_order_policy = body.small_order_policy.strip()
    row.reservation_shipping_policy = body.reservation_shipping_policy.strip()
    row.faqs = faqs
    row.handoff_topics = [t.strip() for t in body.handoff_topics]
    row.updated_at = now()
    db.flush()
    view = ai_settings_view(row)
    db.add(
        FarmAiSettingsHistory(
            farm_id=farm.id,
            version=row.version,
            settings=view.model_dump(by_alias=True),
            saved_by=user_id,
            created_at=row.updated_at,
        )
    )
    db.flush()
    return view


def preview_ai(db: Session, farm, body: AiPreviewInput) -> AiPreview:
    """저장·메시지·전달 질문·AI 모드를 바꾸지 않는 미리보기(AC-32-3)."""
    from app.ai import service as ai
    from app.catalog import service as catalog
    from app.messaging import service as messaging
    from app.orders import service as orders

    if body.product_id:
        item = catalog.load_product(db, body.product_id)
        if item is None or item.product.farm_id != farm.id:
            raise not_found("찾을 수 없는 상품이에요.")
    if body.order_id:
        order = orders.get_any_order(db, body.order_id)
        if (
            order is None
            or order.paid_at is None
            or not orders.order_belongs_to_farm(db, order, farm.id)
        ):
            raise not_found("찾을 수 없는 주문이에요.")
    temporary = body.settings is not None
    settings = body.settings or ai_settings_view(ai_settings(db, farm.id))
    evidence = messaging.build_evidence(
        db,
        farm.id,
        body.order_id,
        settings.small_order_policy,
        settings.reservation_shipping_policy,
        [f.model_dump() for f in settings.faqs],
        settings.handoff_topics,
        product_id=body.product_id,
    )
    answer = ai.answer_question(body.question.strip(), evidence, enabled=settings.enabled)
    return AiPreview(
        action=answer.action,
        answer=answer.answer if answer.action == "ANSWER" else None,
        reason=answer.reason,
        source_refs=answer.source_refs,
        settings_version=None if temporary else settings.version,
    )


def has_deposit_account(farm: Farm) -> bool:
    """입금 계좌 세 칸이 모두 있어야 상품 초기 승인 요청과 입금 안내를 할 수 있다(DEV-68)."""
    return bool(farm.bank_name and farm.account_number and farm.account_holder)


def deposit_account(farm: Farm) -> DepositAccount | None:
    if not has_deposit_account(farm):
        return None
    return DepositAccount(
        bank_name=farm.bank_name or "",
        account_number=farm.account_number or "",
        account_holder=farm.account_holder or "",
    )


def seller_info(db: Session, farm: Farm) -> SellerInfo:
    from app.accounts.models import User

    owner = db.get(User, farm.producer_id)
    return SellerInfo(
        farm_name=farm.name,
        owner_name=owner.name if owner else "",
        region=farm.region,
        phone=farm.contact_phone,
    )
