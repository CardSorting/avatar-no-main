const Hooks = {};

Hooks.FirebaseAuth = {
  mounted() {
    this.root = this.el;
    this.config = JSON.parse(this.el.dataset.config || "{}");
    this.returnTo = this.el.dataset.returnTo || "/forge";
    this.csrfToken = document.querySelector("meta[name='csrf-token']")?.getAttribute("content");
    this.googleButton = this.root.querySelector("#google-sign-in");
    this.signInInFlight = false;
    this.readySent = false;
    this.onGoogleClick = () => this.handleGoogleSignIn();

    if (!this.config.apiKey) {
      this.reportError("Google sign-in is not configured on this server.");
      this.markReady();
      return;
    }

    this.loadFirebase()
      .then(() => this.initAuth())
      .catch((error) => {
        this.reportError(error.message || "Could not load Google sign-in. Refresh and try again.");
        this.markReady();
      });
  },

  updated() {
    this.googleButton = this.root.querySelector("#google-sign-in");
  },

  destroyed() {
    if (this.unsubscribe) {
      this.unsubscribe();
    }

    this.googleButton?.removeEventListener("click", this.onGoogleClick);
  },

  async loadFirebase() {
    if (window.firebase?.auth) {
      return;
    }

    await this.loadScript("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
    await this.loadScript("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js");

    if (!window.firebase?.auth) {
      throw new Error("Google sign-in failed to initialize. Refresh and try again.");
    }
  },

  loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);

      if (existing) {
        if (
          existing.dataset.loaded === "true" ||
          existing.readyState === "complete" ||
          existing.readyState === "loaded" ||
          this.scriptReady(src)
        ) {
          existing.dataset.loaded = "true";
          resolve();
          return;
        }

        existing.addEventListener(
          "load",
          () => {
            existing.dataset.loaded = "true";
            resolve();
          },
          { once: true }
        );
        existing.addEventListener("error", () => reject(new Error(`Failed to load ${src}`)), {
          once: true,
        });
        return;
      }

      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => {
        script.dataset.loaded = "true";
        resolve();
      };
      script.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(script);
    });
  },

  scriptReady(src) {
    if (src.includes("firebase-auth-compat")) {
      return Boolean(window.firebase?.auth);
    }

    if (src.includes("firebase-app-compat")) {
      return Boolean(window.firebase?.apps);
    }

    return false;
  },

  async initAuth() {
    if (!window.firebase.apps.length) {
      window.firebase.initializeApp(this.config);
    }

    this.auth = window.firebase.auth();
    this.googleButton?.removeEventListener("click", this.onGoogleClick);
    this.googleButton?.addEventListener("click", this.onGoogleClick);

    this.unsubscribe = this.auth.onAuthStateChanged(async (user) => {
      if (!user || user.isAnonymous) {
        return;
      }

      this.setBusy(true);

      try {
        const idToken = await user.getIdToken(true);
        await this.exchangeSession(idToken);
        window.location.assign(this.safeReturnTo());
      } catch (error) {
        await this.clearClientAuth();
        this.reportError(error.message || "Could not finish sign-in. Please try again.");
        this.setBusy(false);
        this.signInInFlight = false;
      }
    });

    this.markReady();

    try {
      await this.withTimeout(this.auth.getRedirectResult(), 10_000);
    } catch (error) {
      if (error?.code && error.code !== "auth/no-auth-event") {
        this.reportError(this.humanizeError(error));
      }
    }
  },

  withTimeout(promise, ms) {
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        reject(Object.assign(new Error("Google sign-in timed out."), { code: "auth/timeout" }));
      }, ms);

      Promise.resolve(promise)
        .then((value) => {
          window.clearTimeout(timer);
          resolve(value);
        })
        .catch((error) => {
          window.clearTimeout(timer);
          reject(error);
        });
    });
  },

  markReady() {
    if (this.readySent) {
      return;
    }

    this.readySent = true;
    this.pushEvent("auth_ready", {});
    this.googleButton?.focus({ preventScroll: true });
  },

  safeReturnTo() {
    const value = (this.returnTo || "/forge").trim();

    if (!value.startsWith("/") || value.startsWith("//")) {
      return "/forge";
    }

    if (value.startsWith("/login") || value.startsWith("/auth/") || value.startsWith("/api/")) {
      return "/forge";
    }

    return value;
  },

  prefersRedirect() {
    const ua = navigator.userAgent || "";
    const mobile = /iPhone|iPad|iPod|Android|Mobile/i.test(ua);
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    const narrow = window.matchMedia("(max-width: 640px)").matches;

    return mobile || standalone || narrow;
  },

  async handleGoogleSignIn() {
    if (this.signInInFlight || this.googleButton?.disabled) {
      return;
    }

    this.signInInFlight = true;
    this.setBusy(true);

    const provider = new window.firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    try {
      if (this.prefersRedirect()) {
        this.pushEvent("auth_redirecting", {});
        await this.auth.signInWithRedirect(provider);
        return;
      }

      await this.auth.signInWithPopup(provider);
    } catch (error) {
      if (error?.code === "auth/popup-blocked") {
        try {
          this.pushEvent("auth_redirecting", {});
          await this.auth.signInWithRedirect(provider);
          return;
        } catch (redirectError) {
          this.reportError(this.humanizeError(redirectError));
        }
      } else {
        this.reportError(this.humanizeError(error));
      }

      this.setBusy(false);
      this.signInInFlight = false;
    }
  },

  async exchangeSession(idToken) {
    const response = await fetch("/auth/session", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-csrf-token": this.csrfToken,
      },
      credentials: "same-origin",
      body: JSON.stringify({ idToken }),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || "Sign-in could not be completed. Please try again.");
    }
  },

  async clearClientAuth() {
    if (!this.auth) {
      return;
    }

    try {
      await this.auth.signOut();
    } catch (_error) {
      // Server session is authoritative; ignore client cleanup errors.
    }
  },

  setBusy(busy) {
    this.root.classList.toggle("login-card-busy", busy);
    this.pushEvent("auth_busy", { busy: busy ? "true" : "false" });
  },

  reportError(message) {
    this.pushEvent("auth_error", { message });
    this.googleButton?.focus();
  },

  humanizeError(error) {
    switch (error?.code) {
      case "auth/user-disabled":
        return "This Google account has been disabled. Try another account or contact support.";
      case "auth/popup-closed-by-user":
        return "Google sign-in was closed before finishing. Tap Sign in with Google to try again.";
      case "auth/popup-blocked":
        return "Your browser blocked the Google window. Allow pop-ups for this site, then try again.";
      case "auth/cancelled-popup-request":
        return "Only one sign-in window can be open at a time. Close any other Google pop-ups and try again.";
      case "auth/network-request-failed":
        return "Network error while reaching Google. Check your connection and try again.";
      case "auth/account-exists-with-different-credential":
        return "This email is already linked to another sign-in method. Continue with the Google account you used before.";
      case "auth/operation-not-allowed":
        return "Google sign-in is not enabled for this app yet. Please try again later.";
      case "auth/timeout":
        return "Google sign-in took too long to respond. Try the button again.";
      default:
        return error?.message || "Google sign-in did not complete. Please try again.";
    }
  },
};

Hooks.SignOut = {
  mounted() {
    this.el.addEventListener("click", () => this.signOut());
  },

  async signOut() {
    const csrfToken = document.querySelector("meta[name='csrf-token']")?.getAttribute("content");

    try {
      await fetch("/auth/session", {
        method: "DELETE",
        headers: { "x-csrf-token": csrfToken },
        credentials: "same-origin",
      });
    } catch (_error) {
      // Session cookie is cleared server-side when the request succeeds.
    }

    if (window.firebase?.auth) {
      try {
        await window.firebase.auth().signOut();
      } catch (_error) {
        // Ignore client sign-out errors after the server session is dropped.
      }
    }

    window.location.assign("/");
  },
};

window.AvatarHooks = Object.assign(window.AvatarHooks || {}, Hooks);
