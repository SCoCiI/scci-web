import sharp from "sharp";

/**
 * Poster processing (PRD-0005 §3.4, SPEC-0004 §10.1): only JPEG, PNG and WebP; turned upright,
 * scaled to at most 1600 px and re-encoded as WebP. sharp drops EXIF data (including the GPS
 * position where a photo was taken) unless asked to keep it, so the output carries none.
 */

export const POSTER_MAX_BYTES = 10 * 1024 * 1024;
const MAX_SIDE = 1600;
const ACCEPTED = new Set(["jpeg", "png", "webp"]);

// One image at a time keeps memory use within the container's limit.
sharp.concurrency(1);

export class PosterError extends Error {}

export async function processPoster(input: Buffer): Promise<{ data: Buffer; width: number; height: number }> {
  let format: string | undefined;
  try {
    ({ format } = await sharp(input, { limitInputPixels: 50_000_000 }).metadata());
  } catch {
    throw new PosterError("not an image");
  }
  if (!format || !ACCEPTED.has(format)) throw new PosterError(`unsupported format: ${format}`);
  const { data, info } = await sharp(input, { limitInputPixels: 50_000_000 })
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
