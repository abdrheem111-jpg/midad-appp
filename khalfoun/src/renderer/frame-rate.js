// How often Khalfoun is drawn. A full-screen transparent window costs the graphics chip every
// frame, all day, on a teacher's laptop: so he is drawn smoothly when something happens, more
// gently when he only breathes, and slowly when he sleeps.

/**
 * @param {{asleep: boolean, mode: string, playing: boolean, talking: boolean, busy: boolean, light?: boolean, inside?: boolean}} s
 *   busy: anything else on screen moving (an effect, a drag, a panel animating, the mouse on him)
 *   light: 3.26 «الحركة: خفيفة» (a weak PC or a teacher who wants him calm): 20 a second at rest
 * @returns {number} milliseconds between drawings (0 = every frame)
 */
export function frameInterval(s) {
  if (s.inside) return 100; // he is explaining inside the card: this body is not drawn at all
  if (s.talking || s.playing || s.busy) return 0;
  if (s.mode !== 'idle' && s.mode !== 'sleep' && s.mode !== 'focus') return 0; // walking, falling, dragged…
  if (s.asleep || s.mode === 'sleep') return 125; // 8 a second: slow breathing
  if (s.light) return 50; // 20 a second: still blinks and breathes, half the drawing
  return 33; // 30 a second: idle breathing and blinking still look alive
}
