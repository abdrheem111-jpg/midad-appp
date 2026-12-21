// 5.11 «نظرة وحدة»: the buttons, boxes, tabs and menus of the window in front come WITH the
// screen picture (look_screen), each with its place in the picture, so Claude can press one by
// number (ui_press) right away instead of asking for the list in a second turn.
// Idea from Freefall's element table sent with every frame (github.com/walidboulanouar/freefall,
// MIT License, Copyright (c) 2026 Freefall contributors); written again here for Khalfoun. Pure code.

/** The kinds of items a teacher asks Khalfoon to press, tick, open or type in. */
const PRESSABLE = new Set(['Button', 'SplitButton', 'MenuItem', 'TabItem', 'ListItem', 'TreeItem', 'DataItem',
  'CheckBox', 'RadioButton', 'Hyperlink', 'ComboBox', 'Edit', 'Document']);

/** How many items go with one picture (Office ribbons have hundreds: the first ones in the window's order). */
export const GLANCE_MAX = 60;

const rectOf = (s) => {
  const n = String(s || '').split(',').map(Number);
  return n.length === 4 && n.every(Number.isFinite) && n[2] > 0 && n[3] > 0 ? { x: n[0], y: n[1], w: n[2], h: n[3] } : null;
};

/**
 * The lines that go under the picture.
 * @param {Array<{id: number, type: string, name: string, rect: string, flags: string, dialog?: string}>} elements from parseUiLines
 * @param {(x: number, y: number) => {x: number, y: number}} toPicture physical screen pixels -> picture pixels
 * @param {{width: number, height: number}} picture
 * @param {{max?: number, idBase?: number}} [o] idBase: added to each number shown (look_screen's own numbers)
 * @returns {{lines: string[], shown: number, total: number}}
 */
export function glanceLines(elements, toPicture, picture, o = {}) {
  const max = o.max || GLANCE_MAX;
  const rows = [];
  for (const el of elements || []) {
    if (!PRESSABLE.has(el.type)) continue;
    if (/(^|\s)p(\s|$)/.test(el.flags)) continue; // password boxes are never touched, so never offered
    const name = String(el.name || '').replace(/[\r\n\t]+/g, ' ').trim();
    if (!name && !/v/.test(el.flags)) continue; // an unnamed button can't be asked for; an unnamed box can be filled
    const r = rectOf(el.rect);
    if (!r) continue;
    const c = toPicture(r.x + r.w / 2, r.y + r.h / 2);
    if (!(c.x >= 0 && c.y >= 0 && c.x < picture.width && c.y < picture.height)) continue; // off the picture (scrolled away, another screen)
    rows.push({ el, name, c });
  }
  // a dialog sits on top of its window: its buttons come first, the rest keep the window's order
  const ordered = [...rows.filter((r) => r.el.dialog), ...rows.filter((r) => !r.el.dialog)];
  const lines = ordered.slice(0, max).map(({ el, name, c }) => {
    const flags = String(el.flags || '').trim();
    return `[${el.id + (o.idBase || 0)}] ${el.type} «${name.slice(0, 60)}» @${Math.round(c.x)},${Math.round(c.y)}${flags ? ` (${flags})` : ''}${el.dialog ? ` [في نافذة تسأل: «${String(el.dialog).slice(0, 60)}»]` : ''}`;
  });
  return { lines, shown: lines.length, total: rows.length };
}
