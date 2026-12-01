const crypto = require("node:crypto");

function flagFor(moduleName, level) {
  const secret = process.env.LAB_SECRET;
  if (!secret || secret.length < 24) {
    throw new Error("LAB_SECRET must contain at least 24 characters");
  }
  const digest = crypto
    .createHmac("sha256", secret)
    .update(`${moduleName}:${level}`)
    .digest("hex")
    .slice(0, 8);
  return `FLAG{${moduleName}-${level}-${digest}}`;
}

module.exports = { flagFor };
