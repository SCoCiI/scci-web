import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

/**
 * Where public images uploaded in the back office are kept (ADR-0005 §8, SPEC-0004 §10.2).
 * Production: this site's own R2 bucket (scci-media), reached with a token limited to that bucket.
 * Development and tests: a local directory served by the API under /api/dev-media/.
 */
export interface MediaStore {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
}

/** Object names only contain these characters, so they can never escape a directory. */
export const MEDIA_KEY = /^[a-z0-9-]+(?:\/[a-z0-9-]+)*\.(?:webp)$/;

const assertKey = (key: string) => {
  if (!MEDIA_KEY.test(key)) throw new Error(`invalid media key: ${key}`);
};

export function createR2Store(opts: {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}): MediaStore {
  // The bucket is in the EU jurisdiction, which has its own endpoint.
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${opts.accountId}.eu.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: opts.accessKeyId, secretAccessKey: opts.secretAccessKey },
  });
  return {
    async put(key, body, contentType) {
      assertKey(key);
      await client.send(
        new PutObjectCommand({
          Bucket: opts.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          // A key is never reused: a new image always gets a new name.
          CacheControl: "public, max-age=31536000, immutable",
        }),
      );
    },
    async delete(key) {
      assertKey(key);
      await client.send(new DeleteObjectCommand({ Bucket: opts.bucket, Key: key }));
    },
  };
}

export function createLocalStore(root: string): MediaStore & { root: string } {
  const base = resolve(root);
  return {
    root: base,
    async put(key, body) {
      assertKey(key);
      const path = join(base, key);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, body);
    },
    async delete(key) {
      assertKey(key);
      await rm(join(base, key), { force: true });
    },
  };
}
