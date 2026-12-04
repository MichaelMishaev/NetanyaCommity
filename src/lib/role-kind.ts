export type RoleKind =
  | 'chair'
  | 'secretary'
  | 'treasurer'
  | 'speaker'
  | 'special'
  | 'religious'
  | 'secondary'
  | 'primary'
  | 'kinder'
  | 'member';

// First match wins, so "על יסודי" is tested before "יסודי". Short words match whole words only: "סגנית" is not "גנים".
const RULES: ReadonlyArray<readonly [RoleKind, RegExp]> = [
  ['chair', /(^| )(יור|יוהר|יושב ראש|יושבת ראש)( |$)/],
  ['secretary', /מזכיר/],
  ['treasurer', /גזבר/],
  ['speaker', /דובר|תקשורת|הסברה/],
  ['special', /מיוחד|שילוב/],
  ['religious', /(^| )ה?(דתי|תורני)/],
  ['secondary', /על ?יסודי|תיכון|חטיבה|חטיבת/],
  ['primary', /יסודי/],
  ['kinder', /(^| )(גן|גני|גנים|הגיל הרך)( |$)/],
];

/**
 * Which icon stands beside a position (D-049). A position is free text typed by the admin, so the icon comes from
 * its words, ignoring quote marks (יו״ר and יו"ר alike) and hyphens; any other position gets the neutral "member".
 * Decoration only: the position is always written in words.
 */
export function roleKind(positionTitle: string): RoleKind {
  const text = positionTitle
    .replace(/["'״׳]/g, '')
    .replace(/[-־–]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return RULES.find(([, words]) => words.test(text))?.[0] ?? 'member';
}
