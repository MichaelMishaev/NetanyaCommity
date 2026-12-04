/** The file's kind as written beside it, from its name: `PDF`, `DOCX`. */
export function fileKind(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot + 1).toUpperCase();
}

const KB = 1024;
const MB = KB * KB;

/** `850 KB`, `1.2 MB`. A file smaller than a kilobyte reads `1 KB`. */
export function fileSize(bytes: number): string {
  const kilobytes = Math.max(1, Math.round(bytes / KB));
  return kilobytes < KB ? `${kilobytes} KB` : `${(bytes / MB).toFixed(1)} MB`;
}
