/**
 * Parse resume plain text into portfolio-data.json shape (v2).
 */
(function (global) {
  "use strict";

  var SECTION_ALIASES = {
    summary: ["summary", "professional summary", "profile", "about", "about me", "objective"],
    skills: ["skills", "technical skills", "core competencies", "technologies", "tools"],
    experience: ["experience", "work experience", "professional experience", "employment", "work history"],
    projects: ["projects", "personal projects", "key projects", "selected projects"],
    education: ["education", "academic", "qualifications"],
    certifications: ["certifications", "certificates", "licenses", "professional certifications"],
  };

  var EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  var LINKEDIN_RE = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[\w%-]+/gi;
  var GITHUB_RE = /(?:https?:\/\/)?(?:www\.)?github\.com\/[\w%-]+/gi;
  var DATE_RANGE_RE =
    /((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4})\s*[-–—to]+\s*(Present|Current|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4})/gi;

  function normalizeLine(line) {
    return String(line).replace(/\s+/g, " ").trim();
  }

  function isSectionHeader(line) {
    var clean = line.toLowerCase().replace(/[^a-z0-9\s/&-]/g, "").trim();
    if (clean.length < 3 || clean.length > 60) return null;
    var keys = Object.keys(SECTION_ALIASES);
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k];
      var aliases = SECTION_ALIASES[key];
      for (var a = 0; a < aliases.length; a++) {
        var alias = aliases[a];
        if (clean === alias || clean.indexOf(alias + " ") === 0) return key;
      }
    }
    return null;
  }

  function splitSections(text) {
    var sections = {};
    var current = null;
    text.split(/\r?\n/).forEach(function (raw) {
      var line = normalizeLine(raw);
      if (!line) {
        if (current) sections[current].push("");
        return;
      }
      var header = isSectionHeader(line);
      if (header) {
        current = header;
        sections[current] = sections[current] || [];
        return;
      }
      if (current) sections[current].push(line);
    });
    return sections;
  }

  function parseSkills(lines) {
    var blob = lines.join(" ");
    var tokens = [];
    blob.split(/[,;|•·\n]/).forEach(function (part) {
      var t = part.trim();
      if (t && t.length > 1 && t.length < 80) tokens.push(t);
    });
    if (!tokens.length) tokens = lines.filter(function (l) {
      return l.trim();
    });
    var unique = [];
    var seen = {};
    tokens.forEach(function (t) {
      var key = t.toLowerCase();
      if (!seen[key]) {
        seen[key] = true;
        unique.push(t);
      }
    });
    return unique.slice(0, 40);
  }

  function parseBullets(lines) {
    var bullets = [];
    lines.forEach(function (line) {
      if (/^[\-\•\*▪]\s+/.test(line) || /^\d+[\.\)]\s+/.test(line)) {
        bullets.push(line.replace(/^[\-\•\*▪\d\.\)\s]+/, "").trim());
      } else if (line && !bullets.length) {
        bullets.push(line);
      }
    });
    return bullets.filter(Boolean);
  }

  function dateRangeOnLine(line) {
    DATE_RANGE_RE.lastIndex = 0;
    return DATE_RANGE_RE.exec(line);
  }

  function parseExperience(lines) {
    var jobs = [];
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      var dr = dateRangeOnLine(line);
      var titleLine = line;
      var company = "";
      var start = "";
      var end = "";

      if (dr) {
        start = dr[1];
        end = dr[2];
        titleLine = line.replace(DATE_RANGE_RE, "").replace(/^[|\s,-]+|[|\s,-]+$/g, "").trim();
        DATE_RANGE_RE.lastIndex = 0;
      }
      if (i + 1 < lines.length && !dateRangeOnLine(lines[i + 1])) {
        var nxt = lines[i + 1];
        if (nxt.length < 120 && !/^[\-\•\*]/.test(nxt)) {
          company = nxt;
          i += 1;
        }
      }

      var block = [];
      i += 1;
      while (i < lines.length) {
        if (dateRangeOnLine(lines[i]) && parseBullets(block).length) break;
        if (isSectionHeader(lines[i])) break;
        block.push(lines[i]);
        i += 1;
      }

      var highlights = parseBullets(block);
      if (titleLine || company || highlights.length) {
        jobs.push({
          title: titleLine || "Role",
          company: company,
          start: start,
          end: end,
          location: "",
          highlights: highlights,
          technologies: [],
        });
      }
      if (!dr && !block.length) i += 1;
    }
    return jobs.slice(0, 15);
  }

  function parseProjects(lines) {
    var projects = [];
    var chunk = [];
    var all = lines.concat([""]);
    all.forEach(function (line) {
      if (!line.trim()) {
        if (chunk.length) {
          projects.push({
            name: chunk[0].slice(0, 120),
            description: chunk.slice(1).join(" ").slice(0, 2000),
            technologies: [],
          });
          chunk = [];
        }
        return;
      }
      if (/^[\-\•\*]/.test(line) && chunk.length) {
        chunk.push(line.replace(/^[\-\•\*]\s+/, ""));
      } else if (!chunk.length) {
        chunk = [line];
      } else {
        chunk.push(line);
      }
    });
    return projects.slice(0, 20);
  }

  function parseEducation(lines) {
    var entries = [];
    lines.forEach(function (line) {
      if (!line.trim()) return;
      var dr = dateRangeOnLine(line);
      var start = "";
      var end = "";
      var row = line;
      if (dr) {
        start = dr[1];
        end = dr[2];
        row = line.replace(DATE_RANGE_RE, "").replace(/^[|\s,-]+|[|\s,-]+$/g, "").trim();
        DATE_RANGE_RE.lastIndex = 0;
      }
      entries.push({
        degree: row,
        institution: "",
        field: "",
        start: start,
        end: end,
        details: "",
      });
    });
    return entries.slice(0, 10);
  }

  function parseCertifications(lines) {
    var certs = [];
    lines.forEach(function (line) {
      line = line.replace(/^[\-\•\*]\s+/, "").trim();
      if (!line) return;
      var year = "";
      var ym = line.match(/\b(19|20)\d{2}\b/);
      if (ym) year = ym[0];
      certs.push({ name: line, issuer: "", date: year });
    });
    return certs.slice(0, 25);
  }

  function guessName(lines) {
    for (var i = 0; i < Math.min(8, lines.length); i++) {
      var clean = normalizeLine(lines[i]);
      if (!clean || clean.indexOf("@") >= 0 || clean.toLowerCase().indexOf("http") >= 0) continue;
      if (clean.split(/\s+/).length <= 5 && clean.length < 50 && !dateRangeOnLine(clean)) {
        if (!isSectionHeader(clean)) return clean;
      }
    }
    return "";
  }

  function guessDesignation(lines, name) {
    var fallback = "AI/ML Engineer | MLOps Engineer";
    var keys = ["engineer", "scientist", "developer", "architect", "consultant", "analyst", "mlops", "machine learning"];
    for (var i = 0; i < Math.min(12, lines.length); i++) {
      var clean = normalizeLine(lines[i]);
      if (!clean || clean === name) continue;
      var lower = clean.toLowerCase();
      for (var k = 0; k < keys.length; k++) {
        if (lower.indexOf(keys[k]) >= 0 && clean.length < 120) return clean;
      }
    }
    return fallback;
  }

  function mergeContact(portfolio, publishedContact) {
    if (!publishedContact) return portfolio;
    portfolio.contact = portfolio.contact || {};
    ["email", "linkedin", "github"].forEach(function (field) {
      if (!portfolio.contact[field] && publishedContact[field]) {
        portfolio.contact[field] = publishedContact[field];
      }
    });
    return portfolio;
  }

  function parseResumeText(text, options) {
    options = options || {};
    var lines = text
      .split(/\r?\n/)
      .map(normalizeLine)
      .filter(function (l) {
        return l;
      });
    var sections = splitSections(text);

    var summaryLines = sections.summary || [];
    var summary = summaryLines.join(" ").trim().slice(0, 4000);
    if (!summary && lines.length) summary = lines.slice(0, 5).join(" ").slice(0, 800);

    var name = guessName(lines);
    var designation = guessDesignation(lines, name);

    var emails = text.match(EMAIL_RE) || [];
    var linkedin = text.match(LINKEDIN_RE) || [];
    var github = text.match(GITHUB_RE) || [];

    var portfolio = {
      publishedAt: "",
      name: name,
      designation: designation,
      summary: summary,
      skills: parseSkills(sections.skills || []),
      experience: parseExperience(sections.experience || []),
      projects: parseProjects(sections.projects || []),
      certifications: parseCertifications(sections.certifications || []),
      education: parseEducation(sections.education || []),
      contact: {
        email: emails[0] || "",
        linkedin: linkedin[0] || "",
        github: github[0] || "",
      },
    };

    return mergeContact(portfolio, options.publishedContact);
  }

  global.ResumeParser = {
    parseResumeText: parseResumeText,
  };
})(window);