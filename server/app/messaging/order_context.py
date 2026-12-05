"""Current order eligibility; a stored link alone never grants access.

A stored context counts while its order is the consumer's own order of that farm with payment
history, or awaiting a deposit. Contexts have an origin (`source`):
- CONSUMER: the consumer's own paid-order entry (and order inquiries). These are the chat's
  linked orders (`page.orders`), so the consumer app asks which order a message is about.
- PRODUCER: a producer's '채팅하기' from an awaiting-deposit order (DEV-342). It only lets the
  buyer see and answer the chat whether or not they follow the farm; it does not switch the chat
  into order-inquiry mode.
Consumers still start order chats and file problem inquiries from paid orders only.
"""

from sqlalchemy import literal, or_, select, union
from sqlalchemy.orm import Session

from app.core.errors import not_found
from app.messaging.models import OrderInquiry, Thread, ThreadOrderContext
from app.orders import service as orders

PRODUCER = "PRODUCER"


def require_paid_order(
    db: Session, consumer_id: str, farm_id: str, order_id: str, *, fresh: bool = False
):
    order = orders.get_paid_order_of(db, consumer_id, order_id)
    if fresh and order is not None:
        db.refresh(order)
        order = orders.get_paid_order_of(db, consumer_id, order_id)
    if order is None or not orders.order_belongs_to_farm(db, order, farm_id):
        raise not_found("결제한 본인 주문만 문의할 수 있어요.")
    return order


def eligible_order_ids(
    db: Session, thread: Thread, *, sources=("CONSUMER",), fresh: bool = False
) -> list[str]:
    """Read-only, including legitimate historical inquiries without backfill.

    Default: the chat's linked orders (consumer-origin contexts and inquiries).
    """
    contexts = select(ThreadOrderContext.order_id).where(
        ThreadOrderContext.thread_id == thread.id, ThreadOrderContext.source.in_(sources)
    )
    if "CONSUMER" in sources:
        query = union(
            contexts, select(OrderInquiry.order_id).where(OrderInquiry.thread_id == thread.id)
        )
    else:
        query = contexts
    recorded = db.scalars(query)
    result = []
    for order_id in recorded:
        order = orders.get_chat_order_of(db, thread.consumer_id, order_id)
        if fresh and order is not None:
            # 저장 직전 다시 확인: 그사이(AI 호출 중) 취소·상태 변경을 놓치지 않게
            # DB에서 다시 읽는다
            db.refresh(order)
            order = orders.get_chat_order_of(db, thread.consumer_id, order_id)
        if order is not None and orders.order_belongs_to_farm(db, order, thread.farm_id):
            result.append(order_id)
    return sorted(result)


def has_order_context(db: Session, thread: Thread) -> bool:
    """Visibility without following: any current context, consumer- or producer-origin."""
    return bool(eligible_order_ids(db, thread, sources=("CONSUMER", PRODUCER)))


def context_sources(db: Session, threads: list[Thread]) -> dict[str, set[str]]:
    """여러 대화의 지금 유효한 주문 문맥 출처(CONSUMER·PRODUCER)를 조회 한 번으로(DEV-580).

    대화마다 `eligible_order_ids`(기본값 = CONSUMER, 문의 포함)와 `has_producer_context`를
    부르는 것과 같은 판정이다: 저장된 문맥·문의의 주문이 그 대화 소비자 본인 주문이고 결제
    이력이 있거나 입금 대기이며(`orders.get_chat_order_of`), 상품이 그 대화 농가 것
    (`orders.order_belongs_to_farm`)일 때만 센다. 유효한 문맥이 없는 대화는 결과에 없다.
    """
    from app.catalog.models import Product
    from app.orders.models import Order

    ids = [t.id for t in threads]
    if not ids:
        return {}
    recorded = union(
        select(
            ThreadOrderContext.thread_id, ThreadOrderContext.order_id, ThreadOrderContext.source
        ).where(
            ThreadOrderContext.thread_id.in_(ids),
            ThreadOrderContext.source.in_(("CONSUMER", PRODUCER)),
        ),
        select(OrderInquiry.thread_id, OrderInquiry.order_id, literal("CONSUMER")).where(
            OrderInquiry.thread_id.in_(ids)
        ),
    ).subquery()
    rows = db.execute(
        select(recorded.c.thread_id, recorded.c.source)
        .join(Thread, Thread.id == recorded.c.thread_id)
        .join(Order, Order.id == recorded.c.order_id)
        .join(Product, Product.id == Order.product_id)
        .where(
            Order.consumer_id == Thread.consumer_id,
            or_(Order.paid_at.is_not(None), Order.status == "AWAITING_DEPOSIT"),
            Product.farm_id == Thread.farm_id,
        )
        .distinct()
    )
    result: dict[str, set[str]] = {}
    for thread_id, source in rows:
        result.setdefault(thread_id, set()).add(source)
    return result


def has_producer_context(db: Session, thread: Thread, *, fresh: bool = False) -> bool:
    """A producer opened this chat from the buyer's current order: the buyer may answer with
    ordinary messages even without following (DEV-342). `fresh` re-reads the orders."""
    return bool(eligible_order_ids(db, thread, sources=(PRODUCER,), fresh=fresh))
