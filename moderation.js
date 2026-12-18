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
const backButton = document.getElementById("moderationBackButton");
const adminTabs = {
  reports: document.getElementById("adminReportsTab"),
  messages: document.getElementById("adminMessagesTab"),
  accounts: document.getElementById("adminAccountsTab"),
};
const adminGate = document.getElementById("adminGate");
const adminWorkspace = document.getElementById("adminWorkspace");
const adminSignOut = document.getElementById("adminSignOut");
const confirmDialog = document.getElementById("adminConfirmDialog");
const gateStatus = document.getElementById("adminGateStatus");
const requestForm = document.getElementById("adminRequestForm");
const codeForm = document.getElementById("adminCodeForm");
const passwordForm = document.getElementById("adminPasswordForm");
const adminPanels = {
  messages: document.getElementById("adminMessagesPanel"),
  accounts: document.getElementById("adminAccountsPanel"),
};
const messagesList = document.getElementById("adminMessagesList");
const accountsList = document.getElementById("adminAccountsList");
let adminToken = "";
let adminExpiresAt = 0;
let challengeId = "";
let verificationToken = "";
let adminSection = "reports";
let messageStatus = "live";
let messageOffset = 0;
let accountOffset = 0;
let accountQuery = "";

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
      ? report.actions.map((action) => action.action === "ban-account" ? "Account banned" : "Post removed").join(", ")
      : "None"
  );
  actionsElement.hidden = report.type !== "player";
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
    activeReportId = report.id;
    statusElement.textContent = "Opening report...";
    try {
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

function showGate(step = "email", message = "Ready to send a verification code.") {
  adminToken = "";
  adminExpiresAt = 0;
  adminWorkspace.hidden = true;
  adminGate.hidden = false;
  adminSignOut.hidden = true;
  requestForm.hidden = step !== "email";
  codeForm.hidden = step !== "code";
  passwordForm.hidden = step !== "password";
  gateStatus.textContent = message;
  for (const [name, id] of [["email", "adminStepEmail"], ["code", "adminStepCode"], ["password", "adminStepPassword"]]) {
    document.getElementById(id).classList.toggle("active", name === step);
  }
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
  const protectedRoute = !path.startsWith("/api/moderation/code/") && path !== "/api/moderation/session";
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
  if (response.status === 403 && protectedRoute && /Admin session|Verify your email/.test(data.error || "")) {
    showGate("email", "Your admin session ended. Request a new code to continue.");
  }
  if (!response.ok) throw new Error(data.error || "The admin request could not be completed.");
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
  const label = action === "ban-account" ? "ban this account" : "take down this post";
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
        : "Post taken down.";
    }
  } catch (error) {
    statusElement.textContent = error.message;
  }
}

removeButton.addEventListener("click", () => performAction("remove-message"));
banButton.addEventListener("click", () => performAction("ban-account"));
backButton.addEventListener("click", showInbox);

async function startModerationInbox() {
  try {
    await loadInbox();
    if (activeReportId) await loadReport();
    else showInbox();
  } catch (error) {
    statusElement.textContent = error.message;
  }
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

async function adminRead(path, filters) {
  return callModerationApi(path, filters);
}

function setPageControls(prefix, offset, data) {
  document.getElementById(`${prefix}Previous`).disabled = offset === 0;
  document.getElementById(`${prefix}Next`).disabled = offset + (data.messages?.length || data.users?.length || 0) >= data.total;
  document.getElementById(`${prefix}Page`).textContent = `${data.total ? offset + 1 : 0}-${Math.min(offset + data.pageSize, data.total)} of ${data.total}`;
}

async function directAction(action, targetId, description) {
  if (!await confirmAdminAction(description)) return;
  statusElement.textContent = "Applying moderation action...";
  try {
    const data = await callModerationApi("/api/moderation/direct-action", {
      action,
      ...(action === "ban-account" ? { userId: targetId } : { messageId: targetId }),
    });
    if (!data) return;
    statusElement.textContent = action === "ban-account" ? "Account banned." : "Post taken down and archived.";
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
    if (messageStatus === "live") {
      const remove = adminText("button", "Take Down Post", "secondary-button danger-button");
      remove.type = "button";
      remove.addEventListener("click", () => directAction("remove-message", message.id, "take down this post"));
      card.append(remove);
    }
    messagesList.append(card);
  }
  setPageControls("adminMessages", messageOffset, data);
}

async function loadAdminAccounts() {
  const data = await adminRead("/api/moderation/accounts", { query: accountQuery, offset: accountOffset });
  document.getElementById("adminAccountsCount").textContent = `${data.total} accounts`;
  accountsList.replaceChildren();
  if (!data.users.length) appendEmpty(accountsList, "No accounts found.");
  for (const user of data.users) {
    const card = document.createElement("article");
    card.className = "admin-list-card";
    const heading = document.createElement("div");
    heading.className = "admin-list-heading";
    heading.append(adminText("strong", `${user.username} (@${user.tag})`), adminText("span", user.banned ? "Banned" : "Active"));
    card.append(heading, adminText("small", `Joined ${new Date(user.createdAt).toLocaleDateString()}`));
    if (!user.banned) {
      const ban = adminText("button", "Ban Account", "secondary-button danger-button");
      ban.type = "button";
      ban.addEventListener("click", () => directAction("ban-account", user.id, `ban @${user.tag}`));
      card.append(ban);
    }
    accountsList.append(card);
  }
  setPageControls("adminAccounts", accountOffset, data);
}

async function selectAdminSection(section) {
  if (!adminToken || adminExpiresAt <= Date.now()) {
    showGate("email", "Your admin session ended. Request a new code to continue.");
    return;
  }
  adminSection = section;
  for (const [name, tab] of Object.entries(adminTabs)) {
    tab.classList.toggle("active", name === section);
    if (name === section) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  }
  if (section === "reports") {
    adminPanels.messages.hidden = true;
    adminPanels.accounts.hidden = true;
    showInbox();
    try {
      await loadInbox();
    } catch (error) {
      statusElement.textContent = error.message;
    }
    return;
  }
  inboxPanel.hidden = true;
  reportPanel.hidden = true;
  adminPanels.messages.hidden = true;
  adminPanels.accounts.hidden = true;
  adminPanels[section].hidden = false;
  statusElement.textContent = section === "messages" ? "Reviewing chat messages." : "Reviewing player accounts.";
  try {
    if (section === "messages") await loadAdminMessages();
    else await loadAdminAccounts();
  } catch (error) {
    statusElement.textContent = error.message;
  }
}

Object.entries(adminTabs).forEach(([section, tab]) => tab.addEventListener("click", () => selectAdminSection(section)));
requestForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  gateStatus.textContent = "Sending a code to admin@retrorun.win...";
  try {
    const data = await callModerationApi("/api/moderation/code/request");
    challengeId = data.challengeId;
    verificationToken = "";
    showGate("code", "Code sent. Check admin@retrorun.win and enter it below.");
    document.getElementById("adminCode").focus();
  } catch (error) {
    gateStatus.textContent = error.message;
  }
});

document.getElementById("adminResendCode").addEventListener("click", () => {
  challengeId = "";
  verificationToken = "";
  document.getElementById("adminCode").value = "";
  showGate("email", "Request a new code when the cooldown has passed.");
});

codeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  gateStatus.textContent = "Checking verification code...";
  try {
    const data = await callModerationApi("/api/moderation/code/verify", {
      challengeId, code: document.getElementById("adminCode").value.trim(),
    });
    verificationToken = data.verificationToken;
    document.getElementById("adminCode").value = "";
    showGate("password", "Email verified. Enter your moderation password to continue.");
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
      verificationToken, password: password.value,
    });
    password.value = "";
    if (!data) return;
    verificationToken = "";
    challengeId = "";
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
  challengeId = "";
  verificationToken = "";
  showGate("email", "Admin locked. Request a new code to return.");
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
for (const [id, section, step] of [
  ["adminMessagesPrevious", "messages", -1], ["adminMessagesNext", "messages", 1],
  ["adminAccountsPrevious", "accounts", -1], ["adminAccountsNext", "accounts", 1],
]) {
  document.getElementById(id).addEventListener("click", () => {
    if (section === "messages") messageOffset = Math.max(0, messageOffset + step * 50);
    else accountOffset = Math.max(0, accountOffset + step * 50);
    selectAdminSection(section);
  });
}
