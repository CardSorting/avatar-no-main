window.addEventListener("phx:copy_text", (event) => {
  const text = event.detail?.text;
  if (!text) return;

  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
});

const FINAL_MINUTE_MS = 60_000;
const URGENT_PHASE_MS = 10_000;
const FAST_TICK_MS = 50;

function splitSeconds(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  return { days, hours, minutes, seconds: secs };
}

function pad2(value) {
  return String(value).padStart(2, "0");
}

function formatCompact(seconds) {
  if (seconds >= 86400) {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    return `${pad2(days)}d ${pad2(hours)}h`;
  }

  if (seconds >= 3600) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${pad2(hours)}h ${pad2(minutes)}m`;
  }

  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${pad2(minutes)}m ${pad2(secs)}s`;
}

function formatCompactFromMs(remainingMs) {
  if (remainingMs <= 0) {
    return "00m 00s";
  }

  if (remainingMs <= URGENT_PHASE_MS) {
    return `${(remainingMs / 1000).toFixed(1)}s`;
  }

  return formatCompact(Math.floor(remainingMs / 1000));
}

function msUntilNextSecond() {
  return 1000 - (Date.now() % 1000);
}

function tickDelay(remainingMs) {
  if (remainingMs <= FINAL_MINUTE_MS) {
    return FAST_TICK_MS;
  }

  return msUntilNextSecond();
}

const LandingHooks = {};

LandingHooks.GachaBannerCountdown = {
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

    if (!this.endsAt) {
      return false;
    }

    this.cacheParts();
    this.state = {
      days: null,
      hours: null,
      minutes: null,
      seconds: null,
      compact: null,
      secondFloor: null,
    };

    return true;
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

  cacheParts() {
    this.parts = {
      days: this.el.querySelector('[data-countdown-part="days"]'),
      hours: this.el.querySelector('[data-countdown-part="hours"]'),
      minutes: this.el.querySelector('[data-countdown-part="minutes"]'),
      seconds: this.el.querySelector('[data-countdown-part="seconds"]'),
    };
    this.compact = this.el.querySelector('[data-countdown-part="compact"]');
    this.progressFill = this.el.querySelector('[data-countdown-part="progress"]');
  },

  tick() {
    const endMs = Date.parse(this.endsAt || "");

    if (Number.isNaN(endMs)) {
      return;
    }

    const remainingMs = Math.max(0, endMs - Date.now());
    const secondFloor = Math.floor(remainingMs / 1000);
    const parts = splitSeconds(secondFloor);

    if (this.state.secondFloor !== secondFloor) {
      this.state.secondFloor = secondFloor;
      this.setPart("days", parts.days, parts.days > 0);
      this.setPart("hours", parts.hours, true);
      this.setPart("minutes", parts.minutes, true);
      this.setPart("seconds", parts.seconds, true);
    }

    const compactText = formatCompactFromMs(remainingMs);

    if (this.compact && this.state.compact !== compactText) {
      this.compact.textContent = compactText;
      this.state.compact = compactText;
    }

    this.updateProgress(endMs, remainingMs);

    if (remainingMs === 0) {
      this.stopTimers();
    }
  },

  updateProgress(endMs, remainingMs) {
    if (!this.progressFill) {
      return;
    }

    const startMs = Date.parse(this.startsAt || "");

    if (Number.isNaN(startMs) || endMs <= startMs) {
      return;
    }

    const progress = Math.min(1, Math.max(0, 1 - remainingMs / (endMs - startMs)));
    this.progressFill.style.transform = `scaleX(${progress})`;
  },

  setPart(name, value, visible) {
    const part = this.parts?.[name];

    if (!part) {
      return;
    }

    if (part.hidden !== !visible) {
      part.hidden = !visible;
    }

    const strong = part.querySelector("strong");

    if (!strong) {
      return;
    }

    const text = pad2(value);

    if (this.state[name] !== value) {
      strong.textContent = text;
      this.state[name] = value;

      if (name === "seconds") {
        strong.classList.add("is-ticking");
        window.setTimeout(() => strong.classList.remove("is-ticking"), 160);
      }
    }
  },
};

function formatPullTimeAgo(collectedAt) {
  const atMs = Date.parse(collectedAt || "");

  if (Number.isNaN(atMs)) {
    return "recently";
  }

  const seconds = Math.max(0, Math.floor((Date.now() - atMs) / 1000));

  if (seconds < 10) {
    return "just now";
  }

  if (seconds < 60) {
    return `${seconds}s ago`;
  }

  if (seconds < 3600) {
    return `${Math.floor(seconds / 60)}m ago`;
  }

  if (seconds < 86400) {
    return `${Math.floor(seconds / 3600)}h ago`;
  }

  return `${Math.floor(seconds / 86400)}d ago`;
}

function pullTimeTickDelay(grid) {
  const labels = grid?.querySelectorAll("[data-pull-collected-at]") || [];
  let useFast = false;

  labels.forEach((el) => {
    const atMs = Date.parse(el.dataset.pullCollectedAt || "");

    if (!Number.isNaN(atMs) && Date.now() - atMs < FINAL_MINUTE_MS) {
      useFast = true;
    }
  });

  return useFast ? FAST_TICK_MS : msUntilNextSecond();
}

function createPullCard(pull) {
  const article = document.createElement("article");
  article.className = "gacha-activity-card gacha-activity-card-new";
  article.dataset.pullId = pull.id;

  const media = document.createElement("div");
  media.className = "gacha-activity-media";

  if (pull.imageUrl) {
    const img = document.createElement("img");
    img.src = pull.imageUrl;
    img.alt = pull.displayName || "Avatar pull";
    img.loading = "lazy";
    media.appendChild(img);
  } else {
    const placeholder = document.createElement("div");
    placeholder.className = "rotation-card-placeholder";
    placeholder.setAttribute("aria-hidden", "true");
    media.appendChild(placeholder);
  }

  if (pull.featuredPull) {
    const badge = document.createElement("span");
    badge.className = "rotation-card-badge rotation-card-badge-live";
    badge.textContent = "Featured";
    media.appendChild(badge);
  }

  const body = document.createElement("div");
  body.className = "gacha-activity-body";

  const name = document.createElement("p");
  name.className = "job-name";
  name.textContent = pull.displayName || "New pull";

  const time = document.createElement("p");
  time.className = "job-subtitle";
  time.dataset.pullCollectedAt = pull.collectedAt || "";
  time.textContent = formatPullTimeAgo(pull.collectedAt);

  body.append(name, time);
  article.append(media, body);

  window.setTimeout(() => article.classList.remove("gacha-activity-card-new"), 4_000);

  return article;
}

LandingHooks.GachaPullFeed = {
  mounted() {
    this.isVisible = true;
    this.grid = this.el.querySelector("[data-pull-grid]");
    this.emptyNote = this.el.querySelector("[data-pull-empty]");
    this.limit = Number.parseInt(this.el.dataset.pullLimit || "8", 10);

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

    this.handleEvent("gacha_pull_collected", ({ pull }) => {
      if (pull) {
        this.prependPull(pull);
      }
    });

    requestAnimationFrame(() => {
      this.updateTimeLabels();
      this.scheduleLoop();
    });
  },

  updated() {
    this.grid = this.el.querySelector("[data-pull-grid]");
    this.emptyNote = this.el.querySelector("[data-pull-empty]");
    this.updateTimeLabels();
  },

  destroyed() {
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.observer?.disconnect();
    this.stopTimers();
  },

  sync() {
    this.updateTimeLabels();
    this.scheduleLoop();
  },

  stopTimers() {
    if (this.timer) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  },

  scheduleLoop() {
    this.stopTimers();

    if (!this.grid || !this.isVisible || document.visibilityState === "hidden") {
      return;
    }

    this.timer = window.setTimeout(() => {
      this.updateTimeLabels();

      if (this.timer) {
        this.scheduleLoop();
      }
    }, pullTimeTickDelay(this.grid));
  },

  updateTimeLabels() {
    if (!this.grid) {
      return;
    }

    this.grid.querySelectorAll("[data-pull-collected-at]").forEach((el) => {
      const label = formatPullTimeAgo(el.dataset.pullCollectedAt);
      const current = el.textContent;

      if (current !== label) {
        el.textContent = label;

        if (label.endsWith("s ago") || label === "just now") {
          el.classList.add("is-ticking");
          window.setTimeout(() => el.classList.remove("is-ticking"), 160);
        }
      }
    });
  },

  prependPull(pull) {
    if (!this.grid || !pull?.id) {
      return;
    }

    const existing = this.grid.querySelector(`[data-pull-id="${pull.id}"]`);

    if (existing) {
      existing.remove();
    }

    this.grid.prepend(createPullCard(pull));
    this.grid.classList.remove("gacha-activity-grid-hidden");

    if (this.emptyNote) {
      this.emptyNote.hidden = true;
    }

    const cards = this.grid.querySelectorAll("[data-pull-id]");

    if (cards.length > this.limit) {
      cards[cards.length - 1].remove();
    }

    this.updateTimeLabels();
    this.scheduleLoop();
  },
};

LandingHooks.GachaLiveStats = {
  mounted() {
    this.handleEvent("gacha_pull_collected", ({ stats }) => {
      if (stats) {
        this.applyStats(stats);
      }
    });
  },

  applyStats(stats) {
    const values = {
      featured_live: stats.featuredLive,
      cards_remaining: stats.cardsRemaining,
      pulls_today: stats.pullsToday,
    };

    Object.entries(values).forEach(([key, value]) => {
      if (value == null) {
        return;
      }

      const el = this.el.querySelector(`[data-stat="${key}"]`);

      if (el && el.textContent !== String(value)) {
        el.textContent = String(value);
        el.classList.add("is-ticking");
        window.setTimeout(() => el.classList.remove("is-ticking"), 160);
      }
    });
  },
};

window.LandingHooks = LandingHooks;
