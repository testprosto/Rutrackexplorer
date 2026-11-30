import { NextRequest, NextResponse } from 'next/server';
import type { Release } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const API = (process.env.TORAPI_BASE_URL || 'https://torapi.vercel.app').replace(/\/$/, '');
const PROVIDERS = ['rutracker', 'kinozal', 'rutor', 'nonameclub'] as const;
type Provider = typeof PROVIDERS[number];
type AnyRecord = Record<string, any>;

function first<T = any>(obj: AnyRecord, ...keys: string[]): T | undefined {
  for (const key of keys) if (obj?.[key] !== undefined && obj?.[key] !== null && obj?.[key] !== '') return obj[key] as T;
  return undefined;
}
function parseSize(value: unknown): number {
  if (typeof value === 'number') return value;
  if (!value) return 0;
  const s = String(value).replace(',', '.').trim();
  const match = s.match(/([\d.]+)\s*(байт|bytes?|б|кб|кбайт|kb|мб|мбайт|mb|гб|гбайт|gb|тб|tb)?/i);
  if (!match) return 0;
  const n = Number(match[1]);
  const unit = (match[2] || '').toLowerCase();
  const power = /тб|tb/.test(unit) ? 4 : /гб|gb/.test(unit) ? 3 : /мб|mb/.test(unit) ? 2 : /кб|kb/.test(unit) ? 1 : 0;
  return Number.isFinite(n) ? n * 1024 ** power : 0;
}
function normalize(row: AnyRecord, provider: Provider): Release {
  const id = String(first(row, 'Id', 'id', 'TopicId', 'topicId') ?? `${provider}-${Math.random().toString(36).slice(2)}`);
  const title = String(first(row, 'Name', 'name', 'Title', 'title') ?? 'Без названия');
  const sourceUrl = first<string>(row, 'Url', 'url', 'link', 'Link');
  const sizeText = first(row, 'Size', 'size', 'SizeBytes', 'sizeBytes');
  const seeders = Number(first(row, 'Seeds', 'seeds', 'seeders') ?? 0) || 0;
  const leechers = Number(first(row, 'Peers', 'peers', 'leechers') ?? 0) || 0;
  const category = String(first(row, 'Category', 'category', 'categoryLable', 'categoryLabel') ?? 'Без категории');
  const authorName = first<string>(row, 'Author', 'author', 'creator', 'username');
  const tags = [category].filter(Boolean);
  const magnet = first<string>(row, 'Magnet', 'magnet', 'magnetLink');
  return {
    id: `${provider}:${id}`, title, category, provider: provider.toUpperCase(),
    sizeBytes: parseSize(sizeText), seeders, leechers,
    publishedAt: first<string>(row, 'Date', 'date', 'pubDate', 'updated', 'Checked'),
    updatedAt: first<string>(row, 'Checked', 'updated', 'date'),
    author: authorName ? { username: authorName } : undefined,
    files: [], magnet, sourceUrl: sourceUrl ? String(sourceUrl) : undefined,
    tags, description: first<string>(row, 'Description', 'description'),
  };
}

async function searchProvider(provider: Provider, query: string, page: string, category?: string) {
  const url = new URL(`${API}/api/search/title/${provider}`);
  url.searchParams.set('query', query);
  url.searchParams.set('page', page);
  if (category && category !== '0') url.searchParams.set('category', category);
  const response = await fetch(url, {
    headers: { accept: 'application/json', 'user-agent': 'RuTracker-Explorer-PRO/1.0' },
    cache: 'no-store', signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error(`${provider}: HTTP ${response.status}`);
  const payload: unknown = await response.json();
  const rows = Array.isArray(payload) ? payload : [];
  return rows.filter((x): x is AnyRecord => !!x && typeof x === 'object').map(row => normalize(row, provider));
}

export async function GET(req: NextRequest) {
  const query = (req.nextUrl.searchParams.get('q') || '').trim();
  const providerParam = (req.nextUrl.searchParams.get('provider') || 'all').toLowerCase();
  const page = req.nextUrl.searchParams.get('page') || '0';
  const category = req.nextUrl.searchParams.get('sourceCategory') || '0';
  if (query.length < 2) return NextResponse.json({ items: [], demo: false, message: 'Введите минимум 2 символа.' });

  const providers: Provider[] = providerParam === 'all' ? [...PROVIDERS] : PROVIDERS.filter(p => p === providerParam);
  if (!providers.length) return NextResponse.json({ items: [], demo: false, error: 'Неизвестный источник.' }, { status: 400 });

  const settled = await Promise.allSettled(providers.map(p => searchProvider(p, query, page, category)));
  const items: Release[] = [];
  const errors: string[] = [];
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') items.push(...result.value);
    else errors.push(`${providers[i]}: ${result.reason instanceof Error ? result.reason.message : 'ошибка источника'}`);
  });
  const unique = Array.from(new Map(items.map(item => [item.id, item])).values());
  if (!unique.length && errors.length) {
    return NextResponse.json({ items: [], demo: false, error: `Не удалось получить реальные результаты. ${errors.join(' | ')}`, source: API }, { status: 502 });
  }
  return NextResponse.json({
    items: unique, demo: false, source: API,
    message: `Получено реальных результатов: ${unique.length}${errors.length ? `. Недоступные источники: ${errors.join('; ')}` : ''}`,
    providerErrors: errors,
  });
}
