const { chromium } = require(
  process.env.SPK_PLAYWRIGHT_MODULE || "playwright-core",
);
const { createServer } = require("../../scripts/local-sandbox.cjs");
const assert = require("node:assert/strict");
(async () => {
  const server = createServer({ spk: true, spkDatabase: ":memory:" });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const html = await fetch(base + "/spk-local/").then((r) => r.text());
  const token = html.match(/name="spk-token" content="([^"]+)"/)[1];
  let s = await fetch(base + "/spk-local/api/state").then((r) => r.json());
  await fetch(base + "/spk-local/api/command", {
    method: "POST",
    headers: { "X-SPK-Token": token },
    body: JSON.stringify({
      action: "samples",
      version: s.version,
      payload: {},
    }),
  });
  const browser = await chromium.launch({
    executablePath:
      process.env.SPK_CHROME_PATH ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
  });
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1050 },
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log("PAGEERROR", e.message);
  });
  page.on("dialog", (d) => d.accept());
  try {
    await page.goto(base + "/#production-plan", {
      waitUntil: "domcontentloaded",
    });
    const frame = page.frameLocator("#production-local-frame");
    await frame.locator(".plan-table").waitFor();
    console.log(
      "PLAN LOADED",
      await page.locator("#esse-page-title-text").innerText(),
    );
    await page.screenshot({
      path: ".artifacts/spk-local/integrated-plan.png",
      fullPage: true,
    });
    await frame.getByLabel("Pilih SAMPLE-SPK-001", { exact: true }).check();
    await frame.getByLabel("Pilih SAMPLE-SPK-002", { exact: true }).check();
    await frame
      .getByRole("button", { name: "Assign Terpilih", exact: true })
      .click();
    const dialog = frame.getByRole("dialog");
    await dialog
      .getByLabel("Mesin untuk semua baris")
      .selectOption({ index: 1 });
    await dialog
      .getByLabel("Operator untuk semua baris")
      .selectOption({ index: 1 });
    await dialog
      .getByRole("button", { name: "Assign & lihat scheduling" })
      .click();
    await frame.locator(".schedule-bar").first().waitFor();
    assert.equal(await frame.locator(".schedule-bar").count(), 4);
    console.log("BATCH ASSIGNED 4 BARS");
    await page.screenshot({
      path: ".artifacts/spk-local/integrated-scheduling.png",
      fullPage: true,
    });
    for (const [id, title] of [
      ["stok-bahan", "Stok Bahan"],
      ["warehouse-inbound", "Inbound"],
      ["warehouse-outbound", "Outbound"],
      ["warehouse-opname", "Stok Opname"],
      ["warehouse-realtime", "Stok Realtime"],
      ["purchasing-bahan", "Order Bahan"],
    ]) {
      await page.locator("#nav-" + id).click();
      await frame.locator(".panel").first().waitFor();
      assert.equal(
        await page.locator("#esse-page-title-text").innerText(),
        title,
      );
      console.log("MENU", title);
    }
    const state = () =>
      fetch(base + "/spk-local/api/state").then((r) => r.json());
    const waitState = async (check) => {
      for (let i = 0; i < 80; i++) {
        const s = await state();
        if (check(s)) return s;
        await page.waitForTimeout(100);
      }
      throw Error("Timed out waiting for data");
    };
    for (const [id, qty, reference, expected, title] of [
      ["warehouse-inbound", "10", "IN-UI-001", 40, "Catat Inbound"],
      ["warehouse-outbound", "4", "OUT-UI-001", 36, "Catat Outbound"],
      ["warehouse-opname", "50", "COUNT-UI-001", 50, "Catat Stok Opname"],
    ]) {
      await page.locator("#nav-" + id).click();
      // Navigation inside the iframe is a hash change; wait until the new
      // page has mounted so the form is not filled on the previous page.
      await frame.getByText(title, { exact: true }).waitFor();
      await frame.getByLabel("SKU / nama bahan").selectOption({ index: 1 });
      await frame.locator("input[type=number]").fill(qty);
      await frame.getByLabel("Nomor referensi / alasan").fill(reference);
      await frame.getByRole("button", { name: /^Simpan / }).click();
      await waitState(
        (s) =>
          s.inventory.find((m) => m.sku === "SAMPLE-FLEXI-280").onHand ===
          expected,
      );
    }
    console.log("PASS inbound, outbound, stocktake share realtime inventory");
    await page.locator("#nav-production-plan").click();
    await frame.locator(".plan-table").waitFor();
    await frame
      .locator(".plan-number")
      .filter({ hasText: "SAMPLE-SPK-003" })
      .click();
    await frame
      .locator(".plan-detail")
      .getByRole("button", { name: "Split qty", exact: true })
      .first()
      .click();
    await frame
      .getByRole("dialog")
      .getByRole("button", { name: "Simpan", exact: true })
      .click();
    await waitState((s) => s.jobs.length === 11);
    await frame
      .getByLabel("Pilih item Banner sampel", { exact: true })
      .first()
      .check();
    await frame
      .getByRole("button", { name: "Assign baris terpilih", exact: true })
      .click();
    await frame
      .getByRole("dialog")
      .getByLabel("Mesin untuk semua baris")
      .selectOption({ index: 2 });
    await frame
      .getByRole("dialog")
      .getByLabel("Operator untuk semua baris")
      .selectOption({ index: 1 });
    await frame
      .getByRole("dialog")
      .getByRole("button", { name: "Assign & lihat scheduling", exact: true })
      .click();
    await frame.locator(".schedule-bar").nth(4).waitFor();
    console.log("PASS split by item and assign single part to another machine");
    await frame
      .locator(".queue-drag-row")
      .first()
      .dragTo(frame.locator(".drop-track").first());
    await frame
      .getByRole("dialog")
      .getByLabel("Operator master *")
      .selectOption({ index: 1 });
    await frame
      .getByRole("dialog")
      .getByRole("button", { name: "Simpan", exact: true })
      .click();
    await waitState(
      (s) => s.jobs.filter((j) => j.status === "scheduled").length === 6,
    );
    console.log("PASS drag incoming SPK row to scaled timeline");
    await page.locator("#nav-prod-scheduling").click();
    await frame
      .getByRole("button", { name: "Load, 14 days", exact: true })
      .click();
    await frame.getByRole("heading", { name: "LOAD · 14 DAYS" }).waitFor();
    await frame.getByRole("button", { name: "Timeline", exact: true }).click();
    await frame.locator(".schedule-bar").first().waitFor();
    await page.locator("#nav-import-spk").click();
    await frame
      .locator("input[webkitdirectory]")
      .setInputFiles(require("node:path").resolve("spk-local/samples"));
    await frame
      .getByRole("button", { name: "Simpan ke SPK Pool", exact: true })
      .click();
    await waitState((s) => s.orders.length === 10);
    await frame.locator(".plan-table").waitFor();
    assert.equal(
      await page.locator("#esse-page-title-text").innerText(),
      "Production Plan",
    );
    console.log("PASS folder import opens Production Plan in same sidebar");
    await page.locator("#nav-import-spk").click();
    await frame
      .locator("input[webkitdirectory]")
      .setInputFiles(require("node:path").resolve("spk-local/samples"));
    await frame
      .getByRole("button", { name: "Simpan ke SPK Pool", exact: true })
      .waitFor();
    assert.equal(
      await frame
        .getByRole("button", { name: "Simpan ke SPK Pool", exact: true })
        .isDisabled(),
      true,
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.WtrackProduction.open("pool"));
    await frame.locator(".plan-table").waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await page.screenshot({
      path: ".artifacts/spk-local/integrated-mobile.png",
      fullPage: true,
    });
    console.log("PASS mobile integrated shell");
    assert.deepEqual(errors, []);
    console.log("PASS no JavaScript errors");
  } catch (e) {
    console.log("BODY", (await page.locator("body").innerText()).slice(-1500));
    await page.screenshot({
      path: ".artifacts/spk-local/integration-failure.png",
      fullPage: true,
    });
    throw e;
  } finally {
    await browser.close();
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
