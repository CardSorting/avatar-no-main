const Hooks = {};

Hooks.FirebaseAuth = {
  mounted() {
  this.root = this.el;
  this.config = JSON.parse(this.el.dataset.config || "{}");
  this.csrfToken = document.querySelector("meta[name='csrf-token']")?.getAttribute("content");

  if (!this.config.apiKey) {
    return;
  }

  this.loadFirebase()
    .then(() => this.initAuth())
    .catch((error) => this.reportError(error.message || "Failed to load Firebase."));
  },

  destroyed() {
    if (this.unsubscribe) {
      this.unsubscribe();
    }
  },

  async loadFirebase() {
    if (window.firebase?.auth) {
      return;
    }

    await this.loadScript("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
    await this.loadScript("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js");
  },

  loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error(`Failed to load ${src}`)), {
          once: true,
        });
        if (existing.dataset.loaded === "true") {
          resolve();
        }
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

  initAuth() {
    if (!window.firebase.apps.length) {
      window.firebase.initializeApp(this.config);
    }

    this.auth = window.firebase.auth();
    this.emailForm = this.root.querySelector("#email-sign-in");
    this.googleButton = this.root.querySelector("#google-sign-in");

    this.emailForm?.addEventListener("submit", (event) => this.handleEmailSignIn(event));
    this.googleButton?.addEventListener("click", () => this.handleGoogleSignIn());

    this.unsubscribe = this.auth.onAuthStateChanged(async (user) => {
      if (!user || user.isAnonymous) {
        return;
      }

      try {
        const idToken = await user.getIdToken(true);
        await this.exchangeSession(idToken);
        window.location.assign("/forge");
      } catch (error) {
        this.reportError(error.message || "Could not establish a session.");
      }
    });
  },

  async handleEmailSignIn(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = form.email.value.trim();
    const password = form.password.value;

    if (!email || !password) {
      this.reportError("Email and password are required.");
      return;
    }

    this.setBusy(true);

    try {
      await this.auth.signInWithEmailAndPassword(email, password);
    } catch (error) {
      this.reportError(this.humanizeError(error));
      this.setBusy(false);
    }
  },

  async handleGoogleSignIn() {
    this.setBusy(true);

    try {
      const provider = new window.firebase.auth.GoogleAuthProvider();
      await this.auth.signInWithPopup(provider);
    } catch (error) {
      this.reportError(this.humanizeError(error));
      this.setBusy(false);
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
      throw new Error(body.error || "Server rejected the sign-in token.");
    }
  },

  setBusy(busy) {
    this.pushEvent("auth_busy", { busy: busy ? "true" : "false" });
  },

  reportError(message) {
    this.pushEvent("auth_error", { message });
  },

  humanizeError(error) {
    switch (error?.code) {
      case "auth/invalid-email":
        return "That email address is invalid.";
      case "auth/user-disabled":
        return "This account has been disabled.";
      case "auth/user-not-found":
      case "auth/wrong-password":
      case "auth/invalid-credential":
        return "Incorrect email or password.";
      case "auth/popup-closed-by-user":
        return "Google sign-in was cancelled.";
      default:
        return error?.message || "Sign-in failed.";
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

    window.location.assign("/login");
  },
};

window.AvatarHooks = Object.assign(window.AvatarHooks || {}, Hooks);
