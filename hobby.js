// Renders the gg.deals-inspired Hobby page in the portfolio's original light theme.
// Primary source: data/deals.json (updated every 6 hours via GitHub Actions, MYR prices).
// Automatic fallback: CheapShark public CORS API (USD) if local snapshot cannot be loaded.

(function () {
  const popularTrack = document.getElementById('popular-track');
  const popularPrev = document.getElementById('popular-prev');
  const popularNext = document.getElementById('popular-next');
  const freeList = document.getElementById('free-games-list');
  const bestList = document.getElementById('best-deals-list');
  const watchlistList = document.getElementById('watchlist-list');
  const topSellersList = document.getElementById('top-sellers-list');

  const filteredSection = document.getElementById('filtered-section');
  const filteredHeading = document.getElementById('filtered-heading');
  const filteredCount = document.getElementById('filtered-count');
  const filteredList = document.getElementById('filtered-list');
  const clearFilterBtn = document.getElementById('clear-filter-btn');

  const metaRegion = document.getElementById('meta-region');
  const metaUpdated = document.getElementById('meta-updated');
  const noticeEl = document.getElementById('source-notice');
  const budgetTabLabel = document.getElementById('budget-tab-label');
  const searchInput = document.getElementById('deals-search');
  const sortSelect = document.getElementById('deals-sort');
  const filterPills = Array.from(document.querySelectorAll('.gg-pill'));

  if (!popularTrack || !freeList || !bestList) return;

  const state = {
    currency: 'MYR',
    region: 'MY',
    filter: 'all',
    search: '',
    sort: 'default',
    freeNow: [],
    freeUpcoming: [],
    specials: [],
    topSellers: [],
    watchlist: [],
    allSteam: [],
    allGames: [],
  };

  function safeUrl(raw, fallback) {
    if (typeof raw === 'string' && /^https:\/\//i.test(raw)) return raw;
    return fallback;
  }

  function makeEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  function formatDateMYT(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-MY', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kuala_Lumpur',
    }).format(d);
  }

  function formatShortDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-MY', {
      day: 'numeric',
      month: 'short',
      timeZone: 'Asia/Kuala_Lumpur',
    }).format(d);
  }

  function showNotice(text, variant) {
    if (!noticeEl) return;
    if (!text) {
      noticeEl.hidden = true;
      return;
    }
    noticeEl.textContent = text;
    noticeEl.className = 'hobby-notice';
    if (variant) noticeEl.classList.add(variant);
    noticeEl.hidden = false;
  }

  function mergeById(groups) {
    const map = new Map();
    for (const { list, tag } of groups) {
      for (const item of list || []) {
        if (!item || !item.id) continue;
        const existing = map.get(item.id);
        if (!existing) {
          map.set(item.id, { ...item, tags: [tag] });
        } else {
          if (!existing.tags.includes(tag)) existing.tags.push(tag);
          if ((item.discountPercent || 0) > (existing.discountPercent || 0)) {
            map.set(item.id, { ...item, tags: existing.tags });
          } else if (!existing.endsAt && item.endsAt) {
            existing.endsAt = item.endsAt;
          }
        }
      }
    }
    return Array.from(map.values());
  }

  function buildPosterFallbackChain(item) {
    const chain = [];
    if (item.appId) {
      chain.push(`https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${item.appId}/library_600x900.jpg`);
    }
    if (item.image) chain.push(safeUrl(item.image, ''));
    if (item.appId) {
      chain.push(`https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${item.appId}/header.jpg`);
    }
    return chain.filter(Boolean);
  }

  function buildRowFallbackChain(item) {
    const chain = [];
    if (item.image) chain.push(safeUrl(item.image, ''));
    if (item.appId) {
      chain.push(`https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${item.appId}/header.jpg`);
    }
    return chain.filter(Boolean);
  }

  function createFallbackImg(urls, alt) {
    if (!urls.length) return null;
    const img = document.createElement('img');
    let index = 0;
    img.src = urls[0];
    img.alt = alt;
    img.loading = 'lazy';
    img.addEventListener('error', () => {
      index += 1;
      if (index < urls.length) {
        img.src = urls[index];
      } else {
        img.remove();
      }
    });
    return img;
  }

  function createEmptyRow(title, message) {
    const box = makeEl('div', 'gg-empty-row');
    box.appendChild(makeEl('strong', '', title));
    box.appendChild(document.createTextNode(message));
    return box;
  }

  function getRowSubtext(item, mode) {
    const storeName = item.store === 'epic' ? 'Epic Games' : 'Steam';
    if (mode === 'upcoming' && item.startsAt) {
      return `${storeName} · Free ${formatDateMYT(item.startsAt)} MYT`;
    }
    if (mode === 'free') {
      return item.endsAt
        ? `${storeName} · Until ${formatDateMYT(item.endsAt)} MYT`
        : `${storeName} · Limited-time free`;
    }
    if (item.endsAt) {
      return `${storeName} · Sale ends ${formatShortDate(item.endsAt)}`;
    }
    if (item.originalFormatted && item.discountPercent > 0) {
      return `${storeName} · Was ${item.originalFormatted}`;
    }
    return storeName;
  }

  function createPosterCard(item, rank) {
    const card = makeEl('a', 'gg-poster-card');
    card.href = safeUrl(item.url, 'https://store.steampowered.com/');
    card.target = '_blank';
    card.rel = 'noopener noreferrer';

    const media = makeEl('div', 'gg-poster-media');
    const img = createFallbackImg(buildPosterFallbackChain(item), `${item.title} cover art`);
    if (img) media.appendChild(img);
    media.appendChild(makeEl('span', 'gg-rank-badge', `#${rank}`));
    card.appendChild(media);

    const body = makeEl('div', 'gg-poster-body');
    body.appendChild(makeEl('span', 'gg-poster-title', item.title));

    const priceBlock = makeEl('div', 'gg-poster-price-block');
    priceBlock.appendChild(makeEl('span', 'gg-from-label', 'From:'));

    const priceRow = makeEl('div', 'gg-poster-price-row');
    const priceText = item.isFree ? 'Free' : item.finalFormatted || item.originalFormatted || 'Check store';
    priceRow.appendChild(makeEl('span', item.isFree ? 'gg-poster-price is-free' : 'gg-poster-price', priceText));

    if (item.isFree || item.discountPercent >= 100) {
      priceRow.appendChild(makeEl('span', 'gg-badge free', 'FREE'));
    } else if (item.discountPercent > 0) {
      priceRow.appendChild(makeEl('span', 'gg-badge discount', `-${item.discountPercent}%`));
    }

    priceBlock.appendChild(priceRow);
    body.appendChild(priceBlock);
    card.appendChild(body);
    return card;
  }

  function createDealRow(item, mode) {
    const row = makeEl('a', 'gg-deal-row');
    row.href = safeUrl(
      item.url,
      item.store === 'epic' ? 'https://store.epicgames.com/en-US/free-games' : 'https://store.steampowered.com/'
    );
    row.target = '_blank';
    row.rel = 'noopener noreferrer';

    const thumb = makeEl('div', 'gg-row-thumb');
    const img = createFallbackImg(buildRowFallbackChain(item), `${item.title} artwork`);
    if (img) thumb.appendChild(img);
    row.appendChild(thumb);

    const info = makeEl('div', 'gg-row-info');
    info.appendChild(makeEl('span', 'gg-row-title', item.title));
    info.appendChild(makeEl('span', 'gg-row-meta', getRowSubtext(item, mode)));
    row.appendChild(info);

    const right = makeEl('div', 'gg-row-right');
    if (mode === 'upcoming') {
      right.appendChild(makeEl('span', 'gg-badge upcoming', 'Soon'));
      right.appendChild(makeEl('span', 'gg-row-price is-free', 'Free'));
    } else if (item.isFree || item.discountPercent >= 100) {
      right.appendChild(makeEl('span', 'gg-badge free', 'FREE'));
      right.appendChild(makeEl('span', 'gg-row-price is-free', 'Free'));
    } else {
      if (item.discountPercent > 0) {
        right.appendChild(makeEl('span', 'gg-badge discount', `-${item.discountPercent}%`));
      }
      const priceText = item.finalFormatted || item.originalFormatted || 'Check store';
      right.appendChild(makeEl('span', 'gg-row-price', priceText));
    }
    row.appendChild(right);

    return row;
  }

  function updateCarouselArrows() {
    if (!popularPrev || !popularNext) return;
    const maxScroll = Math.max(0, popularTrack.scrollWidth - popularTrack.clientWidth - 2);
    popularPrev.disabled = popularTrack.scrollLeft <= 2;
    popularNext.disabled = popularTrack.scrollLeft >= maxScroll;
  }

  function renderPopular() {
    popularTrack.replaceChildren();
    const popularPool = mergeById([
      { list: state.topSellers, tag: 'top' },
      { list: state.specials, tag: 'specials' },
      { list: state.watchlist, tag: 'watchlist' },
    ]).slice(0, 10);

    if (!popularPool.length) {
      popularTrack.appendChild(createEmptyRow('No popular games yet', 'Check back once data refreshes.'));
      updateCarouselArrows();
      return;
    }

    popularPool.forEach((item, index) => {
      popularTrack.appendChild(createPosterCard(item, index + 1));
    });

    requestAnimationFrame(updateCarouselArrows);
  }

  function renderFreeGames() {
    freeList.replaceChildren();
    if (!state.freeNow.length && !state.freeUpcoming.length) {
      freeList.appendChild(
        createEmptyRow('No free games active right now', 'Check Epic Free Games and Steam Specials directly.')
      );
      return;
    }

    state.freeNow.forEach((item) => freeList.appendChild(createDealRow(item, 'free')));
    state.freeUpcoming.forEach((item) => freeList.appendChild(createDealRow(item, 'upcoming')));
  }

  function renderBestDeals() {
    bestList.replaceChildren();
    const sorted = state.allSteam
      .filter((item) => (item.discountPercent || 0) > 0)
      .slice()
      .sort((a, b) => (b.discountPercent || 0) - (a.discountPercent || 0))
      .slice(0, 8);

    if (!sorted.length) {
      bestList.appendChild(createEmptyRow('No discounted Steam games found', 'Check Steam Specials directly.'));
      return;
    }

    sorted.forEach((item) => bestList.appendChild(createDealRow(item, 'deal')));
  }

  function renderWatchlist() {
    if (!watchlistList) return;
    watchlistList.replaceChildren();
    if (!state.watchlist.length) {
      watchlistList.appendChild(
        createEmptyRow('Watchlist is empty', 'Edit STEAM_WATCHLIST in scripts/fetch_deals.mjs to pin favorites.')
      );
      return;
    }
    state.watchlist.forEach((item) => watchlistList.appendChild(createDealRow(item, 'deal')));
  }

  function renderTopSellers() {
    if (!topSellersList) return;
    topSellersList.replaceChildren();
    if (!state.topSellers.length) {
      topSellersList.appendChild(createEmptyRow('No top sellers loaded', 'Check Steam Top Sellers directly.'));
      return;
    }
    state.topSellers.forEach((item) => topSellersList.appendChild(createDealRow(item, 'deal')));
  }

  function renderFilteredResults() {
    if (!filteredSection || !filteredList) return;
    const hasFilter = state.filter !== 'all' || state.search.trim().length > 0 || state.sort !== 'default';
    if (!hasFilter) {
      filteredSection.hidden = true;
      return;
    }

    const query = state.search.trim().toLowerCase();
    const budgetCap = state.currency === 'USD' ? 10 : 50;

    let items = state.allGames.filter((item) => {
      if (query && !item.title.toLowerCase().includes(query)) return false;
      switch (state.filter) {
        case 'steam':
          return item.store === 'steam';
        case 'epic':
          return item.store === 'epic';
        case 'sale':
          return (item.discountPercent || 0) > 0;
        case 'budget':
          return typeof item.finalPrice === 'number' && item.finalPrice <= budgetCap;
        default:
          return true;
      }
    });

    items = items.slice();
    if (state.sort === 'discount') {
      items.sort((a, b) => (b.discountPercent || 0) - (a.discountPercent || 0));
    } else if (state.sort === 'price-asc') {
      items.sort((a, b) => (a.finalPrice ?? Infinity) - (b.finalPrice ?? Infinity));
    } else if (state.sort === 'price-desc') {
      items.sort((a, b) => (b.finalPrice ?? -1) - (a.finalPrice ?? -1));
    }

    const labels = {
      all: 'Matching Games',
      steam: 'Steam Games',
      epic: 'Epic Free Games',
      sale: 'On Sale',
      budget: state.currency === 'USD' ? 'Games Under $10' : 'Games Under RM50',
    };
    if (filteredHeading) {
      filteredHeading.textContent = query ? `Search: "${state.search.trim()}"` : labels[state.filter] || 'Matching Games';
    }
    if (filteredCount) {
      filteredCount.textContent = `${items.length} ${items.length === 1 ? 'game' : 'games'}`;
    }

    filteredList.replaceChildren();
    if (!items.length) {
      filteredList.appendChild(createEmptyRow('No matching games', 'Try another filter or clear your search.'));
    } else {
      items.forEach((item) => {
        const mode = item.source === 'free_upcoming' ? 'upcoming' : item.isFree ? 'free' : 'deal';
        filteredList.appendChild(createDealRow(item, mode));
      });
    }

    filteredSection.hidden = false;
  }

  function updateMeta(updatedAt, isFallback) {
    if (metaRegion) {
      metaRegion.textContent = `Region: ${state.region} (${state.currency})`;
    }
    if (metaUpdated) {
      metaUpdated.textContent = isFallback
        ? 'Updated: Live fallback'
        : updatedAt
          ? `Updated: ${formatDateMYT(updatedAt)} MYT`
          : 'Updated: —';
    }
    if (budgetTabLabel) {
      budgetTabLabel.textContent = state.currency === 'USD' ? 'Under $10' : 'Under RM50';
    }
  }

  function applyData(data, isFallback) {
    state.currency = data.currency || 'MYR';
    state.region = data.region || (state.currency === 'USD' ? 'US' : 'MY');
    state.freeNow = Array.isArray(data.freeNow) ? data.freeNow : [];
    state.freeUpcoming = Array.isArray(data.freeUpcoming) ? data.freeUpcoming : [];
    state.specials = Array.isArray(data.steamSpecials) ? data.steamSpecials : [];
    state.topSellers = Array.isArray(data.steamTopSellers) ? data.steamTopSellers : [];
    state.watchlist = Array.isArray(data.steamWatchlist) ? data.steamWatchlist : [];

    state.allSteam = mergeById([
      { list: state.specials, tag: 'specials' },
      { list: state.watchlist, tag: 'watchlist' },
      { list: state.topSellers, tag: 'top' },
    ]);

    state.allGames = mergeById([
      { list: state.freeNow, tag: 'free' },
      { list: state.freeUpcoming, tag: 'upcoming' },
      { list: state.allSteam, tag: 'steam' },
    ]);

    updateMeta(data.updatedAt, isFallback);
    renderPopular();
    renderFreeGames();
    renderBestDeals();
    renderWatchlist();
    renderTopSellers();
    renderFilteredResults();
  }

  function formatRM(amount) {
    if (typeof amount !== 'number' || !Number.isFinite(amount)) return '';
    if (amount === 0) return 'Free';
    return `RM${amount.toFixed(2)}`;
  }

  function normalizeCheapShark(deal, store, usdToMyr) {
    const normalUsd = Number(deal.normalPrice);
    const saleUsd = Number(deal.salePrice);
    const normalMyr = Number.isFinite(normalUsd) ? Number((normalUsd * usdToMyr).toFixed(2)) : null;
    const saleMyr = Number.isFinite(saleUsd) ? Number((saleUsd * usdToMyr).toFixed(2)) : null;
    const discount = Math.round(Number(deal.savings || 0));
    const isFree = saleUsd === 0;
    const redirectUrl = deal.dealID
      ? `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(deal.dealID)}`
      : store === 'epic'
        ? 'https://store.epicgames.com/en-US/free-games'
        : 'https://store.steampowered.com/specials';

    return {
      id: `${store}-cs-${deal.gameID || deal.dealID}`,
      appId: deal.steamAppID ? Number(deal.steamAppID) : undefined,
      store,
      source: 'cheapshark',
      title: String(deal.title || 'Untitled').trim(),
      currency: 'MYR',
      originalPrice: normalMyr,
      finalPrice: saleMyr,
      originalFormatted: normalMyr !== null ? formatRM(normalMyr) : '',
      finalFormatted: isFree ? 'Free' : saleMyr !== null ? formatRM(saleMyr) : '',
      discountPercent: discount,
      isFree,
      endsAt: null,
      image: safeUrl(deal.thumb, ''),
      url: redirectUrl,
    };
  }

  async function fetchUsdToMyrRate() {
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD');
      if (!res.ok) throw new Error('FX fetch failed');
      const data = await res.json();
      const rate = Number(data?.rates?.MYR);
      if (Number.isFinite(rate) && rate > 1 && rate < 10) return rate;
    } catch {
      // Fallback approximate rate if FX API is unreachable.
    }
    return 4.45;
  }

  async function fetchCheapSharkFallback() {
    const base = 'https://www.cheapshark.com/api/1.0/deals';
    const [steamDealsRes, epicFreeRes, steamFreeRes, usdToMyr] = await Promise.all([
      fetch(`${base}?storeID=1&onSale=1&pageSize=24&sortBy=Deal%20Rating`),
      fetch(`${base}?storeID=25&upperPrice=0&pageSize=6`),
      fetch(`${base}?storeID=1&upperPrice=0&onSale=1&pageSize=6`),
      fetchUsdToMyrRate(),
    ]);

    if (!steamDealsRes.ok) throw new Error(`CheapShark HTTP ${steamDealsRes.status}`);

    const steamDeals = await steamDealsRes.json();
    const epicFree = epicFreeRes.ok ? await epicFreeRes.json() : [];
    const steamFree = steamFreeRes.ok ? await steamFreeRes.json() : [];

    return {
      updatedAt: new Date().toISOString(),
      currency: 'MYR',
      region: 'MY',
      usdToMyrRate: usdToMyr,
      freeNow: [
        ...(Array.isArray(epicFree) ? epicFree.map((d) => normalizeCheapShark(d, 'epic', usdToMyr)) : []),
        ...(Array.isArray(steamFree) ? steamFree.map((d) => normalizeCheapShark(d, 'steam', usdToMyr)) : []),
      ],
      freeUpcoming: [],
      steamSpecials: Array.isArray(steamDeals)
        ? steamDeals.map((d) => normalizeCheapShark(d, 'steam', usdToMyr))
        : [],
      steamTopSellers: [],
      steamWatchlist: [],
    };
  }

  function resetFilters() {
    state.filter = 'all';
    state.search = '';
    state.sort = 'default';
    if (searchInput) searchInput.value = '';
    if (sortSelect) sortSelect.value = 'default';
    filterPills.forEach((pill) => {
      const isAll = pill.dataset.filter === 'all';
      pill.classList.toggle('active', isAll);
      pill.setAttribute('aria-selected', String(isAll));
    });
    renderFilteredResults();
  }

  function wireControls() {
    filterPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        state.filter = pill.dataset.filter || 'all';
        filterPills.forEach((btn) => {
          const active = btn === pill;
          btn.classList.toggle('active', active);
          btn.setAttribute('aria-selected', String(active));
        });
        renderFilteredResults();
      });
    });

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        state.search = searchInput.value;
        renderFilteredResults();
      });
    }

    if (sortSelect) {
      sortSelect.addEventListener('change', () => {
        state.sort = sortSelect.value;
        renderFilteredResults();
      });
    }

    if (clearFilterBtn) {
      clearFilterBtn.addEventListener('click', resetFilters);
    }

    if (popularPrev && popularNext) {
      const stepScroll = () => Math.max(240, popularTrack.clientWidth * 0.8);
      popularPrev.addEventListener('click', () => {
        popularTrack.scrollBy({ left: -stepScroll(), behavior: 'smooth' });
      });
      popularNext.addEventListener('click', () => {
        popularTrack.scrollBy({ left: stepScroll(), behavior: 'smooth' });
      });
      popularTrack.addEventListener('scroll', updateCarouselArrows, { passive: true });
      window.addEventListener('resize', updateCarouselArrows);
    }
  }

  async function init() {
    wireControls();

    try {
      const res = await fetch('data/deals.json', { cache: 'no-store' });
      if (!res.ok) throw new Error(`Snapshot HTTP ${res.status}`);
      const data = await res.json();
      applyData(data, false);
      showNotice('');
      return;
    } catch {
      // Use inline data/deals.js snapshot when opened directly via file://
    }

    if (window.__DEALS_DATA__ && typeof window.__DEALS_DATA__ === 'object') {
      applyData(window.__DEALS_DATA__, false);
      showNotice('');
      return;
    }

    try {
      const liveData = await fetchCheapSharkFallback();
      applyData(liveData, true);
      showNotice(
        `Showing live prices converted to MYR (1 USD ≈ RM${liveData.usdToMyrRate.toFixed(2)}) via CheapShark fallback. Run scripts/fetch_deals.mjs for official Malaysia Steam regional prices.`,
        'is-warning'
      );
    } catch {
      popularTrack.replaceChildren(createEmptyRow('Could not load popular games', 'Refresh or check your connection.'));
      freeList.replaceChildren(createEmptyRow('Could not load free games', 'Open Epic Free Games directly.'));
      bestList.replaceChildren(createEmptyRow('Could not load Steam deals', 'Open Steam Specials directly.'));
      if (watchlistList) watchlistList.replaceChildren(createEmptyRow('Unavailable', 'Could not load watchlist.'));
      if (topSellersList) topSellersList.replaceChildren(createEmptyRow('Unavailable', 'Could not load top sellers.'));
      showNotice('Unable to load data/deals.json or the live fallback API right now.', 'is-error');
    }
  }

  init();
})();
