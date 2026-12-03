import { Card } from '@/components/common/Card';
import { Section } from '@/components/common/Section';
import { schools as t } from '@/locales/he/schools';
import type { PublicSchool } from '@/server/contracts';
import styles from './schools.module.css';
import { SchoolsRoll } from './SchoolsRoll';

export const SCHOOLS_ID = 'schools';

/**
 * The schools and the chairperson of each one's parents committee (PRD §4, F01 and F02; D-008): one row per
 * school, each written once. A light walks down the rows on screen (`SchoolsRoll`); nothing is shown only by
 * it. Rows are not links: there is no school page yet. Names and positions only (D-014), monograms and no
 * photos. With no schools the section is not rendered, and "בקרוב באתר" keeps its schools row.
 */
export function SchoolsView({ schools }: { schools: readonly PublicSchool[] }) {
  if (schools.length === 0) return null;
  return (
    <Section id={SCHOOLS_ID} title={t.title} count={schools.length}>
      <Card className={`${styles.frame} rise-rows`}>
        <SchoolsRoll schools={schools} />
      </Card>
    </Section>
  );
}
