chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== "offscreen" || msg?.type !== "play-alert") return;

  (async () => {
    let soundPlayed = false;
    let vibrationResult = { supported: false, triggered: false };

    if (msg.soundEnabled) {
      soundPlayed = await globalThis.MeetingAlertAudio.playSound(msg.soundType);
    }
    if (msg.vibrationEnabled) {
      vibrationResult = globalThis.MeetingAlertAudio.triggerVibration();
    }

    sendResponse({ ok: true, soundPlayed, vibrationResult });
  })().catch(err => {
    sendResponse({ ok: false, error: String(err) });
  });

  return true;
});
