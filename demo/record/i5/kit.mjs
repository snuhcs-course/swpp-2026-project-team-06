// I5 demo kit (DEV-398): records one segment on the local stack and keeps only the captioned scenes.
// Frames come from lib.mjs (DEMO_HQ screencast). Each scene plays at real speed; time between scenes
// (worker runs, page loads, setup) is cut. Local only: refuses non-localhost URLs.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { startRecording, apiUrl, consumerUrl, producerUrl } from "../lib.mjs";

export { apiUrl, consumerUrl, producerUrl };
for (const u of [apiUrl, consumerUrl, producerUrl])
  if (!["localhost", "127.0.0.1"].includes(new URL(u).hostname)) throw new Error(`local stack only: ${u}`);

export const OUT = path.resolve("demo/.raw/i5");
mkdirSync(OUT, { recursive: true });

export async function call(method, url, token, body, extra = {}) {
  const res = await fetch(apiUrl + url, {
    method,
    headers: { ...(token ? { Authorization: "Bearer " + token } : {}), "Idempotency-Key": randomUUID(), ...(body ? { "content-type": "application/json" } : {}), ...extra },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

export const testLogin = async (userId, app) => (await call("POST", "/api/auth/test-login", null, { userId, app })).accessToken;

/** Fresh synthetic consumer (needs FARMCLUB_ADMIN_TOKEN from `npm run demo`) */
export async function freshConsumer(nickname) {
  const admin = process.env.FARMCLUB_ADMIN_TOKEN;
  if (!admin) throw new Error("FARMCLUB_ADMIN_TOKEN is required (printed by npm run demo)");
  const username = "demo" + randomUUID().replaceAll("-", "").slice(0, 12);
  const created = await call("POST", "/admin/id-accounts", admin, { app: "consumer", username, nickname, phone: "010-0000-0000" });
  const login = await call("POST", "/api/auth/login", null, { app: "consumer", username, password: created.temporaryPassword });
  const changed = await call("POST", "/api/auth/me/password", login.accessToken, { currentPassword: created.temporaryPassword, newPassword: "Demo!" + randomUUID().slice(0, 16) });
  const token = changed.accessToken;
  await call("POST", "/api/auth/me/consents", token, { consents: ["TERMS", "PRIVACY", "AGE14"].map((kind) => ({ kind, version: "2026-11-20" })) });
  return token;
}

export async function segment(name, label, { consumerToken, producerToken } = {}) {
  process.env.DEMO_HQ = "1";
  const h = await startRecording("i5-" + name, label);
  const { page } = h;
  await page.addInitScript(({ c, p, co, po }) => {
    if (c && location.origin === co) localStorage.setItem("farmclub-consumer:token", c);
    if (p && location.origin === po) {
      localStorage.setItem("farmclub-producer:token", p);
      localStorage.setItem("farmclub-producer:help-guide-seen", "1");
    }
  }, { c: consumerToken ?? null, p: producerToken ?? null, co: new URL(consumerUrl).origin, po: new URL(producerUrl).origin });
  const marks = [];
  let open = null;
  let n = 0;
  const cut = () => {
    if (open !== null) marks.push([open, Date.now() / 1000]);
    open = null;
  };
  /** Start a captioned scene. Everything until the next scene()/cut() is kept at real speed */
  const scene = async (title, desc, tag = "") => {
    cut();
    n += 1;
    await page.evaluate((v) => window.__dcCap?.(v), { app: label, step: String(n).padStart(2, "0"), title, desc, ids: tag }).catch(() => {});
    await h.wait(250);
    open = Date.now() / 1000;
    await h.wait(1600); // reading time before the first action
  };
  const finish = async () => {
    await h.wait(900);
    cut();
    const dir = path.resolve("demo/.raw", "i5-" + name);
    await page.context().close();
    await page.context().browser()?.close();
    const frames = readdirSync(dir).filter((f) => /^f\d+\.jpg$/.test(f)).sort().map((f) => ({ f: path.join(dir, f), t: statSync(path.join(dir, f)).mtimeMs / 1000 }));
    if (!frames.length) throw new Error("no frames captured");
    const list = [];
    for (const [s, e] of marks) {
      let i = frames.findLastIndex((x) => x.t <= s);
      if (i < 0) i = 0;
      let t = s;
      while (t < e) {
        const next = frames[i + 1] && frames[i + 1].t < e ? frames[i + 1].t : e;
        if (next > t) list.push(`file '${frames[i].f}'\nduration ${(next - t).toFixed(4)}`);
        t = next;
        i += 1;
        if (i >= frames.length) break;
      }
    }
    list.push(list.at(-1).split("\n")[0]);
    const txt = path.join(dir, "keep.txt");
    writeFileSync(txt, list.join("\n"));
    const out = path.join(OUT, `${name}.mp4`);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", txt, "-vf", "scale=1920:1200:flags=lanczos,fps=30,format=yuv420p", "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-movflags", "+faststart", out]);
    const secs = marks.reduce((a, [s, e]) => a + e - s, 0);
    console.log(`${name}: ${marks.length} scenes, ${secs.toFixed(1)} s -> ${out}`);
    return out;
  };
  return { ...h, scene, cut, finish };
}

/** Runs the source-analysis worker once to idle, with fixed text extraction (no provider call). */
export function runSourceWorker() {
  const cwd = path.resolve("server");
  execFileSync(path.join(cwd, ".venv/bin/python"), [path.resolve("demo/record/i5/source_worker.py")], {
    cwd,
    env: { ...process.env, PYTHONPATH: cwd, SOURCE_ANALYSIS_PROVIDER: "mock", SOURCE_ANALYSIS_ENABLED: "true", FIXED_NOW: "2026-10-07T10:00:00+09:00", APP_ENV: "local" },
    stdio: ["ignore", "inherit", "inherit"],
    timeout: 300000,
  });
}
