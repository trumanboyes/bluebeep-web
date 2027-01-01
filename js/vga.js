'use strict';

export const COLS = 80;
export const ROWS = 25;
export const CELL_W = 8;
export const CELL_H = 16;

export const VGA = Object.freeze([
  '#000000', '#0000aa', '#00aa00', '#00aaaa',
  '#aa0000', '#aa00aa', '#aa5500', '#aaaaaa',
  '#555555', '#5555ff', '#55ff55', '#55ffff',
  '#ff5555', '#ff55ff', '#ffff55', '#ffffff',
]);

export const PALETTES = Object.freeze({
  green: {
    name: 'Gringo Green',
    desktop: 0,
    normal: 2,
    high: 10,
    title: 14,
    menu: 2,
    menuHot: 14,
    menuHi: 47,
    info: 31,
    winFill: 0,
    winBorder: 10,
    winTitle: 14,
    winItem: 14,
    winHi: 47,
    shadow: 8,
    keypad: 10,
    keypadLit: 15,
    dim: 8,
  },
  blue: {
    name: 'Bastard Blue',
    desktop: 1,
    normal: 3,
    high: 11,
    title: 15,
    menu: 11,
    menuHot: 15,
    menuHi: 31,
    info: 30,
    winFill: 1,
    winBorder: 11,
    winTitle: 15,
    winItem: 11,
    winHi: 63,
    shadow: 0,
    keypad: 11,
    keypadLit: 15,
    dim: 9,
  },
  red: {
    name: 'Rushing Red',
    desktop: 0,
    normal: 4,
    high: 12,
    title: 14,
    menu: 12,
    menuHot: 14,
    menuHi: 79,
    info: 79,
    winFill: 0,
    winBorder: 12,
    winTitle: 14,
    winItem: 14,
    winHi: 79,
    shadow: 8,
    keypad: 12,
    keypadLit: 15,
    dim: 8,
  },
  magenta: {
    name: 'Magenta Madness',
    desktop: 0,
    normal: 5,
    high: 13,
    title: 15,
    menu: 13,
    menuHot: 15,
    menuHi: 95,
    info: 95,
    winFill: 0,
    winBorder: 13,
    winTitle: 15,
    winItem: 13,
    winHi: 95,
    shadow: 8,
    keypad: 13,
    keypadLit: 15,
    dim: 8,
  },
  amber: {
    name: 'Lord Disembowelment',
    desktop: 0,
    normal: 6,
    high: 14,
    title: 15,
    menu: 14,
    menuHot: 15,
    menuHi: 110,
    info: 96,
    winFill: 0,
    winBorder: 14,
    winTitle: 15,
    winItem: 14,
    winHi: 96,
    shadow: 8,
    keypad: 14,
    keypadLit: 15,
    dim: 8,
  },
  mono: {
    name: 'Black & White',
    desktop: 0,
    normal: 7,
    high: 15,
    title: 15,
    menu: 7,
    menuHot: 15,
    menuHi: 112,
    info: 112,
    winFill: 0,
    winBorder: 15,
    winTitle: 15,
    winItem: 7,
    winHi: 112,
    shadow: 8,
    keypad: 15,
    keypadLit: 0,
    dim: 8,
  },
});

export function attr(fg, bg = 0) {
  return ((bg & 7) << 4) | (fg & 15);
}

export function splitAttr(value) {
  return { fg: value & 15, bg: (value >> 4) & 7 };
}

export class VgaScreen {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.cols = COLS;
    this.rows = ROWS;
    this.scale = 2;
    this.cells = new Array(COLS * ROWS);
    this.fontReady = false;
    this.clear(0, 7);
    this.resize();
  }

  async loadFont() {
    try {
      const face = new FontFace('Px437 IBM VGA', 'url(fonts/Px437_IBM_VGA_8x16.ttf)');
      await face.load();
      document.fonts.add(face);
      this.fontReady = true;
    } catch (_) {
      this.fontReady = false;
    }
  }

  resize() {
    const dpr = Math.max(1, Math.floor(window.devicePixelRatio || 1));
    const maxW = Math.max(160, window.innerWidth - 8);
    const maxH = Math.max(120, window.innerHeight - 8);
    const fit = Math.min(maxW / (COLS * CELL_W), maxH / (ROWS * CELL_H));
    const pixelScale = Math.max(1, Math.ceil(fit));
    this.scale = pixelScale;
    const drawW = COLS * CELL_W * pixelScale;
    const drawH = ROWS * CELL_H * pixelScale;
    const cssScale = Math.min(1, fit / pixelScale);
    this.canvas.style.width = `${Math.floor(drawW * cssScale)}px`;
    this.canvas.style.height = `${Math.floor(drawH * cssScale)}px`;
    this.canvas.width = drawW * dpr;
    this.canvas.height = drawH * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    this.draw();
  }

  clear(bg = 0, fg = 7) {
    const a = attr(fg, bg);
    for (let i = 0; i < this.cells.length; i++) {
      this.cells[i] = { ch: ' ', attr: a };
    }
  }

  index(x, y) {
    return (y - 1) * COLS + (x - 1);
  }

  put(x, y, ch, attribute) {
    if (x < 1 || y < 1 || x > COLS || y > ROWS) return;
    this.cells[this.index(x, y)] = { ch: ch || ' ', attr: attribute };
  }

  block(x, y, attribute) {
    this.put(x, y, '\u2588', attribute);
  }

  write(x, y, text, attribute) {
    const s = String(text);
    for (let i = 0; i < s.length; i++) this.put(x + i, y, s[i], attribute);
  }

  fill(x1, y1, x2, y2, ch, attribute) {
    for (let y = y1; y <= y2; y++) {
      for (let x = x1; x <= x2; x++) this.put(x, y, ch, attribute);
    }
  }

  center(y, text, attribute) {
    const x = Math.max(1, Math.floor((COLS - text.length) / 2) + 1);
    this.write(x, y, text, attribute);
  }

  box(x1, y1, x2, y2, attribute, { shadow = true, fill = ' ', fillAttr = attribute } = {}) {
    if (shadow) {
      for (let y = y1 + 1; y <= y2 + 1; y++) {
        if (x2 + 1 <= COLS && y <= ROWS) this.put(x2 + 1, y, ' ', attr(0, 0));
        if (x2 + 2 <= COLS && y <= ROWS) this.put(x2 + 2, y, ' ', attr(0, 0));
      }
      for (let x = x1 + 2; x <= x2 + 2; x++) {
        if (x <= COLS && y2 + 1 <= ROWS) this.put(x, y2 + 1, ' ', attr(0, 0));
      }
    }
    this.fill(x1, y1, x2, y2, fill, fillAttr);
    this.put(x1, y1, '╔', attribute);
    this.put(x2, y1, '╗', attribute);
    this.put(x1, y2, '╚', attribute);
    this.put(x2, y2, '╝', attribute);
    for (let x = x1 + 1; x < x2; x++) {
      this.put(x, y1, '═', attribute);
      this.put(x, y2, '═', attribute);
    }
    for (let y = y1 + 1; y < y2; y++) {
      this.put(x1, y, '║', attribute);
      this.put(x2, y, '║', attribute);
    }
  }

  cellFromEvent(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * COLS) + 1;
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * ROWS) + 1;
    if (x < 1 || y < 1 || x > COLS || y > ROWS) return null;
    return { x, y };
  }

  draw() {
    const ctx = this.ctx;
    const scale = this.scale;
    const fontPx = CELL_H * scale;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, COLS * CELL_W * scale, ROWS * CELL_H * scale);
    ctx.font = `${fontPx}px ${this.fontReady ? '"Px437 IBM VGA"' : 'monospace'}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const cell = this.cells[y * COLS + x];
        const { bg } = splitAttr(cell.attr);
        const px = x * CELL_W * scale;
        const py = y * CELL_H * scale;
        ctx.fillStyle = VGA[bg];
        ctx.fillRect(px, py, CELL_W * scale, CELL_H * scale);
      }
    }

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const cell = this.cells[y * COLS + x];
        if (cell.ch === ' ') continue;
        const { fg } = splitAttr(cell.attr);
        const px = x * CELL_W * scale;
        const py = y * CELL_H * scale;
        ctx.save();
        ctx.beginPath();
        ctx.rect(px, py, CELL_W * scale, CELL_H * scale);
        ctx.clip();
        ctx.fillStyle = VGA[fg];
        if (cell.ch === '\u2588') ctx.fillRect(px, py, CELL_W * scale, CELL_H * scale);
        else ctx.fillText(cell.ch, px, py);
        ctx.restore();
      }
    }
  }
}
