import { mkdir, open, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { AwsClient } from 'aws4fetch';

/** Where uploaded blobs are kept. A key is written once; `get` and `stream` are null when there is no such blob. */
export type FileStorage = {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  /** The blob as it is read, for a caller that passes it on without holding all of it. */
  stream(key: string): Promise<ReadableStream<Uint8Array> | null>;
};

const DEFAULT_DIR = '.data/uploads';

/**
 * Keys are made by the server, and are still checked: letters, digits, `.`, `_` and `-` in segments that do not
 * start with a dot, so no key can name a file outside the folder or the bucket.
 */
const KEY = /^[A-Za-z0-9_-][A-Za-z0-9._-]*(\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*$/;

function checkKey(key: string): void {
  if (!KEY.test(key)) throw new Error('invalid storage key');
}

function localStorage(dir: string): FileStorage {
  const root = path.resolve(/* turbopackIgnore: true */ process.cwd(), dir);
  const fileOf = (key: string) => {
    checkKey(key);
    return path.join(/* turbopackIgnore: true */ root, key);
  };
  return {
    async put(key, bytes) {
      const file = fileOf(key);
      await mkdir(path.dirname(file), { recursive: true });
      // `wx`: an existing blob is never overwritten.
      await writeFile(file, bytes, { flag: 'wx' });
    },
    async get(key) {
      try {
        return new Uint8Array(await readFile(fileOf(key)));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
    },
    async stream(key) {
      try {
        // Opened here, so that a missing blob is known before anything is answered.
        const handle = await open(fileOf(key), 'r');
        // The stream closes the file when it ends, fails or is cancelled.
        return Readable.toWeb(handle.createReadStream()) as ReadableStream<Uint8Array>;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
    },
  };
}

type R2Config = { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string };

/** Cloudflare R2 through its S3 API. The bucket stays private: downloads go through the site. */
function r2Storage({ accountId, accessKeyId, secretAccessKey, bucket }: R2Config): FileStorage {
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto', retries: 2 });
  const urlOf = (key: string) => {
    checkKey(key);
    return `https://${accountId}.r2.cloudflarestorage.com/${encodeURIComponent(bucket)}/${key}`;
  };
  const read = async (key: string): Promise<Response | null> => {
    const response = await client.fetch(urlOf(key));
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`storage get failed with status ${response.status}`);
    return response;
  };
  return {
    async put(key, bytes, contentType) {
      const response = await client.fetch(urlOf(key), {
        method: 'PUT',
        body: new Uint8Array(bytes),
        headers: { 'Content-Type': contentType },
      });
      if (!response.ok) throw new Error(`storage put failed with status ${response.status}`);
    },
    async get(key) {
      const response = await read(key);
      return response ? new Uint8Array(await response.arrayBuffer()) : null;
    },
    async stream(key) {
      return (await read(key))?.body ?? null;
    },
  };
}

/**
 * R2 when all four of its settings are present; else a local folder (`FILE_STORAGE_DIR`, default
 * `.data/uploads`) outside production or when the folder is named; else null, and uploads are refused: a
 * production disk that is not named does not keep files.
 */
export function getStorage(env: Record<string, string | undefined> = process.env): FileStorage | null {
  const accountId = env.R2_ACCOUNT_ID;
  const accessKeyId = env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY;
  const bucket = env.R2_BUCKET;
  if (accountId && accessKeyId && secretAccessKey && bucket) {
    return r2Storage({ accountId, accessKeyId, secretAccessKey, bucket });
  }
  if (env.FILE_STORAGE_DIR) return localStorage(env.FILE_STORAGE_DIR);
  return env.NODE_ENV === 'production' ? null : localStorage(DEFAULT_DIR);
}
