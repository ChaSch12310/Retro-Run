let activeReportId = new URLSearchParams(location.search).get("report") || "";
const statusElement = document.getElementById("moderationStatus");
const inboxPanel = document.getElementById("moderationInbox");
const inboxCountElement = document.getElementById("moderationInboxCount");
const inboxListElement = document.getElementById("moderationInboxList");
const openCountElement = document.getElementById("moderationOpenCount");
const handledListElement = document.getElementById("moderationHandledList");
const handledCountElement = document.getElementById("moderationHandledCount");
const inboxNoteElement = document.getElementById("moderationInboxNote");
const reportPanel = document.getElementById("moderationReport");
const typeElement = document.getElementById("moderationType");
const reportIdElement = document.getElementById("moderationReportId");
const dateElement = document.getElementById("moderationDate");
const detailsElement = document.getElementById("moderationDetails");
const actionsElement = document.getElementById("moderationActions");
const removeButton = document.getElementById("moderationRemoveButton");
const banButton = document.getElementById("moderationBanButton");
const reviewButton = document.getElementById("moderationReviewButton");
const backButton = document.getElementById("moderationBackButton");
const adminTabs = {
  overview: document.getElementById("adminOverviewTab"),
  reports: document.getElementById("adminReportsTab"),
  messages: document.getElementById("adminMessagesTab"),
  compose: document.getElementById("adminComposeTab"),
  accounts: document.getElementById("adminAccountsTab"),
  activity: document.getElementById("adminActivityTab"),
};
const adminGate = document.getElementById("adminGate");
const adminWorkspace = document.getElementById("adminWorkspace");
const adminSignOut = document.getElementById("adminSignOut");
const confirmDialog = document.getElementById("adminConfirmDialog");
const deleteDialog = document.getElementById("adminDeleteDialog");
const gateStatus = document.getElementById("adminGateStatus");
const cooldownElement = document.getElementById("adminCodeCooldown");
const codeRequestForm = document.getElementById("adminCodeRequestForm");
const codeRequestButton = codeRequestForm.querySelector('[type="submit"]');
const codeVerifyForm = document.getElementById("adminCodeVerifyForm");
const passwordForm = document.getElementById("adminPasswordForm");
const CODE_RETRY_KEY = "retro-run-admin-code-retry-until";
let codeRetryUntil = 0;
let codeRetryTimer = null;
let challengeId = "";
let verificationToken = "";
const adminPanels = {
  overview: document.getElementById("adminOverviewPanel"),
  messages: document.getElementById("adminMessagesPanel"),
  compose: document.getElementById("adminComposePanel"),
  accounts: document.getElementById("adminAccountsPanel"),
  activity: document.getElementById("adminActivityPanel"),
};
const messagesList = document.getElementById("adminMessagesList");
const accountsList = document.getElementById("adminAccountsList");
const activityList = document.getElementById("adminActivityList");
let adminToken = "";
let adminExpiresAt = 0;
let adminSection = "overview";
let messageStatus = "live";
let messageOffset = 0;
let accountOffset = 0;
let activityOffset = 0;
let accountQuery = "";
let accountStatus = "all";
let accountSort = "joined";
let pendingDeleteAccount = null;

function addDetail(label, value) {
  if (value === undefined || value === null || value === "") return;
  const term = document.createElement("dt");
  const description = document.createElement("dd");
  term.textContent = label;
  description.textContent = String(value);
  detailsElement.append(term, description);
}

function renderReport(report) {
  activeReportId = report.id;
  history.replaceState(null, "", `?report=${encodeURIComponent(report.id)}`);
  inboxPanel.hidden = true;
  reportPanel.hidden = false;
  typeElement.textContent = report.type === "player" ? "Player Report" : "Game Issue";
  reportIdElement.textContent = `Report ${report.id.slice(0, 8)}`;
  dateElement.textContent = new Date(report.createdAt).toLocaleString();
  detailsElement.replaceChildren();
  addDetail("Reported by", report.reporter);
  if (report.target) {
    addDetail("Reported player", `${report.target.username} (@${report.target.tag})`);
    addDetail("Account status", report.target.banned ? "Banned" : "Active");
  }
  addDetail("Reason", report.reason);
  addDetail("Details", report.details || "None provided");
  addDetail("Location", report.context?.messageLocation);
  addDetail("Post", report.context?.message);
  addDetail("Game", report.context?.gameName);
  addDetail("Device", report.context?.device);
  addDetail("Viewport", report.context?.viewport);
  addDetail(
    "Actions taken",
    report.actions.length
      ? report.actions.map((action) => ({ "ban-account": "Account banned", "remove-message": "Post removed", "mark-reviewed": "Reviewed" })[action.action] || action.action).join(", ")
      : "None"
  );
  actionsElement.hidden = false;
  reviewButton.disabled = report.actions.length > 0;
  removeButton.hidden = report.type !== "player";
  banButton.hidden = report.type !== "player";
  removeButton.disabled = !report.canRemove;
  banButton.disabled = !report.canBan;
  statusElement.textContent = report.type === "player"
    ? "Review the report carefully before taking action."
    : "This game issue is ready for review. No player action is attached to it.";
}

function reportSummary(report) {
  if (report.type === "player") {
    return report.target
      ? `${report.target.username} (@${report.target.tag})`
      : "Reported player";
  }
  return report.context?.gameName || "Retro Run Arcade";
}

function createInboxItem(report) {
  const button = document.createElement("button");
  const heading = document.createElement("span");
  const summary = document.createElement("strong");
  const meta = document.createElement("span");
  const state = document.createElement("span");
  const handled = report.actions.length > 0;
  button.type = "button";
  button.className = `moderation-inbox-item${handled ? " handled" : ""}`;
  heading.className = "moderation-inbox-item-heading";
  summary.textContent = reportSummary(report);
  meta.textContent = `${report.type === "player" ? "Player" : "Game issue"} · ${report.reason} · ${new Date(report.createdAt).toLocaleString()}`;
  state.className = `moderation-inbox-state${handled ? " handled" : ""}`;
  state.textContent = handled ? "Dealt With" : "Open";
  heading.append(summary, state);
  button.append(heading, meta);
  button.addEventListener("click", async () => {
    statusElement.textContent = "Opening report...";
    try {
      if (adminSection !== "reports") await selectAdminSection("reports");
      activeReportId = report.id;
      await loadReport();
    } catch (error) {
      statusElement.textContent = error.message;
    }
  });
  return button;
}

function renderInboxList(target, reports, emptyMessage) {
  target.replaceChildren();
  if (!reports.length) {
    const empty = document.createElement("p");
    empty.className = "moderation-inbox-empty";
    empty.textContent = emptyMessage;
    target.append(empty);
    return;
  }
  target.append(...reports.map(createInboxItem));
}

function renderInbox(reports, total, limited) {
  const openReports = reports.filter((report) => report.actions.length === 0);
  const handledReports = reports.filter((report) => report.actions.length > 0);
  inboxCountElement.textContent = `${total} ${total === 1 ? "report" : "reports"}`;
  openCountElement.textContent = String(openReports.length);
  handledCountElement.textContent = String(handledReports.length);
  renderInboxList(inboxListElement, openReports, "No reports need review.");
  renderInboxList(handledListElement, handledReports, "No reports have been dealt with yet.");
  inboxNoteElement.hidden = !limited;
  inboxNoteElement.textContent = limited ? "Showing the newest 250 reports." : "";
}

function setGateStep(step) {
  codeRequestForm.hidden = step !== "email";
  codeVerifyForm.hidden = step !== "code";
  passwordForm.hidden = step !== "password";
  document.querySelectorAll("[data-admin-step]").forEach((item) => {
    item.classList.toggle("active", item.dataset.adminStep === step);
  });
}

function updateCodeRetryCountdown() {
  const seconds = Math.max(0, Math.ceil((codeRetryUntil - Date.now()) / 1000));
  if (seconds === 0) {
    if (codeRetryTimer) clearInterval(codeRetryTimer);
    codeRetryTimer = null;
    codeRetryUntil = 0;
    cooldownElement.hidden = true;
    codeRequestButton.disabled = false;
    try { sessionStorage.removeItem(CODE_RETRY_KEY); } catch { /* Storage may be unavailable. */ }
    if (!adminGate.hidden && !codeRequestForm.hidden) gateStatus.textContent = "You can request a new code now.";
    return;
  }
  const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
  const remainingSeconds = String(seconds % 60).padStart(2, "0");
  cooldownElement.textContent = `Try again in ${minutes}:${remainingSeconds}`;
  cooldownElement.hidden = false;
  codeRequestButton.disabled = true;
}

function startCodeRetryCountdown(deadline) {
  codeRetryUntil = deadline;
  if (codeRetryTimer) clearInterval(codeRetryTimer);
  try { sessionStorage.setItem(CODE_RETRY_KEY, String(deadline)); } catch { /* Storage may be unavailable. */ }
  updateCodeRetryCountdown();
  if (codeRetryUntil > Date.now()) codeRetryTimer = setInterval(updateCodeRetryCountdown, 1000);
}

function showGate(message = "Request a new email code to continue.") {
  adminToken = "";
  adminExpiresAt = 0;
  challengeId = "";
  verificationToken = "";
  adminWorkspace.hidden = true;
  adminGate.hidden = false;
  adminSignOut.hidden = true;
  document.getElementById("adminCode").value = "";
  document.getElementById("adminPassword").value = "";
  setGateStep("email");
  document.body.classList.remove("admin-accounts-fullscreen");
  if (deleteDialog.open) deleteDialog.close();
  gateStatus.textContent = message;
  if (codeRetryUntil > Date.now()) gateStatus.textContent = "Code requests are limited. Watch the countdown below.";
}

function confirmAdminAction(description) {
  document.getElementById("adminConfirmText").textContent = `Are you sure you want to ${description}? This action will be recorded.`;
  confirmDialog.returnValue = "cancel";
  confirmDialog.showModal();
  return new Promise((resolve) => {
    confirmDialog.addEventListener("close", () => resolve(confirmDialog.returnValue === "confirm"), { once: true });
  });
}

async function callModerationApi(path, body = {}) {
  const protectedRoute = ![
    "/api/moderation/session",
    "/api/moderation/code/request",
    "/api/moderation/code/verify",
  ].includes(path);
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(protectedRoute ? { token: adminToken, ...body } : body),
  });
  if (response.status === 401 && path === "/api/moderation/session") {
    location.replace("/");
    return null;
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 403 && path === "/api/moderation/session") {
    showGate(data.error || "Email verification expired. Request a new code.");
  }
  if (response.status === 403 && protectedRoute && /Admin session|Sign in again/.test(data.error || "")) {
    showGate("Your admin session ended. Request a new email code to continue.");
  }
  if (!response.ok) {
    const error = new Error(data.error || "The admin request could not be completed.");
    if (path === "/api/moderation/code/request" && response.status === 429) {
      const seconds = Number(response.headers.get("Retry-After"));
      if (Number.isFinite(seconds) && seconds > 0) error.retryAfterSeconds = seconds;
    }
    throw error;
  }
  return data;
}

async function loadReport() {
  const data = await callModerationApi("/api/moderation/report", {
    reportId: activeReportId,
  });
  if (data) renderReport(data.report);
}

async function loadInbox() {
  const data = await callModerationApi("/api/moderation/reports", {});
  if (data) renderInbox(data.reports, data.total, data.limited);
}

function showInbox() {
  activeReportId = "";
  history.replaceState(null, "", location.pathname);
  reportPanel.hidden = true;
  inboxPanel.hidden = false;
  statusElement.textContent = "Select any current or previous report to review it.";
}

async function performAction(action) {
  const label = action === "ban-account" ? "ban this account" : action === "mark-reviewed" ? "mark this report reviewed" : "take down this post";
  if (!await confirmAdminAction(label)) return;
  statusElement.textContent = "Applying moderation action...";
  try {
    const data = await callModerationApi("/api/moderation/action", {
      reportId: activeReportId,
      action,
    });
    if (data) {
      renderReport(data.report);
      await loadInbox();
      inboxPanel.hidden = true;
      statusElement.textContent = action === "ban-account"
        ? "Account banned. All of its active sign-ins were ended."
        : action === "mark-reviewed" ? "Report marked reviewed." : "Post taken down.";
    }
  } catch (error) {
    statusElement.textContent = error.message;
  }
}

removeButton.addEventListener("click", () => performAction("remove-message"));
banButton.addEventListener("click", () => performAction("ban-account"));
reviewButton.addEventListener("click", () => performAction("mark-reviewed"));
backButton.addEventListener("click", showInbox);

async function startModerationInbox() {
  if (activeReportId) {
    const reportId = activeReportId;
    await selectAdminSection("reports");
    activeReportId = reportId;
    try { await loadReport(); } catch (error) { statusElement.textContent = error.message; }
  } else await selectAdminSection("overview");
}

function adminText(tag, value, className = "") {
  const element = document.createElement(tag);
  element.textContent = String(value);
  if (className) element.className = className;
  return element;
}

function appendEmpty(container, message) {
  container.replaceChildren(adminText("p", message, "moderation-inbox-empty"));
}

async function loadAdminOverview() {
  const refresh = document.getElementById("adminOverviewRefresh");
  refresh.disabled = true;
  try {
    const [reports, live, deleted, accounts] = await Promise.all([
      adminRead("/api/moderation/reports", {}),
      adminRead("/api/moderation/messages", { status: "live", channel: "all", offset: 0 }),
      adminRead("/api/moderation/messages", { status: "deleted", channel: "all", offset: 0 }),
      adminRead("/api/moderation/accounts", { query: "", offset: 0 }),
    ]);
    document.getElementById("adminStatOpenReports").textContent = reports.openTotal;
    document.getElementById("adminStatMessages").textContent = live.total;
    document.getElementById("adminStatRemoved").textContent = deleted.total;
    document.getElementById("adminStatAccounts").textContent = accounts.total;

    const recentReports = document.getElementById("adminRecentReports");
    recentReports.replaceChildren();
    const openReports = reports.reports.filter((report) => !report.actions.length);
    if (!openReports.length) appendEmpty(recentReports, "No open reports right now.");
    else recentReports.append(...openReports.slice(0, 5).map(createInboxItem));

    const recentMessages = document.getElementById("adminRecentMessages");
    recentMessages.replaceChildren();
    if (!live.messages.length) appendEmpty(recentMessages, "No live messages yet.");
    for (const message of live.messages.slice(0, 5)) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "admin-activity-item";
      const label = message.channel === "public" ? "Locker Room" : message.channel === "direct" ? "DM" : "Group";
      item.append(
        adminText("strong", `${message.username} (@${message.tag})`),
        adminText("span", `${label} · ${new Date(message.createdAt).toLocaleString()}`),
        adminText("p", message.body)
      );
      item.addEventListener("click", () => selectAdminSection("messages"));
      recentMessages.append(item);
    }
    document.getElementById("adminOverviewUpdated").textContent = `Updated ${new Date().toLocaleString()} · Open reports shown from the newest ${reports.reports.length}${reports.limited ? " of 250+" : ""} reports.`;
    statusElement.textContent = "Overview is up to date. Choose a section to review or take action.";
  } finally {
    refresh.disabled = false;
  }
}

async function adminRead(path, filters) {
  return callModerationApi(path, filters);
}

function setPageControls(prefix, offset, data) {
  document.getElementById(`${prefix}Previous`).disabled = offset === 0;
  document.getElementById(`${prefix}Next`).disabled = offset + (data.messages?.length || data.users?.length || data.actions?.length || 0) >= data.total;
  document.getElementById(`${prefix}Page`).textContent = `${data.total ? offset + 1 : 0}-${Math.min(offset + data.pageSize, data.total)} of ${data.total}`;
}

async function directAction(action, targetId, description) {
  if (!await confirmAdminAction(description)) return;
  statusElement.textContent = "Applying moderation action...";
  try {
    const data = await callModerationApi("/api/moderation/direct-action", {
      action,
      ...(["ban-account", "unban-account", "revoke-sessions"].includes(action) ? { userId: targetId } : { messageId: targetId }),
    });
    if (!data) return;
    statusElement.textContent = ({
      "ban-account": "Account banned.",
      "unban-account": "Account unbanned.",
      "revoke-sessions": "Player signed out on all devices.",
      "remove-message": "Post taken down and archived.",
      "restore-message": "Post restored to its original chat.",
    })[action];
    if (adminSection === "messages") await loadAdminMessages();
    else await loadAdminAccounts();
  } catch (error) {
    statusElement.textContent = error.message;
  }
}

async function loadAdminMessages() {
  const channel = document.getElementById("adminChannel").value;
  const data = await adminRead("/api/moderation/messages", {
    status: messageStatus, channel, offset: messageOffset,
  });
  document.getElementById("adminMessagesCount").textContent = `${data.total} messages`;
  messagesList.replaceChildren();
  if (!data.messages.length) appendEmpty(messagesList, "No messages in this view.");
  for (const message of data.messages) {
    const card = document.createElement("article");
    card.className = "admin-list-card";
    const heading = document.createElement("div");
    heading.className = "admin-list-heading";
    heading.append(
      adminText("strong", `${message.username} (@${message.tag})`),
      adminText("span", `${message.channel === "public" ? "Locker Room" : message.channel === "direct" ? "DM" : "Group"} · ${new Date(message.createdAt).toLocaleString()}`)
    );
    card.append(heading, adminText("p", message.body));
    if (message.conversation) card.append(adminText("small", `Chat: ${message.conversation}`));
    if (message.deletedAt) card.append(adminText("small", `Taken down: ${new Date(message.deletedAt).toLocaleString()}`));
    const action = messageStatus === "live" ? "remove-message" : "restore-message";
    const button = adminText("button", messageStatus === "live" ? "Take Down Post" : "Restore Post", "secondary-button" + (messageStatus === "live" ? " danger-button" : ""));
    button.type = "button";
    button.addEventListener("click", () => directAction(action, message.id, messageStatus === "live" ? "take down this post" : "restore this post to its original chat"));
    card.append(button);
    messagesList.append(card);
  }
  setPageControls("adminMessages", messageOffset, data);
}

async function loadAdminAccounts() {
  const data = await adminRead("/api/moderation/accounts", { query: accountQuery, status: accountStatus, sort: accountSort, offset: accountOffset });
  if (accountOffset >= data.total && accountOffset > 0) {
    accountOffset = Math.max(0, accountOffset - 50);
    return loadAdminAccounts();
  }
  document.getElementById("adminAccountsCount").textContent = `${data.total} accounts`;
  accountsList.replaceChildren();
  if (!data.users.length) {
    const row = document.createElement("tr");
    const cell = adminText("td", "No accounts found.", "admin-account-empty");
    cell.colSpan = 12;
    row.append(cell);
    accountsList.append(row);
  }
  for (const user of data.users) {
    const row = document.createElement("tr");
    const name = document.createElement("td");
    name.className = "admin-account-name";
    name.append(adminText("strong", user.username), adminText("small", `@${user.tag}`));
    const status = document.createElement("td");
    const statusBadge = adminText("span", user.banned ? "Banned" : "Active", `admin-account-status ${user.banned ? "banned" : "active"}`);
    if (user.banned && user.banReason) statusBadge.title = user.banReason;
    status.append(statusBadge);
    const actions = document.createElement("details");
    actions.className = "admin-account-actions";
    actions.append(adminText("summary", "Actions"));
    const actionMenu = document.createElement("div");
    if (!user.banned) {
      const messagePlayer = adminText("button", "Message Player", "secondary-button");
      messagePlayer.type = "button";
      messagePlayer.addEventListener("click", () => {
        document.getElementById("adminComposeChannel").value = "direct";
        document.getElementById("adminComposeRecipient").value = user.tag;
        document.getElementById("adminComposeRecipientRow").hidden = false;
        selectAdminSection("compose");
        document.getElementById("adminComposeMessage").focus();
      });
      actionMenu.append(messagePlayer);
    }
    const accountAction = user.banned ? "unban-account" : "ban-account";
    const accountButton = adminText("button", user.banned ? "Unban" : "Ban Account", "secondary-button" + (user.banned ? "" : " danger-button"));
    accountButton.type = "button";
    accountButton.addEventListener("click", () => directAction(accountAction, user.id, `${user.banned ? "unban" : "ban"} @${user.tag}`));
    actionMenu.append(accountButton);
    if (!user.banned) {
      const revoke = adminText("button", "Sign Out Devices", "secondary-button");
      revoke.type = "button";
      revoke.addEventListener("click", () => directAction("revoke-sessions", user.id, `sign @${user.tag} out on all devices`));
      actionMenu.append(revoke);
    }
    const remove = adminText("button", "Delete Account", "secondary-button danger-button");
    remove.type = "button";
    remove.addEventListener("click", () => {
      pendingDeleteAccount = user;
      document.getElementById("adminDeleteDescription").textContent = `Permanently delete ${user.username} (@${user.tag})?`;
      document.getElementById("adminDeleteTag").value = "";
      document.getElementById("adminDeletePassword").value = "";
      document.getElementById("adminDeleteStatus").textContent = "";
      deleteDialog.showModal();
      document.getElementById("adminDeleteTag").focus();
    });
    actionMenu.append(remove);
    actions.append(actionMenu);
    const actionCell = document.createElement("td");
    actionCell.append(actions);
    row.append(
      name,
      status,
      adminText("td", new Date(user.createdAt).toLocaleDateString()),
      adminText("td", user.lastActive > user.createdAt ? new Date(user.lastActive).toLocaleDateString() : "Not yet"),
      adminText("td", user.games),
      adminText("td", user.saves),
      adminText("td", user.posts),
      adminText("td", user.reportsReceived),
      adminText("td", user.reportsFiled),
      adminText("td", user.followers),
      adminText("td", user.sessions),
      actionCell
    );
    accountsList.append(row);
  }
  document.querySelectorAll("[data-account-sort]").forEach((button) => {
    const selected = button.dataset.accountSort === accountSort;
    button.parentElement.setAttribute("aria-sort", selected ? "descending" : "none");
    button.querySelector("span").textContent = selected ? "↓" : "";
  });
  setPageControls("adminAccounts", accountOffset, data);
}

async function loadAdminActivity() {
  const data = await adminRead("/api/moderation/activity", { offset: activityOffset });
  document.getElementById("adminActivityCount").textContent = `${data.total} actions`;
  activityList.replaceChildren();
  if (!data.actions.length) appendEmpty(activityList, "No admin actions recorded yet.");
  for (const action of data.actions) {
    const card = document.createElement("article");
    card.className = "admin-list-card";
    const title = ({
      "ban-account": "Account banned", "unban-account": "Account unbanned",
      "revoke-sessions": "Sessions ended", "remove-message": "Post removed",
      "restore-message": "Post restored", "mark-reviewed": "Report reviewed",
      "delete-account": "Account deleted",
      "send-public-message": "Public admin message", "send-direct-message": "Admin DM sent",
    })[action.action] || action.action;
    card.append(adminText("strong", title), adminText("small", `${action.source === "report" ? "Report action" : "Direct action"} · ${new Date(action.createdAt).toLocaleString()}`));
    if (action.reportId) card.append(adminText("small", `Report ${action.reportId.slice(0, 8)}`));
    if (action.targetUserId) card.append(adminText("small", `Account ${action.targetUserId.slice(0, 8)}`));
    if (action.messageId) card.append(adminText("small", `Post ${action.messageId.slice(0, 8)}`));
    activityList.append(card);
  }
  setPageControls("adminActivity", activityOffset, data);
}

async function selectAdminSection(section) {
  if (!adminToken || adminExpiresAt <= Date.now()) {
    showGate("Your admin session ended. Request a new email code to continue.");
    return;
  }
  adminSection = section;
  document.body.classList.toggle("admin-accounts-fullscreen", section === "accounts");
  for (const [name, tab] of Object.entries(adminTabs)) {
    tab.classList.toggle("active", name === section);
    if (name === section) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  }
  for (const panel of Object.values(adminPanels)) panel.hidden = true;
  inboxPanel.hidden = true;
  reportPanel.hidden = true;
  if (section === "overview") {
    adminPanels.overview.hidden = false;
    statusElement.textContent = "Loading activity overview...";
    try { await loadAdminOverview(); } catch (error) { statusElement.textContent = error.message; }
    return;
  }
  if (section === "reports") {
    showInbox();
    try {
      await loadInbox();
    } catch (error) {
      statusElement.textContent = error.message;
    }
    return;
  }
  adminPanels[section].hidden = false;
  if (section === "compose") {
    statusElement.textContent = "Compose a message from Retro Run Admin (@admin).";
    return;
  }
  statusElement.textContent = section === "messages" ? "Reviewing chat messages." : section === "accounts" ? "Reviewing player accounts." : "Reviewing admin activity.";
  try {
    if (section === "messages") await loadAdminMessages();
    else if (section === "accounts") await loadAdminAccounts();
    else await loadAdminActivity();
  } catch (error) {
    statusElement.textContent = error.message;
  }
}

Object.entries(adminTabs).forEach(([section, tab]) => tab.addEventListener("click", () => selectAdminSection(section)));
document.querySelectorAll("[data-admin-section]").forEach((button) => button.addEventListener("click", () => {
  if (button.dataset.adminStatus) {
    messageStatus = button.dataset.adminStatus;
    document.getElementById("adminLiveButton").classList.toggle("active", messageStatus === "live");
    document.getElementById("adminDeletedButton").classList.toggle("active", messageStatus === "deleted");
  }
  selectAdminSection(button.dataset.adminSection);
}));
document.getElementById("adminOverviewRefresh").addEventListener("click", async () => {
  try { await loadAdminOverview(); } catch (error) { statusElement.textContent = error.message; }
});
document.getElementById("adminComposeChannel").addEventListener("change", (event) => {
  document.getElementById("adminComposeRecipientRow").hidden = event.target.value !== "direct";
});
document.getElementById("adminComposeMessage").addEventListener("input", (event) => {
  document.getElementById("adminComposeCount").textContent = `${event.target.value.length} / 180`;
});
document.getElementById("adminComposeForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const channel = document.getElementById("adminComposeChannel").value;
  const recipientTag = document.getElementById("adminComposeRecipient").value.trim().replace(/^@/, "");
  const messageInput = document.getElementById("adminComposeMessage");
  const message = messageInput.value.trim();
  const status = document.getElementById("adminComposeStatus");
  if (channel === "direct" && !recipientTag) {
    status.textContent = "Enter a player tag for the direct message.";
    return;
  }
  if (!message) {
    status.textContent = "Write a message before sending.";
    return;
  }
  const destination = channel === "public" ? "the public Locker Room" : `@${recipientTag}`;
  if (!await confirmAdminAction(`send this message as @admin to ${destination}`)) return;
  const submit = event.target.querySelector('[type="submit"]');
  submit.disabled = true;
  status.textContent = "Sending...";
  try {
    const data = await callModerationApi("/api/moderation/message/send", { channel, recipientTag, message });
    if (!data) return;
    messageInput.value = "";
    document.getElementById("adminComposeCount").textContent = "0 / 180";
    status.textContent = `Sent to ${destination}. The action is recorded in Activity.`;
  } catch (error) {
    status.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});
async function requestAdminCode() {
  if (codeRetryUntil > Date.now()) return;
  gateStatus.textContent = "Sending a one-time code...";
  codeRequestButton.disabled = true;
  try {
    const data = await callModerationApi("/api/moderation/code/request");
    challengeId = data.challengeId;
    verificationToken = "";
    document.getElementById("adminCode").value = "";
    setGateStep("code");
    gateStatus.textContent = "Code sent. Check retrorun@schwartzdev.com; it expires in 10 minutes.";
    document.getElementById("adminCode").focus();
  } catch (error) {
    if (error.retryAfterSeconds) {
      gateStatus.textContent = "Too many codes requested. Watch the countdown below.";
      startCodeRetryCountdown(Date.now() + error.retryAfterSeconds * 1000);
    } else gateStatus.textContent = error.message;
  } finally {
    codeRequestButton.disabled = codeRetryUntil > Date.now();
  }
}

codeRequestForm.addEventListener("submit", (event) => {
  event.preventDefault();
  requestAdminCode();
});
document.getElementById("adminCodeResend").addEventListener("click", () => {
  setGateStep("email");
  gateStatus.textContent = "Request a new code. Previous codes still expire after 10 minutes.";
});
codeVerifyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const code = document.getElementById("adminCode");
  gateStatus.textContent = "Checking your email code...";
  try {
    const data = await callModerationApi("/api/moderation/code/verify", {
      challengeId,
      code: code.value,
    });
    verificationToken = data.verificationToken;
    code.value = "";
    setGateStep("password");
    gateStatus.textContent = "Email verified. Enter your moderation password within five minutes.";
    document.getElementById("adminPassword").focus();
  } catch (error) {
    gateStatus.textContent = error.message;
  }
});

passwordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  gateStatus.textContent = "Opening secure workspace...";
  const password = document.getElementById("adminPassword");
  try {
    const data = await callModerationApi("/api/moderation/session", {
      challengeId, verificationToken, password: password.value,
    });
    password.value = "";
    if (!data) return;
    adminToken = data.token;
    adminExpiresAt = data.expiresAt;
    adminGate.hidden = true;
    adminWorkspace.hidden = false;
    adminSignOut.hidden = false;
    await startModerationInbox();
  } catch (error) {
    password.value = "";
    gateStatus.textContent = error.message;
  }
});

adminSignOut.addEventListener("click", async () => {
  try {
    await callModerationApi("/api/moderation/session/revoke");
  } catch {
    // A stale session is already unusable; always clear the local copy.
  }
  showGate("Admin locked. Request a new email code to return.");
});

document.getElementById("adminChannel").addEventListener("change", () => {
  messageOffset = 0;
  selectAdminSection("messages");
});
for (const [status, id] of [["live", "adminLiveButton"], ["deleted", "adminDeletedButton"]]) {
  document.getElementById(id).addEventListener("click", () => {
    messageStatus = status;
    messageOffset = 0;
    document.getElementById("adminLiveButton").classList.toggle("active", status === "live");
    document.getElementById("adminDeletedButton").classList.toggle("active", status === "deleted");
    selectAdminSection("messages");
  });
}
document.getElementById("adminAccountSearchForm").addEventListener("submit", (event) => {
  event.preventDefault();
  accountQuery = document.getElementById("adminAccountQuery").value.trim();
  accountOffset = 0;
  selectAdminSection("accounts");
});
document.getElementById("adminAccountStatus").addEventListener("change", (event) => {
  accountStatus = event.target.value;
  accountOffset = 0;
  selectAdminSection("accounts");
});
document.querySelectorAll("[data-account-sort]").forEach((button) => button.addEventListener("click", () => {
  accountSort = button.dataset.accountSort;
  accountOffset = 0;
  selectAdminSection("accounts");
}));
document.getElementById("adminDeleteCancel").addEventListener("click", () => deleteDialog.close());
deleteDialog.addEventListener("close", () => {
  pendingDeleteAccount = null;
  document.getElementById("adminDeletePassword").value = "";
});
document.getElementById("adminDeleteForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!pendingDeleteAccount) return;
  const tag = document.getElementById("adminDeleteTag").value.trim().replace(/^@/, "");
  const password = document.getElementById("adminDeletePassword");
  const status = document.getElementById("adminDeleteStatus");
  if (tag.toLowerCase() !== pendingDeleteAccount.tag.toLowerCase()) {
    status.textContent = "The tag does not match. Nothing was deleted.";
    return;
  }
  status.textContent = "Deleting account...";
  try {
    const data = await callModerationApi("/api/moderation/account/delete", {
      userId: pendingDeleteAccount.id, confirmTag: tag, password: password.value,
    });
    if (!data) return;
    deleteDialog.close();
    statusElement.textContent = "Account permanently deleted. An anonymized audit entry remains.";
    await loadAdminAccounts();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    password.value = "";
  }
});
for (const [id, section, step] of [
  ["adminMessagesPrevious", "messages", -1], ["adminMessagesNext", "messages", 1],
  ["adminAccountsPrevious", "accounts", -1], ["adminAccountsNext", "accounts", 1],
  ["adminActivityPrevious", "activity", -1], ["adminActivityNext", "activity", 1],
]) {
  document.getElementById(id).addEventListener("click", () => {
    if (section === "messages") messageOffset = Math.max(0, messageOffset + step * 50);
    else if (section === "accounts") accountOffset = Math.max(0, accountOffset + step * 50);
    else activityOffset = Math.max(0, activityOffset + step * 50);
    selectAdminSection(section);
  });
}

try {
  const savedDeadline = Number(sessionStorage.getItem(CODE_RETRY_KEY));
  if (Number.isFinite(savedDeadline) && savedDeadline > Date.now()) {
    gateStatus.textContent = "Code requests are limited. Watch the countdown below.";
    startCodeRetryCountdown(savedDeadline);
  }
} catch { /* Storage may be unavailable. */ }
