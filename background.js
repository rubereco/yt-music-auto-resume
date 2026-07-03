// Background service worker. Works on Chrome MV3 and Firefox MV3 (121+).
(() => {
  'use strict';
  const browserApi = (typeof browser !== 'undefined') ? browser : chrome;

  const KEYS = {
    enabled: 'ytar_enabled',
    reallyPauseUntil: 'ytar_reallyPauseUntil',
  };
  const ALARM_NAME = 'ytar-override-check';

  function action() {
    return browserApi.action || browserApi.browserAction || null;
  }

  function readStorage() {
    return new Promise((resolve) => {
      try {
        browserApi.storage.local.get(
          [KEYS.enabled, KEYS.reallyPauseUntil],
          (r) => resolve(browserApi.runtime && browserApi.runtime.lastError ? null : r)
        );
      } catch (_) { resolve(null); }
    });
  }

  async function updateBadge() {
    try {
      const r = await readStorage();
      if (!r) return;
      const enabled = r[KEYS.enabled] !== false;
      const until = typeof r[KEYS.reallyPauseUntil] === 'number'
        ? r[KEYS.reallyPauseUntil] : 0;
      const override = Date.now() < until;

      const a = action();
      if (!a) return;

      if (!enabled) {
        await a.setBadgeText({ text: 'OFF' });
        await a.setBadgeBackgroundColor({ color: '#ef4444' });
      } else if (override) {
        await a.setBadgeText({ text: 'Z' });
        await a.setBadgeBackgroundColor({ color: '#facc15' });
      } else {
        await a.setBadgeText({ text: 'ON' });
        await a.setBadgeBackgroundColor({ color: '#22c55e' });
      }
    } catch (_) { /* never throw */ }
  }

  async function scheduleOverrideAlarm(until) {
    try {
      await browserApi.alarms.clear(ALARM_NAME);
      if (!until || Date.now() >= until) return;
      // Chrome clamps to >=0.5min in production; Firefox allows less.
      // For our 5+ minute overrides this is always well above the floor.
      const delayMin = (until - Date.now()) / 60000;
      await browserApi.alarms.create(ALARM_NAME, { delayInMinutes: delayMin });
    } catch (_) {}
  }

  // Re-evaluate badge on every relevant storage change.
  if (browserApi.storage && browserApi.storage.onChanged) {
    browserApi.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes[KEYS.enabled] || changes[KEYS.reallyPauseUntil]) {
        updateBadge();
        if (changes[KEYS.reallyPauseUntil]) {
          const until = typeof changes[KEYS.reallyPauseUntil].newValue === 'number'
            ? changes[KEYS.reallyPauseUntil].newValue : 0;
          scheduleOverrideAlarm(until);
        }
      }
    });
  }

  // When the override expires, just re-evaluate (storage hasn't changed,
  // we just need to repaint the badge back to ON).
  if (browserApi.alarms && browserApi.alarms.onAlarm) {
    browserApi.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === ALARM_NAME) updateBadge();
    });
  }

  // Hotkeys -> storage writes; storage.onChanged does the rest.
  if (browserApi.commands && browserApi.commands.onCommand) {
    browserApi.commands.onCommand.addListener(async (command) => {
      try {
        if (command === 'toggle-auto-resume') {
          const r = await readStorage();
          const current = r ? r[KEYS.enabled] !== false : true;
          browserApi.storage.local.set({ [KEYS.enabled]: !current });
        } else if (command === 'really-pause') {
          const until = Date.now() + 10 * 60_000;
          browserApi.storage.local.set({ [KEYS.reallyPauseUntil]: until });
        }
      } catch (_) {}
    });
  }

  // Initial paint.
  updateBadge();
})();