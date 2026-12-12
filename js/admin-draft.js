(function () {
  "use strict";

  var store = window.DraftStore;
  if (!store) return;

  function el(id) {
    return document.getElementById(id);
  }

  function setEditorMessage(text, ok) {
    var node = el("editor-message");
    node.textContent = text || "";
    node.hidden = !text;
    node.className = "form-inline-msg " + (ok ? "form-inline-msg--ok" : "form-inline-msg--err");
  }

  function setDraftStatus(status, approvedAt) {
    var badge = el("draft-status-badge");
    var labels = {
      extracted: { text: "Extracted — not approved", className: "draft-badge draft-badge--warn" },
      edited: { text: "Edited — not approved", className: "draft-badge draft-badge--warn" },
      approved: { text: "Approved — ready to publish", className: "draft-badge draft-badge--ok" },
      empty: { text: "No active draft", className: "draft-badge draft-badge--muted" },
    };
    var info = labels[status] || labels.empty;
    badge.textContent = info.text + (approvedAt ? " · " + approvedAt : "");
    badge.className = info.className;

    var publishNote = el("publish-readiness");
    var publishBtn = el("publish-btn");
    var apiReady = window.PortfolioAdmin && window.PortfolioAdmin.isApiConfigured();
    if (status === "approved" && apiReady) {
      publishNote.textContent =
        "Draft approved. Log in if needed, then publish to GitHub (commits JSON + resume PDF).";
      publishBtn.disabled = false;
      publishBtn.setAttribute("aria-disabled", "false");
    } else if (status === "approved") {
      publishNote.textContent =
        "Draft approved. Set apiBase in js/admin-config.js to your Worker URL to enable publish.";
      publishBtn.disabled = true;
      publishBtn.setAttribute("aria-disabled", "true");
    } else {
      publishNote.textContent = "Approve your draft in the section above before publishing.";
      publishBtn.disabled = true;
      publishBtn.setAttribute("aria-disabled", "true");
    }
    publishBtn.textContent = "Approve & publish";
  }

  function applyContactToPortfolio(portfolio) {
    portfolio.contact = portfolio.contact || {};
    portfolio.contact.email = el("contact-email").value.trim();
    portfolio.contact.linkedin = el("contact-linkedin").value.trim();
    portfolio.contact.github = el("contact-github").value.trim();
    return portfolio;
  }

  function fillContactFields(portfolio) {
    var c = (portfolio && portfolio.contact) || {};
    el("contact-email").value = c.email || "";
    el("contact-linkedin").value = c.linkedin || "";
    el("contact-github").value = c.github || "";
  }

  function parseEditorJson() {
    var raw = el("draft-json").value.trim();
    if (!raw) throw new Error("Draft JSON is empty.");
    return JSON.parse(raw);
  }

  function validatePortfolio(portfolio) {
    var warnings = [];
    if (!portfolio.name || !String(portfolio.name).trim()) warnings.push("Name is empty.");
    if (!portfolio.designation || !String(portfolio.designation).trim()) warnings.push("Designation is empty.");
    if (!portfolio.summary || !String(portfolio.summary).trim()) warnings.push("Summary is empty.");
    if (!portfolio.experience || !portfolio.experience.length) warnings.push("No experience entries.");
    if (!portfolio.contact || !portfolio.contact.email) warnings.push("Email is empty in contact.");
    return warnings;
  }

  function loadEditorFromDraft(draft) {
    var panel = el("review-panel");
    if (!draft || !draft.portfolio) {
      panel.classList.add("review-panel--empty");
      el("draft-json").value = "";
      fillContactFields(null);
      el("draft-file-label").textContent = "—";
      setDraftStatus("empty");
      return;
    }

    panel.classList.remove("review-panel--empty");
    el("draft-json").value = JSON.stringify(draft.portfolio, null, 2);
    fillContactFields(draft.portfolio);
    el("draft-file-label").textContent = draft.fileName
      ? draft.fileName + (draft.file ? " (PDF in browser)" : " (PDF missing — re-upload)")
      : "—";
    setDraftStatus(draft.status || "extracted", draft.approvedAt || "");
    el("extract-json").textContent = JSON.stringify(draft.portfolio, null, 2);
    el("extract-preview-panel").hidden = false;
    el("pending-file-label").textContent = el("draft-file-label").textContent;
  }

  function saveDraft(status) {
    try {
      var portfolio = parseEditorJson();
      portfolio = applyContactToPortfolio(portfolio);
      var existing = window.PortfolioAdminDraft || {};
      var file = existing.file || null;
      var now = new Date().toISOString();
      var approvedAt = status === "approved" ? now : null;
      return store
        .saveDraft({
          portfolio: portfolio,
          file: file,
          fileName: existing.fileName || (file && file.name) || "",
          status: status,
          extractedAt: existing.extractedAt || now,
          editedAt: status === "edited" || status === "approved" ? now : existing.editedAt,
          approvedAt: approvedAt,
        })
        .then(function () {
          return store.loadDraft();
        })
        .then(function (draft) {
          loadEditorFromDraft(draft);
          return draft;
        });
    } catch (e) {
      return Promise.reject(e);
    }
  }

  function initButtons() {
    el("save-draft-btn").addEventListener("click", function () {
      setEditorMessage("", true);
      saveDraft("edited")
        .then(function () {
          setEditorMessage("Draft saved in this browser.", true);
        })
        .catch(function (err) {
          setEditorMessage(err.message || "Could not save draft.", false);
        });
    });

    el("approve-draft-btn").addEventListener("click", function () {
      setEditorMessage("", true);
      var draft = window.PortfolioAdminDraft;
      if (!draft || !draft.file) {
        setEditorMessage("Upload the resume PDF again before approving (file not found in browser storage).", false);
        return;
      }
      saveDraft("approved")
        .then(function (updated) {
          var warnings = validatePortfolio(updated.portfolio);
          if (warnings.length) {
            setEditorMessage("Approved with warnings: " + warnings.join(" "), true);
          } else {
            setEditorMessage("Draft approved. You can publish when the Worker is configured.", true);
          }
          document.getElementById("review-panel").scrollIntoView({ behavior: "smooth", block: "start" });
        })
        .catch(function (err) {
          setEditorMessage(err.message || "Approval failed.", false);
        });
    });

    el("reload-from-extract-btn").addEventListener("click", function () {
      var draft = window.PortfolioAdminDraft;
      if (!draft || !draft.portfolio) {
        setEditorMessage("No extracted draft available.", false);
        return;
      }
      loadEditorFromDraft(draft);
      setEditorMessage("Reloaded from current draft state.", true);
    });

    el("contact-apply-btn").addEventListener("click", function () {
      try {
        var portfolio = parseEditorJson();
        portfolio = applyContactToPortfolio(portfolio);
        el("draft-json").value = JSON.stringify(portfolio, null, 2);
        setEditorMessage("Contact fields applied to JSON (click Save draft to persist).", true);
      } catch (err) {
        setEditorMessage(err.message, false);
      }
    });
  }

  window.DraftEditor = {
    loadFromDraft: loadEditorFromDraft,
    onExtracted: function (draft) {
      loadEditorFromDraft(draft);
      setEditorMessage("Extraction loaded into the editor below.", true);
      el("review-panel").scrollIntoView({ behavior: "smooth", block: "start" });
    },
    clear: function () {
      loadEditorFromDraft(null);
      setEditorMessage("", true);
    },
  };

  initButtons();
  store.loadDraft().then(function (draft) {
    if (draft) {
      loadEditorFromDraft(draft);
      var extractMsg = document.getElementById("extract-message");
      if (extractMsg) {
        extractMsg.hidden = false;
        extractMsg.className = "form-inline-msg form-inline-msg--ok";
        extractMsg.textContent = "Restored draft from this browser.";
      }
    } else {
      setDraftStatus("empty");
    }
  });
})();