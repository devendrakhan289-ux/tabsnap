# TabSnap — Tab Snapshot Manager

A Chrome extension (Manifest V3, vanilla JS, no build step, no backend) that saves your current window's tabs as a snapshot, restores them in one click, closes duplicate tabs, and exports a snapshot as a Markdown list.

Built for the **Silicon Valley Buildathon** (Devpost, deadline Dec 15, 2026 11:45 PM EST / Dec 16, 2026 12:45 CST). Solo student project, built during the event window.

## What it does

- **Save current window** — one click saves every tab (title + URL) as a named snapshot, stored locally. `chrome://` pages are skipped.
- **Restore** — reopen a whole snapshot in a new window, in the original order.
- **Dedupe** — find tabs with the same URL in the current window and close the duplicates, keeping the first. Reports how many were closed.
- **Export Markdown** — copy a snapshot as `- [title](url)` lines, ready to paste into notes, docs or chat.
- **Search & rename** — filter snapshots by name, tab title or URL; click a snapshot name to rename it.
- **Local only** — all data lives in `chrome.storage.local`. No account, no server, no analytics, nothing leaves your machine.

## Install (load unpacked, 1 minute)

1. Open Chrome and go to `chrome://extensions/`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this folder.
4. Click the TabSnap icon in the toolbar (pin it if needed).

Requires Chrome / Edge / any Chromium browser. No extra setup.

## How to demo (30 seconds)

1. Open 4–5 tabs (include one duplicate URL).
2. Click TabSnap → **Save current window** → see `已保存 N 个标签`.
3. Click **Dedupe** → see `关闭了 1 个重复标签，保留 N 个`.
4. Click **Export Markdown** on the snapshot → paste into any editor to see the link list.
5. Click **Restore** → the whole set reopens in a new window.

## Files

- `manifest.json` — MV3 manifest (permissions: `tabs`, `storage`)
- `popup.html` / `popup.css` / `popup.js` — popup UI and all logic
- `background.js` — service worker, seeds empty storage on install
- `icons/` — PNG icons generated locally (see note below)

## Testing

- `node --check popup.js` / `background.js` — syntax passes.
- `python3 -m json.tool manifest.json` — valid JSON.
- A Node harness with stubbed `chrome.tabs` / `chrome.storage.local` / `chrome.windows` exercised the real `popup.js`: save (3 tabs, `chrome://` skipped), dedupe (1 duplicate closed), restore (new window with 3 URLs), Markdown export (clipboard text correct), and search with no match (`无匹配快照`). All passed.

The two DeepSeek code-generation calls for this project hit the model's token budget on reasoning before producing text; the working code was produced by splitting the build into two calls (main files, then completion) and fixing the seams by hand — the async-listener fix and the CSS/JS class alignment are documented in the commit history, not hidden.

## Note on icons

The extension loads and works without a custom icon (Chrome shows its default). Custom PNG icons are generated in `icons/` locally; they are not in this repo yet because the GitHub push path used here accepts UTF-8 text only. Before the Devpost submission, upload `icons/icon16.png`, `icon48.png`, `icon128.png` via the GitHub web UI and re-add the `"icons"` block to `manifest.json`.

## Privacy

TabSnap reads tab titles and URLs only when you click Save / Dedupe, and stores them only in your browser's local storage. It makes no network requests.

## License

MIT — see `LICENSE`.
