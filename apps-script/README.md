# SurajSheet Blank-only Autofill (free companion)

This companion uses Google Apps Script in the spreadsheet itself. It reads the current selection and writes the configured plain value only to cells whose value is empty and whose formula is empty. Existing values, formulas (even formulas whose displayed result is blank), and merged cells are skipped.

## Install once per spreadsheet

1. Open the Google Sheet where you want the tool.
2. Choose **Extensions → Apps Script**.
3. Replace the editor contents with [`Code.gs`](./Code.gs).
4. Add an HTML file named **Sidebar** and paste [`Sidebar.html`](./Sidebar.html).
5. Save the project and reload the spreadsheet.
6. Open **SurajSheet → Blank-only Autofill** and approve the script’s Google Sheets access prompt.

If that spreadsheet already has an `onOpen()` function, merge the menu-building lines from this project into the existing `onOpen()` instead of creating a second function with the same name.

If you installed the earlier companion and its Sheet sidebar already works, replace its `Sidebar.html` with this current file, save, reload the spreadsheet, and reopen **SurajSheet → Blank-only Autofill** once. The extension’s one-click bridge needs this updated sidebar page; your existing `Code.gs` can stay as it is.

## Use

The extension popup can send the fill request with one click, but it still relies on the open Apps Script sidebar to read formulas and values safely. The extension itself does not write into the grid.

1. Keep the SurajSheet sidebar open in the spreadsheet.
2. Select the target cells/range in the sheet.
3. Open the SurajSheet extension popup, go to **Entry Tools**, enter a plain value such as `0`, `N/A`, or `Pending`, then click **Fill blank cells with …** once. The popup waits for the sidebar’s safe checks and shows the filled/skipped counts.

You can also use **Fill selected blank cells** inside the sidebar itself. If the popup says the sidebar is not open, open **SurajSheet → Blank-only Autofill** from the spreadsheet’s top menu once and keep it open.

The sidebar saves the value in that spreadsheet’s document properties. A single run is limited to 1,000 selected cells to keep fragmented selections responsive. Plain numeric input such as `0` is stored as a number; identifiers such as `001` and other text remain text. Formula input beginning with `=` is rejected, and merged cells are conservatively skipped. Protected cells may fail to update; the sidebar reports those separately.

The script never writes to cells it identified as nonblank or containing a formula. As with any spreadsheet UI, avoid editing the same selection concurrently while a fill operation is running.
