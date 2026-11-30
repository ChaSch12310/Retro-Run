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
    ? "Choose an action below. Your password is required for every action."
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

async function callModerationApi(path, body) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status === 401) {
    location.replace("/");
    return null;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The report could not be loaded.");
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
  if (!confirm(`Are you sure you want to ${label}?`)) return;
  const password = prompt("Enter the moderation password to complete this action:");
  if (!password) {
    statusElement.textContent = "Action canceled. No changes were made.";
    return;
  }
  statusElement.textContent = "Applying moderation action...";
  try {
    const data = await callModerationApi("/api/moderation/action", {
      reportId: activeReportId,
      password,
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

startModerationInbox();
