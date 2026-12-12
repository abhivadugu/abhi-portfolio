(function () {
  "use strict";

  var admin = window.PortfolioAdmin;
  var store = window.DraftStore;
  if (!admin || !store) return;

  function el(id) {
    return document.getElementById(id);
  }

  function setPublishMessage(text, ok) {
    var node = el("publish-message");
    if (!node) return;
    node.textContent = text || "";
    node.hidden = !text;
    node.className = "form-inline-msg " + (ok ? "form-inline-msg--ok" : "form-inline-msg--err");
  }

  function getPortfolioForPublish() {
    var raw = el("draft-json").value.trim();
    if (!raw) throw new Error("Draft JSON is empty.");
    var portfolio = JSON.parse(raw);
    portfolio.contact = portfolio.contact || {};
    portfolio.contact.email = el("contact-email").value.trim();
    portfolio.contact.linkedin = el("contact-linkedin").value.trim();
    portfolio.contact.github = el("contact-github").value.trim();
    return portfolio;
  }

  el("publish-btn").addEventListener("click", function () {
    setPublishMessage("", true);

    if (!admin.isApiConfigured()) {
      setPublishMessage("Configure apiBase in js/admin-config.js first.", false);
      return;
    }

    var draft = window.PortfolioAdminDraft;
    if (!draft || draft.status !== "approved") {
      setPublishMessage("Approve the draft before publishing.", false);
      return;
    }
    if (!draft.file) {
      setPublishMessage("Resume PDF missing. Re-upload and approve again.", false);
      return;
    }

    if (!confirm("Publish this JSON and resume PDF to GitHub? The live site will update after GitHub Pages deploys.")) {
      return;
    }

    var btn = el("publish-btn");
    btn.disabled = true;

    admin
      .me()
      .then(function (me) {
        if (!me.res.ok) throw new Error("Not logged in. Open admin login and sign in again.");
        var portfolio = getPortfolioForPublish();
        return admin.publish(portfolio, draft.file);
      })
      .then(function (result) {
        if (!result.res.ok) {
          throw new Error(result.data.error || "Publish failed.");
        }
        setPublishMessage(
          "Published at " + (result.data.publishedAt || "now") + ". Refresh the public site in a minute.",
          true
        );
        return store.clearDraft();
      })
      .then(function () {
        if (window.DraftEditor) window.DraftEditor.clear();
        el("extract-preview-panel").hidden = true;
        if (typeof el("refresh-published-btn").click === "function") {
          el("refresh-published-btn").click();
        }
      })
      .catch(function (err) {
        setPublishMessage(err.message || "Publish failed.", false);
      })
      .finally(function () {
        if (window.PortfolioAdminDraft && window.PortfolioAdminDraft.status === "approved") {
          btn.disabled = false;
        }
      });
  });
})();