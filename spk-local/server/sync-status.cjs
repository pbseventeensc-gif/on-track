"use strict";
const fs = require("node:fs");
const path = require("node:path");

function emptyChannel() {
  return {
    last_sync_at: "",
    last_import_at: "",
    last_filename: "",
    last_result: "",
    source: "",
  };
}

function emptyState() {
  return {
    last_sync_at: "",
    spk: emptyChannel(),
    sj: emptyChannel(),
  };
}

function createSyncStatusStore({ statusFile = "" } = {}) {
  const resolvedFile = statusFile ? path.resolve(statusFile) : "";
  let memoryState = emptyState();

  function readFromDisk() {
    if (!resolvedFile) return memoryState;
    try {
      const raw = JSON.parse(fs.readFileSync(resolvedFile, "utf8"));
      return {
        last_sync_at: String(raw?.last_sync_at || ""),
        spk: { ...emptyChannel(), ...(raw?.spk || {}) },
        sj: { ...emptyChannel(), ...(raw?.sj || {}) },
      };
    } catch {
      return emptyState();
    }
  }

  function writeToDisk(next) {
    memoryState = next;
    if (!resolvedFile) return;
    fs.mkdirSync(path.dirname(resolvedFile), { recursive: true });
    const tmp = resolvedFile + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + "\n", {
      mode: 0o600,
    });
    fs.renameSync(tmp, resolvedFile);
  }

  function record(
    channel,
    {
      source = "health",
      filename = "",
      importedCount = 0,
      updatedCount = 0,
      ok = true,
    } = {},
  ) {
    const ch = channel === "sj" ? "sj" : "spk";
    const ts = new Date().toISOString();
    const state = readFromDisk();
    const prev = state[ch] || emptyChannel();
    const nextChannel = {
      ...prev,
      last_sync_at: ts,
      source: String(source || "health"),
    };
    if (source === "auto-import") {
      nextChannel.last_import_at = ts;
      if (filename) nextChannel.last_filename = String(filename);
      nextChannel.last_result = ok
        ? `+${Number(importedCount) || 0} baru, ${Number(updatedCount) || 0} update`
        : "gagal";
    }
    const next = {
      ...state,
      last_sync_at: ts,
      [ch]: nextChannel,
    };
    writeToDisk(next);
    return next;
  }

  return {
    statusFile: resolvedFile,
    read: readFromDisk,
    record,
  };
}

module.exports = { createSyncStatusStore };
