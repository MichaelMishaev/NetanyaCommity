import { BYLAWS_CHAPTERS, type BylawsChapter, type BylawsPoint } from './bylaws';

/**
 * What the home says about the bylaws in its own words (D-020): the five institutions, from the class to
 * the city, and four numbers. Each item names the clause it rests on and the words of that clause, and
 * `bylaws-digest.test.ts` fails when the clause no longer says them. So a new copy of the bylaws cannot
 * leave a summary here that the text no longer supports. The Hebrew labels are in `locales/he/home.ts`.
 */

/** A clause: its chapter, then the markers that lead to it, e.g. `['1.', 'א.']`. */
export type ClauseRef = { chapterId: string; path: readonly string[] };

/** The clause a summary rests on, and the words in it that say so. */
export type Evidence = ClauseRef & { says: string };

/** A chapter's anchor on the bylaws page. Prefixed, so a chapter id never meets a home section's id. */
export function chapterAnchor(chapterId: string): string {
  return `bylaws-${chapterId}`;
}

/** The address of a chapter on the bylaws page. */
export function chapterHref(chapterId: string): string {
  return `/bylaws#${chapterAnchor(chapterId)}`;
}

export function chapterById(id: string): BylawsChapter | null {
  return BYLAWS_CHAPTERS.find((chapter) => chapter.id === id) ?? null;
}

export function findClause(ref: ClauseRef): BylawsPoint | null {
  let points: readonly BylawsPoint[] | undefined = chapterById(ref.chapterId)?.points;
  let found: BylawsPoint | null = null;
  for (const marker of ref.path) {
    found = points?.find((point) => point.marker === marker) ?? null;
    if (!found) return null;
    points = found.children;
  }
  return found;
}

/** The numbered clauses of a chapter: its top-level points that carry a marker. */
export function clauseCount(chapter: BylawsChapter): number {
  return chapter.points.filter((point) => point.marker !== undefined).length;
}

/** Where an institution sits. */
export type StructureLevel = 'class' | 'school' | 'city';

export type StructureStepKey = 'classCommittee' | 'schoolCouncil' | 'schoolCommittee' | 'cityCouncil' | 'cityCommittee';

export type StructureStep = { key: StructureStepKey; level: StructureLevel; evidence: Evidence };

const SCHOOL = 'school-institutions';
const CITY = 'city-council';

/** The institutions in the order representation is built: from one class up to the city. */
export const STRUCTURE_STEPS: readonly StructureStep[] = [
  {
    key: 'classCommittee',
    level: 'class',
    evidence: {
      chapterId: SCHOOL,
      path: ['1.', 'א.'],
      says: 'ועד הורים של כתה אחת, אשר נבחר פעם בשנה מקרב ההורים הנוכחים בהצבעה ברוב קולות ההורים הנוכחים',
    },
  },
  {
    key: 'schoolCouncil',
    level: 'school',
    evidence: {
      chapterId: SCHOOL,
      path: ['1.', 'ב.'],
      says: 'כלל נציגי ועדי הכתות במוסד החינוכי כאשר כל כתה מיוצגת ע"י הורה 1 מתוך הועד הכיתתי. היא תכהן שנה אחת',
    },
  },
  {
    key: 'schoolCommittee',
    level: 'school',
    evidence: {
      chapterId: SCHOOL,
      path: ['1.', 'ג.'],
      says: 'ועד הורים הנבחר אחת לשנה על ידי מועצת ההורים המוסדית, וימנה 11-15 הורים, כולל יו"ר הועד המוסדי, אלא אם כן',
    },
  },
  {
    key: 'cityCouncil',
    level: 'city',
    evidence: {
      chapterId: CITY,
      path: ['2.'],
      says: 'כוללת נציג אחד מכל בית ספר בעיר. הנציג יהיה יו"ר ועד ההורים המוסדי או מי מטעמו',
    },
  },
  {
    key: 'cityCommittee',
    level: 'city',
    evidence: {
      chapterId: CITY,
      path: ['3.'],
      says: 'נבחר על ידי מועצת ההורים העירונית ומכהן שנתיים בתפקידו. מספר חברי הועד יהיה 15',
    },
  },
];

/** The chapters the structure is summarised from, in order, for the links under it. */
export const STRUCTURE_CHAPTER_IDS: readonly string[] = [SCHOOL, CITY];

export type BylawsFactKey = 'members' | 'termYears' | 'perSchool' | 'electionMonths';

export type BylawsFact = { key: BylawsFactKey; value: string; evidence: Evidence };

/** Four numbers of the bylaws. `value` is the figure the clause states. */
export const BYLAWS_FACTS: readonly BylawsFact[] = [
  { key: 'members', value: '15', evidence: { chapterId: CITY, path: ['3.'], says: 'מספר חברי הועד יהיה 15' } },
  { key: 'termYears', value: '2', evidence: { chapterId: CITY, path: ['3.'], says: 'ומכהן שנתיים בתפקידו' } },
  { key: 'perSchool', value: '1', evidence: { chapterId: CITY, path: ['2.'], says: 'כוללת נציג אחד מכל בית ספר בעיר' } },
  {
    key: 'electionMonths',
    value: '3',
    evidence: {
      chapterId: 'elections',
      path: ['2.'],
      says: 'הבחירות למוסדות מועצת ההורים העירונית יסתיימו בתוך 3 חודשים מיום שהחלה שנת הלימודים',
    },
  },
];

/** The titles of the chapters the facts come from, each once, in the order of the bylaws. */
export function factChapterTitles(): string[] {
  const cited = new Set(BYLAWS_FACTS.map((fact) => fact.evidence.chapterId));
  return BYLAWS_CHAPTERS.filter((chapter) => cited.has(chapter.id)).map((chapter) => chapter.title);
}
