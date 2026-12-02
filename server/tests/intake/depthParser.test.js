import { describe, it, expect } from 'vitest';
import parserMod from '../../src/modules/intake/parser/depthParser.js';
import normalizerMod from '../../src/modules/intake/parser/normalizer.js';
import unitsMod from '../../src/modules/intake/parser/units.js';
import schemas from '../../src/shared/schemas.js';

const { parseDepth } = parserMod;
const { normalize } = normalizerMod;
const { extractMeasurement } = unitsMod;

describe('golden sentences from the problem statement (docs/WORK_BREAKDOWN.md 13.1)', () => {
  it('"Knee deep near the school" -> ~45 cm, severity 3, difficult', () => {
    const r = parseDepth('Knee deep near the school');
    expect(r.depthCm).toBeCloseTo(45, 0);
    expect(r.depthMinCm).toBe(40);
    expect(r.depthMaxCm).toBe(55);
    expect(r).toMatchObject({ severity: 3, passability: 'difficult', isClosed: false, status: 'parsed' });
    expect(r.rule).toMatch(/^body:knee/);
  });

  it('"Water up to my ankles" -> ~10 cm, severity 1, passable', () => {
    const r = parseDepth('Water up to my ankles');
    expect(r.depthCm).toBe(10);
    expect(r).toMatchObject({ severity: 1, passability: 'passable', status: 'parsed' });
  });

  it('"Rickshaw can still pass but barely" -> ~40 cm, severity 3, difficult', () => {
    const r = parseDepth('Rickshaw can still pass but barely');
    expect(r.depthCm).toBe(40);
    expect(r).toMatchObject({ severity: 3, passability: 'difficult', status: 'parsed' });
    expect(r.rule).toMatch(/^vehicle:rickshaw_barely/);
  });

  it('"About 1.5 feet in front of the mosque" -> ~46 cm (41-50), severity 3', () => {
    const r = parseDepth('About 1.5 feet in front of the mosque');
    expect(r.depthCm).toBeCloseTo(45.7, 1);
    expect(r.depthMinCm).toBeCloseTo(41.1, 1);
    expect(r.depthMaxCm).toBeCloseTo(50.3, 1);
    expect(r).toMatchObject({ severity: 3, passability: 'difficult', status: 'parsed' });
    expect(r.rule).toMatch(/^unit:feet:about/);
  });

  it('"Road closed, too deep" -> closed, depth unknown, severity 5, impassable', () => {
    const r = parseDepth('Road closed, too deep');
    expect(r).toMatchObject({ depthCm: null, severity: 5, passability: 'impassable', isClosed: true, status: 'parsed' });
    expect(r.depthMinCm).toBe(60);
    expect(r.confidence).toBeGreaterThanOrEqual(0.85);
  });
});

// [input, expected depthCm (approx, null = unknown), expected severity, expected status]
const CASES = [
  // explicit units
  ['2 feet of water', 61, 4, 'parsed'],
  ['water is 1 ft', 30.5, 2, 'parsed'],
  ['1.5ft near the bazar', 45.7, 3, 'parsed'],
  ["water 2' deep", 61, 4, 'parsed'],
  ['6 inches only', 15.2, 1, 'parsed'],
  ['6" water on road 10', 15.2, 1, 'parsed'],
  ['10 in of water', 25.4, 2, 'parsed'],
  ['30 cm', 30, 2, 'parsed'],
  ['about 30cm at the junction', 30, 2, 'parsed'],
  ['0.5 m water', 50, 3, 'parsed'],
  ['1 meter deep', 100, 4, 'parsed'],
  ['1.2 metres here', 120, 5, 'parsed'],
  ['3 ft 6 in', 106.7, 5, 'parsed'],
  ['2ft 3in near the mosque', 68.6, 4, 'parsed'],
  ['1-2 feet', 45.7, 3, 'parsed'],
  ['between 20 to 30 cm', 25, 2, 'parsed'],
  ['more than 2 feet', 67.1, 4, 'parsed'],
  ['less than 1 foot', 27.4, 2, 'parsed'],
  ['almost 1 foot', 29, 2, 'parsed'],
  ['one and a half feet', 45.7, 3, 'parsed'],
  ['two feet water', 61, 4, 'parsed'],
  ['half a foot', 15.2, 1, 'parsed'],
  ['a foot of water', 30.5, 2, 'parsed'],
  ['a couple of inches', 5.1, 1, 'parsed'],
  ['1 1/2 ft', 45.7, 3, 'parsed'],
  ['1½ feet', 45.7, 3, 'parsed'],
  ['১.৫ ফুট', null, null, 'needs_review'], // Bangla unit word not supported yet; digits alone are not enough
  ['১.৫ ft', 45.7, 3, 'parsed'],
  ['1 haat pani', 45.7, 3, 'parsed'],
  ['prai 2 feet', 61, 4, 'parsed'],
  // body references
  ['knee-deep water', 45, 3, 'parsed'],
  ['water till my knees', 45, 3, 'parsed'],
  ['above the knee', 65, 4, 'parsed'],
  ['just below knee', 30, 2, 'parsed'],
  ['not even ankle deep', 2.5, 1, 'parsed'],
  ['ankle deep', 10, 1, 'parsed'],
  ['up to the shin', 25, 2, 'parsed'],
  ['mid calf water', 25, 2, 'parsed'],
  ['thigh high', 65, 4, 'parsed'],
  ['waist deep near rail gate', 95, 4, 'parsed'],
  ['up to my chest', 120, 5, 'parsed'],
  ['water over my head', 145, 5, 'parsed'],
  ['hantu pani', 45, 3, 'parsed'],
  ['komor porjonto pani', 95, 4, 'parsed'],
  ['হাঁটু পানি', 45, 3, 'parsed'],
  ['গোড়ালি পর্যন্ত পানি', 10, 1, 'parsed'],
  // vehicles
  ['rickshaws are still running', 20, 2, 'parsed'],
  ["rickshaw can't pass", 70, 4, 'parsed'],
  ['rickshaws cannot go through anymore', 70, 4, 'parsed'],
  ['no rickshaw on this road', 70, 4, 'parsed'],
  ['rickshaw pulling with difficulty', 40, 3, 'parsed'],
  ['cars are stuck', 40, 3, 'parsed'],
  ["cars can't pass but rickshaws can", 40, 3, 'parsed'],
  ['only boats now', 100, 4, 'parsed'],
  ['cars can still pass', 10, 1, 'parsed'],
  // closure
  ['road blocked', null, 5, 'parsed'],
  ['lane is completely flooded', null, 5, 'parsed'],
  ['impassable', null, 5, 'parsed'],
  ['road closed, 3 feet of water', 91.4, 5, 'parsed'],
  // dry / vague
  ['no water now', 0, 0, 'parsed'],
  ['water has receded, road is dry', 0, 0, 'parsed'],
  ['some puddles', 5, 1, 'parsed'],
  ['waterlogged', 15, 1, 'parsed'],
  ['flooded', 30, 2, 'parsed'],
  // distances and numbers that are NOT depths
  ['100 m from the mosque, knee deep', 45, 3, 'parsed'],
  ['road 10 is fine, ankle deep', 10, 1, 'parsed'],
  ['at 5 pm', null, null, 'needs_review'],
  // nothing understandable
  ['asdf', null, null, 'needs_review'],
  ['help!!', null, null, 'needs_review'],
  ['', null, null, 'needs_review'],
  ['   ', null, null, 'needs_review'],
];

describe('table-driven parser cases', () => {
  it.each(CASES)('%j', (input, depth, severity, status) => {
    const r = parseDepth(input);
    expect(r.status).toBe(status);
    expect(r.severity).toBe(severity);
    if (depth === null) expect(r.depthCm).toBeNull();
    else expect(r.depthCm).toBeCloseTo(depth, 0);
  });

  it('every result satisfies the ParsedDepth contract', () => {
    for (const [input] of CASES) {
      const res = schemas.ParsedDepth.safeParse(parseDepth(input));
      expect(res.success, `${input}: ${JSON.stringify(res.error?.issues)}`).toBe(true);
    }
  });
});

describe('confidence', () => {
  it('explicit measurement beats a body reference and lowers confidence when they disagree', () => {
    const agree = parseDepth('1.5 feet, knee deep');
    const disagree = parseDepth('3 inches, waist deep');
    expect(agree.rule).toMatch(/^unit:feet/);
    expect(disagree.rule).toMatch(/^unit:inches/);
    expect(disagree.confidence).toBeLessThan(agree.confidence);
    expect(disagree.explanation).toMatch(/disagree/);
  });

  it('vague phrases alone give low confidence', () => {
    expect(parseDepth('flooded').confidence).toBeLessThan(0.5);
    expect(parseDepth('knee deep').confidence).toBeGreaterThanOrEqual(0.85);
  });

  it('non-string input is handled', () => {
    expect(parseDepth(undefined).status).toBe('needs_review');
    expect(parseDepth(42).status).toBe('needs_review');
  });

  it('very long text is truncated, not rejected', () => {
    const r = parseDepth(`knee deep ${'x '.repeat(2000)}`);
    expect(r.severity).toBe(3);
  });

  it('produces a human readable explanation', () => {
    expect(parseDepth('Knee deep near the school').explanation).toMatch(/severity 3 \(Knee\)/);
  });
});

describe('normalizer', () => {
  it.each([
    ['Knee-Deep', 'knee deep'],
    ['১.৫ ft', '1.5 ft'],
    ["2'", '2 ft'],
    ['6"', '6 in'],
    ['one and a half feet', '1.5 feet'],
    ['two and half ft', '2.5 ft'],
    ['a foot and a half', '1.5 foot'],
    ['half a foot', '0.5 foot'],
    ['1 1/2 ft', '1.5 ft'],
    ['3/4 ft', '0.75 ft'],
    ['1,5 ft', '1.5 ft'],
    ['can’t pass', "can't pass"],
  ])('%j -> %j', (input, expected) => expect(normalize(input)).toBe(expected));

  it('returns empty string for non-strings', () => expect(normalize(null)).toBe(''));
});

describe('units.extractMeasurement', () => {
  it('ignores implausible values and distances', () => {
    expect(extractMeasurement('500 cm')).toBeNull();
    expect(extractMeasurement('200 m from the school')).toBeNull();
    expect(extractMeasurement('50 meters away')).toBeNull();
  });
  it('does not treat "in front" as inches', () => {
    expect(extractMeasurement('2 in front of the gate')).toBeNull();
  });
  it('reports ranges', () => {
    expect(extractMeasurement('30-40 cm')).toMatchObject({ depthCm: 35, minCm: 30, maxCm: 40, hedge: 'range' });
  });
});
