"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { DatabaseSync } = require("node:sqlite");
const { createPhotoStore } = require("../spk-local/server/photo-store.cjs");
const { createSyncStatusStore } = require("../spk-local/server/sync-status.cjs");
const { loadEnvFile } = require("../spk-local/server/env.cjs");
const { createStandaloneServer } = require("../spk-local/server/standalone.cjs");

// 1x1 WebP valid binary (RIFF....WEBP)
const SAMPLE_WEBP = Buffer.from(
  "UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=",
  "base64",
);
const SAMPLE_WEBP_DATA_URL = `data:image/webp;base64,${SAMPLE_WEBP.toString("base64")}`;

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("photo-store saves WebP, rejects invalid payloads and blocks path traversal", () => {
  const dir = makeTempDir("wtrack-photo-");
  try {
    const store = createPhotoStore({ photosDir: dir });
    const saved = store.savePhotoDataUrl(SAMPLE_WEBP_DATA_URL, {
      jobId: "job-123",
    });
    assert.match(saved.url, /^\/spk-local\/api\/qc-photos\/\d{4}-\d{2}-\d{2}\/qc_job-123_.*\.webp$/);
    assert.equal(saved.mime, "image/webp");
    assert.equal(saved.bytes, SAMPLE_WEBP.length);

    const resolved = store.resolvePhotoPath(saved.relativePath);
    assert.ok(resolved);
    assert.equal(resolved.mime, "image/webp");
    assert.deepEqual(fs.readFileSync(resolved.absPath), SAMPLE_WEBP);

    // Reject path traversal
    assert.equal(store.resolvePhotoPath("../secret.txt"), null);
    assert.equal(store.resolvePhotoPath("2026-01-01/../../etc/passwd"), null);

    // Reject non-image data URL
    assert.throws(() =>
      store.savePhotoDataUrl("data:text/plain;base64,SGVsbG8=", { jobId: "x" }),
    );
    // Reject spoofed MIME with non-WebP bytes
    assert.throws(() =>
      store.savePhotoDataUrl("data:image/webp;base64,SGVsbG8gd29ybGQh", { jobId: "x" }),
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("env.cjs loads .env without overriding existing process.env", () => {
  const dir = makeTempDir("wtrack-env-");
  const envFile = path.join(dir, ".env");
  fs.writeFileSync(
    envFile,
    [
      "# comment line",
      "TEST_WTRACK_A=from_file",
      'TEST_WTRACK_B="quoted value"',
      "export TEST_WTRACK_C='single_quoted'",
      "TEST_WTRACK_EXISTING=should_not_override",
    ].join("\n"),
  );
  process.env.TEST_WTRACK_EXISTING = "already_set";
  try {
    const res = loadEnvFile(envFile);
    assert.equal(res.loaded, true);
    assert.equal(process.env.TEST_WTRACK_A, "from_file");
    assert.equal(process.env.TEST_WTRACK_B, "quoted value");
    assert.equal(process.env.TEST_WTRACK_C, "single_quoted");
    assert.equal(process.env.TEST_WTRACK_EXISTING, "already_set");
  } finally {
    delete process.env.TEST_WTRACK_A;
    delete process.env.TEST_WTRACK_B;
    delete process.env.TEST_WTRACK_C;
    delete process.env.TEST_WTRACK_EXISTING;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("sync-status persists SPK and SJ heartbeat timestamps", () => {
  const dir = makeTempDir("wtrack-sync-");
  const statusFile = path.join(dir, "sync-status.json");
  try {
    const store = createSyncStatusStore({ statusFile });
    assert.equal(store.read().last_sync_at, "");
    store.record("spk", { source: "health", ok: true });
    const afterSpk = store.read();
    assert.ok(afterSpk.last_sync_at);
    assert.ok(afterSpk.spk.last_sync_at);
    assert.equal(afterSpk.sj.last_sync_at, "");

    store.record("sj", {
      source: "auto-import",
      filename: "sj-01.xls",
      importedCount: 2,
      updatedCount: 1,
      ok: true,
    });
    const reopened = createSyncStatusStore({ statusFile }).read();
    assert.ok(reopened.sj.last_import_at);
    assert.equal(reopened.sj.last_filename, "sj-01.xls");
    assert.equal(reopened.sj.last_result, "+2 baru, 1 update");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("standalone server externalizes QC photos, serves them, and exposes syncStatus", async () => {
  const dataDir = makeTempDir("wtrack-standalone-photo-");
  const agentKey = "spk_test_agent_key_123456";
  const server = createStandaloneServer({
    dataDir,
    agentKey,
    sessionSecret: "a".repeat(64),
    adminUser: "admin",
    adminPass: "secret123",
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    // 1. Watcher health updates syncStatus
    const hRes = await fetch(`${base}/spk-local/api/auto-import/health`, {
      headers: { "X-SPK-Agent-Key": agentKey },
    });
    assert.equal(hRes.status, 200);
    const hBody = await hRes.json();
    assert.ok(hBody.last_sync_at);

    // 2. Login as admin
    const loginRes = await fetch(`${base}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "secret123" }),
    });
    assert.equal(loginRes.status, 200);
    const cookie = loginRes.headers.get("set-cookie").split(";")[0];

    // 3. Check sync-status endpoint
    const syncRes = await fetch(`${base}/spk-local/api/sync-status`, {
      headers: { Cookie: cookie },
    });
    assert.equal(syncRes.status, 200);
    const syncBody = await syncRes.json();
    assert.ok(syncBody.last_sync_at);
    assert.ok(syncBody.spk.last_sync_at);

    // 4. Extract SPK CSRF token from /spk-local/
    const pageHtml = await (
      await fetch(`${base}/spk-local/`, { headers: { Cookie: cookie } })
    ).text();
    const tokenMatch = pageHtml.match(/name="spk-token" content="([^"]+)"/);
    assert.ok(tokenMatch);
    const spkToken = tokenMatch[1];

    // 5. Upload QC photo via /spk-local/api/qc-photos
    const upRes = await fetch(`${base}/spk-local/api/qc-photos`, {
      method: "POST",
      headers: {
        Cookie: cookie,
        "Content-Type": "application/json",
        "X-SPK-Token": spkToken,
      },
      body: JSON.stringify({
        jobId: "job-upload-1",
        dataUrl: SAMPLE_WEBP_DATA_URL,
      }),
    });
    assert.equal(upRes.status, 200);
    const upBody = await upRes.json();
    assert.equal(upBody.ok, true);
    assert.equal(upBody.mime, "image/webp");

    // 6. Fetch uploaded photo
    const getPhoto = await fetch(`${base}${upBody.url}`, {
      headers: { Cookie: cookie },
    });
    assert.equal(getPhoto.status, 200);
    assert.equal(getPhoto.headers.get("content-type"), "image/webp");
    assert.deepEqual(Buffer.from(await getPhoto.arrayBuffer()), SAMPLE_WEBP);

    // 7. Load state & seed sample SPK so there is a job to attach QC photo to
    let state = await (
      await fetch(`${base}/spk-local/api/state`, {
        headers: { Cookie: cookie },
      })
    ).json();
    assert.ok(state.syncStatus?.last_sync_at);
    if (!state.jobs.length) {
      const sampleRes = await fetch(`${base}/spk-local/api/command`, {
        method: "POST",
        headers: {
          Cookie: cookie,
          "Content-Type": "application/json",
          "X-SPK-Token": spkToken,
        },
        body: JSON.stringify({
          action: "import",
          version: state.version,
          payload: {
            documents: [
              {
                number: "SPK-TEST-QC-001",
                customer: "PT Test",
                lines: [
                  {
                    name: "Banner Uji QC",
                    qty: 1,
                    unit: "pcs",
                    size: "1x1 m",
                    machineRaw: "Outdoor",
                  },
                ],
              },
            ],
          },
        }),
      });
      assert.equal(sampleRes.status, 200);
      state = await sampleRes.json();
    }
    assert.ok(state.jobs.length > 0);
    const targetJobId = state.jobs[0].id;

    const cmdRes = await fetch(`${base}/spk-local/api/command`, {
      method: "POST",
      headers: {
        Cookie: cookie,
        "Content-Type": "application/json",
        "X-SPK-Token": spkToken,
      },
      body: JSON.stringify({
        action: "qcUpdate",
        version: state.version,
        payload: {
          jobId: targetJobId,
          scan: true,
          photoDataUrl: SAMPLE_WEBP_DATA_URL,
          status: "passed",
          actorRole: "super_admin",
        },
      }),
    });
    assert.equal(cmdRes.status, 200);
    const nextState = await cmdRes.json();
    const updatedJob = nextState.jobs.find((j) => j.id === targetJobId);
    assert.match(updatedJob.qc.photoDataUrl, /^\/spk-local\/api\/qc-photos\//);

    // Ensure SQLite file does NOT contain raw data:image/ payload
    const db = new DatabaseSync(path.join(dataDir, "workspace.sqlite"));
    const rawData = db.prepare("SELECT data FROM workspace WHERE id=1").get().data;
    db.close();
    assert.equal(rawData.includes("data:image/"), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("CLI --migrate-photos externalizes existing base64 photos from SQLite", () => {
  const dataDir = makeTempDir("wtrack-migrate-");
  const dbPath = path.join(dataDir, "workspace.sqlite");
  try {
    const db = new DatabaseSync(dbPath);
    db.exec(
      "CREATE TABLE workspace (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)",
    );
    db.prepare("INSERT INTO workspace VALUES (1, ?)").run(
      JSON.stringify({
        version: 1,
        jobs: [{ id: "job-legacy-1", qc: { photoDataUrl: SAMPLE_WEBP_DATA_URL } }],
      }),
    );
    db.close();

    execFileSync(
      process.execPath,
      [
        path.resolve(__dirname, "../spk-local/server/standalone.cjs"),
        "--migrate-photos",
      ],
      { env: { ...process.env, SPK_DATA_DIR: dataDir } },
    );

    const dbAfter = new DatabaseSync(dbPath);
    const migrated = JSON.parse(
      dbAfter.prepare("SELECT data FROM workspace WHERE id=1").get().data,
    );
    dbAfter.close();
    assert.match(
      migrated.jobs[0].qc.photoDataUrl,
      /^\/spk-local\/api\/qc-photos\/.*qc_job-legacy-1_.*\.webp$/,
    );
    assert.equal(migrated.version, 2);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
