'use strict';

export const PHONE_LETTERS = Object.freeze({
  2: 'ABC',
  3: 'DEF',
  4: 'GHI',
  5: 'JKL',
  6: 'MNO',
  7: 'PQRS',
  8: 'TUV',
  9: 'WXYZ',
});

export const DEMO_WORDS = Object.freeze([
  'BLUE', 'BEEP', 'TONE', 'PHONE', 'AUDIO', 'LOCAL', 'DEMO', 'HISTORY',
  'SIGNAL', 'SWITCH', 'TRUNK', 'PULSE', 'RADIO', 'MODEM', 'DOS', 'MENU',
  'COLOR', 'GREEN', 'SOUND', 'VOICE', 'HELLO', 'WORLD', 'TIME', 'CLOCK',
  'PIZZA', 'MUSIC', 'RETRO', 'TEXT', 'SCREEN', 'KEYPAD',
]);

export function digitsOnly(input) {
  return String(input || '').replace(/\D/g, '');
}

export function lettersForDigit(digit) {
  return PHONE_LETTERS[digit] || '';
}

export function wordToDigits(word) {
  const map = {};
  for (const [digit, letters] of Object.entries(PHONE_LETTERS)) {
    for (const ch of letters) map[ch] = digit;
  }
  return String(word || '')
    .toUpperCase()
    .split('')
    .map((ch) => map[ch] || '')
    .join('');
}

export function findWords(digits, words = DEMO_WORDS) {
  const key = digitsOnly(digits);
  if (!key) return [];
  return words.filter((word) => wordToDigits(word) === key);
}

export function letterGroups(digits) {
  return digitsOnly(digits)
    .split('')
    .filter((d) => d >= '2' && d <= '9')
    .map((d) => lettersForDigit(d));
}
