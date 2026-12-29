// Draws one wire between two boxes. Works in "along" (the way the flow runs)
// and "across", then swaps x and y when the flow runs down the page.
export interface Box { x: number; y: number; w: number; h: number }
type Point = [along: number, across: number];

export function route(from: Box, to: Box, down: boolean) {
  const turn = (b: Box) => (down ? { a: b.y, c: b.x, la: b.h, lc: b.w } : { a: b.x, c: b.y, la: b.w, lc: b.h });
  const [f, t] = [turn(from), turn(to)];
  const [fMid, tMid] = [f.c + f.lc / 2, t.c + t.lc / 2];
  const xy = ([a, c]: Point) => (down ? [c, a] : [a, c]);

  let points: Point[];
  let tag: Point;
  if (t.a > f.a) {
    const bend = (f.a + f.la + t.a) / 2;
    points = [[f.a + f.la, fMid], [bend, fMid], [bend, tMid], [t.a, tMid]];
    tag = down ? [t.a - 8, tMid + 10] : [(f.a + f.la + t.a) / 2 + (fMid === tMid ? 0 : 6), tMid - 10];
  } else if (t.a < f.a) {
    // Back to an earlier step: loop round the outside.
    const edge = Math.min(f.c, t.c) - 24;
    const [fa, ta] = [f.a + f.la / 2, t.a + t.la / 2];
    points = [[fa, f.c], [fa, edge], [ta, edge], [ta, t.c]];
    tag = [(fa + ta) / 2, down ? edge - 8 : edge + 5];
  } else {
    const ahead = t.c > f.c;
    const a = f.a + f.la / 2;
    points = [[a, ahead ? f.c + f.lc : f.c], [a, ahead ? t.c : t.c + t.lc]];
    tag = [a, (points[0][1] + points[1][1]) / 2];
  }

  const p = points.map(xy).filter((q, i, all) => !i || Math.hypot(q[0] - all[i - 1][0], q[1] - all[i - 1][1]) > 0.5);
  const toward = (a: number[], b: number[], by: number) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [a[0] + ((b[0] - a[0]) * by) / length, a[1] + ((b[1] - a[1]) * by) / length];
  };
  const last = p[p.length - 1];
  const before = p[p.length - 2];
  let d = `M${p[0]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const r = Math.min(8, Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) / 2, Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) / 2);
    d += `L${toward(p[i], p[i - 1], r)}Q${p[i]} ${toward(p[i], p[i + 1], r)}`;
  }
  d += `L${last}`;

  const [bx, by] = toward(last, before, 7);
  const [nx, ny] = [((last[1] - by) * 5) / 7, ((last[0] - bx) * 5) / 7];
  const [x, y] = xy(tag);
  return {
    d,
    head: `M${bx + nx} ${by - ny}L${last}L${bx - nx} ${by + ny}`,
    label: { x, y, 'text-anchor': !down ? 'middle' : t.a < f.a ? 'end' : 'start' },
  };
}
