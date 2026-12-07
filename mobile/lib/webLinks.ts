const PRODUCTION_ORIGIN = 'https://app.aceaix.com';
const DEVELOPMENT_ORIGIN = 'https://dev.aceaix.com';

const configuredOrigin = process.env.EXPO_PUBLIC_WEB_APP_URL?.trim();

/**
 * A release build on a phone has a `window` without a `location`, so this
 * must not assume either exists.
 */
function browserOrigin(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const origin = window.location?.origin;
  return origin?.startsWith('http') ? origin : undefined;
}

/**
 * The host the app's share links point at. On the web it is the site the
 * person is on, so dev shares dev links and prd shares prd links. A store
 * build has no browser address and talks to the prd database, so it shares
 * the prd app.
 */
export const WEB_APP_ORIGIN = (configuredOrigin || browserOrigin() || PRODUCTION_ORIGIN).replace(
  /\/$/,
  '',
);

/** Links already sent in prd chats can carry the dev host with a prd id. */
const KNOWN_ORIGINS = Array.from(new Set([WEB_APP_ORIGIN, PRODUCTION_ORIGIN, DEVELOPMENT_ORIGIN]));

export function webAppLink(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${WEB_APP_ORIGIN}${normalized}`;
}

/** What a message holding only one of the app's own links points at. */
export type SharedLink =
  | { kind: 'post'; id: string }
  | { kind: 'profile'; id: string }
  | { kind: 'clip'; id: string };

/** The in-app link for a Best of clip, as Share sends it to a chat. */
export function clipLink(mediaId: string): string {
  return webAppLink(`/clip/${mediaId}`);
}

const ID = '[0-9a-fA-F-]{8,}';

/**
 * A message that is nothing but a link to a post or profile on this app,
 * as the in-app Share sends it. Anything else (a link inside a sentence, a
 * link to another site) is left as plain text.
 */
export function parseSharedLink(text: string | null | undefined): SharedLink | null {
  if (!text) return null;
  const trimmed = text.trim();
  const origin = KNOWN_ORIGINS.find((o) => trimmed.startsWith(`${o}/`));
  if (!origin) return null;
  const path = trimmed.slice(origin.length);
  const post = new RegExp(`^/post/(${ID})/?$`).exec(path);
  if (post) return { kind: 'post', id: post[1] };
  const clip = new RegExp(`^/clip/(${ID})/?$`).exec(path);
  if (clip) return { kind: 'clip', id: clip[1] };
  const profile = new RegExp(`^/u/(${ID})/?$`).exec(path);
  if (profile) return { kind: 'profile', id: profile[1] };
  return null;
}
