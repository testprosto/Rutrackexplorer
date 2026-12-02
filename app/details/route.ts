import { NextRequest, NextResponse } from 'next/server';
import {
  calculateAuthorTenure,
  extractFileFormats,
  formatBytes,
} from '@/lib/classifier';
import {
  AvailabilityInfo,
  TorrentDetails,
  TorrentFileEntry,
} from '@/lib/types';

const DEFAULT_MIRRORS = [
  'https://tor-ap-il.vercel.app',
  'https://torapi.vercel.app',
  'https://toruapi.vercel.app',
  'https://rutorapi.vercel.app',
];

function getMirrors(): string[] {
  const custom = process.env.TORAPI_CUSTOM_URL?.trim();
  const envMirrors = process.env.TORAPI_MIRRORS?.trim();
  const list: string[] = [];

  if (custom) list.push(custom.replace(/\/+$/, ''));
  if (envMirrors) {
    for (const item of envMirrors.split(',')) {
      const cleaned = item.trim().replace(/\/+$/, '');
      if (cleaned && !list.includes(cleaned)) list.push(cleaned);
    }
  }

  return list.length > 0 ? list : DEFAULT_MIRRORS;
}

function expandTrackerSlugs(trackerRaw: string): string[] {
  const lower = trackerRaw.toLowerCase().trim();
  const slugs = new Set<string>([lower || 'rutracker']);
  if (lower.includes('noname') || lower.includes('nnm')) {
    slugs.add('nonameclub');
    slugs.add('nnmclub');
  }
  if (lower.includes('rutracker')) {
    slugs.add('rutracker');
  }
  if (lower.includes('rutor')) {
    slugs.add('rutor');
  }
  return Array.from(slugs);
}

function firstString(raw: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const val = raw[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return undefined;
}

function normalizeFiles(rawFiles: unknown): TorrentFileEntry[] {
  if (!Array.isArray(rawFiles)) return [];

  return rawFiles
    .map((entry): TorrentFileEntry | null => {
      if (typeof entry === 'string') {
        const name = entry.trim();
        if (!name) return null;
        const extMatch = name.match(/\.([a-z0-9]{2,6})$/i);
        return {
          name,
          size: '—',
          extension: extMatch ? extMatch[1].toUpperCase() : undefined,
        };
      }

      if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        const name =
          firstString(obj, ['name', 'Name', 'path', 'Path', 'file', 'File', 'filename']) ??
          'Без имени';
        let sizeStr = firstString(obj, ['size', 'Size', 'length', 'Length']);
        if (sizeStr && /^\d+$/.test(sizeStr)) {
          sizeStr = formatBytes(Number(sizeStr));
        }
        const extMatch = name.match(/\.([a-z0-9]{2,6})$/i);
        return {
          name,
          size: sizeStr ?? '—',
          extension: extMatch ? extMatch[1].toUpperCase() : undefined,
        };
      }

      return null;
    })
    .filter((f): f is TorrentFileEntry => f !== null);
}

function extractAuthorInfoFromDescription(description?: string): {
  author?: string;
  registeredAt?: string;
  updatedAt?: string;
} {
  if (!description) return {};

  const regMatch = description.match(
    /(?:стаж|регистрац[ияи]|зарегистрирован|registered)[^\d\n]{0,20}(\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}\s+[а-яё]{3,}\s+\d{2,4})/i
  );
  const updMatch = description.match(
    /(?:обновлен[оа]?|последнее обновление|updated)[^\d\n]{0,20}(\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}\s+[а-яё]{3,}\s+\d{2,4})/i
  );

  return {
    registeredAt: regMatch ? regMatch[1] : undefined,
    updatedAt: updMatch ? updMatch[1] : undefined,
  };
}

async function checkAvailability(
  pageUrl: string | undefined,
  magnet: string | undefined,
  seeds: number,
  timeoutMs: number
): Promise<AvailabilityInfo> {
  const checkedAt = new Date().toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  let pageAccessible: boolean | undefined;
  let httpStatus: number | undefined;

  if (pageUrl && /^https?:\/\//i.test(pageUrl)) {
    try {
      const res = await fetch(pageUrl, {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; RuTracker-Explorer-Pro/1.0)',
        },
        signal: AbortSignal.timeout(Math.min(timeoutMs, 4500)),
        cache: 'no-store',
      });
      httpStatus = res.status;
      pageAccessible = res.ok;
    } catch {
      pageAccessible = false;
    }
  }

  const hasMagnet = Boolean(magnet && magnet.startsWith('magnet:'));

  if (pageAccessible === false && !hasMagnet && seeds === 0) {
    return {
      status: 'unreachable',
      label: 'Страница недоступна / раздача не найдена',
      httpStatus,
      pageAccessible,
      hasMagnet,
      seeds,
      checkedAt,
    };
  }

  if (seeds >= 3) {
    return {
      status: 'available',
      label: `Доступна (${seeds} сидов${pageAccessible === false ? ', страница заблокирована' : ''})`,
      httpStatus,
      pageAccessible,
      hasMagnet,
      seeds,
      checkedAt,
    };
  }

  if (seeds > 0 || hasMagnet) {
    return {
      status: 'low_seeds',
      label:
        seeds > 0
          ? `Мало сидов (${seeds}), скачивание возможно`
          : '0 сидов, но есть Magnet-ссылка',
      httpStatus,
      pageAccessible,
      hasMagnet,
      seeds,
      checkedAt,
    };
  }

  return {
    status: 'dead',
    label: 'Нет активных сидов (0)',
    httpStatus,
    pageAccessible,
    hasMagnet,
    seeds,
    checkedAt,
  };
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id')?.trim();
  const tracker = (req.nextUrl.searchParams.get('tracker')?.trim() || 'rutracker').toLowerCase();
  const fallbackTitle = req.nextUrl.searchParams.get('title')?.trim();
  const fallbackUrl = req.nextUrl.searchParams.get('url')?.trim();
  const fallbackMagnet = req.nextUrl.searchParams.get('magnet')?.trim();
  const fallbackSize = req.nextUrl.searchParams.get('size')?.trim();
  const fallbackSeeds = Number(req.nextUrl.searchParams.get('seeds') || 0) || 0;
  const fallbackLeeches = Number(req.nextUrl.searchParams.get('leeches') || 0) || 0;
  const fallbackPublished = req.nextUrl.searchParams.get('publishedAt')?.trim();
  const fallbackUpdated = req.nextUrl.searchParams.get('updatedAt')?.trim();
  const fallbackAuthor = req.nextUrl.searchParams.get('author')?.trim();
  const fallbackAuthorReg = req.nextUrl.searchParams.get('authorRegisteredAt')?.trim();

  if (!id) {
    return NextResponse.json({ error: 'Не передан параметр id' }, { status: 400 });
  }

  const mirrors = getMirrors();
  const timeoutMs = Number(process.env.TORAPI_TIMEOUT_MS) || 7000;
  const errors: string[] = [];
  const trackerSlugs = expandTrackerSlugs(tracker);

  for (const mirror of mirrors) {
    const candidateUrls: string[] = [];
    for (const slug of trackerSlugs) {
      candidateUrls.push(
        `${mirror}/api/search/id/${encodeURIComponent(slug)}?query=${encodeURIComponent(id)}`,
        `${mirror}/api/details/${encodeURIComponent(slug)}?query=${encodeURIComponent(id)}`
      );
    }
    candidateUrls.push(
      `${mirror}/details?id=${encodeURIComponent(id)}&tracker=${encodeURIComponent(tracker)}`
    );

    for (const url of candidateUrls) {
      try {
        const res = await fetch(url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(timeoutMs),
          cache: 'no-store',
        });

        if (!res.ok) {
          errors.push(`${mirror}: HTTP ${res.status}`);
          if (res.status === 402) break;
          continue;
        }

        const rawText = await res.text();
        const trimmed = rawText.trim();
        if (!trimmed || trimmed.startsWith('<')) {
          errors.push(`${mirror}: вернул HTML вместо JSON`);
          continue;
        }

        const raw = JSON.parse(trimmed);
        const item = Array.isArray(raw) ? raw[0] : raw?.data || raw;

        if (!item || typeof item !== 'object') {
          errors.push(`${mirror}: пустой ответ`);
          continue;
        }

        const obj = item as Record<string, unknown>;
        const title =
          firstString(obj, ['Name', 'title', 'name', 'Title']) ??
          fallbackTitle ??
          'Без названия';
        const description = firstString(obj, [
          'Description',
          'description',
          'Text',
          'text',
          'Body',
          'body',
        ]);
        const extractedFromDesc = extractAuthorInfoFromDescription(description);

        const files = normalizeFiles(
          obj.Files ?? obj.files ?? obj.FileList ?? obj.file_list
        );
        const fileFormats = extractFileFormats(title, files);

        const magnet =
          firstString(obj, ['Magnet', 'magnet', 'MagnetLink', 'magnet_link']) ??
          fallbackMagnet;
        const pageUrl =
          firstString(obj, ['Url', 'url', 'Link', 'link', 'TopicUrl', 'topic_url']) ??
          fallbackUrl;

        const seeds =
          Number(obj.Seeds ?? obj.seeds ?? obj.seeders ?? fallbackSeeds) || 0;
        const leeches =
          Number(obj.Leeches ?? obj.leeches ?? obj.leechers ?? fallbackLeeches) || 0;

        const publishedAt =
          firstString(obj, ['Date', 'date', 'Published', 'published', 'Created', 'created']) ??
          fallbackPublished;
        const updatedAt =
          firstString(obj, [
            'Updated',
            'updated',
            'LastUpdate',
            'last_update',
            'Modified',
            'modified',
          ]) ??
          extractedFromDesc.updatedAt ??
          fallbackUpdated;

        const author =
          firstString(obj, ['Author', 'author', 'User', 'user', 'Uploader', 'uploader']) ??
          fallbackAuthor;
        const authorRegisteredAt =
          firstString(obj, [
            'AuthorRegistered',
            'author_registered',
            'UserRegistered',
            'user_registered',
            'RegDate',
            'reg_date',
          ]) ??
          extractedFromDesc.registeredAt ??
          fallbackAuthorReg;

        const availability = await checkAvailability(
          pageUrl,
          magnet,
          seeds,
          timeoutMs
        );

        const details: TorrentDetails = {
          id,
          title,
          description,
          magnet,
          torrentUrl: firstString(obj, ['Torrent', 'torrentUrl', 'torrent_url']),
          pageUrl,
          size: firstString(obj, ['Size', 'size']) ?? fallbackSize,
          seeds,
          leeches,
          publishedAt,
          updatedAt,
          fileFormats,
          files,
          author,
          authorRegisteredAt,
          authorTenure: calculateAuthorTenure(authorRegisteredAt),
          availability,
          poster: firstString(obj, ['Poster', 'poster', 'Image', 'image']),
          tracker,
          mirrorUsed: mirror,
        };

        return NextResponse.json(details);
      } catch (err) {
        errors.push(`${mirror}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  if (fallbackTitle) {
    const availability = await checkAvailability(
      fallbackUrl,
      fallbackMagnet,
      fallbackSeeds,
      timeoutMs
    );

    const fallbackDetails: TorrentDetails = {
      id,
      title: fallbackTitle,
      magnet: fallbackMagnet,
      pageUrl: fallbackUrl,
      size: fallbackSize,
      seeds: fallbackSeeds,
      leeches: fallbackLeeches,
      publishedAt: fallbackPublished,
      updatedAt: fallbackUpdated,
      fileFormats: extractFileFormats(fallbackTitle),
      files: [],
      author: fallbackAuthor,
      authorRegisteredAt: fallbackAuthorReg,
      authorTenure: calculateAuthorTenure(fallbackAuthorReg),
      availability,
      tracker,
    };

    return NextResponse.json(fallbackDetails);
  }

  return NextResponse.json(
    {
      error: 'Не удалось получить детали раздачи ни с одного зеркала',
      details: errors,
    },
    { status: 502 }
  );
}
