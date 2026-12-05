// A stand-in for Supabase Auth (decision 11, docs/specs/auth.md), so the end-to-end
// tests, npm run dev:local and ui-check can sign in without Supabase or anyone's
// real password. It answers the same few requests Supabase Auth does, in the same
// shapes, for three test people and an outsider, who share one test password:
//   GET  /auth/v1/.well-known/jwks.json             the public signing key
//   POST /auth/v1/token?grant_type=password         signing in
//   POST /auth/v1/token?grant_type=refresh_token    renewing the access token
//   POST /auth/v1/logout                            signing out
// It makes a new P-256 key at each start, so tokens from an earlier run are refused.
// Node's built-in modules only. Imported, it only exports PEOPLE, OUTSIDER and PASSWORD;
// run directly (node scripts/stand-in-auth.mjs --port 8001), it starts the server.

import { generateKeyPairSync, randomBytes, randomUUID, sign, verify } from 'node:crypto';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

export const PASSWORD = 'stand-in-password';

export const PEOPLE = {
  priya: { id: '00000000-0000-4000-a000-000000000001', email: 'priya@accountable.example', name: 'Priya Shah' },
  tom: { id: '00000000-0000-4000-a000-000000000002', email: 'tom@accountable.example', name: 'Tom Becker' },
  jo: { id: '00000000-0000-4000-a000-000000000003', email: 'jo@accountable.example', name: null },
};

// Can sign in, but hasn't been given access to Accountable, as someone who signed
// themselves up to the Supabase project would be (decision 13).
export const OUTSIDER = {
  id: '00000000-0000-4000-a000-000000000004',
  email: 'outsider@accountable.example',
  name: 'Sam Ortiz',
};

const TOKEN_LIFE_SECONDS = 3600;
// Supabase lets a refresh token that was just replaced be used again for 10 seconds,
// so two tabs renewing at the same moment both succeed.
const REUSE_INTERVAL_MS = 10_000;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const base64url = (data) => Buffer.from(data).toString('base64url');

function makeKey() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const kid = randomUUID();
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'ES256', use: 'sig', key_ops: ['verify'], ext: true };
  return { privateKey, publicKey, kid, jwk };
}

function error(status, errorCode, msg) {
  return { status, body: { code: status, error_code: errorCode, msg } };
}

const INVALID_CREDENTIALS = error(400, 'invalid_credentials', 'Invalid login credentials');
const REFRESH_TOKEN_NOT_FOUND = error(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
const REFRESH_TOKEN_ALREADY_USED = error(400, 'refresh_token_already_used', 'Invalid Refresh Token: Already Used');

class StandIn {
  constructor(baseUrl) {
    this.issuer = `${baseUrl}/auth/v1`;
    this.key = makeKey();
    this.sessions = new Map(); // session id -> { person, current, previous, signedInAt }
    this.refreshTokens = new Map(); // refresh token -> { sessionId, replacedAt }
  }

  jwks() {
    return { status: 200, body: { keys: [this.key.jwk] } };
  }

  signInWithPassword({ email, password }) {
    const person = [...Object.values(PEOPLE), OUTSIDER].find((p) => p.email === String(email ?? '').toLowerCase());
    if (!person || password !== PASSWORD) return INVALID_CREDENTIALS;
    const sessionId = randomUUID();
    const session = { person, current: null, previous: null, signedInAt: Math.floor(Date.now() / 1000) };
    this.sessions.set(sessionId, session);
    return this.issue(sessionId, this.newRefreshToken(sessionId));
  }

  refresh({ refresh_token: token }) {
    const known = this.refreshTokens.get(String(token ?? ''));
    if (!known) return REFRESH_TOKEN_NOT_FOUND;
    const session = this.sessions.get(known.sessionId);
    if (known.replacedAt === null) {
      known.replacedAt = Date.now();
      session.previous = token;
      return this.issue(known.sessionId, this.newRefreshToken(known.sessionId));
    }
    // A replaced token: the one just before the current one, or one replaced within
    // the reuse interval, gets the current refresh token back. Any other ends the session.
    if (token === session.previous || Date.now() - known.replacedAt < REUSE_INTERVAL_MS) {
      return this.issue(known.sessionId, session.current);
    }
    this.endSession(known.sessionId);
    return REFRESH_TOKEN_ALREADY_USED;
  }

  logout(authorization, scope) {
    const claims = this.verify(String(authorization ?? '').replace(/^Bearer\s+/i, ''));
    if (!claims) return error(401, 'bad_jwt', 'invalid JWT: unable to parse or verify signature');
    const ended = [...this.sessions].filter(([id, session]) => {
      if (scope === 'local') return id === claims.session_id;
      if (scope === 'others') return session.person.id === claims.sub && id !== claims.session_id;
      return session.person.id === claims.sub; // global, Supabase's default
    });
    for (const [id] of ended) this.endSession(id);
    return { status: 204 };
  }

  newRefreshToken(sessionId) {
    const token = randomBytes(9).toString('base64url');
    this.refreshTokens.set(token, { sessionId, replacedAt: null });
    this.sessions.get(sessionId).current = token;
    return token;
  }

  endSession(sessionId) {
    this.sessions.delete(sessionId);
    for (const [token, known] of this.refreshTokens) {
      if (known.sessionId === sessionId) this.refreshTokens.delete(token);
    }
  }

  issue(sessionId, refreshToken) {
    const { person, signedInAt } = this.sessions.get(sessionId);
    const now = Math.floor(Date.now() / 1000);
    const userMetadata = { email: person.email, email_verified: true, phone_verified: false, sub: person.id };
    if (person.name) userMetadata.display_name = person.name;
    const appMetadata = { provider: 'email', providers: ['email'] };
    // Only an admin can set app_metadata, which is where the access flag goes.
    if (person !== OUTSIDER) appMetadata.accountable_access = true;
    const claims = {
      iss: this.issuer,
      sub: person.id,
      aud: 'authenticated',
      exp: now + TOKEN_LIFE_SECONDS,
      iat: now,
      email: person.email,
      phone: '',
      app_metadata: appMetadata,
      user_metadata: userMetadata,
      role: 'authenticated',
      aal: 'aal1',
      amr: [{ method: 'password', timestamp: signedInAt }],
      session_id: sessionId,
      is_anonymous: false,
    };
    const stamp = new Date(signedInAt * 1000).toISOString();
    return {
      status: 200,
      body: {
        access_token: this.signToken(claims),
        token_type: 'bearer',
        expires_in: TOKEN_LIFE_SECONDS,
        expires_at: now + TOKEN_LIFE_SECONDS,
        refresh_token: refreshToken,
        user: {
          id: person.id,
          aud: 'authenticated',
          role: 'authenticated',
          email: person.email,
          email_confirmed_at: stamp,
          phone: '',
          confirmed_at: stamp,
          last_sign_in_at: stamp,
          app_metadata: appMetadata,
          user_metadata: userMetadata,
          identities: [],
          created_at: stamp,
          updated_at: stamp,
          is_anonymous: false,
        },
      },
    };
  }

  signToken(claims) {
    const header = { alg: 'ES256', kid: this.key.kid, typ: 'JWT' };
    const signingInput = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(claims))}`;
    const signature = sign('sha256', Buffer.from(signingInput), {
      key: this.key.privateKey,
      dsaEncoding: 'ieee-p1363',
    });
    return `${signingInput}.${signature.toString('base64url')}`;
  }

  /* The claims of a token this stand-in signed, or null. */
  verify(token) {
    const [header, payload, signature] = token.split('.');
    if (!signature) return null;
    const signed = verify(
      'sha256',
      Buffer.from(`${header}.${payload}`),
      { key: this.key.publicKey, dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url'),
    );
    return signed ? JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) : null;
  }
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    return null;
  }
}

async function answer(standIn, request) {
  const url = new URL(request.url, 'http://stand-in');
  const route = `${request.method} ${url.pathname}`;
  if (route === 'GET /auth/v1/.well-known/jwks.json') return standIn.jwks();
  if (route === 'POST /auth/v1/logout')
    return standIn.logout(request.headers.authorization, url.searchParams.get('scope'));
  if (route !== 'POST /auth/v1/token') return error(404, 'not_found', 'Not found');
  const body = await readJson(request);
  if (body === null) return error(400, 'bad_json', 'Could not parse request body as JSON');
  const grantType = url.searchParams.get('grant_type');
  if (grantType === 'password') return standIn.signInWithPassword(body);
  if (grantType === 'refresh_token') return standIn.refresh(body);
  return error(400, 'validation_failed', 'unsupported_grant_type');
}

function serve(port) {
  const baseUrl = `http://127.0.0.1:${port}`;
  const standIn = new StandIn(baseUrl);
  const server = createServer(async (request, response) => {
    if (request.method === 'OPTIONS') {
      response.writeHead(204, { ...CORS, 'Access-Control-Max-Age': '600' }).end();
      return;
    }
    const { status, body } = await answer(standIn, request);
    if (body === undefined) {
      response.writeHead(status, CORS).end();
      return;
    }
    response.writeHead(status, { ...CORS, 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  });
  server.on('error', (err) => {
    const reason = err.code === 'EADDRINUSE' ? `port ${port} is taken. Close whatever is using it` : err.message;
    console.error(`The stand-in sign-in couldn't start: ${reason}.`);
    process.exit(1);
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`Stand-in sign-in at ${baseUrl}. Every test person's password is ${PASSWORD}.`);
  });
}

const runDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (runDirectly) {
  const { values } = parseArgs({ options: { port: { type: 'string' } } });
  const port = Number(values.port);
  if (!Number.isInteger(port) || port <= 0) {
    console.error('Usage: node scripts/stand-in-auth.mjs --port <port>');
    process.exit(1);
  }
  serve(port);
}
