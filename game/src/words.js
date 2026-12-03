// words.js — LETTERWYRM word data: five themed levels, each with its own
// palette, word quota, speed and word list, plus the Anagram Sprint pool.
// Every word is uppercase A-Z only so it can be spelled letter by letter.

export const THEMES = [
  {
    id: 'orchard', name: 'Orchard', quota: 3, speed: 7,
    bg: '#1d3a1a', ground: '#2a5224', accent: '#ffb84d', tile: '#f7e8b0',
    decor: ['🍎', '🍐', '🌿'],
    words: ['APPLE', 'PEAR', 'PLUM', 'PEACH', 'GRAPE', 'LEMON', 'MELON', 'BERRY', 'ORCHARD', 'HARVEST', 'CLOVER', 'MEADOW'],
  },
  {
    id: 'ocean', name: 'Ocean', quota: 3, speed: 8,
    bg: '#0b2a4a', ground: '#123f66', accent: '#4dd8ff', tile: '#d8f4ff',
    decor: ['🐚', '🌊', '⚓'],
    words: ['WAVE', 'CORAL', 'SHELL', 'TIDE', 'PEARL', 'OCEAN', 'SHARK', 'WHALE', 'REEF', 'LAGOON', 'SAILOR', 'ANCHOR'],
  },
  {
    id: 'space', name: 'Space', quota: 4, speed: 9,
    bg: '#120b2e', ground: '#241a52', accent: '#c86bff', tile: '#efe6ff',
    decor: ['⭐', '🪐', '☄️'],
    words: ['STAR', 'MOON', 'COMET', 'ORBIT', 'NEBULA', 'ROCKET', 'GALAXY', 'METEOR', 'ASTEROID', 'ECLIPSE', 'COSMOS', 'VOYAGER'],
  },
  {
    id: 'jungle', name: 'Jungle', quota: 4, speed: 10,
    bg: '#0f2e1e', ground: '#1c4d33', accent: '#7dff6b', tile: '#eaffd8',
    decor: ['🌴', '🦜', '🍃'],
    words: ['VINE', 'FERN', 'TIGER', 'MONKEY', 'JUNGLE', 'PARROT', 'PYTHON', 'CANOPY', 'ORCHID', 'JAGUAR', 'BAMBOO', 'TEMPLE'],
  },
  {
    id: 'library', name: 'Library', quota: 4, speed: 11,
    bg: '#2e1f0b', ground: '#4a3312', accent: '#ffd94d', tile: '#fff3c4',
    decor: ['📚', '🕯️', '🔖'],
    words: ['BOOK', 'PAGE', 'POEM', 'NOVEL', 'AUTHOR', 'LIBRARY', 'CHAPTER', 'MYSTERY', 'JOURNAL', 'ARCHIVE', 'FABLE', 'VERSE'],
  },
];

export const ANAGRAMS = [
  { word: 'PLANET', hint: 'Space: a world that orbits a star', theme: 'Space' },
  { word: 'CORAL', hint: 'Ocean: tiny animals build reefs from it', theme: 'Ocean' },
  { word: 'APPLE', hint: 'Orchard: the classic teacher fruit', theme: 'Orchard' },
  { word: 'TIGER', hint: 'Jungle: a striped big cat', theme: 'Jungle' },
  { word: 'NOVEL', hint: 'Library: a long story in a book', theme: 'Library' },
  { word: 'ROCKET', hint: 'Space: it blasts off to orbit', theme: 'Space' },
  { word: 'PEARL', hint: 'Ocean: a gem grown inside an oyster', theme: 'Ocean' },
  { word: 'PYTHON', hint: 'Jungle: a long snake with no legs to lose', theme: 'Jungle' },
  { word: 'AUTHOR', hint: 'Library: the person who wrote the book', theme: 'Library' },
  { word: 'HARVEST', hint: 'Orchard: gathering the ripe crop', theme: 'Orchard' },
  { word: 'GALAXY', hint: 'Space: billions of stars together', theme: 'Space' },
  { word: 'LAGOON', hint: 'Ocean: calm shallow water by the shore', theme: 'Ocean' },
];

/** Deterministic seeded shuffle (mulberry32) so staged frames never vary. */
export function seededShuffle(items, seed) {
  const out = items.slice();
  let s = (seed >>> 0) || 1;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function scrambleWord(word, seed) {
  let letters = seededShuffle(word.split(''), seed);
  if (letters.join('') === word && word.length > 1) letters = letters.reverse();
  return letters;
}
