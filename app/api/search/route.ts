import { NextRequest, NextResponse } from 'next/server';
import {
  calculateAuthorTenure,
  classifyTorrent,
  extractFileFormats,
  extractYear,
  parseSizeToBytes,
} from '@/lib/classifier';
import { MirrorStatus, SearchResponse, TorrentItem } from '@/lib/types';

const DEFAULT_MIRRORS = [
  'https://tor-ap-il.vercel.app',
  'https://torapi.vercel.app',
  'https://toruapi.vercel.app',
  'https://rutorapi.vercel.app',
];

function getMirrors(): string[] {
  const custom = process.env.TORAPI_CUSTOM_URL?.trim();
  const envMirrors = process.env.TORAPI_MIRRORS?.trim();
  const extraApis = process.env.EXTRA_TORRENT_APIS?.trim();

  const list: string[] = [];
  if (custom) {
    list.push(custom.replace(/\/+$/, ''));
  }

  if (envMirrors) {
    for (const item of envMirrors.split(',')) {
      const cleaned = item.trim().replace(/\/+$/, '');
      if (cleaned && !list.includes(cleaned)) {
        list.push(cleaned);
      }
    }
  }

  if (list.length === 0) {
    list.push(...DEFAULT_MIRRORS);
  }

  if (extraApis) {
    for (const item of extraApis.split(',')) {
      const cleaned = item.trim().replace(/\/+$/, '');
      if (cleaned && !list.includes(cleaned)) {
        list.push(cleaned);
      }
    }
  }

  return list;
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

function normalizeItem(
  raw: Record<string, unknown>,
  trackerFallback: string,
  index: number
): TorrentItem {
  const title =
    firstString(raw, ['Name', 'title', 'name', 'Title']) ?? 'Без названия';
  const rawCategory = firstString(raw, ['Category', 'category', 'Section', 'section']) ?? '';
  const id =
    firstString(raw, ['Id', 'id', 'TopicId', 'topic_id']) ??
    `${trackerFallback}-${index}-${title.slice(0, 16)}`;

  const size = firstString(raw, ['Size', 'size']) ?? '—';
  const publishedAt = firstString(raw, [
    'Date',
    'date',
    'Published',
    'published',
    'Created',
    'created',
    'Registered',
    'registered',
  ]);
  const updatedAt = firstString(raw, [
    'Updated',
    'updated',
    'LastUpdate',
    'last_update',
    'Modified',
    'modified',
    'Edited',
    'edited',
  ]);

  const author = firstString(raw, ['Author', 'author', 'User', 'user', 'Uploader', 'uploader']);
  const authorRegisteredAt = firstString(raw, [
    'AuthorRegistered',
    'author_registered',
    'UserRegistered',
    'user_registered',
    'RegDate',
    'reg_date',
    'AuthorRegDate',
  ]);

  return {
    id,
    title,
    category: classifyTorrent(title, rawCategory),
    rawCategory: rawCategory || undefined,
    size,
    sizeBytes: parseSizeToBytes(size),
    year: extractYear(title, publishedAt),
    seeds: Number(raw.Seeds ?? raw.seeds ?? raw.seeders ?? 0) || 0,
    leeches: Number(raw.Leeches ?? raw.leeches ?? raw.leechers ?? 0) || 0,
    publishedAt,
    updatedAt,
    fileFormats: extractFileFormats(title),
    author,
    authorRegisteredAt,
    authorTenure: calculateAuthorTenure(authorRegisteredAt),
    tracker: firstString(raw, ['Tracker', 'tracker']) ?? trackerFallback,
    url: firstString(raw, ['Url', 'url', 'Link', 'link', 'TopicUrl', 'topic_url']),
    magnet: firstString(raw, ['Magnet', 'magnet', 'MagnetLink', 'magnet_link']),
  };
}

function extractItems(payload: unknown, mirror: string): TorrentItem[] {
  const trackerName = mirror.includes('rutor') ? 'Rutor' : 'RuTracker';

  if (Array.isArray(payload)) {
    return payload.map((entry, idx) =>
      normalizeItem((entry as Record<string, unknown>) || {}, trackerName, idx)
    );
  }

  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    const candidates = [
      obj.results,
      obj.items,
      obj.data,
      obj.torrents,
      obj.RuTracker,
      obj.Rutor,
    ];

    for (const candidate of candidates) {
      if (Array.isArray(candidate)) {
        return candidate.map((entry, idx) =>
          normalizeItem((entry as Record<string, unknown>) || {}, trackerName, idx)
        );
      }
    }

    const merged: TorrentItem[] = [];
    for (const [key, val] of Object.entries(obj)) {
      if (Array.isArray(val)) {
        val.forEach((entry, idx) => {
          merged.push(
            normalizeItem((entry as Record<string, unknown>) || {}, key, idx)
          );
        });
      }
    }
    if (merged.length > 0) {
      return merged;
    }
  }

  return [];
}

async function parseJsonSafely(
  response: Response
): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  const rawText = await response.text();
  const trimmed = rawText.trim();

  if (!trimmed) {
    return { ok: false, error: 'Пустой ответ от сервера' };
  }

  if (
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<')
  ) {
    return {
      ok: false,
      error: `Сервер вернул HTML вместо JSON (HTTP ${response.status})`,
    };
  }

  try {
    const parsed = JSON.parse(trimmed);
    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      error: `Невалидный JSON в ответе: ${trimmed.slice(0, 80)}`,
    };
  }
}

async function resolveProviders(mirror: string, timeoutMs: number): Promise<string[]> {
  try {
    const res = await fetch(`${mirror}/api/provider/list`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'RuTracker-Explorer-Pro/1.0',
      },
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    });

    if (!res.ok) return [];

    const parsed = await parseJsonSafely(res);
    if (!parsed.ok) return [];

    const data = parsed.data;
    if (Array.isArray(data)) {
      return data
        .map((p) =>
          typeof p === 'string'
            ? p
            : String((p as Record<string, unknown>)?.name ?? (p as Record<string, unknown>)?.id ?? '')
        )
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
    }

    if (data && typeof data === 'object') {
      const obj = data as Record<string, unknown>;
      const list = obj.providers ?? obj.data ?? obj.results;
      if (Array.isArray(list)) {
        return list
          .map((p) =>
            typeof p === 'string'
              ? p
              : String((p as Record<string, unknown>)?.name ?? (p as Record<string, unknown>)?.id ?? '')
          )
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
      }
    }
  } catch {
    // Игнорируем ошибку списка провайдеров
  }

  return [];
}

function buildEndpoints(
  mirror: string,
  query: string,
  provider: string,
  discoveredProviders: string[]
): string[] {
  const customTemplate = process.env.TORAPI_SEARCH_PATH_TEMPLATE?.trim();
  const encodedQuery = encodeURIComponent(query);
  const encodedProvider = encodeURIComponent(provider);

  const paths: string[] = [];

  if (customTemplate) {
    const resolved = customTemplate
      .replace('{query}', encodedQuery)
      .replace('{q}', encodedQuery)
      .replace('{provider}', encodedProvider);
    const normalizedPath = resolved.startsWith('/') ? resolved : `/${resolved}`;
    paths.push(`${mirror}${normalizedPath}`);
  }

  const targetProviders =
    provider !== 'all'
      ? [provider]
      : discoveredProviders.length > 0
      ? discoveredProviders
      : ['rutracker', 'rutor', 'nnmclub', 'nonameclub', 'all'];

  for (const prov of targetProviders) {
    paths.push(
      `${mirror}/api/search/title/${encodeURIComponent(prov)}?query=${encodedQuery}`,
      `${mirror}/api/search/${encodeURIComponent(prov)}?query=${encodedQuery}`
    );
  }

  paths.push(
    `${mirror}/search?q=${encodedQuery}`,
    `${mirror}/api/search?q=${encodedQuery}&provider=${encodedProvider}`
  );

  return Array.from(new Set(paths));
}

async function queryMirror(
  mirror: string,
  query: string,
  provider: string,
  timeoutMs: number
): Promise<{ items: TorrentItem[]; status: MirrorStatus }> {
  const started = Date.now();
  const discoveredProviders = await resolveProviders(mirror, Math.min(timeoutMs, 4000));
  const endpoints = buildEndpoints(mirror, query, provider, discoveredProviders);

  let lastStatusCode: number | undefined;
  let lastError = 'Неизвестная ошибка';
  const collected: TorrentItem[] = [];
  let anySuccess = false;

  for (const url of endpoints) {
    try {
      const response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'RuTracker-Explorer-Pro/1.0',
        },
        signal: AbortSignal.timeout(timeoutMs),
        cache: 'no-store',
      });

      lastStatusCode = response.status;

      if (!response.ok) {
        if (response.status === 402) {
          lastError =
            'HTTP 402 (Payment Required — лимит или биллинг зеркала)';
          break;
        }
        if (response.status === 404) {
          lastError = 'HTTP 404 (Эндпоинт не найден)';
          continue;
        }
        lastError = `HTTP ${response.status}`;
        continue;
      }

      const parsed = await parseJsonSafely(response);
      if (!parsed.ok) {
        lastError = parsed.error;
        continue;
      }

      const items = extractItems(parsed.data, mirror);
      anySuccess = true;
      collected.push(...items);
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  if (anySuccess) {
    return {
      items: collected,
      status: {
        mirror,
        ok: true,
        status: lastStatusCode ?? 200,
        latencyMs: Date.now() - started,
      },
    };
  }

  return {
    items: [],
    status: {
      mirror,
      ok: false,
      status: lastStatusCode,
      error: lastError,
      latencyMs: Date.now() - started,
    },
  };
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim() || '';
  const provider = req.nextUrl.searchParams.get('provider')?.trim() || 'all';

  if (!q) {
    return NextResponse.json<SearchResponse>(
      {
        query: '',
        results: [],
        mirrorsUsed: [],
        mirrorStatuses: [],
        error: 'Введите поисковый запрос',
      },
      { status: 400 }
    );
  }

  const mirrors = getMirrors();
  const timeoutMs = Number(process.env.TORAPI_TIMEOUT_MS) || 7000;

  const outcomes = await Promise.all(
    mirrors.map((mirror) => queryMirror(mirror, q, provider, timeoutMs))
  );

  const mirrorStatuses = outcomes.map((o) => o.status);
  const mirrorsUsed = outcomes
    .filter((o) => o.status.ok)
    .map((o) => o.status.mirror);

  const results: TorrentItem[] = [];
  for (const outcome of outcomes) {
    results.push(...outcome.items);
  }

  results.sort((a, b) => b.seeds - a.seeds);

  if (mirrorsUsed.length === 0) {
    const all402 = mirrorStatuses.every((s) => s.status === 402);
    return NextResponse.json<SearchResponse>(
      {
        query: q,
        results: [],
        mirrorsUsed: [],
        mirrorStatuses,
        error: all402
          ? 'Все зеркала вернули HTTP 402. Укажите рабочий URL в TORAPI_CUSTOM_URL.'
          : 'Ни одно зеркало не вернуло валидный JSON-ответ.',
      },
      { status: 502 }
    );
  }

  return NextResponse.json<SearchResponse>({
    query: q,
    results,
    mirrorsUsed,
    mirrorStatuses,
  });
}
