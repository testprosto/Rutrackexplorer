import { NextRequest, NextResponse } from 'next/server';
import type { Release } from '@/lib/types';

const demo: Release[] = [
  { id:'demo-1001', title:'Example Game — Portable Edition', category:'PC / Игры', provider:'RuTracker (пример)', sizeBytes: 4.8*1024**3, seeders:128, leechers:14, publishedAt:'2025-10-12', updatedAt:'2025-10-14', author:{username:'DemoUploader',registeredAt:'2016-04-03',uploadedCount:245,reputation:'Не подключено'}, files:[{name:'Game/Launcher.exe',sizeBytes:24*1024**2},{name:'Game/Data.pak',sizeBytes:4.7*1024**3}], tags:['Portable','Русский','PC'], description:'Демонстрационная запись. Реальные данные появятся после подключения API.', demo:true },
  { id:'demo-1002', title:'Classic Console Collection — ROM Set', category:'Эмуляторы / Игры', provider:'RuTracker (пример)', sizeBytes: 12.2*1024**3, seeders:76, leechers:9, publishedAt:'2024-08-21', author:{username:'RetroArchive',registeredAt:'2012-01-18',uploadedCount:891}, files:[{name:'ROMs/collection.zip',sizeBytes:12.2*1024**3}], tags:['Эмулятор / ROM','Nintendo','Retro'], demo:true },
  { id:'demo-1003', title:'Adventure Game — RePack', category:'PC / Игры', provider:'RuTracker (пример)', sizeBytes: 8.1*1024**3, seeders:43, leechers:22, publishedAt:'2026-02-05', author:{username:'GameReleaser',registeredAt:'2019-06-11',uploadedCount:73}, tags:['RePack','Crack','Русский'], demo:true },
];

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || '').trim();
  if (q.length < 2) return NextResponse.json({ items: [], demo: !process.env.TORAPI_BASE_URL, message: 'Введите минимум 2 символа.' });

  // Live adapter is intentionally not guessing TorAPI endpoints or response schemas.
  // Fill in the current documented paths in .env after checking the upstream Swagger spec.
  if (process.env.TORAPI_BASE_URL && process.env.TORAPI_SEARCH_PATH) {
    try {
      const url = new URL(process.env.TORAPI_SEARCH_PATH, process.env.TORAPI_BASE_URL);
      url.searchParams.set('q', q);
      const upstream = await fetch(url, { headers: { accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(12000) });
      if (!upstream.ok) return NextResponse.json({ items: [], demo: false, error: `Источник ответил HTTP ${upstream.status}. Проверьте путь API и параметры в документации.` }, { status: 502 });
      const payload = await upstream.json();
      // The API's schema differs by version; preserve raw results until a matching mapper is configured.
      const items = Array.isArray(payload) ? payload : (payload.items || payload.data || payload.results || []);
      return NextResponse.json({ items, demo: false, raw: true, message: 'Получен ответ источника. Для карточек проверьте соответствие полей адаптеру.' });
    } catch (error) {
      return NextResponse.json({ items: [], demo: false, error: error instanceof Error ? error.message : 'Ошибка подключения к источнику.' }, { status: 502 });
    }
  }

  const needle = q.toLowerCase();
  const items = demo.filter(x => `${x.title} ${x.category} ${x.tags.join(' ')}`.toLowerCase().includes(needle));
  return NextResponse.json({ items, demo: true, message: 'Демонстрационные данные. Для реального поиска настройте TorAPI.' });
}
