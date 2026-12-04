# I5 producer demo

[Play or download the 70-second producer segment](producer-i5.mp4). English captions and an orange pointer accompany the Korean producer UI. The video is silent H.264 at 1280 × 800, 25 fps.

| Time | Producer action |
| --- | --- |
| 0:00–0:23 | Turn farm notes into a private product draft, inspect the generated sections, edit and save a tasting note. |
| 0:23–0:37 | Attach the citrus harvest photo, write the update and publish it to followers. |
| 0:37–0:51 | Open the question attached to the post and answer it in a private chat. |
| 0:51–1:03 | Approve a synthetic order, find it in the preparation queue and inspect the recent action. |
| 1:03–1:10 | Enable automatic replies and save the setting. |

## Replay from the repository root

Use Node and Python as specified by the repository, npm, uv, Docker Compose, Chromium and FFmpeg. The recording needs a graphical display and the local integration ports 8000, 8081 and 8082.

```sh
npm ci
npx playwright install chromium
bash demo/record/producer-i5.sh
find test-results -name producer-i5.mp4
```

The command creates a disposable PostgreSQL database, starts the local apps and API, and renders a fresh take under Playwright’s test output directory. Synthetic fixtures supply the incoming follower question and order. The local worker uses a fixed extraction response. Browser navigation, producer edits, post publication, chat replies, order updates and the settings save run through the actual app. Browser timing, order IDs and cursor positions can vary on replay.

The checked-in MP4 is the reviewed cut recorded on product commit `8e2f3601945040edf0aa4aad96423a5ab6d79f9a`. Its SHA-256 is `44515e90b90aab7c98bf4dbb35c0f5a9091861e520f2550c94f89c66e0534935`.
