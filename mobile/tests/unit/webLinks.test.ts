import { describe, expect, it } from 'vitest';

import { DEEP_LINK_PREFIXES } from '@/lib/routes';
import { WEB_APP_ORIGIN, parseSharedLink, webAppLink } from '@/lib/webLinks';

const ID = '0b9d6a3e-6f4c-4a62-9a7e-3c1f2d4e5a6b';

describe('V2 web links', () => {
  it('shares the prd app host when there is no browser address', () => {
    expect(WEB_APP_ORIGIN).toBe('https://app.aceaix.com');
    expect(webAppLink('/post/123')).toBe('https://app.aceaix.com/post/123');
    expect(webAppLink('u/456')).toBe('https://app.aceaix.com/u/456');
  });

  it('advertises the same host as a deep-link prefix', () => {
    expect(DEEP_LINK_PREFIXES).toContain('https://app.aceaix.com');
  });

  it('reads links the app shares as cards', () => {
    expect(parseSharedLink(`https://app.aceaix.com/post/${ID}`)).toEqual({ kind: 'post', id: ID });
    expect(parseSharedLink(` https://app.aceaix.com/u/${ID}/ `)).toEqual({ kind: 'profile', id: ID });
    expect(parseSharedLink(`https://app.aceaix.com/clip/${ID}`)).toEqual({ kind: 'clip', id: ID });
  });

  it('still reads dev-host links sent by earlier store builds', () => {
    expect(parseSharedLink(`https://dev.aceaix.com/post/${ID}`)).toEqual({ kind: 'post', id: ID });
  });

  it('leaves other text and other sites as plain text', () => {
    expect(parseSharedLink(`see https://app.aceaix.com/post/${ID}`)).toBeNull();
    expect(parseSharedLink(`https://app.aceaix.com.evil.example/post/${ID}`)).toBeNull();
    expect(parseSharedLink(`https://example.com/post/${ID}`)).toBeNull();
    expect(parseSharedLink(null)).toBeNull();
  });
});
