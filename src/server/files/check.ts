import { removeInvisible } from '@/lib/name-key';
import { LIBRARY_LIMITS } from '../contracts';
import { readZipEntries, readZipEntry, type ZipEntry } from './zip';

/**
 * Whether an upload may be kept (docs/admin.md §4.8): an allowed extension, with content of that kind and no
 * macros. The browser's content type is never read.
 */

export type CheckCode = 'empty' | 'too_large' | 'type_not_allowed' | 'content_mismatch' | 'name_too_long';
export type CheckResult = { ok: true; name: string; contentType: string } | { ok: false; code: CheckCode };

type Kind = { contentType: string; matches: (bytes: Uint8Array) => boolean };

const MAX_PART = 1024 * 1024;

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  return bytes.length >= signature.length && signature.every((byte, index) => bytes[index] === byte);
}

const signature = (...values: number[]) => (bytes: Uint8Array) => startsWith(bytes, values);

const pdf = signature(0x25, 0x50, 0x44, 0x46, 0x2d); // %PDF-
const png = signature(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const jpeg = signature(0xff, 0xd8, 0xff);
const oleHeader = signature(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
const zipHeader = signature(0x50, 0x4b, 0x03, 0x04);

/** The old Word format. A VBA project's streams are listed by name, in UTF-16, in the file's directory. */
function ole(bytes: Uint8Array): boolean {
  return oleHeader(bytes) && !Buffer.from(bytes).includes(Buffer.from('_VBA_PROJECT', 'utf16le'));
}

function zipEntries(bytes: Uint8Array): ZipEntry[] | null {
  if (!zipHeader(bytes)) return null;
  const entries = readZipEntries(bytes);
  // Two entries of one name could show a reader other content than the one checked here.
  if (!entries || new Set(entries.map((entry) => entry.name)).size !== entries.length) return null;
  const macro = entries.some(({ name }) => {
    const path = name.replace(/\\/g, '/').toLowerCase();
    // Office's VBA part and Excel 4 macro sheets; OpenDocument's macro folders.
    return /(^|\/)vbaproject\.bin$/.test(path) || /^(xl\/macrosheets|basic|scripts)\//.test(path);
  });
  return macro ? null : entries;
}

/**
 * `[Content_Types].xml` as text, in the encoding its byte-order mark names: UTF-16 either way round, else UTF-8.
 * Null when it is not that: a NUL left over means another encoding, in which the check below would see nothing.
 */
function decodeXml(bytes: Buffer): string | null {
  const bigEndian = startsWith(bytes, [0xfe, 0xff]);
  const encoding = bigEndian || startsWith(bytes, [0xff, 0xfe]) ? 'utf-16le' : 'utf-8';
  try {
    // `swap16` throws on an odd length, as the decoder does on bytes that are not of its encoding.
    const xml = new TextDecoder(encoding, { fatal: true }).decode(bigEndian ? Buffer.from(bytes).swap16() : bytes);
    return xml.includes('\0') ? null : xml;
  } catch {
    return null;
  }
}

/**
 * Whether the content types name no macros. A reference (`&#x45;`) could spell a macro type out of sight, and no
 * content type needs one, so any `&` in a `ContentType` value is refused.
 */
function plainContentTypes(xml: string): boolean {
  const values = xml.matchAll(/ContentType\s*=\s*(?:"([^"]*)"|'([^']*)')/g);
  if ([...values].some(([, double, single]) => (double ?? single ?? '').includes('&'))) return false;
  return !/vbaproject|macroenabled|macrosheet/i.test(xml);
}

/** An Office Open XML package: its content types and main part, and no content type that carries macros. */
function ooxml(mainPart: string): Kind['matches'] {
  return (bytes) => {
    const entries = zipEntries(bytes);
    const types = entries?.find((entry) => entry.name === '[Content_Types].xml');
    if (!entries || !types || !entries.some((entry) => entry.name === mainPart)) return false;
    const part = readZipEntry(bytes, types, MAX_PART);
    const xml = part && decodeXml(part);
    // A VBA part under another name is still declared here.
    return xml !== null && plainContentTypes(xml);
  };
}

/** An OpenDocument package: its `mimetype` entry names exactly this type. */
function openDocument(mimeType: string): Kind {
  return {
    contentType: mimeType,
    matches: (bytes) => {
      const entries = zipEntries(bytes);
      const declared = entries?.find((entry) => entry.name === 'mimetype');
      if (!entries || !declared || !entries.some((entry) => entry.name === 'content.xml')) return false;
      return readZipEntry(bytes, declared, MAX_PART)?.toString('latin1') === mimeType;
    },
  };
}

function text(bytes: Uint8Array): boolean {
  if (bytes.includes(0)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

const OOXML = 'application/vnd.openxmlformats-officedocument';
const ODF = 'application/vnd.oasis.opendocument';

/** A map, so that an extension such as `constructor` names nothing. */
const KINDS: ReadonlyMap<string, Kind> = new Map<string, Kind>([
  ['pdf', { contentType: 'application/pdf', matches: pdf }],
  ['doc', { contentType: 'application/msword', matches: ole }],
  ['docx', { contentType: `${OOXML}.wordprocessingml.document`, matches: ooxml('word/document.xml') }],
  ['xlsx', { contentType: `${OOXML}.spreadsheetml.sheet`, matches: ooxml('xl/workbook.xml') }],
  ['pptx', { contentType: `${OOXML}.presentationml.presentation`, matches: ooxml('ppt/presentation.xml') }],
  ['odt', openDocument(`${ODF}.text`)],
  ['ods', openDocument(`${ODF}.spreadsheet`)],
  ['odp', openDocument(`${ODF}.presentation`)],
  ['csv', { contentType: 'text/csv', matches: text }],
  ['txt', { contentType: 'text/plain', matches: text }],
  ['jpg', { contentType: 'image/jpeg', matches: jpeg }],
  ['jpeg', { contentType: 'image/jpeg', matches: jpeg }],
  ['png', { contentType: 'image/png', matches: png }],
]);

/**
 * The name as stored: the last path part, without control and invisible characters (direction overrides can
 * make a name read as another type) or half surrogate pairs.
 */
function cleanName(name: string): string {
  const last = name.split(/[/\\]/).at(-1) ?? '';
  return removeInvisible(last.toWellFormed()).replace(/\p{Cc}/gu, '').trim();
}

export function checkUpload(name: string, bytes: Uint8Array): CheckResult {
  if (bytes.length === 0) return { ok: false, code: 'empty' };
  if (bytes.length > LIBRARY_LIMITS.bytes) return { ok: false, code: 'too_large' };
  const stored = cleanName(name);
  if (stored.length > LIBRARY_LIMITS.fileName) return { ok: false, code: 'name_too_long' };
  const dot = stored.lastIndexOf('.');
  const kind = dot < 0 ? undefined : KINDS.get(stored.slice(dot + 1).toLowerCase());
  if (!kind) return { ok: false, code: 'type_not_allowed' };
  if (!kind.matches(bytes)) return { ok: false, code: 'content_mismatch' };
  return { ok: true, name: stored, contentType: kind.contentType };
}
