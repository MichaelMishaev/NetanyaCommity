import { searchKey } from './vendor-search';

/** The first three letters of each word of three letters or more, without a leading ה or ו. */
function stems(name: string): string[] {
  return searchKey(name)
    .split(' ')
    .map((word) => word.replace(/^[הו]/, ''))
    .filter((word) => word.length >= 3)
    .map((word) => word.slice(0, 3));
}

/** Orders the existing types for "are you sure it does not exist?": the similar ones first. */
export function orderBySimilarity<T extends { name: string }>(name: string, categories: T[]): (T & { similar: boolean })[] {
  const wanted = new Set(stems(name));
  return categories
    .map((category) => ({ ...category, similar: stems(category.name).some((stem) => wanted.has(stem)) }))
    .sort((a, b) => Number(b.similar) - Number(a.similar));
}
