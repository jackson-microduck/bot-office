// Grid pathfinding so robots walk through doorways instead of through walls.
// Nothing is drawn for the path.

export function createNav(blocks, bounds, cell = 0.5) {
  const cols = Math.ceil(bounds.w / cell);
  const rows = Math.ceil(bounds.d / cell);
  const blocked = new Uint8Array(cols * rows);
  const pad = 0.34;

  function index(c, r) {
    return r * cols + c;
  }

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x = bounds.x + (c + 0.5) * cell;
      const z = bounds.z + (r + 0.5) * cell;
      for (const block of blocks) {
        if (Math.abs(x - block.x) <= block.w / 2 + pad && Math.abs(z - block.z) <= block.d / 2 + pad) {
          blocked[index(c, r)] = 1;
          break;
        }
      }
    }
  }

  function cellOf(x, z) {
    const c = Math.floor((x - bounds.x) / cell);
    const r = Math.floor((z - bounds.z) / cell);
    return { c, r };
  }

  function inRange(c, r) {
    return c >= 0 && r >= 0 && c < cols && r < rows;
  }

  function isBlockedPoint(x, z) {
    const { c, r } = cellOf(x, z);
    if (!inRange(c, r)) return true;
    return blocked[index(c, r)] === 1;
  }

  function nearestOpen(x, z) {
    const start = cellOf(x, z);
    if (inRange(start.c, start.r) && !blocked[index(start.c, start.r)]) {
      return { x, z };
    }
    for (let radius = 1; radius < 12; radius += 1) {
      for (let dc = -radius; dc <= radius; dc += 1) {
        for (let dr = -radius; dr <= radius; dr += 1) {
          if (Math.abs(dc) !== radius && Math.abs(dr) !== radius) continue;
          const c = start.c + dc;
          const r = start.r + dr;
          if (!inRange(c, r) || blocked[index(c, r)]) continue;
          return { x: bounds.x + (c + 0.5) * cell, z: bounds.z + (r + 0.5) * cell };
        }
      }
    }
    return { x, z };
  }

  function lineClear(x0, z0, x1, z1) {
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.ceil(dist / (cell * 0.45)));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      if (isBlockedPoint(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false;
    }
    return true;
  }

  function findPath(x0, z0, x1, z1) {
    const start = nearestOpen(x0, z0);
    const end = nearestOpen(x1, z1);
    const s = cellOf(start.x, start.z);
    const e = cellOf(end.x, end.z);
    if (!inRange(s.c, s.r) || !inRange(e.c, e.r)) {
      return [start, { x: x1, z: z1 }];
    }
    if (s.c === e.c && s.r === e.r) return [{ x: x1, z: z1 }];

    const total = cols * rows;
    const seen = new Uint8Array(total);
    const prev = new Int32Array(total);
    prev.fill(-1);
    const queue = [s.c + s.r * cols];
    seen[s.c + s.r * cols] = 1;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    let found = -1;
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head];
      head += 1;
      const c = cur % cols;
      const r = (cur - c) / cols;
      if (c === e.c && r === e.r) {
        found = cur;
        break;
      }
      for (const [dc, dr] of dirs) {
        const nc = c + dc;
        const nr = r + dr;
        if (!inRange(nc, nr)) continue;
        const ni = nr * cols + nc;
        if (seen[ni] || blocked[ni]) continue;
        seen[ni] = 1;
        prev[ni] = cur;
        queue.push(ni);
      }
    }

    const points = [{ x: x0, z: z0 }];
    if (found !== -1) {
      const chain = [];
      let cur = found;
      while (cur !== -1) {
        const c = cur % cols;
        const r = (cur - c) / cols;
        chain.push({
          x: bounds.x + (c + 0.5) * cell,
          z: bounds.z + (r + 0.5) * cell,
        });
        cur = prev[cur];
      }
      chain.reverse();
      points.push(...chain);
    }
    points.push({ x: x1, z: z1 });

    const smooth = [points[0]];
    let anchor = 0;
    for (let i = 2; i < points.length; i += 1) {
      if (!lineClear(points[anchor].x, points[anchor].z, points[i].x, points[i].z)) {
        smooth.push(points[i - 1]);
        anchor = i - 1;
      }
    }
    smooth.push(points[points.length - 1]);
    return smooth;
  }

  return { findPath, isBlockedPoint, lineClear, cell, cols, rows };
}
