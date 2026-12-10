# Khalfoun 3.16 — live, playful explanations (design)

## Intent
The teacher wants explanations on the projector to feel alive: things move, little characters
act the maths, Khalfoun reacts and talks in step. Inspiration: the viral "stick figures tip the
monitor" video (an equation on a tilting beam, a figure carries «+2» across «=», it lands as «−2»).
Success: a class watches a scene, can follow each move, and the teacher drives it by voice.

## Goals / non-goals / anti-goals
- Goals: a pure timeline engine (`core/live-scenes.js`) + one canvas card (`renderer/live-explain.js`);
  8 scene kinds; voice control; Claude tool `live_explain`; offline phrases.
- Non-goals: video export, physics simulation, new avatar animations.
- Anti-goals: wrong maths (every balance move comes from SymPy steps, or the same exact JS
  fallback for linear equations); a GPU-heavy always-running loop; unreadable text from the back
  of the class; anything the teacher says reaching a shell.

## Approaches considered
1. **One card, pure beats + painter per kind (chosen).** The core turns data into beats, each beat
   carrying the full state after it, so next/back/replay are trivial and testable. The renderer
   interpolates between two states with a per-kind painter. Small, testable, works with board placement.
2. DOM/CSS-animated tiles. Easy text, but tilting a beam with carried tiles, helpers and particles is
   awkward and heavy in a transparent always-on-top window.
3. Extend the existing steps deck (ink items). Reuses typesetting but has no notion of motion between
   states; would turn into a second engine inside ink.js.

## Decisions (my calls)
- Scene kinds: balance (equations), fraction (khubz cut and shared, also same-denominator addition),
  array (dates in rows; ×, commutativity), numberline (a helper hops; negatives), place (bundles of
  sticks; hundreds/tens/ones), percent (a dallah pours into a glass), area (rectangle grid,
  parallelogram cut-and-move, triangle = half), story (think bubble, helpers act give/take/eat/buy).
- Balance driven by SymPy steps: each step is parsed into signed terms per side; a change where both
  sides change by the same amount is a *move* (term crosses «=», sign flips mid-air); a side whose
  terms collapse is a *merge*; `ax = b → x = b/a` is a *divide* (tiles split into a equal groups);
  anything else is a *rewrite* (fade/morph). The first move can *ask* «وين يروح هذا؟» and wait.
- Tile labels typeset with the board's own `mathBox/drawCanvas` (RTL, digits, minus side).
- Card placed by the lesson board like the solid/plane cards (new board kind `live`).
- Khalfoun: each beat may carry `say`, `anim` (existing names only), `emotion`; he points left/right
  towards the moving thing. Speech: `showBubble` + `voiceOut.speak` (public API only); a beat holds
  until the speech is done and the bubble could be read.
- Frame loop: rAF, drawn at most every 33 ms, stops when the beat is settled. Reduced effects
  (`fxEnabled === false` or prefers-reduced-motion): no particles, no slips, no wobble.
- Voice controls when the card is open: كمل/التالي, رجع/السابق, عيد, عيد من البدايه, أسرع, أبطأ,
  وقف, سكر الشرح. Click a tile → replay its move; click elsewhere on the stage → replay the beat.
- No new action type: like `solid_3d`/`coordinate_plane`, it only draws on the overlay.
