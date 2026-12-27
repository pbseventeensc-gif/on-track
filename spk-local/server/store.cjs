"use strict";
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID, createHash } = require("node:crypto");
const vm = require("node:vm");
const id = () => randomUUID();
const now = () => new Date().toISOString();
const num = (n, label = "Angka", zero = false) => {
  n = Number(n);
  if (!Number.isFinite(n) || (zero ? n < 0 : n <= 0))
    throw Error(`${label} tidak valid`);
  return n;
};
const str = (v) => String(v ?? "").trim();
const round = (n) => Math.round(n * 1e6) / 1e6;
function master(file, globalName) {
  const window = {
    localStorage: { getItem: () => null, setItem() {} },
    document: { addEventListener() {} },
  };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../../", file), "utf8"),
    { window, console, document: window.document },
  );
  return JSON.parse(JSON.stringify(window[globalName].read()));
}
function fresh() {
  return {
    schema: 1,
    version: 0,
    orders: [],
    products: [],
    materials: [],
    jobs: [],
    pos: [],
    movements: [],
    audit: [],
    ocrQueue: [],
    machineTransferRequests: [],
    machines: master("js/machine_master.js", "MachineMaster"),
    operators: master("js/production/operator_master.js", "OperatorMaster"),
  };
}
function parseLineAreaM2(sizeStr) {
  const s = String(sizeStr || "").trim().toLowerCase();
  const match = s.match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/);
  if (!match) return 0;
  const w = parseFloat(match[1].replace(",", "."));
  const l = parseFloat(match[2].replace(",", "."));
  if (!Number.isFinite(w) || !Number.isFinite(l) || w <= 0 || l <= 0) return 0;
  const factor = /\bmm\b/.test(s) ? 1e-6 : /\bcm\b/.test(s) ? 1e-4 : 1;
  return round(w * l * factor);
}
function matchMasterFinishedProduct(s, raw) {
  const hay = [raw.name, raw.materialRaw, raw.finishing, raw.size]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (!hay) return null;
  let best = null;
  let bestScore = 0;
  for (const p of s.products || []) {
    if (!p.isMaster || !Array.isArray(p.keywords) || !p.keywords.length) continue;
    for (const rule of p.keywords) {
      const tokens = String(rule || "")
        .toLowerCase()
        .split("+")
        .map((t) => t.trim())
        .filter(Boolean);
      if (!tokens.length) continue;
      if (tokens.every((tok) => hay.includes(tok))) {
        const score = tokens.length * 10 + tokens.join("").length;
        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
    }
  }
  return best;
}
function requirements(s, job) {
  const line = s.orders
    .flatMap((o) => o.lines)
    .find((l) => l.id === job.lineId);
  const p = s.products.find((p) => p.id === line?.productId);
  const area = parseLineAreaM2(line?.size);
  return job.step === 0
    ? (p?.bom || []).map((b) => {
        const mult = b.scaleByArea && area > 0 ? area : 1;
        return {
          materialId: b.materialId,
          qty: round(b.perUnit * mult * job.qty),
        };
      })
    : [];
}
function stock(s, materialId) {
  return round(
    s.movements
      .filter((m) => m.materialId === materialId)
      .reduce((a, m) => a + m.qty, 0),
  );
}
function reserved(s, materialId, exclude) {
  return round(
    s.jobs
      .filter(
        (j) =>
          j.id !== exclude &&
          j.reserved &&
          !j.issued &&
          !["cancelled", "done"].includes(j.status),
      )
      .reduce(
        (a, j) =>
          a +
          requirements(s, j)
            .filter((b) => b.materialId === materialId)
            .reduce((a, b) => a + b.qty, 0),
        0,
      ),
  );
}
function readiness(s, j) {
  const line = s.orders.flatMap((o) => o.lines).find((l) => l.id === j.lineId),
    p = s.products.find((p) => p.id === line?.productId);
  if (j.step === 0 && (!p?.bom?.length || !p.confirmed))
    return { ok: false, label: "Bahan belum dipetakan", kind: "unmapped" };
  const req = requirements(s, j);
  if (
    req.some((b) => !s.materials.find((m) => m.id === b.materialId && m.unit))
  )
    return {
      ok: false,
      label: "SKU bahan / satuan tidak valid",
      kind: "unmapped",
    };
  if (
    req.some((b) => !s.materials.find((m) => m.id === b.materialId).stockKnown)
  )
    return { ok: false, label: "Stok belum diketahui", kind: "unknown" };
  if (j.issued)
    return { ok: true, label: "Bahan sudah dikeluarkan", kind: "issued" };
  if (
    req.some(
      (b) =>
        stock(s, b.materialId) - reserved(s, b.materialId, j.id) + 1e-6 < b.qty,
    )
  )
    return { ok: false, label: "Bahan kurang", kind: "short" };
  return {
    ok: true,
    label: j.reserved ? "Bahan direservasi" : "Bahan siap",
    kind: "ready",
  };
}
function shortage(s) {
  return s.materials.map((m) => {
    const need = round(
      s.jobs
        .filter(
          (j) =>
            j.step === 0 &&
            !j.issued &&
            !["done", "cancelled"].includes(j.status),
        )
        .reduce(
          (a, j) =>
            a +
            requirements(s, j)
              .filter((b) => b.materialId === m.id)
              .reduce((a, b) => a + b.qty, 0),
          0,
        ),
    );
    const ordered = round(
      s.pos
        .filter((p) => p.status !== "cancelled" && !p.holdAtSupplier)
        .flatMap((p) => p.lines)
        .filter((l) => l.materialId === m.id)
        .reduce((a, l) => a + l.qty - l.received, 0),
    );
    const supplierHeld = round(
      s.pos
        .filter((p) => p.status !== "cancelled" && !!p.holdAtSupplier)
        .flatMap((p) => p.lines)
        .filter((l) => l.materialId === m.id)
        .reduce((a, l) => a + l.qty - l.received, 0),
    );
    const totalIncoming = round(ordered + supplierHeld);
    const onHand = stock(s, m.id);
    const res = reserved(s, m.id);
    const available = round(onHand - res);
    const minStock = Math.max(0, Number(m.minStock) || 0);
    const spkShortage = m.stockKnown
      ? Math.max(0, round(need - onHand - totalIncoming))
      : null;
    const minShortage =
      m.stockKnown && minStock > 0
        ? Math.max(0, round(need + minStock - onHand - totalIncoming))
        : 0;
    const totalShortage = m.stockKnown
      ? Math.max(spkShortage, minShortage)
      : null;
    const lowStock = Boolean(
      m.stockKnown && minStock > 0 && available < minStock,
    );
    const canCallOff = Boolean(
      m.stockKnown && supplierHeld > 0 && (lowStock || need > onHand),
    );
    let shortageReason = "";
    if (totalShortage > 0) {
      if (spkShortage > 0 && lowStock) shortageReason = "Kurang SPK & Stok Min.";
      else if (spkShortage > 0) shortageReason = "Kurang untuk SPK";
      else shortageReason = "Di bawah stok min.";
    }
    return {
      ...m,
      minStock,
      need,
      onHand,
      reserved: res,
      available,
      ordered,
      supplierHeld,
      canCallOff,
      lowStock,
      spkShortage,
      shortageReason,
      shortage: totalShortage,
    };
  });
}
const DEFAULT_WASTE_RULES = [
  {
    id: "roll",
    name: "Roll Media (Flexy, Stiker, Duratrans, Satin)",
    matchType: "roll",
    keywords: "flexy,stiker,sticker,duratran,photopaper,satin,albatros,luster,vinyl,roll",
    warnPct: 10,
    alertPct: 20,
    locked: true,
  },
  {
    id: "sheet",
    name: "Lembaran / Rigid (WPB, Akrilik, Impraboard)",
    matchType: "sheet",
    keywords: "wpb,akrilik,acrylic,impraboard,pvc,polyfoam,mika,lembar,board",
    warnPct: 8,
    alertPct: 15,
    locked: true,
  },
  {
    id: "unit",
    name: "Unit / Pcs (X-Banner, Roll Banner, Rangka)",
    matchType: "unit",
    keywords: "banner,rangka,stand,tripod,pcs,unit",
    warnPct: 2,
    alertPct: 5,
    locked: true,
  },
];
function movement(s, materialId, qty, type, reference, extra = {}) {
  s.movements.push({
    id: id(),
    materialId,
    qty: round(qty),
    type,
    reference,
    ...(extra.orderId ? { orderId: str(extra.orderId) } : {}),
    ...(extra.reasonCode ? { reasonCode: str(extra.reasonCode) } : {}),
    ...(extra.ocrFileId ? { ocrFileId: str(extra.ocrFileId) } : {}),
    ...(extra.supplierDocNo ? { supplierDocNo: str(extra.supplierDocNo) } : {}),
    ...(extra.lotOrSerial ? { lotOrSerial: str(extra.lotOrSerial) } : {}),
    at: now(),
  });
}
function resolveLineProduct(s, raw, sample = false) {
  if (!str(raw.name)) throw Error("Nama barang wajib diisi");
  const signature = JSON.stringify([
    str(raw.name),
    str(raw.size),
    str(raw.finishing),
    str(raw.materialRaw),
    str(raw.unit),
  ]);
  let p = raw.sourceSku
    ? s.products.find((p) => p.sku === str(raw.sourceSku))
    : matchMasterFinishedProduct(s, raw) ||
      s.products.find((p) => p.signature === signature);
  if (p && raw.sourceSku && p.signature !== signature)
    throw Error(
      `SKU ${raw.sourceSku} mempunyai spesifikasi berbeda. Buat SKU terpisah.`,
    );
  if (!p) {
    const sku =
      str(raw.sourceSku) ||
      `FG-${createHash("sha256").update(signature).digest("hex").slice(0, 10).toUpperCase()}`;
    p = {
      id: id(),
      sku,
      name: str(raw.name),
      size: str(raw.size),
      unit: str(raw.unit),
      materialRaw: str(raw.materialRaw),
      finishing: str(raw.finishing),
      signature,
      bom: [],
      confirmed: false,
      sample,
    };
    s.products.push(p);
  }
  return p;
}
function lineContentKey(raw) {
  return JSON.stringify([
    str(raw.name).toLowerCase(),
    str(raw.size).toLowerCase(),
    str(raw.finishing).toLowerCase(),
    str(raw.machineRaw).toLowerCase(),
    str(raw.materialRaw).toLowerCase(),
    str(raw.unit).toLowerCase(),
  ]);
}
function isLineMutable(s, lineId) {
  const jobs = s.jobs.filter((j) => j.lineId === lineId);
  return (
    jobs.length === 0 ||
    jobs.every((j) => j.status === "queue" && !j.issued && !j.reserved)
  );
}
function upsertOrder(s, doc, sample = false) {
  if (!str(doc.number)) throw Error("Nomor SPK wajib diisi sebelum disimpan");
  if (!Array.isArray(doc.lines) || !doc.lines.length)
    throw Error("SPK tidak mempunyai item");
  const existing = s.orders.find(
    (o) => o.number.toLowerCase() === str(doc.number).toLowerCase(),
  );
  if (!existing) {
    addOrder(s, doc, sample);
    return { status: "imported", number: str(doc.number) };
  }

  let changed = false;
  const warnings = [];

  // Update header metadata if newly provided and different
  for (const field of ["invoice", "fileName", "customer", "date", "deadline", "note", "designer", "createdBy", "operatorName", "checkedBy", "approvedBy", "sourceFile", "sheetName"]) {
    const nextVal = str(doc[field]);
    if (nextVal && nextVal !== str(existing[field])) {
      existing[field] = nextVal;
      changed = true;
    }
  }

  const oldLines = [...existing.lines];
  const usedOldIds = new Set();
  const nextLines = [];

  // Pass 1: match exact spec items first so unchanged/active lines keep their IDs & jobs
  const matchedByIndex = new Array(doc.lines.length).fill(null);
  doc.lines.forEach((raw, idx) => {
    const key = lineContentKey(raw);
    const match = oldLines.find(
      (ol) => !usedOldIds.has(ol.id) && lineContentKey(ol) === key,
    );
    if (match) {
      usedOldIds.add(match.id);
      matchedByIndex[idx] = match;
    }
  });

  // Pass 2: match remaining incoming lines with remaining mutable old lines in order
  const remainingMutable = oldLines.filter(
    (ol) => !usedOldIds.has(ol.id) && isLineMutable(s, ol.id),
  );
  let remIdx = 0;

  doc.lines.forEach((raw, idx) => {
    const nextQty = num(raw.qty, "Qty");
    let target = matchedByIndex[idx];
    if (target) {
      const p = resolveLineProduct(s, raw, existing.sample);
      const specOrQtyChanged =
        target.qty !== nextQty ||
        target.productId !== p.id ||
        str(target.name) !== str(raw.name) ||
        str(target.size) !== str(raw.size) ||
        str(target.unit) !== str(raw.unit) ||
        str(target.machineRaw) !== str(raw.machineRaw) ||
        str(target.materialRaw) !== str(raw.materialRaw) ||
        str(target.finishing) !== str(raw.finishing);
      if (specOrQtyChanged) {
        if (isLineMutable(s, target.id)) {
          target.productId = p.id;
          target.name = str(raw.name);
          target.size = str(raw.size);
          target.qty = nextQty;
          target.unit = str(raw.unit);
          target.machineRaw = str(raw.machineRaw);
          target.materialRaw = str(raw.materialRaw);
          target.finishing = str(raw.finishing);
          target.excelRow = raw.excelRow || target.excelRow || null;
          target.raw = raw.raw || target.raw || [];
          const lineJobs = s.jobs.filter((j) => j.lineId === target.id);
          if (lineJobs.length === 1) lineJobs[0].qty = nextQty;
          changed = true;
        } else {
          warnings.push(
            `Item "${target.name}" pada ${existing.number} sudah berjalan/terjadwal sehingga tidak diubah otomatis.`,
          );
        }
      }
      nextLines.push(target);
      return;
    }

    const p = resolveLineProduct(s, raw, existing.sample);
    if (remIdx < remainingMutable.length) {
      const reuse = remainingMutable[remIdx++];
      usedOldIds.add(reuse.id);
      reuse.productId = p.id;
      reuse.name = str(raw.name);
      reuse.size = str(raw.size);
      reuse.qty = nextQty;
      reuse.unit = str(raw.unit);
      reuse.machineRaw = str(raw.machineRaw);
      reuse.materialRaw = str(raw.materialRaw);
      reuse.finishing = str(raw.finishing);
      reuse.excelRow = raw.excelRow || null;
      reuse.sourceFile = str(raw.sourceFile || doc.sourceFile);
      reuse.sourceSheet = str(raw.sourceSheet || doc.sheetName);
      reuse.raw = raw.raw || [];
      const lineJobs = s.jobs.filter((j) => j.lineId === reuse.id);
      if (lineJobs.length === 1) lineJobs[0].qty = nextQty;
      nextLines.push(reuse);
      changed = true;
    } else {
      const line = {
        id: id(),
        productId: p.id,
        name: str(raw.name),
        size: str(raw.size),
        qty: nextQty,
        unit: str(raw.unit),
        machineRaw: str(raw.machineRaw),
        materialRaw: str(raw.materialRaw),
        finishing: str(raw.finishing),
        excelRow: raw.excelRow || null,
        sourceFile: str(raw.sourceFile || doc.sourceFile),
        sourceSheet: str(raw.sourceSheet || doc.sheetName),
        raw: raw.raw || [],
        collapsed: false,
      };
      nextLines.push(line);
      s.jobs.push({
        id: id(),
        orderId: existing.id,
        lineId: line.id,
        qty: line.qty,
        step: 0,
        stepName: "Produksi",
        dependsOn: [],
        status: "queue",
        completedQty: 0,
        machineId: "",
        operatorId: "",
        start: "",
        minutes: 60,
        reserved: false,
        issued: false,
        sample: existing.sample,
      });
      changed = true;
    }
  });

  // Handle removed lines: delete only if still in queue (not scheduled/running/issued); otherwise keep safe
  const removedIds = new Set();
  for (const ol of oldLines) {
    if (usedOldIds.has(ol.id)) continue;
    if (isLineMutable(s, ol.id)) {
      removedIds.add(ol.id);
      changed = true;
    } else {
      nextLines.push(ol);
      warnings.push(
        `Item "${ol.name}" pada ${existing.number} sudah berjalan/terjadwal sehingga tetap dipertahankan.`,
      );
    }
  }
  if (removedIds.size) {
    s.jobs = s.jobs.filter((j) => !removedIds.has(j.lineId));
  }

  if (changed) {
    existing.lines = nextLines;
    existing.updatedAt = now();
    return { status: "updated", number: existing.number, warnings };
  }
  return { status: "skipped", number: existing.number, warnings };
}
function addOrder(s, doc, sample = false) {
  if (!str(doc.number)) throw Error("Nomor SPK wajib diisi sebelum disimpan");
  if (
    s.orders.some(
      (o) => o.number.toLowerCase() === str(doc.number).toLowerCase(),
    )
  )
    throw Error(
      `SPK ${doc.number} sudah ada. Import dibatalkan agar tidak duplikat.`,
    );
  if (!Array.isArray(doc.lines) || !doc.lines.length)
    throw Error("SPK tidak mempunyai item");
  const order = {
    id: id(),
    number: str(doc.number),
    invoice: str(doc.invoice),
    fileName: str(doc.fileName),
    customer: str(doc.customer),
    date: str(doc.date),
    deadline: str(doc.deadline),
    note: str(doc.note),
    designer: str(doc.designer),
    createdBy: str(doc.createdBy),
    operatorName: str(doc.operatorName),
    checkedBy: str(doc.checkedBy),
    approvedBy: str(doc.approvedBy),
    sourceFile: str(doc.sourceFile),
    sheetName: str(doc.sheetName),
    sample,
    at: now(),
    lines: [],
  };
  for (const raw of doc.lines) {
    const p = resolveLineProduct(s, raw, sample);
    const line = {
      id: id(),
      productId: p.id,
      name: str(raw.name),
      size: str(raw.size),
      qty: num(raw.qty, "Qty"),
      unit: str(raw.unit),
      machineRaw: str(raw.machineRaw),
      materialRaw: str(raw.materialRaw),
      finishing: str(raw.finishing),
      excelRow: raw.excelRow || null,
      sourceFile: str(raw.sourceFile || doc.sourceFile),
      sourceSheet: str(raw.sourceSheet || doc.sheetName),
      raw: raw.raw || [],
      collapsed: false,
    };
    order.lines.push(line);
    s.jobs.push({
      id: id(),
      orderId: order.id,
      lineId: line.id,
      qty: line.qty,
      step: 0,
      stepName: "Produksi",
      dependsOn: [],
      status: "queue",
      completedQty: 0,
      machineId: "",
      operatorId: "",
      start: "",
      minutes: 60,
      reserved: false,
      issued: false,
      sample,
    });
  }
  s.orders.push(order);
  return order;
}
function samples(s) {
  if (s.orders.some((o) => o.sample))
    throw Error("Sampel masih ada. Hapus sampel sebelum membuat ulang.");
  const materials = [
    ["SAMPLE-FLEXI-280", "Flexi 280", "m²", 30],
    ["SAMPLE-STICKER", "Stiker Vinyl", "m²", 2],
    ["SAMPLE-ARTPAPER", "Art Paper A3", "lembar", 0],
  ];
  materials.forEach(([sku, name, unit, qty]) => {
    let m = s.materials.find((m) => m.sku === sku);
    if (!m) {
      m = {
        id: id(),
        sku,
        name,
        unit,
        supplier: "Supplier Contoh",
        email: "supplier@example.com",
        stockKnown: true,
        sample: true,
      };
      s.materials.push(m);
      movement(s, m.id, qty, "opening", "SAMPLE");
    }
  });
  for (let i = 1; i <= 5; i++) {
    const o = addOrder(
      s,
      {
        number: `SAMPLE-SPK-${String(i).padStart(3, "0")}`,
        customer: `Pelanggan Sampel ${i}`,
        date: "2026-11-18",
        deadline: "2026-11-25",
        sourceFile: "Sampel lokal",
        lines: [
          {
            name: "Banner sampel",
            size: "1 x 1 m",
            qty: 4 + i,
            unit: "pcs",
            machineRaw: "Outdoor sesuai Excel",
            materialRaw: "Flexi 280",
            sourceSku: "SAMPLE-FG-BANNER",
          },
          {
            name: "Stiker sampel",
            size: "1 x 1 m",
            qty: i,
            unit: "pcs",
            machineRaw: "Indoor sesuai Excel",
            materialRaw: "Stiker Vinyl",
            sourceSku: "SAMPLE-FG-STICKER",
          },
        ],
      },
      true,
    );
    o.lines.forEach((l, k) => {
      const p = s.products.find((p) => p.id === l.productId);
      p.bom = [
        {
          materialId: s.materials.find((m) => m.sku === materials[k][0]).id,
          perUnit: 1,
        },
      ];
      p.confirmed = true;
    });
  }
}
function execute(s, action, p) {
  const find = (arr, key) => {
    const item = arr.find((v) => v.id === key);
    if (!item) throw Error("Data tidak ditemukan");
    return item;
  };
  const job = () => find(s.jobs, p.id);
  switch (action) {
    case "assign": {
      if (!Array.isArray(p.assignments) || !p.assignments.length)
        throw Error("Pilih minimal satu baris pekerjaan");
      const seen = new Set();
      for (const assignment of p.assignments) {
        if (seen.has(assignment.id))
          throw Error("Baris pekerjaan dipilih dua kali");
        seen.add(assignment.id);
        const j = find(s.jobs, assignment.id);
        if (j.status !== "queue")
          throw Error("Baris sudah di-assign; muat ulang Production Plan");
        const targetBranch = str(assignment.branch);
        if (targetBranch && !str(assignment.machineId)) {
          j.branch = targetBranch;
          j.branchAssignedAt = now();
        } else {
          execute(s, "schedule", assignment);
          const cutMachineId = str(assignment.cuttingMachineId);
          if (
            cutMachineId &&
            !s.jobs.some((x) => Array.isArray(x.dependsOn) && x.dependsOn.includes(j.id))
          ) {
            const cutMachine = s.machines.find(
              (m) => m.id === cutMachineId && m.status === "active",
            );
            if (cutMachine) {
              const cutStepId = id();
              const cutJob = {
                ...j,
                id: cutStepId,
                step: (Number(j.step) || 0) + 1,
                stepName: "Cutting",
                dependsOn: [j.id],
                status: "queue",
                completedQty: 0,
                actualPrintedQty: 0,
                machineId: "",
                operatorId: "",
                start: "",
                branch: cutMachine.branch || j.branch || "",
                reserved: false,
                issued: false,
                notes: str(assignment.cuttingNotes) || `Add-on Cutting · ${cutMachine.name}`,
              };
              s.jobs.push(cutJob);
              const cutOpId = str(assignment.cuttingOperatorId);
              const cutOp = cutOpId
                ? s.operators.find((o) => o.id === cutOpId && o.status === "active")
                : null;
              if (cutOp && assignment.cuttingStart) {
                try {
                  execute(s, "schedule", {
                    id: cutStepId,
                    machineId: cutMachine.id,
                    operatorId: cutOp.id,
                    start: assignment.cuttingStart,
                    minutes: Number(assignment.cuttingMinutes) || 30,
                    notes: cutJob.notes,
                  });
                } catch (_) {
                  // Keep in queue for that cutting branch if slot/operator check fails
                }
              }
            }
          }
        }
      }
      break;
    }
    case "materialSamples": {
      for (const [sku, name, unit, qty] of [
        ["SAMPLE-FLEXI-280", "Flexi 280", "m²", 30],
        ["SAMPLE-STICKER", "Stiker Vinyl", "m²", 2],
        ["SAMPLE-ARTPAPER", "Art Paper A3", "lembar", 0],
      ]) {
        if (s.materials.some((m) => m.sku === sku)) continue;
        const m = {
          id: id(),
          sku,
          name,
          unit,
          supplier: "Supplier Contoh",
          email: "supplier@example.com",
          stockKnown: true,
          sample: true,
        };
        s.materials.push(m);
        movement(s, m.id, qty, "opening", "SAMPLE");
      }
      break;
    }
    case "inventoryMove": {
      const m = find(s.materials, p.materialId);
      if (!["inbound", "outbound", "opname"].includes(p.type))
        throw Error("Jenis transaksi Warehouse tidak valid");
      const qty = num(p.qty, "Qty", p.type === "opname");
      if (!str(p.reference))
        throw Error("Nomor referensi / alasan wajib diisi");
      if (p.type === "outbound") {
        if (!m.stockKnown)
          throw Error("Isi saldo melalui stok opname terlebih dahulu");
        if (qty > stock(s, m.id) - reserved(s, m.id) + 1e-6)
          throw Error("Stok tersedia tidak cukup; periksa reservasi");
        movement(s, m.id, -qty, "outbound", p.reference, {
          orderId: p.orderId,
          reasonCode: p.reasonCode,
        });
      } else if (p.type === "opname") {
        if (qty + 1e-6 < reserved(s, m.id))
          throw Error(
            "Hasil opname lebih kecil dari stok yang direservasi; lepaskan reservasi dahulu",
          );
        movement(s, m.id, qty - stock(s, m.id), "stocktake", p.reference);
        m.stockKnown = true;
      } else
        movement(s, m.id, qty, "inbound", p.reference, {
          orderId: p.orderId,
          reasonCode: p.reasonCode,
        });
      break;
    }
    case "saveWasteRules": {
      if (!Array.isArray(p.rules) || !p.rules.length)
        throw Error("Minimal satu kategori waste wajib diisi");
      s.wasteRules = p.rules.map((r, idx) => {
        const name = str(r.name);
        if (!name) throw Error(`Nama kategori waste baris ${idx + 1} wajib diisi`);
        const warnPct = Math.max(0, Number(r.warnPct) || 0);
        const alertPct = Math.max(warnPct, Number(r.alertPct) || warnPct);
        return {
          id: str(r.id) || "waste-" + id().slice(0, 8),
          name,
          matchType: str(r.matchType) || "custom",
          keywords: str(r.keywords),
          warnPct: round(warnPct),
          alertPct: round(alertPct),
          locked: !!r.locked,
        };
      });
      break;
    }
    case "samples":
      samples(s);
      break;
    case "deleteSamples": {
      const orderIds = new Set(
          s.orders.filter((o) => o.sample).map((o) => o.id),
        ),
        jobIds = new Set(
          s.jobs.filter((j) => orderIds.has(j.orderId)).map((j) => j.id),
        );
      const mids = new Set(
        s.materials.filter((m) => m.sample).map((m) => m.id),
      );
      if (
        s.products.some(
          (v) => !v.sample && v.bom.some((b) => mids.has(b.materialId)),
        ) ||
        s.orders.some(
          (o) =>
            !o.sample &&
            o.lines.some(
              (l) => s.products.find((v) => v.id === l.productId)?.sample,
            ),
        )
      )
        throw Error(
          "Sampel sudah dipakai data nyata. Lepaskan pemetaan data nyata terlebih dahulu.",
        );
      if (
        s.pos.some(
          (po) =>
            po.lines.some((l) => mids.has(l.materialId)) &&
            po.lines.some((l) => !mids.has(l.materialId)),
        )
      )
        throw Error(
          "PO mencampur bahan sampel dan nyata; batalkan dan pisahkan PO lebih dahulu.",
        );
      const poIds = new Set(
        s.pos
          .filter((po) => po.lines.every((l) => mids.has(l.materialId)))
          .map((po) => po.id),
      );
      s.orders = s.orders.filter((o) => !orderIds.has(o.id));
      s.jobs = s.jobs.filter((j) => !jobIds.has(j.id));
      s.products = s.products.filter((v) => !v.sample);
      s.materials = s.materials.filter((m) => !mids.has(m.id));
      s.pos = s.pos.filter((po) => !poIds.has(po.id));
      s.movements = s.movements.filter((m) => !mids.has(m.materialId));
      break;
    }
    case "import":
      for (const doc of p.documents || []) addOrder(s, doc);
      break;
    case "collapse":
      find(
        s.orders.flatMap((o) => o.lines),
        p.id,
      ).collapsed = !!p.value;
      break;
    case "deleteOrder": {
      const jobs = s.jobs.filter((j) => j.orderId === p.id);
      if (jobs.some((j) => j.issued))
        throw Error(
          "SPK sudah memiliki pemakaian bahan. Gunakan pembatalan pekerjaan dan catat retur dahulu.",
        );
      find(s.orders, p.id);
      s.jobs = s.jobs.filter((j) => j.orderId !== p.id);
      s.orders = s.orders.filter((o) => o.id !== p.id);
      break;
    }
    case "material": {
      if (!str(p.sku) || !str(p.name) || !str(p.unit))
        throw Error("SKU, nama, dan satuan bahan wajib");
      if (
        s.materials.some(
          (m) =>
            m.sku.toLowerCase() === str(p.sku).toLowerCase() && m.id !== p.id,
        )
      )
        throw Error("SKU bahan sudah ada");
      let m = p.id ? find(s.materials, p.id) : null;
      if (
        m &&
        m.unit !== str(p.unit) &&
        s.movements.some((v) => v.materialId === m.id)
      )
        throw Error("Satuan yang sudah memiliki transaksi tidak boleh diubah");
      const fields = {
        sku: str(p.sku),
        name: str(p.name),
        unit: str(p.unit),
        minStock: Math.max(0, Number(p.minStock) || 0),
        rollWidth: Math.max(0, Number(p.rollWidth) || 0),
        rollLength: Math.max(0, Number(p.rollLength) || 0),
        supplier: str(p.supplier),
        email: str(p.email),
      };
      if (m) Object.assign(m, fields);
      else {
        s.materials.push({
          id: id(),
          ...fields,
          stockKnown: false,
          sample: false,
        });
      }
      break;
    }
    case "stock": {
      const m = find(s.materials, p.materialId),
        qty = num(p.qty, "Qty stok", true);
      if (!str(p.reference)) throw Error("Referensi / alasan stok wajib");
      if (p.type === "return") {
        movement(s, m.id, qty, "return", p.reference);
      } else if (p.type === "opening") {
        if (m.stockKnown)
          throw Error(
            "Saldo awal sudah diisi. Gunakan penerimaan / penyesuaian.",
          );
        movement(s, m.id, qty, "opening", p.reference);
        m.stockKnown = true;
      } else if (p.type === "adjust") {
        if (qty + 1e-6 < reserved(s, m.id))
          throw Error(
            "Saldo tidak boleh lebih kecil dari bahan yang direservasi",
          );
        movement(s, m.id, qty - stock(s, m.id), "adjust", p.reference);
        m.stockKnown = true;
      } else throw Error("Jenis transaksi tidak valid");
      break;
    }
    case "bom": {
      const product = find(s.products, p.id);
      if (
        s.jobs.some((j) => {
          const l = s.orders
            .flatMap((o) => o.lines)
            .find((l) => l.id === j.lineId);
          return l?.productId === p.id && (j.reserved || j.issued);
        })
      )
        throw Error(
          "BOM sudah direservasi / dipakai. Buat SKU varian baru untuk perubahan kebutuhan.",
        );
      if (!product.unit)
        throw Error("Lengkapi satuan barang jadi sebelum memetakan bahan");
      if (!p.bom?.length) throw Error("Minimal satu bahan wajib");
      const seen = new Set();
      product.bom = p.bom.map((b) => {
        find(s.materials, b.materialId);
        if (seen.has(b.materialId)) throw Error("Bahan duplikat");
        seen.add(b.materialId);
        return {
          materialId: b.materialId,
          perUnit: num(b.perUnit, "Kebutuhan per unit"),
          ...(b.scaleByArea ? { scaleByArea: true } : {}),
        };
      });
      product.confirmed = true;
      break;
    }
    case "createProduct": {
      const sku = str(p.sku);
      const name = str(p.name);
      const unit = str(p.unit) || "Pcs";
      if (!sku || !name) throw Error("SKU dan nama barang jadi wajib diisi");
      if (s.products.some((x) => x.sku.toLowerCase() === sku.toLowerCase()))
        throw Error(`SKU ${sku} sudah ada`);
      const keywords = Array.isArray(p.keywords)
        ? p.keywords.map(str).filter(Boolean)
        : String(p.keywords || "")
            .split(/[\n,;]+/)
            .map(str)
            .filter(Boolean);
      const prod = {
        id: id(),
        sku,
        name,
        unit,
        size: str(p.size),
        finishing: str(p.finishing),
        materialRaw: str(p.materialRaw),
        signature: `MASTER:${sku}`,
        bom: [],
        confirmed: false,
        isMaster: true,
        keywords,
        sample: false,
      };
      s.products.push(prod);
      break;
    }
    case "assignLineProduct": {
      const targetLine = s.orders
        .flatMap((o) => o.lines)
        .find((l) => l.id === p.lineId);
      if (!targetLine) throw Error("Baris item SPK tidak ditemukan");
      const targetProd = find(s.products, p.productId);
      const lineJobs = s.jobs.filter((j) => j.lineId === targetLine.id);
      if (lineJobs.some((j) => j.reserved || j.issued))
        throw Error(
          "Lepas reservasi terlebih dahulu sebelum mengganti SKU barang jadi",
        );
      targetLine.productId = targetProd.id;
      break;
    }
    case "product": {
      const v = find(s.products, p.id);
      if (
        !str(p.sku) ||
        s.products.some((x) => x.id !== v.id && x.sku === str(p.sku))
      )
        throw Error("SKU harus unik dan terisi");
      if (
        s.jobs.some(
          (j) =>
            s.orders.flatMap((o) => o.lines).find((l) => l.id === j.lineId)
              ?.productId === v.id &&
            (j.issued || j.reserved),
        ) &&
        str(p.unit) !== v.unit
      )
        throw Error("Satuan sudah dipakai reservasi / pemakaian");
      v.sku = str(p.sku);
      if (v.unit !== str(p.unit)) {
        v.bom = [];
        v.confirmed = false;
      }
      v.unit = str(p.unit);
      break;
    }
    case "split": {
      const j = job();
      if (
        j.issued ||
        j.reserved ||
        j.status === "cancelled" ||
        s.jobs.some((x) => x.dependsOn.includes(j.id))
      )
        throw Error(
          "Split hanya sebelum reservasi/pemakaian dan sebelum tahap lanjutan ditambahkan",
        );
      const amounts = (p.quantities || []).map((q) => num(q, "Qty split"));
      if (
        amounts.length < 2 ||
        Math.abs(amounts.reduce((a, b) => a + b, 0) - j.qty) > 1e-6
      )
        throw Error("Total split harus sama dengan qty asal");
      s.jobs = s.jobs.filter((x) => x.id !== j.id);
      amounts.forEach((qty, i) =>
        s.jobs.push({
          ...j,
          id: id(),
          qty,
          completedQty: 0,
          status: "queue",
          machineId: "",
          operatorId: "",
          start: "",
          part: `${i + 1}/${amounts.length}`,
        }),
      );
      break;
    }
    case "addStep": {
      const j = job();
      if (
        j.status === "cancelled" ||
        s.jobs.some((x) => x.dependsOn.includes(j.id))
      )
        throw Error("Tahap lanjutan sudah ada / pekerjaan dibatalkan");
      if (!str(p.name)) throw Error("Nama tahap wajib");
      s.jobs.push({
        ...j,
        id: id(),
        step: j.step + 1,
        stepName: str(p.name),
        dependsOn: [j.id],
        status: "queue",
        completedQty: 0,
        machineId: "",
        operatorId: "",
        start: "",
        reserved: false,
        issued: false,
      });
      break;
    }
    case "schedule": {
      const j = job();
      if (["running", "done", "cancelled"].includes(j.status))
        throw Error("Pekerjaan sedang berjalan / sudah selesai / dibatalkan");
      const machine = find(s.machines, p.machineId),
        operator = find(s.operators, p.operatorId);
      if (machine.status !== "active" || operator.status !== "active")
        throw Error("Mesin/operator tidak aktif");
      if (
        operator.branch !== machine.branch ||
        !operator.machines?.includes(machine.name)
      )
        throw Error("Operator tidak terdaftar untuk mesin ini di master");
      const t = Date.parse(p.start),
        minutes = num(p.minutes, "Durasi");
      if (!Number.isFinite(t)) throw Error("Tanggal / jam wajib");
      if (
        s.jobs.some(
          (x) =>
            x.id !== j.id &&
            x.start &&
            ["scheduled", "running"].includes(x.status) &&
            (x.machineId === p.machineId || x.operatorId === p.operatorId) &&
            t < Date.parse(x.start) + x.minutes * 60000 &&
            t + minutes * 60000 > Date.parse(x.start),
        )
      )
        throw Error("Jadwal mesin atau operator bentrok");
      const previous = j.dependsOn.map((key) => find(s.jobs, key));
      if (
        previous.some(
          (x) => x.start && t < Date.parse(x.start) + x.minutes * 60000,
        )
      )
        throw Error("Tahap berikutnya harus setelah jadwal tahap sebelumnya");
      Object.assign(j, {
        machineId: machine.id,
        operatorId: operator.id,
        start: new Date(t).toISOString(),
        minutes,
        status: "scheduled",
        notes: str(p.notes),
      });
      break;
    }
    case "unschedule": {
      const j = job();
      if (j.status !== "scheduled")
        throw Error(
          "Hanya pekerjaan berstatus Terjadwal yang bisa dihapus jadwalnya",
        );
      if (j.issued)
        throw Error(
          "Bahan sudah dikeluarkan untuk pekerjaan ini; tidak bisa dihapus jadwalnya",
        );
      Object.assign(j, {
        machineId: "",
        operatorId: "",
        start: "",
        status: "queue",
        reserved: false,
      });
      break;
    }
    case "reserve": {
      const j = job();
      if (j.reserved || j.issued || ["done", "cancelled"].includes(j.status))
        throw Error("Pekerjaan sudah direservasi / tidak aktif");
      const r = readiness(s, j);
      if (!r.ok) throw Error(r.label);
      j.reserved = true;
      break;
    }
    case "release": {
      const j = job();
      if (j.issued) throw Error("Bahan sudah dikeluarkan");
      j.reserved = false;
      break;
    }
    case "start": {
      const j = job();
      if (j.status !== "scheduled")
        throw Error("Jadwalkan pekerjaan sebelum mulai");
      if (j.dependsOn.some((key) => find(s.jobs, key).status !== "done"))
        throw Error("Tahap sebelumnya belum selesai");
      const r = readiness(s, j);
      if (!r.ok) throw Error(r.label);
      if (!j.issued)
        requirements(s, j).forEach((b) =>
          movement(s, b.materialId, -b.qty, "issue", j.id),
        );
      j.issued = true;
      j.reserved = false;
      j.status = "running";
      break;
    }
    case "progress": {
      const j = job();
      if (j.status !== "running") throw Error("Pekerjaan belum berjalan");
      const qty = num(p.qty, "Qty selesai", true);
      if (qty > j.qty) throw Error("Qty melebihi target");
      j.completedQty = qty;
      if (qty === j.qty) j.status = "done";
      break;
    }
    case "recordPrintResult": {
      const j = find(s.jobs, p.jobId || p.id);
      if (j.status === "cancelled")
        throw Error("Pekerjaan sudah dibatalkan");
      if (j.status === "done")
        throw Error("Item ini sudah Selesai Cetak dan statusnya terkunci");
      const printedQty = num(p.printedQty, "Qty hasil cetak", true);
      const excessQty = printedQty > j.qty ? round(printedQty - j.qty) : 0;
      const excessType = str(p.excessType);
      const excessNote = str(p.excessNote);
      if (excessQty > 0) {
        if (!["overprint", "reject"].includes(excessType)) {
          throw Error(
            "Pilih jenis keterangan (Kelebihan Cetak atau Reject) karena qty melebihi SPK",
          );
        }
        if (!excessNote) {
          throw Error(
            "Keterangan kelebihan atau reject wajib diisi karena qty melebihi SPK",
          );
        }
      }
      if (printedQty > 0 && ["queue", "scheduled"].includes(j.status)) {
        j.startedAt = j.startedAt || now();
      }
      j.actualPrintedQty = printedQty;
      j.excessQty = excessQty;
      j.excessType = excessQty > 0 ? excessType : "";
      j.excessNote = excessNote;
      j.rejectQty = excessQty > 0 && excessType === "reject" ? excessQty : 0;
      j.overprintQty =
        excessQty > 0 && excessType === "overprint" ? excessQty : 0;
      j.completedQty = Math.min(printedQty, j.qty);
      if (printedQty >= j.qty && j.qty > 0) {
        j.status = "done";
        j.completedAt = now();
      } else if (printedQty > 0) {
        j.status = "running";
      }
      j.printLogs = Array.isArray(j.printLogs) ? j.printLogs : [];
      j.printLogs.push({
        at: now(),
        printedQty,
        targetQty: j.qty,
        excessQty,
        excessType: j.excessType,
        excessNote,
        operatorId: str(p.operatorId) || j.operatorId || "",
      });
      break;
    }
    case "requestMachineTransfer": {
      const j = find(s.jobs, p.jobId || p.id);
      if (["done", "cancelled"].includes(j.status))
        throw Error("Pekerjaan sudah selesai atau dibatalkan");
      const toMachineId = str(p.toMachineId);
      if (!toMachineId) throw Error("Pilih mesin tujuan terlebih dahulu");
      const toMachine = find(s.machines, toMachineId);
      if (toMachine.status === "maintenance" || toMachine.status === "inactive")
        throw Error("Mesin tujuan sedang tidak aktif");
      if (toMachine.id === j.machineId)
        throw Error("Mesin tujuan harus berbeda dari mesin saat ini");
      const reason = str(p.reason);
      if (!reason) throw Error("Alasan pindah mesin wajib diisi");
      s.machineTransferRequests = Array.isArray(s.machineTransferRequests)
        ? s.machineTransferRequests
        : [];
      const dup = s.machineTransferRequests.find(
        (r) => r.jobId === j.id && r.status === "pending",
      );
      if (dup)
        throw Error(
          "Masih ada pengajuan pindah mesin yang menunggu approval Kepala Leader",
        );
      s.machineTransferRequests.push({
        id: id(),
        jobId: j.id,
        orderId: j.orderId,
        fromMachineId: j.machineId || "",
        toMachineId: toMachine.id,
        requestedByOperatorId: str(p.operatorId) || j.operatorId || "",
        leaderName: str(p.leaderName) || j.leader || "Kepala Leader",
        reason,
        status: "pending",
        requestedAt: now(),
        decidedAt: "",
        decidedBy: "",
        decisionNote: "",
      });
      break;
    }
    case "decideMachineTransfer": {
      s.machineTransferRequests = Array.isArray(s.machineTransferRequests)
        ? s.machineTransferRequests
        : [];
      const req = find(s.machineTransferRequests, p.requestId || p.id);
      if (req.status !== "pending")
        throw Error("Pengajuan pindah mesin ini sudah diproses");
      const decision = str(p.decision);
      if (!["approved", "rejected"].includes(decision))
        throw Error("Keputusan harus approved atau rejected");
      const decidedBy = str(p.decidedBy) || req.leaderName || "Kepala Leader";
      const decisionNote = str(p.decisionNote);
      if (decision === "approved") {
        const j = find(s.jobs, req.jobId);
        const toMachine = find(s.machines, req.toMachineId);
        j.transferredFromMachineId = j.machineId || "";
        j.machineId = toMachine.id;
        j.transferApprovedBy = decidedBy;
        j.transferApprovedAt = now();
        if (j.status === "queue") j.status = "scheduled";
      }
      req.status = decision;
      req.decidedAt = now();
      req.decidedBy = decidedBy;
      req.decisionNote = decisionNote;
      break;
    }
    case "cancelMachineTransfer": {
      s.machineTransferRequests = Array.isArray(s.machineTransferRequests)
        ? s.machineTransferRequests
        : [];
      const req = find(s.machineTransferRequests, p.requestId || p.id);
      if (req.status !== "pending")
        throw Error("Hanya pengajuan menunggu yang dapat dibatalkan");
      req.status = "cancelled";
      req.decidedAt = now();
      break;
    }
    case "toggleDivisionDone": {
      const ids = Array.isArray(p.jobIds) ? p.jobIds : [];
      if (!ids.length) throw Error("Tidak ada pekerjaan untuk diperbarui");
      for (const jid of ids) {
        const j = find(s.jobs, jid);
        if (j.status === "cancelled") continue;
        if (j.status === "done" && !p.done) {
          throw Error("Item yang sudah Selesai Cetak tidak dapat diubah kembali");
        }
        if (p.done) {
          j.completedQty = j.qty;
          j.status = "done";
          j.completedAt = j.completedAt || now();
        } else {
          j.completedQty = 0;
          j.status = j.machineId ? "scheduled" : "queue";
        }
      }
      break;
    }
    case "setJobMachine": {
      const j = find(s.jobs, p.jobId);
      if (j.status === "done")
        throw Error("Item ini sudah Selesai Cetak dan tidak dapat diubah");
      const mid = str(p.machineId);
      if (mid) find(s.machines, mid);
      if (p.machineId !== undefined) j.machineId = mid;
      if (p.start) {
        j.status = "running";
        j.startedAt = j.startedAt || now();
        if (j.completedQty >= j.qty) j.completedQty = 0;
      } else if (mid && j.status === "queue") {
        j.status = "scheduled";
      }
      break;
    }
    case "handoverShift": {
      const j = find(s.jobs, p.jobId);
      if (["done", "cancelled"].includes(j.status))
        throw Error("Pekerjaan sudah selesai atau dibatalkan");
      const nextOp = find(s.operators, p.nextOperatorId);
      if (nextOp.status !== "active")
        throw Error("Operator penerima shift tidak aktif");
      const doneQty = num(p.completedQty ?? 0, "Qty selesai shift ini", true);
      if (doneQty >= j.qty)
        throw Error("Qty selesai sama/melebihi target; gunakan Selesai daripada Handover.");
      const nextShift = str(p.nextShift) || "Shift Malam (21:00 - 09:00)";
      const note = str(p.note);
      if (doneQty > 0) {
        const remaining = Math.round((j.qty - doneQty) * 10000) / 10000;
        const prevOpId = j.operatorId;
        j.qty = doneQty;
        j.completedQty = doneQty;
        j.status = "done";
        j.handoverNote = note || `Over-handling ${remaining} ke ${nextOp.name} (${nextShift})`;
        s.jobs.push({
          ...j,
          id: id(),
          qty: remaining,
          completedQty: 0,
          operatorId: nextOp.id,
          shift: nextShift,
          overhandling: true,
          handoverFrom: prevOpId,
          handoverNote: note,
          status: "scheduled",
          start: str(p.start) || now(),
          startedAt: "",
          part: (j.part ? j.part + " · " : "") + nextShift.split(" ")[1],
        });
      } else {
        j.handoverFrom = j.operatorId;
        j.operatorId = nextOp.id;
        j.shift = nextShift;
        j.overhandling = true;
        if (str(p.start)) j.start = str(p.start);
        if (note) j.handoverNote = note;
      }
      break;
    }
    case "machineBreakdown": {
      const m = find(s.machines, p.machineId);
      m.status = "maintenance";
      m.breakdownReason = str(p.reason) || "Mesin mati / gangguan teknis";
      m.breakdownAt = now();
      const targetId = str(p.targetMachineId);
      const targetMachine = targetId ? find(s.machines, targetId) : null;
      if (targetMachine && targetMachine.status !== "active")
        throw Error("Mesin pengganti harus berstatus aktif");
      const targetOpId = str(p.targetOperatorId);
      if (targetOpId) find(s.operators, targetOpId);
      const completedMap = p.completedMap || {};
      const rejectMap = p.rejectMap || {};
      const affected = s.jobs.filter(
        (j) =>
          j.machineId === m.id &&
          ["scheduled", "running", "paused"].includes(j.status),
      );
      for (const j of affected) {
        if (!targetMachine) continue;
        const doneQty = Number(completedMap[j.id] || 0);
        const rejQty = Number(rejectMap[j.id] || 0);
        if (rejQty > 0) {
          j.rejectQty = (Number(j.rejectQty) || 0) + rejQty;
          j.breakdownReason = m.breakdownReason;
        }
        if (j.status === "running" && doneQty > 0 && doneQty < j.qty) {
          const remaining = Math.round((j.qty - doneQty) * 10000) / 10000;
          j.qty = doneQty;
          j.completedQty = doneQty;
          j.status = "done";
          j.movedNote = `Berhenti (${m.name} mati) → sisa ${remaining} dipindah ke ${targetMachine.name}`;
          s.jobs.push({
            ...j,
            id: id(),
            qty: remaining,
            completedQty: 0,
            machineId: targetMachine.id,
            operatorId: targetOpId || j.operatorId,
            status: "scheduled",
            startedAt: "",
            movedFromMachine: m.name,
            movedNote: `Pindahan dari ${m.name} (${m.breakdownReason})`,
          });
        } else {
          j.machineId = targetMachine.id;
          if (targetOpId) j.operatorId = targetOpId;
          if (j.status === "running") j.status = "scheduled";
          j.movedFromMachine = m.name;
          j.movedNote = `Pindahan dari ${m.name} (${m.breakdownReason})`;
        }
      }
      break;
    }
    case "restoreMachine": {
      const m = find(s.machines, p.machineId);
      m.status = "active";
      m.breakdownReason = "";
      break;
    }
    case "insertUrgent": {
      const uj = find(s.jobs, p.urgentJobId);
      if (["done", "cancelled"].includes(uj.status))
        throw Error("SPK Urgent sudah selesai atau dibatalkan");
      const m = find(s.machines, p.machineId);
      if (m.status !== "active") throw Error("Mesin target sedang tidak aktif");
      const opId = str(p.operatorId) || uj.operatorId;
      if (opId) find(s.operators, opId);
      const mode = p.mode === "pause" ? "pause" : "queue_jump";
      const reason = str(p.reason) || "SPK Urgent / Ditunggu";
      const durMs = Math.max(15, Number(uj.minutes) || 60) * 60000;

      uj.urgent = true;
      uj.urgentReason = reason;
      uj.machineId = m.id;
      if (opId) uj.operatorId = opId;

      if (mode === "pause") {
        const runningJob =
          (p.pauseJobId && s.jobs.find((x) => x.id === p.pauseJobId)) ||
          s.jobs.find((x) => x.machineId === m.id && x.status === "running" && x.id !== uj.id);
        if (runningJob) {
          const doneSoFar = Number(p.pausedCompletedQty ?? runningJob.completedQty ?? 0);
          if (Number.isFinite(doneSoFar) && doneSoFar >= 0 && doneSoFar < runningJob.qty) {
            runningJob.completedQty = doneSoFar;
          }
          runningJob.status = "paused";
          runningJob.pausedReason = `Dijeda untuk Urgent (${reason})`;
          runningJob.pausedByUrgentId = uj.id;
          runningJob.pausedAt = now();
        }
        uj.status = "running";
        uj.start = now();
        uj.startedAt = now();
      } else {
        const runningJob = s.jobs.find(
          (x) => x.machineId === m.id && x.status === "running" && x.id !== uj.id,
        );
        const slotStartMs = runningJob && runningJob.start
          ? Math.max(Date.now(), Date.parse(runningJob.start) + (runningJob.minutes || 60) * 60000)
          : Date.now();
        uj.status = "scheduled";
        uj.start = new Date(slotStartMs).toISOString();
        // Shift subsequent scheduled jobs on this machine forward
        const queued = s.jobs
          .filter((x) => x.machineId === m.id && x.status === "scheduled" && x.id !== uj.id && x.start)
          .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
        let cursor = slotStartMs + durMs;
        for (const qj of queued) {
          const qs = Date.parse(qj.start);
          if (qs < cursor) {
            qj.start = new Date(cursor).toISOString();
            cursor += (qj.minutes || 60) * 60000;
          } else {
            cursor = qs + (qj.minutes || 60) * 60000;
          }
        }
      }
      break;
    }
    case "resumeJob": {
      const j = find(s.jobs, p.jobId);
      if (j.status !== "paused") throw Error("Pekerjaan tidak dalam status dijeda");
      j.status = "running";
      j.pausedReason = "";
      break;
    }
    case "qcUpdate": {
      const j = find(s.jobs, p.jobId);
      const actorRole = str(p.actorRole);
      if (actorRole && !["qc", "super_admin"].includes(actorRole)) {
        throw Error(
          "Hanya Petugas QC atau Super Admin yang dapat mengubah data atau mengganti foto QC",
        );
      }
      const prev = j.qc && typeof j.qc === "object" ? j.qc : {};
      const wasPassed =
        prev.status === "passed" ||
        Boolean(prev.scannedAt && prev.photoDataUrl);
      if (wasPassed) {
        if (
          p.resetScan ||
          (p.status !== undefined && str(p.status) !== "passed") ||
          !p.photoDataUrl
        ) {
          throw Error(
            "Item sudah Lolos QC dan terkunci; hanya ganti foto yang diizinkan oleh Petugas QC atau Super Admin",
          );
        }
        j.qc = {
          ...prev,
          status: "passed",
          photoDataUrl: String(p.photoDataUrl || "").slice(0, 600000),
          photoAt: now(),
          passedAt: prev.passedAt || prev.photoAt || prev.updatedAt || now(),
          inspectorName:
            str(p.inspectorName) || prev.inspectorName || "Petugas QC",
          updatedAt: now(),
        };
        break;
      }
      const nextStatus =
        p.status !== undefined
          ? str(p.status)
          : prev.status || (p.scan ? "scanned" : "pending");
      const nextPhoto =
        p.photoDataUrl !== undefined
          ? String(p.photoDataUrl || "").slice(0, 600000)
          : prev.photoDataUrl || "";
      const isNowPassed =
        nextStatus === "passed" ||
        Boolean((p.scan || prev.scannedAt) && nextPhoto);
      const next = {
        scannedAt: p.scan ? prev.scannedAt || now() : prev.scannedAt || "",
        scannedDiv:
          p.scannedDiv !== undefined
            ? str(p.scannedDiv)
            : prev.scannedDiv || "",
        status: isNowPassed ? "passed" : nextStatus,
        photoDataUrl: nextPhoto,
        photoAt:
          p.photoDataUrl !== undefined
            ? p.photoDataUrl
              ? now()
              : ""
            : prev.photoAt || "",
        passedAt: isNowPassed
          ? prev.passedAt || now()
          : prev.passedAt || "",
        inspectorName:
          str(p.inspectorName) || prev.inspectorName || "Petugas QC",
        note: p.note !== undefined ? str(p.note) : prev.note || "",
        updatedAt: now(),
      };
      if (p.resetScan) {
        next.scannedAt = "";
        next.status = "pending";
        next.photoDataUrl = "";
        next.passedAt = "";
      }
      j.qc = next;
      j.updatedAt = now();
      break;
    }
    case "recordSpkPrint": {
      const orderIds = Array.isArray(p.orderIds) && p.orderIds.length
        ? p.orderIds.map((id) => str(id)).filter(Boolean)
        : [str(p.orderId || p.id)].filter(Boolean);
      if (!orderIds.length) throw Error("orderId wajib diisi");
      const ts = now();
      const entry = {
        at: ts,
        by: str(p.by) || "Admin",
        role: str(p.role) || "",
        division: str(p.division) || "",
        machine: str(p.machine) || "",
      };
      for (const oid of orderIds) {
        const o = (s.orders || []).find((x) => x.id === oid);
        if (!o) continue;
        const prevLogs = Array.isArray(o.printLogs) ? o.printLogs : [];
        o.printLogs = [entry, ...prevLogs].slice(0, 30);
        o.lastPrintedAt = ts;
        o.lastPrintedBy = entry.by;
      }
      break;
    }
    case "checkerUpdate": {
      const targetIds = Array.isArray(p.jobIds) && p.jobIds.length
        ? p.jobIds.map((id) => str(id)).filter(Boolean)
        : [str(p.jobId || p.id)].filter(Boolean);
      if (!targetIds.length) throw Error("jobId wajib diisi");
      const isOutboundScan = Boolean(p.outboundScan || p.scanOutbound);
      const ts = now();
      for (const tid of targetIds) {
        const j = find(s.jobs, tid);
        const prev = j.checker && typeof j.checker === "object" ? j.checker : {};
        const nextStatus = str(p.status) || (isOutboundScan ? "ready" : prev.status || "ready");
        const actor =
          str(p.checkerName) || prev.checkerName || "Petugas Checker";
        const nextChecker = {
          ...prev,
          status: nextStatus,
          checkerName: actor,
          koli: Number(p.koli) > 0 ? Number(p.koli) : prev.koli || 1,
          note: p.note !== undefined ? str(p.note) : prev.note || "",
          packedAt: nextStatus === "ready" ? prev.packedAt || ts : "",
          outboundAt: isOutboundScan
            ? prev.outboundAt || ts
            : p.outboundAt !== undefined
              ? str(p.outboundAt)
              : prev.outboundAt || "",
          outboundBy: isOutboundScan
            ? prev.outboundBy || actor
            : prev.outboundBy || "",
          outboundVia: isOutboundScan
            ? str(p.outboundVia) || "qr"
            : prev.outboundVia || "",
          updatedAt: ts,
        };
        if (p.resetOutbound) {
          nextChecker.outboundAt = "";
          nextChecker.outboundBy = "";
          nextChecker.outboundVia = "";
        }
        j.checker = nextChecker;
        j.updatedAt = ts;
      }
      break;
    }
    case "syncMachines": {
      const incoming = Array.isArray(p.machines) ? p.machines : [];
      const renamed = p.renamed && typeof p.renamed === "object" ? p.renamed : null;
      const renamePairs = [];
      if (
        renamed &&
        str(renamed.oldName) &&
        str(renamed.newName) &&
        str(renamed.oldName).toLowerCase() !== str(renamed.newName).toLowerCase()
      ) {
        renamePairs.push({
          id: str(renamed.id),
          oldName: str(renamed.oldName),
          newName: str(renamed.newName),
        });
      }
      if (incoming.length) {
        const incomingIds = new Set();
        const incomingNames = new Set();
        for (const inc of incoming) {
          if (!inc || !inc.id || !str(inc.name)) continue;
          incomingIds.add(str(inc.id));
          incomingNames.add(str(inc.name).toLowerCase());
          const existing =
            s.machines.find((m) => m.id === inc.id) ||
            (renamed &&
              renamed.id === inc.id &&
              str(renamed.oldName) &&
              s.machines.find(
                (m) =>
                  String(m.name || "").trim().toLowerCase() ===
                  str(renamed.oldName).toLowerCase(),
              ));
          if (existing) {
            const prevName = String(existing.name || "").trim();
            const nextName = str(inc.name);
            if (prevName && nextName && prevName.toLowerCase() !== nextName.toLowerCase()) {
              renamePairs.push({ id: existing.id, oldName: prevName, newName: nextName });
            }
            existing.name = nextName;
            if (inc.code !== undefined) existing.code = str(inc.code) || existing.code;
            if (inc.branch !== undefined) existing.branch = str(inc.branch) || existing.branch;
            if (inc.category !== undefined) existing.category = str(inc.category);
            if (inc.width !== undefined) existing.width = str(inc.width) || existing.width;
            if (inc.status !== undefined) existing.status = str(inc.status) || existing.status;
            if (inc.notes !== undefined) existing.notes = str(inc.notes);
            existing.updatedAt = now();
          } else {
            s.machines.push({
              id: str(inc.id),
              code: str(inc.code) || "",
              name: str(inc.name),
              branch: str(inc.branch) || "DM 1",
              category: inc.category !== undefined ? str(inc.category) : "Indoor",
              width: str(inc.width) || "-",
              status: str(inc.status) || "active",
              notes: str(inc.notes) || "",
              updatedAt: now(),
            });
          }
        }
        // Remove machines deleted from Master Data (or mark inactive if still referenced by historical jobs)
        const removedNames = new Set();
        const nextMachines = [];
        for (const m of s.machines) {
          if (incomingIds.has(m.id)) {
            nextMachines.push(m);
            continue;
          }
          const mLow = String(m.name || "").trim().toLowerCase();
          if (mLow && !incomingNames.has(mLow)) removedNames.add(mLow);
          const referenced = (s.jobs || []).some((j) => j.machineId === m.id);
          if (referenced) {
            nextMachines.push({ ...m, status: "inactive", updatedAt: now() });
          }
        }
        s.machines = nextMachines;
        if (removedNames.size) {
          for (const op of s.operators || []) {
            if (Array.isArray(op.machines)) {
              op.machines = op.machines.filter(
                (mn) => !removedNames.has(String(mn || "").trim().toLowerCase()),
              );
            }
          }
        }
      }

      // Cascade machine renames & branch updates across operators, orders, jobs, transfer requests, and activity
      const machineById = new Map((s.machines || []).map((m) => [m.id, m]));
      for (const pair of renamePairs) {
        const oldLow = pair.oldName.toLowerCase();
        const nextName = pair.newName;
        for (const op of s.operators || []) {
          if (Array.isArray(op.machines)) {
            const seen = new Set();
            const updated = [];
            for (const mn of op.machines) {
              const mapped =
                String(mn || "").trim().toLowerCase() === oldLow ? nextName : mn;
              const k = String(mapped || "").trim().toLowerCase();
              if (k && !seen.has(k)) {
                seen.add(k);
                updated.push(mapped);
              }
            }
            op.machines = updated;
          }
        }
        for (const ord of s.orders || []) {
          for (const l of ord.lines || []) {
            if (String(l.machineRaw || "").trim().toLowerCase() === oldLow) {
              l.machineRaw = nextName;
            }
          }
        }
        for (const req of s.machineTransferRequests || []) {
          if (
            req.fromMachineId === pair.id ||
            String(req.fromMachineName || "").trim().toLowerCase() === oldLow
          ) {
            req.fromMachineName = nextName;
          }
          if (
            req.toMachineId === pair.id ||
            String(req.toMachineName || "").trim().toLowerCase() === oldLow
          ) {
            req.toMachineName = nextName;
          }
        }
        for (const act of s.activity || []) {
          if (String(act.machineName || "").trim().toLowerCase() === oldLow) {
            act.machineName = nextName;
          }
        }
      }
      for (const j of s.jobs || []) {
        const mc = j.machineId ? machineById.get(j.machineId) : null;
        if (mc) {
          if (mc.branch) j.branch = mc.branch;
          if (j.machineName) j.machineName = mc.name;
        }
      }
      break;
    }
    case "renameSupplier": {
      const oldName = str(p.oldName);
      const newName = str(p.newName);
      const nextEmail = p.email !== undefined ? str(p.email) : undefined;
      if (!newName) throw Error("Nama supplier wajib diisi.");
      const oldLow = oldName.toLowerCase();
      for (const mat of s.materials || []) {
        const cur = String(mat.supplier || "").trim().toLowerCase();
        if (cur === oldLow || (!oldName && !cur && Array.isArray(p.materialIds) && p.materialIds.includes(mat.id))) {
          mat.supplier = newName;
          if (nextEmail !== undefined) mat.email = nextEmail;
        }
      }
      for (const po of s.pos || []) {
        if (String(po.supplier || "").trim().toLowerCase() === oldLow) {
          po.supplier = newName;
          if (nextEmail !== undefined && nextEmail) po.email = nextEmail;
        }
      }
      break;
    }
    case "syncSjLinks": {
      const incoming = Array.isArray(p.trips) ? p.trips : [];
      if (!incoming.length) break;
      if (!Array.isArray(s.linkedSjs)) s.linkedSjs = [];
      const byKey = new Map();
      for (const ex of s.linkedSjs) {
        if (!ex || !ex.wppKey || !ex.sjNumber) continue;
        byKey.set(`${ex.wppKey}|${String(ex.sjNumber).toUpperCase()}`, ex);
      }
      for (const t of incoming) {
        if (!t) continue;
        const rawWpp =
          t.wppKey ||
          t.invoice ||
          t.spkNumber ||
          t.destinations?.[0]?.wppKey ||
          t.destinations?.[0]?.invoice ||
          "";
        const wppKey = normalizeWpp(rawWpp);
        const sjNumber = str(
          t.sjNumber || t.noSJ || t.destinations?.[0]?.sjNumber || t.destinations?.[0]?.noSJ || "",
        );
        if (!wppKey || !sjNumber) continue;
        const mapKey = `${wppKey}|${sjNumber.toUpperCase()}`;
        byKey.set(mapKey, {
          id: str(t.id || mapKey),
          sjNumber,
          wppKey,
          invoice: str(t.invoice || rawWpp),
          customer: str(t.customer || t.clientName || ""),
          status: str(t.status || "pool"),
          importedAt: str(t.importedAt || new Date().toISOString()),
        });
      }
      s.linkedSjs = [...byKey.values()];
      break;
    }
    case "syncOperators": {
      const incoming = Array.isArray(p.operators) ? p.operators : [];
      if (!incoming.length) break;
      const norm = (v) => String(v || "").trim().toLowerCase();
      s.operators = incoming
        .filter((o) => o && o.id && str(o.name))
        .map((o) => ({
          id: str(o.id),
          name: str(o.name),
          branch: str(o.branch) || "DM 1",
          role: str(o.role) || "",
          shift: str(o.shift) || "Shift Pagi (09:00 - 21:00)",
          phone: str(o.phone) || "",
          status: str(o.status) || "active",
          notes: str(o.notes) || "",
          machines: Array.isArray(o.machines)
            ? o.machines.map((m) => str(m)).filter(Boolean)
            : [],
        }));

      const opById = new Map(s.operators.map((o) => [o.id, o]));
      const activeOps = s.operators.filter((o) => o.status === "active");
      const machineById = new Map((s.machines || []).map((m) => [m.id, m]));
      const opOwnsMachine = (op, mcName) => {
        if (!op || !mcName) return false;
        const target = norm(mcName);
        return (op.machines || []).some((mn) => norm(mn) === target);
      };

      for (const j of s.jobs || []) {
        if (j.status === "cancelled" || !j.machineId) continue;
        const mc = machineById.get(j.machineId);
        if (!mc) continue;
        const curOp = j.operatorId ? opById.get(j.operatorId) : null;
        const curValid =
          curOp && curOp.status === "active" && opOwnsMachine(curOp, mc.name);
        if (!curValid) {
          const replacement =
            activeOps.find(
              (o) =>
                opOwnsMachine(o, mc.name) &&
                norm(o.branch) === norm(mc.branch),
            ) || activeOps.find((o) => opOwnsMachine(o, mc.name));
          if (replacement) {
            j.operatorId = replacement.id;
            j.updatedAt = now();
          }
        }
      }
      break;
    }
    case "cancelJob": {
      const j = job();
      if (
        s.jobs.some(
          (x) => x.dependsOn.includes(j.id) && x.status !== "cancelled",
        )
      )
        throw Error("Batalkan tahap lanjutan dahulu");
      if (!str(p.reason)) throw Error("Alasan pembatalan wajib");
      j.status = "cancelled";
      j.reserved = false;
      j.cancelReason = str(p.reason);
      break;
    }
    case "po": {
      const rows = shortage(s).filter(
        (m) =>
          m.shortage > 0 && (!p.materialIds || p.materialIds.includes(m.id)),
      );
      if (!rows.length)
        throw Error("Tidak ada kekurangan terukur yang belum dipesan");
      const groups = new Map();
      rows.forEach((m) => {
        if (!m.supplier) throw Error(`Supplier ${m.name} belum diisi`);
        const key = m.supplier + "|" + m.email;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(m);
      });
      groups.forEach((rows) =>
        s.pos.push({
          id: id(),
          number: `PO-LOCAL-${String(s.pos.length + 1).padStart(5, "0")}`,
          supplier: rows[0].supplier,
          email: rows[0].email,
          status: "draft",
          at: now(),
          deliveryDate: str(p.deliveryDate),
          address: str(p.address),
          terms: str(p.terms),
          notes: str(p.notes),
          holdAtSupplier: !!p.holdAtSupplier,
          tax: 0,
          discount: 0,
          lines: rows.map((m) => ({
            materialId: m.id,
            qty: m.shortage,
            received: 0,
            price: 0,
            orderIds: [
              ...new Set(
                s.jobs
                  .filter(
                    (j) =>
                      !j.issued &&
                      requirements(s, j).some((b) => b.materialId === m.id),
                  )
                  .map((j) => j.orderId),
              ),
            ],
          })),
        }),
      );
      break;
    }
    case "editPO": {
      const po = find(s.pos, p.id);
      if (["received", "cancelled"].includes(po.status))
        throw Error("PO yang sudah selesai diterima atau dibatalkan tidak bisa direvisi");
      const isRevision = po.status !== "draft";
      Object.assign(po, {
        email: str(p.email),
        address: str(p.address),
        deliveryDate: str(p.deliveryDate),
        terms: str(p.terms),
        notes: str(p.notes),
        holdAtSupplier: !!p.holdAtSupplier,
        tax: num(p.tax, "Pajak %", true),
        discount: num(p.discount, "Diskon", true),
      });
      po.lines.forEach((l, i) => {
        if (Array.isArray(p.qtys) && p.qtys[i] !== undefined) {
          const nextQty = num(p.qtys[i], "Qty pesan");
          if (nextQty + 1e-6 < (Number(l.received) || 0))
            throw Error(
              `Qty pesan tidak boleh lebih kecil dari qty yang sudah diterima (${l.received})`,
            );
          l.qty = nextQty;
        }
        if (Array.isArray(p.prices) && p.prices[i] !== undefined) {
          l.price = num(p.prices[i], "Harga", true);
        }
      });
      if (po.discount > po.lines.reduce((a, l) => a + l.qty * l.price, 0))
        throw Error("Diskon melebihi subtotal");
      if (isRevision) {
        po.revision = (po.revision || 0) + 1;
        po.revisedAt = now();
        if (po.lines.every((l) => l.received >= l.qty - 1e-6)) {
          po.status = "received";
        }
      }
      break;
    }
    case "confirmPO": {
      const po = find(s.pos, p.id);
      if (po.status !== "draft") throw Error("PO bukan draft");
      if (po.lines.some((l) => l.price <= 0) || !po.address || !po.deliveryDate)
        throw Error("Lengkapi harga, alamat, dan tanggal kebutuhan");
      po.status = "ordered";
      break;
    }
    case "cancelPO": {
      const po = find(s.pos, p.id);
      if (po.lines.some((l) => l.received > 0))
        throw Error("PO sudah diterima sebagian");
      po.status = "cancelled";
      break;
    }
    case "receive": {
      const po = find(s.pos, p.id);
      if (!["ordered", "partial"].includes(po.status))
        throw Error("Konfirmasi PO sebelum menerima barang");
      const l = po.lines.find((l) => l.materialId === p.materialId);
      if (!l) throw Error("Bahan tidak ada di PO");
      const qty = num(p.qty, "Qty penerimaan");
      if (qty > round(l.qty - l.received))
        throw Error("Penerimaan melebihi sisa PO");
      movement(s, l.materialId, qty, "receipt", po.number);
      find(s.materials, l.materialId).stockKnown = true;
      l.received = round(l.received + qty);
      po.status = po.lines.every((l) => l.received === l.qty)
        ? "received"
        : "partial";
      break;
    }
    case "receiveOcrBatch": {
      const mode = p.mode === "inbound" ? "inbound" : "po";
      const rows = Array.isArray(p.rows) ? p.rows : [];
      if (!rows.length) throw Error("Minimal satu baris barang wajib dipilih");
      const docNumber = str(p.docNumber);
      const supplierName = str(p.supplierName);
      const ocrFileId = str(p.ocrFileId);
      const normalizedRows = rows.map((r, idx) => {
        const materialId = str(r?.materialId);
        if (!materialId)
          throw Error(`Bahan Warehouse pada baris ${idx + 1} belum dipilih`);
        const mat = find(s.materials, materialId);
        const qty = num(r?.qty, `Qty baris ${idx + 1}`);
        return {
          mat,
          materialId: mat.id,
          qty,
          lotOrSerial: str(r?.lotOrSerial),
        };
      });

      if (mode === "po") {
        const po = find(s.pos, p.poId);
        if (!["ordered", "partial"].includes(po.status))
          throw Error("Konfirmasi PO sebelum menerima barang");
        const totalsByMat = new Map();
        for (const r of normalizedRows) {
          totalsByMat.set(
            r.materialId,
            round((totalsByMat.get(r.materialId) || 0) + r.qty),
          );
        }
        for (const [materialId, totalQty] of totalsByMat.entries()) {
          const line = po.lines.find((l) => l.materialId === materialId);
          if (!line) {
            const mat = find(s.materials, materialId);
            throw Error(`Bahan "${mat.name}" tidak ada di PO ${po.number}`);
          }
          const remaining = round(line.qty - line.received);
          if (totalQty > remaining + 1e-6) {
            const mat = find(s.materials, materialId);
            throw Error(
              `Total penerimaan "${mat.name}" (${totalQty}) melebihi sisa PO (${remaining})`,
            );
          }
        }
        for (const r of normalizedRows) {
          const line = po.lines.find((l) => l.materialId === r.materialId);
          const refParts = [po.number];
          if (docNumber) refParts.push(`SJ ${docNumber}`);
          if (r.lotOrSerial) refParts.push(`[${r.lotOrSerial}]`);
          movement(s, line.materialId, r.qty, "receipt", refParts.join(" · "), {
            ocrFileId,
            supplierDocNo: docNumber,
            lotOrSerial: r.lotOrSerial,
          });
          r.mat.stockKnown = true;
          line.received = round(line.received + r.qty);
        }
        po.status = po.lines.every((l) => l.received >= l.qty - 1e-6)
          ? "received"
          : "partial";
      } else {
        if (!docNumber && !supplierName) {
          throw Error("Nomor SJ / nama supplier wajib diisi untuk inbound Non-PO");
        }
        for (const r of normalizedRows) {
          const refParts = [
            docNumber ? `SJ ${docNumber}` : "SJ OCR",
            supplierName,
            r.lotOrSerial ? `[${r.lotOrSerial}]` : "",
          ].filter(Boolean);
          movement(s, r.materialId, r.qty, "inbound", refParts.join(" · "), {
            ocrFileId,
            supplierDocNo: docNumber,
            lotOrSerial: r.lotOrSerial,
          });
          r.mat.stockKnown = true;
        }
      }
      const queueId = str(p.queueId);
      if (queueId && Array.isArray(s.ocrQueue)) {
        const qItem = s.ocrQueue.find((q) => q.id === queueId);
        if (qItem) {
          qItem.status = "received";
          qItem.receivedAt = now();
        }
      }
      break;
    }
    case "saveOcrQueue": {
      if (!Array.isArray(s.ocrQueue)) s.ocrQueue = [];
      const item = {
        id: id(),
        status: "pending",
        fileId: str(p.fileId),
        filename: str(p.filename),
        previewUrl: str(p.previewUrl),
        engine: str(p.engine),
        supplierName: str(p.supplierName),
        docNumber: str(p.docNumber),
        docDate: str(p.docDate),
        poRef: str(p.poRef),
        items: Array.isArray(p.items) ? p.items.slice(0, 100) : [],
        blocks: Array.isArray(p.blocks) ? p.blocks.slice(0, 300) : [],
        rawLines: Array.isArray(p.rawLines) ? p.rawLines.slice(0, 300) : [],
        warnings: Array.isArray(p.warnings) ? p.warnings.slice(0, 20) : [],
        scannedBy: str(p.scannedBy) || "HP Gudang",
        at: now(),
      };
      s.ocrQueue.unshift(item);
      if (s.ocrQueue.length > 100) s.ocrQueue = s.ocrQueue.slice(0, 100);
      break;
    }
    case "deleteOcrQueue": {
      if (!Array.isArray(s.ocrQueue)) s.ocrQueue = [];
      const targetId = str(p.id);
      s.ocrQueue = s.ocrQueue.filter((q) => q.id !== targetId);
      break;
    }
    case "syncMasters": {
      const replaceMode = !!p.replace;
      for (const [key, rows] of Object.entries(p)) {
        if (
          !["machines", "operators", "materials"].includes(key) ||
          !Array.isArray(rows)
        )
          continue;
        if (key === "operators" && replaceMode && rows.length > 0) {
          const valid = rows.filter((raw) => raw && raw.id && raw.name);
          if (valid.length > 0) {
            const nextIds = new Set(valid.map((v) => v.id));
            const inUse = s.operators.filter(
              (old) =>
                !nextIds.has(old.id) &&
                s.jobs.some((j) => j.operatorId === old.id),
            );
            s.operators = [...valid, ...inUse];
            continue;
          }
        }
        rows.forEach((raw) => {
          if (key === "materials") {
            if (!str(raw.sku) || !str(raw.name) || !str(raw.unit)) return;
            if (s.materials.some((m) => m.sku === raw.sku)) return;
            s.materials.push({
              id: id(),
              sku: str(raw.sku),
              name: str(raw.name),
              unit: str(raw.unit),
              supplier: str(raw.supplier),
              email: str(raw.email),
              stockKnown: false,
              sample: false,
            });
          } else {
            if (!raw.id || !raw.name) return;
            const old = s[key].find((v) => v.id === raw.id);
            if (old) Object.assign(old, raw);
            else s[key].push(raw);
          }
        });
      }
      break;
    }
    default:
      throw Error("Perintah tidak dikenal");
  }
}
const A3_JOB_RE =
  /\b(a3|digital\s*offset|hp\s*indigo|indigo|konica|fuji|xerox|ricoh|docu|print\s*a3)\b/i;
function routeA3JobsToCikokol(s) {
  let changed = false;
  const isCikokol = (b) => String(b || "").trim().toLowerCase() === "cikokol";
  for (const m of s.machines || []) {
    if (A3_JOB_RE.test(`${m.name || ""} ${m.category || ""}`) && !isCikokol(m.branch)) {
      m.branch = "Cikokol";
      changed = true;
    }
  }
  const cikokolMachines = (s.machines || []).filter(
    (m) => m.status !== "inactive" && isCikokol(m.branch),
  );
  const a3Machine =
    cikokolMachines.find((m) =>
      A3_JOB_RE.test(`${m.name || ""} ${m.category || ""}`),
    ) || cikokolMachines[0];
  const cikokolOperators = (s.operators || []).filter(
    (o) => o.status !== "inactive" && isCikokol(o.branch),
  );
  const a3Operator =
    cikokolOperators.find(
      (o) => a3Machine && Array.isArray(o.machines) && o.machines.includes(a3Machine.name),
    ) || cikokolOperators[0];

  const movedIds = [];
  for (const j of s.jobs || []) {
    if (j.status === "cancelled") continue;
    const ord = (s.orders || []).find((o) => o.id === j.orderId);
    const ln = ord?.lines?.find((l) => l.id === j.lineId);
    const curM = (s.machines || []).find((m) => m.id === j.machineId);
    const hay = [ln?.machineRaw, ln?.name, curM?.category, curM?.name]
      .filter(Boolean)
      .join(" ");
    if (!A3_JOB_RE.test(hay)) continue;
    if (j.branch !== "Cikokol") {
      j.branch = "Cikokol";
      changed = true;
    }
    if (ln && ln.branch !== "Cikokol") {
      ln.branch = "Cikokol";
      changed = true;
    }
    if (a3Machine && j.machineId && !isCikokol(curM?.branch)) {
      j.machineId = a3Machine.id;
      changed = true;
      movedIds.push(j.id);
    }
    if (a3Operator && j.machineId) {
      const curOp = (s.operators || []).find((o) => o.id === j.operatorId);
      if (!curOp || !isCikokol(curOp.branch)) {
        j.operatorId = a3Operator.id;
        changed = true;
      }
    }
  }
  // Resolve exact-time collisions for jobs newly moved onto the Cikokol A3 machine
  if (a3Machine && movedIds.length) {
    const onMachine = (s.jobs || [])
      .filter(
        (j) =>
          j.machineId === a3Machine.id &&
          j.start &&
          j.status !== "cancelled" &&
          j.status !== "done",
      )
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    const placedIntervals = [];
    for (const j of onMachine) {
      let startMs = Date.parse(j.start);
      if (!Number.isFinite(startMs)) continue;
      const durMs = Math.max(1, Number(j.minutes || 60)) * 60000;
      if (movedIds.includes(j.id)) {
        let bumped = true;
        while (bumped) {
          bumped = false;
          for (const iv of placedIntervals) {
            if (startMs < iv.end && startMs + durMs > iv.start) {
              startMs = iv.end;
              bumped = true;
              break;
            }
          }
        }
        const nextIso = new Date(startMs).toISOString();
        if (nextIso !== j.start) {
          j.start = nextIso;
          changed = true;
        }
      }
      placedIntervals.push({ start: startMs, end: startMs + durMs });
    }
  }
  return changed;
}
function ensureAllMaterialsReadyStock(s) {
  let changed = false;
  const mats = Array.isArray(s.materials) ? s.materials : [];
  if (!mats.length) return false;
  const demandById = new Map();
  for (const j of s.jobs || []) {
    if (j.status === "cancelled" || j.status === "done" || j.issued) continue;
    for (const b of requirements(s, j) || []) {
      demandById.set(
        b.materialId,
        round((demandById.get(b.materialId) || 0) + (Number(b.qty) || 0)),
      );
    }
  }
  for (const m of mats) {
    if (!m.stockKnown) {
      m.stockKnown = true;
      changed = true;
    }
    const onHand = stock(s, m.id);
    const minStock = Number(m.minStock) || 0;
    const need = demandById.get(m.id) || 0;
    const minTarget = Math.max(10000, minStock * 10);
    const requiredFloor = Math.max(1000, need + minStock + 1000);
    if (onHand < requiredFloor) {
      const addQty = round(Math.max(minTarget, requiredFloor + 5000) - onHand);
      if (addQty > 0) {
        movement(s, m.id, addQty, "opening", "READY-STOCK-INIT");
        changed = true;
      }
    }
  }
  return changed;
}

function createStore(filename, { readyStockAll = false } = {}) {
  if (filename !== ":memory:")
    fs.mkdirSync(path.dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(
    "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)",
  );
  if (!db.prepare("SELECT id FROM workspace WHERE id=1").get())
    db.prepare("INSERT INTO workspace VALUES (1,?)").run(
      JSON.stringify(fresh()),
    );
  const read = () => {
    const parsed = JSON.parse(
      db.prepare("SELECT data FROM workspace WHERE id=1").get().data,
    );
    if (!Array.isArray(parsed.ocrQueue)) parsed.ocrQueue = [];
    return parsed;
  };
  // Migrate any existing A3 jobs/machines to Branch Cikokol (and optionally ensure ready stock) on store open
  {
    const initState = read();
    let migrated = routeA3JobsToCikokol(initState);
    if (readyStockAll && ensureAllMaterialsReadyStock(initState)) {
      migrated = true;
    }
    if (migrated) {
      initState.version = (Number(initState.version) || 0) + 1;
      db.prepare("UPDATE workspace SET data=? WHERE id=1").run(
        JSON.stringify(initState),
      );
    }
  }
function normalizeWpp(raw) {
  const s = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return s.startsWith("WPP") && s.length >= 6 ? s : "";
}

function parseLineAreaM2(line) {
  const qty = Number(line?.qty) || 0;
  const unit = String(line?.unit || "").toLowerCase().trim();
  if (/^m2|m²|meter/.test(unit)) return qty;
  const sizeStr = String(line?.size || "").replace(/,/g, ".");
  const m = sizeStr.match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)/i);
  if (!m) return 0;
  let w = parseFloat(m[1]);
  let h = parseFloat(m[2]);
  if (!Number.isFinite(w) || !Number.isFinite(h)) return 0;
  if (/cm/i.test(sizeStr) || (w > 25 && h > 25)) {
    w = w / 100;
    h = h / 100;
  }
  return w * h * Math.max(1, qty);
}

const PPIC_RULES = [
  {
    id: "fabric_backlite",
    label: "Fabric Backlite / Backlite Textile",
    unit: "m2",
    threshold: 50,
    test: (t) => /(fabric\s*backli|backli\w*\s*textile|textile\s*backli|kain\s*backli|satin\s*backli)/i.test(t),
  },
  {
    id: "flexy_frontlite",
    label: "Flexy Frontlite",
    unit: "m2",
    threshold: 300,
    test: (t) => /(flex[yi]\s*frontli|frontli|\bff\b\s*(china|korea|jerman|280|300|340|440)|\bff\s+\d{3}|\bfl\s*(china|korea|280|340))/i.test(t),
  },
  {
    id: "flexy_backlite",
    label: "Flexy Backlite",
    unit: "m2",
    threshold: 500,
    test: (t) => /(flex[yi]\s*backli|\bbackli)/i.test(t) && !/(fabric|textile|kain|satin)/i.test(t),
  },
  {
    id: "acrylic",
    label: "Acrylic",
    unit: "m2",
    threshold: 3,
    test: (t) => /(acrylic|akrilik)/i.test(t),
  },
  {
    id: "wpb_pvc_impraboard",
    label: "WPB / Impraboard / PVC",
    unit: "m2",
    threshold: 5,
    test: (t) => /(\bwpb\b|white\s*paper\s*board|impraboard|infraboard|\bpvc\b|foam\s*board|polyfoam|polycarbonate|\bacp\b)/i.test(t),
  },
  {
    id: "evendesk",
    label: "Evendesk",
    unit: "pcs",
    threshold: 10,
    test: (t) => /(even\s*desk|event\s*desk|eventdesk|evendesk|booth\s*portable|meja\s*promosi)/i.test(t),
  },
  {
    id: "rollup_xbanner",
    label: "Roll up Banner & X Banner",
    unit: "pcs",
    threshold: 50,
    test: (t) => /(roll\s*up|rollup|x[\s-]*banner|y[\s-]*banner)/i.test(t),
  },
  {
    id: "duratrans_photopaper",
    label: "Duratrans / Photopaper",
    unit: "m2",
    threshold: 100,
    test: (t) => /(duratrans|photo\s*paper|photopaper|luster)/i.test(t),
  },
  {
    id: "albatros",
    label: "Albatros",
    unit: "m2",
    threshold: 100,
    test: (t) => /(albatros)/i.test(t),
  },
  {
    id: "stiker",
    label: "Stiker",
    unit: "m2",
    threshold: 75,
    test: (t) => /(stiker|sticker|vinyl|vynil|ritrama|oracal|graftac|chromo|cromo|quantac|one\s*way)/i.test(t),
  },
];

const PPIC_AUTO_ASSIGN_MS = 2 * 60 * 60 * 1000;

function evaluatePpicOrder(o, orderJobs = []) {
  const matchedRules = [];
  const totalsByRule = new Map();
  for (const l of o.lines || []) {
    const txt = `${l.name || ""} ${l.materialRaw || ""} ${l.finishing || ""}`;
    const areaM2 = parseLineAreaM2(l);
    const qty = Number(l.qty) || 0;
    for (const rule of PPIC_RULES) {
      if (!rule.test(txt)) continue;
      const val = rule.unit === "pcs" ? qty : areaM2;
      totalsByRule.set(rule.id, (totalsByRule.get(rule.id) || 0) + val);
      break;
    }
  }
  for (const rule of PPIC_RULES) {
    const total = totalsByRule.get(rule.id) || 0;
    if (total > rule.threshold) {
      matchedRules.push({
        id: rule.id,
        label: rule.label,
        unit: rule.unit,
        threshold: rule.threshold,
        value: Number(total.toFixed(2)),
      });
    }
  }
  const requiresPpic = matchedRules.length > 0;
  const enteredAt = o.ppicEnteredAt || o.at || o.date || "";
  const enteredMs = enteredAt ? Date.parse(enteredAt) : 0;
  const ageMs = enteredMs && Number.isFinite(enteredMs) ? Math.max(0, Date.now() - enteredMs) : 0;
  const hasUnassignedQueue = orderJobs.some((j) => j.status === "queue" && !j.branchAssignedAt && !j.machineId);
  const isOverdue2h = requiresPpic && hasUnassignedQueue && ageMs >= PPIC_AUTO_ASSIGN_MS;
  const autoAssigned = Boolean(o.ppicAutoAssignedAt) || isOverdue2h;
  return {
    requiresPpic,
    matchedRules,
    enteredAt,
    ageMs,
    isOverdue2h,
    autoAssigned,
    autoAssignedAt: o.ppicAutoAssignedAt || (isOverdue2h && enteredMs ? new Date(enteredMs + PPIC_AUTO_ASSIGN_MS).toISOString() : ""),
    routeTarget: !requiresPpic || autoAssigned ? "scheduling" : "ppic",
  };
}

function buildWppOutboundSummary(s) {
  const map = {};
  for (const o of s.orders || []) {
    const key = normalizeWpp(o.invoice);
    if (!key) continue;
    const oJobs = (s.jobs || []).filter((j) => j.orderId === o.id && j.status !== "cancelled");
    if (!map[key]) {
      map[key] = {
        wppKey: key,
        invoice: o.invoice || "",
        spkNumbers: [],
        orderIds: [],
        totalJobs: 0,
        qcPassedJobs: 0,
        outboundJobs: 0,
        lastOutboundAt: "",
        status: "pending",
      };
    }
    const entry = map[key];
    if (o.number && !entry.spkNumbers.includes(o.number)) entry.spkNumbers.push(o.number);
    if (o.id && !entry.orderIds.includes(o.id)) entry.orderIds.push(o.id);
    for (const j of oJobs) {
      entry.totalJobs++;
      if (j.qc?.status === "passed" || (j.qc?.scannedAt && j.qc?.photoDataUrl)) entry.qcPassedJobs++;
      if (j.checker?.outboundAt) {
        entry.outboundJobs++;
        if (String(j.checker.outboundAt) > entry.lastOutboundAt) {
          entry.lastOutboundAt = String(j.checker.outboundAt);
        }
      }
    }
  }
  for (const entry of Object.values(map)) {
    entry.status =
      entry.totalJobs > 0 && entry.outboundJobs === entry.totalJobs
        ? "ready"
        : entry.outboundJobs > 0
          ? "partial"
          : "pending";
  }
  return map;
}

  return {
    read,
    view() {
      const s = read();
      const enrichedOrders = (s.orders || []).map((o) => {
        const oJobs = (s.jobs || []).filter((j) => j.orderId === o.id && j.status !== "cancelled");
        return {
          ...o,
          wppKey: normalizeWpp(o.invoice),
          ppic: evaluatePpicOrder(o, oJobs),
        };
      });
      return {
        ...s,
        orders: enrichedOrders,
        linkedSjs: Array.isArray(s.linkedSjs) ? s.linkedSjs : [],
        wppOutboundSummary: buildWppOutboundSummary(s),
        machineTransferRequests: Array.isArray(s.machineTransferRequests)
          ? s.machineTransferRequests
          : [],
        wasteRules:
          Array.isArray(s.wasteRules) && s.wasteRules.length
            ? s.wasteRules
            : DEFAULT_WASTE_RULES,
        inventory: shortage(s),
        jobs: s.jobs.map((j) => ({ ...j, readiness: readiness(s, j) })),
      };
    },
    command(action, p = {}, version) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const s = read();
        if (version !== s.version) {
          const e = Error(
            "Data berubah dari tab/perangkat lain. Data dimuat ulang; ulangi tindakan.",
          );
          e.status = 409;
          throw e;
        }
        execute(s, action, p);
        if (
          [
            "import",
            "schedule",
            "bulkAssign",
            "setJobMachine",
            "recordPrintResult",
            "progress",
            "start",
            "syncMasters",
          ].includes(action)
        ) {
          routeA3JobsToCikokol(s);
        }
        if (readyStockAll) {
          ensureAllMaterialsReadyStock(s);
        }
        s.version++;
        s.audit.push({
          id: id(),
          at: now(),
          action,
          reference: p.id || p.jobId || p.requestId || p.materialId || "",
          detail:
            action === "progress"
              ? `Qty ${p.qty}`
              : action === "recordPrintResult"
                ? `Cetak ${p.printedQty}${p.excessType ? ` (${p.excessType}: ${p.excessNote || ""})` : ""}`
                : action === "checkerUpdate"
                  ? `Packing selesai · Siap dikirim (${p.koli || 1} koli)`
                  : action === "requestMachineTransfer"
                  ? `Ajukan pindah mesin: ${p.reason || ""}`
                  : action === "decideMachineTransfer"
                    ? `${p.decision}${p.decisionNote ? ": " + p.decisionNote : ""}`
                    : action === "cancelJob"
                      ? p.reason
                      : "",
        });
        db.prepare("UPDATE workspace SET data=? WHERE id=1").run(
          JSON.stringify(s),
        );
        db.exec("COMMIT");
        return this.view();
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    upsertImport(documents = []) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const s = read();
        const imported = [];
        const updated = [];
        const skipped = [];
        const warnings = [];
        for (const doc of documents) {
          const res = upsertOrder(s, doc, false);
          if (res.status === "imported") imported.push(res.number);
          else if (res.status === "updated") updated.push(res.number);
          else skipped.push(res.number);
          if (Array.isArray(res.warnings) && res.warnings.length) {
            warnings.push(...res.warnings);
          }
        }
        if (imported.length || updated.length) {
          routeA3JobsToCikokol(s);
          s.version++;
          const detailParts = [];
          if (imported.length) detailParts.push(`Baru: ${imported.join(", ")}`);
          if (updated.length) detailParts.push(`Update: ${updated.join(", ")}`);
          s.audit.push({
            id: id(),
            at: now(),
            action: "autoImport",
            reference: [...imported, ...updated][0] || "",
            detail: detailParts.join(" | "),
          });
          db.prepare("UPDATE workspace SET data=? WHERE id=1").run(
            JSON.stringify(s),
          );
        }
        db.exec("COMMIT");
        return { imported, updated, skipped, warnings, version: s.version };
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    close() {
      db.close();
    },
  };
}
module.exports = {
  createStore,
  requirements,
  readiness,
  shortage,
  stock,
  reserved,
};
