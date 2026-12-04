/**
 * The flash flag of a save: every admin save ends in a redirect, so success travels to the next page as a
 * short-lived cookie that the toast reads once and expires. Its value only tells one save from the next.
 */
export const SAVED_COOKIE = 'admin_saved';
