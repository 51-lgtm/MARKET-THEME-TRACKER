'use strict';

const crypto = require('crypto');

const DEFAULT_HEADERS = Object.freeze({
  'User-Agent': 'Mozilla/5.0 (compatible; USCommandUltra/12.1; +https://render.com)',
  Accept: 'application/json,text/plain,*/*',
  'Accept-Language': 'en-US,en;q=0.9'
});

const DEFAULT_TTL_MS = 45_000;
const DEFAULT_STALE_MS = 24 * 60 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_NEGATIVE_TTL_MS = 30_000;
const DEFAULT_MAX_CACHE_ENTRIES = 250;
const DEFAULT_DEADLINE_MS = 14_000;
const DEFAULT_YAHOO_TIMEOUT_MS = 5_000;
const DEFAULT_FINNHUB_TIMEOUT_MS = 3_500;
const DEFAULT_NASDAQ_TIMEOUT_MS = 1_800;
const DEFAULT_NASDAQ_MAX_SYMBOLS = 5;
const DEFAULT_FINNHUB_CALLS_PER_MINUTE = 55;
const DEFAULT_YAHOO_BATCH_WINDOW_MS = 20;
const DEFAULT_MAX_IN_FLIGHT_ENTRIES = 500;
const DEFAULT_PROVIDER_DIVERGENCE_PCT = 1.5;
const DEFAULT_THEME_CACHE_TTL_MS = 15 * 60 * 1000;
const DEFAULT_THEME_PARTIAL_TTL_MS = 2 * 60 * 1000;
const DEFAULT_THEME_STALE_MS = 24 * 60 * 60 * 1000;
const DEFAULT_THEME_DEADLINE_MS = 12_000;
const DEFAULT_THEME_TIMEOUT_MS = 7_000;
const DEFAULT_THEME_BATCH_SIZE = 20;
const MAX_PROVIDER_OBSERVATION_SKEW_MS = 6 * 60 * 60 * 1000;
const MAX_PREVIOUS_OBSERVATION_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_CLOSES = 66;

const THEME_PERIODS = Object.freeze({
  '1d': Object.freeze({ label: '1日', kind: 'sessions', sessions: 1 }),
  '5d': Object.freeze({ label: '5日', kind: 'sessions', sessions: 5 }),
  '1m': Object.freeze({ label: '1か月', kind: 'calendar-months', months: 1 }),
  '1y': Object.freeze({ label: '1年', kind: 'calendar-years', years: 1 })
});
const THEME_CATALOG_VERSION = '2026.07.1';

const theme = (id, name, description, members) => Object.freeze({
  id,
  name,
  description,
  members: Object.freeze(members.map(member => Object.freeze({ ...member })))
});

// This deliberately small, fixed universe keeps one dashboard refresh to one
// Yahoo batch request while covering the practical themes used by the app.
const THEME_CATALOG = Object.freeze([
  theme('ai-semiconductors', 'AI半導体', 'AI計算を支えるGPU・アクセラレーター・接続半導体', [
    { symbol: 'NVDA', name: 'NVIDIA' },
    { symbol: 'AMD', name: 'Advanced Micro Devices' },
    { symbol: 'AVGO', name: 'Broadcom' },
    { symbol: 'MRVL', name: 'Marvell Technology' },
    { symbol: 'ARM', name: 'Arm Holdings' }
  ]),
  theme('ai-infrastructure', 'AIサーバー・データセンター', 'サーバー、冷却、ネットワークなどAI設備投資の中核', [
    { symbol: 'VRT', name: 'Vertiv' },
    { symbol: 'SMCI', name: 'Super Micro Computer' },
    { symbol: 'DELL', name: 'Dell Technologies' },
    { symbol: 'ANET', name: 'Arista Networks' },
    { symbol: 'HPE', name: 'Hewlett Packard Enterprise' }
  ]),
  theme('semiconductor-equipment', '半導体製造装置', '先端ロジック・ファウンドリー投資の恩恵を受ける製造装置群', [
    { symbol: 'ASML', name: 'ASML Holding' },
    { symbol: 'AMAT', name: 'Applied Materials' },
    { symbol: 'LRCX', name: 'Lam Research' },
    { symbol: 'KLAC', name: 'KLA' },
    { symbol: 'TSM', name: 'Taiwan Semiconductor' }
  ]),
  theme('memory-storage', 'メモリ・ストレージ', 'DRAM、NAND、HDD、企業向けデータストレージ', [
    { symbol: 'MU', name: 'Micron Technology' },
    { symbol: 'WDC', name: 'Western Digital' },
    { symbol: 'STX', name: 'Seagate Technology' },
    { symbol: 'SNDK', name: 'Sandisk' },
    { symbol: 'NTAP', name: 'NetApp' }
  ]),
  theme('power-infrastructure', '電力インフラ', 'データセンター需要を支える発電・送配電・電機設備', [
    { symbol: 'VST', name: 'Vistra' },
    { symbol: 'CEG', name: 'Constellation Energy' },
    { symbol: 'GEV', name: 'GE Vernova' },
    { symbol: 'ETN', name: 'Eaton' },
    { symbol: 'PWR', name: 'Quanta Services' }
  ]),
  theme('quantum-computing', '量子コンピューター', '量子ハードウェア、クラウドアクセス、周辺技術', [
    { symbol: 'IONQ', name: 'IonQ' },
    { symbol: 'RGTI', name: 'Rigetti Computing' },
    { symbol: 'QBTS', name: 'D-Wave Quantum' },
    { symbol: 'QUBT', name: 'Quantum Computing' },
    { symbol: 'IBM', name: 'IBM' }
  ]),
  theme('space-defense', '宇宙・防衛', '防衛プライム、打ち上げ、衛星通信の主要企業', [
    { symbol: 'LMT', name: 'Lockheed Martin' },
    { symbol: 'RTX', name: 'RTX' },
    { symbol: 'NOC', name: 'Northrop Grumman' },
    { symbol: 'RKLB', name: 'Rocket Lab USA' },
    { symbol: 'ASTS', name: 'AST SpaceMobile' }
  ]),
  theme('drones-autonomy', 'ドローン・自律システム', '無人航空機、防衛ドローン、eVTOLプラットフォーム', [
    { symbol: 'AVAV', name: 'AeroVironment' },
    { symbol: 'KTOS', name: 'Kratos Defense' },
    { symbol: 'ONDS', name: 'Ondas Holdings' },
    { symbol: 'JOBY', name: 'Joby Aviation' },
    { symbol: 'ACHR', name: 'Archer Aviation' }
  ]),
  theme('genomics-biotech', 'バイオ・遺伝子編集', '遺伝子編集、AI創薬、精密医療の代表企業', [
    { symbol: 'CRSP', name: 'CRISPR Therapeutics' },
    { symbol: 'NTLA', name: 'Intellia Therapeutics' },
    { symbol: 'BEAM', name: 'Beam Therapeutics' },
    { symbol: 'RXRX', name: 'Recursion Pharmaceuticals' },
    { symbol: 'VRTX', name: 'Vertex Pharmaceuticals' }
  ]),
  theme('emerging-ecommerce', '新興国EC', '中南米・東南アジア・アフリカ・アジアのECプラットフォーム', [
    { symbol: 'MELI', name: 'MercadoLibre' },
    { symbol: 'SE', name: 'Sea' },
    { symbol: 'CPNG', name: 'Coupang' },
    { symbol: 'JMIA', name: 'Jumia Technologies' },
    { symbol: 'PDD', name: 'PDD Holdings' }
  ])
]);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function normalizeSymbol(value) {
  return String(value || '').trim().toUpperCase().replace(/\s+/g, '');
}

function parseNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const parsed = Number.parseFloat(String(value || '').replace(/[$,%+\s]/g, '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

function isoFromUnix(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000).toISOString() : fallback;
}

function normalizeCloses(values) {
  if (!Array.isArray(values)) return [];
  return values
    .map(parseNumber)
    .filter(value => Number.isFinite(value) && value > 0)
    .slice(-MAX_CLOSES)
    .map(value => +value.toFixed(6));
}

function timestampAgeMs(value, nowMs) {
  const timestamp = Date.parse(String(value || ''));
  return Number.isFinite(timestamp) ? Math.max(0, nowMs - timestamp) : null;
}

function compareProviders(primary, secondary, thresholdPct, checkedAt) {
  const primaryPrice = parseNumber(primary?.price);
  const secondaryPrice = parseNumber(secondary?.price);
  if (!(primaryPrice > 0) || !(secondaryPrice > 0)) return null;

  const mean = (Math.abs(primaryPrice) + Math.abs(secondaryPrice)) / 2;
  const differencePct = +((Math.abs(primaryPrice - secondaryPrice) / mean) * 100).toFixed(3);
  const primaryAt = Date.parse(String(primary?.at || ''));
  const secondaryAt = Date.parse(String(secondary?.at || ''));
  const observationSkewMs = Number.isFinite(primaryAt) && Number.isFinite(secondaryAt)
    ? Math.abs(primaryAt - secondaryAt)
    : null;
  const primaryCurrency = String(primary?.currency || '').toUpperCase();
  const secondaryCurrency = String(secondary?.currency || '').toUpperCase();
  const currencyCompatible = !primaryCurrency || !secondaryCurrency || primaryCurrency === secondaryCurrency;
  const sessionKind = quote => {
    const state = String(quote?.marketState || 'unknown').toLowerCase();
    if (state === 'open') return 'live';
    if (['pre', 'post', 'closed'].includes(state)) return 'regular-close';
    if (state === 'reference') return 'reference';
    return 'unknown';
  };
  const primarySession = sessionKind(primary);
  const secondarySession = sessionKind(secondary);
  const oneSessionUnknown = (primarySession === 'unknown') !== (secondarySession === 'unknown');
  const sessionCompatible = (primarySession === secondarySession && primarySession !== 'unknown') ||
    (oneSessionUnknown &&
      observationSkewMs != null && observationSkewMs <= 15 * 60 * 1000);
  const timeCompatible = observationSkewMs == null || observationSkewMs <= MAX_PROVIDER_OBSERVATION_SKEW_MS;
  const comparable = currencyCompatible && sessionCompatible && timeCompatible;
  let reason = null;
  if (!currencyCompatible) reason = 'currency-mismatch';
  else if (!sessionCompatible) reason = 'session-mismatch';
  else if (!timeCompatible) reason = 'observation-time-mismatch';

  return {
    status: comparable ? (differencePct >= thresholdPct ? 'divergent' : 'aligned') : 'inconclusive',
    sources: [primary.src || 'primary', secondary.src || 'secondary'],
    differencePct,
    thresholdPct,
    observationSkewMs,
    sessionKind: secondarySession !== 'unknown' ? secondarySession : primarySession,
    reason,
    checkedAt
  };
}

function quoteFreshness(quote, cacheState, cacheAgeMs, nowMs, ttlMs = DEFAULT_TTL_MS) {
  const quoteAgeMs = timestampAgeMs(quote?.at, nowMs);
  const retrievalAgeMs = timestampAgeMs(quote?.retrievedAt, nowMs);
  const marketState = String(quote?.marketState || 'unknown').toLowerCase();
  const transportAgeMs = retrievalAgeMs ?? cacheAgeMs;
  const transportFresh = cacheState !== 'stale-fallback' &&
    transportAgeMs != null && transportAgeMs <= ttlMs;
  let marketRecency = 'unknown';
  if (quoteAgeMs != null) {
    if (marketState === 'open') marketRecency = quoteAgeMs > 30 * 60 * 1000 ? 'aged' : 'current';
    else if (['pre', 'post', 'closed'].includes(marketState)) marketRecency = quoteAgeMs > MAX_PREVIOUS_OBSERVATION_AGE_MS ? 'aged' : 'previous-session';
    else if (marketState === 'reference') marketRecency = quoteAgeMs > MAX_PREVIOUS_OBSERVATION_AGE_MS ? 'aged' : 'reference';
  }
  let status = 'unverified';
  if (cacheState === 'stale-fallback' || !transportFresh || marketRecency === 'aged') {
    status = 'stale';
  } else if (marketRecency === 'reference') {
    status = 'reference';
  } else if (quote?.delayed) {
    status = 'delayed';
  } else if (marketRecency === 'current') {
    status = 'live';
  } else if (marketRecency === 'previous-session') {
    status = 'previous-close-valid';
  } else if (quoteAgeMs != null && quoteAgeMs <= 30 * 60 * 1000) {
    // Providers without session metadata may still prove a recent observation.
    status = 'live';
  }

  return {
    status,
    quoteAgeMs,
    marketAgeMs: quoteAgeMs,
    retrievalAgeMs,
    transportAgeMs,
    transportFresh,
    marketRecency,
    cacheAgeMs,
    cacheState,
    marketState
  };
}

function inferMarketState(meta, nowMs) {
  const now = nowMs / 1000;
  const periods = meta?.currentTradingPeriod || {};
  const within = p => p && Number(p.start) <= now && now < Number(p.end);
  if (within(periods.regular)) return 'open';
  if (within(periods.pre)) return 'pre';
  if (within(periods.post)) return 'post';
  return 'closed';
}

function previousCloseFromSeries(price, closes) {
  if (!closes.length) return null;
  const last = closes.at(-1);
  const tolerance = Math.max(Math.abs(price) * 0.002, 0.001);
  if (closes.length > 1 && Math.abs(last - price) <= tolerance) return closes.at(-2);
  return last;
}

function quoteFromChart(chart, retrievedAt, nowMs = Date.now()) {
  const meta = chart?.meta;
  if (!meta) return null;

  const rawCloses = chart?.indicators?.quote?.[0]?.close || [];
  const closes = normalizeCloses(rawCloses);
  const price = parseNumber(meta.regularMarketPrice) ?? closes.at(-1);
  if (!Number.isFinite(price)) return null;

  const previousClose = previousCloseFromSeries(price, closes);
  const changePct = previousClose
    ? +(((price / previousClose) - 1) * 100).toFixed(2)
    : 0;

  return {
    price: +price,
    changePct,
    previousClose: previousClose == null ? null : +previousClose,
    at: isoFromUnix(meta.regularMarketTime, retrievedAt),
    retrievedAt,
    closes,
    currency: meta.currency || null,
    exchange: meta.fullExchangeName || meta.exchangeName || null,
    name: meta.longName || meta.shortName || null,
    marketState: inferMarketState(meta, nowMs),
    delayed: false,
    src: 'yahoo-spark'
  };
}

function parseYahooSpark(payload, retrievedAt, nowMs = Date.now()) {
  const out = new Map();
  const rows = payload?.spark?.result;
  if (!Array.isArray(rows)) return out;

  for (const row of rows) {
    const symbol = normalizeSymbol(row?.symbol);
    const chart = row?.response?.[0];
    const quote = quoteFromChart(chart, retrievedAt, nowMs);
    if (symbol && quote) out.set(symbol, quote);
  }
  return out;
}

function normalizeHistoryPoints(chart) {
  const timestamps = Array.isArray(chart?.timestamp) ? chart.timestamp : [];
  const rawCloses = Array.isArray(chart?.indicators?.quote?.[0]?.close)
    ? chart.indicators.quote[0].close
    : [];
  const adjustedCloses = Array.isArray(chart?.indicators?.adjclose?.[0]?.adjclose)
    ? chart.indicators.adjclose[0].adjclose
    : [];
  const byTimestamp = new Map();
  const length = Math.min(timestamps.length, rawCloses.length);
  for (let index = 0; index < length; index += 1) {
    const timestamp = Number(timestamps[index]);
    const rawClose = parseNumber(rawCloses[index]);
    const adjustedClose = parseNumber(adjustedCloses[index]);
    const useAdjusted = Number.isFinite(adjustedClose) && adjustedClose > 0;
    const close = useAdjusted ? adjustedClose : rawClose;
    if (!Number.isFinite(timestamp) || timestamp <= 0 || !Number.isFinite(close) || close <= 0) continue;
    byTimestamp.set(timestamp, {
      timestamp,
      at: new Date(timestamp * 1000).toISOString(),
      sessionDate: new Date(timestamp * 1000).toISOString().slice(0, 10),
      close: +close.toFixed(6),
      rawClose: Number.isFinite(rawClose) && rawClose > 0 ? +rawClose.toFixed(6) : null,
      priceMode: useAdjusted ? 'adjusted' : 'raw'
    });
  }
  return [...byTimestamp.values()].sort((left, right) => left.timestamp - right.timestamp);
}

function calendarTargetTimestamp(endTimestamp, period) {
  const end = new Date(endTimestamp * 1000);
  const day = end.getUTCDate();
  if (period.months) {
    end.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() - period.months);
    const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
    end.setUTCDate(Math.min(day, lastDay));
  } else if (period.years) {
    const month = end.getUTCMonth();
    end.setUTCDate(1);
    end.setUTCFullYear(end.getUTCFullYear() - period.years);
    const lastDay = new Date(Date.UTC(end.getUTCFullYear(), month + 1, 0)).getUTCDate();
    end.setUTCMonth(month);
    end.setUTCDate(Math.min(day, lastDay));
  }
  return Math.floor(end.getTime() / 1000);
}

function calculatePeriodPerformance(points, periodKey) {
  const period = THEME_PERIODS[periodKey];
  if (!period || !Array.isArray(points) || points.length < 2) return null;
  const endIndex = points.length - 1;
  const end = points[endIndex];
  let baselineIndex = -1;

  if (period.kind === 'sessions') {
    baselineIndex = endIndex - period.sessions;
  } else {
    const targetTimestamp = calendarTargetTimestamp(end.timestamp, period);
    for (let index = endIndex - 1; index >= 0; index -= 1) {
      if (points[index].timestamp <= targetTimestamp) {
        baselineIndex = index;
        break;
      }
    }
  }

  if (baselineIndex < 0) return null;
  const baseline = points[baselineIndex];
  if (!(baseline.close > 0) || !(end.close > 0)) return null;
  return {
    valuePct: ((end.close / baseline.close) - 1) * 100,
    baselinePrice: baseline.close,
    baselineAt: baseline.at,
    baselineDate: baseline.sessionDate || baseline.at.slice(0, 10),
    endPrice: end.close,
    endAt: end.at,
    endDate: end.sessionDate || end.at.slice(0, 10),
    sessions: endIndex - baselineIndex,
    priceMode: baseline.priceMode === 'adjusted' && end.priceMode === 'adjusted' ? 'adjusted' : 'raw-fallback'
  };
}

function sameUtcDate(left, right) {
  return new Date(left).toISOString().slice(0, 10) === new Date(right).toISOString().slice(0, 10);
}

function parseYahooThemeHistory(payload, nowMs = Date.now()) {
  const histories = new Map();
  const rows = payload?.spark?.result;
  if (!Array.isArray(rows)) return histories;
  for (const row of rows) {
    const symbol = normalizeSymbol(row?.symbol);
    const chart = row?.response?.[0];
    const allPoints = normalizeHistoryPoints(chart);
    const marketState = inferMarketState(chart?.meta, nowMs);
    const regularMarketTime = Number(chart?.meta?.regularMarketTime) * 1000;
    const hasOpenSessionPoint = marketState === 'open' && allPoints.length > 0 &&
      Number.isFinite(regularMarketTime) && sameUtcDate(allPoints.at(-1).timestamp * 1000, regularMarketTime);
    const points = hasOpenSessionPoint ? allPoints.slice(0, -1) : allPoints;
    if (symbol && points.length) {
      const adjusted = points.filter(point => point.priceMode === 'adjusted').length;
      const raw = points.length - adjusted;
      histories.set(symbol, {
        points,
        currency: chart?.meta?.currency || 'USD',
        exchange: chart?.meta?.fullExchangeName || chart?.meta?.exchangeName || null,
        priceMode: raw === 0 ? 'adjusted' : (adjusted ? 'mixed' : 'raw'),
        excludedOpenSession: hasOpenSessionPoint
      });
    }
  }
  return histories;
}

function performanceValues(periods) {
  return Object.fromEntries(Object.keys(THEME_PERIODS).map(key => [key, periods[key]?.valuePct ?? null]));
}

function themeSignals(leaders) {
  const signals = {};
  for (const key of Object.keys(THEME_PERIODS)) {
    const available = leaders
      .map(leader => ({ symbol: leader.symbol, valuePct: leader.performance[key] }))
      .filter(item => Number.isFinite(item.valuePct));
    const sorted = [...available].sort((left, right) => right.valuePct - left.valuePct);
    const positive = available.filter(item => item.valuePct > 0).length;
    const negative = available.filter(item => item.valuePct < 0).length;
    signals[key] = {
      available: available.length,
      positive,
      negative,
      flat: available.length - positive - negative,
      breadthPct: available.length ? Math.round((positive / available.length) * 100) : null,
      best: sorted[0] || null,
      worst: sorted.at(-1) || null
    };
  }
  return signals;
}

function buildThemePayload(histories, retrievedAt) {
  const unavailable = new Set();
  const periodGaps = [];
  const themes = THEME_CATALOG.map(entry => {
    const leaders = entry.members.map(member => {
      const history = histories.get(member.symbol);
      if (!history?.points?.length) {
        unavailable.add(member.symbol);
        return {
          symbol: member.symbol,
          name: member.name,
          price: null,
          currency: 'USD',
          exchange: null,
          at: null,
          sessionDate: null,
          freshness: 'unavailable',
          status: 'unavailable',
          historyPriceMode: null,
          performance: performanceValues({}),
          periods: Object.fromEntries(Object.keys(THEME_PERIODS).map(key => [key, null]))
        };
      }

      const periods = Object.fromEntries(Object.keys(THEME_PERIODS).map(key => {
        const detail = calculatePeriodPerformance(history.points, key);
        if (!detail) periodGaps.push({ symbol: member.symbol, period: key });
        return [key, detail];
      }));
      const latest = history.points.at(-1);
      const complete = Object.values(periods).every(Boolean);
      return {
        symbol: member.symbol,
        name: member.name,
        price: latest.rawClose || latest.close,
        currency: history.currency || 'USD',
        exchange: history.exchange || null,
        at: latest.at,
        sessionDate: latest.sessionDate,
        freshness: 'close-valid',
        status: complete ? 'ok' : 'partial',
        historyPriceMode: history.priceMode,
        performance: performanceValues(periods),
        periods
      };
    });

    const performance = {};
    const coverage = {};
    for (const key of Object.keys(THEME_PERIODS)) {
      const values = leaders.map(leader => leader.performance[key]).filter(Number.isFinite);
      performance[key] = values.length
        ? +(values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(6)
        : null;
      coverage[key] = { returned: values.length, requested: leaders.length };
    }
    const returned = leaders.filter(leader => leader.freshness !== 'unavailable').length;
    const complete = returned === leaders.length && leaders.every(leader => leader.status === 'ok');
    const periods = Object.fromEntries(Object.keys(THEME_PERIODS).map(key => {
      const details = leaders.map(leader => leader.periods[key]).filter(Boolean);
      const baselineDates = details.map(detail => detail.baselineAt).sort();
      const endDates = details.map(detail => detail.endAt).sort();
      return [key, {
        valuePct: performance[key],
        coverage: coverage[key],
        baselineAt: baselineDates[0] || null,
        endAt: endDates.at(-1) || null,
        baselineRange: baselineDates.length ? { from: baselineDates[0], to: baselineDates.at(-1) } : null,
        endRange: endDates.length ? { from: endDates[0], to: endDates.at(-1) } : null
      }];
    }));
    return {
      id: entry.id,
      name: entry.name,
      description: entry.description,
      catalogVersion: THEME_CATALOG_VERSION,
      symbols: entry.members.map(member => member.symbol),
      performance,
      periods,
      coverage,
      signals: themeSignals(leaders),
      leaders,
      status: returned === 0 ? 'unavailable' : (complete ? 'ok' : 'partial')
    };
  });

  const requestedSymbols = [...new Set(THEME_CATALOG.flatMap(entry => entry.members.map(member => member.symbol)))];
  const returnedSymbols = requestedSymbols.length - unavailable.size;
  const latestAt = themes
    .flatMap(entry => entry.leaders.map(leader => leader.at))
    .filter(Boolean)
    .sort()
    .at(-1) || null;
  const status = returnedSymbols === 0
    ? 'unavailable'
    : (unavailable.size || periodGaps.length ? 'partial' : 'ok');

  return {
    updatedAt: retrievedAt,
    asOf: latestAt,
    dataRevision: themeDataRevision(themes),
    status,
    partial: status !== 'ok',
    errors: [...unavailable].sort(),
    themes,
    meta: {
      source: 'yahoo-chart',
      catalogVersion: THEME_CATALOG_VERSION,
      requestedSymbols: requestedSymbols.length,
      returnedSymbols,
      periodGaps,
      periods: THEME_PERIODS,
      method: 'equal-weight arithmetic mean of available constituents',
      batching: {
        maxSymbolsPerRequest: DEFAULT_THEME_BATCH_SIZE,
        coldRefreshRequests: Math.ceil(requestedSymbols.length / DEFAULT_THEME_BATCH_SIZE),
        retry: 'missing symbols only, once on alternate host'
      },
      pricePolicy: {
        performance: 'adjusted close preferred; raw close used only when adjusted close is unavailable',
        currentPrice: 'latest confirmed raw session close',
        openSession: 'in-progress daily bar is excluded while the regular market is open',
        timestamps: 'provider timestamps identify trading sessions; returned values are session closes'
      },
      adjustedSymbols: [...histories.entries()]
        .filter(([, history]) => history.priceMode === 'adjusted')
        .map(([symbol]) => symbol)
        .sort(),
      rawFallbackSymbols: [...histories.entries()]
        .filter(([, history]) => history.priceMode !== 'adjusted')
        .map(([symbol]) => symbol)
        .sort(),
      excludedOpenSessionSymbols: [...histories.entries()]
        .filter(([, history]) => history.excludedOpenSession)
        .map(([symbol]) => symbol)
        .sort()
    }
  };
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function themeDataRevision(themes) {
  const fingerprint = themes.map(entry => [
    entry.id,
    entry.leaders.map(leader => [leader.symbol, leader.at, leader.performance])
  ]);
  const digest = crypto.createHash('sha256').update(JSON.stringify(fingerprint)).digest('hex').slice(0, 16);
  return `theme-market-v1:${digest}`;
}

function selectThemePayload(payload, ids, options = {}) {
  const selectedIds = ids?.length ? new Set(ids) : null;
  const themes = cloneJson(payload.themes)
    .filter(entry => !selectedIds || selectedIds.has(entry.id));
  const selectedSymbols = new Set(themes.flatMap(entry => entry.symbols));
  const returnedSymbols = new Set(themes.flatMap(entry => entry.leaders
    .filter(leader => leader.freshness !== 'unavailable')
    .map(leader => leader.symbol)));
  const errors = payload.errors.filter(symbol => selectedSymbols.has(symbol));
  const periodGaps = (payload.meta.periodGaps || []).filter(gap => selectedSymbols.has(gap.symbol));
  const stale = Boolean(options.stale);
  if (stale) {
    for (const entry of themes) {
      if (entry.status === 'ok') entry.status = 'partial';
      for (const leader of entry.leaders) leader.cacheState = 'stale-fallback';
    }
  }
  const unavailable = returnedSymbols.size === 0;
  const partial = unavailable || stale || themes.some(entry => entry.status !== 'ok');
  const status = unavailable ? 'unavailable' : (partial ? 'partial' : 'ok');
  const asOf = themes.flatMap(entry => entry.leaders.map(leader => leader.at)).filter(Boolean).sort().at(-1) || null;
  const requestedCount = selectedSymbols.size;
  const returnedCount = returnedSymbols.size;
  const durationMs = Math.max(0, Number(options.durationMs) || 0);
  const payloadMeta = cloneJson(payload.meta);
  for (const key of ['adjustedSymbols', 'rawFallbackSymbols', 'excludedOpenSessionSymbols']) {
    payloadMeta[key] = (payloadMeta[key] || []).filter(symbol => selectedSymbols.has(symbol));
  }
  return {
    updatedAt: payload.updatedAt,
    asOf,
    dataRevision: themeDataRevision(themes),
    status,
    partial,
    errors,
    themes,
    meta: {
      ...payloadMeta,
      requestedSymbols: requestedCount,
      returnedSymbols: returnedCount,
      periodGaps,
      cache: options.cache || 'refreshed',
      stale,
      ageMs: Number.isFinite(options.ageMs) ? Math.max(0, options.ageMs) : 0,
      durationMs,
      status: unavailable ? 'error' : (partial ? 'partial' : 'ok'),
      quality: {
        coveragePct: requestedCount ? Math.round((returnedCount / requestedCount) * 100) : 100,
        fresh: stale ? 0 : returnedCount,
        live: 0,
        closeValid: stale ? 0 : returnedCount,
        stale: stale ? returnedCount : 0,
        failed: errors.length,
        delayed: 0,
        aged: 0,
        reference: 0,
        unverified: periodGaps.length,
        consensusWarnings: 0,
        grade: unavailable ? 'unavailable' : (stale ? 'stale' : (partial ? 'partial' : 'close-valid'))
      }
    }
  };
}

async function mapLimit(items, concurrency, worker) {
  const values = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      values[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return values;
}

class MarketDataService {
  constructor(options = {}) {
    this.fetch = options.fetch || global.fetch;
    if (typeof this.fetch !== 'function') throw new Error('A fetch implementation is required');
    this.now = options.now || Date.now;
    this.clock = options.clock || Date.now;
    this.pause = options.sleep || sleep;
    this.ttlMs = Number(options.ttlMs || process.env.QUOTE_CACHE_TTL_MS) || DEFAULT_TTL_MS;
    this.staleMs = Number(options.staleMs || process.env.QUOTE_STALE_TTL_MS) || DEFAULT_STALE_MS;
    this.timeoutMs = Number(options.timeoutMs || process.env.UPSTREAM_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;
    this.negativeTtlMs = Number(options.negativeTtlMs || process.env.QUOTE_NEGATIVE_TTL_MS) || DEFAULT_NEGATIVE_TTL_MS;
    this.maxCacheEntries = Number(options.maxCacheEntries || process.env.QUOTE_CACHE_MAX_ENTRIES) || DEFAULT_MAX_CACHE_ENTRIES;
    this.deadlineMs = Number(options.deadlineMs || process.env.MARKET_DATA_DEADLINE_MS) || DEFAULT_DEADLINE_MS;
    this.yahooTimeoutMs = Number(options.yahooTimeoutMs || process.env.YAHOO_TIMEOUT_MS) || DEFAULT_YAHOO_TIMEOUT_MS;
    this.finnhubTimeoutMs = Number(options.finnhubTimeoutMs || process.env.FINNHUB_TIMEOUT_MS) || DEFAULT_FINNHUB_TIMEOUT_MS;
    this.nasdaqTimeoutMs = Number(options.nasdaqTimeoutMs || process.env.NASDAQ_TIMEOUT_MS) || DEFAULT_NASDAQ_TIMEOUT_MS;
    this.nasdaqMaxSymbols = Number(options.nasdaqMaxSymbols || process.env.NASDAQ_MAX_SYMBOLS) || DEFAULT_NASDAQ_MAX_SYMBOLS;
    this.finnhubCallsPerMinute = Number(options.finnhubCallsPerMinute || process.env.FINNHUB_CALLS_PER_MINUTE) || DEFAULT_FINNHUB_CALLS_PER_MINUTE;
    const configuredBatchWindow = Number(options.yahooBatchWindowMs ?? process.env.YAHOO_BATCH_WINDOW_MS);
    const configuredInFlightLimit = Number(options.maxInFlightEntries ?? process.env.MARKET_DATA_MAX_IN_FLIGHT);
    const configuredDivergence = Number(options.providerDivergencePct ?? process.env.PROVIDER_DIVERGENCE_PCT);
    this.yahooBatchWindowMs = Number.isFinite(configuredBatchWindow)
      ? Math.min(1_000, Math.max(0, configuredBatchWindow))
      : DEFAULT_YAHOO_BATCH_WINDOW_MS;
    this.maxInFlightEntries = Number.isFinite(configuredInFlightLimit)
      ? Math.min(5_000, Math.max(10, Math.floor(configuredInFlightLimit)))
      : DEFAULT_MAX_IN_FLIGHT_ENTRIES;
    this.providerDivergencePct = Number.isFinite(configuredDivergence)
      ? Math.min(25, Math.max(0.1, configuredDivergence))
      : DEFAULT_PROVIDER_DIVERGENCE_PCT;
    this.themeTtlMs = Number(options.themeTtlMs || process.env.THEME_CACHE_TTL_MS) || DEFAULT_THEME_CACHE_TTL_MS;
    this.themePartialTtlMs = Number(options.themePartialTtlMs || process.env.THEME_PARTIAL_CACHE_TTL_MS) || DEFAULT_THEME_PARTIAL_TTL_MS;
    this.themeStaleMs = Number(options.themeStaleMs || process.env.THEME_STALE_TTL_MS) || DEFAULT_THEME_STALE_MS;
    this.themeDeadlineMs = Number(options.themeDeadlineMs || process.env.THEME_DATA_DEADLINE_MS) || DEFAULT_THEME_DEADLINE_MS;
    this.themeTimeoutMs = Number(options.themeTimeoutMs || process.env.THEME_UPSTREAM_TIMEOUT_MS) || DEFAULT_THEME_TIMEOUT_MS;
    this.themeBatchSize = Math.min(20, Math.max(1,
      Number(options.themeBatchSize || process.env.THEME_YAHOO_BATCH_SIZE) || DEFAULT_THEME_BATCH_SIZE
    ));
    this.finnhubKey = options.finnhubKey ?? process.env.FINNHUB_API_KEY ?? '';
    this.cache = new Map();
    this.negativeCache = new Map();
    this.themeCache = null;
    this.themeInFlight = null;
    // Provider work is deliberately detached from any one HTTP client. Each
    // caller races the shared promise with its own deadline/AbortSignal.
    this.inFlight = new Map();
    this.yahooFlights = new Map();
    this.yahooPending = new Map();
    this.yahooFlushTimer = null;
    this.yahooQueue = Promise.resolve();
    this.stats = new Map();
    this.circuits = new Map();
    this.finnhubBudget = { startedAt: this.clock(), count: 0 };
    this.coalescing = {
      sharedJoins: 0,
      yahooJoins: 0,
      yahooBatches: 0,
      yahooSymbolsRequested: 0,
      yahooUniqueFetched: 0,
      capacityDrops: 0
    };
    this.consensus = {
      checks: 0,
      divergences: 0,
      inconclusive: 0,
      lastDivergenceAt: null,
      lastDifferencePct: null
    };
  }

  _provider(name) {
    if (!this.stats.has(name)) {
      this.stats.set(name, {
        requests: 0,
        successes: 0,
        failures: 0,
        lastStatus: null,
        lastLatencyMs: null,
        lastOkAt: null,
        lastErrorAt: null,
        lastError: null,
        consecutiveFailures: 0,
        recoveries: 0,
        lastRecoveredAt: null,
        circuitTrips: 0,
        lastCircuitAt: null
      });
    }
    return this.stats.get(name);
  }

  _record(name, { ok, status, latencyMs, error }) {
    const stat = this._provider(name);
    stat.requests += 1;
    stat.lastStatus = status ?? null;
    stat.lastLatencyMs = latencyMs;
    if (ok) {
      if (stat.consecutiveFailures > 0) {
        stat.recoveries += 1;
        stat.lastRecoveredAt = new Date(this.now()).toISOString();
      }
      stat.successes += 1;
      stat.consecutiveFailures = 0;
      stat.lastOkAt = new Date(this.now()).toISOString();
      stat.lastError = null;
    } else {
      stat.failures += 1;
      stat.consecutiveFailures += 1;
      stat.lastErrorAt = new Date(this.now()).toISOString();
      stat.lastError = String(error?.message || error || 'upstream error').slice(0, 180);
    }
  }

  _contextActive(context) {
    return !context?.signal?.aborted && (!context?.deadlineAt || this.clock() < context.deadlineAt);
  }

  _abortError(message, code = 'ABORTED') {
    const error = new Error(message);
    error.name = 'AbortError';
    error.code = code;
    return error;
  }

  _circuitError(provider, until) {
    const error = new Error(`${provider} circuit is open`);
    error.code = 'CIRCUIT_OPEN';
    error.retryAt = new Date(until).toISOString();
    return error;
  }

  _circuitUntil(provider) {
    const until = this.circuits.get(provider) || 0;
    if (until && this.clock() >= until) {
      this.circuits.delete(provider);
      return 0;
    }
    return until;
  }

  _tripCircuit(provider, error) {
    const status = Number(error?.status) || 0;
    const retryMs = Number(error?.retryAfterMs) || 0;
    if (error?.code === 'CLIENT_ABORT' || error?.code === 'DEADLINE') return;
    const shouldTrip = error?.name === 'AbortError' || status === 403 || status === 429 || status >= 500;
    if (!shouldTrip) return;
    let duration = retryMs || (status === 429 ? 60_000 : 15_000);
    if (provider === 'nasdaq') duration = Math.max(duration, 120_000);
    const until = this.clock() + Math.min(duration, 10 * 60_000);
    const previousUntil = this.circuits.get(provider) || 0;
    this.circuits.set(provider, Math.max(previousUntil, until));
    if (!previousUntil || previousUntil <= this.clock()) {
      const stat = this._provider(provider);
      stat.circuitTrips += 1;
      stat.lastCircuitAt = new Date(this.now()).toISOString();
    }
  }

  _takeFinnhubBudget() {
    const now = this.clock();
    if (now - this.finnhubBudget.startedAt >= 60_000) {
      this.finnhubBudget = { startedAt: now, count: 0 };
    }
    if (this.finnhubBudget.count >= this.finnhubCallsPerMinute) {
      this.circuits.set('finnhub', this.finnhubBudget.startedAt + 60_000);
      return false;
    }
    this.finnhubBudget.count += 1;
    return true;
  }

  _raceContext(promise, context) {
    if (!context) return promise;
    if (!this._contextActive(context)) {
      const cancelled = Boolean(context.signal?.aborted);
      return Promise.reject(this._abortError(
        cancelled ? 'market data request was cancelled' : 'market data deadline reached',
        cancelled ? 'CLIENT_ABORT' : 'DEADLINE'
      ));
    }
    const remaining = Math.max(1, context.deadlineAt - this.clock());
    let timer;
    let onAbort;
    const stopped = new Promise((_, reject) => {
      timer = setTimeout(() => reject(this._abortError('market data deadline reached', 'DEADLINE')), remaining);
      if (context.signal) {
        onAbort = () => reject(this._abortError('market data request was cancelled', 'CLIENT_ABORT'));
        context.signal.addEventListener('abort', onAbort, { once: true });
      }
    });
    return Promise.race([promise, stopped]).finally(() => {
      clearTimeout(timer);
      if (onAbort) context.signal.removeEventListener('abort', onAbort);
    });
  }

  _sharedContext() {
    return { deadlineAt: this.clock() + this.deadlineMs, signal: null };
  }

  _sharedQuote(provider, symbol, loader, callerContext) {
    const key = `${provider}:${symbol}`;
    let work = this.inFlight.get(key);
    if (work) {
      this.coalescing.sharedJoins += 1;
    } else if (this.inFlight.size >= this.maxInFlightEntries) {
      this.coalescing.capacityDrops += 1;
      work = Promise.resolve(null);
    } else {
      const sharedContext = this._sharedContext();
      work = Promise.resolve()
        .then(() => loader(sharedContext))
        .then(quote => {
          if (quote) this._setCache(symbol, quote);
          return quote || null;
        })
        .catch(() => null)
        .finally(() => {
          if (this.inFlight.get(key) === work) this.inFlight.delete(key);
        });
      this.inFlight.set(key, work);
    }
    return this._raceContext(work, callerContext);
  }

  async _requestJson(provider, url, options = {}) {
    if (typeof options === 'number') options = { timeoutMs: options };
    const timeoutMs = Number(options.timeoutMs) || this.timeoutMs;
    const context = options.context || null;
    const openUntil = this._circuitUntil(provider);
    if (openUntil) throw this._circuitError(provider, openUntil);
    if (!this._contextActive(context)) {
      const cancelled = Boolean(context?.signal?.aborted);
      throw this._abortError(
        cancelled ? `${provider} request was cancelled` : 'market data deadline reached',
        cancelled ? 'CLIENT_ABORT' : 'DEADLINE'
      );
    }

    const started = this.clock();
    const remaining = context?.deadlineAt ? context.deadlineAt - started : timeoutMs;
    const effectiveTimeout = Math.max(1, Math.min(timeoutMs, remaining));
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, effectiveTimeout);
    const externalAbort = () => controller.abort();
    if (context?.signal) context.signal.addEventListener('abort', externalAbort, { once: true });
    let status = null;
    try {
      const operation = (async () => {
        const response = await this.fetch(url, {
          headers: { ...DEFAULT_HEADERS, ...(options.headers || {}) },
          signal: controller.signal,
          redirect: 'follow'
        });
        status = response.status;
        if (!response.ok) {
          const error = new Error(`${provider} returned HTTP ${response.status}`);
          error.status = response.status;
          const retryAfter = response.headers?.get?.('retry-after');
          if (retryAfter) {
            const seconds = Number(retryAfter);
            const dateMs = Date.parse(retryAfter);
            error.retryAfterMs = Number.isFinite(seconds)
              ? Math.max(0, seconds * 1000)
              : (Number.isFinite(dateMs) ? Math.max(0, dateMs - Date.now()) : 0);
          }
          throw error;
        }
        return response.json();
      })();
      const aborted = new Promise((_, reject) => controller.signal.addEventListener('abort', () => {
        const code = context?.signal?.aborted ? 'CLIENT_ABORT' : (timedOut ? 'UPSTREAM_TIMEOUT' : 'ABORTED');
        reject(this._abortError(
          code === 'CLIENT_ABORT' ? `${provider} request was cancelled` : `${provider} timed out after ${effectiveTimeout}ms`,
          code
        ));
      }, { once: true }));
      const payload = await Promise.race([operation, aborted]);
      this._record(provider, { ok: true, status, latencyMs: this.clock() - started });
      return payload;
    } catch (error) {
      const normalized = error?.name === 'AbortError'
        ? error
        : error;
      this._tripCircuit(provider, normalized);
      this._record(provider, {
        ok: false,
        status,
        latencyMs: this.clock() - started,
        error: normalized
      });
      throw normalized;
    } finally {
      clearTimeout(timer);
      if (context?.signal) context.signal.removeEventListener('abort', externalAbort);
    }
  }

  _setCache(symbol, quote) {
    if (!quote) return;
    const previous = this.cache.get(symbol)?.value;
    const value = {
      ...quote,
      closes: normalizeCloses(quote.closes?.length ? quote.closes : (previous?.closes || []))
    };
    this.cache.delete(symbol);
    this.cache.set(symbol, { savedAt: this.now(), value });
    this.negativeCache.delete(symbol);
    while (this.cache.size > this.maxCacheEntries) {
      this.cache.delete(this.cache.keys().next().value);
    }
  }

  _cacheValue(symbol, maxAgeMs) {
    return this._cacheLookup(symbol, maxAgeMs)?.value || null;
  }

  _cacheLookup(symbol, maxAgeMs) {
    const entry = this.cache.get(symbol);
    if (!entry || this.now() - entry.savedAt > maxAgeMs) return null;
    this.cache.delete(symbol);
    this.cache.set(symbol, entry);
    return {
      savedAt: entry.savedAt,
      ageMs: Math.max(0, this.now() - entry.savedAt),
      value: { ...entry.value, closes: [...(entry.value.closes || [])] }
    };
  }

  _isNegativeCached(symbol) {
    const expiresAt = this.negativeCache.get(symbol);
    if (!expiresAt) return false;
    if (this.now() >= expiresAt) {
      this.negativeCache.delete(symbol);
      return false;
    }
    return true;
  }

  _setNegativeCache(symbol) {
    const now = this.now();
    for (const [key, expiresAt] of this.negativeCache) {
      if (now >= expiresAt) this.negativeCache.delete(key);
    }
    this.negativeCache.delete(symbol);
    this.negativeCache.set(symbol, now + this.negativeTtlMs);
    while (this.negativeCache.size > this.maxCacheEntries) {
      this.negativeCache.delete(this.negativeCache.keys().next().value);
    }
  }

  _mergeYahooQuote(symbol, quote) {
    const current = this._cacheValue(symbol, this.ttlMs);
    if (current?.src === 'finnhub') {
      const checkedAt = new Date(this.now()).toISOString();
      const providerComparison = compareProviders(current, quote, this.providerDivergencePct, checkedAt);
      if (providerComparison) {
        this.consensus.checks += 1;
        this.consensus.lastDifferencePct = providerComparison.differencePct;
        if (providerComparison.status === 'divergent') {
          this.consensus.divergences += 1;
          this.consensus.lastDivergenceAt = checkedAt;
        } else if (providerComparison.status === 'inconclusive') {
          this.consensus.inconclusive += 1;
        }
      }
      this._setCache(symbol, {
        ...current,
        closes: quote.closes || [],
        name: current.name || quote.name,
        exchange: current.exchange || quote.exchange,
        currency: current.currency || quote.currency,
        marketState: current.marketState && current.marketState !== 'unknown'
          ? current.marketState
          : quote.marketState,
        providerComparison
      });
      return this._cacheValue(symbol, this.ttlMs);
    }
    this._setCache(symbol, quote);
    return quote;
  }

  _queueYahooSymbol(symbol) {
    const existing = this.yahooFlights.get(symbol);
    if (existing) {
      this.coalescing.yahooJoins += 1;
      return existing.promise;
    }
    if (this.yahooFlights.size >= this.maxInFlightEntries) {
      this.coalescing.capacityDrops += 1;
      return Promise.resolve(null);
    }

    let resolve;
    const promise = new Promise(done => { resolve = done; });
    const entry = { promise, resolve };
    this.yahooFlights.set(symbol, entry);
    this.yahooPending.set(symbol, entry);

    if (!this.yahooFlushTimer) {
      this.yahooFlushTimer = setTimeout(() => {
        this.yahooFlushTimer = null;
        void this._flushYahooBatch();
      }, this.yahooBatchWindowMs);
    }
    return promise;
  }

  async _flushYahooBatch() {
    if (!this.yahooPending.size) return;
    const batch = this.yahooPending;
    this.yahooPending = new Map();
    const symbols = [...batch.keys()];
    const context = this._sharedContext();
    this.coalescing.yahooBatches += 1;
    this.coalescing.yahooUniqueFetched += symbols.length;

    const task = this.yahooQueue.then(() => (
      this._contextActive(context) ? this._yahooSpark(symbols, context) : new Map()
    ));
    this.yahooQueue = task.then(() => undefined, () => undefined);

    let result;
    try {
      result = await this._raceContext(task, context);
    } catch (_) {
      result = new Map();
    }

    for (const [symbol, entry] of batch) {
      const quote = result.get(symbol) || null;
      let merged = null;
      try {
        merged = quote ? this._mergeYahooQuote(symbol, quote) : null;
      } catch (_) {
        merged = null;
      } finally {
        entry.resolve(merged);
        if (this.yahooFlights.get(symbol) === entry) this.yahooFlights.delete(symbol);
      }
    }
  }

  yahooSpark(symbols, context) {
    if (!this._contextActive(context)) {
      return Promise.reject(this._abortError('market data deadline reached', context?.signal?.aborted ? 'CLIENT_ABORT' : 'DEADLINE'));
    }
    const unique = [...new Set(symbols.map(normalizeSymbol).filter(Boolean))];
    this.coalescing.yahooSymbolsRequested += unique.length;
    const combined = Promise.all(unique.map(async symbol => [symbol, await this._queueYahooSymbol(symbol)]))
      .then(entries => new Map(entries.filter(([, quote]) => quote)));
    return this._raceContext(combined, context);
  }

  async _yahooSpark(symbols, context) {
    const unique = [...new Set(symbols.map(normalizeSymbol).filter(Boolean))];
    const collected = new Map();
    let remaining = unique;

    for (const host of ['query1', 'query2']) {
      if (!remaining.length || !this._contextActive(context)) break;
      const params = new URLSearchParams({
        symbols: remaining.join(','),
        range: '3mo',
        interval: '1d'
      });
      try {
        const payload = await this._requestJson(
          `yahoo-${host}`,
          `https://${host}.finance.yahoo.com/v7/finance/spark?${params}`,
          { timeoutMs: this.yahooTimeoutMs, context }
        );
        const retrievedAt = new Date(this.now()).toISOString();
        const parsed = parseYahooSpark(payload, retrievedAt, this.now());
        for (const [symbol, quote] of parsed) collected.set(symbol, quote);
        remaining = remaining.filter(symbol => !collected.has(symbol));
      } catch (_) {
        // The next Yahoo host and independent providers are deliberate fallbacks.
      }
      if (remaining.length && this._contextActive(context)) await this.pause(300);
    }
    return collected;
  }

  _themeCacheLookup(maxAgeMs) {
    if (!this.themeCache) return null;
    const ageMs = Math.max(0, this.now() - this.themeCache.savedAt);
    if (ageMs > maxAgeMs) return null;
    return { ageMs, value: this.themeCache.value };
  }

  async _yahooThemeHistory(symbols, context) {
    const collected = new Map();
    const unique = [...new Set(symbols.map(normalizeSymbol).filter(Boolean))];
    for (let offset = 0; offset < unique.length; offset += this.themeBatchSize) {
      let remaining = unique.slice(offset, offset + this.themeBatchSize);
      for (const host of ['query1', 'query2']) {
        if (!remaining.length || !this._contextActive(context)) break;
        const requested = new Set(remaining);
        const params = new URLSearchParams({
          symbols: remaining.join(','),
          range: '2y',
          interval: '1d',
          events: 'div,splits',
          includePrePost: 'false'
        });
        try {
          const payload = await this._requestJson(
            `yahoo-${host}`,
            `https://${host}.finance.yahoo.com/v7/finance/spark?${params}`,
            { timeoutMs: this.themeTimeoutMs, context }
          );
          const parsed = parseYahooThemeHistory(payload, this.now());
          for (const [symbol, history] of parsed) {
            if (requested.has(symbol)) collected.set(symbol, history);
          }
          remaining = remaining.filter(symbol => !collected.has(symbol));
        } catch (_) {
          // One batch against the second Yahoo host is the only retry. Individual
          // symbol retries would create an expensive N+1 pattern on Render.
        }
        if (remaining.length && this._contextActive(context)) await this.pause(250);
      }
    }
    return collected;
  }

  async _refreshThemes(context) {
    const symbols = [...new Set(THEME_CATALOG.flatMap(entry => entry.members.map(member => member.symbol)))];
    const task = this.yahooQueue.then(() => this._yahooThemeHistory(symbols, context));
    this.yahooQueue = task.then(() => undefined, () => undefined);
    const histories = await this._raceContext(task, context);
    return buildThemePayload(histories, new Date(this.now()).toISOString());
  }

  async getThemes(options = {}) {
    const startedAt = this.clock();
    const ids = Array.isArray(options.ids) ? [...new Set(options.ids)] : null;
    const currentCache = this.themeCache;
    const freshTtl = currentCache?.value?.status === 'ok'
      ? this.themeTtlMs
      : Math.min(this.themeTtlMs, this.themePartialTtlMs);
    const fresh = this._themeCacheLookup(freshTtl);
    if (fresh) {
      return selectThemePayload(fresh.value, ids, {
        cache: 'hit',
        ageMs: fresh.ageMs,
        durationMs: this.clock() - startedAt
      });
    }

    const callerContext = {
      deadlineAt: this.clock() + this.themeDeadlineMs,
      signal: options.signal || null
    };
    let work = this.themeInFlight;
    if (!work) {
      const sharedContext = { deadlineAt: this.clock() + this.themeDeadlineMs, signal: null };
      work = Promise.resolve()
        .then(() => this._refreshThemes(sharedContext))
        .then(payload => {
          if (payload.meta.returnedSymbols > 0) {
            this.themeCache = { savedAt: this.now(), value: payload };
          }
          return payload;
        })
        .finally(() => {
          if (this.themeInFlight === work) this.themeInFlight = null;
        });
      this.themeInFlight = work;
    }

    let refreshed;
    try {
      refreshed = await this._raceContext(work, callerContext);
    } catch (error) {
      if (error?.code === 'CLIENT_ABORT') throw error;
      const stale = this._themeCacheLookup(this.themeStaleMs);
      if (stale) {
        return selectThemePayload(stale.value, ids, {
          cache: 'stale-fallback',
          stale: true,
          ageMs: stale.ageMs,
          durationMs: this.clock() - startedAt
        });
      }
      throw error;
    }

    if (refreshed.meta.returnedSymbols === 0) {
      const stale = this._themeCacheLookup(this.themeStaleMs);
      if (stale) {
        return selectThemePayload(stale.value, ids, {
          cache: 'stale-fallback',
          stale: true,
          ageMs: stale.ageMs,
          durationMs: this.clock() - startedAt
        });
      }
    }
    return selectThemePayload(refreshed, ids, {
      cache: 'refreshed',
      ageMs: 0,
      durationMs: this.clock() - startedAt
    });
  }

  async finnhubQuote(symbol, context) {
    if (!this.finnhubKey || symbol === 'JPY=X') return null;
    if (!this._contextActive(context) || this._circuitUntil('finnhub') || !this._takeFinnhubBudget()) return null;
    try {
      const params = new URLSearchParams({ symbol });
      const payload = await this._requestJson('finnhub', `https://finnhub.io/api/v1/quote?${params}`, {
        timeoutMs: this.finnhubTimeoutMs,
        context,
        headers: { 'X-Finnhub-Token': this.finnhubKey }
      });
      const price = parseNumber(payload?.c);
      if (!price || price <= 0) return null;
      const previousClose = parseNumber(payload?.pc);
      return {
        price,
        previousClose,
        changePct: previousClose ? +(((price / previousClose) - 1) * 100).toFixed(2) : +(parseNumber(payload?.dp) || 0).toFixed(2),
        at: isoFromUnix(payload?.t, new Date(this.now()).toISOString()),
        retrievedAt: new Date(this.now()).toISOString(),
        closes: [],
        currency: 'USD',
        exchange: null,
        name: null,
        marketState: 'unknown',
        delayed: false,
        src: 'finnhub'
      };
    } catch (_) {
      return null;
    }
  }

  async nasdaqQuote(symbol, context) {
    if (!/^[A-Z0-9.\-]{1,12}$/.test(symbol)) return null;
    for (const assetClass of ['stocks', 'etf']) {
      if (!this._contextActive(context)) return null;
      try {
        const payload = await this._requestJson(
          'nasdaq',
          `https://api.nasdaq.com/api/quote/${encodeURIComponent(symbol)}/info?assetclass=${assetClass}`,
          { timeoutMs: this.nasdaqTimeoutMs, context }
        );
        const data = payload?.data;
        const primary = data?.primaryData;
        const price = parseNumber(primary?.lastSalePrice);
        if (!data || !price) continue;
        const changePct = parseNumber(primary?.percentageChange) || 0;
        const previousClose = changePct === -100 ? null : price / (1 + changePct / 100);
        const retrievedAt = new Date(this.now()).toISOString();
        const tradeTime = Date.parse(primary?.lastTradeTimestamp || '');
        return {
          price,
          changePct: +changePct.toFixed(2),
          previousClose: previousClose == null ? null : +previousClose.toFixed(4),
          at: Number.isFinite(tradeTime) ? new Date(tradeTime).toISOString() : retrievedAt,
          retrievedAt,
          closes: [],
          currency: 'USD',
          exchange: data.exchange || null,
          name: data.companyName || null,
          marketState: String(data.marketStatus || 'unknown').toLowerCase(),
          delayed: primary.isRealTime === false || String(primary.isRealTime).toLowerCase() === 'false',
          src: 'nasdaq'
        };
      } catch (_) {
        // Some ETFs return no data for the stocks asset class, so try the next class.
      }
    }
    return null;
  }

  async fallbackFx(context) {
    if (!this._contextActive(context)) return null;
    try {
      const payload = await this._requestJson(
        'frankfurter',
        'https://api.frankfurter.dev/v2/rates?base=USD&quotes=JPY&providers=ECB',
        { timeoutMs: Math.min(3_000, this.timeoutMs), context }
      );
      const rate = Array.isArray(payload) ? payload[0] : null;
      const price = parseNumber(rate?.rate);
      if (price) {
        const retrievedAt = new Date(this.now()).toISOString();
        return {
          price,
          changePct: 0,
          previousClose: null,
          at: rate.date ? new Date(`${rate.date}T00:00:00Z`).toISOString() : retrievedAt,
          retrievedAt,
          closes: [],
          currency: 'JPY',
          exchange: 'ECB reference rate',
          name: 'USD/JPY',
          marketState: 'reference',
          delayed: true,
          src: 'frankfurter'
        };
      }
    } catch (_) {
      // Continue to the second independent FX fallback.
    }

    if (!this._contextActive(context)) return null;
    try {
      const payload = await this._requestJson('open-er-api', 'https://open.er-api.com/v6/latest/USD', {
        timeoutMs: Math.min(3_000, this.timeoutMs),
        context
      });
      const price = parseNumber(payload?.rates?.JPY);
      if (!price || payload?.result !== 'success') return null;
      const retrievedAt = new Date(this.now()).toISOString();
      return {
        price,
        changePct: 0,
        previousClose: null,
        at: isoFromUnix(payload.time_last_update_unix, retrievedAt),
        retrievedAt,
        closes: [],
        currency: 'JPY',
        exchange: 'ExchangeRate-API reference rate',
        name: 'USD/JPY',
        marketState: 'reference',
        delayed: true,
        src: 'open-er-api'
      };
    } catch (_) {
      return null;
    }
  }

  async _loadMissing(symbols, context) {
    // A configured official provider is always preferred. Each symbol has one
    // provider flight, even when callers requested different overlapping sets.
    if (this.finnhubKey && this._contextActive(context)) {
      const stockSymbols = symbols.filter(symbol => symbol !== 'JPY=X');
      await mapLimit(stockSymbols, 3, symbol => this._sharedQuote(
        'finnhub',
        symbol,
        sharedContext => this.finnhubQuote(symbol, sharedContext),
        context
      ));
    }

    // Yahoo also supplies chart history when Finnhub supplied the live quote.
    // Its short batching window unions overlapping request sets, while the
    // symbol-flight map lets later callers join a batch already in progress.
    const yahooTargets = symbols.filter(symbol => {
      const current = this._cacheValue(symbol, this.ttlMs);
      return !current || (symbol !== 'JPY=X' && (current.closes || []).length < 2);
    });
    if (yahooTargets.length && this._contextActive(context)) {
      try { await this.yahooSpark(yahooTargets, context); }
      catch (error) {
        if (error?.code === 'CLIENT_ABORT' || error?.code === 'DEADLINE') throw error;
      }
    }

    let missing = symbols.filter(symbol => !this._cacheValue(symbol, this.ttlMs));
    const fxMissing = missing.includes('JPY=X');
    missing = missing.filter(symbol => symbol !== 'JPY=X');

    // FX is more important than a slow per-symbol fallback, so rescue it first.
    if (fxMissing && !this._cacheValue('JPY=X', this.ttlMs) && this._contextActive(context)) {
      await this._sharedQuote(
        'fx-fallback',
        'JPY=X',
        sharedContext => this.fallbackFx(sharedContext),
        context
      );
    }

    const nasdaqSymbols = missing.slice(0, this.nasdaqMaxSymbols);
    if (nasdaqSymbols.length && this._contextActive(context)) {
      await mapLimit(nasdaqSymbols, 2, symbol => this._sharedQuote(
        'nasdaq',
        symbol,
        sharedContext => this.nasdaqQuote(symbol, sharedContext),
        context
      ));
    }

    if (this._contextActive(context)) {
      for (const symbol of symbols) {
        if (!this._cacheValue(symbol, this.ttlMs)) this._setNegativeCache(symbol);
      }
    }
  }

  async getSnapshot(symbols, options = {}) {
    const deadlineStarted = this.clock();
    const context = {
      deadlineAt: deadlineStarted + this.deadlineMs,
      signal: options.signal || null
    };
    const unique = [...new Set(symbols.map(normalizeSymbol).filter(Boolean))];
    const initialFresh = new Set(unique.filter(symbol => this._cacheLookup(symbol, this.ttlMs)));
    const negativeHits = new Set(unique.filter(symbol => !initialFresh.has(symbol) && this._isNegativeCached(symbol)));
    const missing = unique.filter(symbol => !initialFresh.has(symbol) && !negativeHits.has(symbol));
    const coalescingStarted = { ...this.coalescing };
    let deadlineExceeded = false;
    let cancelled = false;
    if (missing.length && this._contextActive(context)) {
      try {
        await this._loadMissing(missing, context);
      } catch (error) {
        deadlineExceeded = error?.code === 'DEADLINE' || this.clock() >= context.deadlineAt;
        cancelled = error?.code === 'CLIENT_ABORT' || Boolean(context.signal?.aborted);
      }
    } else if (context.signal?.aborted) {
      cancelled = true;
    }
    if (!deadlineExceeded && this.clock() >= context.deadlineAt) {
      deadlineExceeded = missing.some(symbol => !this._cacheValue(symbol, this.ttlMs));
    }

    const quotes = {};
    const errors = [];
    const stale = [];
    const symbolDiagnostics = {};
    let cached = 0;
    let fx = null;
    let refreshed = 0;
    let staleFallbacks = 0;
    let fresh = 0;
    let live = 0;
    let closeValid = 0;
    let aged = 0;
    let reference = 0;
    let unverified = 0;
    let consensusWarnings = 0;

    for (const symbol of unique) {
      let lookup = this._cacheLookup(symbol, this.ttlMs);
      let quote = lookup?.value || null;
      let cacheState = initialFresh.has(symbol) ? 'hit' : 'refreshed';
      if (quote) {
        if (initialFresh.has(symbol)) cached += 1;
        else refreshed += 1;
      } else {
        lookup = this._cacheLookup(symbol, this.staleMs);
        quote = lookup?.value || null;
        if (quote) {
          quote.stale = true;
          cacheState = 'stale-fallback';
          staleFallbacks += 1;
          stale.push(symbol);
        }
      }

      if (!quote) {
        errors.push(symbol);
        symbolDiagnostics[symbol] = {
          status: 'unavailable',
          source: null,
          cacheState: negativeHits.has(symbol) ? 'negative-cache' : 'miss',
          cacheAgeMs: null,
          quoteAgeMs: null,
          retrievalAgeMs: null,
          transportAgeMs: null,
          transportFresh: false,
          marketRecency: 'unknown',
          marketState: 'unknown',
          delayed: false,
          providerConsensus: 'not-checked'
        };
        continue;
      }

      const freshness = quoteFreshness(quote, cacheState, lookup?.ageMs ?? null, this.now(), this.ttlMs);
      if (['live', 'previous-close-valid'].includes(freshness.status)) fresh += 1;
      if (freshness.status === 'live') live += 1;
      if (freshness.status === 'previous-close-valid') closeValid += 1;
      if (freshness.status === 'stale' && cacheState !== 'stale-fallback') aged += 1;
      if (freshness.status === 'reference') reference += 1;
      if (freshness.status === 'unverified') unverified += 1;
      if (quote.providerComparison?.status === 'divergent') consensusWarnings += 1;
      quote = {
        ...quote,
        closes: normalizeCloses(quote.closes),
        freshness: freshness.status,
        ageMs: freshness.quoteAgeMs,
        cacheState
      };
      symbolDiagnostics[symbol] = {
        status: freshness.status,
        source: quote.src || null,
        cacheState,
        cacheAgeMs: freshness.cacheAgeMs,
        quoteAgeMs: freshness.quoteAgeMs,
        retrievalAgeMs: freshness.retrievalAgeMs,
        transportAgeMs: freshness.transportAgeMs,
        transportFresh: freshness.transportFresh,
        marketRecency: freshness.marketRecency,
        marketState: freshness.marketState,
        delayed: Boolean(quote.delayed),
        providerConsensus: quote.providerComparison?.status || 'not-checked'
      };

      if (symbol === 'JPY=X') {
        fx = {
          usdJpy: Math.round(quote.price * 100) / 100,
          price: quote.price,
          changePct: quote.changePct,
          at: quote.at,
          retrievedAt: quote.retrievedAt,
          delayed: quote.delayed,
          stale: Boolean(quote.stale),
          src: quote.src,
          closes: [...quote.closes],
          currency: quote.currency || 'JPY',
          exchange: quote.exchange || null,
          name: quote.name || 'USD/JPY',
          marketState: quote.marketState || 'unknown',
          freshness: freshness.status,
          ageMs: freshness.quoteAgeMs,
          transportFresh: freshness.transportFresh,
          cacheState
        };
      } else {
        quotes[symbol] = quote;
      }
    }

    const providerSources = [...new Set([
      ...Object.values(quotes).map(quote => quote.src),
      fx?.src
    ].filter(Boolean))];

    const returned = Object.keys(quotes).length + (fx ? 1 : 0);
    const baseStatus = errors.length
      ? (returned ? 'partial' : 'error')
      : (stale.length ? 'partial' : 'ok');
    const delayed = Object.values(quotes).filter(quote => quote.delayed).length + (fx?.delayed ? 1 : 0);
    const coveragePct = unique.length ? Math.round((returned / unique.length) * 100) : 100;
    const status = baseStatus === 'error'
      ? 'error'
      : (baseStatus === 'partial' || aged || delayed || consensusWarnings || unverified || reference ? 'partial' : 'ok');
    const grade = status === 'error'
      ? 'unavailable'
      : (stale.length
          ? 'stale'
          : (errors.length
              ? 'partial'
              : (consensusWarnings
                  ? 'divergent'
                  : (aged
                      ? 'aged'
                      : (delayed ? 'delayed' : (unverified ? 'unverified' : (reference ? 'reference' : (live === returned ? 'live' : (closeValid === returned ? 'close-valid' : 'mixed-valid')))))))));
    const coalescingDelta = {};
    for (const key of Object.keys(this.coalescing)) {
      coalescingDelta[key] = Math.max(0, this.coalescing[key] - (coalescingStarted[key] || 0));
    }
    const activeCircuits = [...this.circuits.entries()]
      .filter(([, until]) => this.clock() < until)
      .map(([provider]) => provider)
      .sort();

    return {
      quotes,
      fx,
      errors,
      stale,
      meta: {
        status,
        requested: unique.length,
        returned,
        cached,
        sources: providerSources,
        durationMs: this.clock() - deadlineStarted,
        deadlineMs: this.deadlineMs,
        deadlineExceeded,
        cancelled,
        quality: {
          coveragePct,
          fresh,
          live,
          closeValid,
          stale: stale.length,
          failed: errors.length,
          delayed,
          aged,
          reference,
          unverified,
          consensusWarnings,
          grade
        },
        symbols: symbolDiagnostics,
        delivery: {
          cache: {
            hits: cached,
            refreshed,
            staleFallbacks,
            negativeHits: negativeHits.size
          },
          upstream: coalescingDelta,
          activeCircuits
        }
      },
      at: new Date(this.now()).toISOString()
    };
  }

  status() {
    const providers = {};
    for (const [name, value] of this.stats) {
      const openUntil = this._circuitUntil(name);
      providers[name] = {
        ...value,
        successRatePct: value.requests ? Math.round((value.successes / value.requests) * 100) : 100,
        health: openUntil ? 'circuit-open' : (value.lastError ? 'degraded' : 'healthy')
      };
    }
    const circuits = {};
    for (const [name, until] of this.circuits) {
      if (this.clock() < until) circuits[name] = new Date(until).toISOString();
    }
    const cacheAges = [...this.cache.values()].map(entry => Math.max(0, this.now() - entry.savedAt));
    const freshCacheEntries = cacheAges.filter(age => age <= this.ttlMs).length;
    const staleCacheEntries = cacheAges.filter(age => age > this.ttlMs && age <= this.staleMs).length;
    const expiredCacheEntries = cacheAges.filter(age => age > this.staleMs).length;
    const themeCacheAgeMs = this.themeCache ? Math.max(0, this.now() - this.themeCache.savedAt) : null;
    const themeFreshTtlMs = this.themeCache?.value?.status === 'ok'
      ? this.themeTtlMs
      : Math.min(this.themeTtlMs, this.themePartialTtlMs);
    return {
      cacheEntries: this.cache.size,
      cache: {
        freshEntries: freshCacheEntries,
        staleAvailableEntries: staleCacheEntries,
        expiredEntries: expiredCacheEntries,
        oldestAgeMs: cacheAges.length ? Math.max(...cacheAges) : null
      },
      negativeCacheEntries: this.negativeCache.size,
      inFlight: this.inFlight.size + this.yahooFlights.size,
      ttlMs: this.ttlMs,
      staleTtlMs: this.staleMs,
      negativeTtlMs: this.negativeTtlMs,
      deadlineMs: this.deadlineMs,
      yahooBatchWindowMs: this.yahooBatchWindowMs,
      maxInFlightEntries: this.maxInFlightEntries,
      nasdaqMaxSymbols: this.nasdaqMaxSymbols,
      providerDivergencePct: this.providerDivergencePct,
      themes: {
        catalogSize: THEME_CATALOG.length,
        symbols: new Set(THEME_CATALOG.flatMap(entry => entry.members.map(member => member.symbol))).size,
        cacheState: this.themeCache
          ? (themeCacheAgeMs <= themeFreshTtlMs ? 'fresh' : 'stale-available')
          : 'empty',
        cacheAgeMs: themeCacheAgeMs,
        inFlight: Boolean(this.themeInFlight),
        ttlMs: this.themeTtlMs,
        partialTtlMs: this.themePartialTtlMs,
        staleTtlMs: this.themeStaleMs,
        deadlineMs: this.themeDeadlineMs,
        batchSize: this.themeBatchSize
      },
      finnhubBudget: {
        used: this.finnhubBudget.count,
        limit: this.finnhubCallsPerMinute,
        resetAt: new Date(this.finnhubBudget.startedAt + 60_000).toISOString()
      },
      coalescing: {
        ...this.coalescing,
        providerInFlight: this.inFlight.size,
        yahooInFlight: this.yahooFlights.size,
        yahooPending: this.yahooPending.size
      },
      consensus: { ...this.consensus },
      circuits,
      providers
    };
  }
}

module.exports = {
  MarketDataService,
  THEME_CATALOG,
  THEME_CATALOG_VERSION,
  THEME_PERIODS,
  buildThemePayload,
  calculatePeriodPerformance,
  compareProviders,
  inferMarketState,
  mapLimit,
  normalizeCloses,
  normalizeHistoryPoints,
  normalizeSymbol,
  parseNumber,
  parseYahooSpark,
  parseYahooThemeHistory,
  previousCloseFromSeries,
  quoteFromChart,
  quoteFreshness,
  timestampAgeMs
};
