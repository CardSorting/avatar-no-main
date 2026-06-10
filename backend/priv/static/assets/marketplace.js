const MarketplaceHooks = {};

MarketplaceHooks.MarketplaceCountdown = {
  mounted() {
    this.start();
  },

  updated() {
    this.start();
  },

  destroyed() {
    this.stop();
  },

  start() {
    this.stop();
    this.endsAt = this.el.dataset.endsAt;
    this.startsAt = this.el.dataset.startsAt;
    this.endedLabel = this.el.dataset.endedLabel || "Ended";
    this.tick();
    this.timer = window.setInterval(() => this.tick(), 1000);
  },

  stop() {
    if (this.timer) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  },

  tick() {
    const endMs = Date.parse(this.endsAt || "");
    if (Number.isNaN(endMs)) {
      return;
    }

    const seconds = Math.max(0, Math.floor((endMs - Date.now()) / 1000));

    if (seconds === 0) {
      this.el.textContent = this.endedLabel;
      this.updateProgressBar(1);
      this.stop();
      return;
    }

    this.el.textContent = formatDuration(seconds);
    this.updateProgressBar(seconds, endMs);
  },

  updateProgressBar(secondsLeft, endMs) {
    const scope = this.el.closest("[data-marketplace-countdown-scope]");
    const bar = scope?.querySelector(".marketplace-timer-bar-fill");
    if (!bar || !this.startsAt) {
      return;
    }

    const startMs = Date.parse(this.startsAt);
    if (Number.isNaN(startMs) || endMs <= startMs) {
      return;
    }

    const totalSeconds = (endMs - startMs) / 1000;
    const elapsedSeconds = totalSeconds - secondsLeft;
    const progress = Math.min(1, Math.max(0, elapsedSeconds / totalSeconds));
    bar.style.width = `${Math.trunc(progress * 100)}%`;
  },
};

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

window.AvatarHooks = Object.assign(window.AvatarHooks || {}, MarketplaceHooks);
