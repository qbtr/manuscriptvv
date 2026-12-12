# manuscriptvv

A compact manuscript editor with white text on pure black, a left file sidebar, adjustable reading fonts/spacing/colors, memory-only drafting, and exact bracketed PMID protection.

## Open the editor

Double-click **Start Manuscript Studio.cmd** on Windows, or run `npm start` with Node.js installed. The editor opens at **http://127.0.0.1:8766/**. There are no third-party npm dependencies.

You can also open **index.html** directly. Editing, NBIB references, local checks, imported journal profiles, and exports work offline in the self-contained HTML file. New online journal surveys require the local server, internet access, and an installed, signed-in Codex CLI. The hosted static copy supports importing and reviewing saved surveys; use the local editor for automatic lookup.

## Writing workflow

1. Open multiple TXT sections or create a new file. Files and primary controls stay on the left; the draft fills the remaining height. **Cycle mode** displays every loaded TXT as a small card with its actual draft text visible and a slight edge overlap. The responsive card board is no longer limited to three document layers. Left/Right selects cards with wraparound; Prev/Next and card titles also navigate. Enter or click a card’s text to edit it in place, use **Expand** for the full-size editor, press Esc to browse again, or use Alt+Left/Right to select cards while editing. Long text scrolls inside each card. Each file retains its cursor and scroll position. Arrow keys in text/number fields keep their normal behavior. Cycle mode is included in workspace backups without browser autosave.
2. Import NBIB files or a reference folder through **Refs**. Search records and insert the exact `[PMID]` from the imported record.
3. Write continuously in the draft. Use **Appearance** for reading fonts, text color presets/custom hex, word spacing, line spacing, and size. These are display settings; manuscript characters stay unchanged. Toggle **Source** for the original alongside it. The main editor has no analysis panel.
4. Change **Goal** directly above the draft. Goals are saved per file; clear the field to remove one. Counts exclude bracketed citations.
5. Use **Tools** for conservative local spacing/grammar suggestions, notes, original-to-draft changes, citation audits, checkpoints, and exports.
6. Browser autosave is off. Use **Save workspace** (or Ctrl/Command+Shift+S) to keep all files, notes, references, journal profiles, and appearance settings in one JSON file before closing/reloading. Use **Tools → Restore workspace** to reopen it. **Save** downloads the active TXT with bracketed PMIDs intact for EndNote. Export all sections as ZIP, combine them in sidebar order, export cited original NBIB records, or download a complete workspace backup.

## Journal instructions by name

Open **Journal**, enter a journal name, and press **Survey**. Article type is optional; supplying it narrows the search. The local service uses the existing Codex login and live web search to find official journal/publisher author instructions.

The report covers word/item limits, citation rules, sections, abstract structure, formatting, declarations, and submission requirements. Rules link to their source and identify the applicable article type. Unknown limits remain unknown, and explicitly unlimited requirements remain separate. Ambiguous journal names produce candidates when available. Stated rules need source links from actual web results. Unknown rules may cite the official page checked. Unconfirmed optional sources are removed and their rules become unknown without discarding supported rules. If only official indexed excerpts are available, the report is visibly marked partial. Extraction still needs the author's review; blocked or incomplete instructions are reported rather than filled from memory.

Choose an article type to filter its rules. Check boxes record your own review. **Set file goal** explicitly applies a numeric word limit to the current file; check that the file contains the limit's stated scope (abstract, main text, total manuscript, or title). Character limits are displayed as character limits and never become word goals. Surveys do not change prose or convert PMIDs.

Surveys and checklists stay in memory and are included when you save a workspace backup. Export/import individual journal profiles to use them in the offline or hosted editor. The report shows its retrieval date; run a fresh survey when preparing a submission.

Only `journalName` and `articleType` are accepted by the research endpoint. Draft text, filenames, NBIB records, and citation inventories are never attached to a lookup. The research process has web search enabled and shell, filesystem tools, apps, plugins, browser control, and other agents disabled. It runs outside the manuscript workspace and does not persist research sessions. Survey requests use your Codex account and its applicable usage limits.

## Citations and local data

All square-bracket groups are protected conservatively, including PMIDs, grouped references, and existing EndNote fields. Typing, pasting, and Find / replace cannot change their exact text, count, or order. Add new references explicitly through **Refs**. Review whether the surrounding wording still supports each citation.

Original disk files are not overwritten. Drafts, originals, notes, checkpoints, references, goals, journal profiles, and appearance settings stay in memory while the tab is open. No workspace or preference data is written to localStorage, sessionStorage, or IndexedDB. Save a workspace backup before closing/reloading; TXT exports contain manuscript prose only. An older browser autosave is loaded once for recovery. **Tools → Browser storage** lets you export and remove that copy without clearing unrelated browser data. Unsaved workspace changes trigger a close/reload reminder. Version 1/2 workspaces remain supported without changing manuscript text. Historical saved brief data is retained for backup compatibility; manuscript analysis controls and endpoints remain removed.

## Development

```sh
npm run build
npm test
npm start
```

The build produces matching standalone files at **index.html** and **dist/index.html**. Tests cover citation preservation, workspace compatibility, journal validation, source URL provenance, article-type separation, and the local service's name-only request contract.

- `src/`: interface, stylesheet, citation operations, and shared journal-profile validation.
- `serve.mjs`: loopback editor server and asynchronous journal jobs.
- `journal-survey.mjs` / `journal-schema.json`: restricted live research and structured output.
- `tests/`: synthetic functional tests, requiring no live research or login.

Manuscripts, NBIB libraries, workspace backups, credentials, and private hosting configuration are excluded from this repository.
