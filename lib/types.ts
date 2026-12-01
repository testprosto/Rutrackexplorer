export type ContentCategory =
  | 'movies'
  | 'series'
  | 'anime'
  | 'games'
  | 'music'
  | 'software'
  | 'books'
  | 'other';

export type SortField = 'seeds' | 'leeches' | 'size' | 'year' | 'date' | 'title';
export type SortOrder = 'desc' | 'asc';

export interface TorrentFileEntry {
  name: string;
  size: string;
  extension?: string;
}

export interface AvailabilityInfo {
  status: 'available' | 'low_seeds' | 'dead' | 'unreachable' | 'unknown';
  label: string;
  httpStatus?: number;
  pageAccessible?: boolean;
  hasMagnet: boolean;
  seeds: number;
  checkedAt: string;
}

export interface TorrentItem {
  id: string;
  title: string;
  category: ContentCategory;
  rawCategory?: string;
  size: string;
  sizeBytes: number;
  year?: number;
  seeds: number;
  leeches: number;
  publishedAt?: string;
  updatedAt?: string;
  fileFormats: string[];
  author?: string;
  authorRegisteredAt?: string;
  authorTenure?: string;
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
  pageUrl?: string;
  size?: string;
  seeds?: number;
  leeches?: number;
  publishedAt?: string;
  updatedAt?: string;
  fileFormats: string[];
  files: TorrentFileEntry[];
  author?: string;
  authorRegisteredAt?: string;
  authorTenure?: string;
  availability: AvailabilityInfo;
  poster?: string;
  tracker?: string;
  mirrorUsed?: string;
}
