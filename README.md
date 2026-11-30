# manuscriptvv

A dark scientific manuscript editor with a continuous draft, meaning-based rewrite briefs, and protected PMID citations.

## Open the editor

Open **`index.html`** in a modern browser for standalone editing, reference management, manual meaning notes, saved briefs, and export. The same self-contained file is available at `dist/index.html`.

For automatic meaning analysis, install Node.js and the Codex CLI, sign in to Codex, then run:

```sh
npm start
```

On Windows, you can also double-click **`Start Manuscript Studio.cmd`**. The local application opens at `http://127.0.0.1:8766/`. There are no third-party npm dependencies.

## Manuscript workflow

1. Open multiple TXT sections or create a new file and paste source text.
2. Import NBIB files or a folder, search references, and insert exact `[PMID]` tokens from records.
3. Edit anywhere in the continuous full draft. There are no sentence blocks or writing tabs to activate.
4. Select a passage or place the cursor in a paragraph, then choose **Analyze meaning** in the local app. The pinned brief shows its essence, purpose, key points, qualifications, and things to preserve, with exact supporting source quotes.
5. Review conservative local spacing/grammar suggestions, scientific-token changes, and the original text. Use Undo / Redo and named checkpoints as needed.
6. Save TXT with `[PMID]` intact for EndNote. Export all sections as ZIP, combine sections, export cited NBIB records, and download portable workspace JSON backups.

## Citations and data

All square-bracket groups are protected conservatively, including PMIDs, grouped numeric references, and existing EndNote fields. Normal typing, pasting, and Find / replace cannot change their exact text, count, or order. Explicit insertion is required for new references. The author controls surrounding wording and reviews whether each citation still supports the revised claim.

Original disk files are not overwritten. Drafts, originals, notes, meaning briefs, checkpoints, and imported references are saved in the current browser. Autosave is device/origin specific; export a workspace backup when moving browsers or devices. Both version 1 and version 2 workspace backups can be imported.

Automatic meaning analysis uses the local application and an existing Codex login. Only clicking Analyze submits the selected passage or current paragraph; reference strings are removed before model submission. The analyzer runs ephemerally and read only, with shell tools, apps, plugins, browser access, and multi-agent execution disabled. The local service binds to loopback and rejects other origins. Model output does not replace the draft or generate citation tokens.

Standalone HTML supports offline editing, notes, and displaying saved briefs. New model-backed analysis requires the local application. Source quotes and numeric validation support author review; they do not guarantee semantic correctness or validate scientific claims. Local grammar rules and browser spellcheck remain conservative aids.

## Development

```sh
npm test
npm run build
npm start
```

The build produces matching standalone files at `index.html` and `dist/index.html`. With the local service running, check its request validation with:

```sh
node --test tests/server.test.mjs
```

- `src/`: interface, dark stylesheet, and citation-safe text operations.
- `meaning.mjs` and `meaning-schema.json`: local semantic analyzer and response schema.
- `serve.mjs`: local application service.
- `tests/`: functional tests using synthetic text.

Manuscript TXT files, NBIB libraries, workspace backups, credentials, and private hosting configuration are excluded from this repository.
