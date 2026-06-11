const FINAL_MINUTE_MS = 60_000;
const URGENT_PHASE_MS = 10_000;
const FAST_TICK_MS = 50;

function msUntilNextSecond() {
  return 1000 - (Date.now() % 1000);
}

function tickDelay(remainingMs) {
  if (remainingMs <= FINAL_MINUTE_MS) {
    return FAST_TICK_MS;
  }

  return msUntilNextSecond();
}

function formatDuration(seconds) {
  if (seconds < 60) {
    return `${seconds}s left`;
  }

  if (seconds < 3600) {
    return `${Math.floor(seconds / 60)}m left`;
  }

  if (seconds < 86400) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return minutes > 0 ? `${hours}h ${minutes}m left` : `${hours}h left`;
  }

  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  return hours > 0 ? `${days}d ${hours}h left` : `${days}d left`;
}

function formatDurationFromMs(remainingMs) {
  if (remainingMs <= 0) {
    return "Ended";
  }

  if (remainingMs <= URGENT_PHASE_MS) {
    return `${(remainingMs / 1000).toFixed(1)}s left`;
  }

  return formatDuration(Math.floor(remainingMs / 1000));
}

const MarketplaceHooks = {};

MarketplaceHooks.MarketplaceCountdown = {
  mounted() {
    this.isVisible = true;

    this.onVisibility = () => {
      if (document.visibilityState === "visible" && this.isVisible) {
        this.sync();
      } else {
        this.stopTimers();
      }
    };

    document.addEventListener("visibilitychange", this.onVisibility);

    this.observer = new IntersectionObserver(
      (entries) => {
        this.isVisible = entries[0]?.isIntersecting ?? true;

        if (this.isVisible && document.visibilityState === "visible") {
          this.sync();
        } else {
          this.stopTimers();
        }
      },
      { threshold: 0 }
    );

    this.observer.observe(this.el);
    requestAnimationFrame(() => {
      this.init();
      requestAnimationFrame(() => this.scheduleLoop());
    });
  },

  updated() {
    const nextEndsAt = this.el.dataset.endsAt;
    const nextStartsAt = this.el.dataset.startsAt || "";

    if (nextEndsAt !== this.endsAt || nextStartsAt !== this.startsAt) {
      this.endsAt = nextEndsAt;
      this.startsAt = nextStartsAt;
      this.sync();
    }
  },

  destroyed() {
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.observer?.disconnect();
    this.stop();
  },

  init() {
    this.endsAt = this.el.dataset.endsAt;
    this.startsAt = this.el.dataset.startsAt || "";
    this.endedLabel = this.el.dataset.endedLabel || "Ended";
    this.face = this.el.querySelector("[data-countdown-face]");
    this.lastLabel = null;
    this.lastSecondFloor = null;

    return Boolean(this.endsAt && this.face);
  },

  sync() {
    if (!this.endsAt && !this.init()) {
      return;
    }

    this.tick();
    this.scheduleLoop();
  },

  stop() {
    this.stopTimers();
  },

  stopTimers() {
    if (this.timer) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  },

  scheduleLoop() {
    this.stopTimers();

    if (!this.endsAt || !this.isVisible || document.visibilityState === "hidden") {
      return;
    }

    const endMs = Date.parse(this.endsAt);

    if (Number.isNaN(endMs)) {
      return;
    }

    const remainingMs = endMs - Date.now();

    if (remainingMs <= 0) {
      this.tick();
      return;
    }

    this.timer = window.setTimeout(() => {
      this.tick();

      if (this.timer) {
        this.scheduleLoop();
      }
    }, tickDelay(remainingMs));
  },

  tick() {
    const endMs = Date.parse(this.endsAt || "");

    if (Number.isNaN(endMs) || !this.face) {
      return;
    }

    const remainingMs = Math.max(0, endMs - Date.now());
    const secondFloor = Math.floor(remainingMs / 1000);
    const label =
      remainingMs === 0 ? this.endedLabel : formatDurationFromMs(remainingMs);

    if (this.lastLabel !== label) {
      this.face.textContent = label;

      if (this.lastSecondFloor !== null && secondFloor !== this.lastSecondFloor) {
        this.face.classList.add("is-ticking");
        window.setTimeout(() => this.face.classList.remove("is-ticking"), 160);
      }

      this.lastLabel = label;
      this.lastSecondFloor = secondFloor;
    }

    this.updateProgress(endMs, remainingMs);

    if (remainingMs === 0) {
      this.stopTimers();
    }
  },

  updateProgress(endMs, remainingMs) {
    const scope = this.el.closest("[data-marketplace-countdown-scope]");
    const bar = scope?.querySelector('[data-countdown-part="progress"]');

    if (!bar) {
      return;
    }

    const startMs = Date.parse(this.startsAt || "");

    if (Number.isNaN(startMs) || endMs <= startMs) {
      return;
    }

    const progress = Math.min(1, Math.max(0, 1 - remainingMs / (endMs - startMs)));
    bar.style.transform = `scaleX(${progress})`;
  },
};

function flashListingValue(el, value) {
  if (!el || value == null || el.textContent === String(value)) {
    return;
  }

  el.textContent = String(value);
  el.classList.add("is-ticking");
  window.setTimeout(() => el.classList.remove("is-ticking"), 320);
}

function patchListingCard(card, listing) {
  flashListingValue(card.querySelector("[data-listing-price]"), listing.priceLabel);
  flashListingValue(card.querySelector("[data-listing-meta]"), listing.cardMetaLabel);
  flashListingValue(card.querySelector("[data-listing-cta]"), listing.cardActionLabel);

  const link = card.querySelector(".marketplace-listing-card");

  if (link) {
    link.classList.toggle("marketplace-listing-card-winning", listing.viewerWinning === true);
  }
}

function patchListingDetail(scope, listing, reason) {
  flashListingValue(scope.querySelector("[data-listing-price]"), listing.priceLabel);
  flashListingValue(scope.querySelector("[data-listing-meta]"), listing.purchaseMetaLabel);

  const bidStatus = scope.closest(".marketplace-detail")?.querySelector(`[data-listing-bid-status="${listing.id}"]`);

  if (bidStatus && listing.bidPositionLabel) {
    flashListingValue(bidStatus, listing.bidPositionLabel);
    bidStatus.hidden = listing.bidPositionLabel === "";
    bidStatus.classList.toggle("marketplace-bid-status-winning", listing.bidPosition === "winning");
    bidStatus.classList.toggle("marketplace-bid-status-owner", listing.bidPosition === "owner");
  } else if (bidStatus && listing.bidPosition === "open") {
    bidStatus.hidden = true;
  }

  const input = scope.querySelector("#bid-amount-input");

  if (input && listing.minimumBid != null) {
    input.min = String(listing.minimumBid);
    const current = Number.parseInt(input.value, 10);

    if (Number.isNaN(current) || current < listing.minimumBid) {
      input.value = String(listing.minimumBid);
    }
  }

  const quickBid = scope.querySelector("[data-listing-quick-bid]");

  if (quickBid) {
    const label = listing.minimumBidLabel || listing.minimumBid;
    flashListingValue(quickBid, `Bid ${label} now`);
  }

  if (reason === "settled" || reason === "cancelled" || listing.active === false) {
    scope.querySelector(".marketplace-bid-form")?.setAttribute("hidden", "hidden");
  }
}

function patchListingMobile(mobile, listing) {
  flashListingValue(mobile.querySelector("[data-listing-price]"), listing.priceLabel);

  const mobileBid = mobile.querySelector("[data-listing-mobile-bid]");

  if (mobileBid && listing.minimumBid != null) {
    const label = listing.minimumBidLabel || listing.minimumBid;
    flashListingValue(mobileBid, `Bid ${label}`);
  }
}

function applyMarketplaceStat(root, key, value) {
  if (value == null) {
    return;
  }

  root.querySelectorAll(`[data-marketplace-stat="${key}"]`).forEach((el) => {
    const next =
      key === "credits" && typeof value === "number"
        ? `${value} ${value === 1 ? "credit" : "credits"} available`
        : String(value);

    if (el.textContent === next) {
      return;
    }

    el.textContent = next;
    el.classList.add("is-ticking");

    if (key === "ending_soon_count" || key === "winning_count") {
      el.hidden = Number(value) === 0;
    }

    window.setTimeout(() => el.classList.remove("is-ticking"), 320);
  });
}

function patchListingLifecycle(card, listing, reason) {
  const link = card.querySelector(".marketplace-listing-card");

  if (reason === "settled" || reason === "cancelled" || listing.active === false) {
    card.hidden = true;

    if (link) {
      link.classList.add("marketplace-listing-card-sold");
      link.classList.remove("marketplace-listing-card-winning");
    }

    return;
  }

  if (!link) {
    return;
  }
}

function maybeReorderListingGrid(root, listing) {
  const card = root.querySelector(`[data-listing-card="${listing.id}"]`);

  if (!card) {
    return;
  }

  if (listing.currentBid != null) {
    card.dataset.listingBid = String(listing.currentBid);
  }

  const grid = card.closest("[data-listing-grid]");

  if (!grid) {
    return;
  }

  const sort = grid.dataset.listingSort;

  if (sort !== "price_asc" && sort !== "price_desc") {
    return;
  }

  const cards = [...grid.querySelectorAll("[data-listing-card]")];

  cards.sort((a, b) => {
    const aBid = Number(a.dataset.listingBid || 0);
    const bBid = Number(b.dataset.listingBid || 0);
    return sort === "price_asc" ? aBid - bBid : bBid - aBid;
  });

  cards.forEach((entry) => grid.appendChild(entry));
}

MarketplaceHooks.MarketplaceLiveStats = {
  mounted() {
    this.syncVisibility = () => {
      this.pushEvent("marketplace_visibility", {
        visible: document.visibilityState === "visible",
      });
    };

    document.addEventListener("visibilitychange", this.syncVisibility);
    this.syncVisibility();

    this.handleEvent("marketplace_live_stats", (stats) => {
      this.applyStats(stats);
    });

    this.handleEvent("marketplace_listing_updated", ({ listing, reason }) => {
      if (!listing?.id) {
        return;
      }

      this.patchListing(listing, reason);
    });
  },

  destroyed() {
    document.removeEventListener("visibilitychange", this.syncVisibility);
  },

  applyStats(stats) {
    if (!stats) {
      return;
    }

    const values = {
      credits: stats.credits,
      winning_count: stats.winningCount,
      ending_soon_count: stats.endingSoonCount,
    };

    Object.entries(values).forEach(([key, value]) => {
      applyMarketplaceStat(this.el, key, value);
    });
  },

  patchListing(listing, reason) {
    this.el.querySelectorAll(`[data-listing-card="${listing.id}"]`).forEach((card) => {
      patchListingCard(card, listing);
      patchListingLifecycle(card, listing, reason);
    });

    this.el.querySelectorAll(`[data-listing-detail="${listing.id}"]`).forEach((detail) => {
      patchListingDetail(detail, listing, reason);
    });

    this.el.querySelectorAll(`[data-listing-mobile="${listing.id}"]`).forEach((mobile) => {
      patchListingMobile(mobile, listing);
    });

    maybeReorderListingGrid(this.el, listing);
  },
};

window.AvatarHooks = Object.assign(window.AvatarHooks || {}, MarketplaceHooks);
