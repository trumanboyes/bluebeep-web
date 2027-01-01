import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findWords, letterGroups, wordToDigits } from '../js/phoneword.js';

describe('PhoneWord', () => {
  it('maps exhibit words onto keypad digits', () => {
    assert.equal(wordToDigits('BLUE'), '2583');
    assert.equal(wordToDigits('BEEP'), '2337');
    assert.equal(wordToDigits('DOS'), '367');
  });

  it('finds demo words for a digit string', () => {
    assert.deepEqual(findWords('2583'), ['BLUE']);
    assert.deepEqual(findWords('nope'), []);
  });

  it('lists letter groups for digits 2-9', () => {
    assert.deepEqual(letterGroups('23'), ['ABC', 'DEF']);
    assert.deepEqual(letterGroups('10'), []);
  });
});
