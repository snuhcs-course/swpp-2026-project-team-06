# I5 consumer demo segment

A consumer follows Halla Orchard, receives a welcome with a fan number, and likes a farm update. The final screen shows which actions counted as completed challenges. The captions are in English and the product interface is in Korean.

## Assembly copy

| Asset | Value |
| --- | --- |
| File for the team editor | [Play the consumer segment](consumer-i5.mp4) |
| Playback | 22.28 seconds, H.264, 1280 × 800, 25 fps, silent |
| SHA-256 | `e6491ea9e704d319bba8f3f524106afa8817e737a62c2a0188586cccf4623c82` |
| Recorded checkout | `3bb3a016c781dcb60f4cc4d90b22536d23193c3e` |
| Product source | `f7540475f2864ea4236d1574ece8d066c1390e5c` |

On December 4, the shared `iteration-5-demo` branch was still being prepared locally. The recording used the current main product with its own local PostgreSQL database. The recorded checkout adds the recording procedure and task scope. Its app, shared packages and server match the product SHA.

The MP4 is stored beside this handoff, following the media layout of the I4 demo branch. The assembly editor can copy both files into the team demo branch and verify the digest above. The recorder also produces five product screenshots.

## What the viewer sees

| Approximate time | Consumer action and evidence |
| --- | --- |
| 0–3 s | The farm page shows its fruit, current product and **팔로우** (Follow) button. The consumer follows the farm. |
| 3–7 s | The welcome sheet greets the synthetic consumer **귤탐험가**. The displayed fan number matched the server’s first-follow receipt. A future take can have a different fan number. |
| 7–10 s | **농가 소개 보기** opens the farm information. The welcome closes and the following button is active. The server counts one completed challenge. |
| 10–15 s | **소식방** opens farm news. The consumer likes the grower’s update about fruit surviving a storm. The control changes to its selected state. |
| 15–22 s | The segment cuts to **나의 작은 발자국**, the consumer challenge dashboard. Two of five are complete. Reloading the page retains both completions. |

## Verification and limits

The opt-in browser test ran twice. Each run started with a new synthetic consumer, a fresh browser session and zero completed challenges. After the follow and the like, the test read the real local API to verify exactly which challenges counted. The final API response, dashboard summary and individual follow/reaction rows agreed after reload. The recorded run passed in 22.8 seconds.

The viewer sees a local export of the consumer web app. Authentication setup took place off camera. Each screen in the MP4 was reviewed for account credentials, personal contact details and payment details. The clip contains synthetic farm news and a listed product price. Checkout, bank transfer, notifications, native Android navigation and the three other challenge completions are outside this segment. The MP4 decoded all 557 frames, played in Chrome and reached the end after seeking.

## Reproducing the segment

Use the recorded checkout, install the repository dependencies (`npm ci` and `uv sync --frozen` in `server/`), and install Playwright Chromium. Set `DATABASE_URL` to a **disposable local** PostgreSQL database. The standard integration runner migrates and resets that database and starts the apps on ports 8000, 8081 and 8082.

```sh
FARMCLUB_I5_CONSUMER_DEMO=1 \
FARMCLUB_INTEGRATION_SKIP_DOCKER=1 FARMCLUB_INTEGRATION_API=0 \
node scripts/run-integration.mjs scripts/e2e/consumer-i5-demo.spec.ts
```

The runner provides local authentication to the recorder. It saves the recording, five PNGs and a capture manifest beneath `test-results/`. To match the delivery encoding, trim the first 0.36 seconds of the WebM and encode H.264 at its original dimensions. A repeat run produces its own digest.

```sh
ffmpeg -i consumer.webm -ss 0.36 -c:v libx264 -crf 17 -preset fast \
  -pix_fmt yuv420p -an -movflags +faststart consumer-i5.mp4
```
