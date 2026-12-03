import { describe, expect, it } from 'vitest';
import { BYLAWS_CHAPTERS, BYLAWS_SOURCE, type BylawsPoint } from './bylaws';
import {
  BYLAWS_FACTS,
  STRUCTURE_CHAPTER_IDS,
  STRUCTURE_STEPS,
  chapterById,
  clauseCount,
  factChapterTitles,
  findClause,
} from './bylaws-digest';

function countPoints(points: readonly BylawsPoint[]): number {
  return points.reduce((sum, point) => sum + 1 + countPoints(point.children ?? []), 0);
}

describe('the bylaws copy', () => {
  it('has the eight chapters of the published page, in its order, with its 145 points', () => {
    expect(BYLAWS_CHAPTERS.map((chapter) => chapter.id)).toEqual([
      'council-institutions',
      'school-institutions',
      'city-council',
      'elections',
      'election-day',
      'general',
      'confidentiality',
      'conflict-of-interest',
    ]);
    expect(BYLAWS_CHAPTERS.reduce((sum, chapter) => sum + countPoints(chapter.points), 0)).toBe(145);
  });

  it('every chapter has a title, and every point has text, a lead or sub-points', () => {
    const check = (points: readonly BylawsPoint[]) => {
      for (const point of points) {
        const hasContent = point.text !== '' || point.lead !== undefined || (point.children?.length ?? 0) > 0;
        expect(hasContent, `an empty point after marker ${point.marker ?? '(none)'}`).toBe(true);
        check(point.children ?? []);
      }
    };
    for (const chapter of BYLAWS_CHAPTERS) {
      expect(chapter.title).not.toBe('');
      expect(chapter.points.length).toBeGreaterThan(0);
      check(chapter.points);
    }
  });

  it('names its source: the page it was copied from and the original PDF, both on beeri.online', () => {
    expect(BYLAWS_SOURCE.pageUrl).toBe('https://beeri.online/he/municipal-bylaws');
    expect(new URL(BYLAWS_SOURCE.pdfUrl).hostname).toBe('beeri.online');
    expect(BYLAWS_SOURCE.pdfUrl.endsWith('.pdf')).toBe(true);
  });
});

describe('the digest rests on the text', () => {
  it('every structure step cites a clause that says what the step says', () => {
    expect(STRUCTURE_STEPS.map((step) => step.key)).toEqual([
      'classCommittee',
      'schoolCouncil',
      'schoolCommittee',
      'cityCouncil',
      'cityCommittee',
    ]);
    for (const step of STRUCTURE_STEPS) {
      const clause = findClause(step.evidence);
      expect(clause, `no clause for ${step.key}`).not.toBeNull();
      expect(clause?.text).toContain(step.evidence.says);
    }
  });

  it('every fact cites a clause that states its figure', () => {
    for (const fact of BYLAWS_FACTS) {
      const clause = findClause(fact.evidence);
      expect(clause, `no clause for ${fact.key}`).not.toBeNull();
      expect(clause?.text).toContain(fact.evidence.says);
    }
    // The figures are written in the cited words themselves: as digits, or as the Hebrew number word.
    const figure = Object.fromEntries(BYLAWS_FACTS.map((fact) => [fact.key, [fact.value, fact.evidence.says]]));
    expect(figure.members).toEqual(['15', expect.stringContaining('15')]);
    expect(figure.termYears).toEqual(['2', expect.stringContaining('שנתיים')]);
    expect(figure.perSchool).toEqual(['1', expect.stringContaining('נציג אחד')]);
    expect(figure.electionMonths).toEqual(['3', expect.stringContaining('3 חודשים')]);
  });

  it('the chapters it links to exist', () => {
    for (const id of STRUCTURE_CHAPTER_IDS) expect(chapterById(id)).not.toBeNull();
    expect(factChapterTitles()).toEqual(['מועצת ההורים העירונית', 'בחירות']);
  });

  it('findClause follows the markers, and answers null for a clause that is not there', () => {
    expect(findClause({ chapterId: 'council-institutions', path: ['16.', 'ח.'] })?.text).toContain('ניגוד עניינים');
    expect(findClause({ chapterId: 'council-institutions', path: ['99.'] })).toBeNull();
    expect(findClause({ chapterId: 'no-such-chapter', path: ['1.'] })).toBeNull();
  });

  it('clauseCount counts the numbered clauses, not the unnumbered lines', () => {
    const count = (id: string) => {
      const chapter = chapterById(id);
      return chapter ? clauseCount(chapter) : -1;
    };
    expect(count('council-institutions')).toBe(18);
    expect(count('city-council')).toBe(27);
    // An opening line and a closing note carry no marker.
    expect(count('conflict-of-interest')).toBe(3);
  });
});
