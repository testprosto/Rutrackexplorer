export type ContentCategory =
  | 'movies'
  | 'series'
  | 'anime'
  | 'games'
  | 'music'
  | 'software'
  | 'books'
  | 'other';

export interface TorrentItem {
  id: string;
  title: string;
  category: ContentCategory;
  rawCategory?: string;
  size: string;
  seeds: number;
  leeches: number;
  date?: string;
  author?: string;
  tracker: string;
  url?: string;
  magnet?: string;
}

export interface MirrorStatus {
  mirror: string;
  ok: boolean;
  status?: number;
  error?: string;
  latencyMs: number;
}

export interface SearchResponse {
  query: string;
  results: TorrentItem[];
  mirrorsUsed: string[];
  mirrorStatuses: MirrorStatus[];
  error?: string;
}

export interface TorrentDetails {
  id: string;
  title: string;
  description?: string;
  magnet?: string;
  torrentUrl?: string;
  size?: string;
  seeds?: number;
  leeches?: number;
  files?: Array<{ name: string; size?: string }>;
  poster?: string;
  tracker?: string;
  mirrorUsed?: string;
}
