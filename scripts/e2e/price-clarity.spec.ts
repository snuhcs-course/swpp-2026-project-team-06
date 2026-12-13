import path from "node:path";
import { expect, test, type Page } from "./fixtures";
import { apiUrl, consumerUrl, loginConsumer } from "./helpers";

const productPath = "/api/products/p-house";
const captures = path.resolve("docs/design/proposals/DEV-624");
// Wait for in-flight catalog interception before disposing the browser context.
test.afterEach(async ({page}) => {
  await page.unrouteAll({behavior:"wait"});
});
for (const width of [320, 360, 390, 430]) {
  test("AC-07-9 FB-10-A/C: prices, dates and comparison basis at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await loginConsumer(page);
    await page.goto(consumerUrl + "/products/p-house");
    const stair = page.getByTestId("price-stair");
    await expect(stair).toBeVisible();
    await expect(stair).toContainText("5kg 기준");
    await expect(stair.getByTestId("price-stair-label")).toHaveCount(3);
    await expect(stair).toContainText("29,000원");
    await expect(stair).toContainText("33,000원");
    await expect(stair).toContainText("36,000원");
    await expect(page.getByTestId("product-options").getByText("마지막 기간 예약가")).toHaveCount(2);
    await stair.evaluate((el) => el.scrollIntoView({ block: "center" }));
    if ([320,390].includes(width)) await page.screenshot({ path: path.join(captures, "after-detail-" + width + ".png") });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.goto(consumerUrl + "/");
    await expect(page.getByText("마지막 기간 예약가").first()).toBeVisible();
    await page.getByText("마지막 기간 예약가").first().evaluate((el) => el.scrollIntoView({ block: "center" }));
    if ([320,390].includes(width)) await page.screenshot({ path: path.join(captures, "after-home-" + width + ".png") });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

// Keep real navigation/session/API; replace only the catalog response for defensive display cases.
async function productOverride(page: Page, alter: (product: any) => void) {
  await page.route("**" + productPath, async (route) => {
    const response = await route.fetch();
    const product = await response.json();
    alter(product);
    await route.fulfill({ response, json: product });
  });
}
test("AC-07-9 FB-10-A/E: same-price gap retains actual end and next start", async ({ page }) => {
  await loginConsumer(page);
  await productOverride(page, (p) => {
    p.stages[1].startsAt = "2026-10-18";
    p.stages[1].options["opt-5"].price = 29000;
  });
  await page.goto(consumerUrl + "/products/p-house");
  const labels=page.getByTestId("price-stair-label");
  await expect(labels).toHaveCount(3);
  await expect(labels.nth(0)).toContainText("10월 12일까지");
  await expect(labels.nth(1)).toContainText("10월 18일부터");
});
test("AC-07-9 FB-10-B/D: a missing future option or one period makes no staircase claim", async ({ page }) => {
  await loginConsumer(page);
  let single = false;
  await productOverride(page, (p) => {
    if (single) p.stages=p.stages.slice(0,1);
    else delete p.stages[1].options["opt-5"];
  });
  await page.goto(consumerUrl + "/products/p-house");
  await expect(page.getByTestId("product-options")).toBeVisible();
  await expect(page.getByTestId("price-stair")).toHaveCount(0);
  await expect(page.getByText(/NaN|Infinity/)).toHaveCount(0);
  single = true;
  await page.reload();
  await expect(page.getByTestId("product-options")).toBeVisible();
  await expect(page.getByTestId("price-stair")).toHaveCount(0);
  await expect(page.getByText("마지막 기간 예약가")).toHaveCount(0);
});

for (const failFirst of [false, true]) {
  test("AC-07-9 FB-10-E: midnight refresh " + (failFirst ? "fails closed and retries" : "uses the new server price"), async ({page}) => {
    const before = Date.parse("2026-10-12T23:59:55+09:00");
    let crossed = false, requests = 0;
    await page.clock.install({ time: before });
    await page.route("**/api/**", async (route) => {
      const response = await route.fetch();
      const headers = { ...response.headers(), "x-server-time": new Date(before + (crossed ? 6000 : 0)).toISOString() };
      if (new URL(route.request().url()).pathname !== productPath) {
        await route.fulfill({ response, headers }); return;
      }
      if (crossed && failFirst && ++requests === 1) {
        await route.fulfill({ status:503, headers, json:{detail:"temporarily unavailable"} }); return;
      }
      const product=await response.json();
      if (crossed) {
        product.currentStageId = product.stages[1].stageId;
        product.currentPrice = product.stages[1].options["opt-5"].price;
        product.dDay = 23;
      }
      await route.fulfill({ response, headers, json:product });
    });
    await loginConsumer(page);
    await page.goto(consumerUrl + "/products/p-house");
    await expect(page.getByTestId("price-stair")).toContainText("29,000원");
    // Opening the option sheet before expiry must not preserve an expired purchase path.
    await page.getByRole("button",{name:"예약하기",exact:true}).click();
    crossed = true;
    await page.clock.fastForward(6000);
    if (failFirst) {
      await expect(page.getByTestId("pricing-refresh-status")).toBeVisible();
      await expect(page.getByTestId("price-stair")).toHaveCount(0);
      await expect(page.getByTestId("product-options")).toHaveCount(0);
      await expect(page.getByRole("button",{name:"예약하기",exact:true})).toBeDisabled();
      await page.clock.fastForward(10000);
    }
    await expect(page.getByTestId("price-stair")).toContainText("33,000원");
    await expect(page.getByTestId("price-stair")).not.toContainText("29,000원");
    await expect(page.getByTestId("pricing-refresh-status")).toHaveCount(0);
    await expect(page.getByRole("button",{name:"예약하기",exact:true})).toBeEnabled();
    await expect(page.getByRole("button",{name:"주문서로",exact:true})).toHaveCount(0);
  });
}

test("AC-07-9 FB-10-E: home midnight failure hides old prices and explicit retry restores current cards", async ({page}) => {
  const before=Date.parse("2026-10-12T23:59:55+09:00");
  let crossed=false, recovered=false;
  await page.clock.install({time:before});
  await page.route("**/api/**",async route=>{
    const response=await route.fetch();
    const headers={...response.headers(),"x-server-time":new Date(before+(crossed?6000:0)).toISOString()};
    const pathname=new URL(route.request().url()).pathname;
    if(crossed && !recovered && pathname==="/api/home"){
      await route.fulfill({status:503,headers,json:{detail:"temporarily unavailable"}});return;
    }
    if(crossed && pathname===productPath){
      const p=await response.json();p.currentStageId=p.stages[1].stageId;
      p.currentPrice=33000;p.dDay=23;
      await route.fulfill({response,headers,json:p});return;
    }
    if(crossed && pathname==="/api/home"){
      const home=await response.json();
      home.recommended=home.recommended.map((p:any)=>p.productId==="p-house"?{...p,currentPrice:33000,dDay:23}:p);
      await route.fulfill({response,headers,json:home});return;
    }
    await route.fulfill({response,headers});
  });
  await loginConsumer(page);await page.goto(consumerUrl+"/");
  const card=page.getByRole("link",{name:/하우스 감귤/}).first();
  await expect(card).toContainText("29,000원");
  crossed=true;await page.clock.fastForward(6000);
  await expect(page.getByRole("button",{name:"예약가 다시 확인",exact:true})).toBeVisible();
  await expect(card).toHaveCount(0);
  recovered=true;
  await page.getByRole("button",{name:"예약가 다시 확인",exact:true}).click();
  await expect(card).toContainText("33,000원");
  await expect(card).not.toContainText("29,000원");
  await expect(card.getByText("마지막 기간 예약가")).toBeVisible();
});
