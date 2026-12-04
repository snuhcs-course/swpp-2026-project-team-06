// I5 demo (DEV-398): title cards + consumer, producer, AI & operations parts -> one video, played at 1.4x.
const SPEED = 1.4;
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { OUT } from "./kit.mjs";

const parts = [
  ["intro", "farmclub · Iteration 5", "What's new for buyers, growers, and the AI that helps both", null],
  ["consumer", "Part 1 · Consumer app", "Browse farms and news, follow, collect badges, comment, order", "consumer.mp4"],
  ["producer", "Part 2 · Grower app", "Answer handed-over questions, post news, thank top fans", "producer.mp4"],
  ["ai", "Part 3 · AI & operations", "Build a product page from the farmer's own PDF, then go live", "ai.mp4"],
];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1200 } });
const list = [];
for (const [key, title, sub, video] of parts) {
  await page.setContent(`<html><body style="margin:0;height:100vh;display:flex;flex-direction:column;justify-content:center;padding-left:180px;background:#FBF7F2;font-family:-apple-system,'Apple SD Gothic Neo',sans-serif">
    <div style="font-size:30px;font-weight:600;color:#C94F0C;margin-bottom:24px">farmclub</div>
    <div style="font-size:76px;font-weight:800;letter-spacing:-.02em;color:#111">${title}</div>
    <div style="font-size:34px;color:#555;margin-top:22px">${sub}</div></body></html>`);
  const png = path.join(OUT, `card-${key}.png`);
  const card = path.join(OUT, `card-${key}.mp4`);
  await page.screenshot({ path: png });
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-loop", "1", "-i", png, "-t", key === "intro" ? "3.5" : "2.5", "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-crf", "18", card]);
  list.push(card);
  if (video) list.push(path.join(OUT, video));
}
await browser.close();
const txt = path.join(OUT, "compile.txt");
writeFileSync(txt, list.map((f) => `file '${f}'`).join("\n"));
const out = path.join(OUT, "farmclub-i5-demo.mp4");
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", txt, "-vf", `setpts=PTS/${SPEED},fps=30,format=yuv420p`, "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-movflags", "+faststart", out]);
console.log(out);
