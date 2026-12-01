from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import not_found
from app.core.idempotency import run_idempotent
from app.core.pagination import decode_cursor, encode_cursor, page_limit
from app.core.schemas import Paged
from app.core.security import Admin, ApprovedProducer, Consumer, CurrentUser, OnboardedConsumer
from app.messaging import service as messaging
from app.messaging.schemas import InquiryCreated, InquiryInput, InquiryView
from app.orders import service, undo
from app.orders.models import Order
from app.orders.schemas import (
    AdminRefundInput,
    Changed,
    Dashboard,
    DeliveryWindowResponse,
    FarmerNoteInput,
    HarvestedOrders,
    HarvestOrdersInput,
    HarvestStarted,
    HarvestStartInput,
    OrderInput,
    OrderView,
    ProducerOrder,
    RefundIssueInput,
    RefundView,
    RejectDepositInput,
    ShipInput,
    TrackingInput,
    UndoOrderInput,
)

router = APIRouter(prefix="/orders", tags=["orders"])
admin_router = APIRouter(prefix="/admin/orders", tags=["admin"])

Db = Annotated[Session, Depends(get_db)]
IdempotencyKey = Annotated[str | None, Header(alias="Idempotency-Key")]


def _page(items: list, cursor: str | None, limit: int) -> Paged:
    offset = int((decode_cursor(cursor) or [0])[0])
    page = items[offset : offset + limit]
    next_cursor = encode_cursor([offset + limit]) if offset + limit < len(items) else None
    return Paged(items=page, next_cursor=next_cursor)


@router.post("", response_model=OrderView)
def create_order(db: Db, user: OnboardedConsumer, body: OrderInput, key: IdempotencyKey = None):
    """예약 주문(FEAT-08). Idempotency-Key 필수, 같은 키면 처음 결과를 돌려준다."""
    return run_idempotent(
        db, user.id, "orders", key, body, lambda: service.create_order(db, user, body)
    )


@router.get("/producer/dashboard", response_model=Dashboard)
def dashboard(db: Db, producer: ApprovedProducer):
    """생산자 현황(SCR-22, FEAT-14)."""
    _, farm = producer
    return service.dashboard(db, farm)


@router.get("/producer", response_model=Paged[ProducerOrder])
def producer_orders(
    db: Db,
    producer: ApprovedProducer,
    limit: Annotated[int, Depends(page_limit)],
    cursor: str | None = None,
    status: str | None = None,
    product_id: str | None = None,
):
    _, farm = producer
    return _page(service.producer_orders(db, farm.id, status, product_id), cursor, limit)


@router.post("/producer/harvest-start", response_model=HarvestStarted)
def harvest_start(
    db: Db, producer: ApprovedProducer, body: HarvestStartInput, key: IdempotencyKey = None
):
    """기간 단위 수확 시작(DEV-231, AC-17-11). Idempotency-Key 필수.

    DEV-361부터 앱은 harvest-orders를 쓴다. 예전 앱 빌드가 부를 수 있어 남긴다.
    """
    user, farm = producer
    return run_idempotent(
        db,
        user.id,
        "orders.harvest_start",
        key,
        body,
        lambda: service.harvest_start(db, farm.id, user.id, body.product_id, body.stage_id),
    )


@router.post("/producer/harvest-orders", response_model=HarvestedOrders)
def harvest_orders(
    db: Db, producer: ApprovedProducer, body: HarvestOrdersInput, key: IdempotencyKey = None
):
    """고른 예약 완료 주문 수확 시작(DEV-361, AC-17-11·12). Idempotency-Key 필수.

    자기 농가 주문만(하나라도 아니면 404), 지금 예약 완료인 주문만 옮기고 옮긴 수를 돌려준다.
    """
    user, farm = producer
    return run_idempotent(
        db,
        user.id,
        "orders.harvest_orders",
        key,
        body,
        lambda: service.harvest_orders(db, farm.id, user.id, body.order_ids),
    )


@router.post("/{order_id}/deposit", response_model=OrderView)
def request_deposit(db: Db, user: Consumer, order_id: str, key: IdempotencyKey = None):
    """입금 안내(FEAT-09 개정). 물량 선점과 입금 대기 전환은 한 번만 일어난다(AC-09-1·3)."""
    return run_idempotent(
        db,
        user.id,
        f"deposit:{order_id}",
        key,
        {},
        lambda: service.request_deposit(db, user.id, order_id),
    )


@router.post("/{order_id}/deposit-reported", response_model=OrderView)
def deposit_reported(db: Db, user: Consumer, order_id: str):
    """소비자 '입금했어요' 신호. 상태는 바뀌지 않는다."""
    result = service.report_deposit(db, user.id, order_id)
    db.commit()
    return result


@router.post("/{order_id}/confirm-deposit", response_model=ProducerOrder)
def confirm_deposit(db: Db, producer: ApprovedProducer, order_id: str):
    """생산자가 통장과 대조한 뒤 입금을 확인한다(AC-09-8). 입금 대기 → 예약 완료."""
    user, farm = producer
    result = undo.record_action(
        db,
        farm.id,
        user.id,
        order_id,
        "confirm_deposit",
        lambda: service.confirm_deposit(db, order_id, farm_id=farm.id, confirmed_by="PRODUCER"),
    )
    db.commit()
    return result


@router.post("/{order_id}/reject-deposit", response_model=ProducerOrder)
def reject_deposit(db: Db, producer: ApprovedProducer, order_id: str, body: RejectDepositInput):
    """입금 미승인(DEV-68). 사유 필수. cancel이면 주문 취소, 아니면 입금 대기로 둔다."""
    user, farm = producer
    result = undo.record_action(
        db,
        farm.id,
        user.id,
        order_id,
        "cancel_deposit" if body.cancel else "reject_deposit",
        lambda: service.reject_deposit(db, farm.id, order_id, body.reason, cancel=body.cancel),
    )
    db.commit()
    return result


@router.post("/{order_id}/refund-issue", response_model=ProducerOrder)
def refund_issue(db: Db, producer: ApprovedProducer, order_id: str, body: RefundIssueInput):
    """환불 미승인(DEV-68). 아직 송금하지 못한 사유를 남긴다. 사유 필수."""
    user, farm = producer
    result = undo.record_action(
        db,
        farm.id,
        user.id,
        order_id,
        "refund_issue",
        lambda: service.refund_issue(db, farm.id, order_id, body.reason),
    )
    db.commit()
    return result


@router.post("/{order_id}/refund-settled", response_model=ProducerOrder)
def refund_settled(db: Db, producer: ApprovedProducer, order_id: str):
    """농가가 입금했던 계좌로 환불 송금을 마쳤다고 표시한다(AC-17-7)."""
    user, farm = producer
    result = undo.record_action(
        db,
        farm.id,
        user.id,
        order_id,
        "refund_settled",
        lambda: service.settle_refund(db, farm.id, order_id),
    )
    db.commit()
    return result


@router.get("", response_model=Paged[OrderView])
def list_orders(
    db: Db,
    user: Consumer,
    limit: Annotated[int, Depends(page_limit)],
    cursor: str | None = None,
    product_id: Annotated[str | None, Query(alias="productId")] = None,
):
    """내 주문(FEAT-10). productId를 주면 그 상품 주문만(응답 모양은 같다).

    상품 상세 '이미 예약했어요'(SCR-04, DEV-379)가 쓴다.
    """
    return _page(service.list_orders(db, user.id, product_id), cursor, limit)


@router.post("/{order_id}/cancel", response_model=OrderView)
def cancel_order(db: Db, user: Consumer, order_id: str):
    result = service.cancel_order(db, user.id, order_id)
    db.commit()
    return result


@router.post("/{order_id}/confirm", response_model=OrderView)
def confirm_order(db: Db, user: Consumer, order_id: str):
    result = service.confirm_order(db, user.id, order_id)
    db.commit()
    return result


@router.post("/{order_id}/delivery-window-response", response_model=OrderView)
def delivery_window_response(db: Db, user: Consumer, order_id: str, body: DeliveryWindowResponse):
    result = service.respond_delivery_window(db, user.id, order_id, body.choice)
    db.commit()
    return result


@router.post("/{order_id}/ship", response_model=ProducerOrder)
def ship_order(
    db: Db,
    producer: ApprovedProducer,
    order_id: str,
    body: ShipInput,
):
    user, farm = producer
    result = undo.record_action(
        db,
        farm.id,
        user.id,
        order_id,
        "ship",
        lambda: service.ship_order(db, farm.id, order_id, body.tracking_number, body.carrier),
    )
    db.commit()
    return result


@router.post("/{order_id}/undo", response_model=ProducerOrder)
def undo_producer_action(
    db: Db,
    producer: ApprovedProducer,
    order_id: str,
    body: UndoOrderInput,
    key: IdempotencyKey = None,
):
    user, farm = producer
    # Cache only an acknowledgment, never a historical private order response.
    run_idempotent(
        db,
        user.id,
        f"order-undo:{order_id}",
        key,
        body,
        lambda: undo.undo_action(db, farm.id, user.id, order_id, body.action_id),
    )
    order = db.get(Order, order_id)
    if order is None or not service.order_belongs_to_farm(db, order, farm.id):
        raise not_found("주문을 찾을 수 없어요.")
    return service.producer_order_view(db, order)


@router.put("/{order_id}/farmer-note", response_model=ProducerOrder)
def save_farmer_note(db: Db, producer: ApprovedProducer, order_id: str, body: FarmerNoteInput):
    """DEV-364 AC-FAN-3: ★ 우리 팬의 배송 대기 주문에 쪽지를 쓰거나 고친다."""
    _, farm = producer
    order = service.save_farmer_note(db, farm.id, order_id, body.body)
    db.commit()
    return service.producer_order_view(db, order)


@router.delete("/{order_id}/farmer-note", response_model=ProducerOrder)
def delete_farmer_note(db: Db, producer: ApprovedProducer, order_id: str):
    _, farm = producer
    order = service.delete_farmer_note(db, farm.id, order_id)
    db.commit()
    return service.producer_order_view(db, order)


@router.patch("/{order_id}/tracking", response_model=ProducerOrder)
def update_tracking(
    db: Db,
    producer: ApprovedProducer,
    order_id: str,
    body: TrackingInput,
    key: IdempotencyKey = None,
):
    user, farm = producer
    result = run_idempotent(
        db,
        user.id,
        f"tracking:{order_id}",
        key,
        body,
        lambda: service.update_tracking(db, farm.id, user.id, order_id, body),
    )
    return service.producer_tracking_response(db, farm.id, order_id, result)


@router.get("/{order_id}", response_model=OrderView)
def get_order(db: Db, user: Consumer, order_id: str):
    return service.get_order(db, user.id, order_id)


@router.post("/{order_id}/inquiries", response_model=InquiryCreated)
def create_inquiry(
    db: Db, user: Consumer, order_id: str, body: InquiryInput, key: IdempotencyKey = None
):
    """주문 문제 문의(SCR-32, FEAT-33). 본인 결제 주문만, 같은 키면 같은 문의를 돌려준다."""
    return run_idempotent(
        db,
        user.id,
        f"inquiry:{order_id}",
        key,
        body,
        lambda: messaging.create_inquiry(db, user, order_id, body),
    )


@router.get("/{order_id}/inquiries", response_model=Paged[InquiryView])
def list_inquiries(
    db: Db,
    user: CurrentUser,
    order_id: str,
    limit: Annotated[int, Depends(page_limit)],
    cursor: str | None = None,
):
    """본인 소비자 또는 그 농가 생산자만."""
    return messaging.list_inquiries(db, user, order_id, cursor, limit)


@admin_router.post("/{order_id}/delivered", response_model=OrderView)
def mark_delivered(db: Db, admin: Admin, order_id: str, key: IdempotencyKey = None):
    from app.admin.service import run_manager_action

    return run_manager_action(
        db,
        actor_id=admin.id,
        action="order.deliver",
        target_type="order",
        target_id=order_id,
        scope=f"order-deliver:{order_id}",
        key=key,
        body={},
        run=lambda _: service.mark_delivered(db, order_id),
    )


@admin_router.post("/{order_id}/refund", response_model=OrderView)
def refund_order(
    db: Db,
    admin: Admin,
    order_id: str,
    body: AdminRefundInput,
    key: IdempotencyKey = None,
):
    from app.admin.service import run_manager_action

    raw = body.model_dump(by_alias=True, exclude_none=True)
    return run_manager_action(
        db,
        actor_id=admin.id,
        action="order.refund",
        target_type="order",
        target_id=order_id,
        scope=f"order-refund:{order_id}",
        key=key,
        body=raw,
        run=lambda event_id: service.admin_refund(
            db, order_id, body.reason, body.amount, admin.id, event_id
        ),
    )


@admin_router.post("/{order_id}/confirm-deposit", response_model=OrderView)
def admin_confirm_deposit(db: Db, admin: Admin, order_id: str, key: IdempotencyKey = None):
    from app.admin.service import run_manager_action

    def run(_):
        order = service.confirm_deposit(db, order_id, farm_id=None, confirmed_by="ADMIN")
        return service.order_view(db, order)

    return run_manager_action(
        db,
        actor_id=admin.id,
        action="order.confirm_deposit",
        target_type="order",
        target_id=order_id,
        scope=f"order-confirm-deposit:{order_id}",
        key=key,
        body={},
        run=run,
    )


@admin_router.post("/expire-deposits", response_model=Changed)
def expire_deposits(db: Db, admin: Admin, key: IdempotencyKey = None):
    """기한이 지난 입금 대기 주문을 일괄 취소하고 물량을 돌려준다(R-28).

    다른 운영자 변경 API처럼 멱등 키와 감사 기록(manager event)을 남긴다.
    입금했다고 알린 주문은 취소하지 않는다(deposit-overdue 목록으로 확인).
    """
    from app.admin.service import run_manager_action

    return run_manager_action(
        db,
        actor_id=admin.id,
        action="order.expire_deposits",
        target_type="order",
        target_id="*",
        scope="order-expire-deposits",
        key=key,
        body={},
        run=lambda _: Changed(changed=service.expire_overdue_deposits(db)),
    )


@admin_router.get("/deposit-overdue", response_model=list[OrderView])
def deposit_overdue(db: Db, _: Admin):
    """입금했다고 알렸는데 기한까지 생산자가 확인하지 않은 주문. 운영자가 생산자에게 연락한다."""
    return [service.order_view(db, o) for o in service.reported_overdue_deposits(db)]


@admin_router.get("/{order_id}/refunds", response_model=list[RefundView])
def refunds(db: Db, _: Admin, order_id: str):
    return service.refund_history(db, order_id)
