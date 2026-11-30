'use client';

import React, { useMemo, useState } from 'react';
import { CATEGORY_LABELS } from '@/lib/classifier';
import {
  ContentCategory,
  SearchResponse,
  TorrentDetails,
  TorrentItem,
} from '@/lib/types';

export default function HomePage() {
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState('all');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SearchResponse | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<ContentCategory | 'all'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [details, setDetails] = useState<TorrentDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    setLoading(true);
    setSelectedCategory('all');
    try {
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(trimmed)}&provider=${encodeURIComponent(provider)}`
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

  const filteredResults = useMemo(() => {
    if (!data?.results) return [];
    if (selectedCategory === 'all') return data.results;
    return data.results.filter((item) => item.category === selectedCategory);
  }, [data, selectedCategory]);

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<ContentCategory, number>> = {};
    for (const item of data?.results || []) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, [data]);

  async function copyMagnet(item: TorrentItem) {
    if (!item.magnet) return;
    await navigator.clipboard.writeText(item.magnet);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function openDetails(item: TorrentItem) {
    setDetailsLoading(true);
    setDetailsError(null);
    setDetails(null);
    try {
      const res = await fetch(
        `/api/details?id=${encodeURIComponent(item.id)}&tracker=${encodeURIComponent(item.tracker)}`
      );
      const json = await res.json();
      if (!res.ok) {
        setDetailsError(json.error || 'Не удалось загрузить детали');
      } else {
        setDetails(json);
      }
    } catch (err) {
      setDetailsError(err instanceof Error ? err.message : 'Ошибка загрузки деталей');
    } finally {
      setDetailsLoading(false);
    }
  }

  return (
    <main className="container">
      <header className="header">
        <h1 className="title">RuTracker Explorer Pro</h1>
        <p className="subtitle">
          Отказоустойчивый поиск раздач с автоматическим обходом зеркал при HTTP 402 и таймаутах
        </p>
      </header>

      <form className="search-bar" onSubmit={handleSearch}>
        <input
          type="text"
          className="search-input"
          placeholder="Например: Death Note 1080p, Elden Ring, Inception..."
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
        </select>
        <button type="submit" className="btn" disabled={loading}>
          {loading ? 'Поиск...' : 'Найти'}
        </button>
      </form>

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

      {data && data.results.length > 0 && (
        <>
          <div className="categories">
            <button
              type="button"
              className={`chip ${selectedCategory === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedCategory('all')}
            >
              Все ({data.results.length})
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
            {filteredResults.map((item) => (
              <article key={`${item.tracker}-${item.id}`} className="card">
                <div className="card-top">
                  <div className="card-title">{item.title}</div>
                  <span className="badge">{CATEGORY_LABELS[item.category]}</span>
                </div>

                <div className="card-meta">
                  <span>Трекер: {item.tracker}</span>
                  <span>Размер: {item.size}</span>
                  <span className="seeds">▲ Сиды: {item.seeds}</span>
                  <span className="leeches">▼ Пиры: {item.leeches}</span>
                  {item.date && <span>Дата: {item.date}</span>}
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
                        onClick={() => copyMagnet(item)}
                      >
                        {copiedId === item.id ? 'Скопировано!' : 'Копировать Magnet'}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => openDetails(item)}
                  >
                    Подробнее
                  </button>
                  {item.url && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary"
                    >
                      Источник ↗
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {data && !data.error && data.results.length === 0 && (
        <p className="subtitle">По запросу «{data.query}» ничего не найдено.</p>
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
              <h3>{detailsLoading ? 'Загрузка деталей...' : details?.title || 'Ошибка'}</h3>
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
                <div className="card-meta">
                  {details.size && <span>Размер: {details.size}</span>}
                  {typeof details.seeds === 'number' && (
                    <span className="seeds">Сиды: {details.seeds}</span>
                  )}
                  {details.mirrorUsed && <span>Зеркало: {details.mirrorUsed}</span>}
                </div>

                {details.magnet && (
                  <div className="card-actions">
                    <a href={details.magnet} className="btn">
                      Открыть Magnet
                    </a>
                  </div>
                )}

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
