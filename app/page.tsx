'use client';

import React, { useMemo, useState } from 'react';
import { calculateAuthorTenure, CATEGORY_LABELS } from '@/lib/classifier';
import {
  ContentCategory,
  SearchResponse,
  SortField,
  SortOrder,
  TorrentDetails,
  TorrentItem,
} from '@/lib/types';

const QUICK_PRESETS = [
  'Portable',
  'RePack',
  '1080p',
  '2160p 4K',
  'BDRip',
  'Lossless FLAC',
  'Дубляж',
  'Без рекламы',
];

export default function HomePage() {
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState('all');
  const [selectedTracker, setSelectedTracker] = useState<string>('all');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SearchResponse | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<ContentCategory | 'all'>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [advancedOpen, setAdvancedOpen] = useState(true);
  const [minSeeds, setMinSeeds] = useState<number>(0);
  const [maxSizeGb, setMaxSizeGb] = useState<string>('');
  const [yearFrom, setYearFrom] = useState<string>('');
  const [yearTo, setYearTo] = useState<string>('');
  const [formatFilter, setFormatFilter] = useState<string>('');
  const [excludeWords, setExcludeWords] = useState<string>('');
  const [onlyMagnet, setOnlyMagnet] = useState<boolean>(false);
  const [hideDuplicates, setHideDuplicates] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortField>('seeds');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  const [details, setDetails] = useState<TorrentDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [customRegDate, setCustomRegDate] = useState<string>('');

  async function runSearch(searchQuery: string, searchProvider: string) {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    setLoading(true);
    setSelectedCategory('all');
    setSelectedTracker('all');
    try {
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(trimmed)}&provider=${encodeURIComponent(
          searchProvider
        )}`
      );
      const json: SearchResponse = await res.json();
      setData(json);
    } catch (err) {
      setData({
        query: trimmed,
        results: [],
        mirrorsUsed: [],
        mirrorStatuses: [],
        error: err instanceof Error ? err.message : 'Ошибка сети при выполнении поиска',
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    await runSearch(query, provider);
  }

  function appendPreset(preset: string) {
    const nextQuery = query.trim() ? `${query.trim()} ${preset}` : preset;
    setQuery(nextQuery);
    if (nextQuery.trim()) {
      void runSearch(nextQuery, provider);
    }
  }

  function resetFilters() {
    setMinSeeds(0);
    setMaxSizeGb('');
    setYearFrom('');
    setYearTo('');
    setFormatFilter('');
    setExcludeWords('');
    setOnlyMagnet(false);
    setHideDuplicates(false);
    setSelectedTracker('all');
    setSortBy('seeds');
    setSortOrder('desc');
    setSelectedCategory('all');
  }

  const availableTrackers = useMemo(() => {
    if (!data?.results) return [];
    const set = new Set<string>();
    for (const item of data.results) {
      if (item.tracker) set.add(item.tracker);
    }
    return Array.from(set);
  }, [data]);

  const processedResults = useMemo(() => {
    if (!data?.results) return [];

    const maxBytes =
      maxSizeGb && !Number.isNaN(Number(maxSizeGb)) && Number(maxSizeGb) > 0
        ? Number(maxSizeGb) * 1024 ** 3
        : null;

    const yFrom =
      yearFrom && !Number.isNaN(Number(yearFrom)) ? Number(yearFrom) : null;
    const yTo = yearTo && !Number.isNaN(Number(yearTo)) ? Number(yearTo) : null;

    const fmtNeedle = formatFilter.trim().toUpperCase();

    const excludedTokens = excludeWords
      .split(/[,\s]+/)
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean);

    const seenKeys = new Set<string>();
    const list: TorrentItem[] = [];

    for (const item of data.results) {
      if (selectedTracker !== 'all' && item.tracker !== selectedTracker) {
        continue;
      }

      if (hideDuplicates) {
        const normTitle = item.title
          .toLowerCase()
          .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const dupKey = `${item.tracker}::${normTitle}::${item.size.toLowerCase().trim()}`;
        if (seenKeys.has(dupKey)) continue;
        seenKeys.add(dupKey);
      }

      if (minSeeds > 0 && item.seeds < minSeeds) continue;
      if (maxBytes !== null && item.sizeBytes > 0 && item.sizeBytes > maxBytes) continue;
      if (onlyMagnet && !item.magnet) continue;

      if (yFrom !== null && (!item.year || item.year < yFrom)) continue;
      if (yTo !== null && (!item.year || item.year > yTo)) continue;

      if (fmtNeedle) {
        const matchesFmt =
          item.fileFormats.some((f) => f.includes(fmtNeedle)) ||
          item.title.toUpperCase().includes(fmtNeedle);
        if (!matchesFmt) continue;
      }

      if (excludedTokens.length > 0) {
        const haystack = `${item.title} ${item.rawCategory ?? ''}`.toLowerCase();
        if (excludedTokens.some((token) => haystack.includes(token))) continue;
      }

      list.push(item);
    }

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'seeds') cmp = a.seeds - b.seeds;
      else if (sortBy === 'leeches') cmp = a.leeches - b.leeches;
      else if (sortBy === 'size') cmp = a.sizeBytes - b.sizeBytes;
      else if (sortBy === 'year') cmp = (a.year || 0) - (b.year || 0);
      else if (sortBy === 'date') {
        cmp = (a.publishedAt || '').localeCompare(b.publishedAt || '');
      } else {
        cmp = a.title.localeCompare(b.title, 'ru');
      }
      return sortOrder === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [
    data,
    selectedTracker,
    hideDuplicates,
    minSeeds,
    maxSizeGb,
    onlyMagnet,
    yearFrom,
    yearTo,
    formatFilter,
    excludeWords,
    sortBy,
    sortOrder,
  ]);

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<ContentCategory, number>> = {};
    for (const item of processedResults) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, [processedResults]);

  const visibleResults = useMemo(() => {
    if (selectedCategory === 'all') return processedResults;
    return processedResults.filter((item) => item.category === selectedCategory);
  }, [processedResults, selectedCategory]);

  async function copyText(text: string, key: string) {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  async function openDetails(item: TorrentItem) {
    setDetailsLoading(true);
    setDetailsError(null);
    setDetails(null);
    setCustomRegDate(item.authorRegisteredAt || '');

    const params = new URLSearchParams({
      id: item.id,
      tracker: item.tracker,
      title: item.title,
      size: item.size,
      seeds: String(item.seeds),
      leeches: String(item.leeches),
    });
    if (item.url) params.set('url', item.url);
    if (item.magnet) params.set('magnet', item.magnet);
    if (item.publishedAt) params.set('publishedAt', item.publishedAt);
    if (item.updatedAt) params.set('updatedAt', item.updatedAt);
    if (item.author) params.set('author', item.author);
    if (item.authorRegisteredAt) params.set('authorRegisteredAt', item.authorRegisteredAt);

    try {
      const res = await fetch(`/api/details?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setDetailsError(json.error || 'Не удалось загрузить детали');
      } else {
        setDetails(json);
        if (json.authorRegisteredAt) {
          setCustomRegDate(json.authorRegisteredAt);
        }
      }
    } catch (err) {
      setDetailsError(err instanceof Error ? err.message : 'Ошибка загрузки деталей');
    } finally {
      setDetailsLoading(false);
    }
  }

  const computedCustomTenure = useMemo(() => {
    if (!customRegDate.trim()) return undefined;
    return calculateAuthorTenure(customRegDate.trim());
  }, [customRegDate]);

  return (
    <main className="container">
      <header className="header">
        <h1 className="title">RuTracker Explorer Pro</h1>
        <p className="subtitle">
          Поиск по всем доступным трекерам и зеркалам с быстрыми тегами (Portable, RePack, 1080p, 4K и др.), проверкой доступности, списком файлов и стажем автора
        </p>
      </header>

      <form className="search-bar" onSubmit={handleSearch}>
        <input
          type="text"
          className="search-input"
          placeholder="Например: 7-Zip Portable, Photoshop RePack, GTA VI..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          className="select-provider"
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
        >
          <option value="all">Все трекеры</option>
          <option value="rutracker">RuTracker</option>
          <option value="rutor">Rutor</option>
          <option value="nonameclub">NoNameClub</option>
        </select>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => setAdvancedOpen((prev) => !prev)}
        >
          {advancedOpen ? 'Скрыть фильтры' : 'Расширенный поиск'}
        </button>
        <button type="submit" className="btn" disabled={loading}>
          {loading ? 'Поиск...' : 'Найти'}
        </button>
      </form>

      <div className="presets-row">
        <span className="presets-label">Быстрые уточнения:</span>
        {QUICK_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            className="chip"
            onClick={() => appendPreset(preset)}
          >
            + {preset}
          </button>
        ))}
      </div>

      {advancedOpen && (
        <section className="advanced-panel">
          <div className="advanced-grid">
            <label className="field">
              <span>Мин. сидов</span>
              <input
                type="number"
                min={0}
                className="field-input"
                value={minSeeds}
                onChange={(e) => setMinSeeds(Math.max(0, Number(e.target.value) || 0))}
              />
            </label>

            <label className="field">
              <span>Макс. размер (ГБ)</span>
              <input
                type="number"
                min={0}
                step="0.5"
                placeholder="Например: 25"
                className="field-input"
                value={maxSizeGb}
                onChange={(e) => setMaxSizeGb(e.target.value)}
              />
            </label>

            <label className="field">
              <span>Год от</span>
              <input
                type="number"
                min={1950}
                max={2030}
                placeholder="2000"
                className="field-input"
                value={yearFrom}
                onChange={(e) => setYearFrom(e.target.value)}
              />
            </label>

            <label className="field">
              <span>Год до</span>
              <input
                type="number"
                min={1950}
                max={2030}
                placeholder="2026"
                className="field-input"
                value={yearTo}
                onChange={(e) => setYearTo(e.target.value)}
              />
            </label>

            <label className="field">
              <span>Формат файлов</span>
              <input
                type="text"
                placeholder="MKV, FLAC, ISO, EXE..."
                className="field-input"
                value={formatFilter}
                onChange={(e) => setFormatFilter(e.target.value)}
              />
            </label>

            <label className="field field-wide">
              <span>Исключить слова (через пробел или запятую)</span>
              <input
                type="text"
                placeholder="Например: camrip, ts, экранка, 360p"
                className="field-input"
                value={excludeWords}
                onChange={(e) => setExcludeWords(e.target.value)}
              />
            </label>

            <label className="field">
              <span>Сортировка</span>
              <select
                className="field-input"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortField)}
              >
                <option value="seeds">По сидам</option>
                <option value="leeches">По пирам</option>
                <option value="size">По размеру</option>
                <option value="year">По году</option>
                <option value="date">По дате публикации</option>
                <option value="title">По названию (А–Я)</option>
              </select>
            </label>

            <label className="field">
              <span>Направление</span>
              <select
                className="field-input"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as SortOrder)}
              >
                <option value="desc">По убыванию</option>
                <option value="asc">По возрастанию</option>
              </select>
            </label>
          </div>

          <div className="advanced-footer">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={hideDuplicates}
                onChange={(e) => setHideDuplicates(e.target.checked)}
              />
              <span>Скрывать дубликаты раздач</span>
            </label>

            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={onlyMagnet}
                onChange={(e) => setOnlyMagnet(e.target.checked)}
              />
              <span>Только с Magnet-ссылкой</span>
            </label>

            <button type="button" className="btn-secondary" onClick={resetFilters}>
              Сбросить фильтры
            </button>
          </div>
        </section>
      )}

      {data && data.mirrorStatuses.length > 0 && (
        <section className="mirrors-panel">
          <div className="mirrors-title">Состояние зеркал TorAPI</div>
          <div className="mirrors-list">
            {data.mirrorStatuses.map((m) => (
              <span
                key={m.mirror}
                className={`mirror-badge ${m.ok ? 'ok' : 'fail'}`}
                title={m.error || 'OK'}
              >
                {m.mirror.replace(/^https?:\/\//, '')}:{' '}
                {m.ok ? `OK (${m.latencyMs} мс)` : m.error || `HTTP ${m.status ?? 'ERR'}`}
              </span>
            ))}
          </div>
        </section>
      )}

      {data?.error && (
        <div className="alert-error">
          <strong>Ошибка поиска:</strong> {data.error}
        </div>
      )}

      {data && processedResults.length > 0 && (
        <>
          {availableTrackers.length > 1 && (
            <div className="categories">
              <button
                type="button"
                className={`chip ${selectedTracker === 'all' ? 'active' : ''}`}
                onClick={() => setSelectedTracker('all')}
              >
                Все трекеры ({data.results.length})
              </button>
              {availableTrackers.map((tr) => {
                const count = data.results.filter((r) => r.tracker === tr).length;
                return (
                  <button
                    key={tr}
                    type="button"
                    className={`chip ${selectedTracker === tr ? 'active' : ''}`}
                    onClick={() => setSelectedTracker(tr)}
                  >
                    {tr} ({count})
                  </button>
                );
              })}
            </div>
          )}

          <div className="categories">
            <button
              type="button"
              className={`chip ${selectedCategory === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedCategory('all')}
            >
              Все ({processedResults.length})
            </button>
            {(Object.keys(CATEGORY_LABELS) as ContentCategory[]).map((cat) => {
              const count = categoryCounts[cat] || 0;
              if (count === 0) return null;
              return (
                <button
                  key={cat}
                  type="button"
                  className={`chip ${selectedCategory === cat ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {CATEGORY_LABELS[cat]} ({count})
                </button>
              );
            })}
          </div>

          <div className="results-list">
            {visibleResults.map((item, idx) => (
              <article key={`${item.tracker}-${item.id}-${idx}`} className="card">
                <div className="card-top">
                  <div className="card-title">{item.title}</div>
                  <div className="badges-row">
                    {item.fileFormats.map((fmt) => (
                      <span key={fmt} className="badge badge-format">
                        {fmt}
                      </span>
                    ))}
                    <span className="badge">{CATEGORY_LABELS[item.category]}</span>
                  </div>
                </div>

                <div className="card-meta">
                  <span>Трекер: {item.tracker}</span>
                  <span>Размер: {item.size}</span>
                  <span className="seeds">▲ Сиды: {item.seeds}</span>
                  <span className="leeches">▼ Пиры: {item.leeches}</span>
                  {item.publishedAt && <span>Опубликовано: {item.publishedAt}</span>}
                  {item.updatedAt && <span>Обновлено: {item.updatedAt}</span>}
                  {item.author && (
                    <span>
                      Автор: {item.author}
                      {item.authorTenure ? ` (стаж: ${item.authorTenure})` : ''}
                    </span>
                  )}
                </div>

                <div className="card-actions">
                  {item.magnet && (
                    <>
                      <a href={item.magnet} className="btn-secondary">
                        Magnet
                      </a>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => copyText(item.magnet!, `magnet-${item.id}-${idx}`)}
                      >
                        {copiedKey === `magnet-${item.id}-${idx}`
                          ? 'Magnet скопирован!'
                          : 'Копировать Magnet'}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => openDetails(item)}
                  >
                    Файлы, доступность и детали
                  </button>
                  {item.url && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary"
                    >
                      Оригинальная раздача ↗
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {data && !data.error && visibleResults.length === 0 && (
        <p className="subtitle">
          По текущим параметрам и запросу «{data.query}» ничего не найдено.
        </p>
      )}

      {(detailsLoading || details || detailsError) && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setDetails(null);
            setDetailsError(null);
          }}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{detailsLoading ? 'Проверка раздачи и загрузка файлов...' : details?.title || 'Ошибка'}</h3>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setDetails(null);
                  setDetailsError(null);
                }}
              >
                Закрыть
              </button>
            </div>

            {detailsError && <div className="alert-error">{detailsError}</div>}

            {details && (
              <>
                <div className={`availability-box status-${details.availability.status}`}>
                  <div>
                    <strong>Доступность раздачи:</strong> {details.availability.label}
                  </div>
                  <div className="availability-sub">
                    Проверено в {details.availability.checkedAt}
                    {typeof details.availability.httpStatus === 'number'
                      ? ` • HTTP страницы: ${details.availability.httpStatus}`
                      : ''}
                    {details.mirrorUsed ? ` • Источник API: ${details.mirrorUsed}` : ''}
                  </div>
                </div>

                <div className="details-grid">
                  <div className="detail-box">
                    <span className="detail-label">Дата публикации</span>
                    <span className="detail-value">{details.publishedAt || 'Не указана в API'}</span>
                  </div>

                  <div className="detail-box">
                    <span className="detail-label">Последнее обновление</span>
                    <span className="detail-value">{details.updatedAt || 'Не указано в API'}</span>
                  </div>

                  <div className="detail-box">
                    <span className="detail-label">Общий размер / Сиды</span>
                    <span className="detail-value">
                      {details.size || '—'} • ▲ {details.seeds ?? 0} / ▼ {details.leeches ?? 0}
                    </span>
                  </div>

                  <div className="detail-box">
                    <span className="detail-label">Формат файлов</span>
                    <span className="detail-value">
                      {details.fileFormats.length > 0
                        ? details.fileFormats.join(', ')
                        : 'Не определён'}
                    </span>
                  </div>
                </div>

                <div className="author-box">
                  <div className="author-row">
                    <span>
                      <strong>Автор:</strong> {details.author || 'Не указан в API'}
                    </span>
                    {details.authorRegisteredAt && (
                      <span>
                        <strong>Регистрация:</strong> {details.authorRegisteredAt}
                      </span>
                    )}
                    {(details.authorTenure || computedCustomTenure) && (
                      <span className="tenure-pill">
                        Стаж: {computedCustomTenure || details.authorTenure}
                      </span>
                    )}
                  </div>

                  <div className="tenure-calc">
                    <span className="detail-label">
                      Расчёт стажа от даты регистрации до текущей даты:
                    </span>
                    <input
                      type="text"
                      className="field-input"
                      placeholder="Например: 15.04.2018 или 2018-04-15"
                      value={customRegDate}
                      onChange={(e) => setCustomRegDate(e.target.value)}
                    />
                  </div>
                </div>

                <div className="card-actions">
                  {details.magnet && (
                    <>
                      <a href={details.magnet} className="btn">
                        Открыть Magnet
                      </a>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => copyText(details.magnet!, `modal-magnet-${details.id}`)}
                      >
                        {copiedKey === `modal-magnet-${details.id}`
                          ? 'Magnet скопирован!'
                          : 'Копировать Magnet'}
                      </button>
                    </>
                  )}
                  {details.pageUrl && (
                    <a
                      href={details.pageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary"
                    >
                      Страница оригинальной раздачи ↗
                    </a>
                  )}
                </div>

                <div className="files-section">
                  <div className="files-header">
                    <strong>Список файлов внутри раздачи ({details.files.length})</strong>
                  </div>
                  {details.files.length > 0 ? (
                    <div className="files-list">
                      {details.files.map((file, idx) => (
                        <div key={`${file.name}-${idx}`} className="file-row">
                          <span className="file-name">{file.name}</span>
                          <span className="file-meta">
                            {file.extension && <span className="badge-format">{file.extension}</span>}
                            <span>{file.size}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="subtitle">
                      Зеркало TorAPI не передало дерево файлов для этой раздачи. Откройте страницу оригинальной раздачи для просмотра полного списка.
                    </div>
                  )}
                </div>

                {details.description && (
                  <div className="modal-desc">{details.description}</div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
