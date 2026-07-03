# YT Music Auto-Resume

A tiny extension that keeps YouTube Music playing by auto-resuming whenever it
pauses itself (sleep timer, idle pause, background tab throttling, etc.).

**Fully local.** Zero network calls. No telemetry, no CDN, no remote scripts.
The only thing the extension touches is the `<video>` element on
`music.youtube.com` — exactly what you're already viewing.

**Cross-browser.** Single MV3 codebase works on:
- Firefox 121+ and Zen (Firefox Beta)
- Chrome 88+
- Edge, Brave, Arc, Vivaldi, Opera (any Chromium MV3)

## What it does

- **Watches the media element** every 500 ms. If it pauses for any reason and
  isn't at the end, it presses play again.
- **Strips the Sleep Timer entry** from the player overflow menu so it can't be
  triggered accidentally (or by YouTube's "smart" defaults).
- **Toolbar badge** so you can see state without opening the popup:
  - Green `ON` — actively watching.
  - Red `OFF` — disabled.
  - Yellow `Z` — manual pause override active.
- **Manual override.** If you actually want to pause, hit the toolbar popup and
  pick a duration (5/10/30/60 min), or press **Alt+Shift+Y** for a quick 10-minute
  pause. The override expires automatically.
- **Hotkey to toggle on/off:** **Ctrl+Shift+Y**.
- **Status pill** in the bottom-right corner of the player shows current state
  in color: green = ON, yellow = override, red = OFF.

## Install

### Firefox / Zen

1. Open `yt-music-auto-resume.xpi` (drag it onto a browser window, or
   double-click in your file manager).
2. Firefox/Zen prompts to add it. Click **Add**.
3. Done.

### Chrome / Edge / Brave / Arc / Vivaldi / Opera

1. Download `yt-music-auto-resume-chrome.zip`.
2. Extract it to a folder anywhere (you'll point at this folder each time you
   want to load the extension).
3. Open `chrome://extensions` (or `edge://extensions`, `brave://extensions`, etc.).
4. Toggle **Developer mode** on (top right).
5. Click **Load unpacked** and select the extracted folder.
6. The toolbar icon appears. Done.

> The "Developer mode" warning is expected — it's Chrome's way of saying
> "this extension wasn't installed from the Chrome Web Store." It does not
> phone home or send data anywhere; the extension code itself has zero
> network calls (see *Verify it's local* below).

To update after the author pushes a new build:
1. Replace the files in your extracted folder.
2. Click the **Reload** button on the extension's card in `chrome://extensions`.

## Hotkeys

| Hotkey             | Action                                  |
| ------------------ | --------------------------------------- |
| `Ctrl+Shift+Y`     | Toggle auto-resume on/off               |
| `Alt+Shift+Y`      | Pause for 10 minutes (override)         |

You can rebind them under `about:addons` (Firefox) or `chrome://extensions/shortcuts`
(Chrome).

## Sharing with friends

Two artifacts ship in this repo:

| File                                  | Use                                     |
| ------------------------------------- | --------------------------------------- |
| `yt-music-auto-resume.xpi`            | Firefox / Zen — drop into the browser.  |
| `yt-music-auto-resume-chrome.zip`     | Chromium browsers — extract, Load unpacked. |
| `yt-music-auto-resume-source.zip`     | Whole source folder for review.         |

Send whichever matches your friend's browser. The `.xpi` and `.zip` contain the
same files (same 8 entries, ~8 KB each).

## Files

```
manifest.json       MV3, works on Firefox 121+ and Chrome MV3
content.js          Auto-resume loop, runs on music.youtube.com
background.js       Service worker (Chrome) / event page (Firefox): badge + hotkey + alarms
popup.html/css/js   Toolbar popup UI
icons/icon-*.png    Toolbar icons
scripts/build.py            Repackages the folder into .xpi + .zip
scripts/build_icons.py      Regenerates the icons (no deps; pure stdlib)
scripts/build_source.py     Repackages the source folder as -source.zip
scripts/smoke_test.js       Headless wiring sanity check (no browser needed)
```

## Rebuild

```sh
python3 scripts/build.py            # writes yt-music-auto-resume.xpi + -chrome.zip
python3 scripts/build_icons.py      # regenerates icons (only if you change them)
python3 scripts/build_source.py     # writes yt-music-auto-resume-source.zip
node scripts/smoke_test.js          # headless wiring sanity check (no Firefox needed)
```

## Verify it's local

After installing, open the extension's permissions page:

- **Firefox/Zen:** `about:addons` → YT Music Auto-Resume → **Permissions**
- **Chrome/Edge/Brave:** `chrome://extensions` → Details → **Permissions**

You should only see:

- **Access your data for music.youtube.com** — required to read the player state.
- **Store data locally** — used for the on/off toggle and pause override.

There is **no** "Access your data for all websites" and **no**
"Exchange messages with any external program". The extension cannot phone home
because the manifest does not request any host permission beyond
`music.youtube.com`, and the JS source contains zero `fetch()` /
`XMLHttpRequest` / `importScripts(http…)` calls.

## Limitations / honesty

- This works by polling the `<video>` element and calling `.play()`. Other music
  services (Tidal, Spotify Web) use DRM-protected streams that ignore `.play()`
  from script — this extension is YouTube-Music-specific on purpose.
- If YouTube changes the player markup dramatically, the click-fallback selector
  in `content.js` may need a small update. The media-element path is robust to
  markup changes.
- The extension cannot prevent the OS-level audio ducking or a full system
  audio server restart. It can only fight the page-level pause that YouTube
  Music itself triggers.
- Chrome's "Load unpacked" requires keeping the extracted folder around. If you
  delete the folder, Chrome reports the extension as broken until you reload it
  from a new path. This is a Chrome limitation, not ours.

## License

MIT. Do whatever. Attribution appreciated but not required.