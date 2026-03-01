import fs from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, GetObjectCommand, NoSuchKey, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { env } from "../config/env";
import { resolveUploadPath } from "./files";

type PutInput = {
  key: string;
  body: Buffer;
  contentType?: string;
};

export type ObjectStorage = {
  putObject(input: PutInput): Promise<void>;
  getObject(key: string): Promise<Buffer | null>;
  deleteObject(key: string): Promise<void>;
};

async function readableToBuffer(body: unknown): Promise<Buffer> {
  if (!body) {
    return Buffer.alloc(0);
  }

  if (Buffer.isBuffer(body)) {
    return body;
  }

  if (body instanceof Uint8Array) {
    return Buffer.from(body);
  }

  if (typeof body === "object" && body && "transformToByteArray" in body) {
    const fn = (body as { transformToByteArray?: () => Promise<Uint8Array> }).transformToByteArray;
    if (typeof fn === "function") {
      return Buffer.from(await fn.call(body));
    }
  }

  if (
    typeof body === "object" &&
    body &&
    Symbol.asyncIterator in (body as Record<PropertyKey, unknown>)
  ) {
    const chunks: Buffer[] = [];
    for await (const chunk of body as AsyncIterable<unknown>) {
      if (Buffer.isBuffer(chunk)) {
        chunks.push(chunk);
      } else if (chunk instanceof Uint8Array) {
        chunks.push(Buffer.from(chunk));
      } else if (typeof chunk === "string") {
        chunks.push(Buffer.from(chunk));
      } else {
        chunks.push(Buffer.from(String(chunk)));
      }
    }
    return Buffer.concat(chunks);
  }

  throw new Error("Unsupported storage object body");
}

function withPrefix(key: string): string {
  return env.S3_PREFIX ? `${env.S3_PREFIX}/${key}` : key;
}

const localStorage: ObjectStorage = {
  async putObject(input) {
    const targetPath = resolveUploadPath(input.key);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, input.body);
  },
  async getObject(key) {
    try {
      return await fs.readFile(resolveUploadPath(key));
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ENOENT") {
        return null;
      }
      throw error;
    }
  },
  async deleteObject(key) {
    try {
      await fs.rm(resolveUploadPath(key), { force: true });
    } catch {
      // Best-effort cleanup.
    }
  }
};

let s3Client: S3Client | null = null;

function getS3Client(): S3Client {
  if (!s3Client) {
    s3Client = new S3Client({
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT || undefined,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY
      }
    });
  }
  return s3Client;
}

const s3Storage: ObjectStorage = {
  async putObject(input) {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: withPrefix(input.key),
        Body: input.body,
        ContentType: input.contentType ?? "application/octet-stream"
      })
    );
  },
  async getObject(key) {
    const client = getS3Client();
    try {
      const result = await client.send(
        new GetObjectCommand({
          Bucket: env.S3_BUCKET,
          Key: withPrefix(key)
        })
      );
      return await readableToBuffer(result.Body ?? null);
    } catch (error) {
      if (error instanceof NoSuchKey) {
        return null;
      }
      const code = (error as { name?: string }).name;
      if (code === "NoSuchKey" || code === "NotFound") {
        return null;
      }
      throw error;
    }
  },
  async deleteObject(key) {
    const client = getS3Client();
    try {
      await client.send(
        new DeleteObjectCommand({
          Bucket: env.S3_BUCKET,
          Key: withPrefix(key)
        })
      );
    } catch {
      // Best-effort cleanup.
    }
  }
};

export const objectStorage: ObjectStorage = env.STORAGE_DRIVER === "s3" ? s3Storage : localStorage;
