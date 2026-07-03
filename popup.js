// Popup - reads/writes storage.local directly. No message round-trip needed.
(() => {
  'use strict';
  const browserApi = (typeof browser !== 'undefined') ? browser : chrome;

  const KEYS = {
    enabled: 'ytar_enabled',
    reallyPauseUntil: 'ytar_reallyPauseUntil',
  };

  const $toggle = document.getElementById('toggle');
  const $title = document.getElementById('stateTitle');
  const $sub = document.getElementById('stateSub');

  function readStorage() {
    return new Promise((resolve) => {
      try {
        browserApi.storage.local.get([KEYS.enabled, KEYS.reallyPauseUntil], (r) => {
          if (browserApi.runtime && browserApi.runtime.lastError) {
            resolve(null);
          } else {
            resolve(r);
          }
        });
      } catch (_) {
        resolve(null);
      }
    });
  }

  function setStorage(obj) {
    return new Promise((resolve) => {
      try {
        browserApi.storage.local.set(obj, () => resolve());
      } catch (_) {
        resolve();
      }
    });
  }

  function fmtRemaining(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 60) return s + 's';
    const m = Math.floor(s / 60);
    const rs = s % 60;
    if (m < 60) return rs ? (m + 'm ' + rs + 's') : (m + 'm');
    const h = Math.floor(m / 60);
    return h + 'h ' + (m % 60) + 'm';
  }

  function applyState(state) {
    if (!state) {
      $toggle.classList.remove('on', 'override', 'off', 'loading');
      $title.textContent = 'Unknown';
      $sub.textContent = 'Storage unavailable';
      return;
    }
    $toggle.classList.remove('loading');
    $toggle.classList.remove('on', 'override', 'off');
    if (!state.enabled) {
      $toggle.classList.add('off');
      $title.textContent = 'OFF';
      $sub.textContent = 'Music can stop. Tap to enable.';
    } else if (state.override) {
      $toggle.classList.add('override');
      $title.textContent = 'Paused';
      $sub.textContent = 'Resumes in ' + fmtRemaining(state.until - state.now);
    } else {
      $toggle.classList.add('on');
      $title.textContent = 'Active';
      $sub.textContent = 'Watching playback · tap to disable';
    }
  }

  async function refresh() {
    const r = await readStorage();
    if (!r) {
      applyState(null);
      return;
    }
    const enabled = r[KEYS.enabled] !== false;
    const until = typeof r[KEYS.reallyPauseUntil] === 'number'
      ? r[KEYS.reallyPauseUntil] : 0;
    applyState({ enabled, until, now: Date.now() });
  }

  // Listen for changes from other contexts (hotkey, content script).
  if (browserApi.storage && browserApi.storage.onChanged) {
    browserApi.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && (changes[KEYS.enabled] || changes[KEYS.reallyPauseUntil])) {
        refresh();
      }
    });
  }

  $toggle.addEventListener('click', async () => {
    $toggle.classList.add('loading');
    const r = await readStorage();
    const current = r ? r[KEYS.enabled] !== false : true;
    await setStorage({ [KEYS.enabled]: !current });
    // Tiny delay so the loading state is perceptible.
    setTimeout(refresh, 60);
  });

  document.querySelectorAll('.dur-btn[data-min]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const min = parseInt(btn.getAttribute('data-min'), 10) || 10;
      const until = Date.now() + min * 60_000;
      await setStorage({ [KEYS.reallyPauseUntil]: until });
      refresh();
    });
  });

  document.getElementById('cancelPause').addEventListener('click', async () => {
    await setStorage({ [KEYS.reallyPauseUntil]: 0 });
    refresh();
  });

  refresh();
  setInterval(refresh, 1000);
})();