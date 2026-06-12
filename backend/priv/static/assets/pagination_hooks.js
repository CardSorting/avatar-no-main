(function () {
  const PaginationScroll = {
    mounted() {
      this.page = this.el.dataset.page;
    },

    updated() {
      const page = this.el.dataset.page;

      if (page && page !== this.page) {
        this.page = page;

        const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        this.el.scrollIntoView({
          behavior: reduceMotion ? "auto" : "smooth",
          block: "start",
        });
      }
    },
  };

  window.AvatarHooks = Object.assign(window.AvatarHooks || {}, { PaginationScroll });
  window.LandingHooks = Object.assign(window.LandingHooks || {}, { PaginationScroll });
})();
