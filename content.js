// YT Music Auto-Resume - content script
// Listens to storage.local; no message passing required.
(() => {
  'use strict';

  const STORAGE_KEYS = {
    enabled: 'ytar_enabled',
    reallyPauseUntil: 'ytar_reallyPauseUntil',
  };

  const CHECK_INTERVAL_MS = 500;
  const RESUME_DELAY_MS = 250;

  let enabled = true;
  let reallyPauseUntil = 0;
  let lastResumeAt = 0;
  let resumeAttempts = 0;
  let indicator = null;
  let indicatorHideTimer = null;

  const browserApi = (typeof browser !== 'undefined' && browser.storage)
    ? browser
    : (typeof chrome !== 'undefined' && chrome.storage ? chrome : null);

  // ----- media helpers -----
  function getMedia() {
    return document.querySelector('video') || document.querySelector('audio');
  }

  function getPlayButton() {
    return document.querySelector(
      'ytmusic-player-bar tp-yt-paper-icon-button.play-pause-button, ' +
      'ytmusic-player-bar .play-pause-button, ' +
      '#play-pause-button, ' +
      'ytmusic-player-bar [aria-label*="lay"], ' +
      'ytmusic-player-bar [aria-label*="ause"]'
    );
  }

  function tryResume() {
    const media = getMedia();
    if (!media || !media.paused || media.ended || media.readyState < 2) return false;
    const now = Date.now();
    if (now - lastResumeAt < 300) return false;
    lastResumeAt = now;
    resumeAttempts++;

    const p = media.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        const btn = getPlayButton();
        if (btn) btn.click();
      });
    } else {
      const btn = getPlayButton();
      if (btn) btn.click();
    }
    return true;
  }

  // ----- sleep timer scrubber -----
  function scrubSleepTimer() {
    try {
      const items = document.querySelectorAll(
        'ytmusic-menu-service-item-renderer, ' +
        'tp-yt-paper-listbox ytmusic-toggle-button-renderer'
      );
      items.forEach((el) => {
        const txt = (el.textContent || '').trim().toLowerCase();
        const lbl = (el.getAttribute && el.getAttribute('aria-label') || '').toLowerCase();
        if (txt.indexOf('sleep timer') !== -1 || lbl.indexOf('sleep timer') !== -1) {
          const item = el.closest('ytmusic-menu-service-item-renderer') || el;
          if (item && item.parentNode) item.parentNode.removeChild(item);
        }
      });
    } catch (_) {}
  }

  // ----- indicator pill (always visible, color-coded) -----
  function ensureIndicator() {
    if (indicator && document.body && document.body.contains(indicator)) return;
    if (!document.body) return;
    indicator = document.createElement('div');
    indicator.id = 'ytar-indicator';
    indicator.setAttribute('aria-hidden', 'true');
    indicator.style.cssText = [
      'position:fixed', 'right:14px', 'bottom:14px', 'z-index:2147483647',
      'padding:6px 10px', 'border-radius:999px',
      'font:600 11.5px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif',
      'background:rgba(34,197,94,0.95)', 'color:#fff',
      'box-shadow:0 2px 10px rgba(0,0,0,0.45)',
      'pointer-events:none', 'user-select:none',
      'transition:background 200ms, color 200ms, opacity 200ms',
      'display:flex', 'align-items:center', 'gap:6px',
    ].join(';');
    document.body.appendChild(indicator);
  }

  function styleForState(enabled, override) {
    if (!enabled) return { bg: 'rgba(239,68,68,0.95)',  fg: '#fff' };
    if (override) return { bg: 'rgba(250,204,21,0.95)', fg: '#111' };
    return { bg: 'rgba(34,197,94,0.95)', fg: '#fff' };
  }

  function updateIndicator(text) {
    ensureIndicator();
    if (!indicator) return;
    const override = Date.now() < reallyPauseUntil;
    const s = styleForState(enabled, override);
    indicator.style.background = s.bg;
    indicator.style.color = s.fg;
    indicator.textContent = text;
    indicator.style.opacity = '1';
    clearTimeout(indicatorHideTimer);
    // Fade slightly after a while so it's not annoying but still readable.
    indicatorHideTimer = setTimeout(() => {
      if (indicator) indicator.style.opacity = '0.65';
    }, 4000);
  }

  // ----- main loop -----
  function tick() {
    const media = getMedia();
    const now = Date.now();
    const pausedForOverride = now < reallyPauseUntil;

    if (!enabled) {
      updateIndicator('Auto-resume OFF');
      return;
    }
    if (pausedForOverride) {
      const s = Math.ceil((reallyPauseUntil - now) / 1000);
      updateIndicator('Paused ' + s + 's');
      return;
    }
    if (media && media.paused && !media.ended) {
      setTimeout(() => tryResume(), RESUME_DELAY_MS);
      updateIndicator('Auto-resuming…');
    } else {
      updateIndicator(resumeAttempts
        ? 'Auto-resume ON · ' + resumeAttempts + ' resume' + (resumeAttempts === 1 ? '' : 's')
        : 'Auto-resume ON');
    }
  }

  function startLoop() {
    setInterval(tick, CHECK_INTERVAL_MS);
    const obs = new MutationObserver(() => scrubSleepTimer());
    obs.observe(document.documentElement, { childList: true, subtree: true });
    scrubSleepTimer();
  }

  // ----- storage sync -----
  function readStorage() {
    if (!browserApi || !browserApi.storage || !browserApi.storage.local) {
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      try {
        browserApi.storage.local.get(
          [STORAGE_KEYS.enabled, STORAGE_KEYS.reallyPauseUntil],
          (r) => {
            resolve(browserApi.runtime && browserApi.runtime.lastError ? null : r);
          }
        );
      } catch (_) { resolve(null); }
    });
  }

  if (browserApi && browserApi.storage && browserApi.storage.onChanged) {
    browserApi.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes[STORAGE_KEYS.enabled]) {
        enabled = changes[STORAGE_KEYS.enabled].newValue !== false;
      }
      if (changes[STORAGE_KEYS.reallyPauseUntil]) {
        reallyPauseUntil = typeof changes[STORAGE_KEYS.reallyPauseUntil].newValue === 'number'
          ? changes[STORAGE_KEYS.reallyPauseUntil].newValue : 0;
      }
    });
  }

  readStorage().then((s) => {
    if (s) {
      enabled = s[STORAGE_KEYS.enabled] !== false;
      reallyPauseUntil = s[STORAGE_KEYS.reallyPauseUntil] || 0;
    }
    startLoop();
    updateIndicator(enabled ? 'Auto-resume ON' : 'Auto-resume OFF');
  }).catch(() => {
    startLoop();
  });
})();