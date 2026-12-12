(function () {
  "use strict";

  var admin = window.PortfolioAdmin;
  var parser = window.ResumeParser;
  var store = window.DraftStore;
  var cfg = window.PortfolioAdminConfig || {};

  var MAX_MB = cfg.maxUploadMb || 5;

  function el(id) {
    return document.getElementById(id);
  }

  function setMessage(text, ok) {
    var node = el("extract-message");
    node.textContent = text || "";
    node.hidden = !text;
    node.className = "form-inline-msg " + (ok ? "form-inline-msg--ok" : "form-inline-msg--err");
  }

  function readFileHead(file, len) {
    return file.slice(0, len).arrayBuffer();
  }

  function validatePdfFile(file) {
    if (!file) return "Choose a PDF file.";
    if (!/\.pdf$/i.test(file.name)) return "Only PDF files are allowed.";
    if (file.type && file.type !== "application/pdf") return "Invalid file type. Upload a PDF.";
    if (file.size > MAX_MB * 1024 * 1024) return "File exceeds " + MAX_MB + " MB limit.";
    return null;
  }

  async function assertPdfMagic(file) {
    var buf = await readFileHead(file, 5);
    var bytes = new Uint8Array(buf);
    var head = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]);
    if (head !== "%PDF-") throw new Error("Invalid PDF file (bad header).");
  }

  function ensurePdfJs() {
    if (!globalThis.pdfjsLib) {
      throw new Error("PDF.js failed to load. Check your network connection.");
    }
    return globalThis.pdfjsLib;
  }

  async function extractTextFromPdf(file) {
    var pdfjsLib = ensurePdfJs();
    var buffer = await file.arrayBuffer();
    var doc = await pdfjsLib.getDocument({ data: buffer }).promise;
    var parts = [];
    for (var p = 1; p <= doc.numPages; p++) {
      var page = await doc.getPage(p);
      var content = await page.getTextContent();
      var pageText = content.items
        .map(function (item) {
          return item.str;
        })
        .join(" ");
      parts.push(pageText);
    }
    return parts.join("\n");
  }

  function renderExtractSummary(portfolio, fileLabel) {
    var section = el("extract-preview-panel");
    var summary = el("extract-summary");
    section.hidden = false;
    el("extract-json").textContent = JSON.stringify(portfolio, null, 2);

    summary.innerHTML = [
      ["Name", portfolio.name || "—"],
      ["Designation", portfolio.designation || "—"],
      ["Skills", (portfolio.skills || []).length],
      ["Experience", (portfolio.experience || []).length],
      ["Projects", (portfolio.projects || []).length],
    ]
      .map(function (row) {
        return "<li><span>" + row[0] + "</span><strong>" + row[1] + "</strong></li>";
      })
      .join("");

    el("pending-file-label").textContent = fileLabel || "—";
  }

  async function persistExtracted(portfolio, file) {
    var now = new Date().toISOString();
    await store.saveDraft({
      portfolio: portfolio,
      file: file,
      fileName: file.name,
      status: "extracted",
      extractedAt: now,
      approvedAt: null,
      editedAt: null,
    });
    return store.loadDraft();
  }

  async function runExtraction(file) {
    setMessage("Extracting text from PDF…", true);
    el("extract-btn").disabled = true;
    try {
      var err = validatePdfFile(file);
      if (err) throw new Error(err);
      await assertPdfMagic(file);

      var published = await admin.fetchPublishedPortfolio().catch(function () {
        return null;
      });
      var publishedContact = published && published.contact;

      var text = await extractTextFromPdf(file);
      if (!text || !text.trim()) {
        throw new Error("No text found in PDF. Scanned images may need OCR (not supported).");
      }

      if (!parser) throw new Error("resume-parser.js failed to load.");
      var portfolio = parser.parseResumeText(text, { publishedContact: publishedContact });

      var draft = await persistExtracted(portfolio, file);
      var label = file.name + " (" + Math.round(file.size / 1024) + " KB)";
      renderExtractSummary(portfolio, label);

      if (window.DraftEditor) {
        window.DraftEditor.onExtracted(draft);
      }

      setMessage("Extraction complete. Review and edit below, then approve.", true);
    } catch (e) {
      console.error(e);
      setMessage(e.message || "Extraction failed.", false);
    } finally {
      el("extract-btn").disabled = false;
    }
  }

  el("extract-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var input = el("resume-pdf");
    var file = input.files && input.files[0];
    runExtraction(file);
  });

  el("clear-draft-btn").addEventListener("click", function () {
    store.clearDraft().then(function () {
      el("extract-preview-panel").hidden = true;
      el("extract-json").textContent = "";
      el("raw-text-block").hidden = true;
      el("raw-text-block").textContent = "";
      el("resume-pdf").value = "";
      if (window.DraftEditor) window.DraftEditor.clear();
      setMessage("Draft cleared from this browser.", true);
    });
  });

  el("show-raw-text-btn").addEventListener("click", async function () {
    var draft = window.PortfolioAdminDraft;
    var file = draft && draft.file;
    if (!file) {
      setMessage("Upload and extract a PDF first (or re-upload if PDF was lost after refresh).", false);
      return;
    }
    try {
      var text = await extractTextFromPdf(file);
      el("raw-text-block").hidden = false;
      el("raw-text-block").textContent = text.slice(0, 12000) + (text.length > 12000 ? "\n\n…[truncated]" : "");
    } catch (e) {
      setMessage(e.message, false);
    }
  });

  el("go-to-editor-btn").addEventListener("click", function () {
    document.getElementById("review-panel").scrollIntoView({ behavior: "smooth", block: "start" });
  });
})();