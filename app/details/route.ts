import { NextRequest, NextResponse } from 'next/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const BASES = (process.env.TORAPI_BASE_URL ? [process.env.TORAPI_BASE_URL.replace(/\/$/, '')] : ['https://torapi.vercel.app','https://toruapi.vercel.app','https://rutorapi.vercel.app']);
const providers = ['rutracker','kinozal','rutor','nonameclub'];
export async function GET(req: NextRequest) {
  const provider = (req.nextUrl.searchParams.get('provider') || '').toLowerCase();
  const id = (req.nextUrl.searchParams.get('id') || '').trim();
  if (!providers.includes(provider) || !/^\d+$/.test(id)) return NextResponse.json({ error: 'Неверный источник или ID раздачи.' }, { status: 400 });
  const errors: string[] = [];
  for (const base of BASES) {
    try {
      const url = new URL(`${base}/api/search/id/${provider}`); url.searchParams.set('query', id);
      const res = await fetch(url, { headers: { accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(25000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      const item = Array.isArray(payload) ? payload[0] : payload;
      return NextResponse.json({ item: item || null, source: base });
    } catch (e) { errors.push(`${base}: ${e instanceof Error ? e.message : 'ошибка'}`); }
  }
  return NextResponse.json({ error: errors.join(' | ') || 'Детали недоступны.' }, { status: 502 });
}
