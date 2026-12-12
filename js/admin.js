/**
 * Admin API client (auth via Cloudflare Worker — Stage 6).
 * Uses HttpOnly session cookies; never stores passwords or GitHub tokens in the browser.
 */
(function (global) {
  "use strict";

  function trimSlash(url) {
    return String(url || "").replace(/\/+$/, "");
  }

  function getApiBase() {
    var cfg = global.PortfolioAdminConfig || {};
    return trimSlash(cfg.apiBase);
  }

  function apiUrl(path) {
    var base = getApiBase();
    if (!base) return "";
    return base + (path.indexOf("/") === 0 ? path : "/" + path);
  }

  function request(path, options) {
    var url = apiUrl(path);
    if (!url) {
      return Promise.reject(new Error("Admin API URL is not configured. Set apiBase in js/admin-config.js."));
    }
    var init = Object.assign(
      {
        credentials: "include",
        headers: {},
      },
      options || {}
    );
    if (init.body instanceof FormData) {
      // Let the browser set multipart boundary.
    } else if (init.body && typeof init.body === "object") {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(init.body);
    }
    return fetch(url, init).then(function (res) {
      return res
        .json()
        .catch(function () {
          return {};
        })
        .then(function (data) {
          return { res: res, data: data };
        });
    });
  }

  function login(password) {
    return request("/api/login", { method: "POST", body: { password: password } });
  }

  function logout() {
    return request("/api/logout", { method: "POST" });
  }

  function me() {
    return request("/api/me", { method: "GET" });
  }

  /** Read live public portfolio JSON from this GitHub Pages site (read-only). */
  function fetchPublishedPortfolio() {
    var url = new URL("../data/portfolio-data.json", window.location.href);
    url.searchParams.set("cb", String(Date.now()));
    return fetch(url.href, { cache: "no-store" }).then(function (res) {
      if (!res.ok) throw new Error("Could not load published portfolio (" + res.status + ")");
      return res.json();
    });
  }

  function publishedResumeUrl(cacheVersion) {
    var url = new URL("../assets/resume/resume.pdf", window.location.href);
    if (cacheVersion) url.searchParams.set("v", cacheVersion);
    return url.href;
  }

  function isApiConfigured() {
    return !!getApiBase();
  }

  function publish(portfolio, resumeFile) {
    var fd = new FormData();
    fd.append("portfolio", JSON.stringify(portfolio));
    fd.append("resume", resumeFile, resumeFile.name || "resume.pdf");
    return request("/api/publish", { method: "POST", body: fd });
  }

  global.PortfolioAdmin = {
    request: request,
    login: login,
    logout: logout,
    me: me,
    fetchPublishedPortfolio: fetchPublishedPortfolio,
    publishedResumeUrl: publishedResumeUrl,
    isApiConfigured: isApiConfigured,
    getApiBase: getApiBase,
    publish: publish,
  };
})(window);