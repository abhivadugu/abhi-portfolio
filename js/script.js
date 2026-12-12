(function () {
  "use strict";

  var DATA_PATH = "data/portfolio-data.json";
  var RESUME_PATH = "assets/resume/resume.pdf";

  /**
   * Optional override for unusual hosting layouts.
   * Leave empty to resolve paths from the current page URL (works on GitHub Pages project sites).
   */
  function readMetaBase() {
    var meta = document.querySelector('meta[name="site-base"]');
    if (!meta || !meta.content) return null;
    var base = meta.content.trim();
    if (!base) return null;
    if (!base.endsWith("/")) base += "/";
    if (!base.startsWith("/")) base = "/" + base;
    return base;
  }

  function resolveDataUrl() {
    var metaBase = readMetaBase();
    var path = DATA_PATH;
    if (metaBase) {
      return window.location.origin + metaBase + path.replace(/^\//, "");
    }
    var url = new URL(path, window.location.href);
    url.searchParams.set("cb", String(Date.now()));
    return url.href;
  }

  function initNav() {
    var btn = document.querySelector(".nav-toggle");
    var nav = document.getElementById("site-nav");
    if (!btn || !nav) return;

    btn.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });

    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        nav.classList.remove("is-open");
        btn.setAttribute("aria-expanded", "false");
      });
    });
  }

  function showLoadState(state, message) {
    var banner = document.getElementById("load-banner");
    if (!banner) return;
    banner.hidden = state === "ok";
    banner.className = "load-banner load-banner--" + state;
    banner.textContent = message || "";
  }

  function loadPortfolio() {
    showLoadState("loading", "Loading portfolio…");
    document.body.classList.add("is-loading");

    fetch(resolveDataUrl(), {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json" },
    })
      .then(function (response) {
        if (!response.ok) {
          throw new Error("Could not load portfolio data (" + response.status + ")");
        }
        return response.json();
      })
      .then(function (data) {
        if (!window.PortfolioRender) {
          throw new Error("portfolio.js failed to load");
        }
        window.PortfolioRender.renderAll(data, {
          resumePath: RESUME_PATH,
          cacheVersion: data.publishedAt || data.updatedAt || "",
        });
        showLoadState("ok");
        document.body.classList.remove("is-loading");
        document.body.classList.add("is-ready");
      })
      .catch(function (err) {
        console.error(err);
        showLoadState("error", "Could not load portfolio data. Check data/portfolio-data.json and use a local server.");
        document.body.classList.remove("is-loading");
      });
  }

  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  initNav();
  loadPortfolio();
})();