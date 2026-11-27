chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== "offscreen" || msg?.type !== "play-alert") return;

  (async () => {
    let waitMs = 0;
    if (msg.soundEnabled) {
      waitMs = await globalThis.MeetingAlertAudio.playSound(msg.soundType);
    }
    if (msg.vibrationEnabled) {
      globalThis.MeetingAlertAudio.triggerVibration();
    }
    if (waitMs > 0) {
      await new Promise(resolve => setTimeout(resolve, waitMs));
    }
    sendResponse({ ok: true });
  })().catch(err => {
    sendResponse({ ok: false, error: String(err) });
  });

  return true;
});
