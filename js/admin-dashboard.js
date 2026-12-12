(function () {
  "use strict";

  var admin = window.PortfolioAdmin;
  if (!admin) return;

  function el(id) {
    return document.getElementById(id);
  }

  function showBanner(text, type) {
    var banner = el("admin-banner");
    if (!banner) return;
    banner.textContent = text;
    banner.hidden = !text;
    banner.className = "admin-banner admin-banner--" + (type || "info");
  }

  function formatJson(obj) {
    return JSON.stringify(obj, null, 2);
  }

  function renderPublishedSummary(data) {
    el("pub-name").textContent = data.name || "—";
    el("pub-designation").textContent = data.designation || "—";
    el("pub-published-at").textContent = data.publishedAt || "Not set";
    el("pub-summary").textContent = data.summary
      ? data.summary.slice(0, 240) + (data.summary.length > 240 ? "…" : "")
      : "—";

    var counts = el("pub-counts");
    counts.innerHTML = [
      ["Skills", (data.skills || []).length],
      ["Experience", (data.experience || []).length],
      ["Projects", (data.projects || []).length],
      ["Certifications", (data.certifications || []).length],
      ["Education", (data.education || []).length],
    ]
      .map(function (row) {
        return "<li><span>" + row[0] + "</span><strong>" + row[1] + "</strong></li>";
      })
      .join("");

    el("pub-json").textContent = formatJson(data);

    var resumeLink = el("pub-resume-link");
    var resume = admin.publishedResumeUrl(data.publishedAt || "");
    resumeLink.href = resume;
  }

  function loadPublished() {
    showBanner("", "info");
    el("pub-name").textContent = "Loading…";
    admin
      .fetchPublishedPortfolio()
      .then(renderPublishedSummary)
      .catch(function (err) {
        console.error(err);
        showBanner(err.message || "Failed to load published portfolio.", "error");
        el("pub-json").textContent = "";
      });
  }

  function requireSession() {
    if (!admin.isApiConfigured()) {
      showBanner(
        "Publishing API not configured yet. Set apiBase in js/admin-config.js after you deploy the Cloudflare Worker (Stage 6). You can still view published site data below.",
        "warn"
      );
      return Promise.resolve(false);
    }
    return admin.me().then(function (result) {
      if (!result.res.ok) {
        window.location.href = "login.html";
        return false;
      }
      var email = (result.data && result.data.user) || "Administrator";
      el("admin-user-label").textContent = email;
      return true;
    });
  }

  el("logout-btn").addEventListener("click", function () {
    if (!admin.isApiConfigured()) {
      window.location.href = "login.html";
      return;
    }
    admin.logout().finally(function () {
      window.location.href = "login.html";
    });
  });

  el("refresh-published-btn").addEventListener("click", loadPublished);

  requireSession().finally(loadPublished);
})();