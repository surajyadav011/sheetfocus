# SurajSheet — Excel-Style Focus Cell for Google Sheets

**Website:** [surajyadav011.github.io/sheetfocus](https://surajyadav011.github.io/sheetfocus/)

**Latest extension build:** [SurajSheet v1.5.16](https://github.com/surajyadav011/sheetfocus/releases/latest)

A lightweight, zero-lag **Chrome Extension (Manifest V3)** that brings Excel's **Focus Cell** and smart data-entry guides to Google Sheets without modifying your data, formulas, cell colors, or edit history. The optional free Apps Script autofill companion is separate and writes only to verified blank cells in your selection.

## Features (v1.5.16)
- **Smart Data Validation Toast (Local Check):**
  - Set rules per column (e.g. `Col A · Number · 10 digits`, `Col B · Phone · 10 digits`, `Text Only`, `Email`, `No Blank`, `No Duplicate`).
  - Checks typing, cell commits, and pasted ranges with a small non-blocking warning pop-up — **zero changes to sheet data**.
  - Duplicate checks use values entered, pasted, or visited during this extension session; a complete scan of untouched existing cells needs Google Sheets API access.
- **Compact / Minimal Pill Mode:** Collapse the floating pill into a tiny draggable status bubble with one click (or toggle in **Settings**). Click the bubble anytime to expand back.
- **Auto Color Cell (Complete Row / Column / Both):** Independent click-follow highlight with its own color, intensity, scope, and toggle shortcut (`Alt+Shift+A` by default). Its `A:` address updates with the selection. If it lands on the pinned Focus cell, Auto Color pauses there so both modes never color the same target cell.
- **Required Columns Gate (Guided Manual Data Entry):**
  - Configure 1, 2, or more required columns with optional titles (e.g. `A:Name, B:Phone` or `A, D`).
  - Live progress chips (`A✓`, `B○`) appear on the floating pill; clicking a chip jumps to that cell in the current row.
  - On `Enter`, `Tab`, or `ArrowDown`, if any required column in the row is still empty, SurajSheet stays on the row and focuses the next missing required column. Once all are filled, it advances smoothly to the next row.
  - Need to skip an empty/header row? Press **`Alt+Shift+N`** (customizable in **Settings**) or click the Skip icon `⏭` on the pill.
- **Pinned Focus Cell (`Alt+S`):** Press once to pin the highlight to the currently selected cell. It stays on that exact cell while you click elsewhere or scroll the grid. Press again to turn Focus off.
- **Master ON/OFF Toggle:** Top of the popup **and** the draggable on-sheet floating pill. Turning it **OFF** completely disables overlay, shortcut, Peek Mode, and Reading Ruler.
- **Peek Mode (Hold-to-Focus):** Hold a key (default `Alt`; options: `Alt`, `Ctrl`, `Alt+Shift`, `Shift`) to temporarily view the crosshair — release to hide instantly. Includes its own ON/OFF toggle and tap-delay guard so `Alt+S` never flickers.
- **Reading Ruler Mode:** Horizontal translucent guide band that follows your mouse cursor smoothly **without selecting any cell** — ideal for fast auditing. Adjustable height & opacity + quick button on the floating pill.
- **Quick Copy Coordinate (`Alt+C`):** Press `Alt+C` to copy the active cell coordinate. The floating `F:` and `A:` chips jump to their respective cells.
- **Quick Column Jump:** Click `+` on the floating pill to add a saved column shortcut such as `C` or `C:Phone`; a spaced `Jump C` or `Jump Phone (C)` chip appears beside the cell badges. Click it to jump to that column on the current row. The pill editor handles typing and Enter without triggering sheet shortcuts or row gates. Manage the same synced list in Entry Tools or Settings.
- **Blank-only Autofill (free Apps Script companion):** Set the value and fill selected blank cells from the Google Sheets sidebar opened by **SurajSheet → Blank-only Autofill**. Autofill actions remain script-only; the extension’s Entry Tools tab has a setup-guide link at the bottom. Existing values, formula cells (including formulas displaying blank), and merged cells are skipped. Setup steps are in [`apps-script/README.md`](./apps-script/README.md).
- **Column Anchor + Auto Color-Shift (`Alt+P`):**
  - Pin your active data-entry column (`Alt+P` or Pin icon) **or** let auto-track remember the last cell where you typed/pressed Enter.
  - The moment you drift to another column, the highlight **automatically shifts color** (default Warm Amber) and a glowing **`↩ D14`** chip appears on the pill.
  - Click **`↩ D14`** to jump straight back to your data-entry cell!
- **Custom Shortcut Recorders:** Configure Focus Cell (`Alt+S`), Auto Color Cell (`Alt+Shift+A`), and Skip Row shortcuts separately in **Settings**, with conflict warnings.
- **4 Highlight Modes:** Crosshair, Row Only, Column Only, Spotlight + 6 color presets + custom color picker + live interactive mini-sheet preview.

## Project Structure
```text
├── src/                    # Extension source files
│   ├── manifest.json       # Manifest V3 config (minimal storage permission)
│   ├── background.js       # Service worker: defaults & badge sync
│   ├── shared/config.js    # Presets, shortcut helpers & settings sanitizer
│   ├── content/            # Canvas border detector, Shadow DOM overlay & pill
│   ├── popup/              # Modern 3-tab popup UI, live preview & recorder
│   └── icons/              # 16, 32, 48, 128px PNG icons
├── scripts/
│   ├── build.mjs           # Builds & verifies dist/ (zero dependencies)
│   └── test.mjs            # Unit tests for config, shortcuts & sanitization
├── dist/                   # Production unpacked Chrome extension (generated)
├── package.json
├── .gitignore
└── README.md
```

## Build & Verify
```bash
npm run verify   # runs unit tests + builds and validates dist/
```
Individual commands:
- `npm test` — runs unit tests in `scripts/test.mjs`
- `npm run build` — generates a clean `dist/` folder and validates `manifest.json` + JS syntax

## Install in Chrome
1. Download the latest ZIP from [GitHub Releases](https://github.com/surajyadav011/sheetfocus/releases/latest) and extract it. Or build from source with `npm run build`.
2. Open `chrome://extensions/`
3. Enable **Developer mode** (top-right).
4. Click **Load unpacked** and select the extracted folder (or the repository's **`dist/`** folder).
5. Open any Google Sheet (or press `F5` on an already-open tab).

## Set up Blank-only Autofill

The autofill companion runs inside Google Sheets using Apps Script, so it does not require a paid API or a Google Cloud OAuth client. Add [`apps-script/Code.gs`](./apps-script/Code.gs) and [`apps-script/Sidebar.html`](./apps-script/Sidebar.html) in **Extensions → Apps Script**, then follow the setup and usage steps in [`apps-script/README.md`](./apps-script/README.md). Google will ask you to authorize spreadsheet edits because filling blank cells changes sheet data. The script checks each target cell’s value and formula before writing.

## License

SurajSheet is released under the [MIT License](./LICENSE).

## Shortcuts Summary
| Action | Default | Customizable |
|---|---|---|
| Toggle Focus Mode | `Alt + S` | Yes (Settings tab) |
| Toggle Auto Color Cell | `Alt + Shift + A` | Yes (Settings tab) |
| Skip to Next Row (Gate) | `Alt + Shift + N` | Yes (Settings tab) |
| Peek Mode (Hold) | Hold `Alt` | Yes (Entry Tools tab) |
| Pin / Unpin Entry Column | `Alt + P` | Toggle ON/OFF |
| Quick Copy Cell Coordinate | `Alt + C` | Toggle ON/OFF |
