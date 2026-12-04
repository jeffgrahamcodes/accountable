/* The frontend checks everything it can before sending, so normal use sends no
   request that fails (plan: Conventions). These mirror backend/accountable/models.py. */

const MONEY = /^\$?\s*(\d{1,3}(,\d{3})+|\d+)$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;
const BARE_SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:(?!\d)/;

export const MAX_VALUE = 10_000_000;

/** 48500, 48,500 or $48,500 as whole dollars; null for anything else. */
export function parseMoney(text: string): number | null {
  const trimmed = text.trim();
  if (!MONEY.test(trimmed)) return null;
  return Number(trimmed.replace(/[$,\s]/g, ''));
}

export function isEmail(text: string): boolean {
  return EMAIL.test(text.trim());
}

/** The website as it will be saved, with https:// added when no scheme is given;
    null for an empty one; an Error for one that isn't http or https. */
export function normalizeWebsite(text: string): string | null | Error {
  const value = text.trim();
  if (!value) return null;
  let url: string;
  if (SCHEME.test(value)) url = value;
  else if (BARE_SCHEME.test(value)) return new Error('Enter a website starting with http:// or https://');
  else url = `https://${value}`;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return new Error('Enter a website starting with http:// or https://');
    }
    if (!parsed.hostname || /\s/.test(url)) return new Error('Enter a website, such as harborpoint.com');
  } catch {
    return new Error('Enter a website, such as harborpoint.com');
  }
  return url;
}

export function blankToNull(text: string | null | undefined): string | null {
  const value = (text ?? '').trim();
  return value === '' ? null : value;
}
