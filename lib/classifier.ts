import { ContentCategory, TorrentFileEntry } from './types';

export function classifyTorrent(title: string, rawCategory = ''): ContentCategory {
  const text = `${rawCategory} ${title}`.toLowerCase();

  if (
    /(аниме|anime|онгоинг|sub|dub|anilibria|shiza|studioband|kai|story cut)/.test(
      text
    )
  ) {
    return 'anime';
  }
  if (/(сериал|series|season|s0\d|e0\d|сезон|серии|эпизод)/.test(text)) {
    return 'series';
  }
  if (
    /(игр|game|repack|fitgirl|dodi|xatab|gog|steam|crack|таблетка|update|dlc|ps4|ps5|switch)/.test(
      text
    )
  ) {
    return 'games';
  }
  if (
    /(фильм|кино|movie|bdrip|web-dl|webrip|hdr|1080p|2160p|4k|дубляж|uhd)/.test(
      text
    )
  ) {
    return 'movies';
  }
  if (
    /(flac|mp3|lossless|ал[ьь]бом|discography|дискография|ost|soundtrack|музык)/.test(
      text
    )
  ) {
    return 'music';
  }
  if (
    /(windows|linux|macos|adobe|portable|soft|программ|утилит|office|photoshop|x64|x86)/.test(
      text
    )
  ) {
    return 'software';
  }
  if (
    /(книг|book|fb2|epub|pdf|audiobook|аудиокниг|журнал|комикс|манга|manga)/.test(
      text
    )
  ) {
    return 'books';
  }

  return 'other';
}

export function parseSizeToBytes(sizeStr: string): number {
  if (!sizeStr) return 0;
  const normalized = sizeStr.replace(',', '.').toLowerCase();
  const match = normalized.match(/(\d+(?:\.\d+)?)\s*(tb|тб|gb|гб|mb|мб|kb|кб|b|б)/i);
  if (!match) return 0;

  const value = parseFloat(match[1]);
  const unit = match[2].toLowerCase();

  if (unit === 'tb' || unit === 'тб') return value * 1024 ** 4;
  if (unit === 'gb' || unit === 'гб') return value * 1024 ** 3;
  if (unit === 'mb' || unit === 'мб') return value * 1024 ** 2;
  if (unit === 'kb' || unit === 'кб') return value * 1024;
  return value;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
}

export function extractYear(title: string, dateStr?: string): number | undefined {
  const parenMatches = Array.from(title.matchAll(/\((19\d{2}|20\d{2})(?:[-–]\d{2,4})?\)/g));
  if (parenMatches.length > 0) {
    return Number(parenMatches[parenMatches.length - 1][1]);
  }

  const bracketMatch = title.match(/\b(19\d{2}|20\d{2})\b/);
  if (bracketMatch) {
    const y = Number(bracketMatch[1]);
    if (y >= 1950 && y <= 2030) return y;
  }

  if (dateStr) {
    const dateMatch = dateStr.match(/\b(19\d{2}|20\d{2})\b/);
    if (dateMatch) return Number(dateMatch[1]);
  }

  return undefined;
}

export function extractFileFormats(title: string, files: TorrentFileEntry[] = []): string[] {
  const found = new Set<string>();

  for (const f of files) {
    const extMatch = f.name.match(/\.([a-z0-9]{2,6})$/i);
    if (extMatch) {
      found.add(extMatch[1].toUpperCase());
    }
  }

  const knownFormats = [
    'MKV',
    'MP4',
    'AVI',
    'MOV',
    'WMV',
    'TS',
    'M2TS',
    'ISO',
    'FLAC',
    'MP3',
    'AAC',
    'WAV',
    'ALAC',
    'OGG',
    'APE',
    'EXE',
    'MSI',
    'DMG',
    'APK',
    'DEB',
    'RAR',
    'ZIP',
    '7Z',
    'FB2',
    'EPUB',
    'PDF',
    'MOBI',
    'DJVU',
    'CBZ',
    'CBR',
  ];

  const upperTitle = title.toUpperCase();
  for (const fmt of knownFormats) {
    const regex = new RegExp(`(?:^|[^A-Z0-9])${fmt}(?:$|[^A-Z0-9])`);
    if (regex.test(upperTitle)) {
      found.add(fmt);
    }
  }

  return Array.from(found);
}

export function parseFlexibleDate(raw?: string): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Unix timestamp в секундах или миллисекундах
  if (/^\d{10,13}$/.test(trimmed)) {
    const num = Number(trimmed);
    const ms = trimmed.length === 10 ? num * 1000 : num;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Формат DD.MM.YYYY или DD-MM-YYYY или DD/MM/YYYY
  const dmy = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]) - 1;
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    const hour = dmy[4] ? Number(dmy[4]) : 0;
    const min = dmy[5] ? Number(dmy[5]) : 0;
    const d = new Date(year, month, day, hour, min);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Русские месяцы: "12 Янв 2021" или "12 января 2021"
  const ruMonths: Record<string, number> = {
    янв: 0,
    фев: 1,
    мар: 2,
    апр: 3,
    май: 4,
    мая: 4,
    июн: 5,
    июл: 6,
    авг: 7,
    сен: 8,
    окт: 9,
    ноя: 10,
    дек: 11,
  };
  const ruMatch = trimmed.toLowerCase().match(/(\d{1,2})\s+([а-яё]{3,})\s+(\d{2,4})/);
  if (ruMatch) {
    const day = Number(ruMatch[1]);
    const monthPrefix = ruMatch[2].slice(0, 3);
    let year = Number(ruMatch[3]);
    if (year < 100) year += 2000;
    if (monthPrefix in ruMonths) {
      const d = new Date(year, ruMonths[monthPrefix], day);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function pluralizeRu(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n) % 100;
  const mod10 = abs % 10;
  if (abs > 10 && abs < 20) return `${n} ${many}`;
  if (mod10 > 1 && mod10 < 5) return `${n} ${few}`;
  if (mod10 === 1) return `${n} ${one}`;
  return `${n} ${many}`;
}

export function calculateAuthorTenure(registeredAt?: string, now = new Date()): string | undefined {
  const regDate = parseFlexibleDate(registeredAt);
  if (!regDate) return undefined;
  if (regDate.getTime() > now.getTime()) return 'меньше месяца';

  let years = now.getFullYear() - regDate.getFullYear();
  let months = now.getMonth() - regDate.getMonth();
  let days = now.getDate() - regDate.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthDays = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    days += prevMonthDays;
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const parts: string[] = [];
  if (years > 0) parts.push(pluralizeRu(years, 'год', 'года', 'лет'));
  if (months > 0) parts.push(pluralizeRu(months, 'месяц', 'месяца', 'месяцев'));
  if (years === 0 && months === 0) {
    parts.push(pluralizeRu(Math.max(1, days), 'день', 'дня', 'дней'));
  }

  return parts.join(' ');
}

export const CATEGORY_LABELS: Record<ContentCategory, string> = {
  movies: 'Фильмы',
  series: 'Сериалы',
  anime: 'Аниме',
  games: 'Игры',
  music: 'Музыка',
  software: 'Софт',
  books: 'Книги / Манга',
  other: 'Другое',
};
