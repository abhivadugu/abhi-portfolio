/**
 * Renders portfolio-data.json into the public site.
 * Schema: see data/portfolio-data.json
 */
(function (global) {
  "use strict";

  function escapeHtml(text) {
    if (text == null || text === "") return "";
    var div = document.createElement("div");
    div.textContent = String(text);
    return div.innerHTML;
  }

  function normalizeHref(value, kind) {
    if (!value || !String(value).trim()) return "";
    var u = String(value).trim();
    if (/^https?:\/\//i.test(u)) return u;
    if (kind === "email") {
      return u.indexOf("mailto:") === 0 ? u : "mailto:" + u;
    }
    if (kind === "linkedin") {
      return "https://www.linkedin.com/in/" + u.replace(/^\/+/, "");
    }
    if (kind === "github") {
      return "https://github.com/" + u.replace(/^\/+/, "");
    }
    return u;
  }

  function displayLink(href, label) {
    return (
      '<a href="' +
      escapeHtml(href) +
      '" target="_blank" rel="noopener noreferrer">' +
      escapeHtml(label || href) +
      "</a>"
    );
  }

  function techTags(items) {
    if (!items || !items.length) return "";
    return (
      '<div class="tech-tags">' +
      items
        .map(function (t) {
          return "<span>" + escapeHtml(t) + "</span>";
        })
        .join("") +
      "</div>"
    );
  }

  function renderHero(data, resumeHref) {
    var name = data.name || "Portfolio";
    var designation = data.designation || "AI/ML Engineer | MLOps Engineer";
    var summary = data.summary || "";
    var contact = data.contact || {};

    setText("#home-heading", name);
    setText(".hero-designation", designation);
    setText(".hero-summary", summary || "Professional summary will appear after you publish portfolio data.");

    document.querySelector(".logo").textContent = name;
    document.querySelector(".footer-name").textContent = name;
    document.title = name + " | " + designation;

    var resumeLink = document.getElementById("resume-link");
    if (resumeLink && resumeHref) {
      resumeLink.href = resumeHref;
    }

    var social = document.getElementById("hero-social");
    social.innerHTML = "";
    if (contact.linkedin) {
      var li = normalizeHref(contact.linkedin, "linkedin");
      social.innerHTML +=
        '<a class="social-link" href="' +
        escapeHtml(li) +
        '" target="_blank" rel="noopener noreferrer">LinkedIn</a>';
    }
    if (contact.github) {
      var gh = normalizeHref(contact.github, "github");
      social.innerHTML +=
        '<a class="social-link" href="' +
        escapeHtml(gh) +
        '" target="_blank" rel="noopener noreferrer">GitHub</a>';
    }
    if (!contact.linkedin && !contact.github) {
      social.innerHTML = '<span class="muted">Social links available in Contact.</span>';
    }
  }

  function renderAbout(data) {
    var el = document.getElementById("about-summary");
    var summary = data.summary || "";
    el.textContent = summary || "No summary published yet.";
    el.classList.toggle("is-empty", !summary);
  }

  function renderSkills(data) {
    var grid = document.getElementById("skills-grid");
    var skills = data.skills || [];
    if (!skills.length) {
      grid.innerHTML = '<p class="empty-state">No skills listed yet.</p>';
      return;
    }

    if (typeof skills[0] === "string") {
      grid.innerHTML =
        '<article class="skill-card">' +
        "<h3>Technical</h3>" +
        '<ul class="skill-chips">' +
        skills
          .map(function (s) {
            return "<li>" + escapeHtml(s) + "</li>";
          })
          .join("") +
        "</ul></article>";
      return;
    }

    grid.innerHTML = skills
      .map(function (cat) {
        var items = cat.items || cat.skills || [];
        return (
          '<article class="skill-card">' +
          "<h3>" +
          escapeHtml(cat.name || cat.category || "Skills") +
          "</h3>" +
          '<ul class="skill-chips">' +
          items
            .map(function (s) {
              return "<li>" + escapeHtml(s) + "</li>";
            })
            .join("") +
          "</ul></article>"
        );
      })
      .join("");
  }

  function renderExperience(data) {
    var root = document.getElementById("experience-timeline");
    var empty = document.getElementById("experience-empty");
    var items = data.experience || [];
    if (!items.length) {
      root.innerHTML = "";
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    root.innerHTML = items
      .map(function (job) {
        var title = escapeHtml(job.title || "Role");
        var company = job.company
          ? ' <span class="timeline-company">@ ' + escapeHtml(job.company) + "</span>"
          : "";
        var dates = [job.start, job.end].filter(Boolean).join(" — ");
        var meta = escapeHtml(dates + (job.location ? " · " + job.location : ""));
        var body = "";
        if (job.highlights && job.highlights.length) {
          body =
            "<ul>" +
            job.highlights
              .map(function (h) {
                return "<li>" + escapeHtml(h) + "</li>";
              })
              .join("") +
            "</ul>";
        } else if (job.description) {
          body = "<p>" + escapeHtml(job.description) + "</p>";
        }
        return (
          '<article class="timeline-item">' +
          "<h3>" +
          title +
          company +
          "</h3>" +
          (meta ? '<p class="timeline-meta">' + meta + "</p>" : "") +
          body +
          techTags(job.technologies) +
          "</article>"
        );
      })
      .join("");
  }

  function renderProjects(data) {
    var grid = document.getElementById("projects-grid");
    var empty = document.getElementById("projects-empty");
    var items = data.projects || [];
    if (!items.length) {
      grid.innerHTML = "";
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    grid.innerHTML = items
      .map(function (p) {
        var name = typeof p === "string" ? p : p.name;
        var desc = typeof p === "string" ? "" : p.description || p.objective || "";
        return (
          '<article class="project-card">' +
          "<h3>" +
          escapeHtml(name) +
          "</h3>" +
          (desc ? '<p class="project-desc">' + escapeHtml(desc) + "</p>" : "") +
          techTags(typeof p === "object" ? p.technologies : []) +
          "</article>"
        );
      })
      .join("");
  }

  function renderAchievements(data) {
    var list = document.getElementById("achievement-list");
    var empty = document.getElementById("achievements-empty");
    var items = data.achievements || [];
    if (!items.length) {
      list.innerHTML = "";
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    list.innerHTML = items
      .map(function (a) {
        if (typeof a === "string") {
          return (
            '<li class="achievement-item">' +
            '<span class="achievement-title">' +
            escapeHtml(a) +
            "</span></li>"
          );
        }
        var meta = [a.organization, a.date].filter(Boolean).join(" · ");
        return (
          '<li class="achievement-item">' +
          '<span class="achievement-title">' +
          escapeHtml(a.title || a.name || "Achievement") +
          "</span>" +
          (meta ? '<span class="achievement-meta muted">' + escapeHtml(meta) + "</span>" : "") +
          (a.description ? '<p class="achievement-desc">' + escapeHtml(a.description) + "</p>" : "") +
          "</li>"
        );
      })
      .join("");
  }

  function renderCertifications(data) {
    var list = document.getElementById("cert-list");
    var empty = document.getElementById("certifications-empty");
    var items = data.certifications || [];
    if (!items.length) {
      list.innerHTML = "";
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    list.innerHTML = items
      .map(function (c) {
        if (typeof c === "string") {
          return (
            '<li class="cert-list-item"><span class="cert-name">' +
            escapeHtml(c) +
            "</span></li>"
          );
        }
        return (
          '<li class="cert-list-item">' +
          '<span class="cert-name">' +
          escapeHtml(c.name) +
          "</span>" +
          '<span class="cert-meta muted">' +
          escapeHtml([c.issuer, c.date].filter(Boolean).join(" · ")) +
          "</span></li>"
        );
      })
      .join("");
  }

  function renderEducation(data) {
    var root = document.getElementById("education-timeline");
    var empty = document.getElementById("education-empty");
    var items = data.education || [];
    if (!items.length) {
      root.innerHTML = "";
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    root.innerHTML = items
      .map(function (e) {
        var heading = e.degree || e.institution || "Education";
        var parts = [];
        if (e.institution && e.degree) parts.push(e.institution);
        if (e.start || e.end) parts.push([e.start, e.end].filter(Boolean).join(" — "));
        if (e.field) parts.push(e.field);
        return (
          '<article class="timeline-item">' +
          "<h3>" +
          escapeHtml(heading) +
          "</h3>" +
          (parts.length ? '<p class="timeline-meta">' + escapeHtml(parts.join(" · ")) + "</p>" : "") +
          (e.details ? "<p>" + escapeHtml(e.details) + "</p>" : "") +
          "</article>"
        );
      })
      .join("");
  }

  function renderContact(data) {
    var contact = data.contact || {};
    var lead = document.getElementById("contact-lead");
    var list = document.getElementById("contact-list");
    var rows = [];

    if (contact.email) {
      var mail = normalizeHref(contact.email, "email");
      rows.push(
        "<li><span class='contact-label'>Email</span><span class='contact-value'>" +
          displayLink(mail, contact.email.replace(/^mailto:/i, "")) +
          "</span></li>"
      );
    }
    if (contact.linkedin) {
      var li = normalizeHref(contact.linkedin, "linkedin");
      rows.push(
        "<li><span class='contact-label'>LinkedIn</span><span class='contact-value'>" +
          displayLink(li, li) +
          "</span></li>"
      );
    }
    if (contact.github) {
      var gh = normalizeHref(contact.github, "github");
      rows.push(
        "<li><span class='contact-label'>GitHub</span><span class='contact-value'>" +
          displayLink(gh, gh) +
          "</span></li>"
      );
    }

    if (rows.length) {
      lead.textContent = "Open to professional conversations.";
      list.innerHTML = rows.join("");
    } else {
      lead.textContent = "Contact details will appear after you publish portfolio data.";
      list.innerHTML = "";
    }
  }

  function setText(selector, value) {
    document.querySelectorAll(selector).forEach(function (el) {
      el.textContent = value;
    });
  }

  function renderAll(data, options) {
    options = options || {};
    var cacheVer = data.publishedAt || options.cacheVersion || "";
    var resumePath = options.resumePath || "assets/resume/resume.pdf";
    var resumeUrl = new URL(resumePath, window.location.href);
    if (cacheVer) {
      resumeUrl.searchParams.set("v", cacheVer);
    }

    renderHero(data, resumeUrl.href);
    renderAbout(data);
    renderSkills(data);
    renderExperience(data);
    renderProjects(data);
    renderAchievements(data);
    renderCertifications(data);
    renderEducation(data);
    renderContact(data);
  }

  global.PortfolioRender = {
    renderAll: renderAll,
    escapeHtml: escapeHtml,
  };
})(window);