/**
 * Local draft persistence (browser only). JSON in sessionStorage; PDF in IndexedDB.
 */
(function (global) {
  "use strict";

  var META_KEY = "portfolio_admin_draft_meta_v2";
  var DB_NAME = "portfolio_admin_v1";
  var DB_VERSION = 1;
  var PDF_STORE = "pdfs";
  var PDF_ID = "pending";

  function openDb() {
    return new Promise(function (resolve, reject) {
      if (!global.indexedDB) {
        reject(new Error("IndexedDB not available"));
        return;
      }
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onerror = function () {
        reject(req.error);
      };
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(PDF_STORE)) {
          db.createObjectStore(PDF_STORE);
        }
      };
      req.onsuccess = function () {
        resolve(req.result);
      };
    });
  }

  function savePdf(file) {
    if (!file) return Promise.resolve();
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(PDF_STORE, "readwrite");
        tx.oncomplete = function () {
          db.close();
          resolve();
        };
        tx.onerror = function () {
          reject(tx.error);
        };
        tx.objectStore(PDF_STORE).put({ blob: file, name: file.name, type: file.type }, PDF_ID);
      });
    });
  }

  function loadPdf() {
    return openDb()
      .then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(PDF_STORE, "readonly");
          var req = tx.objectStore(PDF_STORE).get(PDF_ID);
          req.onsuccess = function () {
            db.close();
            var row = req.result;
            if (!row || !row.blob) {
              resolve(null);
              return;
            }
            var file =
              row.blob instanceof File
                ? row.blob
                : new File([row.blob], row.name || "resume.pdf", { type: row.type || "application/pdf" });
            resolve(file);
          };
          req.onerror = function () {
            reject(req.error);
          };
        });
      })
      .catch(function () {
        return null;
      });
  }

  function clearPdf() {
    return openDb()
      .then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(PDF_STORE, "readwrite");
          tx.oncomplete = function () {
            db.close();
            resolve();
          };
          tx.onerror = function () {
            reject(tx.error);
          };
          tx.objectStore(PDF_STORE).delete(PDF_ID);
        });
      })
      .catch(function () {});
  }

  function saveMeta(meta) {
    sessionStorage.setItem(META_KEY, JSON.stringify(meta));
  }

  function loadMeta() {
    try {
      var raw = sessionStorage.getItem(META_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveDraft(payload) {
    var meta = {
      portfolio: payload.portfolio,
      fileName: payload.fileName || "",
      status: payload.status || "extracted",
      extractedAt: payload.extractedAt || null,
      approvedAt: payload.approvedAt || null,
      editedAt: payload.editedAt || null,
    };
    saveMeta(meta);
    window.PortfolioAdminDraft = {
      portfolio: meta.portfolio,
      fileName: meta.fileName,
      file: payload.file || null,
      status: meta.status,
      extractedAt: meta.extractedAt,
      approvedAt: meta.approvedAt,
      editedAt: meta.editedAt,
    };
    var pdfPromise = payload.file ? savePdf(payload.file) : Promise.resolve();
    return pdfPromise.then(function () {
      return meta;
    });
  }

  function loadDraft() {
    var meta = loadMeta();
    if (!meta || !meta.portfolio) return Promise.resolve(null);
    return loadPdf().then(function (file) {
      var draft = {
        portfolio: meta.portfolio,
        fileName: meta.fileName,
        file: file,
        status: meta.status || "extracted",
        extractedAt: meta.extractedAt,
        approvedAt: meta.approvedAt,
        editedAt: meta.editedAt,
      };
      window.PortfolioAdminDraft = draft;
      return draft;
    });
  }

  function clearDraft() {
    sessionStorage.removeItem(META_KEY);
    window.PortfolioAdminDraft = null;
    return clearPdf();
  }

  global.DraftStore = {
    saveDraft: saveDraft,
    loadDraft: loadDraft,
    clearDraft: clearDraft,
    loadPdf: loadPdf,
  };
})(window);