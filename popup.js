const NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DEFAULTS = {
  enabled: true,
  reminders: [{ time: "10:00", label: "Meeting time" }],
  days: [1, 2, 3, 4, 5, 6],
  soundEnabled: true,
  soundType: "chime",
  vibrationEnabled: true
};

const listEl = document.getElementById("list");
const daysEl = document.getElementById("days");
const enabledEl = document.getElementById("enabled");
const soundEnabledEl = document.getElementById("soundEnabled");
const soundTypeEl = document.getElementById("soundType");
const vibrationEnabledEl = document.getElementById("vibrationEnabled");
const vibrationHintEl = document.getElementById("vibrationHint");
const testAlertBtnEl = document.getElementById("testAlert");
const scheduleBodyEl = document.getElementById("scheduleBody");
const statusSubEl = document.getElementById("statusSub");
const statusCardEl = document.getElementById("statusCard");
const nextEl = document.getElementById("next");
const nextCountdownEl = document.getElementById("nextCountdown");
const countBadgeEl = document.getElementById("countBadge");
const saveBtnEl = document.getElementById("save");
const saveLabelEl = document.getElementById("saveLabel");
const presetBtns = [...document.querySelectorAll(".preset-btn")];

let isDirty = false;
let savedFeedbackTimer = null;

NAMES.forEach((name, i) => {
  const label = document.createElement("label");
  label.className = "day-chip";

  const input = document.createElement("input");
  input.type = "checkbox";
  input.value = String(i);
  input.addEventListener("change", () => {
    updatePresetHighlight();
    markDirty();
  });

  const span = document.createElement("span");
  span.textContent = name;

  label.append(input, span);
  daysEl.appendChild(label);
});

function markDirty() {
  if (savedFeedbackTimer) {
    clearTimeout(savedFeedbackTimer);
    savedFeedbackTimer = null;
    saveBtnEl.classList.remove("is-saved");
    saveLabelEl.textContent = "Save changes";
  }
  isDirty = true;
  saveBtnEl.classList.add("is-dirty");
}

function clearDirty() {
  isDirty = false;
  saveBtnEl.classList.remove("is-dirty");
}

function updateEnabledUI() {
  const on = enabledEl.checked;
  scheduleBodyEl.classList.toggle("is-disabled", !on);
  statusSubEl.textContent = on ? "Notifications active" : "Notifications paused";
}

function updateAlertUI() {
  soundTypeEl.disabled = !soundEnabledEl.checked;
}

function updateCountAndEmptyState() {
  const rows = listEl.querySelectorAll(".row");
  countBadgeEl.textContent = String(rows.length);

  const existingEmpty = listEl.querySelector(".empty-state");
  if (rows.length === 0 && !existingEmpty) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "No reminder times set. Add one below.";
    listEl.appendChild(empty);
  } else if (rows.length > 0 && existingEmpty) {
    existingEmpty.remove();
  }
}

function updatePresetHighlight() {
  const selected = [...daysEl.querySelectorAll("input:checked")]
    .map(c => Number(c.value))
    .sort((a, b) => a - b)
    .join(",");

  presetBtns.forEach(btn => {
    btn.classList.toggle("is-active", btn.dataset.days === selected);
  });
}

function addRow(r = { time: "10:00", label: "Meeting time" }, { focus = false } = {}) {
  const row = document.createElement("div");
  row.className = "row";

  const timeInput = document.createElement("input");
  timeInput.type = "time";
  timeInput.value = r.time || "10:00";
  timeInput.setAttribute("aria-label", "Reminder time");
  timeInput.addEventListener("input", markDirty);

  const divider = document.createElement("span");
  divider.className = "row-divider";
  divider.setAttribute("aria-hidden", "true");

  const textInput = document.createElement("input");
  textInput.type = "text";
  textInput.placeholder = "Meeting label…";
  textInput.value = r.label || "";
  textInput.setAttribute("aria-label", "Reminder label");
  textInput.addEventListener("input", markDirty);

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "remove-btn";
  removeBtn.title = "Remove reminder";
  removeBtn.setAttribute("aria-label", "Remove reminder");
  removeBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;
  removeBtn.addEventListener("click", () => {
    row.remove();
    updateCountAndEmptyState();
    markDirty();
  });

  row.append(timeInput, divider, textInput, removeBtn);
  listEl.appendChild(row);
  updateCountAndEmptyState();

  if (focus) {
    listEl.scrollTop = listEl.scrollHeight;
    timeInput.focus();
  }
}

function formatCountdown(targetMs) {
  const diffMin = Math.max(1, Math.round((targetMs - Date.now()) / 60000));
  const days = Math.floor(diffMin / 1440);
  const hours = Math.floor((diffMin % 1440) / 60);
  const mins = diffMin % 60;
  if (days > 0) return `in ${days}d ${hours}h`;
  if (hours > 0) return `in ${hours}h ${mins}m`;
  return `in ${mins}m`;
}

function formatNextWhen(targetMs) {
  const d = new Date(targetMs);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dayDiff = Math.round((targetStart - todayStart) / 86400000);

  const timeStr = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (dayDiff === 0) return `Today, ${timeStr}`;
  if (dayDiff === 1) return `Tomorrow, ${timeStr}`;
  const dateStr = d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  return `${dateStr}, ${timeStr}`;
}

async function getStoredSettings() {
  const stored = await chrome.storage.sync.get(null);
  const s = { ...DEFAULTS, ...stored };
  if (!stored.reminders && stored.time) {
    s.reminders = [{ time: stored.time, label: stored.title || "Meeting time" }];
  }
  return s;
}

async function showNext() {
  const [alarms, s] = await Promise.all([
    chrome.alarms.getAll(),
    getStoredSettings()
  ]);
  const all = alarms.filter(a => a.name.startsWith("m|"));
  const first = all.sort((a, b) => a.scheduledTime - b.scheduledTime)[0];

  statusCardEl.classList.remove("is-paused", "is-empty");

  if (!s.enabled) {
    statusCardEl.classList.add("is-paused");
    nextEl.textContent = "Reminders are paused";
    nextCountdownEl.textContent = "Paused";
    nextCountdownEl.hidden = false;
    return;
  }

  if (!first) {
    statusCardEl.classList.add("is-empty");
    nextEl.textContent = s.days.length
      ? "No reminder scheduled"
      : "Select at least one active day";
    nextCountdownEl.hidden = true;
    return;
  }

  const idx = Number(first.name.slice(2));
  const reminder = s.reminders[idx];
  const whenText = formatNextWhen(first.scheduledTime);
  const labelText = reminder?.label ? ` · ${reminder.label}` : "";

  nextEl.innerHTML = "";
  const strong = document.createElement("strong");
  strong.textContent = whenText;
  nextEl.append("Next: ", strong, labelText);

  nextCountdownEl.textContent = formatCountdown(first.scheduledTime);
  nextCountdownEl.hidden = false;
}

function renderReminders(reminders) {
  listEl.innerHTML = "";
  reminders.forEach(r => addRow(r));
  updateCountAndEmptyState();
}

async function load() {
  const s = await getStoredSettings();
  enabledEl.checked = s.enabled;
  soundEnabledEl.checked = s.soundEnabled;
  soundTypeEl.value = s.soundType || "chime";
  vibrationEnabledEl.checked = s.vibrationEnabled;
  updateEnabledUI();
  updateAlertUI();
  renderReminders(s.reminders);
  daysEl.querySelectorAll("input").forEach(c => {
    c.checked = s.days.includes(Number(c.value));
  });
  updatePresetHighlight();
  clearDirty();
  showNext();
}

enabledEl.addEventListener("change", () => {
  updateEnabledUI();
  markDirty();
});

soundEnabledEl.addEventListener("change", () => {
  updateAlertUI();
  markDirty();
});

soundTypeEl.addEventListener("change", markDirty);
vibrationEnabledEl.addEventListener("change", markDirty);

testAlertBtnEl.addEventListener("click", async () => {
  testAlertBtnEl.classList.remove("is-testing");
  void testAlertBtnEl.offsetWidth;
  testAlertBtnEl.classList.add("is-testing");

  if (soundEnabledEl.checked) {
    if (soundTypeEl.value === "system") {
      chrome.notifications.create("meeting-test-" + Date.now(), {
        type: "basic",
        iconUrl: "icon.png",
        title: "Meeting Reminder",
        message: "Test notification sound.",
        silent: false
      });
    } else {
      await globalThis.MeetingAlertAudio.playSound(soundTypeEl.value);
    }
  }

  if (vibrationEnabledEl.checked) {
    const vib = globalThis.MeetingAlertAudio.triggerVibration();
    if (!vib.triggered && vibrationHintEl) {
      vibrationHintEl.textContent = "Not supported on desktop";
      setTimeout(() => {
        vibrationHintEl.textContent = "Supported devices";
      }, 2500);
    }
  }
});

document.getElementById("add").addEventListener("click", () => {
  addRow({ time: "10:00", label: "Meeting time" }, { focus: true });
  markDirty();
});

presetBtns.forEach(btn => {
  btn.addEventListener("click", () => {
    const targetDays = btn.dataset.days.split(",").map(Number);
    daysEl.querySelectorAll("input").forEach(c => {
      c.checked = targetDays.includes(Number(c.value));
    });
    updatePresetHighlight();
    markDirty();
  });
});

saveBtnEl.addEventListener("click", async () => {
  const reminders = [...listEl.querySelectorAll(".row")]
    .map(r => ({
      time: r.querySelector('input[type="time"]').value,
      label: r.querySelector('input[type="text"]').value.trim() || "Meeting time"
    }))
    .filter(r => r.time)
    .sort((a, b) => a.time.localeCompare(b.time));

  const days = [...daysEl.querySelectorAll("input:checked")].map(c => Number(c.value));

  await chrome.storage.sync.set({
    enabled: enabledEl.checked,
    reminders,
    days,
    soundEnabled: soundEnabledEl.checked,
    soundType: soundTypeEl.value,
    vibrationEnabled: vibrationEnabledEl.checked
  });
  await chrome.storage.sync.remove(["time", "title"]);

  renderReminders(reminders);
  clearDirty();

  saveBtnEl.classList.add("is-saved");
  saveLabelEl.textContent = "Saved!";
  if (savedFeedbackTimer) clearTimeout(savedFeedbackTimer);
  savedFeedbackTimer = setTimeout(() => {
    saveBtnEl.classList.remove("is-saved");
    saveLabelEl.textContent = "Save changes";
    savedFeedbackTimer = null;
  }, 1500);

  setTimeout(showNext, 250);
});

load();
