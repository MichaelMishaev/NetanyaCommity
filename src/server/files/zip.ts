import { inflateRawSync } from 'node:zlib';

/**
 * As much of the ZIP format as checking an Office or OpenDocument upload needs: the names in the central
 * directory, and the content of a small entry. Anything unexpected reads as null, and the upload is refused.
 */

export type ZipEntry = { name: string; method: number; compressedSize: number; localOffset: number };

const END_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const END_LENGTH = 22;
const CENTRAL_LENGTH = 46;
const LOCAL_LENGTH = 30;
const MAX_COMMENT = 0xffff;
const STORED = 0;
const DEFLATED = 8;

function view(bytes: Uint8Array): Buffer {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** The entries of the central directory, or null when the archive is not a whole, plain ZIP (ZIP64 included). */
export function readZipEntries(bytes: Uint8Array): ZipEntry[] | null {
  const data = view(bytes);
  let end = -1;
  for (let at = data.length - END_LENGTH; at >= 0 && at >= data.length - END_LENGTH - MAX_COMMENT; at -= 1) {
    // The record whose comment reaches exactly the end of the file.
    if (data.readUInt32LE(at) === END_SIGNATURE && at + END_LENGTH + data.readUInt16LE(at + 20) === data.length) {
      end = at;
      break;
    }
  }
  if (end < 0) return null;

  const count = data.readUInt16LE(end + 10);
  const size = data.readUInt32LE(end + 12);
  const offset = data.readUInt32LE(end + 16);
  // ZIP64 marks these with all ones, which then fails here too.
  if (count === 0xffff || offset + size > end) return null;

  const entries: ZipEntry[] = [];
  let at = offset;
  for (let index = 0; index < count; index += 1) {
    if (at + CENTRAL_LENGTH > end || data.readUInt32LE(at) !== CENTRAL_SIGNATURE) return null;
    const nameLength = data.readUInt16LE(at + 28);
    const next = at + CENTRAL_LENGTH + nameLength + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
    if (next > end) return null;
    entries.push({
      name: data.toString('utf8', at + CENTRAL_LENGTH, at + CENTRAL_LENGTH + nameLength),
      method: data.readUInt16LE(at + 10),
      compressedSize: data.readUInt32LE(at + 20),
      localOffset: data.readUInt32LE(at + 42),
    });
    at = next;
  }
  // The declared count must cover the whole directory: no entry may hide behind it.
  return at === offset + size ? entries : null;
}

/** An entry's content, at most `maxLength` bytes of it; null when it is longer or cannot be read. */
export function readZipEntry(bytes: Uint8Array, entry: ZipEntry, maxLength: number): Buffer | null {
  const data = view(bytes);
  const at = entry.localOffset;
  if (at + LOCAL_LENGTH > data.length || data.readUInt32LE(at) !== LOCAL_SIGNATURE) return null;
  const start = at + LOCAL_LENGTH + data.readUInt16LE(at + 26) + data.readUInt16LE(at + 28);
  if (start + entry.compressedSize > data.length) return null;
  const packed = data.subarray(start, start + entry.compressedSize);
  if (entry.method === STORED) return packed.length <= maxLength ? packed : null;
  if (entry.method !== DEFLATED) return null;
  try {
    // The cap holds whatever sizes the archive declares.
    return inflateRawSync(packed, { maxOutputLength: maxLength });
  } catch {
    return null;
  }
}
