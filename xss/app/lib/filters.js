function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function reflected(value, level) {
  if (level === "medium") {
    return value.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/, "");
  }
  return value;
}

function stored(value, level) {
  if (level === "medium") {
    return value
      .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
      .replace(/javascript:/gi, "");
  }
  if (level === "high") {
    return value.replace(/<\/?([a-z][a-z0-9]*)\b[^>]*>/gi, (tag, name) => {
      if (!["b", "i", "a", "img"].includes(name.toLowerCase())) return "";
      return tag.replace(/on[a-z]+=/g, "");
    });
  }
  return value;
}

function attributeName(value, level) {
  if (level === "medium") return value.replace(/</g, "&lt;").replace(/>/g, "&gt;");
  if (level === "high") {
    return value.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  return value;
}

function attributeWebsite(value, level) {
  if (level === "high" && /^javascript:/.test(value)) return "#blocked";
  return value;
}

function safeWebsite(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "#";
  } catch {
    return "#";
  }
}

module.exports = { escapeHtml, reflected, stored, attributeName, attributeWebsite, safeWebsite };
