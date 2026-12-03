/** Strings of the home's schools section (PRD §4, F01 and F02, D-008). */
export const schools = {
  title: 'בתי ספר ונציגים',
  /** One line per school: the chairperson's position and name (PRD §4). */
  chair: (positionTitle: string, fullName: string) => `${positionTitle}: ${fullName}`,
  noChair: 'עדיין לא עודכן יו״ר',
  /** The button that stops and restarts the moving highlight; the label says what a press does. */
  pause: 'השהיית ההדגשה',
  resume: 'הפעלת ההדגשה',
} as const;
