import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEVELS, RIFFS } from './levels.js';

const page = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const choices = (name) =>
  [...page.matchAll(new RegExp(`name="${name}" value="(\\w+)"[^>]*><span>([^<]+)<`, 'g'))].map(([, value, label]) => [value, label]);

test('AC8 the level list numbers the riffs 3, two hands 4 and chords 10', () => {
  assert.deepEqual(choices('level'), [
    ['notes', '1. Encontrar a tecla'],
    ['hand', '2. Colocar a mão'],
    ['riffs', '3. Riffs de músicas'],
    ['pairs', '4. Uma tecla em cada mão'],
    ['chords', '10. Acordes'],
  ]);
  assert.deepEqual(choices('level').map(([value]) => value).sort(), Object.keys(LEVELS).sort());
});

test('AC1 the song list offers every riff by name', () => {
  assert.deepEqual(choices('song'), Object.entries(RIFFS).map(([id, { name }]) => [id, name]));
});
