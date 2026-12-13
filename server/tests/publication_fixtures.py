"""Explicit synthetic producer-confirmed publication facts for positive test journeys."""

from uuid import uuid4

FACTS = {
    "categoryCode": "CITRUS",
    "qualitySummary": "시험용 중과 선별 기준",
    "packagingSummary": "시험용 종이 상자와 완충재",
    "measuredBrixOn": "2026-10-01",
    "confirm": True,
}


def confirm_publication(client, headers, pid):
    p = client.get(f"/api/products/mine/{pid}", headers=headers).json()
    r = client.patch(
        f"/api/products/{pid}",
        headers={**headers, "Idempotency-Key": str(uuid4())},
        json={
            "version": p["version"],
            "photos": p["photos"] or ["/photos/house"],
            "publicationInformation": FACTS,
        },
    )
    assert r.status_code == 200, r.text
    return r.json()
