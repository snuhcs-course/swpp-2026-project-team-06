import { expect, test } from "./fixtures";
import { apiLogin, apiUrl, consumerUrl, loginConsumer, loginProducer, newPage, producerUrl } from "./helpers";

test("AC-02-3 DEV-102: farm photo is uploaded as a file and saved as a URL, not base64", async ({
  context,
  request,
}) => {
  const { page, assertClean } = await newPage(context);
  await loginProducer(page, "강영수");
  await page.goto(`${producerUrl}/farm`);

  const uploaded = page.waitForResponse(
    (r) => r.url() === `${apiUrl}/api/media` && r.request().method() === "POST",
  );
  const saved = page.waitForResponse(
    (r) => r.url() === `${apiUrl}/api/farms/me` && r.request().method() === "PATCH",
  );
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "사진 바꾸기" }).click();
  await (await chooser).setFiles("apps/producer/public/photos/harvest-hand.jpg");

  expect((await uploaded).status()).toBe(201);
  expect((await saved).status()).toBe(200);
  await expect(page.getByText("사진을 바꿨어요")).toBeVisible();

  const token = await apiLogin(request, "u-kang", "producer");
  const farm = await (
    await request.get(`${apiUrl}/api/farms/me`, { headers: { Authorization: `Bearer ${token}` } })
  ).json();
  expect(farm.photo).toMatch(new RegExp(`^${apiUrl}/api/media/med-[0-9a-f]+\\.jpg$`));
  const image = await request.get(farm.photo);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toBe("image/jpeg");
  const { page: buyer, assertClean: assertBuyerClean } = await newPage(context);
  await loginConsumer(buyer);
  await buyer.goto(`${consumerUrl}/farms/${farm.farmId}/info`);
  const hero = buyer.getByTestId("farm-hero");
  await expect(hero.getByRole("img", { name: `${farm.name} 사진`, exact: true })).toBeVisible();
  await expect.poll(() => hero.locator("img").evaluateAll((images, url) =>
    images.some((element) => {
      const image = element as HTMLImageElement;
      return image.src === url && image.complete && image.naturalWidth > 0;
    }), farm.photo)).toBe(true);
  await buyer.screenshot({ path: test.info().outputPath("buyer-saved-farm-photo.png") });
  await hero.getByRole("button", { name: "사진 크게 보기" }).click();
  await expect(buyer.getByRole("img", { name: "크게 본 사진" })).toHaveAttribute("src", farm.photo);
  await buyer.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(hero).toBeVisible();
  assertBuyerClean();
  assertClean();
});
