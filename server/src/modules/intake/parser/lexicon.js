'use strict';
/**
 * Phrase lexicon for the depth parser. Edit this table to teach the parser new phrases;
 * every entry needs at least one test case in tests/intake/depthParser.test.js.
 *
 * kind:
 *   body     - body-reference depth ("knee deep", "up to my ankles", "hantu pani")
 *   vehicle  - passability of vehicles ("rickshaw can pass but barely", "cars stuck")
 *   closure  - road closed / impassable; sets isClosed = true (severity 5)
 *   dry      - no water
 *   vague    - weak qualitative phrases ("waterlogged", "flooded")
 *
 * Within a kind, entries are tried in order; put specific phrases before general ones.
 * Ranges are centimetres. `confidence` is the base confidence of the rule.
 * Bangla-script words are matched without \b because JS word boundaries are ASCII-only.
 */

const RICKSHAW = '(?:rick?sh?aws?|rikshaws?|rikshas?|rickshas?|vans?|cngs?|auto ?rickshaws?|easy ?bikes?|tom ?toms?)';
const MOTOR = '(?:cars?|bus(?:es)?|micro(?:bus(?:es)?)?|vehicles?|motor ?(?:bikes?|cycles?)|bikes?|trucks?|private cars?)';
const CANT =
  "(?:can'?t|cannot|can not|could ?n'?t|could not|unable|not able|no longer|won'?t|are not|aren'?t|is not|isn'?t|not)";

const LEXICON = [
  // ---- closure --------------------------------------------------------------------------
  {
    id: 'closure:road_closed',
    kind: 'closure',
    re: /\b(?:road|street|lane|goli|rasta|way|path|bridge|underpass)s?\s+(?:is\s+|are\s+|has been\s+|totally\s+|completely\s+)?(?:closed|blocked|shut|cut off|impassable)\b/,
    minCm: 60, maxCm: null, pointCm: null, confidence: 0.9,
  },
  {
    id: 'closure:too_deep',
    kind: 'closure',
    re: /\b(?:too deep|impassable|not passable|no way (?:through|to pass)|closed for (?:all|traffic)|nobody can pass|no one can pass|completely (?:flooded|submerged|under ?water)|fully (?:flooded|submerged))\b/,
    minCm: 60, maxCm: null, pointCm: null, confidence: 0.9,
  },
  { id: 'closure:closed', kind: 'closure', re: /^(?:road )?closed\b|\bclosed\s*[.!]*$/, minCm: 60, maxCm: null, pointCm: null, confidence: 0.8 },

  // ---- dry ------------------------------------------------------------------------------
  {
    id: 'dry:no_water',
    kind: 'dry',
    re: /\b(?:no water|dry|not flooded|no flooding|water (?:has |is )?(?:gone|receded|drained|cleared)|road is clear|all clear|water free)\b/,
    minCm: 0, maxCm: 0, pointCm: 0, confidence: 0.85,
  },

  // ---- body references (most specific / deepest first) ---------------------------------
  { id: 'body:head', kind: 'body', re: /\b(?:over (?:my |the |our )?heads?|head (?:deep|high|level)|neck|necks|shoulders?|gola)\b|গলা|মাথা/, minCm: 130, maxCm: 170, pointCm: 145, confidence: 0.85 },
  { id: 'body:chest', kind: 'body', re: /\b(?:chest|chests|buk|buke)\b|বুক/, minCm: 110, maxCm: 135, pointCm: 120, confidence: 0.85 },
  { id: 'body:waist', kind: 'body', re: /\b(?:waist|waists|hips?|komor|komore|kumor)\b|কোমর/, minCm: 85, maxCm: 105, pointCm: 95, confidence: 0.85 },
  { id: 'body:thigh', kind: 'body', re: /\b(?:thigh|thighs|uru)\b|উরু/, minCm: 55, maxCm: 75, pointCm: 65, confidence: 0.85 },
  { id: 'body:knee', kind: 'body', re: /\b(?:knee|knees|hantu|hatu|hatur|hantur)\b|হাঁটু|হাটু/, minCm: 40, maxCm: 55, pointCm: 45, confidence: 0.85 },
  { id: 'body:shin', kind: 'body', re: /\b(?:shin|shins|calf|calves|mid calf)\b/, minCm: 16, maxCm: 35, pointCm: 25, confidence: 0.85 },
  { id: 'body:ankle', kind: 'body', re: /\b(?:ankle|ankles|toe|toes|gorali|goralir|gura)\b|গোড়ালি|গোরালি/, minCm: 5, maxCm: 15, pointCm: 10, confidence: 0.85 },

  // ---- vehicles (blocked > barely > ok) --------------------------------------------------
  {
    id: 'vehicle:boats_only',
    kind: 'vehicle',
    re: /\b(?:only boats?|need (?:a )?boats?|boats? (?:needed|only|required)|by boat|nouka|nowka|have to swim|swimming)\b/,
    minCm: 80, maxCm: 150, pointCm: 100, confidence: 0.75,
  },
  {
    id: 'vehicle:rickshaw_blocked',
    kind: 'vehicle',
    re: new RegExp(
      `\\b(?:${RICKSHAW}\\b[^.;]*?\\b${CANT}\\b[^.;]*?\\b(?:pass|go|move|run|ply|cross|enter|get through)|${RICKSHAW}\\b[^.;]*?\\b(?:stuck|stopped|stalled|not (?:moving|running|plying))|no ${RICKSHAW}\\b|even ${RICKSHAW} (?:can'?t|cannot))`,
    ),
    minCm: 55, maxCm: 90, pointCm: 70, confidence: 0.7,
  },
  {
    id: 'vehicle:rickshaw_barely',
    kind: 'vehicle',
    re: new RegExp(
      `\\b(?:${RICKSHAW}\\b[^.;]*?\\b(?:barely|just about|hardly|with difficulty|struggl\\w*|slowly|only just|just)\\b|(?:barely|hardly|just)\\b[^.;]*?\\b${RICKSHAW}\\b)`,
    ),
    minCm: 35, maxCm: 50, pointCm: 40, confidence: 0.75,
  },
  {
    id: 'vehicle:car_blocked',
    kind: 'vehicle',
    re: new RegExp(`\\b${MOTOR}\\b[^.;]*?\\b(?:${CANT}\\b[^.;]*?\\b(?:pass|go|move|cross|get through)|stuck|stalled|stalling|engines? (?:off|died))`),
    minCm: 30, maxCm: 60, pointCm: 40, confidence: 0.65,
  },
  {
    id: 'vehicle:rickshaw_ok',
    kind: 'vehicle',
    re: new RegExp(`\\b${RICKSHAW}\\b[^.;]*?\\b(?:can|could|still|are|is|easily)\\b[^.;]*?\\b(?:pass|passing|go|going|move|moving|run|running|ply|plying|cross)`),
    minCm: 0, maxCm: 35, pointCm: 20, confidence: 0.65,
  },
  {
    id: 'vehicle:car_ok',
    kind: 'vehicle',
    re: new RegExp(`\\b${MOTOR}\\b[^.;]*?\\b(?:can|could|still|are|is|easily)\\b[^.;]*?\\b(?:pass|passing|go|going|move|moving|run|running|cross)`),
    minCm: 0, maxCm: 25, pointCm: 10, confidence: 0.6,
  },

  // ---- vague -----------------------------------------------------------------------------
  { id: 'vague:submerged', kind: 'vague', re: /\b(?:submerged|under ?water|under the water|deep water|very deep|deep)\b/, minCm: 50, maxCm: 100, pointCm: 70, confidence: 0.5 },
  { id: 'vague:little', kind: 'vague', re: /\b(?:a little water|little water|some water|puddles?|slightly (?:flooded|waterlogged)|a bit of water|shallow)\b/, minCm: 1, maxCm: 10, pointCm: 5, confidence: 0.6 },
  { id: 'vague:waterlogged', kind: 'vague', re: /\b(?:waterlogged|water logged|water logging|jolabaddho|jolaboddho)\b|জলাবদ্ধ/, minCm: 5, maxCm: 30, pointCm: 15, confidence: 0.5 },
  { id: 'vague:flooded', kind: 'vague', re: /\b(?:flooded|flooding|flood|water on the road|water everywhere|pani)\b|পানি/, minCm: 15, maxCm: 60, pointCm: 30, confidence: 0.42 },
];

/** Modifiers that shift a body reference: "above the knee", "below my waist", "not even ankle deep". */
const BODY_MODIFIERS = [
  { kind: 'below', re: /(?:not even|not yet|not quite|less than|lower than|below|under|beneath|just under|just below|not)\s+(?:the |my |our |your |a |an )?$/ },
  { kind: 'above', re: /(?:above|over|past|higher than|more than|beyond|just above|just over)\s+(?:the |my |our |your |a |an )?$/ },
];

module.exports = { LEXICON, BODY_MODIFIERS };
