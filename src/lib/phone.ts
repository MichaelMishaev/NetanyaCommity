// Characters removed before matching: whitespace, dashes (ASCII hyphen, U+2010-U+2015 hyphens, dashes and
// horizontal bar, the minus sign U+2212, Hebrew maqaf U+05BE), dots, brackets, slashes and Unicode direction
// marks (LRM U+200E, RLM U+200F, LRE..RLO U+202A-U+202E).
const NOISE = /[\s\-\u2010-\u2015\u2212\u05BE.()/\u200E\u200F\u202A-\u202E]/g;

const STAR_NUMBER = /^\*\d{4}$/;
const LANDLINE = /^0([23489])(\d{7})$/;
const MOBILE_OR_07 = /^0([57]\d)(\d{7})$/;
const SPECIAL_SERVICE = /^1(599|700|800|801)(\d{3})(\d{3})$/;

export function normalizeIsraeliPhone(raw: string): string | null {
  const cleaned = raw.trim().replace(NOISE, '');

  if (cleaned.startsWith('*')) {
    return STAR_NUMBER.test(cleaned) ? cleaned : null;
  }

  const national = cleaned.replace(/^(\+972|00972|972)/, '0');

  const landline = LANDLINE.exec(national);
  if (landline) {
    const [, area = '', rest = ''] = landline;
    return `0${area}-${rest}`;
  }

  const mobile = MOBILE_OR_07.exec(national);
  if (mobile) {
    const [, prefix = '', rest = ''] = mobile;
    return `0${prefix}-${rest}`;
  }

  const special = SPECIAL_SERVICE.exec(national);
  if (special) {
    const [, prefix = '', middle = '', last = ''] = special;
    return `1-${prefix}-${middle}-${last}`;
  }

  return null;
}

export function telHref(phone: string): string {
  const digits = phone.replace(/-/g, '');
  return `tel:${encodeURIComponent(digits).replace(/\*/g, '%2A')}`;
}

/** A WhatsApp chat link for a mobile (05X) number; null for any other number. */
export function whatsappHref(phone: string | null): string | null {
  if (phone === null || !/^05\d-\d{7}$/.test(phone)) return null;
  return `https://wa.me/972${phone.slice(1).replace('-', '')}`;
}
