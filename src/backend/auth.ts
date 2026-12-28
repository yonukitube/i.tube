import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import QRCode from "qrcode";
import { all, get, run } from "./db";
import { body, HttpError, json, limit, text } from "./http";
import { matchTotp, newSecret } from "./totp";

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;
const COOKIE = "itube_session";
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const TICKET_MS = 10 * 60 * 1000;
const USERNAME = /^[\p{L}\p{N}_.]{3,24}$/u;

export type User = {
  id: string;
  username: string;
  username_key: string;
  pass_hash: string;
  totp_secret: string;
  totp_enabled: number;
  totp_last_step: number;
};

export const newId = () => randomBytes(9).toString("base64url");
const sha = (value: string) => createHash("sha256").update(value).digest("hex");

async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await scryptAsync(password, salt, 64)).toString("hex")}`;
}

async function checkPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  const actual = await scryptAsync(password, Buffer.from(salt, "hex"), 64);
  return timingSafeEqual(actual, Buffer.from(hash, "hex"));
}

function readCookie(request: Request) {
  const match = (request.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`));
  return match?.[1];
}

function cookie(request: Request, value: string, maxAge: number) {
  const secure =
    request.headers.get("x-forwarded-proto") === "https" || new URL(request.url).protocol === "https:";
  // The app can run inside a cross-site preview iframe. Lax cookies are omitted
  // from those POST requests, making comment submission look like a server error.
  // CHIPS keeps the session partitioned to this embedded top-level site.
  const sameSite = secure ? "SameSite=None" : "SameSite=Lax";
  const partitioned = secure ? "; Partitioned" : "";
  return `${COOKIE}=${value}; Path=/; HttpOnly; ${sameSite}; Max-Age=${maxAge}${secure ? "; Secure" : ""}${partitioned}`;
}

function issue(userId: string, kind: "session" | "ticket", ms: number) {
  const token = randomBytes(32).toString("base64url");
  run("delete from sessions where expires < ?", Date.now());
  run("insert into sessions (token_hash, user_id, kind, expires) values (?, ?, ?, ?)", sha(token), userId, kind, Date.now() + ms);
  return token;
}

export function currentUser(request: Request) {
  const token = readCookie(request);
  if (!token) return undefined;
  return get<User>(
    "select u.* from sessions s join users u on u.id = s.user_id where s.token_hash = ? and s.kind = 'session' and s.expires > ?",
    sha(token),
    Date.now(),
  );
}

export function requireUser(request: Request) {
  const user = currentUser(request);
  if (!user) throw new HttpError(401, "sign_in");
  return user;
}

function signedIn(request: Request, userId: string, extra: Record<string, unknown> = {}) {
  const token = issue(userId, "session", SESSION_MS);
  return json({ ok: true, ...extra }, 200, { "set-cookie": cookie(request, token, SESSION_MS / 1000) });
}

async function setupPayload(user: Pick<User, "id" | "username" | "totp_secret">) {
  const uri = `otpauth://totp/iTube:${encodeURIComponent(user.username)}?secret=${user.totp_secret}&issuer=iTube`;
  return {
    step: "setup",
    ticket: issue(user.id, "ticket", TICKET_MS),
    secret: user.totp_secret,
    qr: await QRCode.toDataURL(uri, { margin: 2, width: 220 }),
  };
}

export async function register(request: Request) {
  const input = await body(request);
  const username = text(input.username, 40).normalize("NFKC");
  const password = typeof input.password === "string" ? input.password : "";
  if (!USERNAME.test(username)) throw new HttpError(400, "bad_username");
  if (password.length < 8 || password.length > 200) throw new HttpError(400, "bad_password");
  limit("register", 40);
  const key = username.toLowerCase();
  const passHash = await hashPassword(password);
  const existing = get<User>("select * from users where username_key = ?", key);
  if (existing?.totp_enabled) throw new HttpError(409, "username_taken");
  // A sign-up that never confirmed its authenticator does not hold the name.
  if (existing) run("delete from users where id = ?", existing.id);
  const user = { id: newId(), username, totp_secret: newSecret() };
  run(
    "insert into users (id, username, username_key, pass_hash, totp_secret, created_at) values (?, ?, ?, ?, ?, ?)",
    user.id,
    username,
    key,
    passHash,
    user.totp_secret,
    Date.now(),
  );
  run("insert into channels (user_id, name) values (?, ?)", user.id, username);
  return json(await setupPayload(user));
}

export async function login(request: Request) {
  const input = await body(request);
  const key = text(input.username, 40).normalize("NFKC").toLowerCase();
  const password = typeof input.password === "string" ? input.password.slice(0, 200) : "";
  limit(`login:${key}`, 10);
  const user = get<User>("select * from users where username_key = ?", key);
  if (!user || !(await checkPassword(password, user.pass_hash))) throw new HttpError(401, "bad_login");
  if (!user.totp_enabled) return json(await setupPayload(user));
  return json({ step: "code", ticket: issue(user.id, "ticket", TICKET_MS) });
}

/** Second step for both sign-up (confirms the authenticator) and sign-in. */
export async function verifyCode(request: Request) {
  const input = await body(request);
  const hash = sha(text(input.ticket, 100));
  const ticket = get<{ user_id: string; attempts: number }>(
    "select user_id, attempts from sessions where token_hash = ? and kind = 'ticket' and expires > ?",
    hash,
    Date.now(),
  );
  if (!ticket || ticket.attempts >= 5) throw new HttpError(401, "ticket_expired");
  run("update sessions set attempts = attempts + 1 where token_hash = ?", hash);
  limit(`code:${ticket.user_id}`, 10);
  const user = get<User>("select * from users where id = ?", ticket.user_id);
  if (!user) throw new HttpError(401, "ticket_expired");
  const code = text(input.code, 20).replace(/[\s-]/g, "").toLowerCase();
  const step = matchTotp(user.totp_secret, code, user.totp_last_step);
  if (step !== null) {
    run("update users set totp_last_step = ? where id = ?", step, user.id);
  } else {
    const used = user.totp_enabled
      ? run("delete from recovery where user_id = ? and code_hash = ?", user.id, sha(code)).changes
      : 0;
    if (!used) throw new HttpError(401, "bad_code");
  }
  run("delete from sessions where token_hash = ?", hash);
  if (user.totp_enabled) return signedIn(request, user.id);
  // First confirmation: hand out one-time recovery codes (there is no email to fall back on).
  const codes = Array.from({ length: 8 }, () => randomBytes(5).toString("hex"));
  run("update users set totp_enabled = 1 where id = ?", user.id);
  for (const item of codes) run("insert into recovery (user_id, code_hash) values (?, ?)", user.id, sha(item));
  return signedIn(request, user.id, { recovery: codes });
}

export function logout(request: Request) {
  const token = readCookie(request);
  if (token) run("delete from sessions where token_hash = ?", sha(token));
  return json({ ok: true }, 200, { "set-cookie": cookie(request, "", 0) });
}

export function me(request: Request) {
  const user = currentUser(request);
  if (!user) return json({ user: null });
  const left = all("select 1 from recovery where user_id = ?", user.id).length;
  return json({ user: { id: user.id, username: user.username, recoveryLeft: left } });
}
