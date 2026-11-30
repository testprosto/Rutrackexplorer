import { ContentCategory } from './types';

export function classifyTorrent(title: string, rawCategory = ''): ContentCategory {
  const text = `${rawCategory} ${title}`.toLowerCase();

  if (/(аниме|anime|онгоинг|sub|dub|anilibria|shiza|studioband)/.test(text)) {
    return 'anime';
  }
  if (/(сериал|series|season|s0\d|e0\d|сезон|серии|эпизод)/.test(text)) {
    return 'series';
  }
  if (
    /(фильм|кино|movie|bdrip|web-dl|webrip|hdr|1080p|2160p|4k|дубляж|uhd)/.test(text) &&
    !/(игр|game|repack|crack)/.test(text)
  ) {
    return 'movies';
  }
  if (
    /(игр|game|repack|fitgirl|dodi|xatab|gog|steam|crack|таблетка|update|dlc|ps4|ps5|switch)/.test(
      text
    )
  ) {
    return 'games';
  }
  if (/(flac|mp3|lossless|ал[ьь]бом|discography|дискография|ost|soundtrack|музык)/.test(text)) {
    return 'music';
  }
  if (
    /(windows|linux|macos|adobe|portable|soft|программ|утилит|office|photoshop|x64|x86)/.test(
      text
    )
  ) {
    return 'software';
  }
  if (/(книг|book|fb2|epub|pdf|audiobook|аудиокниг|журнал|комикс|манга|manga)/.test(text)) {
    return 'books';
  }

  return 'other';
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
