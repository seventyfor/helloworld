export const TEX_SIZE = 128;

function buffer() {
  const w = TEX_SIZE;
  const h = TEX_SIZE;
  const data = new Uint8ClampedArray(w * h * 4);
  const set = (x, y, r, g, b) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 4;
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  };
  const fill = (r, g, b) => {
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) set(x, y, r, g, b);
    }
  };
  const shade = (x, y, r, g, b, a) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 4;
    data[i] = data[i] * (1 - a) + r * a;
    data[i + 1] = data[i + 1] * (1 - a) + g * a;
    data[i + 2] = data[i + 2] * (1 - a) + b * a;
  };
  return { data, w, h, set, fill, shade };
}

function bricks(base, mortar, cols, rows) {
  const img = buffer();
  img.fill(...mortar);
  const bw = img.w / cols;
  const bh = img.h / rows;
  for (let row = 0; row < rows; row += 1) {
    const shift = row % 2 ? bw / 2 : 0;
    for (let col = -1; col < cols + 1; col += 1) {
      const x0 = Math.floor(col * bw + shift + 1);
      const y0 = Math.floor(row * bh + 1);
      const j = ((row * 3 + col * 5) % 7) - 3;
      for (let y = y0; y < y0 + bh - 2; y += 1) {
        for (let x = x0; x < x0 + bw - 2; x += 1) {
          img.set(x, y, base[0] + j, base[1] + j, base[2] + j);
        }
      }
    }
  }
  return img.data;
}

function planks(base, seam, vertical) {
  const img = buffer();
  img.fill(...base);
  const step = 16;
  for (let i = 0; i < (vertical ? img.w : img.h); i += step) {
    for (let t = 0; t < (vertical ? img.h : img.w); t += 1) {
      const x = vertical ? i : t;
      const y = vertical ? t : i;
      img.set(x, y, ...seam);
      img.set(x + 1, y, seam[0] + 18, seam[1] + 12, seam[2] + 6);
    }
    for (let k = 0; k < 4; k += 1) {
      const knot = i + 6;
      const along = 20 + k * 28;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -3; dx <= 3; dx += 1) {
          if (dx * dx + dy * dy > 8) continue;
          const x = vertical ? knot + dx : along + dx;
          const y = vertical ? along + dy : knot + dy;
          img.shade(x, y, seam[0], seam[1], seam[2], 0.55);
        }
      }
    }
  }
  return img.data;
}

function gridPaper(paper, line, step) {
  const img = buffer();
  img.fill(...paper);
  for (let i = 0; i < img.w; i += 1) {
    for (let j = 0; j < img.h; j += 1) {
      if (i % step < 2 || j % step < 2) img.set(i, j, ...line);
    }
  }
  return img.data;
}

function lattice(base, line) {
  const img = buffer();
  img.fill(...base);
  for (let i = 0; i < img.w; i += 1) {
    for (let j = 0; j < img.h; j += 1) {
      const d = Math.abs((i % 32) - 16);
      const e = Math.abs((j % 32) - 16);
      if (d < 2 || e < 2 || Math.abs(d - e) < 1) img.set(i, j, ...line);
    }
  }
  return img.data;
}

function metalPanels() {
  const img = buffer();
  img.fill(18, 24, 32);
  for (let y = 0; y < img.h; y += 1) {
    for (let x = 0; x < img.w; x += 1) {
      if (x % 64 < 2 || y % 64 < 2) img.set(x, y, 70, 210, 220);
      else if (x % 64 === 2 || y % 64 === 2) img.set(x, y, 40, 70, 84);
      else {
        const n = ((x * 13 + y * 7) % 11) - 5;
        img.set(x, y, 28 + n, 36 + n, 48 + n);
      }
    }
  }
  return img.data;
}

function starfield() {
  const img = buffer();
  img.fill(8, 10, 22);
  for (let i = 0; i < 180; i += 1) {
    const x = (i * 47) % img.w;
    const y = (i * 29) % img.h;
    const c = 180 + (i % 70);
    img.set(x, y, c, c, 255);
    if (i % 5 === 0) img.set(x + 1, y, 80, 220, 255);
  }
  for (let x = 0; x < img.w; x += 1) {
    img.set(x, 0, 40, 180, 220);
    img.set(x, img.h - 1, 40, 180, 220);
  }
  return img.data;
}

function carpet(base, edge) {
  const img = buffer();
  img.fill(...base);
  for (let i = 0; i < img.w; i += 1) {
    for (let j = 0; j < 8; j += 1) {
      img.set(i, j, ...edge);
      img.set(i, img.h - 1 - j, ...edge);
      img.set(j, i, ...edge);
      img.set(img.w - 1 - j, i, ...edge);
    }
    if (i % 18 === 0) {
      for (let j = 10; j < img.h - 10; j += 1) img.shade(i, j, edge[0], edge[1], edge[2], 0.35);
    }
  }
  return img.data;
}

function studs(base, stud) {
  const img = buffer();
  const wood = planks(base, [base[0] - 30, base[1] - 24, base[2] - 18], false);
  img.data.set(wood);
  for (let y = 16; y < img.h; y += 28) {
    for (let x = 16; x < img.w; x += 28) {
      for (let dy = -3; dy <= 3; dy += 1) {
        for (let dx = -3; dx <= 3; dx += 1) {
          if (dx * dx + dy * dy > 10) continue;
          img.set(x + dx, y + dy, ...stud);
        }
      }
    }
  }
  return img.data;
}

const PARTS = {
  medieval: {
    wall: () => bricks([168, 156, 140], [92, 84, 74], 4, 8),
    corridorWall: () => bricks([120, 108, 96], [60, 52, 46], 4, 6),
    floor: () => planks([154, 116, 74], [96, 68, 40], false),
    corridorFloor: () => bricks([130, 126, 118], [78, 74, 68], 5, 5),
    ceiling: () => planks([92, 70, 48], [48, 34, 24], false),
    corridorCeiling: () => planks([72, 54, 38], [36, 26, 18], false),
    doorOut: () => studs([112, 74, 42], [186, 186, 190]),
    doorIn: () => planks([168, 132, 90], [120, 88, 54], true),
  },
  japanese: {
    wall: () => planks([214, 206, 190], [92, 64, 42], true),
    corridorWall: () => gridPaper([232, 226, 208], [42, 32, 24], 21),
    floor: () => {
      const img = buffer();
      img.fill(168, 164, 96);
      for (let i = 0; i < 10; i += 1) {
        for (let t = 0; t < img.w; t += 1) img.set(t, i, 214, 198, 150);
        for (let t = 0; t < img.h; t += 1) img.set(i, t, 214, 198, 150);
      }
      for (let y = 18; y < img.h; y += 14) {
        for (let x = 0; x < img.w; x += 1) img.shade(x, y, 120, 116, 60, 0.35);
      }
      return img.data;
    },
    corridorFloor: () => planks([176, 132, 86], [110, 76, 46], false),
    ceiling: () => gridPaper([92, 70, 48], [48, 32, 22], 32),
    corridorCeiling: () => planks([120, 86, 56], [72, 48, 30], false),
    doorOut: () => gridPaper([186, 150, 104], [54, 36, 24], 16),
    doorIn: () => {
      const img = buffer();
      const paper = gridPaper([226, 214, 196], [70, 48, 36], 64);
      img.data.set(paper);
      for (let a = 0; a < 360; a += 8) {
        const x = 64 + Math.round(Math.cos(a) * 18);
        const y = 64 + Math.round(Math.sin(a) * 18);
        img.set(x, y, 90, 40, 36);
      }
      return img.data;
    },
  },
  chinese: {
    wall: () => lattice([168, 42, 36], [212, 170, 72]),
    corridorWall: () => lattice([148, 28, 28], [230, 190, 90]),
    floor: () => planks([96, 58, 36], [58, 32, 22], false),
    corridorFloor: () => carpet([158, 36, 32], [214, 176, 78]),
    ceiling: () => lattice([120, 24, 22], [210, 168, 70]),
    corridorCeiling: () => lattice([92, 16, 18], [196, 150, 60]),
    doorOut: () => studs([150, 32, 28], [220, 184, 84]),
    doorIn: () => lattice([176, 48, 40], [230, 196, 110]),
  },
  scifi: {
    wall: () => metalPanels(),
    corridorWall: () => {
      const img = buffer();
      img.data.set(metalPanels());
      for (let y = 0; y < img.h; y += 1) {
        for (let x = 20; x < img.w; x += 40) img.set(x, y, 40, 230, 255);
      }
      return img.data;
    },
    floor: () => {
      const img = buffer();
      img.fill(22, 26, 32);
      for (let y = 0; y < img.h; y += 1) {
        for (let x = 0; x < img.w; x += 1) {
          if (((x + y) % 18) < 2) img.set(x, y, 60, 200, 210);
        }
      }
      return img.data;
    },
    corridorFloor: () => {
      const img = buffer();
      img.fill(14, 18, 28);
      for (let y = 0; y < img.h; y += 1) {
        for (let x = 0; x < img.w; x += 1) {
          if (x % 10 < 2) img.set(x, y, 30, 90, 120);
        }
      }
      return img.data;
    },
    ceiling: () => starfield(),
    corridorCeiling: () => {
      const img = buffer();
      img.data.set(starfield());
      for (let x = 0; x < img.w; x += 1) {
        img.set(x, 40, 80, 220, 255);
        img.set(x, 88, 80, 220, 255);
      }
      return img.data;
    },
    doorOut: () => {
      const img = buffer();
      img.data.set(metalPanels());
      for (let y = 28; y < 100; y += 1) {
        for (let x = 36; x < 92; x += 1) img.set(x, y, 20, 40, 56);
      }
      for (let x = 36; x < 92; x += 1) img.set(x, 64, 80, 240, 255);
      return img.data;
    },
    doorIn: () => {
      const img = buffer();
      img.fill(10, 12, 20);
      for (let a = 0; a < 360; a += 4) {
        const x = 64 + Math.round(Math.cos(a) * 26);
        const y = 64 + Math.round(Math.sin(a) * 26);
        img.set(x, y, 90, 230, 255);
      }
      return img.data;
    },
  },
};

export function texturePixels(style, part) {
  const pack = PARTS[style];
  const draw = pack && pack[part];
  if (!draw) throw new Error(`unknown texture ${style}/${part}`);
  return draw();
}
