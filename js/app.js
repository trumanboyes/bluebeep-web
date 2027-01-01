'use strict';

import { BlueBEEPAudio } from './audio.js';
import { DOC_TOPICS } from './docs.js';
import { findWords, letterGroups, wordToDigits } from './phoneword.js';
import { DTMF_MAP, MF_TONES, SEIZURE_HZ, formatFreqs } from './tones.js';
import { PALETTES, VgaScreen, attr } from './vga.js';

const STORAGE_KEY = 'bluebeep-web-exhibit-v1';
const MAIN_ITEMS = [
  { key: 'S', label: ' ~S~etup         ', info: 'Set up colors, keypad, volume, and the phone book' },
  { key: 'T', label: ' ~T~ools         ', info: 'Phone book files and Flight Through Space' },
  { key: 'P', label: ' ~E~xhibit       ', info: 'Local tone exhibit: Action Mode, frequency tester, PhoneWord' },
  { key: 'I', label: ' ~I~nfo          ', info: 'Information about BlueBEEP' },
  { key: 'Q', label: ' ~Q~uit       ', info: 'Leave BlueBEEP' },
];

const SETUP_ITEMS = [
  { id: 'book', label: 'Edit Phone Book', info: 'Add, edit, or delete local phone book entries' },
  { id: 'colors', label: 'Colors', info: 'Change the colors and the way BlueBEEP looks to you' },
  { id: 'other', label: 'Other options', info: 'Volume, keypad layout, and time zone' },
  { id: 'omitted-sets', label: 'Edit Dial Sets', info: 'Historical dial-set editor — not included', omitted: true },
  { id: 'omitted-trunks', label: 'Edit Trunks', info: 'Historical trunk editor — not included', omitted: true },
  { id: 'omitted-hw', label: 'Hardware / Modem', info: 'Line hardware and modem setup — not included', omitted: true },
];

const TOOL_ITEMS = [
  { id: 'export', label: 'Export Phone Book', info: 'Download the phone book as a text file' },
  { id: 'import', label: 'Import phone book from ASCII', info: 'Import NAME,NUMBER lines from a text file' },
  { id: 'stars', label: 'Flight Through Space', info: 'Relax, lean back, and enjoy a flight through space' },
  { id: 'omitted-tlo', label: 'Import TLO phone book', info: 'Historical importer — not included', omitted: true },
  { id: 'omitted-cards', label: 'Import Card List', info: 'Historical calling-card importer — not included', omitted: true },
];

const EXHIBIT_ITEMS = [
  { id: 'action', label: 'Action Mode', info: 'Local keypad and phone book. Speakers only; no calls are placed' },
  { id: 'freq', label: 'FreqTester', info: 'Play historical reference tones in this browser' },
  { id: 'phoneword', label: 'PhoneWord', info: 'TouchTone character and number finder' },
  { id: 'omitted-scan', label: 'Scanner', info: 'Historical scanner — not included', omitted: true },
  { id: 'omitted-red', label: 'Red Box', info: 'Historical payphone function — not included', omitted: true },
  { id: 'omitted-talk', label: 'CardTalker', info: 'Historical calling-card function — not included', omitted: true },
  { id: 'omitted-check', label: 'Card Checker', info: 'Historical calling-card function — not included', omitted: true },
];

const INFO_ITEMS = [
  { id: 'docs', label: 'Read Documentation', info: 'Read the exhibit documentation' },
  { id: 'about', label: 'About this rebuild', info: 'Credits and what this web version is' },
];

const FREQ_ITEMS = [
  { id: '2600', label: '2600 Hz reference', freqs: [SEIZURE_HZ], kind: 'seizure' },
  ...Object.entries(MF_TONES).map(([key, freqs]) => ({
    id: `mf-${key}`,
    label: `SS5 ${key.padEnd(3, ' ')}  ${formatFreqs(freqs)}`,
    freqs,
    kind: 'mf',
    key,
  })),
  ...Object.entries(DTMF_MAP).map(([key, freqs]) => ({
    id: `dtmf-${key}`,
    label: `DTMF ${key}    ${formatFreqs(freqs)}`,
    freqs,
    kind: 'dtmf',
    key,
  })),
];

const DEFAULT_BOOK = [
  { name: "Joey's Pizza", number: '555-0142', note: 'Sample entry' },
  { name: 'Harbor Radio', number: '555-0199', note: 'Sample entry' },
  { name: 'Night Desk', number: '555-0100', note: 'Sample entry' },
];

const canvas = document.getElementById('vga');
const srStatus = document.getElementById('sr-status');
const screen = new VgaScreen(canvas);
const audio = new BlueBEEPAudio();

const state = {
  phase: 'boot',
  bootLine: 0,
  palette: 'green',
  volume: 35,
  flipKeypad: true,
  timeZone: 0,
  book: DEFAULT_BOOK.map((row) => ({ ...row })),
  bookIndex: 0,
  mainIndex: 0,
  menu: null,
  dialog: null,
  actionNumber: '',
  actionLit: '',
  freqIndex: 0,
  freqScroll: 0,
  phoneDigits: '',
  phoneWord: '',
  docIndex: 0,
  docScroll: 0,
  edit: null,
  stars: [],
  quit: false,
  status: 'BlueBEEP is initializing, please hold...',
};

function pal() {
  return PALETTES[state.palette] || PALETTES.green;
}

function setStatus(text) {
  state.status = text;
  srStatus.textContent = text;
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    palette: state.palette,
    volume: state.volume,
    flipKeypad: state.flipKeypad,
    timeZone: state.timeZone,
    book: state.book,
  }));
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!raw) return;
    if (PALETTES[raw.palette]) state.palette = raw.palette;
    if (Number.isFinite(raw.volume)) state.volume = Math.min(100, Math.max(0, raw.volume));
    if (typeof raw.flipKeypad === 'boolean') state.flipKeypad = raw.flipKeypad;
    if (Number.isFinite(raw.timeZone)) state.timeZone = raw.timeZone;
    if (Array.isArray(raw.book) && raw.book.length) {
      state.book = raw.book
        .filter((row) => row && typeof row.name === 'string')
        .map((row) => ({
          name: String(row.name).slice(0, 28),
          number: String(row.number || '').slice(0, 22),
          note: String(row.note || '').slice(0, 28),
        }));
    }
  } catch (_) { /* ignore broken storage */ }
}

function paintDesktop() {
  const p = pal();
  screen.clear(p.desktop, p.normal);
}

function drawInfo(text) {
  const p = pal();
  screen.fill(1, 25, 80, 25, ' ', p.info);
  screen.write(1, 25, ` ${text}`.slice(0, 80), p.info);
}

function drawMenuBar() {
  const p = pal();
  screen.box(1, 1, 80, 3, attr(p.winBorder, p.desktop), { shadow: false, fillAttr: attr(p.menu, p.desktop) });
  MAIN_ITEMS.forEach((item, i) => {
    const x = i * 16 + 3;
    const selected = i === state.mainIndex && !state.menu && !state.dialog;
    const base = selected ? p.menuHi : attr(p.menu, p.desktop);
    const hot = selected ? p.menuHi : attr(p.menuHot, p.desktop);
    let cx = x;
    let hotkey = false;
    for (let n = 0; n < item.label.length; n++) {
      const ch = item.label[n];
      if (ch === '~') {
        hotkey = !hotkey;
        continue;
      }
      screen.put(cx, 2, ch, hotkey ? hot : base);
      cx += 1;
    }
  });
}

const GLYPHS = {
  B: ['11110', '10001', '11110', '10001', '11110'],
  L: ['10000', '10000', '10000', '10000', '11111'],
  U: ['10001', '10001', '10001', '10001', '01110'],
  E: ['11111', '10000', '11110', '10000', '11111'],
  P: ['11110', '10001', '11110', '10000', '10000'],
};

function drawLogo() {
  const p = pal();
  const word = 'BLUEBEEP';
  const width = word.length * 6 - 1;
  const x0 = Math.floor((80 - width) / 2) + 1;
  [...word].forEach((letter, index) => {
    const glyph = GLYPHS[letter];
    glyph.forEach((row, gy) => {
      [...row].forEach((bit, gx) => {
        if (bit === '1') screen.block(x0 + index * 6 + gx, 6 + gy, attr(p.high, p.desktop));
      });
    });
  });
  screen.center(12, 'BlueBEEP! v1.00', attr(p.title, p.desktop));
  screen.center(13, 'Tribute to Stefan Scheytt (Onkel Dittmeyer)', attr(p.normal, p.desktop));
  screen.center(14, 'DOS interface exhibit   local tones only', attr(p.dim, p.desktop));
  screen.center(16, 'Released reference: Saturday, April 1st, 1995', attr(p.normal, p.desktop));
  screen.center(18, 'Educational rebuild, no original source reused', attr(p.dim, p.desktop));
}

function drawPopup(menu) {
  const p = pal();
  const width = Math.max(...menu.items.map((item) => item.label.length)) + 6;
  const height = menu.items.length + 2;
  const x1 = menu.x;
  const y1 = menu.y;
  const x2 = Math.min(78, x1 + width);
  const y2 = y1 + height - 1;
  screen.box(x1, y1, x2, y2, attr(p.winBorder, p.winFill), {
    fillAttr: attr(p.winItem, p.winFill),
  });
  menu.items.forEach((item, i) => {
    const selected = i === menu.index;
    const attribute = selected ? p.winHi : attr(item.omitted ? p.dim : p.winItem, p.winFill);
    const text = `  ${item.label}`.padEnd(x2 - x1 - 1, ' ');
    screen.write(x1 + 1, y1 + 1 + i, text.slice(0, x2 - x1 - 1), attribute);
  });
  menu.box = { x1, y1, x2, y2 };
}

function drawDialog() {
  const p = pal();
  const lines = state.dialog.lines;
  const width = Math.min(70, Math.max(36, ...lines.map((line) => line.length + 4)));
  const height = lines.length + 4;
  const x1 = Math.floor((80 - width) / 2) + 1;
  const y1 = Math.floor((25 - height) / 2) + 1;
  screen.box(x1, y1, x1 + width - 1, y1 + height - 1, attr(p.winBorder, p.winFill), {
    fillAttr: attr(p.normal, p.winFill),
  });
  screen.center(y1, ` ${state.dialog.title} `, attr(p.winTitle, p.winFill));
  lines.forEach((line, i) => {
    screen.write(x1 + 2, y1 + 2 + i, line.slice(0, width - 4), attr(p.high, p.winFill));
  });
  state.dialog.box = { x1, y1, x2: x1 + width - 1, y2: y1 + height - 1 };
}

function drawEdit() {
  const p = pal();
  const edit = state.edit;
  screen.box(16, 9, 64, 16, attr(p.winBorder, p.winFill), { fillAttr: attr(p.normal, p.winFill) });
  screen.write(18, 9, ` ${edit.title} `, attr(p.winTitle, p.winFill));
  screen.write(18, 11, edit.prompt, attr(p.high, p.winFill));
  const shown = `${edit.value}_`.slice(-40);
  screen.write(18, 13, shown.padEnd(42, ' '), attr(14, 1));
  screen.write(18, 15, 'Enter accept    Esc cancel', attr(p.dim, p.winFill));
}

function currentBook() {
  return state.book[state.bookIndex] || { name: '-Unused-', number: '', note: '' };
}

function keypadLayout() {
  return state.flipKeypad
    ? [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['*', '0', '#']]
    : [['7', '8', '9'], ['4', '5', '6'], ['1', '2', '3'], ['*', '0', '#']];
}

function drawAction() {
  const p = pal();
  paintDesktop();
  screen.box(1, 1, 80, 3, attr(p.winBorder, p.desktop), { shadow: false, fillAttr: attr(p.desktop, p.desktop) });
  screen.write(3, 2, 'Action Mode  —  local speakers only', attr(p.title, p.desktop));
  screen.write(52, 2, clockText(), attr(p.high, p.desktop));

  screen.box(2, 4, 46, 20, attr(p.winBorder, p.desktop), { shadow: false, fillAttr: attr(p.desktop, p.desktop) });
  screen.write(4, 4, ' Phone Book ', attr(p.winTitle, p.desktop));
  const start = Math.max(0, Math.min(state.bookIndex - 6, state.book.length - 14));
  for (let i = 0; i < 14; i++) {
    const idx = start + i;
    const row = state.book[idx];
    const y = 6 + i;
    if (!row) {
      screen.write(4, y, ''.padEnd(40, ' '), attr(p.dim, p.desktop));
      continue;
    }
    const selected = idx === state.bookIndex;
    const attribute = selected ? p.winHi : attr(p.normal, p.desktop);
    const line = `${String(idx + 1).padStart(3, ' ')} ${row.name.padEnd(18, ' ')} ${row.number}`.slice(0, 40);
    screen.write(4, y, line.padEnd(40, ' '), attribute);
  }

  screen.box(49, 4, 78, 20, attr(p.winBorder, p.desktop), { shadow: false, fillAttr: attr(p.desktop, p.desktop) });
  screen.write(51, 4, ' Keypad ', attr(p.winTitle, p.desktop));
  keypadLayout().forEach((row, r) => {
    row.forEach((key, c) => {
      const x = 54 + c * 7;
      const y = 7 + r * 3;
      const lit = state.actionLit === key;
      screen.write(x, y, `[ ${key} ]`, attr(lit ? 0 : p.keypad, lit ? p.keypadLit : p.desktop));
    });
  });

  const entry = currentBook();
  screen.write(51, 18, (state.actionNumber || entry.number || '').slice(0, 24), attr(p.title, p.desktop));
  drawInfo(state.status || '0-9 tones  Enter play number  Up/Dn select  Alt-W world time  Esc menu');
}

function wrapLines(lines, width) {
  const out = [];
  for (const line of lines) {
    if (line.length <= width) {
      out.push(line);
      continue;
    }
    const indent = line.match(/^\s*/)[0];
    let rest = line;
    while (rest.length > width) {
      let cut = rest.lastIndexOf(' ', width);
      if (cut < 12) cut = width;
      out.push(rest.slice(0, cut));
      rest = indent + rest.slice(cut).trimStart();
    }
    if (rest) out.push(rest);
  }
  return out;
}

function clockText() {
  const now = new Date(Date.now() + state.timeZone * 3600000);
  return now.toISOString().slice(11, 19);
}

function drawFreq() {
  const p = pal();
  paintDesktop();
  screen.box(1, 1, 80, 24, attr(p.winBorder, p.desktop), { shadow: false, fillAttr: attr(p.desktop, p.desktop) });
  screen.write(3, 1, ' FreqTester — browser speakers only ', attr(p.winTitle, p.desktop));
  const visible = 20;
  if (state.freqIndex < state.freqScroll) state.freqScroll = state.freqIndex;
  if (state.freqIndex >= state.freqScroll + visible) state.freqScroll = state.freqIndex - visible + 1;
  for (let i = 0; i < visible; i++) {
    const item = FREQ_ITEMS[state.freqScroll + i];
    if (!item) break;
    const selected = state.freqScroll + i === state.freqIndex;
    screen.write(4, 3 + i, item.label.padEnd(50, ' '), selected ? p.winHi : attr(p.normal, p.desktop));
  }
  drawInfo(state.status || 'Enter play selected tone   Esc returns to the exhibit menu');
}

function drawPhoneWord() {
  const p = pal();
  paintDesktop();
  screen.box(8, 4, 72, 20, attr(p.winBorder, p.desktop), { fillAttr: attr(p.desktop, p.desktop) });
  screen.write(10, 4, ' PhoneWord ', attr(p.winTitle, p.desktop));
  screen.write(12, 6, 'Digits or a word:', attr(p.high, p.desktop));
  screen.write(12, 8, `${state.phoneWord || state.phoneDigits}_`.slice(0, 40), attr(14, 1));
  const digits = state.phoneDigits || wordToDigits(state.phoneWord);
  screen.write(12, 10, `Digits: ${digits || '—'}`, attr(p.normal, p.desktop));
  screen.write(12, 12, `Letters: ${letterGroups(digits).join(' ') || '—'}`, attr(p.normal, p.desktop));
  const hits = findWords(digits);
  screen.write(12, 14, `Demo words: ${hits.join(', ') || 'none in the small exhibit list'}`, attr(p.title, p.desktop));
  screen.write(12, 17, 'Type letters or digits.  Esc returns.', attr(p.dim, p.desktop));
  drawInfo('PhoneWord maps telephone letters to digits. Exhibit word list only.');
}

function drawDocs() {
  const p = pal();
  const topic = DOC_TOPICS[state.docIndex];
  paintDesktop();
  screen.box(1, 1, 24, 24, attr(p.winBorder, p.desktop), { shadow: false, fillAttr: attr(p.desktop, p.desktop) });
  screen.write(3, 1, ' Topics ', attr(p.winTitle, p.desktop));
  DOC_TOPICS.forEach((item, i) => {
    screen.write(3, 3 + i, item.title.padEnd(20, ' '), i === state.docIndex ? p.winHi : attr(p.normal, p.desktop));
  });
  screen.box(26, 1, 80, 24, attr(p.winBorder, p.desktop), { shadow: false, fillAttr: attr(p.desktop, p.desktop) });
  screen.write(28, 1, ` ${topic.title} `, attr(p.winTitle, p.desktop));
  wrapLines(topic.lines, 50).slice(state.docScroll, state.docScroll + 20).forEach((line, i) => {
    screen.write(28, 3 + i, line, attr(p.high, p.desktop));
  });
  drawInfo('DocEngine exhibit   Up/Dn topic   PgUp/PgDn scroll   Esc info menu');
}

function drawBookEditor() {
  const p = pal();
  paintDesktop();
  screen.box(2, 2, 78, 23, attr(p.winBorder, p.desktop), { fillAttr: attr(p.desktop, p.desktop) });
  screen.write(4, 2, ' Edit Phone Book ', attr(p.winTitle, p.desktop));
  state.book.forEach((row, i) => {
    if (i > 16) return;
    const line = `${String(i + 1).padStart(3, ' ')} ${row.name.padEnd(20, ' ')} ${row.number.padEnd(16, ' ')} ${row.note}`;
    screen.write(4, 4 + i, line.slice(0, 72).padEnd(72, ' '), i === state.bookIndex ? p.winHi : attr(p.normal, p.desktop));
  });
  drawInfo('Ins add   Enter edit   Del delete   Esc setup');
}

function drawStars() {
  const ctx = screen.ctx;
  const scale = screen.scale;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 640 * scale, 400 * scale);
  ctx.fillStyle = '#fff';
  for (const star of state.stars) {
    const size = Math.max(1, star.z * scale);
    ctx.fillRect(star.x * scale, star.y * scale, size, size);
  }
}

function drawBoot() {
  const p = pal();
  screen.clear(0, 7);
  const lines = [
    'Welcome to BlueBEEP v1.00 exhibit',
    'Tribute to Stefan Scheytt (Onkel Dittmeyer)',
    '',
    'Preinitialization in process!',
    'Loading display',
    'Loading configuration',
    'Loading phone book',
    'Initializing audio',
    'Initialisation Complete',
    '',
    'Press any key or click to continue...',
  ];
  lines.slice(0, state.bootLine).forEach((line, i) => {
    screen.write(2, 2 + i, line, attr(i === 0 ? 15 : 7, 0));
  });
}

function drawQuit() {
  screen.clear(0, 7);
  screen.write(1, 1, 'BlueBEEP exhibit closed.', attr(7, 0));
  screen.write(1, 3, 'C:\\BBP>_', attr(7, 0));
}

function drawMain() {
  paintDesktop();
  drawMenuBar();
  if (!state.menu && !state.dialog && !state.edit) drawLogo();
  if (state.menu) {
    drawPopup(state.menu);
    drawInfo(state.menu.items[state.menu.index].info);
  } else {
    drawInfo(MAIN_ITEMS[state.mainIndex].info);
  }
  if (state.dialog) drawDialog();
  if (state.edit) drawEdit();
}

function render() {
  if (state.quit) drawQuit();
  else if (state.phase === 'boot') drawBoot();
  else if (state.phase === 'splash') {
    paintDesktop();
    drawLogo();
    screen.center(21, 'Press any key or click to continue...', attr(pal().title, pal().desktop));
    drawInfo(' BlueBEEP exhibit is ready');
  } else if (state.phase === 'action') drawAction();
  else if (state.phase === 'freq') drawFreq();
  else if (state.phase === 'phoneword') drawPhoneWord();
  else if (state.phase === 'docs') drawDocs();
  else if (state.phase === 'book') drawBookEditor();
  else if (state.phase === 'stars') {
    drawStars();
    return;
  } else drawMain();

  if (state.phase !== 'main' && state.phase !== 'boot' && state.phase !== 'splash') {
    if (state.dialog) drawDialog();
    if (state.edit) drawEdit();
  }
  screen.draw();
}

function openMenu(kind, x, y, items) {
  state.menu = { kind, x, y, index: 0, items };
  setStatus(items[0].info);
}

function closeMenu() {
  state.menu = null;
}

function showDialog(title, lines) {
  state.dialog = { title, lines };
}

function omittedDialog(label) {
  showDialog('Not included', [
    `${label} belonged to the original DOS program.`,
    'This rebuild leaves that function out.',
    'The exhibit plays local tones only.',
    '',
    'Press Esc or Enter to close.',
  ]);
}

async function readyAudio() {
  try {
    await audio.ensureContext();
    audio.setVolume(state.volume / 100);
    return true;
  } catch (err) {
    setStatus(`Audio unavailable: ${err.message}`);
    return false;
  }
}

async function playDtmf(key, hold = false) {
  if (!(await readyAudio())) return;
  state.actionLit = key;
  audio.playDTMF(key, { hold });
  setStatus(`DTMF ${key}: ${formatFreqs(DTMF_MAP[key])}`);
  render();
  if (!hold) {
    window.setTimeout(() => {
      if (state.actionLit === key) state.actionLit = '';
      render();
    }, 160);
  }
}

async function playNumber(number) {
  const keys = String(number).split('').filter((ch) => DTMF_MAP[ch]);
  if (!keys.length) {
    setStatus('No keypad digits in the current number.');
    return;
  }
  if (!(await readyAudio())) return;
  setStatus(`Playing ${keys.join('')} locally...`);
  for (const key of keys) {
    if (state.phase !== 'action') break;
    await playDtmf(key, false);
    await wait(180);
  }
  setStatus('Local playback finished. No call was placed.');
  render();
}

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function openMainItem(index) {
  state.mainIndex = index;
  const key = MAIN_ITEMS[index].key;
  if (key === 'S') openMenu('setup', 2, 5, SETUP_ITEMS);
  if (key === 'T') openMenu('tools', 18, 5, TOOL_ITEMS);
  if (key === 'P') openMenu('exhibit', 34, 5, EXHIBIT_ITEMS);
  if (key === 'I') openMenu('info', 50, 5, INFO_ITEMS);
  if (key === 'Q') {
    showDialog('Quit', ['Leave the BlueBEEP exhibit?', '', 'Enter quit    Esc stay']);
    state.dialog.action = 'quit';
  }
}

function activateMenuItem(item) {
  const kind = state.menu?.kind;
  if (item.omitted) {
    omittedDialog(item.label);
    return;
  }
  closeMenu();
  if (item.id === 'book') state.phase = 'book';
  if (item.id === 'colors') {
    openMenu('colors', 20, 6, Object.entries(PALETTES).map(([id, palette]) => ({
      id,
      label: palette.name,
      info: `Select the ${palette.name} color set`,
    })));
  }
  if (item.id === 'other') {
    openMenu('other', 20, 6, [
      { id: 'volume', label: `Volume: ${state.volume}%`, info: 'Left/Right or Enter to change speaker volume' },
      { id: 'flip', label: `Flip Keypad: ${state.flipKeypad ? 'ON' : 'OFF'}`, info: 'Telephone layout when ON, calculator layout when OFF' },
      { id: 'zone', label: `Time Zone offset: ${state.timeZone}`, info: 'Hours added to UTC for the Action Mode clock' },
    ]);
  }
  if (item.id === 'export') exportBook();
  if (item.id === 'import') importBook();
  if (item.id === 'stars') startStars();
  if (item.id === 'action') {
    state.phase = 'action';
    state.actionNumber = currentBook().number;
    setStatus('Action Mode. Local tones only.');
  }
  if (item.id === 'freq') {
    state.phase = 'freq';
    setStatus('Enter play selected tone   Esc returns to the exhibit menu');
  }
  if (item.id === 'phoneword') {
    state.phase = 'phoneword';
    state.phoneDigits = '';
    state.phoneWord = '';
  }
  if (item.id === 'docs' || item.id === 'about') {
    state.phase = 'docs';
    state.docIndex = item.id === 'about' ? DOC_TOPICS.length - 1 : 0;
    state.docScroll = 0;
  }
  if (PALETTES[item.id] && kind === 'colors') {
    state.palette = item.id;
    save();
    openMainItem(0);
  }
}

function exportBook() {
  const text = state.book.map((row) => `${row.name},${row.number},${row.note}`).join('\n');
  const blob = new Blob([text], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'BLUEBEEP.PBK.txt';
  a.click();
  URL.revokeObjectURL(url);
  setStatus('Phone book exported.');
}

function importBook() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.txt,.csv,text/plain';
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    const text = await file.text();
    const rows = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
      const [name, number, note] = line.split(',');
      return { name: (name || 'Imported').slice(0, 28), number: (number || '').slice(0, 22), note: (note || '').slice(0, 28) };
    });
    if (rows.length) {
      state.book = rows;
      state.bookIndex = 0;
      save();
      setStatus(`Imported ${rows.length} phone book entries.`);
    }
    render();
  });
  input.click();
}

function startStars() {
  state.phase = 'stars';
  state.stars = Array.from({ length: 80 }, () => ({
    x: Math.random() * 640,
    y: Math.random() * 400,
    z: Math.random(),
  }));
  setStatus('Flight Through Space. Esc returns.');
}

function stepStars() {
  if (state.phase !== 'stars') return;
  for (const star of state.stars) {
    star.z += 0.02;
    star.x += (star.x - 320) * 0.03;
    star.y += (star.y - 200) * 0.03;
    if (star.x < 0 || star.x > 640 || star.y < 0 || star.y > 400 || star.z > 3) {
      star.x = 280 + Math.random() * 80;
      star.y = 160 + Math.random() * 80;
      star.z = 0.2;
    }
  }
  render();
  requestAnimationFrame(stepStars);
}

function beginEdit(title, prompt, value, onSave) {
  state.edit = { title, prompt, value, onSave };
}

function handleEditKey(event) {
  const edit = state.edit;
  if (event.key === 'Escape') {
    state.edit = null;
    return;
  }
  if (event.key === 'Enter') {
    edit.onSave(edit.value);
    state.edit = null;
    save();
    return;
  }
  if (event.key === 'Backspace') {
    edit.value = edit.value.slice(0, -1);
    return;
  }
  if (event.key.length === 1 && edit.value.length < 40) edit.value += event.key;
}

function handleMenuKey(event) {
  const menu = state.menu;
  if (event.key === 'Escape' || event.key === 'ArrowLeft' && menu.kind !== 'mainbar') {
    closeMenu();
    return;
  }
  if (event.key === 'ArrowDown') menu.index = (menu.index + 1) % menu.items.length;
  if (event.key === 'ArrowUp') menu.index = (menu.index + menu.items.length - 1) % menu.items.length;
  if (event.key === 'Enter') activateMenuItem(menu.items[menu.index]);
  if (event.key.length === 1) {
    const found = menu.items.findIndex((item) => item.label[0].toLowerCase() === event.key.toLowerCase());
    if (found >= 0) {
      menu.index = found;
      activateMenuItem(menu.items[found]);
    }
  }
  if (menu.kind === 'other' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Enter')) {
    const item = menu.items[menu.index];
    if (item.id === 'volume') {
      state.volume = Math.min(100, Math.max(0, state.volume + (event.key === 'ArrowLeft' ? -5 : 5)));
      audio.setVolume(state.volume / 100);
    }
    if (item.id === 'flip' && event.key === 'Enter') state.flipKeypad = !state.flipKeypad;
    if (item.id === 'zone') state.timeZone += event.key === 'ArrowLeft' ? -1 : 1;
    save();
    menu.items[0].label = `Volume: ${state.volume}%`;
    menu.items[1].label = `Flip Keypad: ${state.flipKeypad ? 'ON' : 'OFF'}`;
    menu.items[2].label = `Time Zone offset: ${state.timeZone}`;
  }
  if (state.menu) setStatus(state.menu.items[state.menu.index].info);
}

function onKey(event) {
  if (state.quit) return;
  if (state.edit) {
    event.preventDefault();
    handleEditKey(event);
    render();
    return;
  }
  if (state.dialog) {
    event.preventDefault();
    if (event.key === 'Enter' && state.dialog.action === 'quit') {
      state.quit = true;
      state.dialog = null;
    } else if (event.key === 'Escape' || event.key === 'Enter') {
      state.dialog = null;
    }
    render();
    return;
  }
  if (state.phase === 'boot' || state.phase === 'splash') {
    event.preventDefault();
    if (state.phase === 'boot') state.phase = 'splash';
    else state.phase = 'main';
    readyAudio();
    render();
    return;
  }
  if (state.phase === 'stars') {
    if (event.key === 'Escape') state.phase = 'main';
    render();
    return;
  }
  if (state.menu) {
    event.preventDefault();
    handleMenuKey(event);
    render();
    return;
  }

  if (state.phase === 'main') {
    event.preventDefault();
    if (event.key === 'ArrowRight') state.mainIndex = (state.mainIndex + 1) % MAIN_ITEMS.length;
    if (event.key === 'ArrowLeft') state.mainIndex = (state.mainIndex + MAIN_ITEMS.length - 1) % MAIN_ITEMS.length;
    if (event.key === 'Enter' || event.key === 'ArrowDown') openMainItem(state.mainIndex);
    const hot = MAIN_ITEMS.findIndex((item) => item.key.toLowerCase() === event.key.toLowerCase() || (item.key === 'P' && event.key.toLowerCase() === 'e'));
    if (hot >= 0) openMainItem(hot);
    if (event.key === 'Escape') openMainItem(4);
    render();
    return;
  }

  if (state.phase === 'action') {
    if (event.key === 'Escape') {
      audio.stop();
      state.phase = 'main';
      openMainItem(2);
    } else if (event.key === 'ArrowDown') {
      state.bookIndex = Math.min(state.book.length - 1, state.bookIndex + 1);
      state.actionNumber = currentBook().number;
    } else if (event.key === 'ArrowUp') {
      state.bookIndex = Math.max(0, state.bookIndex - 1);
      state.actionNumber = currentBook().number;
    } else if (event.key === 'Enter') {
      playNumber(state.actionNumber || currentBook().number);
    } else if (event.altKey && event.key.toLowerCase() === 'w') {
      showDialog('World Time', [`UTC${state.timeZone >= 0 ? '+' : ''}${state.timeZone}`, clockText(), '', 'Esc close']);
    } else if (DTMF_MAP[event.key]) {
      event.preventDefault();
      state.actionNumber += event.key;
      playDtmf(event.key, false);
    } else if (event.key === 'Backspace') {
      state.actionNumber = state.actionNumber.slice(0, -1);
    }
    render();
    return;
  }

  if (state.phase === 'freq') {
    event.preventDefault();
    if (event.key === 'Escape') {
      audio.stop();
      state.phase = 'main';
      openMainItem(2);
    }
    if (event.key === 'ArrowDown') state.freqIndex = Math.min(FREQ_ITEMS.length - 1, state.freqIndex + 1);
    if (event.key === 'ArrowUp') state.freqIndex = Math.max(0, state.freqIndex - 1);
    if (event.key === 'Enter') playFreq(FREQ_ITEMS[state.freqIndex]);
    render();
    return;
  }

  if (state.phase === 'phoneword') {
    if (event.key === 'Escape') {
      state.phase = 'main';
      openMainItem(2);
    } else if (event.key === 'Backspace') {
      if (state.phoneWord) state.phoneWord = state.phoneWord.slice(0, -1);
      else state.phoneDigits = state.phoneDigits.slice(0, -1);
    } else if (/^[0-9]$/.test(event.key)) {
      state.phoneDigits += event.key;
      state.phoneWord = '';
    } else if (/^[a-z]$/i.test(event.key)) {
      state.phoneWord += event.key.toUpperCase();
      state.phoneDigits = '';
    }
    render();
    return;
  }

  if (state.phase === 'docs') {
    event.preventDefault();
    if (event.key === 'Escape') {
      state.phase = 'main';
      openMainItem(3);
    }
    if (event.key === 'ArrowDown') state.docIndex = Math.min(DOC_TOPICS.length - 1, state.docIndex + 1);
    if (event.key === 'ArrowUp') state.docIndex = Math.max(0, state.docIndex - 1);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') state.docScroll = 0;
    if (event.key === 'PageDown') state.docScroll += 5;
    if (event.key === 'PageUp') state.docScroll = Math.max(0, state.docScroll - 5);
    const wrapped = wrapLines(DOC_TOPICS[state.docIndex].lines, 50);
    state.docScroll = Math.min(state.docScroll, Math.max(0, wrapped.length - 20));
    render();
    return;
  }

  if (state.phase === 'book') {
    event.preventDefault();
    if (event.key === 'Escape') {
      state.phase = 'main';
      openMainItem(0);
    }
    if (event.key === 'ArrowDown') state.bookIndex = Math.min(state.book.length - 1, state.bookIndex + 1);
    if (event.key === 'ArrowUp') state.bookIndex = Math.max(0, state.bookIndex - 1);
    if (event.key === 'Insert') {
      state.book.push({ name: 'New entry', number: '', note: '' });
      state.bookIndex = state.book.length - 1;
      save();
    }
    if (event.key === 'Delete' && state.book.length) {
      state.book.splice(state.bookIndex, 1);
      state.bookIndex = Math.max(0, Math.min(state.bookIndex, state.book.length - 1));
      save();
    }
    if (event.key === 'Enter' && state.book[state.bookIndex]) {
      const row = state.book[state.bookIndex];
      beginEdit('Phone Book', 'Name, number', `${row.name} ${row.number}`, (value) => {
        const parts = value.trim().split(/\s+/);
        row.number = parts.pop() || '';
        row.name = parts.join(' ') || row.name;
      });
    }
    render();
  }
}

async function playFreq(item) {
  if (!(await readyAudio())) {
    render();
    return;
  }
  if (item.kind === 'seizure') {
    audio.stop();
    audio.toggle2600();
    window.setTimeout(() => {
      if (audio.isSeizure) audio.stop();
    }, 700);
  } else if (item.kind === 'mf') audio.playMFBurst(item.key);
  else audio.playDTMF(item.key);
  setStatus(item.label.trim());
  render();
}

function onPointer(event) {
  if (event.button === 2) {
    event.preventDefault();
    onKey({ key: 'Escape', preventDefault() {}, altKey: false });
    return;
  }
  if (event.button !== 0) return;
  const cell = screen.cellFromEvent(event);
  if (!cell) return;

  if (state.dialog || state.edit) {
    onKey({ key: 'Enter', preventDefault() {}, altKey: false });
    return;
  }
  if (state.phase === 'boot' || state.phase === 'splash') {
    onKey({ key: 'Enter', preventDefault() {}, altKey: false });
    return;
  }
  if (state.phase === 'stars') {
    state.phase = 'main';
    render();
    return;
  }
  if (state.menu && state.menu.box) {
    const { x1, y1, x2, y2 } = state.menu.box;
    if (cell.x >= x1 && cell.x <= x2 && cell.y > y1 && cell.y < y2) {
      state.menu.index = cell.y - y1 - 1;
      activateMenuItem(state.menu.items[state.menu.index]);
      render();
      return;
    }
    closeMenu();
    render();
    return;
  }
  if (state.phase === 'main' && cell.y === 2) {
    const index = Math.min(4, Math.max(0, Math.floor((cell.x - 3) / 16)));
    openMainItem(index);
    render();
    return;
  }
  if (state.phase === 'action') {
    if (cell.x >= 4 && cell.x <= 44 && cell.y >= 6 && cell.y <= 19) {
      const start = Math.max(0, Math.min(state.bookIndex - 6, state.book.length - 14));
      const idx = start + (cell.y - 6);
      if (state.book[idx]) {
        state.bookIndex = idx;
        state.actionNumber = currentBook().number;
      }
    }
    keypadLayout().forEach((row, r) => {
      row.forEach((key, c) => {
        const x = 54 + c * 7;
        const y = 7 + r * 3;
        if (cell.y === y && cell.x >= x && cell.x <= x + 4) {
          state.actionNumber += key;
          playDtmf(key, false);
        }
      });
    });
    render();
  }
  if (state.phase === 'freq' && cell.y >= 3 && cell.y <= 22) {
    const idx = state.freqScroll + (cell.y - 3);
    if (FREQ_ITEMS[idx]) {
      state.freqIndex = idx;
      playFreq(FREQ_ITEMS[idx]);
      render();
    }
  }
  if (state.phase === 'docs' && cell.x <= 24 && cell.y >= 3) {
    const idx = cell.y - 3;
    if (DOC_TOPICS[idx]) {
      state.docIndex = idx;
      state.docScroll = 0;
      render();
    }
  }
}

async function boot() {
  load();
  audio.setVolume(state.volume / 100);
  await screen.loadFont();
  screen.resize();
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) state.bootLine = 11;
  else {
    const timer = window.setInterval(() => {
      state.bootLine += 1;
      render();
      if (state.bootLine >= 11) window.clearInterval(timer);
    }, 90);
  }
  render();
}

const typeLine = document.getElementById('type-line');
typeLine.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === 'Escape' || event.key === 'Backspace' || event.key.startsWith('Arrow')) {
    event.preventDefault();
    onKey(event);
    if (event.key === 'Enter' || event.key === 'Escape') typeLine.value = '';
  }
});
typeLine.addEventListener('input', () => {
  const value = typeLine.value;
  const ch = value.slice(-1);
  typeLine.value = '';
  if (!ch) return;
  onKey({ key: ch, preventDefault() {}, altKey: false });
});

window.addEventListener('keydown', (event) => {
  if (event.target === typeLine) return;
  onKey(event);
});
window.addEventListener('keyup', (event) => {
  if (state.phase === 'action' && DTMF_MAP[event.key]) {
    state.actionLit = '';
    render();
  }
});
canvas.addEventListener('pointerdown', onPointer);
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
window.addEventListener('resize', () => screen.resize());

boot();
setInterval(() => {
  if (state.phase === 'action' && !state.dialog && !state.edit) render();
}, 1000);
