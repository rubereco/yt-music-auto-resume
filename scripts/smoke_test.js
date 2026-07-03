#!/usr/bin/env node
// Smoke test: simulates browser.storage + alarms to verify the MV3 wiring
// across popup / background-service-worker / content-script contexts.

const assert = require('assert');

function makeStorage() {
  const data = {};
  const listeners = [];
  return {
    data,
    listeners,
    local: {
      get(keys, cb) {
        const out = {};
        for (const k of keys) out[k] = data[k];
        cb(out);
      },
      set(patch, cb) {
        const changes = {};
        for (const k of Object.keys(patch)) {
          changes[k] = { oldValue: data[k], newValue: patch[k] };
          data[k] = patch[k];
        }
        Promise.resolve().then(() => {
          for (const fn of listeners) fn(changes, 'local');
        });
        if (cb) cb();
      },
    },
    onChanged: { addListener(fn) { listeners.push(fn); } },
  };
}

function makeAlarms() {
  const timers = new Map(); // name -> {at, fire}
  const listeners = [];
  function _fire(name) {
    for (const fn of listeners) fn({ name });
  }
  return {
    create(name, opts) {
      const at = Date.now() + (opts.delayInMinutes || 0) * 60000;
      if (timers.has(name)) clearTimeout(timers.get(name).t);
      const t = setTimeout(() => _fire(name), Math.max(0, at - Date.now()));
      timers.set(name, { at, t });
    },
    clear(name) {
      if (timers.has(name)) {
        clearTimeout(timers.get(name).t);
        timers.delete(name);
        return Promise.resolve(true);
      }
      return Promise.resolve(false);
    },
    onAlarm: { addListener(fn) { listeners.push(fn); } },
  };
}

function makeBadge() {
  const calls = [];
  return {
    calls,
    setBadgeText(o) { calls.push(['text', o]); return Promise.resolve(); },
    setBadgeBackgroundColor(o) { calls.push(['bg', o]); return Promise.resolve(); },
  };
}

function lastText(badge) {
  const texts = badge.calls.filter(c => c[0] === 'text');
  return texts[texts.length - 1][1].text;
}

// --- simulate contexts ---

function loadPopup(storage) {
  let state = { enabled: true, until: 0, now: Date.now() };
  function readStorage() {
    return new Promise((resolve) => storage.local.get(['ytar_enabled','ytar_reallyPauseUntil'], resolve));
  }
  function setStorage(o) {
    return new Promise((resolve) => storage.local.set(o, resolve));
  }
  function applyState(s) { if (s) state = { enabled: s.enabled, until: s.until, now: s.now }; }
  async function refresh() {
    const r = await readStorage();
    applyState({
      enabled: r.ytar_enabled !== false,
      until: r.ytar_reallyPauseUntil || 0,
      now: Date.now(),
    });
  }
  return {
    get state() { return state; },
    refresh,
    async clickToggle() {
      const r = await readStorage();
      const current = r.ytar_enabled !== false;
      await setStorage({ ytar_enabled: !current });
      await new Promise((res) => setTimeout(res, 10));
      await refresh();
    },
    async pauseMin(min) {
      await setStorage({ ytar_reallyPauseUntil: Date.now() + min * 60_000 });
      await refresh();
    },
    async cancelPause() {
      await setStorage({ ytar_reallyPauseUntil: 0 });
      await refresh();
    },
  };
}

function loadContent(storage) {
  let enabled = true;
  let reallyPauseUntil = 0;
  let resumeAttempts = 0;
  storage.onChanged.addListener((changes) => {
    if (changes.ytar_enabled) enabled = changes.ytar_enabled.newValue !== false;
    if (changes.ytar_reallyPauseUntil) reallyPauseUntil = changes.ytar_reallyPauseUntil.newValue || 0;
  });
  return new Promise((resolve) => {
    storage.local.get(['ytar_enabled','ytar_reallyPauseUntil'], (r) => {
      enabled = r.ytar_enabled !== false;
      reallyPauseUntil = r.ytar_reallyPauseUntil || 0;
      resolve({
        get enabled() { return enabled; },
        get reallyPauseUntil() { return reallyPauseUntil; },
        get resumeAttempts() { return resumeAttempts; },
        recordResume() { resumeAttempts++; },
      });
    });
  });
}

function loadBackground(storage, badge, alarms) {
  const KEYS = { enabled: 'ytar_enabled', reallyPauseUntil: 'ytar_reallyPauseUntil' };
  const ALARM_NAME = 'ytar-override-check';

  async function readStorage() {
    return new Promise((res) => storage.local.get([KEYS.enabled, KEYS.reallyPauseUntil], res));
  }

  async function updateBadge() {
    const r = await readStorage();
    if (!r) return;
    const enabled = r[KEYS.enabled] !== false;
    const until = r[KEYS.reallyPauseUntil] || 0;
    const override = Date.now() < until;
    if (!enabled) {
      await badge.setBadgeText({ text: 'OFF' });
      await badge.setBadgeBackgroundColor({ color: '#ef4444' });
    } else if (override) {
      await badge.setBadgeText({ text: 'Z' });
      await badge.setBadgeBackgroundColor({ color: '#facc15' });
    } else {
      await badge.setBadgeText({ text: 'ON' });
      await badge.setBadgeBackgroundColor({ color: '#22c55e' });
    }
  }

  async function scheduleOverrideAlarm(until) {
    await alarms.clear(ALARM_NAME);
    if (!until || Date.now() >= until) return;
    const delayMin = (until - Date.now()) / 60000;
    alarms.create(ALARM_NAME, { delayInMinutes: delayMin });
  }

  storage.onChanged.addListener((changes) => {
    if (changes[KEYS.enabled] || changes[KEYS.reallyPauseUntil]) {
      updateBadge();
      if (changes[KEYS.reallyPauseUntil]) {
        const until = changes[KEYS.reallyPauseUntil].newValue || 0;
        scheduleOverrideAlarm(until);
      }
    }
  });

  alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM_NAME) updateBadge();
  });

  return { updateBadge };
}

(async () => {
  const storage = makeStorage();
  const badge = makeBadge();
  const alarms = makeAlarms();

  const popup = loadPopup(storage);
  const bg = loadBackground(storage, badge, alarms);
  const content = await loadContent(storage);

  // 1. Initial state -> green ON
  await bg.updateBadge();
  assert.strictEqual(content.enabled, true);
  assert.strictEqual(popup.state.enabled, true);
  assert.strictEqual(lastText(badge), 'ON', 'initial badge ON');

  // 2. Popup toggle OFF -> content sees it, badge -> OFF
  await popup.clickToggle();
  await new Promise((r) => setTimeout(r, 10));
  assert.strictEqual(content.enabled, false, 'content sees OFF');
  assert.strictEqual(popup.state.enabled, false);
  assert.strictEqual(lastText(badge), 'OFF', 'badge OFF after popup click');

  // 3. Popup toggle ON again
  await popup.clickToggle();
  await new Promise((r) => setTimeout(r, 10));
  assert.strictEqual(content.enabled, true);
  assert.strictEqual(lastText(badge), 'ON');

  // 4. Pause 5 min -> override + yellow Z + alarm scheduled
  await popup.pauseMin(5);
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(content.reallyPauseUntil > Date.now(), 'content override active');
  assert.strictEqual(lastText(badge), 'Z', 'badge Z override');

  // 5. Cancel pause -> badge back to ON, alarm cleared
  await popup.cancelPause();
  await new Promise((r) => setTimeout(r, 10));
  assert.strictEqual(content.reallyPauseUntil, 0);
  assert.strictEqual(lastText(badge), 'ON', 'back to ON after cancel');

  // 6. Hotkey-equivalent (storage write from outside) -> content + badge
  storage.local.set({ ytar_enabled: false }, () => {});
  await new Promise((r) => setTimeout(r, 10));
  assert.strictEqual(content.enabled, false);
  assert.strictEqual(lastText(badge), 'OFF');

  // 7. Alarm actually fires when override expires -> badge repainted to ON
  //    (storage hasn't changed; only the badge needs updating)
  storage.local.set({ ytar_enabled: true, ytar_reallyPauseUntil: Date.now() + 700 }, () => {});
  await new Promise((r) => setTimeout(r, 10));
  assert.strictEqual(lastText(badge), 'Z');
  // Wait for alarm (700ms + safety margin, alarm delayInMinutes = 0.5 floors it
  // but in production alarms are throttled - in our mock we don't throttle).
  // For this test, override expires naturally and alarm should re-fire the badge.
  await new Promise((r) => setTimeout(r, 900));
  // After override expires, the next storage write or alarm fire repaints.
  // Our alarm handler just calls updateBadge; it sees override expired -> ON.
  assert.strictEqual(lastText(badge), 'ON', 'alarm repaint back to ON');

  console.log('OK — all MV3 wiring tests passed');
  console.log('badge transitions:', badge.calls.filter(c => c[0] === 'text').map(c => c[1].text || '<empty>'));
  process.exit(0);
})().catch((e) => {
  console.error('FAILED:', e.message);
  process.exit(1);
});