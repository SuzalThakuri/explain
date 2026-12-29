// Draws one wire between two boxes in a flow that runs down the page.
export interface Box { x: number; y: number; w: number; h: number }
type Point = [x: number, y: number];

export function route(from: Box, to: Box) {
  const [fMid, tMid] = [from.x + from.w / 2, to.x + to.w / 2];
  let points: Point[];
  let tag: Point;
  if (to.y > from.y) {
    const bend = (from.y + from.h + to.y) / 2;
    points = [[fMid, from.y + from.h], [fMid, bend], [tMid, bend], [tMid, to.y]];
    tag = [tMid + 10, to.y - 4];
  } else if (to.y < from.y) {
    // Back to an earlier step: loop round the outside.
    const edge = Math.min(from.x, to.x) - 24;
    const [fy, ty] = [from.y + from.h / 2, to.y + to.h / 2];
    points = [[from.x, fy], [edge, fy], [edge, ty], [to.x, ty]];
    tag = [edge - 8, (fy + ty) / 2];
  } else {
    const ahead = to.x > from.x;
    const y = from.y + from.h / 2;
    points = [[ahead ? from.x + from.w : from.x, y], [ahead ? to.x : to.x + to.w, y]];
    tag = [(points[0][0] + points[1][0]) / 2, y - 8];
  }

  const p = points.filter((q, i, all) => !i || Math.hypot(q[0] - all[i - 1][0], q[1] - all[i - 1][1]) > 0.5);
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
  return {
    d,
    head: `M${bx + nx} ${by - ny}L${last}L${bx - nx} ${by + ny}`,
    label: { x: tag[0], y: tag[1], 'text-anchor': to.y > from.y ? 'start' : to.y < from.y ? 'end' : 'middle' },
  };
}
