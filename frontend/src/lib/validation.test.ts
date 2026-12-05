import { describe, expect, it } from 'vitest';
import { blankToNull, isEmail, normalizeWebsite, parseMoney } from './validation';

const NOT_HTTP = 'Enter a website starting with http:// or https://';
const NOT_A_WEBSITE = 'Enter a website, such as harborpoint.com';

describe('money typed into the value field', () => {
  it.each(['48500', '48,500', '$48,500', ' $ 48,500 ', '$48500'])('reads %j as 48,500 whole dollars', (typed) => {
    expect(parseMoney(typed)).toBe(48_500);
  });

  it.each(['48.5k', '48500.50', '-5', '48,50', '1,0000', 'abc', ''])('refuses %j', (typed) => {
    expect(parseMoney(typed)).toBeNull();
  });
});

describe('email addresses', () => {
  it('accept a name, an @ and a domain with a dot', () => {
    expect(isEmail('dana.ruiz@harborpoint.example')).toBe(true);
    expect(isEmail('  dana@harborpoint.example  ')).toBe(true);
  });

  it.each(['dana@harbor', 'dana ruiz@harborpoint.example', '@harborpoint.example', 'dana'])('refuse %j', (typed) => {
    expect(isEmail(typed)).toBe(false);
  });
});

describe('websites', () => {
  it('are left empty when nothing is typed', () => {
    expect(normalizeWebsite('')).toBeNull();
    expect(normalizeWebsite('   ')).toBeNull();
  });

  it('gain https:// when no scheme is given', () => {
    expect(normalizeWebsite('harborpoint.com')).toBe('https://harborpoint.com');
    expect(normalizeWebsite(' localhost:8080 ')).toBe('https://localhost:8080');
  });

  it('keep an http or https address as typed', () => {
    expect(normalizeWebsite('http://harborpoint.com/about')).toBe('http://harborpoint.com/about');
    expect(normalizeWebsite('HTTPS://harborpoint.com')).toBe('HTTPS://harborpoint.com');
  });

  it.each(['ftp://files.harborpoint.com', 'javascript:alert(1)', 'mailto:dana@harborpoint.com'])(
    'refuse %j, which is not http or https',
    (typed) => {
      expect(normalizeWebsite(typed)).toEqual(new Error(NOT_HTTP));
    },
  );

  it.each(['harbor point.com', 'harborpoint.com/our team', 'https://'])(
    'refuse %j, which is not an address',
    (typed) => {
      expect(normalizeWebsite(typed)).toEqual(new Error(NOT_A_WEBSITE));
    },
  );
});

describe('optional text fields', () => {
  it('save blank text as nothing, and trim the rest', () => {
    expect(blankToNull('   ')).toBeNull();
    expect(blankToNull(null)).toBeNull();
    expect(blankToNull(undefined)).toBeNull();
    expect(blankToNull('  Logistics ')).toBe('Logistics');
  });
});
