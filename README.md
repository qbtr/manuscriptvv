# manuscriptvv

A compact, pure-black manuscript editor with a monospace matrix layout and protected PMID citations.

## Open the editor

Open **`index.html`** in a modern browser. All editing, reference management, notes, local checks, and exports work offline. The same self-contained file is available at `dist/index.html`.

For an optional local static server, install Node.js and run:

```sh
npm start
```

On Windows, you can also double-click **`Start Manuscript Studio.cmd`**. The editor opens at `http://127.0.0.1:8766/`. No Codex login, model connection, or third-party npm dependencies are required.

## Manuscript workflow

1. Open multiple TXT sections or create a new file and paste source text.
2. Import NBIB files or a folder, search references, and insert exact `[PMID]` tokens from records.
3. Edit immediately in the full-height continuous draft. The document starts at the top of the workspace; the page does not scroll to reach the editor.
4. Toggle **Source** for a side-by-side original, or open **Tools** for notes, changes, checks, and citation auditing. These panels stay out of the default writing area.
5. Review conservative local spacing/grammar suggestions, scientific-token changes, and the original text. Use Undo / Redo and named checkpoints as needed.
6. Save TXT with `[PMID]` intact for EndNote. Export all sections as ZIP, combine sections, export cited NBIB records, and download portable workspace JSON backups.

## Citations and data

All square-bracket groups are protected conservatively, including PMIDs, grouped numeric references, and existing EndNote fields. Normal typing, pasting, and Find / replace cannot change their exact text, count, or order. Explicit insertion is required for new references. The author controls surrounding wording and reviews whether each citation still supports the revised claim.

Original disk files are not overwritten. Drafts, originals, notes, checkpoints, and imported references are saved in the current browser. Autosave is device/origin specific; export a workspace backup when moving browsers or devices. Existing version 1 and version 2 workspaces are supported without changing manuscript text. Historical saved brief data remains in backups for compatibility, but no analysis controls or service remain.

The automatic analyzing function has been removed from the interface and the local server. The HTML blocks outgoing application connections. Local grammar rules and browser spellcheck remain conservative aids; scientific-token prompts do not validate claims.

## Development

```sh
npm test
npm run build
npm start
```

The build produces matching standalone files at `index.html` and `dist/index.html`. Tests include citation preservation, backup compatibility, and verification that the static server has no analysis endpoints. To run only the server checks:

```sh
node --test tests/server.test.mjs
```

- `src/`: compact interface, pure-black matrix stylesheet, and citation-safe text operations.
- `serve.mjs`: optional static file server.
- `tests/`: functional tests using synthetic text.

Manuscript TXT files, NBIB libraries, workspace backups, credentials, and private hosting configuration are excluded from this repository.
