import { expect, test } from "@playwright/test";
import { activatedVolunteer, script, seedCso, signIn } from "./helpers";

// PRD-0010, PRD-0012; SPEC-0008 §8, §10; SPEC-0009 §8, §10. The public site runs on localhost, the
// back office on admin.localhost.

const PUBLIC = "http://localhost:3200";

test("the data page follows its flag and shows the live counts", async ({ page, browser }) => {
  const email = await activatedVolunteer(page, "数据页管理员");
  script("set-super-admin", "grant", email);
  await signIn(page, email);
  const origin = new URL(page.url()).origin;
  const setFlag = (state: string) =>
    page.request.put("/api/admin/flags/dataRecords", { data: { state }, headers: { origin } });

  // Off: /data leads to the official statistics, "Data" links straight there, reports are hidden.
  seedCso();
  await setFlag("off");
  const visitor = await (await browser.newContext()).newPage();
  await expect(async () => {
    await visitor.goto(`${PUBLIC}/zh-hans/data`);
    await expect(visitor).toHaveURL(/\/zh-hans\/data\/statistics\/discrimination$/, { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await expect(visitor.getByRole("heading", { name: "遭受歧视的比例" })).toBeVisible();
  await expect(visitor.locator('header a[href$="/data/statistics"]').first()).toBeAttached();
  expect((await visitor.goto(`${PUBLIC}/zh-hans/data/reports`))?.status()).toBe(404);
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
    await visitor.goto(`${PUBLIC}/zh-hans/data`);
    await expect(visitor).toHaveURL(/\/zh-hans\/data\/reports$/, { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  expect((await visitor.goto(`${PUBLIC}/zh-hans/data/reports?year=2021`))?.status()).toBe(200);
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

test("the official statistics: three tabs with their own addresses", async ({ page }) => {
  seedCso();
  await page.goto(`${PUBLIC}/zh-hans/data/statistics`);
  await expect(page).toHaveURL(/\/data\/statistics\/discrimination$/);
  const tabs = page.getByRole("navigation", { name: "官方统计" });
  await expect(tabs.getByRole("link")).toHaveText(["歧视", "犯罪", "附：亚裔人口"]);

  // Discrimination: each bar is labelled with its value (EQA04, 2024: Asian 34%).
  await expect(page.getByRole("heading", { level: 2, name: "遭受歧视的比例" })).toBeVisible();
  await expect(page.getByRole("listitem", { name: "亚裔（含华人）: 34%" })).toBeVisible();
  await expect(page.getByRole("list", { name: "按场景：亚裔与所有人" }).getByRole("listitem")).toHaveCount(
    10,
  );

  // Crime: trend and divisions under one choice of offence; map and table agree with the API.
  await tabs.getByRole("link", { name: "犯罪" }).click();
  await expect(page).toHaveURL(/\/data\/statistics\/crime$/);
  for (const name of ["袭击、骚扰与威胁类犯罪", "按警区分布"]) {
    await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  }
  const divisions = await (await page.request.get(`${PUBLIC}/api/public/cso/crime-divisions`)).json();
  const y2025 = divisions.data.years.find((y: { year: number }) => y.year === 2025);
  await expect(page.locator('path[data-area="dmr-west"]')).toHaveAttribute(
    "aria-label",
    `都柏林西区 (D.M.R. West): ${y2025.values.all["dmr-west"].toLocaleString("en")}`,
  );
  await expect(
    page.getByRole("table", { name: "2025 年各警区数量：全部袭击、骚扰与威胁" }).getByRole("row"),
  ).toHaveCount(22);
  await page.getByRole("combobox", { name: "类别" }).click();
  await page.getByRole("option", { name: "骚扰", exact: true }).click();
  await expect(page).toHaveURL(/\/data\/statistics\/crime\?crime=harassment$/);
  await expect(page.getByRole("table", { name: "2025 年各警区数量：骚扰" })).toBeVisible();
  await expect(page.getByRole("link", { name: "CJQ10" })).toHaveAttribute(
    "href",
    "https://data.cso.ie/table/CJQ10",
  );

  // Appendix: the Asian population.
  await tabs.getByRole("link", { name: "附：亚裔人口" }).click();
  await expect(page).toHaveURL(/\/data\/statistics\/population$/);
  await expect(page.getByText("其中华裔 26,828 人")).toBeVisible();
});
