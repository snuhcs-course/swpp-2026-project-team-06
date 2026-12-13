"""accounts 모듈 업무 로직. 다른 모듈은 이 파일의 함수로만 부른다."""

import re
from dataclasses import dataclass
from datetime import UTC

import httpx
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.accounts import passwords, throttle
from app.accounts.models import NoticeRead, ShippingAddress, User, UserConsent
from app.accounts.schemas import (
    CONSENT_VERSION,
    ORIGIN_NOTICE_VERSION,
    REQUIRED_CONSENTS,
    REQUIRED_PRODUCER_CONSENTS,
    Address,
    AddressInput,
    AdminProducerApplication,
    ConsentsInput,
    ConsentView,
    IdAccountInput,
    KakaoConfig,
    KakaoLoginResult,
    KakaoSignup,
    KakaoSignupInput,
    LoginResult,
    MeUpdateInput,
    NoticeReadInput,
    NoticeReadView,
    PasswordChangeInput,
    PasswordLoginInput,
    ProducerApplication,
    ProducerApplicationInput,
    ProducerDecision,
    ProducerDecisionHistoryView,
    TestAccount,
    UserView,
)
from app.core.clock import now
from app.core.config import get_settings
from app.core.errors import ApiError, conflict, forbidden, invalid, not_found
from app.core.ids import new_id
from app.core.security import issue_signup_token, issue_token, read_signup_token

PHONE = re.compile(r"^01[016789]-?\d{3,4}-?\d{4}$")
# 저장 배송지는 계정당 50개까지(사용자 결정 10/18)
ADDRESS_LIMIT = 50

# 앱별 시드 테스트 계정 순서(ADR 0009·0010, 화면 SCR-05·SCR-19). 뒤의 u-uat-*는 UAT 계정
# (app.core.seed_uat, DEV-305). 목록은 DB에 있는 테스트 계정만 돌려준다
TEST_ACCOUNTS = {
    "consumer": ["u-minji", "u-seojun", "u-uat-c1", "u-uat-c2", "u-uat-c3"],
    "producer": [
        "u-kang",
        "u-misook",
        "u-new",
        "u-soonja",
        "u-taeho",
        "u-uat-p1",
        "u-uat-p2",
        "u-uat-p3",
    ],
}
APP_ROLE = {"consumer": "CONSUMER", "producer": "PRODUCER"}


# ---------------- 계정 종류 (DEV-307, FEAT-23 AC-23-12) ----------------

# 관리자 목록의 계정 필터. 테스트 = 시드 테스트 계정(is_test_account) 또는
# 운영 검증 계정(ops_tester).
# 탈퇴한 계정은 실사용자로 세고 withdrawn으로만 표시한다.


def test_account_clause():
    return User.is_test_account.is_(True) | User.ops_tester.is_(True)


def kind_clause(kind: str):
    """SQL where 조건. all이면 None."""
    if kind == "test":
        return test_account_clause()
    if kind == "real":
        return ~test_account_clause()
    return None


def account_kind(user: User) -> str:
    if user.is_test_account:
        return "SEED_TEST"
    if user.ops_tester:
        return "OPS_TESTER"
    return "REAL"


def kind_matches(user: User, kind: str) -> bool:
    return kind_label_matches(account_kind(user), kind)


def kind_label_matches(label: str, kind: str) -> bool:
    """account_kind 값(REAL·SEED_TEST·OPS_TESTER)이 필터(real·test·all)에 드는지."""
    return kind == "all" or (label == "REAL") == (kind == "real")


def get_user(db: Session, user_id: str) -> User | None:
    return db.get(User, user_id)


def get_users(db: Session, user_ids: list[str]) -> dict[str, User]:
    if not user_ids:
        return {}
    return {u.id: u for u in db.scalars(select(User).where(User.id.in_(user_ids)))}


def _require_mock_login() -> None:
    if not get_settings().mock_login_enabled:
        raise not_found("지금은 테스트 로그인을 쓸 수 없어요.")


def public_name(user: User | None) -> str:
    """농가에 보이는 소비자 이름(R-15). 닉네임, 없으면 이름 앞 글자 + ○○."""
    if user is None:
        return "고○○"
    if user.deleted_at is not None:
        return WITHDRAWN_NAME
    if user.nickname:
        return user.nickname
    return f"{(user.name or '고')[:1]}○○"


def list_consents(db: Session, user_id: str) -> list[UserConsent]:
    return list(db.scalars(select(UserConsent).where(UserConsent.user_id == user_id)))


def consent_required(db: Session, user: User) -> bool:
    """지금 버전의 필수 동의가 빠졌는가(DEV-113, AC-01-17·18).

    소비자는 약관·개인정보·만 14세, 생산자는 약관·개인정보. 동의했어도 버전이
    `CONSENT_VERSION`이 아니면 다시 받는다. ID 자격 증명이 없는 테스트 계정과 운영자는 false.
    """
    if (user.is_test_account and not user.username) or user.role not in ("CONSUMER", "PRODUCER"):
        return False
    required = REQUIRED_CONSENTS if user.role == "CONSUMER" else REQUIRED_PRODUCER_CONSENTS
    agreed = {
        c.kind for c in list_consents(db, user.id) if c.agreed and c.version == CONSENT_VERSION
    }
    return any(kind not in agreed for kind in required)


def needs_onboarding(db: Session, user: User) -> bool:
    """첫 가입 온보딩이 남았는가(FEAT-01 I2, AC-01-12·17). 소비자 카카오 계정만 해당한다.

    닉네임·연락처 중 하나라도 없거나 지금 버전의 필수 동의(약관·개인정보·만 14세)가
    빠지면 true. 이름은 가입 때 받지 않고 첫 주문서에서 받는다(DEV-142).
    테스트 계정은 시드가 채운 것으로 보고 항상 false.
    """
    if user.role != "CONSUMER" or user.is_test_account:
        return False
    if not (user.nickname or "").strip() or not user.phone.strip():
        return True
    return consent_required(db, user)


def user_view(db: Session, user: User) -> UserView:
    from app.farms import service as farms

    farm = farms.get_farm_of_producer(db, user.id) if user.role == "PRODUCER" else None
    return UserView(
        user_id=user.id,
        name=user.name,
        role=user.role,
        is_test_account=user.is_test_account,
        ops_tester=bool(user.ops_tester),
        farm_id=farm.id if farm else None,
        farm_status=farm.approval_status if farm else "NONE",
        suspend_reason=farm.suspend_reason if farm else None,
        nickname=user.nickname,
        email=user.email,
        phone=user.phone,
        needs_onboarding=needs_onboarding(db, user),
        consent_required=consent_required(db, user),
        origin_notice_read_at=origin_notice_read_at(db, user),
        username=user.username,
        must_change_password=bool(user.must_change_password),
    )


def _notice_row(db: Session, user_id: str, kind: str, version: str) -> NoticeRead | None:
    return db.scalar(
        select(NoticeRead).where(
            NoticeRead.user_id == user_id, NoticeRead.kind == kind, NoticeRead.version == version
        )
    )


def origin_notice_read_at(db: Session, user: User):
    """원산지 표시제도 안내 지금 버전을 읽은 시각(DEV-121). 생산자만, 안 읽었으면 None."""
    if user.role != "PRODUCER":
        return None
    row = _notice_row(db, user.id, "ORIGIN", ORIGIN_NOTICE_VERSION)
    return row.read_at if row else None


def read_notice(db: Session, user: User, data: NoticeReadInput) -> NoticeReadView:
    """농가가 법정 안내를 읽었다고 기록한다(DEV-121, 원산지표시법 제6조 ⑥ 고지 증빙).

    지금 버전만 받는다(옛 화면이 옛 버전을 보내면 400).
    같은 버전을 다시 보내면 처음 시각을 돌려준다.
    """
    if user.role != "PRODUCER":
        raise forbidden("농가 계정만 기록할 수 있어요.")
    version = data.version.strip()
    if version != ORIGIN_NOTICE_VERSION:
        raise invalid({"version": "안내가 바뀌었어요. 새로 열어 다시 읽어 주세요"})
    row = _notice_row(db, user.id, data.kind, version)
    if row is None:
        try:
            # 두 기기에서 동시에 눌러도 한 줄만 남기고 먼저 남은 시각을 돌려준다
            with db.begin_nested():
                row = NoticeRead(
                    id=new_id("nr"), user_id=user.id, kind=data.kind, version=version, read_at=now()
                )
                db.add(row)
        except IntegrityError:
            row = _notice_row(db, user.id, data.kind, version)
    return NoticeReadView(kind=data.kind, version=row.version, read_at=row.read_at)


def update_me(db: Session, user: User, data: MeUpdateInput) -> UserView:
    """온보딩 1장·프로필 수정(SCR-17). 보낸 필드만 검증해 바꾼다."""
    fields: dict[str, str] = {}
    if data.nickname is not None:
        nickname = data.nickname.strip()
        if not 2 <= len(nickname) <= 12:
            fields["nickname"] = "닉네임은 2~12자로 적어 주세요"
    if data.name is not None:
        name = data.name.strip()
        if not 2 <= len(name) <= 20:
            fields["name"] = "이름은 2~20자로 적어 주세요"
    if data.phone is not None and not PHONE.fullmatch(data.phone.strip()):
        fields["phone"] = "휴대폰 번호 형식으로 입력해 주세요"
    if fields:
        raise invalid(fields)
    if data.nickname is not None:
        user.nickname = data.nickname.strip()
    if data.name is not None:
        user.name = data.name.strip()
    if data.phone is not None:
        user.phone = data.phone.strip()
    db.flush()
    return user_view(db, user)


def save_consents(db: Session, user: User, data: ConsentsInput) -> list[ConsentView]:
    """가입 동의 저장(AC-01-14). 항목마다 최근 한 줄, 시각·버전을 기록한다(R-03과 같은 방식)."""
    existing = {c.kind: c for c in list_consents(db, user.id)}
    at = now()
    for item in data.consents:
        row = existing.get(item.kind)
        if row is None:
            row = UserConsent(id=new_id("c"), user_id=user.id, kind=item.kind)
            db.add(row)
            existing[item.kind] = row
        row.version = item.version.strip()
        row.agreed = item.agreed
        row.agreed_at = at
    db.flush()
    return consent_views(db, user.id)


def consent_views(db: Session, user_id: str) -> list[ConsentView]:
    return [
        ConsentView(kind=c.kind, version=c.version, agreed=c.agreed, agreed_at=c.agreed_at)
        for c in sorted(list_consents(db, user_id), key=lambda c: c.kind)
    ]


def test_accounts(db: Session, app: str) -> list[TestAccount]:
    from app.farms import service as farms

    _require_mock_login()
    users = get_users(db, TEST_ACCOUNTS[app])
    result = []
    for uid in TEST_ACCOUNTS[app]:
        user = users.get(uid)
        if user is None or not user.is_test_account or user.uat_closed_at is not None:
            continue
        farm = farms.get_farm_of_producer(db, uid)
        result.append(
            TestAccount(
                user_id=uid,
                name=user.name,
                role=user.role,
                farm_status=farm.approval_status if farm else "NONE",
                farm_name=farm.name if farm else None,
            )
        )
    return result


def test_login(db: Session, user_id: str, app: str) -> LoginResult:
    """시드 테스트 계정만 로그인한다. 새 계정은 만들지 않는다(AC-01-4)."""
    _require_mock_login()
    user = get_user(db, user_id)
    if user is None or not user.is_test_account or user.uat_closed_at is not None:
        raise not_found("테스트 계정이 아니에요.")
    if user.role != APP_ROLE[app]:
        raise forbidden("이 앱의 계정이 아니에요.", reason="WRONG_APP")
    return _login_result(db, user)


# ---- 카카오 로그인 (FEAT-01 I2, ADR 0003·0010) ----

KAKAO_TOKEN_URL = "https://kauth.kakao.com/oauth/token"
KAKAO_ME_URL = "https://kapi.kakao.com/v2/user/me"
# 각 앱의 복귀 경로. 카카오 개발자 콘솔에는 <앱 주소>/auth/kakao 를 등록한다
KAKAO_REDIRECT_PATH = "/auth/kakao"
KAKAO_TIMEOUT_SECONDS = 8.0


class KakaoError(Exception):
    """카카오 토큰 교환·사용자 조회 실패."""


def kakao_config() -> KakaoConfig:
    settings = get_settings()
    enabled = bool(settings.kakao_rest_api_key)
    return KakaoConfig(
        enabled=enabled,
        client_id=settings.kakao_rest_api_key if enabled else None,
        redirect_path=KAKAO_REDIRECT_PATH,
    )


def _require_kakao() -> None:
    if not get_settings().kakao_rest_api_key:
        raise not_found("지금은 카카오 로그인을 쓸 수 없어요.")


def _allowed_redirect(redirect_uri: str, app: str) -> bool:
    """그 앱 주소(대표 + 보조, DEV-236)의 /auth/kakao 만 허용한다(CORS 허용 목록과 같은 출처).

    다른 앱 주소로 받은 코드는 거절한다.
    """
    urls = get_settings().app_urls(app)
    return redirect_uri in {f"{url}{KAKAO_REDIRECT_PATH}" for url in urls}


# 이름이 없는 카카오 생산자 계정의 자리 이름(가입 신청 SCR-20에서 대표자 이름으로 바뀐다)
KAKAO_PLACEHOLDER_NAME = "카카오 사용자"


@dataclass(frozen=True)
class KakaoProfile:
    """카카오에서 받은 것. 식별은 kakao_id, 이메일은 연락용.

    이름·전화번호는 비즈 앱 동의항목 심사 뒤에만 온다(2단계).
    """

    kakao_id: str
    email: str = ""
    name: str = ""
    phone: str = ""


def _kakao_phone(raw: str) -> str:
    """카카오 전화번호(+82 10-1234-5678)를 010-1234-5678 꼴로. 국내 번호가 아니면 빈 값."""
    digits = re.sub(r"\D", "", raw)
    if digits.startswith("82"):
        digits = "0" + digits[2:]
    if len(digits) == 11 and digits.startswith("01"):
        return f"{digits[:3]}-{digits[3:7]}-{digits[7:]}"
    if len(digits) == 10 and digits.startswith("01"):
        return f"{digits[:3]}-{digits[3:6]}-{digits[6:]}"
    return ""


def _kakao_fetch(code: str, redirect_uri: str) -> KakaoProfile:
    """인가 코드 → 카카오 식별자와 동의받은 항목(이메일, 심사 뒤 이름·전화번호).

    빠진 값은 온보딩에서 직접 입력한다(FEAT-01 I2). 테스트에서 바꿔 끼운다.
    """
    settings = get_settings()
    data = {
        "grant_type": "authorization_code",
        "client_id": settings.kakao_rest_api_key,
        "redirect_uri": redirect_uri,
        "code": code,
    }
    if settings.kakao_client_secret:
        data["client_secret"] = settings.kakao_client_secret
    with httpx.Client(timeout=KAKAO_TIMEOUT_SECONDS) as http:
        token = http.post(
            KAKAO_TOKEN_URL,
            data=data,
            headers={"Content-Type": "application/x-www-form-urlencoded;charset=utf-8"},
        )
        if token.status_code != 200:
            raise KakaoError(f"token exchange failed: {token.status_code}")
        access_token = token.json().get("access_token")
        if not access_token:
            raise KakaoError("token exchange returned no access_token")
        me = http.get(KAKAO_ME_URL, headers={"Authorization": f"Bearer {access_token}"})
        if me.status_code != 200:
            raise KakaoError(f"user lookup failed: {me.status_code}")
    body = me.json()
    kakao_id = body.get("id")
    if kakao_id is None:
        raise KakaoError("user lookup returned no id")
    account = body.get("kakao_account") or {}
    return KakaoProfile(
        kakao_id=str(kakao_id),
        email=str(account.get("email") or ""),
        name=str(account.get("name") or ""),
        phone=str(account.get("phone_number") or ""),
    )


def kakao_login(db: Session, code: str, redirect_uri: str, app: str) -> KakaoLoginResult:
    """카카오 인가 코드로 로그인. (카카오 식별자, 역할)마다 계정 하나(ADR 0010).

    기존 회원은 로그인한다. 카카오에서 온 이름·전화번호는 빈 칸에만 채운다(고친 값은 덮지 않는다).
    새 사용자는 계정을 만들지 않고 가입 토큰만 준다.
    약관 동의(`kakao_signup`)를 마쳐야 계정이 생긴다(DEV-132).
    """
    _require_kakao()
    if not _allowed_redirect(redirect_uri, app):
        raise invalid(
            {"redirectUri": "허용된 복귀 주소가 아니에요"}, "카카오 로그인 주소를 확인해 주세요."
        )
    try:
        profile = _kakao_fetch(code, redirect_uri)
    except (KakaoError, httpx.HTTPError) as exc:
        raise invalid(
            {"code": "카카오 인증에 실패했어요"}, "카카오 로그인에 실패했어요. 다시 시도해 주세요."
        ) from exc
    role = APP_ROLE[app]
    kakao_phone = _kakao_phone(profile.phone)
    user = db.scalar(select(User).where(User.kakao_id == profile.kakao_id, User.role == role))
    if user is None:
        email = profile.email.strip()[:200]
        token = issue_signup_token(
            {
                "kid": profile.kakao_id,
                "role": role,
                "email": email,
                "name": profile.name.strip()[:100],
                "phone": kakao_phone,
            }
        )
        return KakaoLoginResult(signup=KakaoSignup(signup_token=token, email=email or None))
    if user.uat_closed_at is not None:
        raise _invalid_login()
    if profile.email.strip():
        user.email = profile.email.strip()[:200]
    if not user.name.strip() and profile.name.strip():
        user.name = profile.name.strip()[:100]
    if not user.phone.strip() and kakao_phone:
        user.phone = kakao_phone
    db.flush()
    return KakaoLoginResult(
        access_token=issue_token(user.id, user.role, user.token_version),
        user=user_view(db, user),
    )


def kakao_signup(db: Session, data: KakaoSignupInput) -> LoginResult:
    """약관 동의와 함께 카카오 계정을 만든다(DEV-132, AC-01-19).

    역할별 필수 동의(소비자 약관·개인정보·만 14세, 생산자 약관·개인정보)가
    지금 버전으로 모두 있어야 한다. 계정과 동의 기록은 한 트랜잭션으로 만든다.
    그 사이 같은 카카오 계정이 생겼으면 그 계정으로 로그인한다.
    """
    claims = read_signup_token(data.signup_token)
    if (
        claims is None
        or claims.get("role") not in ("CONSUMER", "PRODUCER")
        or not claims.get("kid")
    ):
        raise invalid(
            {"signupToken": "가입 요청이 만료됐어요"}, "카카오 로그인부터 다시 해 주세요."
        )
    role = claims["role"]
    required = REQUIRED_CONSENTS if role == "CONSUMER" else REQUIRED_PRODUCER_CONSENTS
    agreed = {c.kind for c in data.consents if c.agreed and c.version.strip() == CONSENT_VERSION}
    if any(kind not in agreed for kind in required):
        raise invalid({"consents": "필수 약관에 모두 동의해 주세요"})
    user = db.scalar(select(User).where(User.kakao_id == claims["kid"], User.role == role))
    if user is None:
        # 소비자는 온보딩에서 이름을 받는다. 생산자는 가입 신청(SCR-20) 전까지 자리 이름
        name = str(claims.get("name") or "")[:100]
        if not name and role == "PRODUCER":
            name = KAKAO_PLACEHOLDER_NAME
        user = User(
            id=new_id("u"),
            kakao_id=claims["kid"],
            is_test_account=False,
            role=role,
            name=name,
            phone=str(claims.get("phone") or ""),
            email=str(claims.get("email") or "")[:200] or None,
            created_at=now(),
        )
        db.add(user)
        db.flush()
        if role == "CONSUMER":
            # 가입과 같은 트랜잭션에서 farmclub 문의 대화방을 연다(DEV-150, FEAT-34)
            from app.messaging.support import ensure_consumer_support

            ensure_consumer_support(db, user.id)
    if user.uat_closed_at is not None:
        raise _invalid_login()
    save_consents(db, user, ConsentsInput(consents=data.consents))
    return _login_result(db, user)


# ---- 아이디·비밀번호 로그인 (DEV-363, FEAT-01 AC-01-22~33) ----
# 공개 가입은 없다. 운영자가 관리자 웹에서 아이디 계정을 만들고 임시 비밀번호를 알려 준다(PM 11/18).

INVALID_LOGIN_MESSAGE = "아이디 또는 비밀번호가 맞지 않아요"
# 아이디로 가입한 생산자의 자리 이름(가입 신청 SCR-20에서 대표자 이름으로 바뀐다)
PASSWORD_PLACEHOLDER_NAME = "농가 사용자"


def _password_user(db: Session, username: str, role: str) -> User | None:
    return db.scalar(
        select(User).where(
            User.username == username, User.role == role, User.deleted_at.is_(None)
        )
    )


def _login_key(role: str, username: str) -> str:
    return f"{role}:{username}"


def _login_result(db: Session, user: User) -> LoginResult:
    return LoginResult(
        access_token=issue_token(user.id, user.role, user.token_version),
        user=user_view(db, user),
    )


def create_id_account(db: Session, data: IdAccountInput) -> tuple[User, str]:
    """운영자가 아이디 계정을 만든다(AC-01-22). 임시 비밀번호를 서버가 만들어 해시만 저장하고
    평문은 돌려줄 뿐이다. 첫 로그인에서 비밀번호를 바꾸고(AC-01-31)
    필수 약관에 동의해야 쓴다(AC-01-23).

    소비자는 닉네임(2~12자)이 필요하고 휴대폰은 선택이다(없으면 첫 로그인 온보딩에서 받는다).
    생산자는 농가 없는 계정으로 생기고 동의 뒤 가입 신청(SCR-20)으로 간다.
    호출한 쪽이 감사·커밋을 맡는다.
    """
    role = APP_ROLE[data.app]
    username = passwords.normalize_username(data.username)
    nickname = (data.nickname or "").strip()
    phone = (data.phone or "").strip()
    fields: dict[str, str] = {}
    if error := passwords.username_error(username):
        fields["username"] = error
    if role == "CONSUMER":
        if not 2 <= len(nickname) <= 12:
            fields["nickname"] = "닉네임은 2~12자로 적어 주세요"
        if phone and not PHONE.fullmatch(phone):
            fields["phone"] = "휴대폰 번호 형식으로 입력해 주세요"
    elif nickname and not 2 <= len(nickname) <= 20:
        fields["nickname"] = "이름은 2~20자로 적어 주세요"
    if "username" not in fields and _password_user(db, username, role) is not None:
        fields["username"] = "이미 쓰는 아이디예요"
    if fields:
        raise invalid(fields)
    value = passwords.temporary_password()
    user = User(
        id=new_id("u"),
        kakao_id=None,
        is_test_account=False,
        role=role,
        name="" if role == "CONSUMER" else (nickname or PASSWORD_PLACEHOLDER_NAME),
        phone=phone if role == "CONSUMER" else "",
        nickname=nickname if role == "CONSUMER" else None,
        email=None,
        created_at=now(),
        username=username,
        password_hash=passwords.hash_password(value),
        must_change_password=True,
        token_version=0,
    )
    try:
        with db.begin_nested():
            db.add(user)
            db.flush()
    except IntegrityError:
        raise invalid({"username": "이미 쓰는 아이디예요"}) from None
    if role == "CONSUMER":
        # 카카오 가입처럼 farmclub 문의 대화방을 연다(DEV-150, FEAT-34)
        from app.messaging.support import ensure_consumer_support

        ensure_consumer_support(db, user.id)
    return user, value


def password_login(db: Session, data: PasswordLoginInput) -> LoginResult:
    """아이디·비밀번호 로그인(AC-01-26·27). 틀린 아이디·틀린 비밀번호는 같은 401 문구.

    잠겨 있으면 검증 전에 429. 없는 아이디도 더미 해시를 검증한다(시간 차이 없음).
    """
    role = APP_ROLE[data.app]
    username = passwords.normalize_username(data.username)
    key = _login_key(role, username)
    # 검증 전에 아이디 시도를 먼저 센다(행 잠금 안에서). 동시에 여러 번 보내도 10번을 넘겨
    # 맞혀 볼 수 없고, 이미 잠겼으면 여기서 429. 성공하면 커밋 뒤 라우터가 지운다
    throttle.hit(key)
    user_id: str | None = None
    old_hash: str | None = None
    if passwords.USERNAME_RE.fullmatch(username):
        row = db.execute(
            select(User.id, User.password_hash).where(
                User.username == username, User.role == role, User.deleted_at.is_(None),
                User.uat_closed_at.is_(None),
            )
        ).first()
        if row is not None:
            user_id, old_hash = row
    # argon2(세마포어 대기 포함)를 도는 동안 DB 연결을 쥐지 않는다
    # (로그인이 몰려도 연결 풀을 묶지 않게)
    db.rollback()
    if user_id is None or not old_hash:
        passwords.dummy_verify(data.password)
        ok = False
    else:
        ok = passwords.verify_password(old_hash, data.password)
    if not ok:
        raise _invalid_login()
    new_hash: str | None = None
    if passwords.needs_rehash(old_hash):
        candidate = passwords.hash_password(data.password)
        # 그사이 비밀번호 변경·임시 비밀번호 발급이 있었으면 덮어쓰지 않는다
        # (옛 비밀번호를 되살리지 않게)
        changed = db.execute(
            update(User)
            .where(User.id == user_id, User.password_hash == old_hash)
            .values(password_hash=candidate)
        ).rowcount
        if changed:
            new_hash = candidate
    user = db.get(User, user_id)
    # 검증한 뒤 비밀번호가 바뀌었거나 탈퇴했으면 이 로그인은 받지 않는다
    stale = user is None or user.deleted_at is not None or user.uat_closed_at is not None
    if stale or user.password_hash not in (old_hash, new_hash):
        db.rollback()
        raise _invalid_login()
    return _login_result(db, user)


def _invalid_login() -> ApiError:
    return ApiError(
        401, "UNAUTHENTICATED", INVALID_LOGIN_MESSAGE, {"reason": "INVALID_CREDENTIALS"}
    )


def finish_login(role: str, username: str) -> None:
    """로그인이 커밋된 뒤 그 아이디의 시도 수를 지운다."""
    throttle.reset(_login_key(role, passwords.normalize_username(username)))


def change_password(db: Session, user: User, data: PasswordChangeInput) -> LoginResult:
    """비밀번호 변경(AC-01-30·31). 지금 비밀번호가 맞아야 하고, 그 사용자의 모든 토큰을 끊는다.

    틀린 지금 비밀번호는 로그인 실패처럼 세어 10번이면 잠긴다. 새 토큰을 돌려준다.
    """
    if not user.username or not user.password_hash:
        raise forbidden(
            "아이디로 가입한 계정만 비밀번호를 바꿀 수 있어요.", reason="NOT_PASSWORD_ACCOUNT"
        )
    user_id, role, username = user.id, user.role, user.username
    # 새 비밀번호 규칙은 시도를 세기 전에 본다(지금 비밀번호를 맞혀 보는 시도가 아니므로)
    if error := passwords.password_error(data.new_password, username):
        raise invalid({"newPassword": error})
    if data.new_password == data.current_password:
        raise invalid({"newPassword": "지금과 다른 비밀번호를 써 주세요"})
    # 로그인처럼 시도를 먼저 센다(지금 비밀번호 추측도 아이디 잠금에 든다). 잠겼으면 429
    db.rollback()
    throttle.hit(_login_key(role, username))
    # 행을 잠그고 최신 값으로 다시 읽은 뒤 검증한다(동시 변경·임시 비밀번호 발급과 덮어쓰지 않게)
    locked = db.scalar(
        select(User)
        .where(User.id == user_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if locked is None or not locked.password_hash:
        raise not_found()
    if not passwords.verify_password(locked.password_hash, data.current_password):
        db.rollback()
        raise invalid({"currentPassword": "지금 비밀번호가 맞지 않아요"})
    locked.password_hash = passwords.hash_password(data.new_password)
    locked.must_change_password = False
    locked.token_version += 1
    db.flush()
    return _login_result(db, locked)


def issue_temporary_password(db: Session, user: User) -> str:
    """운영자 임시 비밀번호(AC-01-31). 해시만 저장하고 평문은 돌려줄 뿐 남기지 않는다.

    바꿀 때까지 다른 API는 막히고(`must_change_password`), 그 전 토큰은 모두 끊긴다.
    호출한 쪽이 감사 기록·커밋을 맡는다.
    """
    if user.role not in ("CONSUMER", "PRODUCER") or not user.username or user.deleted_at:
        raise conflict(
            "NOT_PASSWORD_ACCOUNT", "아이디로 가입한 계정만 임시 비밀번호를 줄 수 있어요."
        )
    value = passwords.temporary_password()
    user.password_hash = passwords.hash_password(value)
    user.must_change_password = True
    user.token_version += 1
    db.flush()
    return value


def provision_id_credentials(db: Session, user: User, username: str) -> str:
    """기존 UAT 시드 생산자에 ID 로그인만 붙인다(DEV-439).

    호출자는 User 행을 잠그고 기존 farm link 존재를 확인한다. 이 함수는 user.id, role,
    test 분류, farm/product/order 데이터는 바꾸지 않는다. 평문은 호출자에게 한 번만 돌려준다.
    """
    if (
        user.deleted_at is not None
        or not user.is_test_account
        or user.role != "PRODUCER"
        or user.kakao_id is not None
    ):
        raise conflict(
            "NOT_ELIGIBLE_PRODUCER",
            "기존 UAT 생산자 계정만 아이디 로그인을 설정할 수 있어요.",
        )
    if user.username is not None or user.password_hash is not None:
        raise conflict(
            "ID_CREDENTIALS_ALREADY_PROVISIONED",
            "이미 아이디 로그인이 설정된 계정이에요.",
        )

    normalized = passwords.normalize_username(username)
    if error := passwords.username_error(normalized):
        raise invalid({"username": error})
    if _password_user(db, normalized, user.role) is not None:
        raise invalid({"username": "이미 쓰는 아이디예요"})

    value = passwords.temporary_password()
    user.username = normalized
    user.password_hash = passwords.hash_password(value)
    user.must_change_password = True
    user.token_version += 1
    try:
        db.flush()
    except IntegrityError:
        raise invalid({"username": "이미 쓰는 아이디예요"}) from None
    return value


def unlock_login(role: str, username: str | None) -> None:
    """임시 비밀번호 발급·비밀번호 변경 뒤 그 아이디의 로그인 잠금을 푼다(커밋 뒤에 부른다)."""
    if username:
        throttle.reset(_login_key(role, username))


def _application_view(user: User, farm) -> ProducerApplication:
    return ProducerApplication(
        farm_id=farm.id,
        owner_name=user.name,
        farm_name=farm.name,
        region=farm.region,
        main_items=farm.main_items,
        phone=farm.contact_phone,
        status=farm.approval_status,
        reject_reason=farm.reject_reason,
        submitted_at=farm.applied_at.astimezone(UTC),
        decided_at=farm.decided_at.astimezone(UTC) if farm.decided_at is not None else None,
    )


def producer_application(db: Session, user: User) -> ProducerApplication:
    from app.farms import service as farms

    farm = farms.get_farm_of_producer(db, user.id)
    if farm is None:
        raise not_found("신청 내역이 없어요.")
    return _application_view(user, farm)


def list_producer_applications(
    db: Session, status: str | None, kind: str = "all"
) -> list[AdminProducerApplication]:
    """운영자 가입 신청 목록(DEV-82). 대표자 이름은 생산자 계정 이름. kind는 계정 필터(DEV-307)."""
    from app.farms import service as farms

    rows = farms.list_applications(db, status)
    users = get_users(db, [f.producer_id for f in rows])
    return [
        AdminProducerApplication(
            **_application_view(users[f.producer_id], f).model_dump(),
            producer_id=f.producer_id,
            account_kind=account_kind(users[f.producer_id]),
            withdrawn=users[f.producer_id].deleted_at is not None,
        )
        for f in rows
        if f.producer_id in users and kind_matches(users[f.producer_id], kind)
    ]


def submit_producer_application(
    db: Session, user: User, data: ProducerApplicationInput
) -> ProducerApplication:
    from app.farms import service as farms

    fields = {}
    if not data.owner_name.strip():
        fields["ownerName"] = "대표자 이름을 적어 주세요"
    if not data.farm_name.strip():
        fields["farmName"] = "농가 이름을 적어 주세요"
    if not data.region.strip():
        fields["region"] = "지역을 적어 주세요"
    if not data.main_items.strip():
        fields["mainItems"] = "주로 키우는 것을 적어 주세요"
    if not PHONE.fullmatch(data.phone.strip()):
        fields["phone"] = "휴대폰 번호 형식으로 입력해 주세요"
    if fields:
        raise invalid(fields)

    locked_user = db.scalar(select(User).where(User.id == user.id).with_for_update())
    if locked_user is None:
        raise not_found()
    user = locked_user
    farm = farms.submit_application(
        db,
        producer_id=user.id,
        name=data.farm_name.strip(),
        region=data.region.strip(),
        main_items=data.main_items.strip(),
        contact_phone=data.phone.strip(),
    )
    user.name = data.owner_name.strip()
    db.flush()
    return _application_view(user, farm)


def decide_producer_application(
    db: Session,
    farm_id: str,
    approved: bool,
    manager_id: str,
    reason: str | None = None,
) -> ProducerDecision:
    from app.farms import service as farms

    farm = farms.decide_application(db, farm_id, approved, manager_id, reason)
    if approved:
        # 승인과 같은 트랜잭션에서 farmclub 문의 대화방을 연다(DEV-111, FEAT-34)
        from app.messaging.support import ensure_support_thread

        ensure_support_thread(db, farm.id)
    return ProducerDecision(
        farm_id=farm.id,
        status=farm.approval_status,
        reject_reason=farm.reject_reason,
        decided_at=farm.decided_at,
    )


def producer_decision_history(db: Session, farm_id: str) -> list[ProducerDecisionHistoryView]:
    from app.farms import service as farms

    return farms.decision_history(db, farm_id)


def _address(a: ShippingAddress) -> Address:
    return Address(
        address_id=a.id,
        recipient_name=a.recipient_name,
        recipient_phone=a.recipient_phone,
        postal_code=a.postal_code,
        address=a.address,
        address_detail=a.address_detail,
        label=a.label,
        is_default=a.is_default,
    )


def list_addresses(db: Session, user_id: str) -> list[Address]:
    rows = db.scalars(
        select(ShippingAddress)
        .where(ShippingAddress.user_id == user_id)
        .order_by(ShippingAddress.is_default.desc(), ShippingAddress.created_at)
    )
    return [_address(a) for a in rows]


def validate_recipient(name: str, phone: str, postal_code: str, address: str) -> dict[str, str]:
    fields = {}
    if not name.strip():
        fields["recipientName"] = "받는 사람을 적어 주세요"
    if not PHONE.match(phone.strip()):
        fields["recipientPhone"] = "휴대폰 번호 형식으로 입력해 주세요"
    if not postal_code.strip() or not address.strip():
        fields["address"] = "우편번호와 주소를 입력해 주세요"
    return fields


def add_address(db: Session, user_id: str, data: AddressInput) -> Address:
    fields = validate_recipient(
        data.recipient_name, data.recipient_phone, data.postal_code, data.address
    )
    if fields:
        raise invalid(fields)
    existing = db.scalars(select(ShippingAddress).where(ShippingAddress.user_id == user_id)).all()
    if len(existing) >= ADDRESS_LIMIT:
        raise conflict(
            "ADDRESS_LIMIT",
            f"배송지는 {ADDRESS_LIMIT}개까지 저장할 수 있어요. 안 쓰는 배송지를 지워 주세요.",
            limit=ADDRESS_LIMIT,
        )
    is_default = data.is_default or not existing
    if is_default:
        for a in existing:
            a.is_default = False
    row = ShippingAddress(
        id=new_id("a"),
        user_id=user_id,
        label=data.label,
        recipient_name=data.recipient_name.strip(),
        recipient_phone=data.recipient_phone.strip(),
        postal_code=data.postal_code.strip(),
        address=data.address.strip(),
        address_detail=data.address_detail.strip(),
        is_default=is_default,
        created_at=now(),
    )
    db.add(row)
    db.flush()
    return _address(row)


def _own_address(db: Session, user_id: str, address_id: str) -> ShippingAddress:
    row = db.get(ShippingAddress, address_id)
    if row is None or row.user_id != user_id:
        raise not_found("배송지를 찾을 수 없어요.")
    return row


def update_address(db: Session, user_id: str, address_id: str, data: dict) -> Address:
    """배송지 수정(SCR-17 하위). 보낸 필드만 바꾸고, 기본으로 바꾸면 다른 배송지의 기본을 내린다."""
    row = _own_address(db, user_id, address_id)
    merged = {
        "recipient_name": row.recipient_name,
        "recipient_phone": row.recipient_phone,
        "postal_code": row.postal_code,
        "address": row.address,
        "address_detail": row.address_detail,
        "label": row.label,
    }
    for key in merged:
        if key in data and data[key] is not None:
            merged[key] = data[key]
    fields = validate_recipient(
        merged["recipient_name"],
        merged["recipient_phone"],
        merged["postal_code"],
        merged["address"],
    )
    if fields:
        raise invalid(fields)
    row.recipient_name = merged["recipient_name"].strip()
    row.recipient_phone = merged["recipient_phone"].strip()
    row.postal_code = merged["postal_code"].strip()
    row.address = merged["address"].strip()
    row.address_detail = (merged["address_detail"] or "").strip()
    row.label = merged["label"]
    if data.get("is_default"):
        for a in db.scalars(select(ShippingAddress).where(ShippingAddress.user_id == user_id)):
            a.is_default = a is row
    db.flush()
    return _address(row)


def delete_address(db: Session, user_id: str, address_id: str) -> None:
    """배송지 삭제. 기본을 지우면 가장 최근 배송지가 기본이 된다. 지난 주문은 그대로."""
    row = _own_address(db, user_id, address_id)
    was_default = row.is_default
    db.delete(row)
    db.flush()
    if was_default:
        latest = db.scalar(
            select(ShippingAddress)
            .where(ShippingAddress.user_id == user_id)
            .order_by(ShippingAddress.created_at.desc(), ShippingAddress.id.desc())
            .limit(1)
        )
        if latest is not None:
            latest.is_default = True
            db.flush()


def save_order_address(db: Session, user_id: str, data: AddressInput) -> None:
    """주문서의 '기본 배송지로 저장'(FEAT-08). 같은 주소가 있으면 기본으로만 바꾼다.

    50개가 다 찼으면 주문은 그대로 두고 저장만 건너뛴다(주문이 배송지 한도에 막히지 않게).
    """
    rows = db.scalars(select(ShippingAddress).where(ShippingAddress.user_id == user_id)).all()
    same = next(
        (
            a
            for a in rows
            if a.address == data.address.strip() and a.address_detail == data.address_detail.strip()
        ),
        None,
    )
    if same is None and len(rows) >= ADDRESS_LIMIT:
        return
    for a in rows:
        a.is_default = a is same
    if same is None:
        add_address(db, user_id, data.model_copy(update={"is_default": True}))


# ---------------- 회원 탈퇴 (DEV-94, AC-01-20) ----------------

WITHDRAWN_NAME = "탈퇴한 회원"
WITHDRAWN_MESSAGE = "탈퇴한 회원의 메시지예요."
FARM_WITHDRAWN_REASON = "농가가 탈퇴했어요"
# 입금 대기부터 배송 중까지는 거래가 끝나지 않았다. 이런 주문이 있으면 탈퇴를 막는다(D5)
OPEN_ORDER_STATUSES = ("PENDING_PAYMENT", "AWAITING_DEPOSIT", "RESERVED", "PREPARING", "SHIPPED")


def withdraw(db: Session, user: User) -> None:
    """회원 탈퇴(DEV-94). 개인정보를 지우고 행만 남긴다(익명화, server/tasks.md D1~D8).

    - 주문·입금·환불은 전자상거래법 보존 기간 동안 그대로 둔다(D2). 동의 기록도 증빙으로 남긴다(D8).
    - 쓴 채팅·소식 답장 본문과 사진은 지운다. 주문 문제 문의는 분쟁 기록이라 남긴다(D3·D4).
    - 생산자는 농가를 숨기고 입금 계좌·연락처를 지운다(D6).
    - 카카오 회원번호를 지워 같은 카카오로 다시 오면 새 사용자다(D7).
    """
    from app.farms import service as farms
    from app.farms.models import Follow
    from app.messaging.models import PrivateAttachment, Reaction, RoomReply, Thread, ThreadMessage
    from app.orders.models import Order

    if user.role not in ("CONSUMER", "PRODUCER"):
        # 운영자·farmclub 문의 계정은 앱에서 탈퇴하지 않는다
        raise forbidden("이 계정은 탈퇴할 수 없어요.")
    if user.is_test_account:
        raise forbidden("테스트 계정은 탈퇴할 수 없어요.", reason="TEST_ACCOUNT")
    farm = farms.get_farm_of_producer(db, user.id) if user.role == "PRODUCER" else None
    if user.role == "PRODUCER":
        scope = Order.product_id.in_(_farm_product_ids(db, farm.id) if farm else [])
    else:
        scope = Order.consumer_id == user.id
    open_orders = select(Order.order_no).where(scope, Order.status.in_(OPEN_ORDER_STATUSES))
    blocking = sorted(db.scalars(open_orders))
    if blocking:
        raise conflict(
            "WITHDRAW_BLOCKED",
            "끝나지 않은 주문이 있어요. 주문이 끝난 뒤 탈퇴할 수 있어요.",
            orderNos=blocking,
        )

    # 저장 배송지·좋아요·팔로우(팔로워 수도 줄인다)
    for row in db.scalars(select(ShippingAddress).where(ShippingAddress.user_id == user.id)):
        db.delete(row)
    for row in db.scalars(select(Reaction).where(Reaction.user_id == user.id)):
        db.delete(row)
    for follow in db.scalars(select(Follow).where(Follow.consumer_id == user.id)):
        followed = farms.get_farm(db, follow.farm_id)
        if followed is not None and followed.follower_count > 0:
            followed.follower_count -= 1
        db.delete(follow)
    # 소식 답장 본문, 1:1 채팅에서 이 회원이 쓴 메시지(주문 문의 제외)
    for reply in db.scalars(select(RoomReply).where(RoomReply.consumer_id == user.id)):
        reply.body = WITHDRAWN_MESSAGE
    thread_ids = list(db.scalars(select(Thread.id).where(Thread.consumer_id == user.id)))
    if thread_ids:
        mine = select(ThreadMessage).where(
            ThreadMessage.thread_id.in_(thread_ids),
            ThreadMessage.sender_type == "CONSUMER",
            ThreadMessage.order_id.is_(None),
            ThreadMessage.inquiry_id.is_(None),
        )
        for message in db.scalars(mine):
            message.body = WITHDRAWN_MESSAGE
            message.photos = []
            message.attachment_ids = []
    for attachment in db.scalars(
        select(PrivateAttachment).where(
            PrivateAttachment.uploader_id == user.id, PrivateAttachment.order_id.is_(None)
        )
    ):
        db.delete(attachment)
    # farmclub 문의 대화방(DEV-150)에 쓴 문의도 지운다
    from app.messaging.support import scrub_consumer_support

    scrub_consumer_support(db, user.id)

    if farm is not None:
        farm.approval_status = "SUSPENDED"
        farm.suspend_reason = FARM_WITHDRAWN_REASON
        farm.bank_name = None
        farm.account_number = None
        farm.account_holder = None
        farm.contact_phone = ""

    user.name = ""
    user.nickname = None
    user.phone = ""
    user.email = None
    user.kakao_id = None
    # 아이디·비밀번호도 지운다(DEV-363). 아이디는 예약하지 않아 다시 가입할 수 있고,
    # 그러면 새 사용자다
    user.username = None
    user.password_hash = None
    user.must_change_password = False
    user.deleted_at = now()
    db.flush()


def _farm_product_ids(db: Session, farm_id: str) -> list[str]:
    from app.catalog.models import Product

    return list(db.scalars(select(Product.id).where(Product.farm_id == farm_id)))
