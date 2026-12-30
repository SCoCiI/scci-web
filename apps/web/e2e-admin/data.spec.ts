import { expect, test } from "@playwright/test";
import { activatedVolunteer, script, signIn } from "./helpers";

// PRD-0010, SPEC-0008 §8, §10. The public site runs on localhost, the back office on admin.localhost.

const PUBLIC = "http://localhost:3200";

test("the data page follows its flag and shows the live counts", async ({ page, browser }) => {
  const email = await activatedVolunteer(page, "数据页管理员");
  script("set-super-admin", "grant", email);
  await signIn(page, email);
  const origin = new URL(page.url()).origin;
  const setFlag = (state: string) =>
    page.request.put("/api/admin/flags/dataRecords", { data: { state }, headers: { origin } });

  // Off: no page, no link in the navigation, no numbers.
  await setFlag("off");
  const visitor = await (await browser.newContext()).newPage();
  await expect(async () => {
    const res = await visitor.goto(`${PUBLIC}/zh-hans/data`);
    expect(res?.status()).toBe(404);
  }).toPass({ timeout: 15_000 });
  await expect(visitor.locator('header a[href$="/data"]')).toHaveCount(0);
  expect((await visitor.request.get(`${PUBLIC}/api/public/records/stats`)).status()).toBe(404);

  // A record in Carlow, 2021.
  const categories: { id: string; kind: string; nameEn: string }[] = (
    await (await page.request.get("/api/admin/incident-categories")).json()
  ).items;
  const pick = (kind: string, nameEn: string) =>
    categories.find((c) => c.kind === kind && c.nameEn === nameEn)!.id;
  const created = await page.request.post("/api/admin/incidents", {
    headers: { origin },
    data: {
      occurredOn: "2021-05-04",
      timeOfDay: "unknown",
      county: "carlow",
      constituency: "carlow-kilkenny",
      placeTypeId: pick("place_type", "Street"),
      sourceId: pick("source", "Witness"),
      typeIds: [pick("incident_type", "Verbal abuse or harassment")],
      racistConduct: "yes",
      injury: "none",
      reportedToGarda: "unknown",
      perpetratorCount: "one",
      perpetratorAge: "unknown",
      victims: [{ ageBand: "unknown", gender: "unknown" }],
      sourceLinks: [],
      narrative: "End-to-end test record for the data page.",
    },
  });
  expect(created.status()).toBe(201);

  // On: everyone sees the page, with the same numbers as the API.
  await setFlag("on");
  await expect(async () => {
    const res = await visitor.goto(`${PUBLIC}/zh-hans/data?year=2021`);
    expect(res?.status()).toBe(200);
  }).toPass({ timeout: 15_000 });
  await expect(visitor.locator('header a[href$="/data"]').first()).toBeAttached();
  const stats = await (await visitor.request.get(`${PUBLIC}/api/public/records/stats?year=2021`)).json();
  await expect(visitor.getByText(`2021 年共记录 ${stats.total} 起`)).toBeVisible();
  const table = visitor.getByRole("table", { name: "2021 年各郡事件数量" });
  await expect(table.getByRole("row", { name: new RegExp(`卡洛.*${stats.counts.carlow}`) })).toBeVisible();
  // The map draws every county, each named with its count for screen readers.
  await expect(visitor.locator("path[data-area]")).toHaveCount(26);
  await expect(visitor.locator('path[data-area="carlow"]')).toHaveAttribute(
    "aria-label",
    `卡洛 (Carlow): ${stats.counts.carlow} 起`,
  );
  await expect(visitor.locator('path[data-area="leitrim"]')).toHaveAttribute(
    "aria-label",
    stats.counts.leitrim ? /起/ : "利特里姆 (Leitrim): 暂无数据",
  );

  // By constituency: official names, and the address keeps the view.
  await visitor.getByRole("button", { name: "按国会选区" }).click();
  await expect(visitor).toHaveURL(/year=2021&by=constituency/);
  await expect(visitor.locator("path[data-area]")).toHaveCount(43);
  await expect(
    visitor
      .getByRole("table", { name: "2021 年各国会选区事件数量" })
      .getByRole("row", { name: /Carlow-Kilkenny/ }),
  ).toBeVisible();

  await setFlag("off");
  await page.request.delete(`/api/admin/incidents/${(await created.json()).id}`, { headers: { origin } });
});
