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

function patchListingDetail(scope, listing) {
  flashListingValue(scope.querySelector("[data-listing-price]"), listing.priceLabel);
  flashListingValue(scope.querySelector("[data-listing-meta]"), listing.purchaseMetaLabel);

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
}

window.addEventListener("phx:marketplace_listing_updated", (event) => {
  const listing = event.detail?.listing;

  if (!listing?.id) {
    return;
  }

  document.querySelectorAll(`[data-listing-card="${listing.id}"]`).forEach((card) => {
    patchListingCard(card, listing);
  });

  document.querySelectorAll(`[data-listing-detail="${listing.id}"]`).forEach((detail) => {
    patchListingDetail(detail, listing);
  });
});

window.AvatarHooks = Object.assign(window.AvatarHooks || {}, MarketplaceHooks);
