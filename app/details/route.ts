import { NextRequest, NextResponse } from 'next/server';
import { TorrentDetails } from '@/lib/types';

const DEFAULT_MIRRORS = [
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

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id')?.trim();
  const tracker = (req.nextUrl.searchParams.get('tracker')?.trim() || 'rutracker').toLowerCase();

  if (!id) {
    return NextResponse.json({ error: 'Не передан параметр id' }, { status: 400 });
  }

  const mirrors = getMirrors();
  const timeoutMs = Number(process.env.TORAPI_TIMEOUT_MS) || 8000;
  const errors: string[] = [];

  for (const mirror of mirrors) {
    const candidateUrls = [
      `${mirror}/api/search/id/${encodeURIComponent(tracker)}?query=${encodeURIComponent(id)}`,
      `${mirror}/details?id=${encodeURIComponent(id)}&tracker=${encodeURIComponent(tracker)}`,
    ];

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

        const raw = await res.json();
        const item = Array.isArray(raw) ? raw[0] : raw?.data || raw;

        if (!item || typeof item !== 'object') {
          errors.push(`${mirror}: пустой ответ`);
          continue;
        }

        const details: TorrentDetails = {
          id,
          title: String(item.Name ?? item.title ?? 'Без названия'),
          description: item.Description ? String(item.Description) : item.description ? String(item.description) : undefined,
          magnet: item.Magnet ? String(item.Magnet) : item.magnet ? String(item.magnet) : undefined,
          torrentUrl: item.Torrent ? String(item.Torrent) : item.torrentUrl ? String(item.torrentUrl) : undefined,
          size: item.Size ? String(item.Size) : item.size ? String(item.size) : undefined,
          seeds: Number(item.Seeds ?? item.seeds ?? 0) || 0,
          leeches: Number(item.Leeches ?? item.leeches ?? 0) || 0,
          files: Array.isArray(item.Files) ? item.Files : Array.isArray(item.files) ? item.files : undefined,
          poster: item.Poster ? String(item.Poster) : item.poster ? String(item.poster) : undefined,
          tracker,
          mirrorUsed: mirror,
        };

        return NextResponse.json(details);
      } catch (err) {
        errors.push(`${mirror}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  return NextResponse.json(
    {
      error: 'Не удалось получить детали раздачи ни с одного зеркала',
      details: errors,
    },
    { status: 502 }
  );
}
