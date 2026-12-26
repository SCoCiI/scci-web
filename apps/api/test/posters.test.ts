import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { createLocalStore } from "../src/media/store.js";
import { config, db, ORIGIN, signedInUser } from "./helpers.js";

// SPEC-0004 §10: poster upload, processing and storage (local driver).

let root: string;
let t: Awaited<ReturnType<typeof buildApp>> & { outbox: never[] };
let volunteer: Awaited<ReturnType<typeof signedInUser>>;
let admin: Awaited<ReturnType<typeof signedInUser>>;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "scci-media-"));
  const outbox: never[] = [];
  const built = await buildApp({
    config,
    db,
    logger: false,
    mailer: async (m) => void outbox.push(m as never),
    isBreached: async () => false,
    verifyTurnstile: async () => true,
    revalidate: async () => {},
    media: createLocalStore(root),
  });
  t = { ...built, outbox };
  volunteer = await signedInUser(t as never, "volunteer");
  admin = await signedInUser(t as never, "admin");
});
afterAll(async () => {
  await t.app.close();
});

const tr = (title: string) => ({ title, place: "GPO", summary: "Summary", body: "", posterAlt: "" });
let n = 0;
async function draft(actor = volunteer) {
  const res = await actor.call("POST", "/api/admin/events", {
    startsAt: new Date(Date.now() + 30 * 864e5).toISOString(),
    city: "dublin",
    translations: { en: tr(`Poster ${Date.now().toString(36)}${n++}`), "zh-Hans": tr("海报") },
  });
  expect(res.statusCode, res.body).toBe(201);
  return res.json() as { id: string; version: number };
}

/** Sends a file as multipart/form-data, as the browser does. */
function upload(actor: typeof volunteer, id: string, body: Buffer, type = "image/jpeg", name = "poster.jpg") {
  const boundary = "----scci-test-boundary";
  const payload = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: ${type}\r\n\r\n`,
    ),
    body,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return t.app.inject({
    method: "PUT",
    url: `/api/admin/events/${id}/poster`,
    payload,
    headers: {
      origin: ORIGIN,
      cookie: actor.jar.header(),
      "content-type": `multipart/form-data; boundary=${boundary}`,
    },
  });
}

/** A JPEG that records where it was taken. */
const photoWithGps = () =>
  sharp({ create: { width: 3000, height: 2000, channels: 3, background: { r: 30, g: 120, b: 110 } } })
    .jpeg()
    .withExif({
      IFD0: { Make: "TestCam" },
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "53/1 20/1 0/1",
        GPSLongitudeRef: "W",
        GPSLongitude: "6/1 15/1 0/1",
      },
    })
    .toBuffer();

describe("posters", () => {
  it("are resized, converted to WebP and stripped of location data", async () => {
    const input = await photoWithGps();
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const e = await draft();
    const res = await upload(volunteer, e.id, input);
    expect(res.statusCode, res.body).toBe(200);
    const poster = res.json().poster as { key: string; url: string; width: number; height: number };
    expect(poster.key).toMatch(/^events\/posters\/[0-9a-f-]{36}\.webp$/);
    expect([poster.width, poster.height]).toEqual([1600, 1067]);
    expect(poster.url).toMatch(/\/events\/posters\//);
    const stored = await readFile(join(root, poster.key));
    const meta = await sharp(stored).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    expect(stored.includes(Buffer.from("TestCam"))).toBe(false);
  });

  it("replacing a poster deletes the old file; deleting the draft deletes the file", async () => {
    const e = await draft();
    const first = (await upload(volunteer, e.id, await photoWithGps())).json().poster.key as string;
    const second = (await upload(volunteer, e.id, await photoWithGps())).json().poster.key as string;
    const files = (await readdir(join(root, "events/posters"))).map((f) => `events/posters/${f}`);
    expect(files).toContain(second);
    expect(files).not.toContain(first);
    expect((await volunteer.call("DELETE", `/api/admin/events/${e.id}`)).statusCode).toBe(200);
    expect((await readdir(join(root, "events/posters"))).map((f) => `events/posters/${f}`)).not.toContain(
      second,
    );
  });

  it("refuses files that are not images, unsupported formats and files over 10 MB", async () => {
    const e = await draft();
    expect(
      (await upload(volunteer, e.id, Buffer.from("hello"), "image/png", "x.png")).json().error.code,
    ).toBe("UNSUPPORTED_IMAGE");
    const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: "red" } })
      .gif()
      .toBuffer();
    expect((await upload(volunteer, e.id, gif, "image/gif", "x.gif")).json().error.code).toBe(
      "UNSUPPORTED_IMAGE",
    );
    const big = Buffer.alloc(10 * 1024 * 1024 + 1, 1);
    const res = await upload(volunteer, e.id, big);
    expect(res.statusCode).toBe(413);
  });

  it("once published, only admins change the poster; it then needs a description in every language", async () => {
    const e = await draft(admin);
    await admin.call("POST", `/api/admin/events/${e.id}/publish`, { version: e.version });
    expect((await upload(volunteer, e.id, await photoWithGps())).statusCode).toBe(403);
    const res = await upload(admin, e.id, await photoWithGps());
    expect(res.statusCode).toBe(200);
    expect(res.json().missing).toEqual(["posterAlt.en", "posterAlt.zh-Hans"]);
    const removed = await admin.call("DELETE", `/api/admin/events/${e.id}/poster`);
    expect(removed.json().poster).toBeNull();
    const logs = await db.auditLog.findMany({ where: { targetId: e.id }, orderBy: { id: "asc" } });
    expect(logs.map((l) => l.action)).toContain("event.poster_changed");
    expect(logs.map((l) => l.action)).toContain("event.poster_removed");
  });

  it("the public API gives the poster address", async () => {
    const e = await draft(admin);
    await upload(admin, e.id, await photoWithGps());
    const detail = (await admin.call("GET", `/api/admin/events/${e.id}`)).json();
    await admin.call("PUT", `/api/admin/events/${e.id}`, {
      startsAt: detail.startsAt,
      city: "dublin",
      slug: detail.slug,
      translations: {
        en: { ...detail.translations.en, posterAlt: "A poster" },
        "zh-Hans": { ...detail.translations["zh-Hans"], posterAlt: "海报" },
      },
      version: detail.version,
    });
    const published = await admin.call("POST", `/api/admin/events/${e.id}/publish`, {
      version: detail.version + 1,
    });
    expect(published.statusCode, published.body).toBe(200);
    const pub = (await t.app.inject({ method: "GET", url: `/api/public/events/${detail.slug}` })).json();
    expect(pub.poster.url).toBe(detail.poster.url);
    expect(pub.poster.width).toBe(1600);
  });
});
