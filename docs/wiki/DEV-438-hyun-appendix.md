# AI Collaboration Report – Iteration 5 – Hyun Park

I used Claude Code for store release work, producer order notifications and a few fixes found along the way. The main session ran Fable 5.2 for planning, review and the console steps I did together with it. Code and document changes went to Opus 5.5 subagents. The excerpts below are copied from my Korean inputs in that session, typos included. Times are Korea Standard Time. The full conversation is not published.

Other merged PRs from this period that are not discussed below: Sentry for Android ANR and native crashes in both apps ([#899](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/899)), the collaboration map moved into the repo with a CI check ([#771](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/771)), store-review fixes after the first rejection ([#827](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/827), [#828](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/828), [#830](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/830), [#836](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/836), [#837](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/837), [#842](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/842), [#843](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/843), [#849](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/849)), and smaller account and store-config changes ([#705](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/705), [#747](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/747), [#749](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/749), [#750](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/750), [#751](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/751), [#767](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/767), [#768](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/768)).

## November 24–27 · An upload that only failed in the app

**Work.** OneStore rejected both apps on November 24. In the producer app, the new-product and edit screens went blank. The consumer app showed test farms and products to the reviewer. I asked the agent to find the cause and also to look for other problems of the same kind before we resubmitted.

**Prompt · Claude Code (Fable 5.2), November 24, 18:46**

> 둘다 리젝당함
> 근원을 추측하고, 비슷하게 일아날만한 리젝사유를 나열하고 찾고 수정한다.

**Result and review.** The blank screen came from a web-only `window.addEventListener` call that React Native does not support, and the editor had no error boundary (#828). Test-account farms were hidden from public users on the server (#827). The audit produced fixes for several other issues, including an error screen with a retry button (#843). The consumer app was approved. On November 26 the producer app was rejected again: uploading a cover photo failed with `Unsupported FormDataPart implementation`. Expo SDK 57 replaces the global `fetch` in the app, and the new `fetch` rejects React Native style file parts. The PR records why we missed it: the earlier checks ran in mock mode, so no upload request was ever sent. The fix sends uploads with `XMLHttpRequest` in the app and adds a check that fails if the old pattern comes back (#869).

**Prompts · Claude Code (Fable 5.2), November 26, 18:28**

> 안드로이드 애뮬레이터에서 확인은 된거야?

> 애뮬레이터에서 확인해봐

The agent had reported version 9 as ready to submit. When I asked, it said it had checked that the fix was in the APK's files but had not run that APK. It had tested the fixed code by putting it into the previous version 8 APK. The emulator run I asked for showed "사진을 선택하지 못했어요" right after choosing a photo. The agent later found that this came from its own repackaged test APK, which had lost files under `META-INF/services`, and recorded the correction in the issue files. The real picker upload worked on Android 15. I resubmitted, and the producer app was approved on November 27. [Native upload fix, PR #869](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/869)

**What could still go wrong.** While testing the next fix (#872), the agent's test APK downloaded the production bundle through an over-the-air update. Its local-only test login was then sent to the production server four or five times. All attempts returned 401 and nothing was created, but it was a test hitting production. The agent now turns off `expo-updates` in test APKs. That fix itself had also started from a wrong cause. The issue was filed for a crash screen that only happened with a seed account the agent had modified locally. The real problem was a request loop: while an account waited for renewed consent, the chat badge request failed with 403, the session reloaded the user, and the badge request ran again. Before the fix the emulator logged 91 failed chat requests in 15 seconds. [Badge loop fix, PR #872](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/872) · [Issue record](https://github.com/snuhcs-course/swpp-2026-project-team-06/issues/870)

## November 27–29 · Order notifications: SOLAPI, then NAVER Cloud SENS

**Work.** Producer QA found that a farm had no way to know when a new order came in. I asked the agent for options and chose KakaoTalk Alimtalk.

**Prompt · Claude Code (Fable 5.2), November 27, 21:56**

> 카카오 알림톡 하자

**Result and review.** The agent wrote the server side against SOLAPI: an outbox table, a sending loop with retries and limits, masked phone numbers in logs and an SMS fallback when Alimtalk fails (#875). SOLAPI was the vendor in the agent's design draft on November 27. I accepted its nine recommendations at once ("알림톡 추천대로 해", November 28, 02:27) without checking the vendor myself. Before merging, it told me every check had passed. I looked at the PR and replied:

> 아닌데 spec-code-review fail인데

(November 28, 13:40.) There were two `spec-code-review` runs on the same commit. One had failed because the PR body was edited while the check was running, and the agent had read only the successful one. It pushed an empty commit so the check ran once on a clean state. [Alimtalk server, PR #875](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/875)

On November 29 I went through the SOLAPI console with the agent. It told me to allow all IPs for the API key because Railway has no fixed outbound IP. The key screen then said SMS and RCS need a registered IP and cannot allow all IPs. The agent proposed creating an Alimtalk-only key. I did not understand what that meant for the fallback:

**Prompt · Claude Code (Fable 5.2), November 29, 17:39**

> 무슨말인지 이해못함.
> 알림톡 안되는 경우만 문자하는거아니었나? 너말대로 하면 문자는 못하는거 아닌가

It confirmed that its suggestion dropped SMS completely and apologized for not saying so. When I asked whether other vendors had the same rule and how prices compared, it found SOLAPI was the most expensive of nine vendors in a public comparison. It still recommended staying, partly because the business verification and sender number were already done on SOLAPI.

**Prompt · Claude Code (Fable 5.2), November 29, 17:57**

> 이미 했다고 솔라피 하자는 말은 별로임.
> 많이 쓰고 안정적이면서, 많은 서비스들이 쓰는 싼곳으로 하자. 그리고 고정ip이런거 없는곳으로

With those criteria it compared four vendors and found in NAVER Cloud's API documentation that IP restriction for SENS is optional. I replied "SENS로 가자" one minute later.

**What we changed.** The sender was rewritten for SENS with request signing tests, and SOLAPI code and settings were removed (#892, #898). The privacy policy was the harder part. #889 had already named SOLAPI as the processor for order notifications, and the agent checked with `curl` that this text was live on farmclub.kr/privacy. I wanted the record to stay honest, so #891 kept the November 29 change entry and added a correction on the same date. It names NAVER Cloud and states that no personal data had been sent to SOLAPI because sending had not started. The retention period was rewritten from the SENS terms instead of copying the one-year period from SOLAPI. [Policy entry, PR #889](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/889) · [Policy correction, PR #891](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/891) · [SENS sender, PR #892](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/892)

**What could still go wrong.** The first real order notification on production still has to be confirmed by a person (AC-18-8). The SENS Alimtalk templates and the Kakao business channel both needed review before anything can be sent. The vendor question should have been settled before #875 was written. Nobody checked the IP rule until I was on the key screen.

## December 2 · Preparing the Kakao channel re-application

**Work.** Kakao rejected our business channel review because it could not see a connection between the business on the registration certificate and the Farmclub channel. It also asked for products to be visible on the website.

**Prompt · Claude Code (Fable 5.2), 14:17**

> 1
> 그리고 카카오톡 재신청전에 해야할거 리스팅

The agent answered with six items under headings like "꼭 확인할 것" and "하면 통과 가능성이 올라가는 것". They included rewriting the channel description and adding the Korean service name to the website.

**Prompt · Claude Code (Fable 5.2), 14:20**

> 카카오에서 리젝사유가 뭐였는데 너가 지금 말한게 다있었어?

**Result and review.** It quoted the rejection text and marked each of its six items. Two were in the rejection: products visible without logging in, and business information on the site. One was indirectly related: attaching evidence images. The other three came from a general notice on the review page, its own guess and its own suggestion. It said it had made them sound required. The only thing I still had to check was whether farmclub.kr shows products without logging in. That check led to the home-screen change in the last section.

**What could still go wrong.** The re-application has not been reviewed yet. Whether the site shows enough products depends on real listings, not on the code.

## December 2 · A store build that waited at a prompt

**Work.** I built both apps for the OneStore resubmission with `make apk`, the target the agent added on November 25 (#851). It builds the consumer app and then the producer app.

**Prompt history · Claude Code (Fable 5.2)**

On November 25 at 12:07 I asked for the Makefile ("makefile PR 진행해"). At 12:26 the same day I pasted this line from my terminal into the session:

> ? Install and run the Android build on an emulator? › (Y/n)

On December 2, before the build, the agent told me to answer the keystore question with the existing keystore and to paste anything else it asked. It said the producer build would start on its own after the consumer build.

**Prompts · Claude Code (Fable 5.2), 15:39 and 15:40**

> 어떤상황이야?
> 빌드 끝났어?

> 터미널 안보임. 너가 쳐

**Result and review.** The consumer build had finished at 15:22. The producer build had not started because the terminal was waiting for an answer to the emulator prompt. The agent could not type into a running terminal. It brought the terminal window forward and told me to press `n`. Both builds were done when I checked at 16:32, version 13 for consumers and 10 for producers, from the same main commit.

**What could still go wrong.** `scripts/eas.mjs` still does not answer this prompt, so the next build will stop at the same place unless someone is watching. [make apk, PR #851](https://github.com/snuhcs-course/swpp-2026-project-team-06/pull/851)

## December 2 · Ended and upcoming products on the home screen (in progress)

**Work.** We have few products, and products whose reservation period has ended disappear from the home screen. Both the Kakao review and first-time visitors see a near-empty store.

**Prompt · Claude Code (Fable 5.2), 16:44**

> 판매 완료된상품 메인에 보여주면안되나. 다마 판매완료라고 적어두고 어때

The agent checked the rules first. Sold-out products were already shown. Ended, paused and not-yet-open products were hidden. A product opening next season would not appear at all. I decided to show every ended product with no limit and to include products whose reservations have not opened yet. The agent then put three card treatments side by side on one home screen. It recommended (나), a light gray overlay with a dark band at the bottom, because the fruit stays visible and the text contrast is 12.5:1. Its own table noted that (나) differed less from a card that is still on sale.

**Prompt · Claude Code (Fable 5.2), 17:34**

> (가) 나머지는 판매하고있는상품과 별찿이없어보임.
> 품절도 같이 변경
> 일시중지는 안넣는거
> 추천대로 진행

**Result and review.** I chose (가), a dark gray overlay with white text in the center, and asked for sold-out cards to use the same style. Paused products stay off the home screen. (가) measured 4.2:1 on bright photos in the proposal, so the overlay is being darkened to reach at least 4.5:1. Development has started under DEV-541 and has no PR yet. I still need to compare the before and after captures on a phone before it merges.
