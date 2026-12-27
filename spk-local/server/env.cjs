"use strict";
const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "../..");

function stripQuotes(value) {
  const s = String(value || "").trim();
  if (s.length >= 2) {
    if (s.startsWith('"') && s.endsWith('"')) {
      return s
        .slice(1, -1)
        .replace(/\\n/g, "\n")
        .replace(/\\r/g, "\r")
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, "\\");
    }
    if (s.startsWith("'") && s.endsWith("'")) {
      return s.slice(1, -1);
    }
  }
  return s;
}

function loadEnvFile(envPath) {
  const target = envPath
    ? path.resolve(envPath)
    : process.env.SPK_ENV_FILE
      ? path.resolve(process.env.SPK_ENV_FILE)
      : path.join(REPO_ROOT, ".env");

  if (!fs.existsSync(target)) {
    return { loaded: false, path: target, count: 0 };
  }

  const content = fs.readFileSync(target, "utf8");
  let count = 0;
  for (const rawLine of content.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("export ")) line = line.slice(7).trim();
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    const value = stripQuotes(line.slice(eqIdx + 1));
    if (process.env[key] === undefined) {
      process.env[key] = value;
      count++;
    }
  }
  return { loaded: true, path: target, count };
}

module.exports = { loadEnvFile };
