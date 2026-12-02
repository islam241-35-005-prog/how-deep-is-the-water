'use strict';
/**
 * Step 1 of the depth parser: turn free text into a predictable lowercase form.
 *  - Bangla digits -> ASCII digits (১.৫ -> 1.5)
 *  - number words / fractions -> digits ("one and a half feet" -> "1.5 feet", "1 1/2" -> "1.5")
 *  - unit symbols -> words (1.5' -> 1.5 ft, 6" -> 6 in)
 *  - "knee-deep" -> "knee deep", curly quotes -> straight, whitespace collapsed
 */

const BANGLA_DIGITS = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };

const NUMBER_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
};
const NUM_WORD_RE = Object.keys(NUMBER_WORDS).join('|');

const UNIT_WORD = '(foot|feet|ft|fut|meter|metre|meters|metres|inch|inches|haat|hat)';

function trimNumber(n) {
  return String(Math.round(n * 1000) / 1000);
}

function normalize(input) {
  if (typeof input !== 'string') return '';
  let t = input;

  // Unicode cleanup
  t = t.replace(/[০-৯]/g, (d) => BANGLA_DIGITS[d]);
  t = t.replace(/[’‘`´′]/g, "'").replace(/[“”″]/g, '"');
  t = t.replace(/[–—]/g, '-');
  t = t.toLowerCase();

  // Vulgar fraction ½ and slash fractions: "1½" -> 1.5, "1 1/2" -> 1.5, "1/2" -> 0.5
  t = t.replace(/(\d+)\s*½/g, (_m, n) => trimNumber(Number(n) + 0.5));
  t = t.replace(/½/g, '0.5');
  t = t.replace(/(\d+)\s+(\d+)\s*\/\s*(\d+)/g, (_m, n, a, b) => trimNumber(Number(n) + Number(a) / Number(b)));
  t = t.replace(/(?<![\d.])(\d+)\s*\/\s*(\d+)(?![\d.])/g, (_m, a, b) => (Number(b) ? trimNumber(Number(a) / Number(b)) : _m));

  // "one and a half" / "two and half" -> 1.5 / 2.5 (words or digits)
  t = t.replace(new RegExp(`\\b(${NUM_WORD_RE}|\\d+(?:\\.\\d+)?)\\s+and\\s+(?:a\\s+)?half\\b`, 'g'), (_m, n) =>
    trimNumber((NUMBER_WORDS[n] ?? Number(n)) + 0.5),
  );
  // "a foot and a half" -> "1.5 foot"
  t = t.replace(new RegExp(`\\b(?:a|an|one)\\s+${UNIT_WORD}\\s+and\\s+(?:a\\s+)?half\\b`, 'g'), '1.5 $1');
  // "half a foot" / "half foot" -> "0.5 foot"
  t = t.replace(new RegExp(`\\bhalf\\s+(?:a\\s+|an\\s+)?${UNIT_WORD}\\b`, 'g'), '0.5 $1');
  // "a couple of inches", "a few inches"
  t = t.replace(new RegExp(`\\b(?:a\\s+)?couple\\s+(?:of\\s+)?${UNIT_WORD}`, 'g'), '2 $1');
  t = t.replace(new RegExp(`\\b(?:a\\s+)?few\\s+${UNIT_WORD}`, 'g'), '3 $1');
  // "a foot of water" -> "1 foot of water"
  t = t.replace(new RegExp(`\\b(?:a|an)\\s+${UNIT_WORD}\\b`, 'g'), '1 $1');
  // remaining number words
  t = t.replace(new RegExp(`\\b(${NUM_WORD_RE})\\b`, 'g'), (w) => String(NUMBER_WORDS[w]));

  // Unit symbols. Inches first so 6" is not read as 6'.
  t = t.replace(/(\d)\s*(?:''|")/g, '$1 in ');
  t = t.replace(/(\d)\s*'/g, '$1 ft ');

  // knee-deep -> knee deep (keep numeric ranges like 1-2)
  t = t.replace(/([a-z])-(?=[a-z])/g, '$1 ');
  // decimals written with a comma: "1,5 ft" -> "1.5 ft"
  t = t.replace(/(\d),(\d)(?=\s*(?:ft|feet|foot|m\b|cm|in))/g, '$1.$2');

  t = t.replace(/\s+/g, ' ').trim();
  return t;
}

module.exports = { normalize, NUMBER_WORDS };
