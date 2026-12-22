// He writes and draws with his own hand. (see ./index.js)
export const WRITE = [
  {
    id: 'write_marker', ar: 'يمسك القلم ويكتب المسألة', moment: 'write', takes: 'line', demo: { line: '3x+5=20' },
    run(s, { line }) {
      const l = s.line(line, { show: false, x: -30 }); s.write(l); s.mood('proud'); s.pose({ bow: -0.06 }, 0.2, { async: true }); s.wait(0.15); s.clear(l);
    },
  },
];
