const SESSION_COOKIE = "retro_run_session";
const SESSION_LIFETIME_SECONDS = 60 * 60 * 24 * 30;
const PASSWORD_ITERATIONS = 100000;
const MAX_BODY_BYTES = 1_500_000;
const MAX_AUTH_ATTEMPTS = 12;
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const SAVE_SLOTS_PER_GAME = 5;
const MAX_LEADERBOARD_SUBMISSIONS_PER_DAY = 200;
const MAX_FANS = 3000;
const MAX_CHAT_MESSAGE_LENGTH = 180;
const ADMIN_CHAT_USER_ID = "retro-run-system-admin";
const ADMIN_CHAT_TAG = "admin";
const ADMIN_CHAT_NAME = "Retro Run Admin";
const MAX_CHAT_MESSAGES_PER_MINUTE = 6;
const MAX_CHAT_MESSAGES_PER_DAY = 100;
const MAX_REPORTS_PER_DAY = 10;
const MAX_FOLLOWS = 200;
const MAX_FOLLOW_CHANGES_PER_DAY = 100;
const MAX_PLAYER_SEARCH_RESULTS = 20;
const MAX_FRIEND_CHAT_MEMBERS = 10;
const MAX_FRIEND_CONVERSATIONS = 100;
const CHAT_HISTORY_LIMIT = 50;
const CHAT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const ADMIN_SESSION_MS = 15 * 60 * 1000;
const ADMIN_CODE_MS = 10 * 60 * 1000;
const ADMIN_VERIFICATION_MS = 5 * 60 * 1000;
const ADMIN_CODE_ATTEMPTS = 5;
const ADMIN_CODE_REQUESTS_PER_WINDOW = 3;
const ADMIN_EMAIL = "retrorun@schwartzdev.com";
const ADMIN_PAGE_SIZE = 50;
const PLAYER_REPORT_REASONS = new Set([
  "harassment",
  "inappropriate",
  "personal-info",
  "spam",
  "other",
]);
const ISSUE_REPORT_CATEGORIES = new Set([
  "bug",
  "gameplay",
  "display",
  "account",
  "other",
]);
const RESERVED_NEW_ACCOUNT_IDENTITIES = [
  "retrorun",
  "creator",
  "founder",
  "developer",
  "administrator",
  "admin",
  "moderator",
  "official",
  "owner",
  "staff",
  "support",
  "schwartzdev",
  "gamemaker",
  "gameauthor",
  "createdby",
  "madeby",
];

export const LEADERBOARD_GAMES = {
  gridiron: "Gridiron Dash",
  soccer: "Goal Rush",
  basketball: "Hoop Hustle",
  hockey: "Rink Rush",
  waterPolo: "Splash Strike",
  surfing: "Wave Rider",
  skiing: "Slope Sprint",
  baseball: "Diamond Dash",
  lacrosse: "Crosse Clash",
  dodgeball: "Dodgeball Dash",
};
const LEADERBOARD_GAME_IDS = Object.freeze(Object.keys(LEADERBOARD_GAMES));
const LEADERBOARD_GAME_PLACEHOLDERS = LEADERBOARD_GAME_IDS.map(() => "?").join(", ");

export const SAVE_KEYS = [
  "gridiron-dash-franchise-slots",
  "pitch-dash-franchise-slots",
  "hoop-hustle-franchise-slots",
  "rink-rush-franchise-slots",
  "splash-strike-franchise-slots",
  "wave-rider-franchise-slots",
  "slope-sprint-franchise-slots",
  "diamond-dash-franchise-slots",
  "crosse-clash-franchise-slots",
  "dodgeball-dash-franchise-slots",
];

export function normalizeChatMessage(value) {
  const message = String(value || "")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!message) throw new RangeError("Write a message before sending.");
  if (message.length > MAX_CHAT_MESSAGE_LENGTH) {
    throw new RangeError(`Messages can be up to ${MAX_CHAT_MESSAGE_LENGTH} characters.`);
  }
  if (/(?:https?:\/\/|www\.|(?:^|\s)[a-z0-9-]+\.(?:com|net|org|gg|io|co)(?:[\s/:]|$))/i.test(message)) {
    throw new RangeError("Links are not allowed in the Locker Room.");
  }
  const possiblePhone = message.match(/\+?\d[\d\s().-]{5,}\d/);
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(message)
    || (possiblePhone && possiblePhone[0].replace(/\D/g, "").length >= 7)) {
    throw new RangeError("Do not share email addresses or phone numbers in the Locker Room.");
  }
  return message;
}

export function normalizeReportDetails(value, maximum = 800) {
  const details = String(value || "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, "")
    .replace(/\r\n?/g, "\n")
    .trim();
  if (details.length > maximum) throw new RangeError(`Report details can be up to ${maximum} characters.`);
  return details;
}

function base64FromBytes(bytes) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

function bytesFromBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function sha256(value) {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return base64FromBytes(new Uint8Array(digest));
}

async function secureStringEqual(actual, expected) {
  if (typeof actual !== "string" || typeof expected !== "string") return false;
  const [actualHash, expectedHash] = await Promise.all([sha256(actual), sha256(expected)]);
  const actualBytes = bytesFromBase64(actualHash);
  const expectedBytes = bytesFromBase64(expectedHash);
  let difference = actualBytes.length ^ expectedBytes.length;
  const length = Math.max(actualBytes.length, expectedBytes.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (actualBytes[index] || 0) ^ (expectedBytes[index] || 0);
  }
  return difference === 0;
}

export function normalizeUsername(value) {
  return String(value || "").trim().toLowerCase();
}

export function normalizeDisplayName(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

export function newAccountIdentityError(username, tag) {
  const identities = [username, tag].map((value) => String(value || "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ""));
  const reserved = identities.some((identity) => RESERVED_NEW_ACCOUNT_IDENTITIES.some(
    (term) => identity.includes(term)
  ));
  return reserved
    ? "Choose a different username and tag. Creator, owner, developer, admin, staff, support, official, and Retro Run identity terms are reserved."
    : "";
}

function tagError(tag) {
  if (!/^[a-z0-9_]{3,24}$/.test(tag)) {
    return "Tag must be 3-24 characters using letters, numbers, or underscores.";
  }
  return "";
}

function displayNameError(username, tag = "") {
  if (!/^[A-Za-z0-9][A-Za-z0-9 _'-]{1,23}$/.test(username)) {
    return "Username must be 2-24 characters using letters, numbers, spaces, underscores, apostrophes, or hyphens.";
  }
  if (tag && username.toLowerCase() === tag.toLowerCase()) {
    return "Your username must be different from your tag.";
  }
  return "";
}

function passwordError(password) {
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return "Password must be 8-128 characters.";
  }
  return "";
}

function passwordFromBody(body) {
  return typeof body.password === "string" ? body.password : body.passcode;
}

function accountIdentity(user) {
  const username = normalizeDisplayName(user?.display_name);
  return {
    username,
    tag: user?.tag || user?.username || "",
    profileComplete: Boolean(username),
  };
}

export async function hashPassword(password, salt = null) {
  const passwordSalt = salt || crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: passwordSalt,
      iterations: PASSWORD_ITERATIONS,
    },
    key,
    256
  );
  return {
    salt: base64FromBytes(passwordSalt),
    hash: base64FromBytes(new Uint8Array(bits)),
  };
}

export async function verifyPassword(password, salt, expectedHash) {
  const result = await hashPassword(password, bytesFromBase64(salt));
  const actual = bytesFromBase64(result.hash);
  const expected = bytesFromBase64(expectedHash);
  if (actual.length !== expected.length) return false;
  let difference = 0;
  actual.forEach((byte, index) => { difference |= byte ^ expected[index]; });
  return difference === 0;
}

function normalizeTimestamp(value) {
  const timestamp = Number(value);
  return Number.isSafeInteger(timestamp) && timestamp >= 0 ? timestamp : 0;
}

function normalizeSlotRecord(record) {
  const data = record?.data && typeof record.data === "object" && !Array.isArray(record.data)
    ? record.data
    : null;
  return {
    data,
    updatedAt: normalizeTimestamp(record?.updatedAt),
  };
}

export function normalizeSaveBundle(bundle) {
  const games = {};
  SAVE_KEYS.forEach((key) => {
    const slots = Array.isArray(bundle?.games?.[key]) ? bundle.games[key] : [];
    games[key] = Array.from(
      { length: SAVE_SLOTS_PER_GAME },
      (_, index) => normalizeSlotRecord(slots[index])
    );
  });
  return { version: 1, games };
}

export function mergeSaveBundles(firstBundle, secondBundle) {
  const first = normalizeSaveBundle(firstBundle);
  const second = normalizeSaveBundle(secondBundle);
  const games = {};
  SAVE_KEYS.forEach((key) => {
    games[key] = first.games[key].map((firstSlot, index) => {
      const secondSlot = second.games[key][index];
      if (secondSlot.updatedAt > firstSlot.updatedAt) return secondSlot;
      if (firstSlot.updatedAt > secondSlot.updatedAt) return firstSlot;
      return secondSlot.data !== null ? secondSlot : firstSlot;
    });
  });
  return { version: 1, games };
}

function boundedNumber(value, fallback, minimum, maximum) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, number)) : fallback;
}

export function calculateLeaderboardScores(metrics = {}) {
  const tries = Math.round(boundedNumber(metrics.tries, 1, 1, 99));
  const tackles = Math.min(10, Math.max(0, tries - 1));
  const tackleScore = Math.min(1000000, Math.max(0, Math.round(
    (1 - tackles / 10) * 1000000
  )));
  const speedScore = Math.min(1000000, Math.max(0, Math.round(
    boundedNumber(metrics.speed, 50, 0, 100) / 100 * 1000000
  )));
  const fanScore = Math.min(1000000, Math.max(0, Math.round(
    boundedNumber(metrics.fans, 0, 0, MAX_FANS) / MAX_FANS * 1000000
  )));

  return { tackleScore, speedScore, fanScore };
}

export function nextHourlyUpdate(timestamp = Date.now()) {
  return Math.floor(timestamp / (60 * 60 * 1000)) * 60 * 60 * 1000 + 60 * 60 * 1000;
}

export function normalizeLeaderboardSubmission(body, now = Date.now()) {
  const clientEntryId = String(body?.clientEntryId || "");
  const gameId = String(body?.gameId || "");
  const playedAt = Number(body?.playedAt);
  if (!/^[a-zA-Z0-9-]{8,80}$/.test(clientEntryId)) {
    throw new RangeError("Invalid leaderboard entry ID.");
  }
  if (!LEADERBOARD_GAMES[gameId]) throw new RangeError("Only standard arcade games can enter the leaderboard.");
  if (!Number.isSafeInteger(playedAt) || playedAt < now - 90 * 24 * 60 * 60 * 1000 || playedAt > now + 5 * 60 * 1000) {
    throw new RangeError("Invalid game date.");
  }
  const season = Math.round(boundedNumber(body?.season, 1, 1, 999));
  const week = Math.round(boundedNumber(body?.week, 1, 1, 12));
  const metrics = body?.metrics && typeof body.metrics === "object" ? body.metrics : {};
  return {
    clientEntryId,
    playedAt,
    gameId,
    gameName: LEADERBOARD_GAMES[gameId],
    season,
    week,
    metrics,
    scores: calculateLeaderboardScores(metrics),
  };
}

function jsonResponse(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

function errorResponse(message, status = 400, headers = {}) {
  return jsonResponse({ error: message }, status, headers);
}

function cookieValue(request, name) {
  const cookies = request.headers.get("Cookie") || "";
  for (const cookie of cookies.split(";")) {
    const [key, ...parts] = cookie.trim().split("=");
    if (key === name) return decodeURIComponent(parts.join("="));
  }
  return "";
}

function sessionCookie(token) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_LIFETIME_SECONDS}`;
}

function expiredSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

async function readJson(request) {
  const declaredSize = Number(request.headers.get("Content-Length") || 0);
  if (declaredSize > MAX_BODY_BYTES) throw new Error("Request is too large.");
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new Error("Request is too large.");
  try {
    return JSON.parse(text || "{}");
  } catch {
    throw new Error("Invalid JSON request.");
  }
}

function sameOriginRequest(request) {
  const origin = request.headers.get("Origin");
  return !origin || origin === new URL(request.url).origin;
}

function randomToken() {
  return base64FromBytes(crypto.getRandomValues(new Uint8Array(32)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

export class AccountStore {
  constructor(ctx, env = {}) {
    this.ctx = ctx;
    this.env = env;
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        display_name TEXT,
        password_salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sessions_user_id ON sessions(user_id);
      CREATE INDEX IF NOT EXISTS sessions_expires_at ON sessions(expires_at);
      CREATE TABLE IF NOT EXISTS saves (
        user_id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS auth_limits (
        rate_key TEXT PRIMARY KEY,
        attempts INTEGER NOT NULL,
        reset_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS leaderboard_entries (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        client_entry_id TEXT NOT NULL,
        played_at INTEGER NOT NULL,
        submitted_at INTEGER NOT NULL,
        publish_at INTEGER NOT NULL,
        published_at INTEGER,
        game_id TEXT NOT NULL,
        game_name TEXT NOT NULL,
        season INTEGER NOT NULL,
        week INTEGER NOT NULL,
        game_score INTEGER NOT NULL,
        player_score INTEGER NOT NULL,
        franchise_score INTEGER NOT NULL,
        UNIQUE(user_id, client_entry_id)
      );
      CREATE INDEX IF NOT EXISTS leaderboard_publish_at ON leaderboard_entries(publish_at);
      CREATE INDEX IF NOT EXISTS leaderboard_scores ON leaderboard_entries(game_score, player_score, franchise_score);
      CREATE TABLE IF NOT EXISTS leaderboard_meta (
        meta_key TEXT PRIMARY KEY,
        meta_value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS chat_messages_created_at ON chat_messages(created_at);
      CREATE INDEX IF NOT EXISTS chat_messages_user_created_at ON chat_messages(user_id, created_at);
      CREATE TABLE IF NOT EXISTS community_reports (
        id TEXT PRIMARY KEY,
        report_type TEXT NOT NULL,
        reporter_user_id TEXT NOT NULL,
        reporter_username TEXT NOT NULL,
        message_id TEXT,
        target_user_id TEXT,
        target_username TEXT,
        reason TEXT NOT NULL,
        details TEXT NOT NULL,
        context TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        email_status TEXT NOT NULL,
        email_error TEXT NOT NULL,
        UNIQUE(reporter_user_id, message_id)
      );
      CREATE INDEX IF NOT EXISTS community_reports_created_at ON community_reports(created_at);
      CREATE INDEX IF NOT EXISTS community_reports_target ON community_reports(target_user_id, created_at);
      CREATE TABLE IF NOT EXISTS moderation_actions (
        id TEXT PRIMARY KEY,
        report_id TEXT NOT NULL,
        moderator_user_id TEXT NOT NULL,
        action TEXT NOT NULL,
        target_user_id TEXT,
        message_id TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS moderation_actions_report
        ON moderation_actions(report_id, created_at);
      CREATE TABLE IF NOT EXISTS admin_challenges (
        id TEXT PRIMARY KEY,
        code_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        verification_hash TEXT,
        verified_at INTEGER,
        consumed_at INTEGER
      );
      CREATE TABLE IF NOT EXISTS admin_secure_sessions (
        token_hash TEXT PRIMARY KEY,
        moderator_user_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS deleted_messages (
        id TEXT PRIMARY KEY,
        channel TEXT NOT NULL,
        conversation_id TEXT,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        deleted_at INTEGER NOT NULL,
        moderator_user_id TEXT NOT NULL,
        report_id TEXT
      );
      CREATE INDEX IF NOT EXISTS deleted_messages_deleted_at ON deleted_messages(deleted_at);
      CREATE TABLE IF NOT EXISTS admin_actions (
        id TEXT PRIMARY KEY,
        action TEXT NOT NULL,
        target_user_id TEXT,
        message_id TEXT,
        channel TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS follows (
        follower_user_id TEXT NOT NULL,
        followed_user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (follower_user_id, followed_user_id)
      );
      CREATE INDEX IF NOT EXISTS follows_followed_user ON follows(followed_user_id, created_at);
      CREATE TABLE IF NOT EXISTS follow_actions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS follow_actions_user_created_at ON follow_actions(user_id, created_at);
      CREATE TABLE IF NOT EXISTS friend_conversations (
        id TEXT PRIMARY KEY,
        conversation_type TEXT NOT NULL,
        title TEXT NOT NULL,
        direct_key TEXT UNIQUE,
        created_by TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS friend_conversation_members (
        conversation_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        joined_at INTEGER NOT NULL,
        PRIMARY KEY (conversation_id, user_id)
      );
      CREATE INDEX IF NOT EXISTS friend_conversation_members_user
        ON friend_conversation_members(user_id, joined_at);
      CREATE TABLE IF NOT EXISTS friend_messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS friend_messages_conversation_created
        ON friend_messages(conversation_id, created_at);
      CREATE INDEX IF NOT EXISTS friend_messages_user_created
        ON friend_messages(user_id, created_at);
      CREATE TABLE IF NOT EXISTS _sql_schema_migrations (
        id INTEGER PRIMARY KEY,
        applied_at INTEGER NOT NULL
      );
    `);
    const userColumns = this.sql.exec("PRAGMA table_info(users)").toArray();
    if (!userColumns.some((column) => column.name === "display_name")) {
      this.sql.exec("ALTER TABLE users ADD COLUMN display_name TEXT");
    }
    if (!userColumns.some((column) => column.name === "banned_at")) {
      this.sql.exec("ALTER TABLE users ADD COLUMN banned_at INTEGER NOT NULL DEFAULT 0");
    }
    if (!userColumns.some((column) => column.name === "ban_reason")) {
      this.sql.exec("ALTER TABLE users ADD COLUMN ban_reason TEXT NOT NULL DEFAULT ''");
    }
    this.sql.exec(
      "INSERT OR IGNORE INTO _sql_schema_migrations (id, applied_at) VALUES (3, ?)",
      Date.now()
    );
    this.removeUnsupportedLeaderboardEntries();
  }

  one(query, ...bindings) {
    return this.sql.exec(query, ...bindings).toArray()[0] || null;
  }

  removeUnsupportedLeaderboardEntries() {
    this.sql.exec(
      `DELETE FROM leaderboard_entries WHERE game_id NOT IN (${LEADERBOARD_GAME_PLACEHOLDERS})`,
      ...LEADERBOARD_GAME_IDS
    );
  }

  async rateKey(request, route) {
    const address = request.headers.get("CF-Connecting-IP") || "unknown";
    return sha256(`${route}:${address}`);
  }

  async consumeAuthAttempt(request, route) {
    const rateKey = await this.rateKey(request, route);
    const now = Date.now();
    const current = this.one(
      "SELECT attempts, reset_at FROM auth_limits WHERE rate_key = ?",
      rateKey
    );
    if (!current || current.reset_at <= now) {
      this.sql.exec(
        "INSERT OR REPLACE INTO auth_limits (rate_key, attempts, reset_at) VALUES (?, 1, ?)",
        rateKey,
        now + AUTH_WINDOW_MS
      );
      return { allowed: true, rateKey };
    }
    if (current.attempts >= MAX_AUTH_ATTEMPTS) {
      return {
        allowed: false,
        retryAfter: Math.max(1, Math.ceil((current.reset_at - now) / 1000)),
      };
    }
    this.sql.exec(
      "UPDATE auth_limits SET attempts = attempts + 1 WHERE rate_key = ?",
      rateKey
    );
    return { allowed: true, rateKey };
  }

  clearAuthAttempts(rateKey) {
    if (rateKey) this.sql.exec("DELETE FROM auth_limits WHERE rate_key = ?", rateKey);
  }

  async createSession(userId) {
    const token = randomToken();
    const tokenHash = await sha256(token);
    const now = Date.now();
    this.sql.exec(
      "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
      tokenHash,
      userId,
      now,
      now + SESSION_LIFETIME_SECONDS * 1000
    );
    return token;
  }

  async currentUser(request) {
    const token = cookieValue(request, SESSION_COOKIE);
    if (!token) return null;
    const tokenHash = await sha256(token);
    const now = Date.now();
    const user = this.one(
      `SELECT users.id, users.username AS tag, users.display_name, users.banned_at,
              sessions.expires_at
       FROM sessions JOIN users ON users.id = sessions.user_id
       WHERE sessions.token_hash = ?`,
      tokenHash
    );
    if (!user || user.expires_at <= now || Number(user.banned_at) > 0) {
      this.sql.exec("DELETE FROM sessions WHERE token_hash = ?", tokenHash);
      return null;
    }
    return { id: user.id, ...accountIdentity(user), tokenHash };
  }

  requireCompleteProfile(user) {
    return user.profileComplete
      ? null
      : jsonResponse({
        error: "Add your separate username to finish updating your account.",
        profileUpdateRequired: true,
        tag: user.tag,
      }, 428);
  }

  async handleSignup(request) {
    const rate = await this.consumeAuthAttempt(request, "signup");
    if (!rate.allowed) {
      return errorResponse("Too many attempts. Try again soon.", 429, {
        "Retry-After": String(rate.retryAfter),
      });
    }
    const body = await readJson(request);
    const username = normalizeDisplayName(body.username);
    const tag = normalizeUsername(body.tag);
    const password = passwordFromBody(body);
    const usernameMessage = displayNameError(username, tag);
    const tagMessage = tagError(tag);
    const passwordMessage = passwordError(password);
    const identityMessage = newAccountIdentityError(username, tag);
    if (usernameMessage || tagMessage || passwordMessage || identityMessage) {
      return errorResponse(usernameMessage || tagMessage || passwordMessage || identityMessage);
    }
    const confirmation = typeof body.confirmPassword === "string"
      ? body.confirmPassword
      : body.confirmPasscode;
    if (password !== confirmation) return errorResponse("Passwords do not match.");
    if (this.one("SELECT id FROM users WHERE username = ?", tag)) {
      return errorResponse("That tag is already taken.", 409);
    }
    const credentials = await hashPassword(password);
    const userId = crypto.randomUUID();
    const now = Date.now();
    const legacyEmailPlaceholder = `${tag}@accounts.retrorun.invalid`;
    this.sql.exec(
      `INSERT INTO users (
         id, email, username, display_name, password_salt, password_hash, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      userId,
      legacyEmailPlaceholder,
      tag,
      username,
      credentials.salt,
      credentials.hash,
      now
    );
    const token = await this.createSession(userId);
    this.clearAuthAttempts(rate.rateKey);
    return jsonResponse(
      { authenticated: true, username, tag, profileComplete: true },
      201,
      { "Set-Cookie": sessionCookie(token) }
    );
  }

  async handleSignin(request) {
    const rate = await this.consumeAuthAttempt(request, "signin");
    if (!rate.allowed) {
      return errorResponse("Too many attempts. Try again soon.", 429, {
        "Retry-After": String(rate.retryAfter),
      });
    }
    const body = await readJson(request);
    const tag = normalizeUsername(body.tag || body.username);
    const password = passwordFromBody(body);
    const user = this.one(
      `SELECT id, username AS tag, display_name, password_salt, password_hash, banned_at FROM users
       WHERE username = ?`,
      tag
    );
    const valid = user && typeof password === "string"
      ? await verifyPassword(password, user.password_salt, user.password_hash)
      : false;
    if (!valid) return errorResponse("Incorrect tag or password.", 401);
    if (Number(user.banned_at) > 0) {
      return errorResponse("This account has been banned from Retro Run.", 403);
    }
    const token = await this.createSession(user.id);
    this.clearAuthAttempts(rate.rateKey);
    return jsonResponse(
      { authenticated: true, ...accountIdentity(user) },
      200,
      { "Set-Cookie": sessionCookie(token) }
    );
  }

  async handleProfileUpdate(request) {
    const user = await this.currentUser(request);
    if (!user) return errorResponse("Sign in to finish updating your account.", 401);
    if (user.profileComplete) return errorResponse("Your username is already set.", 409);
    const body = await readJson(request);
    const username = normalizeDisplayName(body.username);
    const message = displayNameError(username, user.tag);
    if (message) return errorResponse(message);
    this.sql.exec(
      `UPDATE users SET display_name = ?
       WHERE id = ? AND (display_name IS NULL OR trim(display_name) = '')`,
      username,
      user.id
    );
    const updated = this.one(
      "SELECT id, username AS tag, display_name FROM users WHERE id = ?",
      user.id
    );
    if (!updated?.display_name) return errorResponse("Your username could not be saved.", 409);
    return jsonResponse({ authenticated: true, ...accountIdentity(updated) });
  }

  async handleSignout(request) {
    const user = await this.currentUser(request);
    if (user) this.sql.exec("DELETE FROM sessions WHERE token_hash = ?", user.tokenHash);
    return jsonResponse(
      { authenticated: false },
      200,
      { "Set-Cookie": expiredSessionCookie() }
    );
  }

  async handleSaveRead(request) {
    const user = await this.currentUser(request);
    if (!user) return errorResponse("Sign in to use cloud saves.", 401);
    const incomplete = this.requireCompleteProfile(user);
    if (incomplete) return incomplete;
    const saved = this.one("SELECT payload, updated_at FROM saves WHERE user_id = ?", user.id);
    const saves = saved ? normalizeSaveBundle(JSON.parse(saved.payload)) : normalizeSaveBundle(null);
    return jsonResponse({ saves, updatedAt: saved?.updated_at || 0 });
  }

  async handleSaveWrite(request) {
    const user = await this.currentUser(request);
    if (!user) return errorResponse("Sign in to use cloud saves.", 401);
    const incomplete = this.requireCompleteProfile(user);
    if (incomplete) return incomplete;
    const body = await readJson(request);
    const incoming = normalizeSaveBundle(body.saves);
    const saved = this.one("SELECT payload FROM saves WHERE user_id = ?", user.id);
    const merged = mergeSaveBundles(saved ? JSON.parse(saved.payload) : null, incoming);
    const updatedAt = Date.now();
    this.sql.exec(
      `INSERT INTO saves (user_id, payload, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
      user.id,
      JSON.stringify(merged),
      updatedAt
    );
    return jsonResponse({ saves: merged, updatedAt });
  }

  async scheduleLeaderboardAlarm(timestamp) {
    if (!this.ctx.storage.getAlarm || !this.ctx.storage.setAlarm) return;
    const currentAlarm = await this.ctx.storage.getAlarm();
    if (currentAlarm === null || timestamp < currentAlarm) {
      await this.ctx.storage.setAlarm(timestamp);
    }
  }

  publishDueLeaderboardEntries(now = Date.now()) {
    this.removeUnsupportedLeaderboardEntries();
    const due = this.one(
      `SELECT COUNT(*) AS count FROM leaderboard_entries
       WHERE published_at IS NULL AND publish_at <= ?
       AND game_id IN (${LEADERBOARD_GAME_PLACEHOLDERS})`,
      now,
      ...LEADERBOARD_GAME_IDS
    );
    if (Number(due?.count) <= 0) return false;
    this.sql.exec(
      `UPDATE leaderboard_entries SET published_at = ?
       WHERE published_at IS NULL AND publish_at <= ?
       AND game_id IN (${LEADERBOARD_GAME_PLACEHOLDERS})`,
      now,
      now,
      ...LEADERBOARD_GAME_IDS
    );
    this.sql.exec(
      `INSERT INTO leaderboard_meta (meta_key, meta_value) VALUES ('last_updated_at', ?)
       ON CONFLICT(meta_key) DO UPDATE SET meta_value = excluded.meta_value`,
      String(now)
    );
    return true;
  }

  async handleLeaderboardRead(request) {
    const user = await this.currentUser(request);
    const now = Date.now();
    const nextUpdateAt = nextHourlyUpdate(now);
    this.sql.exec(
      `UPDATE leaderboard_entries SET publish_at = ?
       WHERE published_at IS NULL AND publish_at > ?`,
      nextUpdateAt,
      nextUpdateAt
    );
    this.publishDueLeaderboardEntries(now);
    const rows = this.sql.exec(
      `WITH personal_bests AS (
         SELECT *, ROW_NUMBER() OVER (
           PARTITION BY user_id, game_id
           ORDER BY (game_score + player_score + franchise_score) DESC, played_at ASC, id ASC
         ) AS personal_rank
         FROM leaderboard_entries
         WHERE published_at IS NOT NULL
         AND game_id IN (${LEADERBOARD_GAME_PLACEHOLDERS})
       )
       SELECT COALESCE(NULLIF(users.display_name, ''), personal_bests.username) AS display_name,
              COALESCE(users.username, personal_bests.username) AS tag,
              played_at, game_id, season, week,
              game_score, player_score, franchise_score
       FROM personal_bests
       LEFT JOIN users ON users.id = personal_bests.user_id
       WHERE personal_rank = 1 AND COALESCE(users.banned_at, 0) = 0
       ORDER BY (game_score + player_score + franchise_score) DESC,
                personal_bests.played_at ASC, personal_bests.id ASC
       LIMIT 25`,
      ...LEADERBOARD_GAME_IDS
    ).toArray();
    const pending = user
      ? this.one(
        `SELECT COUNT(*) AS count FROM leaderboard_entries
         WHERE user_id = ? AND published_at IS NULL
         AND game_id IN (${LEADERBOARD_GAME_PLACEHOLDERS})`,
        user.id,
        ...LEADERBOARD_GAME_IDS
      )
      : null;
    const lastUpdated = this.one(
      "SELECT meta_value FROM leaderboard_meta WHERE meta_key = 'last_updated_at'"
    );
    const pendingAny = this.one(
      `SELECT COUNT(*) AS count FROM leaderboard_entries
       WHERE published_at IS NULL AND game_id IN (${LEADERBOARD_GAME_PLACEHOLDERS})`,
      ...LEADERBOARD_GAME_IDS
    );
    if (Number(pendingAny?.count) > 0) await this.scheduleLeaderboardAlarm(nextUpdateAt);
    return jsonResponse({
      entries: rows.map((row) => ({
        username: row.display_name,
        tag: row.tag,
        playedAt: Number(row.played_at),
        gameName: LEADERBOARD_GAMES[row.game_id],
        season: Number(row.season),
        week: Number(row.week),
        tackleScore: Number(row.game_score),
        speedScore: Number(row.player_score),
        fanScore: Number(row.franchise_score),
      })),
      pendingCount: Number(pending?.count) || 0,
      nextUpdateAt,
      lastUpdatedAt: Number(lastUpdated?.meta_value) || 0,
    });
  }

  async handleLeaderboardWrite(request) {
    const user = await this.currentUser(request);
    if (!user) return errorResponse("Sign in to enter the leaderboard.", 401);
    const incomplete = this.requireCompleteProfile(user);
    if (incomplete) return incomplete;
    const now = Date.now();
    const recent = this.one(
      "SELECT COUNT(*) AS count FROM leaderboard_entries WHERE user_id = ? AND submitted_at >= ?",
      user.id,
      now - 24 * 60 * 60 * 1000
    );
    if (Number(recent?.count) >= MAX_LEADERBOARD_SUBMISSIONS_PER_DAY) {
      return errorResponse("Leaderboard entry limit reached. Try again tomorrow.", 429);
    }
    const submission = normalizeLeaderboardSubmission(await readJson(request), now);
    const publishAt = nextHourlyUpdate(now);
    this.sql.exec(
      `INSERT OR IGNORE INTO leaderboard_entries (
         id, user_id, username, client_entry_id, played_at, submitted_at, publish_at,
         game_id, game_name, season, week, game_score, player_score, franchise_score
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      crypto.randomUUID(),
      user.id,
      user.username,
      submission.clientEntryId,
      submission.playedAt,
      now,
      publishAt,
      submission.gameId,
      submission.gameName,
      submission.season,
      submission.week,
      submission.scores.tackleScore,
      submission.scores.speedScore,
      submission.scores.fanScore
    );
    await this.scheduleLeaderboardAlarm(publishAt);
    return jsonResponse({
      accepted: true,
      scores: submission.scores,
      publishAt,
    }, 202);
  }

  recentUserCount(table, userId, since) {
    const userColumn = table === "community_reports" ? "reporter_user_id" : "user_id";
    return Number(this.one(
      `SELECT COUNT(*) AS count FROM ${table} WHERE ${userColumn} = ? AND created_at >= ?`,
      userId,
      since
    )?.count) || 0;
  }

  recentMessageCount(userId, since) {
    return Number(this.one(
      `SELECT (
         (SELECT COUNT(*) FROM chat_messages WHERE user_id = ? AND created_at >= ?)
         + (SELECT COUNT(*) FROM friend_messages WHERE user_id = ? AND created_at >= ?)
       ) AS count`,
      userId,
      since,
      userId,
      since
    )?.count) || 0;
  }

  relationship(userId, targetUserId) {
    const following = Boolean(this.one(
      "SELECT 1 AS found FROM follows WHERE follower_user_id = ? AND followed_user_id = ?",
      userId,
      targetUserId
    ));
    const followsYou = Boolean(this.one(
      "SELECT 1 AS found FROM follows WHERE follower_user_id = ? AND followed_user_id = ?",
      targetUserId,
      userId
    ));
    return { following, followsYou, friend: following && followsYou };
  }

  consumeFollowChange(userId, now) {
    this.sql.exec("DELETE FROM follow_actions WHERE created_at < ?", now - 24 * 60 * 60 * 1000);
    const recent = this.one(
      "SELECT COUNT(*) AS count FROM follow_actions WHERE user_id = ? AND created_at >= ?",
      userId,
      now - 24 * 60 * 60 * 1000
    );
    if (Number(recent?.count) >= MAX_FOLLOW_CHANGES_PER_DAY) return false;
    this.sql.exec(
      "INSERT INTO follow_actions (id, user_id, created_at) VALUES (?, ?, ?)",
      crypto.randomUUID(),
      userId,
      now
    );
    return true;
  }

  async handleSocialRead(request) {
    const user = await this.currentUser(request);
    if (!user) return errorResponse("Sign in to view friends and followers.", 401);
    const incomplete = this.requireCompleteProfile(user);
    if (incomplete) return incomplete;
    const following = this.sql.exec(
      `SELECT users.username AS tag, users.display_name, follows.created_at,
              EXISTS(
                SELECT 1 FROM follows AS reverse_follow
                WHERE reverse_follow.follower_user_id = follows.followed_user_id
                AND reverse_follow.followed_user_id = follows.follower_user_id
              ) AS follows_you
       FROM follows JOIN users ON users.id = follows.followed_user_id
       WHERE follows.follower_user_id = ? AND users.banned_at = 0
       ORDER BY users.display_name COLLATE NOCASE ASC, users.username COLLATE NOCASE ASC
       LIMIT ?`,
      user.id,
      MAX_FOLLOWS
    ).toArray().map((entry) => ({
      username: entry.display_name || entry.tag,
      tag: entry.tag,
      followedAt: Number(entry.created_at),
      followsYou: Boolean(entry.follows_you),
      friend: Boolean(entry.follows_you),
    }));
    const followers = this.sql.exec(
      `SELECT users.username AS tag, users.display_name, follows.created_at,
              EXISTS(
                SELECT 1 FROM follows AS reverse_follow
                WHERE reverse_follow.follower_user_id = follows.followed_user_id
                AND reverse_follow.followed_user_id = follows.follower_user_id
              ) AS following
       FROM follows JOIN users ON users.id = follows.follower_user_id
       WHERE follows.followed_user_id = ? AND users.banned_at = 0
       ORDER BY users.display_name COLLATE NOCASE ASC, users.username COLLATE NOCASE ASC
       LIMIT ?`,
      user.id,
      MAX_FOLLOWS
    ).toArray().map((entry) => ({
      username: entry.display_name || entry.tag,
      tag: entry.tag,
      followedAt: Number(entry.created_at),
      following: Boolean(entry.following),
      friend: Boolean(entry.following),
    }));
    return jsonResponse({
      username: user.username,
      tag: user.tag,
      friends: following.filter((entry) => entry.friend),
      following,
      followers,
      maximumFollowing: MAX_FOLLOWS,
    });
  }

  async handlePlayerSearch(request, url) {
    const user = await this.currentUser(request);
    if (!user) return errorResponse("Sign in to search for players.", 401);
    const incomplete = this.requireCompleteProfile(user);
    if (incomplete) return incomplete;
    const query = normalizeUsername(url.searchParams.get("q"));
    if (!query) return jsonResponse({ query: "", players: [] });
    if (!/^[a-z0-9_]{1,24}$/.test(query)) {
      return errorResponse("Search tags using letters, numbers, or underscores.");
    }
    const escapedQuery = query.replace(/[\\%_]/g, "\\$&");
    const containsPattern = `%${escapedQuery}%`;
    const prefixPattern = `${escapedQuery}%`;
    const players = this.sql.exec(
      `SELECT users.username AS tag, users.display_name,
              EXISTS(
                SELECT 1 FROM follows
                WHERE follower_user_id = ? AND followed_user_id = users.id
              ) AS following,
              EXISTS(
                SELECT 1 FROM follows
                WHERE follower_user_id = users.id AND followed_user_id = ?
              ) AS follows_you
       FROM users
       WHERE users.id <> ?
       AND users.banned_at = 0
       AND users.username LIKE ? ESCAPE '\\'
       ORDER BY CASE
         WHEN users.username = ? THEN 0
         WHEN users.username LIKE ? ESCAPE '\\' THEN 1
         ELSE 2
       END,
       length(users.username) ASC,
       users.username COLLATE NOCASE ASC
       LIMIT ?`,
      user.id,
      user.id,
      user.id,
      containsPattern,
      query,
      prefixPattern,
      MAX_PLAYER_SEARCH_RESULTS
    ).toArray().map((entry) => ({
      username: entry.display_name || entry.tag,
      tag: entry.tag,
      following: Boolean(entry.following),
      followsYou: Boolean(entry.follows_you),
      friend: Boolean(entry.following) && Boolean(entry.follows_you),
    }));
    return jsonResponse({ query, players, maximumResults: MAX_PLAYER_SEARCH_RESULTS });
  }

  async handleFollowWrite(request, shouldFollow) {
    const user = await this.currentUser(request);
    if (!user) return errorResponse("Sign in to follow players.", 401);
    const incomplete = this.requireCompleteProfile(user);
    if (incomplete) return incomplete;
    const body = await readJson(request);
    const tag = normalizeUsername(body.tag || body.username);
    const target = this.one(
      "SELECT id, username AS tag, display_name FROM users WHERE username = ? AND banned_at = 0",
      tag
    );
    if (!target) return errorResponse("That player was not found.", 404);
    if (target.id === user.id) return errorResponse("You cannot follow yourself.");
    const current = this.relationship(user.id, target.id);
    if (current.following === shouldFollow) {
      return jsonResponse({
        username: target.display_name || target.tag,
        tag: target.tag,
        ...current,
      });
    }
    if (shouldFollow) {
      const count = this.one(
        "SELECT COUNT(*) AS count FROM follows WHERE follower_user_id = ?",
        user.id
      );
      if (Number(count?.count) >= MAX_FOLLOWS) {
        return errorResponse(`You can follow up to ${MAX_FOLLOWS} players.`, 409);
      }
    }
    const now = Date.now();
    if (!this.consumeFollowChange(user.id, now)) {
      return errorResponse("Daily follow-change limit reached. Try again tomorrow.", 429);
    }
    if (shouldFollow) {
      this.sql.exec(
        "INSERT INTO follows (follower_user_id, followed_user_id, created_at) VALUES (?, ?, ?)",
        user.id,
        target.id,
        now
      );
    } else {
      this.sql.exec(
        "DELETE FROM follows WHERE follower_user_id = ? AND followed_user_id = ?",
        user.id,
        target.id
      );
    }
    return jsonResponse({
      username: target.display_name || target.tag,
      tag: target.tag,
      ...this.relationship(user.id, target.id),
    }, shouldFollow ? 201 : 200);
  }

  async handleChatRead(request) {
    const user = await this.currentUser(request);
    if (!user) return errorResponse("Sign in to open the Locker Room.", 401);
    const incomplete = this.requireCompleteProfile(user);
    if (incomplete) return incomplete;
    const messages = this.sql.exec(
      `SELECT messages.id, messages.user_id,
              CASE WHEN messages.user_id = '${ADMIN_CHAT_USER_ID}' THEN '${ADMIN_CHAT_NAME}'
                ELSE COALESCE(NULLIF(users.display_name, ''), messages.username) END AS display_name,
              COALESCE(users.username, messages.username) AS tag,
              messages.body, messages.created_at,
              EXISTS(
                SELECT 1 FROM follows
                WHERE follower_user_id = ? AND followed_user_id = messages.user_id
              ) AS following,
              EXISTS(
                SELECT 1 FROM follows
                WHERE follower_user_id = messages.user_id AND followed_user_id = ?
              ) AS follows_you
       FROM chat_messages AS messages
       LEFT JOIN users ON users.id = messages.user_id
       WHERE COALESCE(users.banned_at, 0) = 0
       ORDER BY messages.created_at DESC, messages.id DESC
       LIMIT ?`,
      user.id,
      user.id,
      CHAT_HISTORY_LIMIT
    ).toArray().reverse();
    return jsonResponse({
      messages: messages.map((message) => ({
        id: message.id,
        username: message.display_name,
        tag: message.tag,
        body: message.body,
        createdAt: Number(message.created_at),
        mine: message.user_id === user.id,
        following: Boolean(message.following),
        followsYou: Boolean(message.follows_you),
        friend: Boolean(message.following) && Boolean(message.follows_you),
        official: message.user_id === ADMIN_CHAT_USER_ID,
      })),
      username: user.username,
      tag: user.tag,
      maximumLength: MAX_CHAT_MESSAGE_LENGTH,
    });
  }

  async handleChatWrite(request) {
    const user = await this.currentUser(request);
    if (!user) return errorResponse("Sign in to send Locker Room messages.", 401);
    const incomplete = this.requireCompleteProfile(user);
    if (incomplete) return incomplete;
    const now = Date.now();
    if (this.recentMessageCount(user.id, now - 60_000) >= MAX_CHAT_MESSAGES_PER_MINUTE) {
      return errorResponse("You're sending messages too quickly. Wait a minute and try again.", 429);
    }
    if (this.recentMessageCount(user.id, now - 24 * 60 * 60 * 1000) >= MAX_CHAT_MESSAGES_PER_DAY) {
      return errorResponse("Daily Locker Room message limit reached. Try again tomorrow.", 429);
    }
    const body = await readJson(request);
    const message = normalizeChatMessage(body.message);
    const id = crypto.randomUUID();
    this.sql.exec(
      "INSERT INTO chat_messages (id, user_id, username, body, created_at) VALUES (?, ?, ?, ?, ?)",
      id,
      user.id,
      user.username,
      message,
      now
    );
    this.sql.exec(
      `DELETE FROM chat_messages
       WHERE created_at < ?
       AND id NOT IN (SELECT message_id FROM community_reports WHERE message_id IS NOT NULL)`,
      now - CHAT_RETENTION_MS
    );
    return jsonResponse({
      message: {
        id,
        username: user.username,
        tag: user.tag,
        body: message,
        createdAt: now,
        mine: true,
      },
    }, 201);
  }

  friendConversation(userId, conversationId) {
    const conversation = this.one(
      `SELECT conversations.id, conversations.conversation_type, conversations.title,
              conversations.created_at
       FROM friend_conversations AS conversations
       JOIN friend_conversation_members AS membership
         ON membership.conversation_id = conversations.id
       WHERE conversations.id = ? AND membership.user_id = ?`,
      conversationId,
      userId
    );
    if (!conversation) return null;
    const members = this.sql.exec(
      `SELECT users.username
       FROM friend_conversation_members AS membership
       JOIN users ON users.id = membership.user_id
       WHERE membership.conversation_id = ? AND users.banned_at = 0
       ORDER BY users.username COLLATE NOCASE ASC`,
      conversationId
    ).toArray().map((entry) => entry.username);
    if (this.one(
      "SELECT 1 AS present FROM friend_conversation_members WHERE conversation_id = ? AND user_id = ?",
      conversationId, ADMIN_CHAT_USER_ID
    )) members.push(ADMIN_CHAT_TAG);
    return {
      id: conversation.id,
      type: conversation.conversation_type,
      title: conversation.title,
      members,
      createdAt: Number(conversation.created_at),
    };
  }

  async handleFriendConversationsRead(request) {
    const user = await this.currentUser(request);
    if (!user) return errorResponse("Sign in to open friend messages.", 401);
    const incomplete = this.requireCompleteProfile(user);
    if (incomplete) return incomplete;
    const conversations = this.sql.exec(
      `SELECT conversations.id
       FROM friend_conversations AS conversations
       JOIN friend_conversation_members AS membership
         ON membership.conversation_id = conversations.id
       WHERE membership.user_id = ?
       ORDER BY COALESCE(
         (SELECT MAX(created_at) FROM friend_messages WHERE conversation_id = conversations.id),
         conversations.created_at
       ) DESC
       LIMIT ?`,
      user.id,
      MAX_FRIEND_CONVERSATIONS
    ).toArray().map((entry) => this.friendConversation(user.id, entry.id));
    return jsonResponse({ conversations, maximumMembers: MAX_FRIEND_CHAT_MEMBERS });
  }

  async handleFriendConversationCreate(request) {
    const user = await this.currentUser(request);
    if (!user) return errorResponse("Sign in to message friends.", 401);
    const incomplete = this.requireCompleteProfile(user);
    if (incomplete) return incomplete;
    const body = await readJson(request);
    const tags = [...new Set(
      (Array.isArray(body.tags) ? body.tags : Array.isArray(body.usernames) ? body.usernames : [])
        .map(normalizeUsername)
        .filter(Boolean)
    )];
    if (tags.length < 1) return errorResponse("Choose at least one friend.");
    if (tags.length > MAX_FRIEND_CHAT_MEMBERS - 1) {
      return errorResponse(`Friend chats can include up to ${MAX_FRIEND_CHAT_MEMBERS} people.`, 409);
    }
    if (tags.includes(user.tag)) return errorResponse("You are already included in the chat.");
    const placeholders = tags.map(() => "?").join(", ");
    const targets = this.sql.exec(
      `SELECT id, username FROM users
       WHERE banned_at = 0 AND username IN (${placeholders})`,
      ...tags
    ).toArray();
    if (targets.length !== tags.length) return errorResponse("One or more players were not found.", 404);
    const targetByUsername = new Map(targets.map((target) => [target.username, target]));
    const orderedTargets = tags.map((tag) => targetByUsername.get(tag));
    if (orderedTargets.some((target) => !this.relationship(user.id, target.id).friend)) {
      return errorResponse("You can only start chats with mutual friends.", 403);
    }

    const directKey = orderedTargets.length === 1
      ? [user.id, orderedTargets[0].id].sort().join(":")
      : null;
    if (directKey) {
      const existing = this.one("SELECT id FROM friend_conversations WHERE direct_key = ?", directKey);
      if (existing) return jsonResponse({ conversation: this.friendConversation(user.id, existing.id) });
    }

    const now = Date.now();
    const conversationId = crypto.randomUUID();
    const title = orderedTargets.length === 1
      ? `@${orderedTargets[0].username}`
      : orderedTargets.map((target) => `@${target.username}`).join(", ").slice(0, 160);
    this.sql.exec(
      `INSERT INTO friend_conversations (
         id, conversation_type, title, direct_key, created_by, created_at
       ) VALUES (?, ?, ?, ?, ?, ?)`,
      conversationId,
      orderedTargets.length === 1 ? "direct" : "group",
      title,
      directKey,
      user.id,
      now
    );
    [user, ...orderedTargets].forEach((member) => {
      this.sql.exec(
        `INSERT INTO friend_conversation_members (conversation_id, user_id, joined_at)
         VALUES (?, ?, ?)`,
        conversationId,
        member.id,
        now
      );
    });
    return jsonResponse({ conversation: this.friendConversation(user.id, conversationId) }, 201);
  }

  async handleFriendMessagesRead(request, url) {
    const user = await this.currentUser(request);
    if (!user) return errorResponse("Sign in to read friend messages.", 401);
    const incomplete = this.requireCompleteProfile(user);
    if (incomplete) return incomplete;
    const conversationId = String(url.searchParams.get("conversationId") || "");
    const conversation = this.friendConversation(user.id, conversationId);
    if (!conversation) return errorResponse("That friend chat was not found.", 404);
    const messages = this.sql.exec(
      `SELECT messages.id, messages.user_id,
              CASE WHEN messages.user_id = '${ADMIN_CHAT_USER_ID}' THEN '${ADMIN_CHAT_NAME}'
                ELSE COALESCE(NULLIF(users.display_name, ''), messages.username) END AS display_name,
              COALESCE(users.username, messages.username) AS tag,
              messages.body, messages.created_at
       FROM friend_messages AS messages
       LEFT JOIN users ON users.id = messages.user_id
       WHERE messages.conversation_id = ? AND COALESCE(users.banned_at, 0) = 0
       ORDER BY messages.created_at DESC, messages.id DESC
       LIMIT ?`,
      conversationId,
      CHAT_HISTORY_LIMIT
    ).toArray().reverse().map((message) => ({
      id: message.id,
      username: message.display_name,
      tag: message.tag,
      body: message.body,
      createdAt: Number(message.created_at),
      mine: message.user_id === user.id,
      official: message.user_id === ADMIN_CHAT_USER_ID,
    }));
    return jsonResponse({ conversation, messages, maximumLength: MAX_CHAT_MESSAGE_LENGTH });
  }

  async handleFriendMessageWrite(request) {
    const user = await this.currentUser(request);
    if (!user) return errorResponse("Sign in to message friends.", 401);
    const incomplete = this.requireCompleteProfile(user);
    if (incomplete) return incomplete;
    const now = Date.now();
    if (this.recentMessageCount(user.id, now - 60_000) >= MAX_CHAT_MESSAGES_PER_MINUTE) {
      return errorResponse("You're sending messages too quickly. Wait a minute and try again.", 429);
    }
    if (this.recentMessageCount(user.id, now - 24 * 60 * 60 * 1000) >= MAX_CHAT_MESSAGES_PER_DAY) {
      return errorResponse("Daily Locker Room message limit reached. Try again tomorrow.", 429);
    }
    const body = await readJson(request);
    const conversationId = String(body.conversationId || "");
    if (!this.friendConversation(user.id, conversationId)) {
      return errorResponse("That friend chat was not found.", 404);
    }
    const message = normalizeChatMessage(body.message);
    const id = crypto.randomUUID();
    this.sql.exec(
      `INSERT INTO friend_messages (id, conversation_id, user_id, username, body, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      id,
      conversationId,
      user.id,
      user.username,
      message,
      now
    );
    this.sql.exec(
      `DELETE FROM friend_messages
       WHERE created_at < ?
       AND id NOT IN (SELECT message_id FROM community_reports WHERE message_id IS NOT NULL)`,
      now - CHAT_RETENTION_MS
    );
    return jsonResponse({
      message: {
        id,
        username: user.username,
        tag: user.tag,
        body: message,
        createdAt: now,
        mine: true,
      },
    }, 201);
  }

  async sendReportEmail(binding, recipient, subject, text, senderName = "Retro Run Reports") {
    if (!binding?.send) return { sent: false, error: "Email binding is not configured." };
    try {
      await binding.send({
        to: recipient,
        from: { email: "noreply@retrorun.win", name: senderName },
        subject,
        text,
      });
      return { sent: true, error: "" };
    } catch (error) {
      console.error("Retro Run email failed", {
        recipient,
        code: error?.code || "unknown",
        message: error instanceof Error ? error.message : "Unknown email error",
      });
      return {
        sent: false,
        error: error instanceof Error ? error.message.slice(0, 300) : "Unknown email error",
      };
    }
  }

  async reserveReport(user, report) {
    const now = Date.now();
    if (this.recentUserCount("community_reports", user.id, now - 24 * 60 * 60 * 1000) >= MAX_REPORTS_PER_DAY) {
      return { response: errorResponse("Daily report limit reached. Try again tomorrow.", 429) };
    }
    const reportId = crypto.randomUUID();
    this.sql.exec(
      `INSERT INTO community_reports (
         id, report_type, reporter_user_id, reporter_username, message_id,
         target_user_id, target_username, reason, details, context, created_at,
         email_status, email_error
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '')`,
      reportId,
      report.type,
      user.id,
      user.username,
      report.messageId || null,
      report.targetUserId || null,
      report.targetUsername || null,
      report.reason,
      report.details,
      JSON.stringify(report.context || {}),
      now
    );
    return { reportId, now };
  }

  finishReportEmail(reportId, delivery) {
    this.sql.exec(
      "UPDATE community_reports SET email_status = ?, email_error = ? WHERE id = ?",
      delivery.sent ? "sent" : "stored",
      delivery.error,
      reportId
    );
  }

  moderationReport(reportId) {
    const report = this.one(
      `SELECT reports.id, reports.report_type, reports.reporter_username,
              reports.message_id, reports.target_user_id, reports.target_username,
              reports.reason, reports.details, reports.context, reports.created_at,
              CASE WHEN reports.target_user_id = '${ADMIN_CHAT_USER_ID}' THEN '${ADMIN_CHAT_TAG}'
                ELSE COALESCE(targets.username, '') END AS target_tag,
              CASE WHEN reports.target_user_id = '${ADMIN_CHAT_USER_ID}' THEN '${ADMIN_CHAT_NAME}'
                ELSE COALESCE(targets.display_name, reports.target_username, '') END AS target_display_name,
              COALESCE(targets.banned_at, 0) AS target_banned_at
       FROM community_reports AS reports
       LEFT JOIN users AS targets ON targets.id = reports.target_user_id
       WHERE reports.id = ?`,
      reportId
    );
    if (!report) return null;
    let context = {};
    try {
      context = JSON.parse(report.context || "{}");
    } catch {
      context = {};
    }
    const actions = this.sql.exec(
      `SELECT action, created_at FROM moderation_actions
       WHERE report_id = ? ORDER BY created_at ASC, id ASC`,
      reportId
    ).toArray().map((action) => ({
      action: action.action,
      createdAt: Number(action.created_at),
    }));
    return {
      id: report.id,
      type: report.report_type,
      reporter: report.reporter_username,
      target: report.target_user_id ? {
        tag: report.target_tag,
        username: report.target_display_name,
        banned: Number(report.target_banned_at) > 0,
      } : null,
      reason: report.reason,
      details: report.details,
      context,
      createdAt: Number(report.created_at),
      actions,
      canBan: Boolean(report.target_user_id) && report.target_user_id !== ADMIN_CHAT_USER_ID && Number(report.target_banned_at) === 0,
      canRemove: Boolean(report.message_id) && !actions.some((action) => action.action === "remove-message"),
    };
  }

  async authenticateModerator(request, body) {
    const rate = await this.consumeAuthAttempt(request, "moderation");
    if (!rate.allowed) {
      return {
        response: errorResponse("Too many attempts. Return to Retro Run and try again later.", 429, {
          "Retry-After": String(rate.retryAfter),
        }),
      };
    }
    const adminTag = normalizeUsername(this.env.MODERATION_ADMIN_TAG || "creator");
    const moderator = this.one(
      `SELECT id, username AS tag, password_salt, password_hash, banned_at
       FROM users WHERE username = ?`,
      adminTag
    );
    const password = passwordFromBody(body);
    const configuredPassword = typeof this.env.MODERATION_PASSWORD === "string"
      ? this.env.MODERATION_PASSWORD
      : "";
    const valid = configuredPassword
      ? await secureStringEqual(password, configuredPassword)
      : moderator && Number(moderator.banned_at) === 0 && typeof password === "string"
        ? await verifyPassword(password, moderator.password_salt, moderator.password_hash)
        : false;
    if (!valid) return { response: errorResponse("Incorrect moderation password.", 401) };
    this.clearAuthAttempts(rate.rateKey);
    return { moderator: moderator || { id: "moderation-admin", tag: adminTag } };
  }

  async handleAdminCodeRequest(request) {
    await readJson(request);
    const blocked = (seconds) => {
      const retryAfter = Math.max(1, seconds);
      const minutes = Math.ceil(retryAfter / 60);
      return errorResponse(`Too many codes requested. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`, 429, {
        "Retry-After": String(retryAfter),
      });
    };
    const attempt = await this.consumeAuthAttempt(request, "moderation-code-attempt-v2");
    if (!attempt.allowed) return blocked(attempt.retryAfter);
    const rate = await this.consumeAuthAttempt(request, "moderation-code-delivery-v2");
    if (!rate.allowed) return blocked(rate.retryAfter);
    const refund = () => this.sql.exec(
      "UPDATE auth_limits SET attempts = MAX(0, attempts - 1) WHERE rate_key = ?",
      rate.rateKey
    );
    const requests = this.one("SELECT attempts, reset_at FROM auth_limits WHERE rate_key = ?", rate.rateKey);
    if (Number(requests?.attempts) > ADMIN_CODE_REQUESTS_PER_WINDOW) {
      refund();
      return blocked(Math.ceil((requests.reset_at - Date.now()) / 1000));
    }
    if (!this.env.ADMIN_ACCESS_EMAIL?.send) {
      refund();
      return errorResponse("Admin email is unavailable. Contact the site owner.", 503);
    }
    const now = Date.now();
    const challengeId = crypto.randomUUID();
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 100_000_000).padStart(8, "0");
    this.sql.exec("DELETE FROM admin_challenges WHERE expires_at < ?", now - 24 * 60 * 60 * 1000);
    this.sql.exec(
      `INSERT INTO admin_challenges (id, code_hash, created_at, expires_at, attempts)
       VALUES (?, ?, ?, ?, 0)`,
      challengeId, await sha256(`${challengeId}:${code}`), now, now + ADMIN_CODE_MS
    );
    const requestTime = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      fractionalSecondDigits: 3,
      hour12: true,
      timeZoneName: "short",
    }).format(now);
    const delivery = await this.sendReportEmail(
      this.env.ADMIN_ACCESS_EMAIL,
      ADMIN_EMAIL,
      `admin access code request [${requestTime}]`,
      `Your Retro Run admin sign-in code is ${code}. It expires in 10 minutes. If you did not request this, ignore this message.`,
      "Retro Run Admin"
    );
    if (!delivery.sent) {
      this.sql.exec("DELETE FROM admin_challenges WHERE id = ?", challengeId);
      refund();
      return errorResponse("Could not send the admin code. Try again later.", 503);
    }
    return jsonResponse({ challengeId, expiresAt: now + ADMIN_CODE_MS });
  }

  async handleAdminCodeVerify(request) {
    const body = await readJson(request);
    const challengeId = String(body.challengeId || "");
    const code = String(body.code || "").trim();
    if (!/^[a-f0-9-]{36}$/i.test(challengeId) || !/^\d{8}$/.test(code)) {
      return errorResponse("Enter the eight-digit code from your email.");
    }
    const rate = await this.consumeAuthAttempt(request, "moderation-code-verify");
    if (!rate.allowed) return errorResponse("Too many attempts. Try again later.", 429);
    const challenge = this.one("SELECT * FROM admin_challenges WHERE id = ?", challengeId);
    const now = Date.now();
    if (!challenge || challenge.expires_at <= now || challenge.consumed_at || challenge.verified_at
      || challenge.attempts >= ADMIN_CODE_ATTEMPTS) {
      return errorResponse("Code expired or unavailable. Request a new code.", 401);
    }
    this.sql.exec("UPDATE admin_challenges SET attempts = attempts + 1 WHERE id = ?", challengeId);
    if (!await secureStringEqual(await sha256(`${challengeId}:${code}`), challenge.code_hash)) {
      return errorResponse("Incorrect code. Check the email and try again.", 401);
    }
    const verificationToken = randomToken();
    this.sql.exec(
      "UPDATE admin_challenges SET verification_hash = ?, verified_at = ? WHERE id = ?",
      await sha256(verificationToken), now, challengeId
    );
    return jsonResponse({ challengeId, verificationToken, expiresAt: now + ADMIN_VERIFICATION_MS });
  }

  async handleAdminSession(request) {
    const body = await readJson(request);
    const challengeId = String(body.challengeId || "");
    const verificationToken = String(body.verificationToken || "");
    if (!/^[a-f0-9-]{36}$/i.test(challengeId) || !/^[A-Za-z0-9_-]{40,60}$/.test(verificationToken)) {
      return errorResponse("Verify your email before entering the admin password.", 403);
    }
    const challenge = this.one("SELECT * FROM admin_challenges WHERE id = ?", challengeId);
    const now = Date.now();
    if (!challenge || !challenge.verified_at || challenge.consumed_at || challenge.expires_at <= now
      || challenge.verified_at + ADMIN_VERIFICATION_MS <= now
      || !await secureStringEqual(await sha256(verificationToken), challenge.verification_hash)) {
      return errorResponse("Email verification expired. Request a new code.", 403);
    }
    // A password attempt consumes the email proof, even if the password is wrong.
    const claimed = this.sql.exec(
      "UPDATE admin_challenges SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL RETURNING id",
      now, challengeId
    ).toArray();
    if (!claimed.length) return errorResponse("Email verification was already used.", 403);
    const authentication = await this.authenticateModerator(request, body);
    if (authentication.response) return authentication.response;
    const token = randomToken();
    const expiresAt = Date.now() + ADMIN_SESSION_MS;
    this.sql.exec("DELETE FROM admin_secure_sessions WHERE expires_at <= ?", Date.now());
    this.sql.exec(
      "INSERT INTO admin_secure_sessions (token_hash, moderator_user_id, expires_at) VALUES (?, ?, ?)",
      await sha256(token), authentication.moderator.id, expiresAt
    );
    return jsonResponse({ token, expiresAt });
  }

  async requireAdminSession(body) {
    const token = typeof body.token === "string" ? body.token : "";
    if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) {
      return { response: errorResponse("Sign in to admin first.", 403) };
    }
    const session = this.one(
      "SELECT moderator_user_id, expires_at FROM admin_secure_sessions WHERE token_hash = ?",
      await sha256(token)
    );
    if (!session || Number(session.expires_at) <= Date.now()) {
      return { response: errorResponse("Admin session expired. Sign in again.", 403) };
    }
    return { moderatorId: session.moderator_user_id };
  }

  async handleAdminSessionRevoke(request) {
    const body = await readJson(request);
    const access = await this.requireAdminSession(body);
    if (access.response) return access.response;
    this.sql.exec("DELETE FROM admin_secure_sessions WHERE token_hash = ?", await sha256(body.token));
    return jsonResponse({ signedOut: true });
  }

  async handleAdminMessages(request) {
    const body = await readJson(request);
    const access = await this.requireAdminSession(body);
    if (access.response) return access.response;
    const channel = String(body.channel || "all");
    const status = String(body.status || "live");
    const offset = Number(body.offset || 0);
    if (!["all", "public", "direct", "group"].includes(channel)
      || !["live", "deleted"].includes(status)
      || !Number.isSafeInteger(offset) || offset < 0) return errorResponse("Invalid message filter.");
    const source = status === "deleted"
      ? `SELECT messages.id, messages.channel, messages.conversation_id, messages.user_id,
                messages.username, messages.body, messages.created_at, messages.deleted_at
         FROM deleted_messages AS messages`
      : `SELECT messages.id, 'public' AS channel, NULL AS conversation_id, messages.user_id,
                messages.username, messages.body, messages.created_at, NULL AS deleted_at
         FROM chat_messages AS messages
         UNION ALL
         SELECT messages.id, conversations.conversation_type AS channel,
                messages.conversation_id, messages.user_id, messages.username,
                messages.body, messages.created_at, NULL AS deleted_at
         FROM friend_messages AS messages
         JOIN friend_conversations AS conversations ON conversations.id = messages.conversation_id`;
    const filtered = `SELECT source.*, CASE WHEN source.user_id = '${ADMIN_CHAT_USER_ID}' THEN '${ADMIN_CHAT_NAME}'
                              ELSE COALESCE(NULLIF(users.display_name, ''), source.username) END AS display_name,
                            COALESCE(users.username, source.username) AS tag,
                            conversations.title AS conversation_title
                     FROM (${source}) AS source
                     LEFT JOIN users ON users.id = source.user_id
                     LEFT JOIN friend_conversations AS conversations ON conversations.id = source.conversation_id
                     WHERE (? = 'all' OR source.channel = ?)`;
    const count = Number(this.one(`SELECT COUNT(*) AS count FROM (${filtered})`, channel, channel)?.count) || 0;
    const rows = this.sql.exec(
      `SELECT * FROM (${filtered}) ORDER BY ${status === "deleted" ? "deleted_at" : "created_at"} DESC, id DESC LIMIT ? OFFSET ?`,
      channel,
      channel,
      ADMIN_PAGE_SIZE,
      offset
    ).toArray();
    return jsonResponse({ messages: rows.map((row) => ({
      id: row.id,
      channel: row.channel,
      conversation: row.conversation_title || "",
      username: row.display_name,
      tag: row.tag,
      body: row.body,
      createdAt: Number(row.created_at),
      deletedAt: row.deleted_at === null ? null : Number(row.deleted_at),
    })), total: count, offset, pageSize: ADMIN_PAGE_SIZE });
  }

  async handleAdminAccounts(request) {
    const body = await readJson(request);
    const access = await this.requireAdminSession(body);
    if (access.response) return access.response;
    const query = String(body.query || "").trim().slice(0, 80);
    const status = String(body.status || "all");
    const sort = String(body.sort || "joined");
    const offset = Number(body.offset || 0);
    const orderBy = {
      joined: "created_at DESC",
      active: "last_active DESC",
      games: "games_count DESC",
      posts: "posts_count DESC",
      reports: "reports_received DESC",
    }[sort];
    if (!Number.isSafeInteger(offset) || offset < 0 || !["all", "active", "banned"].includes(status) || !orderBy) {
      return errorResponse("Invalid account filter.");
    }
    const where = `(instr(lower(username), lower(?)) > 0 OR instr(lower(COALESCE(display_name, '')), lower(?)) > 0)
      AND (? = 'all' OR (? = 'banned' AND banned_at > 0) OR (? = 'active' AND banned_at = 0))`;
    const total = Number(this.one(`SELECT COUNT(*) AS count FROM users WHERE ${where}`, query, query, status, status, status)?.count) || 0;
    const users = this.sql.exec(
      `SELECT id, username AS tag, COALESCE(NULLIF(display_name, ''), username) AS username,
              banned_at, ban_reason, created_at,
              (SELECT COUNT(*) FROM saves WHERE user_id = users.id) AS saves_count,
              (SELECT COUNT(*) FROM leaderboard_entries WHERE user_id = users.id) AS games_count,
              (SELECT COUNT(*) FROM chat_messages WHERE user_id = users.id)
                + (SELECT COUNT(*) FROM friend_messages WHERE user_id = users.id) AS posts_count,
              (SELECT COUNT(*) FROM sessions WHERE user_id = users.id AND expires_at > ?) AS sessions_count,
              (SELECT COUNT(*) FROM community_reports WHERE reporter_user_id = users.id) AS reports_filed,
              (SELECT COUNT(*) FROM community_reports WHERE target_user_id = users.id) AS reports_received,
              (SELECT COUNT(*) FROM follows WHERE followed_user_id = users.id) AS followers_count,
              MAX(users.created_at,
                COALESCE((SELECT MAX(updated_at) FROM saves WHERE user_id = users.id), 0),
                COALESCE((SELECT MAX(submitted_at) FROM leaderboard_entries WHERE user_id = users.id), 0),
                COALESCE((SELECT MAX(created_at) FROM chat_messages WHERE user_id = users.id), 0),
                COALESCE((SELECT MAX(created_at) FROM friend_messages WHERE user_id = users.id), 0),
                COALESCE((SELECT MAX(created_at) FROM sessions WHERE user_id = users.id), 0)
              ) AS last_active
       FROM users WHERE ${where}
       ORDER BY ${orderBy}, id DESC LIMIT ? OFFSET ?`,
      Date.now(), query, query, status, status, status, ADMIN_PAGE_SIZE, offset
    ).toArray().map((user) => ({
      id: user.id, tag: user.tag, username: user.username,
      banned: Number(user.banned_at) > 0, banReason: user.ban_reason || "",
      createdAt: Number(user.created_at), saves: Number(user.saves_count),
      games: Number(user.games_count), posts: Number(user.posts_count),
      sessions: Number(user.sessions_count), reportsFiled: Number(user.reports_filed),
      reportsReceived: Number(user.reports_received), followers: Number(user.followers_count),
      lastActive: Number(user.last_active),
    }));
    return jsonResponse({ users, total, offset, pageSize: ADMIN_PAGE_SIZE });
  }

  async handleAdminMessageSend(request) {
    const body = await readJson(request);
    const access = await this.requireAdminSession(body);
    if (access.response) return access.response;
    const channel = String(body.channel || "");
    if (!["public", "direct"].includes(channel)) return errorResponse("Choose Public or Direct message.");
    const message = normalizeChatMessage(body.message);
    const now = Date.now();
    if (this.recentMessageCount(ADMIN_CHAT_USER_ID, now - 60_000) >= MAX_CHAT_MESSAGES_PER_MINUTE) {
      return errorResponse("Admin messages are sending too quickly. Wait a minute and try again.", 429);
    }
    if (this.recentMessageCount(ADMIN_CHAT_USER_ID, now - 24 * 60 * 60 * 1000) >= MAX_CHAT_MESSAGES_PER_DAY) {
      return errorResponse("Daily admin message limit reached. Try again tomorrow.", 429);
    }
    const recipientTag = channel === "direct" ? normalizeUsername(body.recipientTag) : "";
    const recipient = channel === "direct"
      ? this.one("SELECT id, username FROM users WHERE username = ? AND banned_at = 0", recipientTag)
      : null;
    if (channel === "direct" && !recipient) return errorResponse("That active player was not found.", 404);

    const id = crypto.randomUUID();
    let conversationId = null;
    this.ctx.storage.transactionSync(() => {
      if (channel === "public") {
        this.sql.exec(
          "INSERT INTO chat_messages (id, user_id, username, body, created_at) VALUES (?, ?, ?, ?, ?)",
          id, ADMIN_CHAT_USER_ID, ADMIN_CHAT_TAG, message, now
        );
      } else {
        const directKey = [ADMIN_CHAT_USER_ID, recipient.id].sort().join(":");
        conversationId = this.one("SELECT id FROM friend_conversations WHERE direct_key = ?", directKey)?.id;
        if (!conversationId) {
          conversationId = crypto.randomUUID();
          this.sql.exec(
            `INSERT INTO friend_conversations (id, conversation_type, title, direct_key, created_by, created_at)
             VALUES (?, 'direct', ?, ?, ?, ?)`,
            conversationId, ADMIN_CHAT_NAME, directKey, ADMIN_CHAT_USER_ID, now
          );
          this.sql.exec("INSERT INTO friend_conversation_members (conversation_id, user_id, joined_at) VALUES (?, ?, ?)", conversationId, ADMIN_CHAT_USER_ID, now);
          this.sql.exec("INSERT INTO friend_conversation_members (conversation_id, user_id, joined_at) VALUES (?, ?, ?)", conversationId, recipient.id, now);
        }
        this.sql.exec(
          `INSERT INTO friend_messages (id, conversation_id, user_id, username, body, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          id, conversationId, ADMIN_CHAT_USER_ID, ADMIN_CHAT_TAG, message, now
        );
      }
      this.sql.exec(
        "INSERT INTO admin_actions (id, action, target_user_id, message_id, channel, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        crypto.randomUUID(), channel === "public" ? "send-public-message" : "send-direct-message",
        recipient?.id || null, id, channel, now
      );
    });
    return jsonResponse({ sent: true, messageId: id, conversationId, channel, recipientTag: recipient?.username || null }, 201);
  }

  async handleAdminDeleteAccount(request) {
    const body = await readJson(request);
    const access = await this.requireAdminSession(body);
    if (access.response) return access.response;
    const userId = String(body.userId || "");
    if (!/^[a-f0-9-]{20,50}$/i.test(userId)) return errorResponse("Choose a valid account.");
    const target = this.one("SELECT id, username FROM users WHERE id = ?", userId);
    if (!target) return errorResponse("That account was not found.", 404);
    const adminTag = normalizeUsername(this.env.MODERATION_ADMIN_TAG || "creator");
    if (target.id === access.moderatorId || target.username === adminTag) {
      return errorResponse("The moderation account cannot delete itself.", 403);
    }
    if (String(body.confirmTag || "").trim().replace(/^@/, "").toLowerCase() !== target.username.toLowerCase()) {
      return errorResponse("Type the exact account tag to confirm deletion.", 400);
    }
    const authentication = await this.authenticateModerator(request, body);
    if (authentication.response) return authentication.response;

    this.ctx.storage.transactionSync(() => {
      const directIds = this.sql.exec(
        `SELECT conversations.id FROM friend_conversations AS conversations
         JOIN friend_conversation_members AS members ON members.conversation_id = conversations.id
         WHERE members.user_id = ? AND conversations.conversation_type = 'direct'`, userId
      ).toArray().map((entry) => entry.id);
      const emptyGroupIds = this.sql.exec(
        `SELECT conversations.id FROM friend_conversations AS conversations
         JOIN friend_conversation_members AS members ON members.conversation_id = conversations.id
         WHERE members.user_id = ? AND conversations.conversation_type = 'group'
           AND (SELECT COUNT(*) FROM friend_conversation_members WHERE conversation_id = conversations.id) = 1`, userId
      ).toArray().map((entry) => entry.id);
      const groupTitles = this.sql.exec(
        `SELECT conversations.id, conversations.title FROM friend_conversations AS conversations
         JOIN friend_conversation_members AS members ON members.conversation_id = conversations.id
         WHERE members.user_id = ? AND conversations.conversation_type = 'group'`, userId
      ).toArray();
      for (const conversationId of directIds) {
        this.sql.exec("DELETE FROM friend_messages WHERE conversation_id = ?", conversationId);
        this.sql.exec("DELETE FROM deleted_messages WHERE conversation_id = ?", conversationId);
        this.sql.exec("DELETE FROM friend_conversation_members WHERE conversation_id = ?", conversationId);
        this.sql.exec("DELETE FROM friend_conversations WHERE id = ?", conversationId);
      }
      this.sql.exec("DELETE FROM friend_messages WHERE user_id = ?", userId);
      this.sql.exec("DELETE FROM deleted_messages WHERE user_id = ?", userId);
      this.sql.exec("DELETE FROM friend_conversation_members WHERE user_id = ?", userId);
      for (const group of groupTitles) {
        const remaining = group.title.split(", ").filter((tag) => tag.toLowerCase() !== `@${target.username.toLowerCase()}`);
        this.sql.exec("UPDATE friend_conversations SET title = ? WHERE id = ?", remaining.join(", ") || "Group chat", group.id);
      }
      for (const conversationId of emptyGroupIds) {
        this.sql.exec("DELETE FROM friend_messages WHERE conversation_id = ?", conversationId);
        this.sql.exec("DELETE FROM deleted_messages WHERE conversation_id = ?", conversationId);
        this.sql.exec("DELETE FROM friend_conversations WHERE id = ?", conversationId);
      }
      this.sql.exec("UPDATE friend_conversations SET created_by = 'deleted' WHERE created_by = ?", userId);
      this.sql.exec("DELETE FROM chat_messages WHERE user_id = ?", userId);
      this.sql.exec("DELETE FROM follows WHERE follower_user_id = ? OR followed_user_id = ?", userId, userId);
      this.sql.exec("DELETE FROM follow_actions WHERE user_id = ?", userId);
      this.sql.exec("DELETE FROM sessions WHERE user_id = ?", userId);
      this.sql.exec("DELETE FROM saves WHERE user_id = ?", userId);
      this.sql.exec("DELETE FROM leaderboard_entries WHERE user_id = ?", userId);
      this.sql.exec(
        `UPDATE community_reports SET reporter_user_id = 'deleted:' || id,
           reporter_username = 'Deleted account', details = '[Removed with account]', context = '{}'
         WHERE reporter_user_id = ?`, userId
      );
      this.sql.exec(
        `UPDATE community_reports SET target_user_id = NULL, target_username = 'Deleted account', message_id = NULL,
           details = '[Removed with account]', context = '{}'
         WHERE target_user_id = ?`, userId
      );
      this.sql.exec("DELETE FROM users WHERE id = ?", userId);
      this.sql.exec(
        "INSERT INTO admin_actions (id, action, target_user_id, message_id, channel, created_at) VALUES (?, 'delete-account', ?, NULL, NULL, ?)",
        crypto.randomUUID(), userId, Date.now()
      );
    });
    return jsonResponse({ completed: true });
  }

  archiveMessage(messageId, moderatorId, reportId = null) {
    const publicMessage = this.one(
      "SELECT id, user_id, username, body, created_at FROM chat_messages WHERE id = ?", messageId
    );
    const friendMessage = publicMessage ? null : this.one(
      `SELECT messages.id, messages.conversation_id, messages.user_id, messages.username,
              messages.body, messages.created_at, conversations.conversation_type AS channel
       FROM friend_messages AS messages
       JOIN friend_conversations AS conversations ON conversations.id = messages.conversation_id
       WHERE messages.id = ?`, messageId
    );
    const message = publicMessage || friendMessage;
    if (!message) return null;
    const channel = publicMessage ? "public" : message.channel;
    this.sql.exec(
      `INSERT INTO deleted_messages
       (id, channel, conversation_id, user_id, username, body, created_at, deleted_at, moderator_user_id, report_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      message.id, channel, message.conversation_id || null, message.user_id,
      message.username, message.body, message.created_at, Date.now(), moderatorId, reportId
    );
    this.sql.exec(
      `DELETE FROM ${channel === "public" ? "chat_messages" : "friend_messages"} WHERE id = ?`,
      messageId
    );
    return { id: message.id, channel, userId: message.user_id };
  }

  async handleAdminDirectAction(request) {
    const body = await readJson(request);
    const access = await this.requireAdminSession(body);
    if (access.response) return access.response;
    const action = String(body.action || "");
    if (action === "remove-message") {
      const messageId = String(body.messageId || "");
      if (!/^[a-f0-9-]{20,50}$/i.test(messageId)) return errorResponse("Choose a valid message.");
      const removed = this.archiveMessage(messageId, access.moderatorId);
      if (!removed) return errorResponse("That message is no longer available.", 404);
      this.sql.exec(
        "INSERT INTO admin_actions (id, action, target_user_id, message_id, channel, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        crypto.randomUUID(), action, removed.userId, removed.id, removed.channel, Date.now()
      );
      return jsonResponse({ completed: true });
    }
    if (action === "restore-message") {
      const messageId = String(body.messageId || "");
      if (!/^[a-f0-9-]{20,50}$/i.test(messageId)) return errorResponse("Choose a valid message.");
      const message = this.one("SELECT * FROM deleted_messages WHERE id = ?", messageId);
      if (!message) return errorResponse("That removed message was not found.", 404);
      if (message.channel === "public") {
        this.sql.exec(
          "INSERT INTO chat_messages (id, user_id, username, body, created_at) VALUES (?, ?, ?, ?, ?)",
          message.id, message.user_id, message.username, message.body, message.created_at
        );
      } else {
        if (!this.one("SELECT id FROM friend_conversations WHERE id = ?", message.conversation_id)) {
          return errorResponse("The original conversation no longer exists.", 409);
        }
        this.sql.exec(
          "INSERT INTO friend_messages (id, conversation_id, user_id, username, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
          message.id, message.conversation_id, message.user_id, message.username, message.body, message.created_at
        );
      }
      this.sql.exec("DELETE FROM deleted_messages WHERE id = ?", messageId);
      this.sql.exec(
        "INSERT INTO admin_actions (id, action, target_user_id, message_id, channel, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        crypto.randomUUID(), action, message.user_id, message.id, message.channel, Date.now()
      );
      return jsonResponse({ completed: true });
    }
    if (action === "unban-account" || action === "revoke-sessions") {
      const userId = String(body.userId || "");
      if (!/^[a-f0-9-]{20,50}$/i.test(userId)) return errorResponse("Choose a valid account.");
      const target = this.one("SELECT id, username, banned_at FROM users WHERE id = ?", userId);
      if (!target) return errorResponse("That account was not found.", 404);
      if (target.id === access.moderatorId
        || target.username === normalizeUsername(this.env.MODERATION_ADMIN_TAG || "creator")) {
        return errorResponse("The moderation account cannot act on itself.", 403);
      }
      if (action === "unban-account") {
        if (!Number(target.banned_at)) return errorResponse("That account is not banned.", 409);
        this.sql.exec("UPDATE users SET banned_at = 0, ban_reason = '' WHERE id = ?", userId);
      } else {
        this.sql.exec("DELETE FROM sessions WHERE user_id = ?", userId);
      }
      this.sql.exec(
        "INSERT INTO admin_actions (id, action, target_user_id, message_id, channel, created_at) VALUES (?, ?, ?, NULL, NULL, ?)",
        crypto.randomUUID(), action, userId, Date.now()
      );
      return jsonResponse({ completed: true });
    }
    if (action === "ban-account") {
      const userId = String(body.userId || "");
      if (!/^[a-f0-9-]{20,50}$/i.test(userId)) return errorResponse("Choose a valid account.");
      const target = this.one("SELECT id, username, banned_at FROM users WHERE id = ?", userId);
      if (!target) return errorResponse("That account was not found.", 404);
      if (target.id === access.moderatorId
        || target.username === normalizeUsername(this.env.MODERATION_ADMIN_TAG || "creator")) {
        return errorResponse("The moderation account cannot ban itself.", 403);
      }
      if (Number(target.banned_at) > 0) return errorResponse("That account is already banned.", 409);
      this.sql.exec("UPDATE users SET banned_at = ?, ban_reason = ? WHERE id = ?", Date.now(), "Admin action", userId);
      this.sql.exec("DELETE FROM sessions WHERE user_id = ?", userId);
      this.sql.exec(
        "INSERT INTO admin_actions (id, action, target_user_id, message_id, channel, created_at) VALUES (?, ?, ?, NULL, NULL, ?)",
        crypto.randomUUID(), action, userId, Date.now()
      );
      return jsonResponse({ completed: true });
    }
    return errorResponse("Choose a valid moderation action.");
  }

  async handleAdminActivity(request) {
    const body = await readJson(request);
    const access = await this.requireAdminSession(body);
    if (access.response) return access.response;
    const offset = Number(body.offset || 0);
    if (!Number.isSafeInteger(offset) || offset < 0) return errorResponse("Invalid activity page.");
    const total = Number(this.one(
      "SELECT (SELECT COUNT(*) FROM admin_actions) + (SELECT COUNT(*) FROM moderation_actions) AS count"
    )?.count) || 0;
    const actions = this.sql.exec(
      `SELECT action, target_user_id, message_id, created_at, 'direct' AS source, NULL AS report_id
       FROM admin_actions
       UNION ALL
       SELECT action, target_user_id, message_id, created_at, 'report' AS source, report_id
       FROM moderation_actions
       ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      ADMIN_PAGE_SIZE, offset
    ).toArray().map((entry) => ({
      action: entry.action,
      targetUserId: entry.target_user_id,
      messageId: entry.message_id,
      reportId: entry.report_id,
      source: entry.source,
      createdAt: Number(entry.created_at),
    }));
    return jsonResponse({ actions, total, offset, pageSize: ADMIN_PAGE_SIZE });
  }

  async handleModerationReport(request) {
    const body = await readJson(request);
    const access = await this.requireAdminSession(body);
    if (access.response) return access.response;
    const reportId = String(body.reportId || "");
    if (!/^[a-f0-9-]{20,50}$/i.test(reportId)) return errorResponse("Invalid report link.");
    const report = this.moderationReport(reportId);
    return report ? jsonResponse({ report }) : errorResponse("That report was not found.", 404);
  }

  async handleModerationReports(request) {
    const body = await readJson(request);
    const access = await this.requireAdminSession(body);
    if (access.response) return access.response;
    const reportIds = this.sql.exec(
      `SELECT id FROM community_reports
       ORDER BY created_at DESC, id DESC
       LIMIT 250`
    ).toArray();
    const total = Number(this.one("SELECT COUNT(*) AS count FROM community_reports")?.count) || 0;
    const openTotal = Number(this.one(
      `SELECT COUNT(*) AS count FROM community_reports AS reports
       WHERE NOT EXISTS (SELECT 1 FROM moderation_actions AS actions WHERE actions.report_id = reports.id)`
    )?.count) || 0;
    return jsonResponse({
      reports: reportIds.map((entry) => this.moderationReport(entry.id)).filter(Boolean),
      total,
      openTotal,
      limited: total > reportIds.length,
    });
  }

  async handleModerationAction(request) {
    const body = await readJson(request);
    const access = await this.requireAdminSession(body);
    if (access.response) return access.response;
    const reportId = String(body.reportId || "");
    if (!/^[a-f0-9-]{20,50}$/i.test(reportId)) return errorResponse("Invalid report link.");
    const source = this.one(
      `SELECT id, target_user_id, message_id FROM community_reports WHERE id = ?`,
      reportId
    );
    if (!source) return errorResponse("That report was not found.", 404);
    const action = String(body.action || "");
    if (!new Set(["ban-account", "remove-message", "mark-reviewed"]).has(action)) {
      return errorResponse("Choose a valid moderation action.");
    }
    const existing = this.one(
      "SELECT id FROM moderation_actions WHERE report_id = ? AND action = ?",
      reportId,
      action
    );
    if (existing) return jsonResponse({ completed: true, report: this.moderationReport(reportId) });
    if (action === "mark-reviewed") {
      // Closing a report does not change the reported account or message.
    } else if (action === "ban-account") {
      if (!source.target_user_id) return errorResponse("This report has no player account to ban.", 409);
      if (source.target_user_id === access.moderatorId || source.target_user_id === ADMIN_CHAT_USER_ID) {
        return errorResponse("The moderation account cannot ban itself.", 403);
      }
      this.sql.exec(
        "UPDATE users SET banned_at = ?, ban_reason = ? WHERE id = ?",
        Date.now(),
        `Community report ${reportId}`,
        source.target_user_id
      );
      this.sql.exec("DELETE FROM sessions WHERE user_id = ?", source.target_user_id);
    } else {
      if (!source.message_id) return errorResponse("This report has no post to take down.", 409);
      this.archiveMessage(source.message_id, access.moderatorId, reportId);
    }
    this.sql.exec(
      `INSERT INTO moderation_actions (
         id, report_id, moderator_user_id, action, target_user_id, message_id, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      crypto.randomUUID(),
      reportId,
      access.moderatorId,
      action,
      source.target_user_id || null,
      source.message_id || null,
      Date.now()
    );
    return jsonResponse({ completed: true, report: this.moderationReport(reportId) });
  }

  async handlePlayerReport(request) {
    const user = await this.currentUser(request);
    if (!user) return errorResponse("Sign in to report a player.", 401);
    const incomplete = this.requireCompleteProfile(user);
    if (incomplete) return incomplete;
    const body = await readJson(request);
    const messageId = String(body.messageId || "");
    if (!/^[a-f0-9-]{20,50}$/i.test(messageId)) return errorResponse("Choose a valid message to report.");
    const reason = String(body.reason || "");
    if (!PLAYER_REPORT_REASONS.has(reason)) return errorResponse("Choose a report reason.");
    const details = normalizeReportDetails(body.details, 500);
    let target = this.one(
      `SELECT messages.id, messages.user_id,
              COALESCE(NULLIF(users.display_name, ''), messages.username) AS username,
              COALESCE(users.username, messages.username) AS tag,
              messages.body, messages.created_at
       FROM chat_messages AS messages
       LEFT JOIN users ON users.id = messages.user_id
       WHERE messages.id = ?`,
      messageId
    );
    let messageLocation = "Public Locker Room";
    if (!target) {
      target = this.one(
        `SELECT messages.id, messages.user_id,
                COALESCE(NULLIF(users.display_name, ''), messages.username) AS username,
                COALESCE(users.username, messages.username) AS tag,
                messages.body, messages.created_at, messages.conversation_id
         FROM friend_messages AS messages
         JOIN friend_conversation_members AS membership
           ON membership.conversation_id = messages.conversation_id
         LEFT JOIN users ON users.id = messages.user_id
         WHERE messages.id = ? AND membership.user_id = ?`,
        messageId,
        user.id
      );
      messageLocation = "Friend chat";
    }
    if (!target) return errorResponse("That message is no longer available.", 404);
    if (target.user_id === ADMIN_CHAT_USER_ID) {
      target.username = ADMIN_CHAT_NAME;
      target.tag = ADMIN_CHAT_TAG;
    }
    if (target.user_id === user.id) return errorResponse("You cannot report your own message.");
    if (this.one(
      "SELECT id FROM community_reports WHERE reporter_user_id = ? AND message_id = ?",
      user.id,
      messageId
    )) return errorResponse("You already reported this message.", 409);

    const reserved = await this.reserveReport(user, {
      type: "player",
      messageId,
      targetUserId: target.user_id,
      targetUsername: target.username,
      reason,
      details,
      context: {
        message: target.body,
        messageCreatedAt: Number(target.created_at),
        messageLocation,
        conversationId: target.conversation_id || null,
      },
    });
    if (reserved.response) return reserved.response;
    const emailText = [
      `Report ID: ${reserved.reportId}`,
      `Reported by: ${user.username} (@${user.tag})`,
      `Reported player: ${target.username} (@${target.tag})`,
      `Reason: ${reason}`,
      `Location: ${messageLocation}`,
      `Message date: ${new Date(Number(target.created_at)).toISOString()}`,
      `Message: ${target.body}`,
      `Additional details: ${details || "None"}`,
      "",
      `Review and moderate: ${new URL(`/admin?report=${reserved.reportId}`, request.url).href}`,
    ].join("\n");
    const delivery = await this.sendReportEmail(
      this.env.PLAYER_REPORT_EMAIL,
      "retrorun@schwartzdev.com",
      `Retro Run player report #${reserved.reportId.replaceAll("-", "").slice(0, 12)}: @${target.tag}`,
      emailText
    );
    this.finishReportEmail(reserved.reportId, delivery);
    return jsonResponse({ accepted: true, reportId: reserved.reportId, emailSent: delivery.sent }, 201);
  }

  async handleIssueReport(request) {
    const user = await this.currentUser(request);
    if (!user) return errorResponse("Sign in to report a game issue.", 401);
    const incomplete = this.requireCompleteProfile(user);
    if (incomplete) return incomplete;
    const body = await readJson(request);
    const category = String(body.category || "");
    if (!ISSUE_REPORT_CATEGORIES.has(category)) return errorResponse("Choose an issue category.");
    const details = normalizeReportDetails(body.details, 1000);
    if (details.length < 10) return errorResponse("Describe the issue using at least 10 characters.");
    const gameId = String(body.gameId || "arcade");
    if (gameId !== "arcade" && !LEADERBOARD_GAMES[gameId]) return errorResponse("Choose a valid game.");
    const context = {
      gameId,
      gameName: gameId === "arcade" ? "Retro Run Arcade" : LEADERBOARD_GAMES[gameId],
      device: String(body.device || "unknown").slice(0, 40),
      viewport: String(body.viewport || "unknown").slice(0, 40),
    };
    const reserved = await this.reserveReport(user, {
      type: "issue",
      reason: category,
      details,
      context,
    });
    if (reserved.response) return reserved.response;
    const emailText = [
      `Report ID: ${reserved.reportId}`,
      `Reported by: ${user.username} (@${user.tag})`,
      `Category: ${category}`,
      `Game: ${context.gameName} (${context.gameId})`,
      `Device layout: ${context.device}`,
      `Viewport: ${context.viewport}`,
      "",
      details,
      "",
      `Review report: ${new URL(`/admin?report=${reserved.reportId}`, request.url).href}`,
    ].join("\n");
    const delivery = await this.sendReportEmail(
      this.env.ISSUE_REPORT_EMAIL,
      "retrorun@schwartzdev.com",
      `Retro Run issue #${reserved.reportId.replaceAll("-", "").slice(0, 12)}: ${context.gameName} - ${category}`,
      emailText
    );
    this.finishReportEmail(reserved.reportId, delivery);
    return jsonResponse({ accepted: true, reportId: reserved.reportId, emailSent: delivery.sent }, 201);
  }

  async alarm() {
    const now = Date.now();
    this.publishDueLeaderboardEntries(now);
    await this.ctx.storage.setAlarm(nextHourlyUpdate(now));
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (["POST", "PUT", "DELETE"].includes(request.method) && !sameOriginRequest(request)) {
      return errorResponse("Cross-origin request blocked.", 403);
    }
    try {
      if (url.pathname === "/api/auth/session" && request.method === "GET") {
        const user = await this.currentUser(request);
        return jsonResponse(user
          ? {
            authenticated: true,
            username: user.username,
            tag: user.tag,
            profileComplete: user.profileComplete,
          }
          : { authenticated: false });
      }
      if (url.pathname === "/api/auth/signup" && request.method === "POST") {
        return await this.handleSignup(request);
      }
      if (url.pathname === "/api/auth/signin" && request.method === "POST") {
        return await this.handleSignin(request);
      }
      if (url.pathname === "/api/auth/profile" && request.method === "POST") {
        return await this.handleProfileUpdate(request);
      }
      if (url.pathname === "/api/auth/signout" && request.method === "POST") {
        return await this.handleSignout(request);
      }
      if (url.pathname === "/api/saves" && request.method === "GET") {
        return await this.handleSaveRead(request);
      }
      if (url.pathname === "/api/saves" && request.method === "PUT") {
        return await this.handleSaveWrite(request);
      }
      if (url.pathname === "/api/leaderboard" && request.method === "GET") {
        return await this.handleLeaderboardRead(request);
      }
      if (url.pathname === "/api/leaderboard" && request.method === "POST") {
        return await this.handleLeaderboardWrite(request);
      }
      if (url.pathname === "/api/chat" && request.method === "GET") {
        return await this.handleChatRead(request);
      }
      if (url.pathname === "/api/chat" && request.method === "POST") {
        return await this.handleChatWrite(request);
      }
      if (url.pathname === "/api/social" && request.method === "GET") {
        return await this.handleSocialRead(request);
      }
      if (url.pathname === "/api/social/search" && request.method === "GET") {
        return await this.handlePlayerSearch(request, url);
      }
      if (url.pathname === "/api/social/follow" && request.method === "POST") {
        return await this.handleFollowWrite(request, true);
      }
      if (url.pathname === "/api/social/unfollow" && request.method === "POST") {
        return await this.handleFollowWrite(request, false);
      }
      if (url.pathname === "/api/friend-chats" && request.method === "GET") {
        return await this.handleFriendConversationsRead(request);
      }
      if (url.pathname === "/api/friend-chats" && request.method === "POST") {
        return await this.handleFriendConversationCreate(request);
      }
      if (url.pathname === "/api/friend-chats/messages" && request.method === "GET") {
        return await this.handleFriendMessagesRead(request, url);
      }
      if (url.pathname === "/api/friend-chats/messages" && request.method === "POST") {
        return await this.handleFriendMessageWrite(request);
      }
      if (url.pathname === "/api/reports/player" && request.method === "POST") {
        return await this.handlePlayerReport(request);
      }
      if (url.pathname === "/api/reports/issue" && request.method === "POST") {
        return await this.handleIssueReport(request);
      }
      if (url.pathname === "/api/moderation/report" && request.method === "POST") {
        return await this.handleModerationReport(request);
      }
      if (url.pathname === "/api/moderation/reports" && request.method === "POST") {
        return await this.handleModerationReports(request);
      }
      if (url.pathname === "/api/moderation/action" && request.method === "POST") {
        return await this.handleModerationAction(request);
      }
      if (url.pathname === "/api/moderation/session" && request.method === "POST") {
        return await this.handleAdminSession(request);
      }
      if (url.pathname === "/api/moderation/code/request" && request.method === "POST") {
        return await this.handleAdminCodeRequest(request);
      }
      if (url.pathname === "/api/moderation/code/verify" && request.method === "POST") {
        return await this.handleAdminCodeVerify(request);
      }
      if (url.pathname === "/api/moderation/session/revoke" && request.method === "POST") {
        return await this.handleAdminSessionRevoke(request);
      }
      if (url.pathname === "/api/moderation/messages" && request.method === "POST") {
        return await this.handleAdminMessages(request);
      }
      if (url.pathname === "/api/moderation/accounts" && request.method === "POST") {
        return await this.handleAdminAccounts(request);
      }
      if (url.pathname === "/api/moderation/message/send" && request.method === "POST") {
        return await this.handleAdminMessageSend(request);
      }
      if (url.pathname === "/api/moderation/account/delete" && request.method === "POST") {
        return await this.handleAdminDeleteAccount(request);
      }
      if (url.pathname === "/api/moderation/activity" && request.method === "POST") {
        return await this.handleAdminActivity(request);
      }
      if (url.pathname === "/api/moderation/direct-action" && request.method === "POST") {
        return await this.handleAdminDirectAction(request);
      }
      return errorResponse("API route not found.", 404);
    } catch (error) {
      const knownMessage = error instanceof RangeError || (error instanceof Error && (
        error.message === "Request is too large." || error.message === "Invalid JSON request."
      )) ? error.message : "Account service is temporarily unavailable.";
      if (knownMessage.startsWith("Account service")) {
        console.error("Retro Run account API error", error);
      }
      return errorResponse(knownMessage, knownMessage.startsWith("Account service") ? 500 : 400);
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") {
      return jsonResponse({
        ok: true,
        service: "retro-run-cloud-saves",
        usernameTagAccounts: true,
      });
    }
    if (url.pathname.startsWith("/api/")) {
      if (!env.ACCOUNT_STORE) return errorResponse("Account service is not configured.", 503);
      const accountStoreId = env.ACCOUNT_STORE.idFromName("retro-run-accounts-v1");
      return env.ACCOUNT_STORE.get(accountStoreId).fetch(request);
    }
    return errorResponse("API route not found.", 404);
  },
};
