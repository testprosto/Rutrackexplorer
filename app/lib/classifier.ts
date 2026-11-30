import type { Release } from './types';

// Heuristic labels are inferred from title/category text, not guaranteed metadata.
export function classifyRelease(item: Release): string[] {
  const text = `${item.title} ${item.category} ${item.tags.join(' ')}`.toLowerCase();
  const labels: string[] = [];
  const rules: [RegExp, string][] = [
    [/\bportable\b|портативн/, 'Portable'],
    [/\brepack\b|репак/, 'RePack'],
    [/\bemulator\b|эмулятор|\bps[1-5]\b|\bpsp\b|\bswitch\b|\bgamecube\b|\bwii\b/, 'Эмулятор / ROM'],
    [/\bmod\b|модификац/, 'Модификация'],
    [/\bcrack\b|кряк/, 'Crack'],
    [/\bvr\b|virtual reality/, 'VR'],
    [/\biso\b|образ диска/, 'ISO'],
  ];
  for (const [pattern, label] of rules) if (pattern.test(text)) labels.push(label);
  return labels;
}

export function matchesAdvancedFilters(item: Release, filters: { kind: string; language: string; minSize?: number; maxSize?: number }): boolean {
  const labels = classifyRelease(item);
  if (filters.kind && filters.kind !== 'all' && !labels.includes(filters.kind)) return false;
  if (filters.minSize && item.sizeBytes < filters.minSize * 1024 ** 3) return false;
  if (filters.maxSize && item.sizeBytes > filters.maxSize * 1024 ** 3) return false;
  if (filters.language !== 'any' && !`${item.title} ${item.tags.join(' ')}`.toLowerCase().includes(filters.language)) return false;
  return true;
}
