import { crc32 } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { LIBRARY_LIMITS } from '@/server/contracts';
import { checkUpload } from './check';

vi.mock('server-only', () => ({}));

// Synthetic bytes only.
const text = (value: string) => new TextEncoder().encode(value);
const bytes = (...parts: (number[] | Uint8Array)[]) => new Uint8Array(parts.flatMap((part) => [...part]));

const PDF = text('%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n');
const PNG = bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], new Uint8Array(32));
const JPEG = bytes([0xff, 0xd8, 0xff, 0xe0], new Uint8Array(32), [0xff, 0xd9]);
const OLE = bytes([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], new Uint8Array(1528));
const HTML = text('<!DOCTYPE html><html><script>alert(1)</script></html>');
const EXE = bytes([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00], new Uint8Array(64));

/** A real ZIP with stored (uncompressed) entries: local headers, central directory, end record. */
function zip(entries: [name: string, content: string | Uint8Array][]): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of entries) {
    const file = Buffer.from(name);
    const data = typeof content === 'string' ? Buffer.from(content) : Buffer.from(content);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(file.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(file.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, file, data);
    centrals.push(central, file);
    offset += local.length + file.length + data.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, directory, end]));
}

const ooxml = (main: string, extra: [string, string][] = []) =>
  zip([['[Content_Types].xml', '<Types/>'], ['_rels/.rels', '<Relationships/>'], [main, '<x/>'], ...extra]);
const odf = (kind: string) =>
  zip([
    ['mimetype', `application/vnd.oasis.opendocument.${kind}`],
    ['content.xml', '<x/>'],
    ['META-INF/manifest.xml', '<x/>'],
  ]);

const DOCX = ooxml('word/document.xml');
const XLSX = ooxml('xl/workbook.xml');
const PPTX = ooxml('ppt/presentation.xml');
const OFFICE = 'application/vnd.openxmlformats-officedocument';

const ALLOWED: [string, Uint8Array, string][] = [
  ['a.pdf', PDF, 'application/pdf'],
  ['a.doc', OLE, 'application/msword'],
  ['a.docx', DOCX, `${OFFICE}.wordprocessingml.document`],
  ['a.xlsx', XLSX, `${OFFICE}.spreadsheetml.sheet`],
  ['a.pptx', PPTX, `${OFFICE}.presentationml.presentation`],
  ['a.odt', odf('text'), 'application/vnd.oasis.opendocument.text'],
  ['a.ods', odf('spreadsheet'), 'application/vnd.oasis.opendocument.spreadsheet'],
  ['a.odp', odf('presentation'), 'application/vnd.oasis.opendocument.presentation'],
  ['a.csv', text('שם,כמות\nבדיקה,1\n'), 'text/csv'],
  ['a.txt', text('שלום\n'), 'text/plain'],
  ['a.jpg', JPEG, 'image/jpeg'],
  ['a.jpeg', JPEG, 'image/jpeg'],
  ['a.png', PNG, 'image/png'],
];

describe('checkUpload: allowed files', () => {
  it.each(ALLOWED)('%s is accepted with the type of its extension', (name, content, type) => {
    const result = checkUpload(name, content);
    expect(result).toMatchObject({ ok: true, name });
    // A charset parameter is fine; another type is not.
    expect(result.ok && result.contentType.split(';')[0]).toBe(type);
  });

  it('ignores the case of the extension', () => {
    expect(checkUpload('REPORT.PDF', PDF)).toMatchObject({ ok: true, contentType: 'application/pdf' });
  });
});

describe('checkUpload: refusals', () => {
  it.each([
    'a.exe', 'a.html', 'a.htm', 'a.svg', 'a.js', 'a.zip', 'a.docm', 'a.xlsm', 'a.pptm', 'a.xml', 'a.sh', 'a.pdf.exe',
    'a.pdf.html', 'pdf', 'noextension',
  ])('%s is not an allowed type, whatever it holds', (name) => {
    expect(checkUpload(name, PDF)).toEqual({ ok: false, code: 'type_not_allowed' });
  });

  const MISMATCH: [string, string, Uint8Array][] = [
    ['HTML as a PDF', 'a.pdf', HTML],
    ['a program as a PDF', 'a.pdf', EXE],
    ['HTML as a PNG', 'a.png', HTML],
    ['a PNG as a JPEG', 'a.jpg', PNG],
    ['a JPEG as a PNG', 'a.png', JPEG],
    ['a PDF as old Word', 'a.doc', PDF],
    ['an OLE file as docx', 'a.docx', OLE],
    ['any ZIP as docx', 'a.docx', zip([['evil.exe', 'MZ']])],
    ['any ZIP as xlsx', 'a.xlsx', zip([['a.txt', 'x']])],
    ['any ZIP as pptx', 'a.pptx', zip([['a.txt', 'x']])],
    ['any ZIP as odt', 'a.odt', zip([['a.txt', 'x']])],
    ['a spreadsheet as docx', 'a.docx', XLSX],
    ['a document as xlsx', 'a.xlsx', DOCX],
    ['a bare ZIP signature', 'a.docx', bytes([0x50, 0x4b, 0x03, 0x04], new Uint8Array(8))],
    ['Word with macros', 'a.docx', ooxml('word/document.xml', [['word/vbaProject.bin', 'x']])],
    ['Excel with macros', 'a.xlsx', ooxml('xl/workbook.xml', [['xl/vbaProject.bin', 'x']])],
    ['PowerPoint with macros', 'a.pptx', ooxml('ppt/presentation.xml', [['ppt/vbaProject.bin', 'x']])],
    ['a program as text', 'a.txt', EXE],
    ['text with a NUL', 'a.csv', bytes(text('a,b'), [0x00], text('c'))],
    ['invalid UTF-8', 'a.txt', bytes(text('abc'), [0xc3, 0x28], text('def'))],
    ['UTF-16 text', 'a.csv', bytes([0xff, 0xfe, 0x61, 0x00, 0x62, 0x00])],
  ];

  it.each(MISMATCH)('refuses %s', (_case, name, content) => {
    expect(checkUpload(name, content)).toEqual({ ok: false, code: 'content_mismatch' });
  });

  it('refuses an empty file', () => {
    expect(checkUpload('a.pdf', new Uint8Array())).toEqual({ ok: false, code: 'empty' });
  });

  it('accepts the size limit and refuses one byte more', () => {
    const big = new Uint8Array(LIBRARY_LIMITS.bytes + 1);
    big.set(PDF);
    expect(checkUpload('a.pdf', big.subarray(0, LIBRARY_LIMITS.bytes))).toMatchObject({ ok: true });
    expect(checkUpload('a.pdf', big)).toEqual({ ok: false, code: 'too_large' });
  });

  it('accepts a name at the limit and refuses a longer one', () => {
    const fits = `${'a'.repeat(LIBRARY_LIMITS.fileName - 4)}.pdf`;
    expect(checkUpload(fits, PDF)).toMatchObject({ ok: true, name: fits });
    expect(checkUpload(`a${fits}`, PDF)).toEqual({ ok: false, code: 'name_too_long' });
  });
});

describe('checkUpload: old Excel and PowerPoint', () => {
  it.each([
    ['a.xls', OLE],
    ['a.ppt', OLE],
    ['A.XLS', OLE],
    ['A.PPT', OLE],
    ['a.xls', XLSX],
    ['a.ppt', PPTX],
  ])('%s is not an allowed type', (name, content) => {
    expect(checkUpload(name, content)).toEqual({ ok: false, code: 'type_not_allowed' });
  });
});

describe('checkUpload: the macro check on [Content_Types].xml', () => {
  type Encoding = 'UTF-8' | 'UTF-8 with a BOM' | 'UTF-16LE' | 'UTF-16BE';
  const ENCODINGS: Encoding[] = ['UTF-8', 'UTF-8 with a BOM', 'UTF-16LE', 'UTF-16BE'];
  const encode = (xml: string, encoding: Encoding): Uint8Array => {
    if (encoding === 'UTF-8') return Buffer.from(xml);
    if (encoding === 'UTF-8 with a BOM') return Buffer.from(`\uFEFF${xml}`);
    const little = Buffer.from(`\uFEFF${xml}`, 'utf16le');
    return encoding === 'UTF-16LE' ? little : little.swap16();
  };
  const PLAIN = `${OFFICE}.wordprocessingml.document.main+xml`;
  const MACRO = 'application/vnd.ms-word.document.macroEnabled.main+xml';
  const types = (contentType: string, quote = '"', part = '/word/document.xml') =>
    `<?xml version="1.0"?><Types><Override PartName=${quote}${part}${quote} ContentType=${quote}${contentType}${quote}/></Types>`;
  const docx = (xml: string, encoding: Encoding) =>
    zip([['[Content_Types].xml', encode(xml, encoding)], ['_rels/.rels', '<Relationships/>'], ['word/document.xml', '<x/>']]);
  const check = (xml: string, encoding: Encoding) => checkUpload('a.docx', docx(xml, encoding));
  const REFUSED = { ok: false, code: 'content_mismatch' };

  it.each(ENCODINGS)('%s: a plain document is accepted', (encoding) => {
    expect(check(types(PLAIN), encoding)).toMatchObject({ ok: true });
  });

  it.each(ENCODINGS)('%s: a macro content type is refused', (encoding) => {
    expect(check(types(MACRO), encoding)).toEqual(REFUSED);
    expect(check(types(MACRO, "'"), encoding)).toEqual(REFUSED);
  });

  it.each(ENCODINGS)('%s: any & in a ContentType value is refused', (encoding) => {
    const hidden = MACRO.replace('macroE', 'macro&#69;');
    for (const value of [hidden, MACRO.replace('macroE', 'macro&#x45;'), `${PLAIN}&amp;`]) {
      expect(check(types(value), encoding), value).toEqual(REFUSED);
      expect(check(types(value, "'"), encoding), value).toEqual(REFUSED);
    }
  });

  it('allows & outside a ContentType value', () => {
    expect(check(types(PLAIN, '"', '/word/a&amp;b.xml'), 'UTF-8')).toMatchObject({ ok: true });
  });
});

describe('checkUpload: the stored name', () => {
  it.each([
    ['../../etc/דוח.pdf', 'דוח.pdf'],
    ['C:\\Users\\x\\דוח.pdf', 'דוח.pdf'],
    ['/var/tmp/דוח.pdf', 'דוח.pdf'],
    ['דו\u0000ח\r\n.pdf', 'דוח.pdf'],
  ])('drops path parts and control characters from %j', (given, stored) => {
    expect(checkUpload(given, PDF)).toMatchObject({ ok: true, name: stored });
  });
});
