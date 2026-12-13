// Run after npm run build:web. Verifies the actual exported browser Mock bundle.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { chromium, expect } from "@playwright/test";

test("AC-07-9 FB-10-E: exported fixed-calendar demo remains reservable on a later device date", async () => {
  const root=path.resolve("apps/consumer/dist");
  const server=createServer(async(req,res)=>{
    try {
      const pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
      let file=path.resolve(root,"."+pathname);
      if(!file.startsWith(root+path.sep)) file=path.join(root,"index.html");
      let body;
      try { body=await readFile(file); }
      catch { file=path.join(root,"index.html");body=await readFile(file); }
      const type={".js":"application/javascript",".html":"text/html",".css":"text/css",".png":"image/png",".svg":"image/svg+xml",".woff2":"font/woff2"};
      res.writeHead(200,{"Content-Type":type[path.extname(file)]??"application/octet-stream"});
      res.end(body);
    } catch {res.writeHead(500);res.end();}
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const address=server.address();assert.ok(address && typeof address!=="string");
  const url="http://127.0.0.1:"+address.port;
  let browser;
  try {
    browser=await chromium.launch();
    const page=await browser.newPage();
    const errors=[];page.on("pageerror",error=>errors.push(error.message));
    await page.clock.install({time:new Date("2026-12-13T15:00:00+09:00")});
    await page.addInitScript(()=>localStorage.setItem("farmclub-consumer:test-skip-welcome","1"));
    await page.goto(url+"/login?id=0");
    await page.getByRole("radio").filter({hasText:"김민지"}).click();
    await page.getByRole("button",{name:"김민지로 로그인",exact:true}).click();
    await expect(page).not.toHaveURL(/\/login/);
    await page.goto(url+"/products/p-house");
    await expect(page.getByTestId("price-stair")).toContainText("29,000원");
    await expect(page.getByRole("button",{name:"예약하기",exact:true})).toBeEnabled();
    await page.clock.fastForward(20000);
    await expect(page.getByTestId("pricing-refresh-status")).toHaveCount(0);
    await expect(page.getByRole("button",{name:"예약하기",exact:true})).toBeEnabled();
    assert.deepEqual(errors,[]);
  } finally {
    await browser?.close();
    await new Promise(resolve=>server.close(resolve));
  }
});
