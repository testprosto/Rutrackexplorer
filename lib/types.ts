export type Release = {
  id: string; title: string; category: string; provider: string; sizeBytes: number;
  seeders: number; leechers: number; publishedAt?: string; updatedAt?: string;
  author?: { username: string; profileUrl?: string; registeredAt?: string; uploadedCount?: number; reputation?: string };
  files?: { name: string; sizeBytes: number }[]; magnet?: string; sourceUrl?: string;
  tags: string[]; description?: string; demo?: boolean;
};
