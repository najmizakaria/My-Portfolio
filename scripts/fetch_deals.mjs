// Fetches live Steam game prices (MYR), Steam sales/freebies, and Epic Games free games.
// Zero dependencies — uses built-in fetch (Node.js 20+).
// Run locally: node scripts/fetch_deals.mjs

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = resolve(__dirname, '../data/deals.json');
const OUTPUT_JS_PATH = resolve(__dirname, '../data/deals.js');

const REGION = 'MY';
const STEAM_CC = 'my';
const CURRENCY = 'MYR';
const REQUEST_TIMEOUT_MS = 15000;
const USER_AGENT = 'najmizakaria-portfolio-deals/1.0 (+https://github.com/najmizakaria/My-Portfolio)';

// Edit this list to pin your favorite Steam games on hobby.html.
const STEAM_WATCHLIST = [
  { appId: 1091500, title: 'Cyberpunk 2077' },
  { appId: 1245620, title: 'ELDEN RING' },
  { appId: 1174180, title: 'Red Dead Redemption 2' },
  { appId: 1086940, title: "Baldur's Gate 3" },
  { appId: 413150, title: 'Stardew Valley' },
  { appId: 105600, title: 'Terraria' },
  { appId: 367520, title: 'Hollow Knight' },
  { appId: 271590, title: 'Grand Theft Auto V Legacy' },
  { appId: 1687950, title: 'Persona 5 Royal' },
];

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }

  return res.json();
}

function centsToAmount(cents) {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return null;
  return Number((cents / 100).toFixed(2));
}

function formatMYR(amount) {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '';
  if (amount === 0) return 'Free';
  return `RM${amount.toFixed(2)}`;
}

function safeHttpsUrl(raw, fallback) {
  if (typeof raw === 'string' && /^https:\/\//i.test(raw)) {
    return raw;
  }
  return fallback;
}

function normalizeSteamItem(item, source) {
  if (!item || !item.id || !item.name) return null;

  const originalPrice = centsToAmount(item.original_price);
  const finalPrice = centsToAmount(item.final_price);
  const discountPercent = Number(item.discount_percent || 0);
  const isFree = finalPrice === 0 && (originalPrice === null || originalPrice >= 0);

  return {
    id: `steam-${item.id}`,
    appId: item.id,
    store: 'steam',
    source,
    title: String(item.name).trim(),
    currency: CURRENCY,
    originalPrice,
    finalPrice,
    originalFormatted:
      originalPrice && originalPrice > 0 ? formatMYR(originalPrice) : formatMYR(finalPrice),
    finalFormatted: isFree ? 'Free' : formatMYR(finalPrice),
    discountPercent,
    isFree,
    endsAt:
      typeof item.discount_expiration === 'number' && item.discount_expiration > 0
        ? new Date(item.discount_expiration * 1000).toISOString()
        : null,
    image: safeHttpsUrl(
      item.large_capsule_image || item.header_image || item.small_capsule_image,
      `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${item.id}/header.jpg`
    ),
    url: `https://store.steampowered.com/app/${item.id}/`,
  };
}

function dedupeById(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

async function fetchSteamFeatured() {
  const url = `https://store.steampowered.com/api/featuredcategories?cc=${STEAM_CC}&l=english`;
  const data = await fetchJson(url);

  const specialsRaw = Array.isArray(data?.specials?.items) ? data.specials.items : [];
  const topSellersRaw = Array.isArray(data?.top_sellers?.items) ? data.top_sellers.items : [];

  const specials = dedupeById(
    specialsRaw
      .filter((item) => item && item.type === 0) // apps/games only (skip bundles/DLC noise if needed)
      .map((item) => normalizeSteamItem(item, 'specials'))
  );

  // Fall back to all specials if Steam didn't tag type === 0
  const finalSpecials =
    specials.length > 0
      ? specials
      : dedupeById(specialsRaw.map((item) => normalizeSteamItem(item, 'specials')));

  const freeNow = finalSpecials.filter(
    (item) => item.discountPercent >= 100 || (item.finalPrice === 0 && (item.originalPrice ?? 0) > 0)
  );

  const topSellers = dedupeById(
    topSellersRaw
      .map((item) => normalizeSteamItem(item, 'top_sellers'))
      .filter((item) => item && (item.finalPrice !== null || item.isFree))
  );

  return {
    steamSpecials: finalSpecials,
    steamTopSellers: topSellers,
    steamFreeNow: freeNow,
  };
}

async function fetchSteamWatchlist() {
  if (!STEAM_WATCHLIST.length) return [];

  // Steam allows multi-appid queries only with filters=price_overview.
  const ids = STEAM_WATCHLIST.map((game) => game.appId).join(',');
  const url = `https://store.steampowered.com/api/appdetails?appids=${ids}&cc=${STEAM_CC}&l=english&filters=price_overview`;
  const data = await fetchJson(url);

  const results = [];
  for (const game of STEAM_WATCHLIST) {
    const entry = data?.[String(game.appId)];
    if (!entry?.success) continue;

    const overview = entry.data?.price_overview;
    if (!overview) continue;

    const originalPrice = centsToAmount(overview.initial);
    const finalPrice = centsToAmount(overview.final);
    const discountPercent = Number(overview.discount_percent || 0);

    results.push({
      id: `steam-${game.appId}`,
      appId: game.appId,
      store: 'steam',
      source: 'watchlist',
      title: game.title,
      currency: overview.currency || CURRENCY,
      originalPrice,
      finalPrice,
      originalFormatted: overview.initial_formatted || formatMYR(originalPrice ?? finalPrice),
      finalFormatted:
        overview.final_formatted || (finalPrice === 0 ? 'Free' : formatMYR(finalPrice)),
      discountPercent,
      isFree: finalPrice === 0,
      endsAt: null,
      image: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.appId}/capsule_616x353.jpg`,
      url: `https://store.steampowered.com/app/${game.appId}/`,
    });
  }

  return results;
}

function pickEpicImage(keyImages = []) {
  const priority = ['OfferImageWide', 'DieselStoreFrontWide', 'DieselGameBoxWide', 'Thumbnail'];
  for (const type of priority) {
    const match = keyImages.find((img) => img?.type === type && typeof img?.url === 'string');
    if (match?.url) return safeHttpsUrl(match.url, '');
  }
  const anyImg = keyImages.find((img) => typeof img?.url === 'string');
  return anyImg?.url ? safeHttpsUrl(anyImg.url, '') : '';
}

function isValidSlug(value) {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9\-_/]*$/i.test(value.trim());
}

function pickEpicSlug(el) {
  const candidates = [
    el?.offerMappings?.find((m) => isValidSlug(m?.pageSlug))?.pageSlug,
    el?.catalogNs?.mappings?.find((m) => isValidSlug(m?.pageSlug))?.pageSlug,
    el?.productSlug,
    el?.urlSlug,
  ];
  return candidates.find((c) => isValidSlug(c)) || '';
}

function normalizeEpicGame(el, offer, status) {
  const totalPrice = el?.price?.totalPrice || {};
  const fmtPrice = totalPrice?.fmtPrice || {};
  const currencyCode = totalPrice?.currencyCode || CURRENCY;
  const decimals = Number(totalPrice?.currencyInfo?.decimals ?? 2);
  const divisor = 10 ** decimals;
  const originalRaw =
    typeof totalPrice?.originalPrice === 'number' ? totalPrice.originalPrice / divisor : null;

  const slug = pickEpicSlug(el);
  const cleanSlug = slug.replace(/^\/+|\/+$/g, '').split('/')[0];
  const url = cleanSlug
    ? `https://store.epicgames.com/en-US/p/${encodeURIComponent(cleanSlug)}`
    : 'https://store.epicgames.com/en-US/free-games';

  const originalFormatted =
    fmtPrice.originalPrice && fmtPrice.originalPrice !== '0'
      ? fmtPrice.originalPrice
      : originalRaw && originalRaw > 0
        ? currencyCode === 'MYR'
          ? formatMYR(originalRaw)
          : `${currencyCode} ${originalRaw.toFixed(2)}`
        : '';

  const rawDesc = typeof el.description === 'string' ? el.description.trim() : '';
  const title = String(el.title || 'Untitled').trim();

  return {
    id: `epic-${el.id || el.title}`,
    store: 'epic',
    source: status,
    title,
    currency: currencyCode,
    originalPrice: originalRaw,
    finalPrice: 0,
    originalFormatted,
    finalFormatted: 'Free',
    discountPercent: 100,
    isFree: true,
    startsAt: offer?.startDate || null,
    endsAt: offer?.endDate || null,
    image: pickEpicImage(el.keyImages),
    url,
    description: rawDesc && rawDesc.toLowerCase() !== title.toLowerCase() ? rawDesc : '',
  };
}

async function fetchEpicFreeGames() {
  const url = `https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=${REGION}&allowCountries=${REGION}`;
  const data = await fetchJson(url);
  const elements = data?.data?.Catalog?.searchStore?.elements;
  if (!Array.isArray(elements)) {
    return { epicFreeNow: [], epicUpcoming: [] };
  }

  const nowMs = Date.now();
  const epicFreeNow = [];
  const epicUpcoming = [];

  for (const el of elements) {
    if (!el || !el.promotions) continue;

    const activeOffers = (el.promotions.promotionalOffers || []).flatMap(
      (group) => group?.promotionalOffers || []
    );
    const activeFree = activeOffers.find((offer) => {
      if (!offer || offer.discountSetting?.discountPercentage !== 0) return false;
      const start = Date.parse(offer.startDate || '');
      const end = Date.parse(offer.endDate || '');
      return Number.isFinite(start) && Number.isFinite(end) && start <= nowMs && nowMs < end;
    });

    if (activeFree) {
      epicFreeNow.push(normalizeEpicGame(el, activeFree, 'free_now'));
      continue;
    }

    const upcomingOffers = (el.promotions.upcomingPromotionalOffers || []).flatMap(
      (group) => group?.promotionalOffers || []
    );
    const nextFree = upcomingOffers.find((offer) => {
      if (!offer || offer.discountSetting?.discountPercentage !== 0) return false;
      const start = Date.parse(offer.startDate || '');
      return Number.isFinite(start) && start > nowMs;
    });

    if (nextFree) {
      epicUpcoming.push(normalizeEpicGame(el, nextFree, 'free_upcoming'));
    }
  }

  epicUpcoming.sort((a, b) => Date.parse(a.startsAt || '') - Date.parse(b.startsAt || ''));

  return {
    epicFreeNow: dedupeById(epicFreeNow),
    epicUpcoming: dedupeById(epicUpcoming),
  };
}

async function readExisting() {
  try {
    const raw = await readFile(OUTPUT_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function main() {
  const previous = await readExisting();
  let updatedSources = 0;

  let steamSpecials = previous?.steamSpecials || [];
  let steamTopSellers = previous?.steamTopSellers || [];
  let steamFreeNow = (previous?.freeNow || []).filter((item) => item.store === 'steam');
  let steamWatchlist = previous?.steamWatchlist || [];
  let epicFreeNow = (previous?.freeNow || []).filter((item) => item.store === 'epic');
  let epicUpcoming = previous?.freeUpcoming || [];

  const [featuredRes, watchlistRes, epicRes] = await Promise.allSettled([
    fetchSteamFeatured(),
    fetchSteamWatchlist(),
    fetchEpicFreeGames(),
  ]);

  if (featuredRes.status === 'fulfilled') {
    steamSpecials = featuredRes.value.steamSpecials;
    steamTopSellers = featuredRes.value.steamTopSellers;
    steamFreeNow = featuredRes.value.steamFreeNow;
    updatedSources += 1;
    console.log(
      `Steam featured: ${steamSpecials.length} specials, ${steamTopSellers.length} top sellers, ${steamFreeNow.length} freebies`
    );
  } else {
    console.warn('Steam featured fetch failed:', featuredRes.reason?.message || featuredRes.reason);
  }

  if (watchlistRes.status === 'fulfilled') {
    steamWatchlist = watchlistRes.value;
    updatedSources += 1;
    console.log(`Steam watchlist: ${steamWatchlist.length} games`);
  } else {
    console.warn('Steam watchlist fetch failed:', watchlistRes.reason?.message || watchlistRes.reason);
  }

  if (epicRes.status === 'fulfilled') {
    epicFreeNow = epicRes.value.epicFreeNow;
    epicUpcoming = epicRes.value.epicUpcoming;
    updatedSources += 1;
    console.log(`Epic freebies: ${epicFreeNow.length} active, ${epicUpcoming.length} upcoming`);
  } else {
    console.warn('Epic freebies fetch failed:', epicRes.reason?.message || epicRes.reason);
  }

  if (updatedSources === 0) {
    console.error('All data sources failed. Leaving previous data/deals.json unchanged.');
    process.exitCode = 1;
    return;
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    currency: CURRENCY,
    region: REGION,
    freeNow: dedupeById([...epicFreeNow, ...steamFreeNow]),
    freeUpcoming: dedupeById(epicUpcoming),
    steamSpecials,
    steamTopSellers,
    steamWatchlist,
  };

  await mkdir(dirname(OUTPUT_PATH), { recursive: true });
  const jsonText = `${JSON.stringify(payload, null, 2)}\n`;
  await writeFile(OUTPUT_PATH, jsonText, 'utf8');
  await writeFile(OUTPUT_JS_PATH, `window.__DEALS_DATA__ = ${jsonText.trimEnd()};\n`, 'utf8');
  console.log(`Saved ${OUTPUT_PATH} and ${OUTPUT_JS_PATH}`);
}

main().catch((err) => {
  console.error('Unexpected error in fetch_deals.mjs:', err);
  process.exitCode = 1;
});
