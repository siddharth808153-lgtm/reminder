const DEFAULTS = {
  enabled: true,
  reminders: [{ time: "10:00", label: "Meeting time" }],
  days: [1, 2, 3, 4, 5, 6] // 0 = Sunday ... 6 = Saturday (Mon-Sat)
};

async function getSettings() {
  const stored = await chrome.storage.sync.get(null);
  const s = { ...DEFAULTS, ...stored };
  // migrate from v1 (single time)
  if (!stored.reminders && stored.time) {
    s.reminders = [{ time: stored.time, label: stored.title || "Meeting time" }];
    await chrome.storage.sync.set({ reminders: s.reminders });
  }
  return s;
}

function nextTrigger(time, days) {
  const [h, m] = time.split(":").map(Number);
  const now = new Date();
  for (let i = 0; i < 8; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    d.setHours(h, m, 0, 0);
    if (d > now && days.includes(d.getDay())) return d.getTime();
  }
  return null;
}

async function schedule() {
  const all = await chrome.alarms.getAll();
  await Promise.all(all.filter(a => a.name.startsWith("m|")).map(a => chrome.alarms.clear(a.name)));
  const s = await getSettings();
  if (!s.enabled || !s.days.length) return;
  s.reminders.forEach((r, i) => {
    const when = nextTrigger(r.time, s.days);
    if (when) chrome.alarms.create("m|" + i, { when });
  });
}

chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);
chrome.storage.onChanged.addListener(schedule);

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm.name.startsWith("m|")) return;
  const s = await getSettings();
  const r = s.reminders[+alarm.name.slice(2)];
  if (r) {
    chrome.notifications.create("meeting-" + Date.now(), {
      type: "basic",
      iconUrl: "icon.png",
      title: r.label || "Meeting time",
      message: "Reminder for " + r.time + " - check your meeting.",
      priority: 2,
      requireInteraction: true
    });
  }
  schedule(); // queue the next occurrences
});
