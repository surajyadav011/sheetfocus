# SheetFocus — Excel-Style Focus Cell for Google Sheets

A lightweight, zero-lag **Chrome Extension (Manifest V3)** that brings Excel's **Focus Cell** and smart data-entry guides to Google Sheets **without modifying your data, formulas, cell colors, or edit history**.

## Features (v1.3.0)
- **Smart Data Validation Toast (Local Check):**
  - Set rules per column (e.g. `Col A · Number · 10 digits`, `Col B · Phone · 10 digits`, `Text Only`, `Email`, `No Blank`, `No Duplicate`).
  - Flags alphabets, extra/missing digits, wrong formats, accidental blanks, and session duplicates with a small non-blocking warning pop-up — **zero changes to sheet data**.
- **Compact / Minimal Pill Mode:** Collapse the floating pill into a tiny draggable status bubble with one click (or toggle in **Settings**). Click the bubble anytime to expand back.
- **Auto Color Cell (Complete Row / Column / Both):** Always-on translucent highlight mode independent of Focus toggle. Choose **Complete Row**, **Complete Column**, or **Both** plus presets or a custom color picker.
- **Required Columns Gate (Guided Manual Data Entry):**
  - Configure 1, 2, or more required columns with optional titles (e.g. `A:Name, B:Phone` or `A, D`).
  - Live progress chips (`A✓`, `B○`) appear on the floating pill; clicking a chip jumps to that cell in the current row.
  - On `Enter`, `Tab`, or `ArrowDown`, if any required column in the row is still empty, SheetFocus stays on the row and focuses the next missing required column. Once all are filled, it advances smoothly to the next row.
  - Need to skip an empty/header row? Press **`Alt+Shift+N`** (customizable in **Settings**) or click the Skip icon `⏭` on the pill.
- **Instant Row & Column Highlight (`Alt+S`):** Press once to highlight the active row & column; press again to return to normal.
- **Master ON/OFF Toggle:** Top of the popup **and** the draggable on-sheet floating pill. Turning it **OFF** completely disables overlay, shortcut, Peek Mode, and Reading Ruler.
- **Peek Mode (Hold-to-Focus):** Hold a key (default `Alt`; options: `Alt`, `Ctrl`, `Alt+Shift`, `Shift`) to temporarily view the crosshair — release to hide instantly. Includes its own ON/OFF toggle and tap-delay guard so `Alt+S` never flickers.
- **Reading Ruler Mode:** Horizontal translucent guide band that follows your mouse cursor smoothly **without selecting any cell** — ideal for fast auditing. Adjustable height & opacity + quick button on the floating pill.
- **Quick Copy Coordinate (`Alt+C` or click cell badge):** Click the active cell coordinate (e.g. `C14`) on the floating pill or press `Alt+C` to copy it instantly.
- **Column Anchor + Auto Color-Shift (`Alt+P`):**
  - Pin your active data-entry column (`Alt+P` or Pin icon) **or** let auto-track remember the last cell where you typed/pressed Enter.
  - The moment you drift to another column, the highlight **automatically shifts color** (default Warm Amber) and a glowing **`↩ D14`** chip appears on the pill.
  - Click **`↩ D14`** to jump straight back to your data-entry cell!
- **Custom Shortcut Recorder:** Change your toggle shortcut in **Settings** with validation & conflict warnings.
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
1. Run `npm run build` (already built if `dist/` exists).
2. Open `chrome://extensions/`
3. Enable **Developer mode** (top-right).
4. Click **Load unpacked** and select the **`dist/`** folder inside this repository.
5. Open any Google Sheet (or press `F5` on an already-open tab).

## Shortcuts Summary
| Action | Default | Customizable |
|---|---|---|
| Toggle Focus Mode | `Alt + S` | Yes (Settings tab) |
| Skip to Next Row (Gate) | `Alt + Shift + N` | Yes (Settings tab) |
| Peek Mode (Hold) | Hold `Alt` | Yes (Entry Tools tab) |
| Pin / Unpin Entry Column | `Alt + P` | Toggle ON/OFF |
| Quick Copy Cell Coordinate | `Alt + C` (or click badge) | Toggle ON/OFF |
