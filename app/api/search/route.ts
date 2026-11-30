import { NextRequest, NextResponse } from 'next/server';
import type { Release } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const BASES = (process.env.TORAPI_BASE_URL
  ? [process.env.TORAPI_BASE_URL.replace(/\/$/, '')]
  : ['https://torapi.vercel.app', 'https://toruapi.vercel.app', 'https://rutorapi.vercel.app']);
const PROVIDERS = ['rutracker', 'kinozal', 'rutor', 'nonameclub'] as const;
type Provider = typeof PROVIDERS[number];
type Row = Record<string, unknown>;

function value(row: Row, ...keys: string[]): unknown {
  for (const key of keys) { const v = row[key]; if (v !== undefined && v !== null && v !== '') return v; }
  return undefined;
}
function num(v: unknown): number { const n = Number(String(v ?? '').replace(/[^\d.,-]/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; }
function sizeBytes(v: unknown): number {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim().replace(',', '.');
  const m = s.match(/([\d.]+)\s*(байт|bytes?|б|кб|кбайт|kb|мб|мбайт|mb|гб|гбайт|gb|тб|tb)?/i);
  if (!m) return 0;
  const unit = (m[2] || '').toLowerCase();
  const p = /тб|tb/.test(unit) ? 4 : /гб|gb/.test(unit) ? 3 : /мб|mb/.test(unit) ? 2 : /кб|kb/.test(unit) ? 1 : 0;
  return num(m[1]) * 1024 ** p;
}
function normalize(row: Row, provider: Provider): Release {
  const id = String(value(row, 'Id', 'id') ?? `${provider}-${Math.random().toString(36).slice(2)}`);
  const title = String(value(row, 'Name', 'Title', 'title') ?? 'Без названия');
  const category = String(value(row, 'Category', 'category', 'categoryLable') ?? 'Без категории');
  const magnet = value(row, 'Magnet', 'magnet');
  const sourceUrl = value(row, 'Url', 'url', 'link', 'Link');
  const author = value(row, 'Author', 'author', 'creator');
  return {
    id: `${provider}:${id}`, title, category, provider: provider.toUpperCase(),
    sizeBytes: sizeBytes(value(row, 'Size', 'size')), seeders: num(value(row, 'Seeds', 'seeds')),
    leechers: num(value(row, 'Peers', 'peers')), publishedAt: String(value(row, 'Date', 'date', 'Time', 'pubDate', 'updated') ?? ''),
    updatedAt: String(value(row, 'Checked', 'Update_Date', 'updated') ?? ''),
    author: author ? { username: String(author) } : undefined,
    magnet: magnet ? String(magnet) : undefined, sourceUrl: sourceUrl ? String(sourceUrl) : undefined,
    tags: [category], files: [], description: String(value(row, 'Description', 'description') ?? '') || undefined,
  };
}
async function request(base: string, path: string, params: Record<string, string>) {
  const url = new URL(base + path);
  Object.entries(params).forEach(([k, v]) => { if (v !== '') url.searchParams.set(k, v); });
  const res = await fetch(url, { headers: { accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
async function searchAt(base: string, query: string, page: string, year: string, format: string) {
  const data = await request(base, '/api/search/title/all', { query, page, year, format });
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Неожиданный формат ответа /api/search/title/all');
  const result: Release[] = [];
  const keys: Record<Provider, string> = { rutracker: 'RuTracker', kinozal: 'Kinozal', rutor: 'RuTor', nonameclub: 'NoNameClub' };
  for (const provider of PROVIDERS) {
    const rows = (data as Record<string, unknown>)[keys[provider]];
    if (Array.isArray(rows)) result.push(...rows.filter(x => x && typeof x === 'object').map(x => normalize(x as Row, provider)));
  }
  return result;
}
export async function GET(req: NextRequest) {
  const query = (req.nextUrl.searchParams.get('q') || '').trim();
  if (query.length < 2) return NextResponse.json({ items: [], demo: false, message: 'Введите минимум 2 символа.' });
  const page = req.nextUrl.searchParams.get('page') || '0';
  const year = req.nextUrl.searchParams.get('year') || '0';
  const format = req.nextUrl.searchParams.get('format') || '0';
  const errors: string[] = [];
  for (const base of BASES) {
    try {
      const items = await searchAt(base, query, page, year, format);
      return NextResponse.json({ items, demo: false, source: base, message: `Получено реальных результатов: ${items.length}` });
    } catch (e) {
      errors.push(`${base}: ${e instanceof Error ? e.message : 'ошибка запроса'}`);
    }
  }
  return NextResponse.json({ items: [], demo: false, error: `TorAPI не вернул результаты. ${errors.join(' | ')}` }, { status: 502 });
}
