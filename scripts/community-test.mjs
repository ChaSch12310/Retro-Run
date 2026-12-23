import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { AccountStore, hashPassword, normalizeChatMessage, normalizeReportDetails } from "../worker.js";

assert.equal(normalizeChatMessage("  Great   run!  "), "Great run!");
assert.throws(() => normalizeChatMessage("Visit https://example.com"), /Links are not allowed/);
assert.throws(() => normalizeChatMessage("Email me at player@example.com"), /email addresses or phone numbers/);
assert.throws(() => normalizeChatMessage("Call 555-123-4567"), /email addresses or phone numbers/);
assert.equal(normalizeReportDetails("line one\r\nline two"), "line one\nline two");

const legacySchemaDatabase = new DatabaseSync(":memory:");
legacySchemaDatabase.exec(`
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
`);
const legacySchemaSql = {
  exec(query, ...bindings) {
    if (query.trimStart().startsWith("CREATE TABLE")) {
      legacySchemaDatabase.exec(query);
      return { toArray: () => [] };
    }
    const rows = legacySchemaDatabase.prepare(query).all(...bindings);
    return { toArray: () => rows };
  },
};
new AccountStore({ storage: { sql: legacySchemaSql } });
assert.ok(
  legacySchemaSql.exec("PRAGMA table_info(users)").toArray()
    .some((column) => column.name === "display_name"),
  "Existing account databases should gain the display_name column."
);
assert.ok(
  legacySchemaSql.exec("PRAGMA table_info(users)").toArray()
    .some((column) => column.name === "banned_at"),
  "Existing account databases should gain the banned_at column."
);
assert.ok(
  legacySchemaSql.exec("PRAGMA table_info(users)").toArray()
    .some((column) => column.name === "ban_reason"),
  "Existing account databases should gain the ban_reason column."
);
legacySchemaDatabase.close();

const database = new DatabaseSync(":memory:");
const sql = {
  exec(query, ...bindings) {
    if (query.trimStart().startsWith("CREATE TABLE")) {
      database.exec(query);
      return { toArray: () => [] };
    }
    const rows = database.prepare(query).all(...bindings);
    return { toArray: () => rows };
  },
};
const sentPlayerReports = [];
const sentIssueReports = [];
const sentAdminCodes = [];
const store = new AccountStore(
  {
    storage: {
      sql,
      transactionSync(callback) {
        database.exec("BEGIN");
        try {
          const result = callback();
          database.exec("COMMIT");
          return result;
        } catch (error) {
          database.exec("ROLLBACK");
          throw error;
        }
      },
      async getAlarm() { return null; },
      async setAlarm() {},
    },
  },
  {
    PLAYER_REPORT_EMAIL: {
      async send(message) { sentPlayerReports.push(message); },
    },
    ISSUE_REPORT_EMAIL: {
      async send(message) { sentIssueReports.push(message); },
    },
    ADMIN_ACCESS_EMAIL: {
      async send(message) { sentAdminCodes.push(message); },
    },
    MODERATION_PASSWORD: "test-moderation-password",
  }
);

function sessionCookie(response) {
  return response.headers.get("Set-Cookie").split(";")[0];
}

async function api(path, { method = "GET", body, cookie = "" } = {}) {
  return store.fetch(new Request(`https://retrorun.test${path}`, {
    method,
    headers: {
      Origin: "https://retrorun.test",
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }));
}

async function verifiedAdminProof() {
  const requested = await api("/api/moderation/code/request", { method: "POST", body: {} });
  assert.equal(requested.status, 200);
  const { challengeId } = await requested.json();
  const email = sentAdminCodes.at(-1);
  assert.equal(email.to, "retrorun@schwartzdev.com");
  assert.match(email.subject, /^admin access code request \[\d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}:\d{2}\.\d{3} (?:AM|PM) C(?:S|D)T\]$/);
  const code = email.text.match(/\b\d{8}\b/)?.[0];
  assert.ok(code, "The Cloudflare email must contain an eight-digit code.");
  const verified = await api("/api/moderation/code/verify", {
    method: "POST", body: { challengeId, code },
  });
  assert.equal(verified.status, 200);
  return verified.json();
}

const displayNames = {
  alice_chat: "Alice Runner",
  bob_chat: "Bob Runner",
  charlie_chat: "Charlie Runner",
};

async function createAccount(tag) {
  const username = displayNames[tag] || `Player ${tag.replaceAll("_", " ")}`;
  const response = await api("/api/auth/signup", {
    method: "POST",
    body: {
      username,
      tag,
      password: "test-password-42",
      confirmPassword: "test-password-42",
    },
  });
  assert.equal(response.status, 201);
  return sessionCookie(response);
}

try {
  assert.equal((await api("/api/chat")).status, 401);
  assert.equal((await api("/api/social")).status, 401);
  assert.equal((await api("/api/social/search?q=chat")).status, 401);
  assert.equal((await api("/api/friend-chats")).status, 401);
  assert.equal((await api("/api/friend-chats/messages?conversationId=missing")).status, 401);
  assert.equal((await api("/api/reports/issue", {
    method: "POST",
    body: { category: "bug", details: "The game froze during a run." },
  })).status, 401);

  assert.equal((await api("/api/auth/signup", {
    method: "POST",
    body: {
      username: "Mismatch Player",
      tag: "mismatch_player",
      password: "test-password-42",
      confirmPassword: "different-password-42",
    },
  })).status, 400);

  const reservedSignup = await api("/api/auth/signup", {
    method: "POST",
    body: {
      username: "Retro Run Creator",
      tag: "new_runner",
      password: "test-password-42",
      confirmPassword: "test-password-42",
    },
  });
  assert.equal(reservedSignup.status, 400);
  assert.match((await reservedSignup.json()).error, /identity terms are reserved/);

  const legacyCredentials = await hashPassword("legacy-password-42");
  sql.exec(
    `INSERT INTO users (
       id, email, username, display_name, password_salt, password_hash, created_at
     ) VALUES (?, ?, ?, NULL, ?, ?, ?)`,
    "legacy-user-id",
    "legacy_tag@accounts.retrorun.invalid",
    "legacy_tag",
    legacyCredentials.salt,
    legacyCredentials.hash,
    Date.now()
  );
  const legacySignin = await api("/api/auth/signin", {
    method: "POST",
    body: { tag: "legacy_tag", password: "legacy-password-42" },
  });
  assert.equal(legacySignin.status, 200);
  const legacyIdentity = await legacySignin.json();
  assert.deepEqual(legacyIdentity, {
    authenticated: true,
    username: "",
    tag: "legacy_tag",
    profileComplete: false,
  });
  const legacyCookie = sessionCookie(legacySignin);
  const incompleteProfileResponse = await api("/api/saves", { cookie: legacyCookie });
  assert.equal(incompleteProfileResponse.status, 428);
  assert.deepEqual(await incompleteProfileResponse.json(), {
    error: "Add your separate username to finish updating your account.",
    profileUpdateRequired: true,
    tag: "legacy_tag",
  });
  assert.equal((await api("/api/auth/profile", {
    method: "POST",
    cookie: legacyCookie,
    body: { username: "legacy_tag" },
  })).status, 400);
  const legacyUpdate = await api("/api/auth/profile", {
    method: "POST",
    cookie: legacyCookie,
    body: { username: "Legacy Runner" },
  });
  assert.equal(legacyUpdate.status, 200);
  assert.deepEqual(await legacyUpdate.json(), {
    authenticated: true,
    username: "Legacy Runner",
    tag: "legacy_tag",
    profileComplete: true,
  });
  assert.equal((await api("/api/auth/profile", {
    method: "POST",
    cookie: legacyCookie,
    body: { username: "Changed Runner" },
  })).status, 409);
  assert.deepEqual(await (await api("/api/auth/session", { cookie: legacyCookie })).json(), {
    authenticated: true,
    username: "Legacy Runner",
    tag: "legacy_tag",
    profileComplete: true,
  });

  const creatorCredentials = await hashPassword("creator-password-42");
  sql.exec(
    `INSERT INTO users (
       id, email, username, display_name, password_salt, password_hash, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    "existing-creator-id",
    "creator@accounts.retrorun.invalid",
    "creator",
    "Retro Run Creator",
    creatorCredentials.salt,
    creatorCredentials.hash,
    Date.now()
  );
  const existingCreatorSignin = await api("/api/auth/signin", {
    method: "POST",
    body: { tag: "creator", password: "creator-password-42" },
  });
  assert.equal(existingCreatorSignin.status, 200);
  assert.deepEqual(await existingCreatorSignin.json(), {
    authenticated: true,
    username: "Retro Run Creator",
    tag: "creator",
    profileComplete: true,
  });

  const aliceCookie = await createAccount("alice_chat");
  const bobCookie = await createAccount("bob_chat");
  const charlieCookie = await createAccount("charlie_chat");

  const similarSearch = await api("/api/social/search?q=chat", { cookie: aliceCookie });
  assert.equal(similarSearch.status, 200);
  assert.deepEqual(await similarSearch.json(), {
    query: "chat",
    players: [
      {
        username: "Bob Runner",
        tag: "bob_chat",
        following: false,
        followsYou: false,
        friend: false,
      },
      {
        username: "Charlie Runner",
        tag: "charlie_chat",
        following: false,
        followsYou: false,
        friend: false,
      },
    ],
    maximumResults: 20,
  });
  const exactSearch = await (await api("/api/social/search?q=bob_chat", {
    cookie: aliceCookie,
  })).json();
  assert.equal(exactSearch.players.length, 1);
  assert.equal(exactSearch.players[0].tag, "bob_chat");
  assert.deepEqual(
    (await (await api("/api/social/search?q=alice_", { cookie: aliceCookie })).json()).players,
    [],
    "Search should exclude the current player and treat underscores literally."
  );
  assert.equal((await api("/api/social/search?q=bad-tag!", { cookie: aliceCookie })).status, 400);
  assert.deepEqual(
    await (await api("/api/social/search", { cookie: aliceCookie })).json(),
    { query: "", players: [] }
  );

  const aliceFollowsBob = await api("/api/social/follow", {
    method: "POST",
    cookie: aliceCookie,
    body: { username: "bob_chat" },
  });
  assert.equal(aliceFollowsBob.status, 201);
  assert.deepEqual(await aliceFollowsBob.json(), {
    username: "Bob Runner",
    tag: "bob_chat",
    following: true,
    followsYou: false,
    friend: false,
  });
  const followedSearch = await (await api("/api/social/search?q=bob", {
    cookie: aliceCookie,
  })).json();
  assert.equal(followedSearch.players[0].following, true);
  assert.equal(followedSearch.players[0].friend, false);
  assert.equal((await api("/api/social/follow", {
    method: "POST",
    cookie: aliceCookie,
    body: { username: "bob_chat" },
  })).status, 200);
  const aliceSocial = await (await api("/api/social", { cookie: aliceCookie })).json();
  assert.equal(aliceSocial.friends.length, 0);
  assert.equal(aliceSocial.following[0].username, "Bob Runner");
  assert.equal(aliceSocial.following[0].tag, "bob_chat");
  assert.equal(aliceSocial.followers.length, 0);
  assert.equal((await api("/api/social/follow", {
    method: "POST",
    cookie: aliceCookie,
    body: { username: "alice_chat" },
  })).status, 400);
  assert.equal((await api("/api/social/follow", {
    method: "POST",
    cookie: aliceCookie,
    body: { username: "missing_player" },
  })).status, 404);

  const sent = await api("/api/chat", {
    method: "POST",
    cookie: aliceCookie,
    body: { message: "Great run, Bob!" },
  });
  assert.equal(sent.status, 201);
  const sentMessage = (await sent.json()).message;
  assert.equal(sentMessage.username, "Alice Runner");
  assert.equal(sentMessage.tag, "alice_chat");

  const linkAttempt = await api("/api/chat", {
    method: "POST",
    cookie: aliceCookie,
    body: { message: "Visit https://example.com" },
  });
  assert.equal(linkAttempt.status, 400);

  const bobRead = await api("/api/chat", { cookie: bobCookie });
  assert.equal(bobRead.status, 200);
  const bobMessages = (await bobRead.json()).messages;
  assert.equal(bobMessages.length, 1);
  assert.equal(bobMessages[0].mine, false);
  assert.equal(bobMessages[0].following, false);
  assert.equal(bobMessages[0].followsYou, true);
  assert.equal(bobMessages[0].friend, false);

  const bobFollowsAlice = await api("/api/social/follow", {
    method: "POST",
    cookie: bobCookie,
    body: { username: "alice_chat" },
  });
  assert.equal(bobFollowsAlice.status, 201);
  assert.equal((await bobFollowsAlice.json()).friend, true);
  const friendSearch = await (await api("/api/social/search?q=alice", {
    cookie: bobCookie,
  })).json();
  assert.equal(friendSearch.players[0].friend, true);
  const bobSocial = await (await api("/api/social", { cookie: bobCookie })).json();
  assert.equal(bobSocial.friends[0].username, "Alice Runner");
  assert.equal(bobSocial.friends[0].tag, "alice_chat");
  assert.equal(bobSocial.following[0].friend, true);
  assert.equal(bobSocial.followers[0].friend, true);

  const aliceDirect = await api("/api/friend-chats", {
    method: "POST",
    cookie: aliceCookie,
    body: { usernames: ["bob_chat"] },
  });
  assert.equal(aliceDirect.status, 201);
  const directConversation = (await aliceDirect.json()).conversation;
  assert.equal(directConversation.type, "direct");
  assert.deepEqual(directConversation.members, ["alice_chat", "bob_chat"]);

  const duplicateDirect = await api("/api/friend-chats", {
    method: "POST",
    cookie: bobCookie,
    body: { usernames: ["alice_chat"] },
  });
  assert.equal(duplicateDirect.status, 200);
  assert.equal((await duplicateDirect.json()).conversation.id, directConversation.id);

  assert.equal((await api("/api/friend-chats", {
    method: "POST",
    cookie: aliceCookie,
    body: { usernames: ["charlie_chat"] },
  })).status, 403);
  assert.equal((await api(`/api/friend-chats/messages?conversationId=${directConversation.id}`, {
    cookie: charlieCookie,
  })).status, 404);

  const privateMessageResponse = await api("/api/friend-chats/messages", {
    method: "POST",
    cookie: bobCookie,
    body: { conversationId: directConversation.id, message: "Private hello, Alice!" },
  });
  assert.equal(privateMessageResponse.status, 201);
  const privateMessage = (await privateMessageResponse.json()).message;
  const alicePrivateMessages = await api(
    `/api/friend-chats/messages?conversationId=${directConversation.id}`,
    { cookie: aliceCookie }
  );
  assert.equal(alicePrivateMessages.status, 200);
  assert.equal((await alicePrivateMessages.json()).messages[0].body, "Private hello, Alice!");

  const privateReport = await api("/api/reports/player", {
    method: "POST",
    cookie: aliceCookie,
    body: { messageId: privateMessage.id, reason: "spam", details: "Private chat report test." },
  });
  assert.equal(privateReport.status, 201);
  assert.equal(sentPlayerReports.length, 1);
  assert.equal(sentPlayerReports[0].to, "retrorun@schwartzdev.com");
  assert.match(sentPlayerReports[0].subject, /^Retro Run player report #[a-f0-9]{12}: @/);
  assert.match(sentPlayerReports[0].text, /Location: Friend chat/);
  assert.match(sentPlayerReports[0].text, /admin\?report=/);

  for (const [cookie, username] of [
    [aliceCookie, "charlie_chat"],
    [charlieCookie, "alice_chat"],
  ]) {
    assert.ok([200, 201].includes((await api("/api/social/follow", {
      method: "POST",
      cookie,
      body: { username },
    })).status));
  }
  const groupResponse = await api("/api/friend-chats", {
    method: "POST",
    cookie: aliceCookie,
    body: { usernames: ["bob_chat", "charlie_chat"] },
  });
  assert.equal(groupResponse.status, 201);
  const groupConversation = (await groupResponse.json()).conversation;
  assert.equal(groupConversation.members.length, 3);
  const groupMessageResponse = await api("/api/friend-chats/messages", {
    method: "POST",
    cookie: charlieCookie,
    body: { conversationId: groupConversation.id, message: "Unreported group message" },
  });
  assert.equal(groupMessageResponse.status, 201);
  const groupMessage = (await groupMessageResponse.json()).message;
  assert.equal((await api("/api/friend-chats", {
    method: "POST",
    cookie: aliceCookie,
    body: { usernames: Array.from({ length: 10 }, (_, index) => `friend_${index}`) },
  })).status, 409);
  const aliceConversations = await (await api("/api/friend-chats", { cookie: aliceCookie })).json();
  assert.equal(aliceConversations.conversations.length, 2);
  assert.equal(aliceConversations.maximumMembers, 10);

  const bobUnfollowsAlice = await api("/api/social/unfollow", {
    method: "POST",
    cookie: bobCookie,
    body: { username: "alice_chat" },
  });
  assert.equal(bobUnfollowsAlice.status, 200);
  assert.deepEqual(await bobUnfollowsAlice.json(), {
    username: "Alice Runner",
    tag: "alice_chat",
    following: false,
    followsYou: true,
    friend: false,
  });

  const playerReport = await api("/api/reports/player", {
    method: "POST",
    cookie: bobCookie,
    body: {
      messageId: sentMessage.id,
      reason: "harassment",
      details: "Please review this message.",
    },
  });
  assert.equal(playerReport.status, 201);
  const playerReportData = await playerReport.json();
  assert.equal(playerReportData.emailSent, true);
  assert.equal(sentPlayerReports.length, 2);
  assert.equal(sentPlayerReports[1].to, "retrorun@schwartzdev.com");
  assert.notEqual(sentPlayerReports[1].subject, sentPlayerReports[0].subject);
  assert.match(sentPlayerReports[1].text, /Reported player: Alice Runner \(@alice_chat\)/);
  assert.match(sentPlayerReports[1].text, /Message: Great run, Bob!/);
  assert.match(sentPlayerReports[1].text, new RegExp(`admin\\?report=${playerReportData.reportId}`));

  assert.equal((await api("/api/moderation/report", {
    method: "POST", body: { reportId: playerReportData.reportId },
  })).status, 403);
  assert.equal((await api("/api/moderation/reports", {
    method: "POST", body: {},
  })).status, 403);
  assert.equal((await api("/api/moderation/action", {
    method: "POST", body: { reportId: playerReportData.reportId, action: "remove-message" },
  })).status, 403);
  assert.equal((await api("/api/moderation/session", {
    method: "POST", body: { password: "wrong-password" },
  })).status, 403, "Password-only admin access must be blocked.");
  const firstCodeRequest = await api("/api/moderation/code/request", { method: "POST", body: {} });
  assert.equal(firstCodeRequest.status, 200);
  const { challengeId: firstChallengeId } = await firstCodeRequest.json();
  const firstCode = sentAdminCodes.at(-1).text.match(/\b\d{8}\b/)?.[0];
  const firstCodeSubject = sentAdminCodes.at(-1).subject;
  assert.equal((await api("/api/moderation/code/verify", {
    method: "POST", body: { challengeId: firstChallengeId, code: firstCode === "00000000" ? "00000001" : "00000000" },
  })).status, 401);
  const firstVerified = await api("/api/moderation/code/verify", {
    method: "POST", body: { challengeId: firstChallengeId, code: firstCode },
  });
  assert.equal(firstVerified.status, 200);
  const firstProof = await firstVerified.json();
  assert.equal((await api("/api/moderation/code/verify", {
    method: "POST", body: { challengeId: firstChallengeId, code: firstCode },
  })).status, 401, "Codes must not be verified twice.");
  assert.equal((await api("/api/moderation/session", {
    method: "POST", body: { ...firstProof, password: "wrong-password" },
  })).status, 401);
  assert.equal((await api("/api/moderation/session", {
    method: "POST", body: { ...firstProof, password: "test-moderation-password" },
  })).status, 403, "An email proof must be consumed even when the password is wrong.");
  const secondProof = await verifiedAdminProof();
  assert.notEqual(sentAdminCodes.at(-1).subject, firstCodeSubject);
  const adminSession = await api("/api/moderation/session", {
    method: "POST", body: { ...secondProof, password: "test-moderation-password" },
  });
  assert.equal(adminSession.status, 200);
  const { token, expiresAt } = await adminSession.json();
  assert.ok(expiresAt > Date.now());
  assert.equal((await api("/api/moderation/session", {
    method: "POST", body: { ...secondProof, password: "test-moderation-password" },
  })).status, 403, "A verified email proof cannot create two sessions.");

  const moderationReport = await api("/api/moderation/report", {
    method: "POST",
    body: { token, reportId: playerReportData.reportId },
  });
  assert.equal(moderationReport.status, 200);
  const moderationReportData = (await moderationReport.json()).report;
  assert.equal(moderationReportData.target.tag, "alice_chat");
  assert.equal(moderationReportData.canBan, true);
  assert.equal(moderationReportData.canRemove, true);

  assert.equal((await api("/api/reports/player", {
    method: "POST",
    cookie: bobCookie,
    body: { messageId: sentMessage.id, reason: "spam" },
  })).status, 409);
  assert.equal((await api("/api/reports/player", {
    method: "POST",
    cookie: aliceCookie,
    body: { messageId: sentMessage.id, reason: "other" },
  })).status, 400);

  const removePost = await api("/api/moderation/action", {
    method: "POST",
    body: {
      reportId: playerReportData.reportId,
      token,
      action: "remove-message",
    },
  });
  assert.equal(removePost.status, 200);
  assert.equal((await removePost.json()).report.canRemove, false);
  assert.equal((await (await api("/api/chat", { cookie: bobCookie })).json()).messages.length, 0);

  const issueReport = await api("/api/reports/issue", {
    method: "POST",
    cookie: aliceCookie,
    body: {
      category: "display",
      details: "The game canvas looks squeezed on my monitor.",
      gameId: "gridiron",
      device: "desktop",
      viewport: "1920x1080",
    },
  });
  assert.equal(issueReport.status, 201);
  const issueReportData = await issueReport.json();
  assert.equal(issueReportData.emailSent, true);
  assert.equal(sentIssueReports.length, 1);
  assert.equal(sentIssueReports[0].to, "retrorun@schwartzdev.com");
  assert.match(sentIssueReports[0].subject, /^Retro Run issue #[a-f0-9]{12}: Gridiron Dash - /);
  assert.match(sentIssueReports[0].text, /Game: Gridiron Dash/);
  assert.match(sentIssueReports[0].text, /1920x1080/);
  assert.match(sentIssueReports[0].text, /admin\?report=/);

  const inboxResponse = await api("/api/moderation/reports", {
    method: "POST",
    body: { token },
  });
  assert.equal(inboxResponse.status, 200);
  const inbox = await inboxResponse.json();
  assert.equal(inbox.total, 3);
  assert.equal(inbox.openTotal, 2);
  assert.equal(inbox.limited, false);
  assert.equal(inbox.reports.length, 3);
  assert.ok(inbox.reports.some((report) => report.id === playerReportData.reportId));
  assert.ok(inbox.reports.some((report) => report.id === issueReportData.reportId));

  assert.equal((await api("/api/moderation/messages", {
    method: "POST", body: { channel: "direct" },
  })).status, 403, "Private chats must not be public.");
  assert.equal((await api("/api/moderation/accounts", {
    method: "POST", body: {},
  })).status, 403);
  const directMessages = await (await api("/api/moderation/messages", {
    method: "POST", body: { token, channel: "direct", status: "live" },
  })).json();
  assert.equal(directMessages.total, 1);
  assert.equal(directMessages.messages[0].body, "Private hello, Alice!");
  const groupMessages = await (await api("/api/moderation/messages", {
    method: "POST", body: { token, channel: "group", status: "live" },
  })).json();
  assert.equal(groupMessages.total, 1);
  assert.equal(groupMessages.messages[0].body, "Unreported group message");
  const publicMessages = await (await api("/api/moderation/messages", {
    method: "POST", body: { token, channel: "public", status: "deleted" },
  })).json();
  assert.equal(publicMessages.total, 1);
  assert.equal(publicMessages.messages[0].body, "Great run, Bob!");
  const accountSearch = await (await api("/api/moderation/accounts", {
    method: "POST", body: { token, query: "charlie" },
  })).json();
  assert.equal(accountSearch.total, 1);
  assert.equal(accountSearch.users[0].tag, "charlie_chat");
  assert.equal(typeof accountSearch.users[0].saves, "number");
  assert.equal(typeof accountSearch.users[0].posts, "number");
  assert.equal(typeof accountSearch.users[0].lastActive, "number");
  assert.equal(typeof accountSearch.users[0].reportsReceived, "number");
  for (const sort of ["joined", "active", "games", "posts", "reports"]) {
    const sorted = await api("/api/moderation/accounts", {
      method: "POST", body: { token, sort },
    });
    assert.equal(sorted.status, 200, `${sort} sorting must be supported.`);
  }
  assert.equal((await api("/api/moderation/accounts", {
    method: "POST", body: { token, sort: "unsafe SQL" },
  })).status, 400);
  assert.equal((await api("/api/moderation/accounts", {
    method: "POST", body: { token, status: "invalid" },
  })).status, 400);
  assert.equal((await api("/api/moderation/direct-action", {
    method: "POST", body: { action: "remove-message", messageId: privateMessage.id, password: "wrong-password" },
  })).status, 403);
  assert.equal((await api("/api/moderation/direct-action", {
    method: "POST", body: { token, action: "remove-message", messageId: privateMessage.id },
  })).status, 200);
  assert.equal((await api("/api/moderation/direct-action", {
    method: "POST", body: { token, action: "remove-message", messageId: groupMessage.id },
  })).status, 200, "Unreported group posts must be removable directly.");
  const deletedDirect = await (await api("/api/moderation/messages", {
    method: "POST", body: { token, channel: "direct", status: "deleted" },
  })).json();
  assert.equal(deletedDirect.total, 1);
  assert.equal(deletedDirect.messages[0].body, "Private hello, Alice!");
  const deletedGroup = await (await api("/api/moderation/messages", {
    method: "POST", body: { token, channel: "group", status: "deleted" },
  })).json();
  assert.equal(deletedGroup.total, 1);
  assert.equal(deletedGroup.messages[0].body, "Unreported group message");
  assert.equal((await api("/api/moderation/direct-action", {
    method: "POST", body: { token, action: "restore-message", messageId: groupMessage.id },
  })).status, 200);
  assert.equal((await (await api(`/api/friend-chats/messages?conversationId=${groupConversation.id}`, {
    cookie: aliceCookie,
  })).json()).messages.length, 1, "Restored group post must return to its original chat.");
  assert.equal((await (await api(`/api/friend-chats/messages?conversationId=${directConversation.id}`, {
    cookie: bobCookie,
  })).json()).messages.length, 0);
  assert.equal((await api("/api/moderation/direct-action", {
    method: "POST", body: { token, action: "ban-account", userId: accountSearch.users[0].id },
  })).status, 200);
  assert.equal((await api("/api/auth/session", { cookie: charlieCookie })).status, 200);
  assert.deepEqual(await (await api("/api/auth/session", { cookie: charlieCookie })).json(), { authenticated: false });
  assert.equal((await api("/api/moderation/direct-action", {
    method: "POST", body: { token, action: "ban-account", userId: accountSearch.users[0].id },
  })).status, 409);
  const bannedSearch = await (await api("/api/moderation/accounts", {
    method: "POST", body: { token, query: "charlie" },
  })).json();
  assert.equal(bannedSearch.users[0].banned, true);
  assert.equal((await api("/api/moderation/direct-action", {
    method: "POST", body: { token, action: "unban-account", userId: accountSearch.users[0].id },
  })).status, 200);
  const unbannedSearch = await (await api("/api/moderation/accounts", {
    method: "POST", body: { token, query: "charlie" },
  })).json();
  assert.equal(unbannedSearch.users[0].banned, false);
  const signedBackIn = await api("/api/auth/signin", {
    method: "POST", body: { tag: "charlie_chat", password: "test-password-42" },
  });
  assert.equal(signedBackIn.status, 200);
  const newCharlieCookie = signedBackIn.headers.get("set-cookie").split(";")[0];
  assert.equal((await api("/api/moderation/direct-action", {
    method: "POST", body: { token, action: "revoke-sessions", userId: accountSearch.users[0].id },
  })).status, 200);
  assert.deepEqual(await (await api("/api/auth/session", { cookie: newCharlieCookie })).json(), { authenticated: false });
  assert.equal((await api("/api/moderation/messages", {
    method: "POST", body: { token: "not-a-session", channel: "direct" },
  })).status, 403);

  for (let index = 0; index < 6; index += 1) {
    assert.equal((await api("/api/chat", {
      method: "POST",
      cookie: aliceCookie,
      body: { message: `Message ${index + 2}` },
    })).status, 201);
  }
  assert.equal((await api("/api/chat", {
    method: "POST",
    cookie: aliceCookie,
    body: { message: "One message too many" },
  })).status, 429);

  const banAccount = await api("/api/moderation/action", {
    method: "POST",
    body: {
      reportId: playerReportData.reportId,
      token,
      action: "ban-account",
    },
  });
  assert.equal(banAccount.status, 200);
  assert.equal((await banAccount.json()).report.target.banned, true);
  assert.deepEqual(await (await api("/api/auth/session", { cookie: aliceCookie })).json(), {
    authenticated: false,
  });
  assert.equal((await api("/api/auth/signin", {
    method: "POST",
    body: { tag: "alice_chat", password: "test-password-42" },
  })).status, 403);
  assert.equal((await api("/api/chat", { cookie: aliceCookie })).status, 401);
  const searchAfterBan = await (await api("/api/social/search?q=alice", {
    cookie: bobCookie,
  })).json();
  assert.equal(searchAfterBan.players.length, 0);

  assert.equal((await api("/api/moderation/message/send", {
    method: "POST", cookie: bobCookie,
    body: { channel: "public", message: "Official test announcement" },
  })).status, 403, "Only admin sessions may send official messages.");
  assert.equal((await api("/api/moderation/message/send", {
    method: "POST", body: { token, channel: "direct", recipientTag: "missing_player", message: "Hello" },
  })).status, 404);
  const officialPublic = await api("/api/moderation/message/send", {
    method: "POST", body: { token, channel: "public", message: "Official test announcement" },
  });
  assert.equal(officialPublic.status, 201);
  const publicAdminMessage = (await (await api("/api/chat", { cookie: bobCookie })).json()).messages
    .find((entry) => entry.body === "Official test announcement");
  assert.equal(publicAdminMessage.username, "Retro Run Admin");
  assert.equal(publicAdminMessage.tag, "admin");
  assert.equal(publicAdminMessage.official, true);
  assert.equal(publicAdminMessage.mine, false);
  const officialDm = await api("/api/moderation/message/send", {
    method: "POST", body: { token, channel: "direct", recipientTag: "bob_chat", message: "Hello from Admin" },
  });
  assert.equal(officialDm.status, 201);
  const adminDm = await officialDm.json();
  const bobChats = await (await api("/api/friend-chats", { cookie: bobCookie })).json();
  assert.ok(bobChats.conversations.some((entry) => entry.id === adminDm.conversationId && entry.members.includes("admin")));
  const bobDmMessages = await (await api(`/api/friend-chats/messages?conversationId=${adminDm.conversationId}`, {
    cookie: bobCookie,
  })).json();
  assert.equal(bobDmMessages.messages[0].username, "Retro Run Admin");
  assert.equal(bobDmMessages.messages[0].tag, "admin");
  assert.equal(bobDmMessages.messages[0].official, true);
  assert.equal((await api("/api/friend-chats/messages", {
    method: "POST", cookie: bobCookie,
    body: { conversationId: adminDm.conversationId, message: "Thanks, Admin" },
  })).status, 201);
  const officialDmAgain = await api("/api/moderation/message/send", {
    method: "POST", body: { token, channel: "direct", recipientTag: "bob_chat", message: "You're welcome" },
  });
  assert.equal((await officialDmAgain.json()).conversationId, adminDm.conversationId);
  const adminMessages = await (await api("/api/moderation/messages", {
    method: "POST", body: { token, channel: "direct", status: "live" },
  })).json();
  assert.ok(adminMessages.messages.some((entry) => entry.username === "Retro Run Admin" && entry.tag === "admin"));

  const reviewed = await api("/api/moderation/action", {
    method: "POST", body: { token, reportId: issueReportData.reportId, action: "mark-reviewed" },
  });
  assert.equal(reviewed.status, 200);
  assert.equal((await reviewed.json()).report.actions[0].action, "mark-reviewed");
  const activity = await (await api("/api/moderation/activity", {
    method: "POST", body: { token },
  })).json();
  assert.ok(activity.actions.some((entry) => entry.action === "restore-message"));
  assert.ok(activity.actions.some((entry) => entry.action === "unban-account"));
  assert.ok(activity.actions.some((entry) => entry.action === "revoke-sessions"));
  assert.ok(activity.actions.some((entry) => entry.action === "mark-reviewed"));
  assert.equal((await api("/api/moderation/activity", {
    method: "POST", body: {},
  })).status, 403);

  assert.equal((await api("/api/moderation/account/delete", {
    method: "POST", body: { userId: accountSearch.users[0].id, confirmTag: "charlie_chat", password: "test-moderation-password" },
  })).status, 403, "Account deletion must require an admin session.");
  assert.equal((await api("/api/moderation/account/delete", {
    method: "POST", body: { token, userId: accountSearch.users[0].id, confirmTag: "wrong", password: "test-moderation-password" },
  })).status, 400, "Account deletion must require the exact tag.");
  assert.equal((await api("/api/moderation/account/delete", {
    method: "POST", body: { token, userId: accountSearch.users[0].id, confirmTag: "charlie_chat", password: "wrong" },
  })).status, 401, "Account deletion must require the admin password again.");
  sql.exec("INSERT INTO saves (user_id, payload, updated_at) VALUES (?, ?, ?)", accountSearch.users[0].id, "{}", Date.now());
  sql.exec(
    `INSERT INTO leaderboard_entries
     (id, user_id, username, client_entry_id, played_at, submitted_at, publish_at,
      game_id, game_name, season, week, game_score, player_score, franchise_score)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    crypto.randomUUID(), accountSearch.users[0].id, "Charlie Runner", "delete-test",
    Date.now(), Date.now(), Date.now(), "gridiron", "Gridiron Dash", 1, 1, 100, 100, 100
  );
  assert.equal((await api("/api/moderation/account/delete", {
    method: "POST", body: { token, userId: accountSearch.users[0].id, confirmTag: "charlie_chat", password: "test-moderation-password" },
  })).status, 200);
  assert.equal((await (await api("/api/moderation/accounts", {
    method: "POST", body: { token, query: "charlie" },
  })).json()).total, 0);
  assert.equal(Number(sql.exec("SELECT COUNT(*) AS count FROM users WHERE id = ?", accountSearch.users[0].id).toArray()[0].count), 0);
  assert.equal(Number(sql.exec("SELECT COUNT(*) AS count FROM saves WHERE user_id = ?", accountSearch.users[0].id).toArray()[0].count), 0);
  assert.equal(Number(sql.exec("SELECT COUNT(*) AS count FROM leaderboard_entries WHERE user_id = ?", accountSearch.users[0].id).toArray()[0].count), 0);
  assert.equal(Number(sql.exec("SELECT COUNT(*) AS count FROM friend_messages WHERE user_id = ?", accountSearch.users[0].id).toArray()[0].count), 0);
  assert.equal(Number(sql.exec("SELECT COUNT(*) AS count FROM friend_conversation_members WHERE user_id = ?", accountSearch.users[0].id).toArray()[0].count), 0);
  assert.doesNotMatch(sql.exec("SELECT title FROM friend_conversations WHERE id = ?", groupConversation.id).toArray()[0].title, /charlie_chat/i);
  assert.equal(Number(sql.exec("SELECT COUNT(*) AS count FROM follows WHERE follower_user_id = ? OR followed_user_id = ?", accountSearch.users[0].id, accountSearch.users[0].id).toArray()[0].count), 0);
  assert.ok((await (await api("/api/moderation/activity", {
    method: "POST", body: { token },
  })).json()).actions.some((entry) => entry.action === "delete-account"));

  assert.equal((await api("/api/moderation/session/revoke", {
    method: "POST", body: { token },
  })).status, 200);
  assert.equal((await api("/api/moderation/reports", {
    method: "POST", body: { token },
  })).status, 403, "Signing out must revoke report access.");

  const storedReports = sql.exec(
    "SELECT report_type, email_status FROM community_reports ORDER BY created_at"
  ).toArray().map((report) => ({ ...report }));
  assert.deepEqual(storedReports, [
    { report_type: "player", email_status: "sent" },
    { report_type: "player", email_status: "sent" },
    { report_type: "issue", email_status: "sent" },
  ]);
  const officialReport = await api("/api/reports/player", {
    method: "POST", cookie: bobCookie,
    body: { messageId: publicAdminMessage.id, reason: "other", details: "Admin message review test." },
  });
  assert.equal(officialReport.status, 201);
  const officialReportId = (await officialReport.json()).reportId;
  const thirdProof = await verifiedAdminProof();
  const limitedCodeRequest = await api("/api/moderation/code/request", {
    method: "POST", body: {},
  });
  assert.equal(limitedCodeRequest.status, 429, "Delivered emails must be rate-limited.");
  assert.ok(Number(limitedCodeRequest.headers.get("Retry-After")) > 0);
  const deliveredRateKey = await store.rateKey(
    new Request("https://retrorun.test/api/moderation/code/request"),
    "moderation-code-delivery-v2"
  );
  sql.exec("UPDATE auth_limits SET reset_at = ? WHERE rate_key = ?", Date.now() + 70_000, deliveredRateKey);
  const shorterWait = await api("/api/moderation/code/request", { method: "POST", body: {} });
  assert.equal(shorterWait.status, 429);
  assert.match((await shorterWait.json()).error, /Try again in 2 minutes/);
  const adminSessionAgain = await api("/api/moderation/session", {
    method: "POST", body: { ...thirdProof, password: "test-moderation-password" },
  });
  const freshAdminToken = (await adminSessionAgain.json()).token;
  const officialReportView = (await (await api("/api/moderation/report", {
    method: "POST", body: { token: freshAdminToken, reportId: officialReportId },
  })).json()).report;
  assert.equal(officialReportView.target.tag, "admin");
  assert.equal(officialReportView.canBan, false);
  assert.equal((await api("/api/moderation/action", {
    method: "POST", body: { token: freshAdminToken, reportId: officialReportId, action: "ban-account" },
  })).status, 403);

  sql.exec("DELETE FROM auth_limits");
  const expiredRequest = await api("/api/moderation/code/request", { method: "POST", body: {} });
  const { challengeId: expiredId } = await expiredRequest.json();
  const expiredCode = sentAdminCodes.at(-1).text.match(/\b\d{8}\b/)[0];
  sql.exec("UPDATE admin_challenges SET expires_at = ? WHERE id = ?", Date.now() - 1, expiredId);
  assert.equal((await api("/api/moderation/code/verify", {
    method: "POST", body: { challengeId: expiredId, code: expiredCode },
  })).status, 401, "Expired email codes must be rejected.");

  const lockedRequest = await api("/api/moderation/code/request", { method: "POST", body: {} });
  const { challengeId: lockedId } = await lockedRequest.json();
  const lockedCode = sentAdminCodes.at(-1).text.match(/\b\d{8}\b/)[0];
  const badCode = lockedCode === "00000000" ? "00000001" : "00000000";
  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.equal((await api("/api/moderation/code/verify", {
      method: "POST", body: { challengeId: lockedId, code: badCode },
    })).status, 401);
  }
  assert.equal((await api("/api/moderation/code/verify", {
    method: "POST", body: { challengeId: lockedId, code: lockedCode },
  })).status, 401, "The right code must not work after five wrong guesses.");

  sql.exec("DELETE FROM auth_limits");
  const workingEmailBinding = store.env.ADMIN_ACCESS_EMAIL;
  store.env.ADMIN_ACCESS_EMAIL = { async send() { throw new Error("Destination is not verified"); } };
  const previousConsoleError = console.error;
  let failedDelivery;
  try {
    console.error = () => {};
    failedDelivery = await api("/api/moderation/code/request", { method: "POST", body: {} });
  } finally {
    console.error = previousConsoleError;
    store.env.ADMIN_ACCESS_EMAIL = workingEmailBinding;
  }
  assert.equal(failedDelivery.status, 503);
  assert.equal((await api("/api/moderation/code/request", {
    method: "POST", body: {},
  })).status, 200, "A rejected email must not use up a successful-send slot.");
  console.log("Retro Run Locker Room, friend chat, and report tests passed.");
} finally {
  database.close();
}
