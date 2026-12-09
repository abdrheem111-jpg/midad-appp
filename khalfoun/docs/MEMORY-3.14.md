# خلفون ٣.١٤: ذاكرة حقيقية — التصميم والخطة

(Design + implementation plan, roadmap phase 8. Decided by the agent; the owner was not asked.)

## Intent
The teacher asks «وش قلت لك عن الصف العاشر الأسبوع الماضي؟» and Khalfoun answers from what he
really remembers: facts the teacher told him (with history when they change), and every lesson
(a summary + the teacher's own words). Everything stays on the teacher's computer.

Non-goals: syncing between computers, remembering what is read on screen, a general chat log.
Anti-goals: losing the old memory, a native module that breaks the installer or CI, a model
download that tests or CI need, student data leaving the computer (except inside the turn sent
to Claude, which already happens today).

## Approaches considered (storage)
1. **better-sqlite3 + sqlite-vec + FTS5** (the research's first choice). Strong, but native:
   needs an Electron rebuild per version, sqlite-vec ships per-platform binaries, and FTS5's
   tokenizer does not normalize Arabic (we would normalize ourselves anyway). Risky for a
   teacher's installer built on Windows and for Linux CI.
2. **sql.js (WASM SQLite)**: no native build, but the whole DB is kept in memory and written as
   one blob anyway — the same as a JSON file, plus a 1.5 MB dependency and no vector search.
3. **One JSON file + in-memory index (chosen)**. A teacher's memory is a few thousand rows;
   BM25 over normalized tokens and brute-force cosine over 384-d vectors take ~1 ms. It reuses
   `main/storage.js` (atomic write, daily backups for a week, a damaged file kept aside and the
   last good backup loaded), needs no dependency, and encryption is one `safeStorage` call on
   the whole text.

## Embedding model
`intfloat/multilingual-e5-small` (MIT, 118M params, 384-d, good Arabic retrieval for its size),
the int8 ONNX export from `Xenova/multilingual-e5-small`, run with **onnxruntime-web, already
shipped** (`ort.wasm.min.mjs` works in Node/Electron main). EmbeddingGemma-300M is a little
better but is under the Gemma terms and is 2.5× bigger; BGE-M3 (MIT) is 568M — too heavy for
the teacher's Intel laptop next to the voice models. The tokenizer (XLM-R SentencePiece
unigram) is implemented in `core/unigram-tokenizer.js` from `tokenizer.json`, so no
transformers.js (which would pull onnxruntime-node, native).
Optional: downloaded by a button in the memory panel; without it search is keyword only.

## Design
- `core/memory-text.js`: `tokens(text)` (normalize + light Arabic stemming: و/ال/ب/ل prefixes,
  ات/ين/ون/ه suffixes, stop words), `Bm25`, `cosine`, `rrf(lists, k=60)`.
- `core/memory-store.js` `MemoryStore` (pure): `facts[]` {id, text, key, kind, from, to, pinned,
  source, uses, at}, `episodes[]` {id, kind:'lesson'|'session', period, cls, start, end, summary,
  topics, students, snippets[]}. `decide(fact)` → `add | update | noop | delete` (Mem0): same
  key + other value → old closes (`to = now`), a new row opens (Graphiti); near-duplicate → noop
  (+uses); «انسَ …» → delete. `search(q, {from,to,limit,vector})` hybrid with RRF;
  `profile()` ≤ 700 chars for every Claude turn; `importLegacy(memoryJson, teacherNotes)`.
- `core/recall.js`: `parseRecall(text, now)` → {query, from, to, label}; `parseRememberCmd`
  («تذكر ان…/احفظ ان…/انسى ان…»); `recallAnswer(hits, now)` (classic brain's answer).
- `core/lesson-summary.js`: `extractiveSummary(ep)`, `summaryPrompt(ep)`; `endedClasses` in
  `core/schedule.js` (periods that ended in the last 30 min, once per day each).
- `core/unigram-tokenizer.js` + `main/embedder.js` (ORT session, mean pooling, L2 norm, «query: »/
  «passage: » prefixes) + `EMBED_MODEL` in `main/setup.js` (pinned revision + sha256 when
  known; until pinned, the file is checked against the SHA-256 Hugging Face declares for it).
- `main/memory-db.js`: file `khalfoun-memory.json` in userData (JsonStore), optional
  encryption wrapper `{enc:'safeStorage', data}`, one-time migration (old files only read),
  background embedding, period-end summaries, `registerMemoryIpc`.
- Claude: `recall` tool (query, from/to dates or `range`), `remember` gains `key`, profile in
  every turn (`turnContext.profile`). Classic brain: recall/remember/forget sentences in
  `overlay.js`. Panel tab «🗂 ذاكرته»: search, facts (with closed history), lessons; edit, pin,
  delete; meaning-model download; encryption switch.

## Plan (native execution, TDD)
1. memory-text + tests → 2. memory-store (decide/history/search/profile/migration) + tests →
3. recall + lesson-summary + endedClasses + tests → 4. tokenizer + embedder + setup pins + tests
(fake session) → 5. memory-db (file, encryption, migration, summaries, IPC) + tests →
6. Claude tools/persona/turn profile + tests → 7. renderer (panel, classic recall) + UI check →
8. version 3.14.0, README, CLAUDE.md, NOTICE; `npm test`, smoke, test:ui; commit.

## Review focus
- Encrypted file on a machine where safeStorage cannot decrypt → file kept aside, never overwritten.
- Old memory.json missing/broken → migration skipped, nothing written to it.
- Model missing/corrupt → keyword search, no crash; vectors from another model ignored.
- Time words «الأسبوع الماضي» computed in local time (Sunday-start school week).
- A student name inside a fact is never sent anywhere but the Claude turn (already the case).
