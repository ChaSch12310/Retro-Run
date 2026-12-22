const countdownEl = document.getElementById("leaderboardCountdown");
const localTimeEl = document.getElementById("leaderboardLocalTime");
const queueStatusEl = document.getElementById("leaderboardQueueStatus");
const messageEl = document.getElementById("leaderboardMessage");
const rowsEl = document.getElementById("leaderboardRows");
const refreshButton = document.getElementById("leaderboardRefreshButton");
const QUEUE_KEY = "retro-run-leaderboard-queue-v1";
let nextUpdateAt = 0;
let refreshing = false;

function nextHour(time = Date.now()) {
  return Math.floor(time / 3_600_000) * 3_600_000 + 3_600_000;
}

function updateClock() {
  if (!nextUpdateAt || nextUpdateAt <= Date.now()) nextUpdateAt = nextHour();
  const secondsLeft = Math.max(0, Math.floor((nextUpdateAt - Date.now()) / 1000));
  countdownEl.textContent = [Math.floor(secondsLeft / 3600), Math.floor(secondsLeft / 60) % 60, secondsLeft % 60]
    .map((part) => String(part).padStart(2, "0")).join(":");
  const label = new Intl.DateTimeFormat(undefined, {
    weekday: "short", month: "short", day: "numeric", hour: "numeric",
    minute: "2-digit", timeZoneName: "short",
  }).format(new Date(nextUpdateAt));
  localTimeEl.textContent = `Your time: ${label}. Updates on the hour.`;
}

function readQueue() {
  try {
    const queue = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
    return Array.isArray(queue) ? queue.slice(-100) : [];
  } catch {
    return [];
  }
}

async function requestJson(path, options = {}) {
  const response = await fetch(path, { credentials: "same-origin", ...options });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || "The leaderboard could not load.");
    error.status = response.status;
    throw error;
  }
  return data;
}

async function flushQueue(account) {
  if (!account?.authenticated || !account.profileComplete) return;
  const queue = readQueue();
  const remaining = [];
  for (const entry of queue) {
    if ((entry.accountTag || entry.username) !== account.tag) {
      remaining.push(entry);
      continue;
    }
    try {
      await requestJson("/api/leaderboard", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entry),
      });
    } catch (error) {
      if (!error.status || error.status === 401 || error.status === 429 || error.status >= 500) remaining.push(entry);
    }
  }
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining)); } catch { /* Storage may be unavailable. */ }
}

function renderRows(entries) {
  rowsEl.replaceChildren();
  if (!entries.length) {
    const row = document.createElement("tr");
    row.className = "leaderboard-empty-row";
    const cell = document.createElement("td");
    cell.colSpan = 7;
    cell.textContent = "No published scores yet. Finish a game and check back at the next hour.";
    row.append(cell);
    rowsEl.append(row);
    return;
  }
  entries.forEach((entry, index) => {
    const row = document.createElement("tr");
    const values = [
      index + 1,
      entry.tag && entry.tag !== entry.username ? `${entry.username} @${entry.tag}` : entry.username,
      new Date(entry.playedAt).toLocaleDateString(), entry.gameName,
      Number(entry.tackleScore).toLocaleString(), Number(entry.speedScore).toLocaleString(),
      Number(entry.fanScore).toLocaleString(),
    ];
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = String(value);
      row.append(cell);
    }
    rowsEl.append(row);
  });
}

async function refreshLeaderboard() {
  if (refreshing) return;
  refreshing = true;
  refreshButton.disabled = true;
  messageEl.textContent = "Loading the latest standings...";
  messageEl.classList.remove("error");
  try {
    if (location.protocol === "file:") throw new Error("The leaderboard is available in the online game.");
    const account = await requestJson("/api/auth/session").catch(() => ({ authenticated: false }));
    await flushQueue(account);
    const data = await requestJson("/api/leaderboard");
    nextUpdateAt = Number(data.nextUpdateAt) || nextHour();
    renderRows(Array.isArray(data.entries) ? data.entries : []);
    const localPending = readQueue().filter((entry) => (entry.accountTag || entry.username) === account.tag).length;
    const pending = (Number(data.pendingCount) || 0) + localPending;
    queueStatusEl.textContent = account.profileComplete
      ? `${pending} ${pending === 1 ? "score is" : "scores are"} queued for the next update.`
      : "Sign in and finish a game to enter the next update.";
    messageEl.textContent = data.lastUpdatedAt
      ? `Last published ${new Date(data.lastUpdatedAt).toLocaleString()}.`
      : "The first scores will publish at the next hourly update.";
    updateClock();
  } catch (error) {
    messageEl.textContent = error.message || "The leaderboard could not load.";
    messageEl.classList.add("error");
    renderRows([]);
  } finally {
    refreshing = false;
    refreshButton.disabled = false;
  }
}

refreshButton.addEventListener("click", refreshLeaderboard);
nextUpdateAt = nextHour();
updateClock();
setInterval(() => {
  if (Date.now() >= nextUpdateAt) {
    nextUpdateAt = nextHour();
    refreshLeaderboard();
  }
  updateClock();
}, 1000);
refreshLeaderboard();
