const crypto = require("node:crypto");

function setCsp(req, res, secure, level, moduleName) {
  const nonce = crypto.randomBytes(18).toString("base64");
  const collectorPort = process.env.COLLECTOR_PORT || 9000;
  const appPort = process.env.APP_PORT || 8080;
  res.locals.nonce = nonce;
  if (secure) {
    res.setHeader(
      "Content-Security-Policy",
      `default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: http://localhost:${collectorPort}; connect-src 'self' http://localhost:${collectorPort}; frame-src http://localhost:${appPort}; object-src 'none'; base-uri 'self'; frame-ancestors 'self'`
    );
  } else if (moduleName === "blind" && level === "high") {
    res.setHeader("Content-Security-Policy", `default-src 'self'; script-src 'self'; img-src 'self' data: http://localhost:${collectorPort}; connect-src 'self' http://localhost:${collectorPort}; object-src 'none'; base-uri 'self'`);
  }
  return nonce;
}

module.exports = { setCsp };
