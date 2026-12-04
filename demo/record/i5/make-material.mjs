// I5 demo (DEV-398): builds the sample harvest-notes PDF (text layer + 3 photos from apps/producer/public/photos).
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const img = (f) => "data:image/jpeg;base64," + readFileSync("apps/producer/public/photos/" + f).toString("base64");
const html = `<html><head><meta charset="utf-8"><style>
body{font-family:'Apple SD Gothic Neo',sans-serif;margin:48px;color:#222;font-size:15px;line-height:1.7}
h1{font-size:26px;margin:0 0 4px} .sub{color:#777;margin-bottom:24px}
img{width:100%;height:300px;object-fit:cover;border-radius:8px;margin:16px 0}
.row{display:flex;gap:16px}.row img{width:50%;height:230px}
</style></head><body>
<h1>강씨네 귤밭 · 하우스 감귤 수확 노트</h1><div class="sub">2026년 10월 · 제주 서귀포 효돈</div>
<img src="${img("greenhouse.jpg")}">
<p>서귀포 바닷가 언덕 하우스에서 3대째 키운 감귤입니다.</p>
<p>껍질이 얇고 과즙이 많아 칼 없이도 쉽게 까집니다.</p>
<p>지난주 실측 당도는 12.1브릭스였고, 새콤한 맛보다 단맛이 먼저 느껴져요.</p>
<div class="row"><img src="${img("tangerine-box.jpg")}"><img src="${img("harvest-hand.jpg")}"></div>
<p>가정용 5kg (35~45과) 한 상자로 보내 드립니다.</p>
<p>받으신 뒤에는 서늘하고 바람이 통하는 곳에 두세요.</p>
<p>주문이 들어오면 그날 아침에 따서 바로 포장합니다.</p>
</body></html>`;
const b = await chromium.launch(); const p = await b.newPage();
await p.setContent(html, { waitUntil: "load" });
await p.pdf({ path: "demo/record/i5/harvest-notes.pdf", format: "A4", printBackground: true });

await b.close();
