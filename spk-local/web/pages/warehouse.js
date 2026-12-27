const WH_EYD_ACRONYMS = new Set(["PT","CV","UD","PVC","UV","DTF","LED","HVS","PP","PE","PET","OPP","BOPP","ACP","MDF","ABS","SKU","PO","SPK","QC","GSM","CMYK","LFP","POSM","NCR","A0","A1","A2","A3","A4","A5","B2","F4"]);
const WH_EYD_LOWER = new Set(["mm","cm","m","m2","m²","gr","g","kg","ml","l","pcs","roll","lembar","lbr","box","pack","set","btl","botol","galon","x","dan","di","ke","dari"]);
function formatEydName(raw) {
  const str = String(raw || "").trim();
  if (!str) return "—";
  const letters = str.replace(/[^A-Za-z]/g, "");
  if (letters.length < 3 || letters !== letters.toUpperCase()) return str;
  return str.split(/\s+/).map((tok, idx) => {
    const clean = tok.replace(/^[^A-Za-z0-9²]+|[^A-Za-z0-9²]+$/g, "");
    if (!clean) return tok;
    const upper = clean.toUpperCase();
    const lower = clean.toLowerCase();
    if (WH_EYD_ACRONYMS.has(upper)) return tok.replace(clean, upper);
    if (WH_EYD_LOWER.has(lower) && idx > 0) return tok.replace(clean, lower);
    return tok.replace(clean, clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase());
  }).join(" ");
}
/* Existing Wtrack sidebar routes: material stock plus Warehouse movement pages. */
window.SPKLocalPages = window.SPKLocalPages || {};
function SPKSuccessButton({
  label = "Terima",
  onConfirm,
  disabled,
}) {
  const [busyLocal, setBusyLocal] = useState(false);
  async function handleClick() {
    if (disabled || busyLocal) return;
    setBusyLocal(true);
    try {
      await onConfirm();
    } finally {
      setBusyLocal(false);
    }
  }
  return h(
    "button",
    {
      type: "button",
      className: "primary",
      disabled: disabled || busyLocal,
      onClick: handleClick,
      style: {
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        height: 30,
        padding: "0 11px",
        borderRadius: 7,
        fontSize: 12,
        whiteSpace: "nowrap",
      },
      title: label,
    },
    svgIcon("check", 15),
    h("span", null, busyLocal ? "Memproses…" : label),
  );
}
window.SPKSuccessButton = SPKSuccessButton;
function whSortIcon(active, dir) {
  const upColor = active && dir === "asc" ? "#CC6100" : "#98A2B3";
  const downColor = active && dir === "desc" ? "#CC6100" : "#98A2B3";
  return h(
    "svg",
    {
      width: 12,
      height: 12,
      viewBox: "0 0 12 12",
      fill: "none",
      style: { marginLeft: 4, verticalAlign: "middle", flexShrink: 0 },
    },
    h("path", { d: "M6 1.5L9 4.75H3L6 1.5Z", fill: upColor }),
    h("path", { d: "M6 10.5L3 7.25H9L6 10.5Z", fill: downColor }),
  );
}
for (const mode of ["warehouse", "inbound", "outbound", "opname", "realtime"])
  window.SPKLocalPages[mode] = (ctx) =>
    h(WarehousePage, { ctx, mode, key: mode });
function WarehousePage({ ctx, mode }) {
  const { s, query, setQuery, setModal, cmd, busy, syncMasters, nav } = ctx;
  const [materialId, setMaterialId] = useState(""),
    [qty, setQty] = useState(""),
    [reference, setReference] = useState(""),
    [orderId, setOrderId] = useState(""),
    [reasonCode, setReasonCode] = useState(""),
    [stockCat, setStockCat] = useState("all"),
    [openBreakdown, setOpenBreakdown] = useState(""),
    [showManualInbound, setShowManualInbound] = useState(false),
    [showOcrInbound, setShowOcrInbound] = useState(false),
    [activeOcrQueueItem, setActiveOcrQueueItem] = useState(null),
    [histSearch, setHistSearch] = useState(""),
    [histFrom, setHistFrom] = useState(""),
    [histTo, setHistTo] = useState(""),
    [histSortBy, setHistSortBy] = useState("at"),
    [histSortDir, setHistSortDir] = useState("desc");
  const transaction = ["inbound", "outbound", "opname"].includes(mode),
    stock = s.inventory.find((m) => m.id === materialId);
  const types = {
    inbound: ["inbound", "receipt", "return", "opening"],
    outbound: ["outbound", "issue"],
    opname: ["stocktake", "adjust"],
  };
  const names = {
    inbound: "Inbound",
    outbound: "Outbound",
    opname: "Stok Opname",
  };
  const alertRows = s.inventory.filter((m) => m.lowStock || m.shortage > 0);
  const needPoCount = s.inventory.filter((m) => m.shortage > 0).length;
  const heldRows = s.inventory.filter((m) => Number(m.supplierHeld) > 0);
  const rollRows = s.inventory.filter(
    (m) => Number(m.rollAreaM2) > 0 || String(m.unit || "").toLowerCase() === "roll",
  );
  const nonRollRows = s.inventory.filter(
    (m) => !(Number(m.rollAreaM2) > 0 || String(m.unit || "").toLowerCase() === "roll"),
  );
  const rows = s.inventory.filter((m) => {
    const isRoll =
      Number(m.rollAreaM2) > 0 || String(m.unit || "").toLowerCase() === "roll";
    if (stockCat === "roll" && !isRoll) return false;
    if (stockCat === "non_roll" && isRoll) return false;
    if (stockCat === "supplier_held" && !(Number(m.supplierHeld) > 0)) return false;
    if (stockCat === "alert" && !(m.lowStock || m.shortage > 0)) return false;
    return (m.sku + " " + m.name + " " + m.supplier)
      .toLowerCase()
      .includes(query.toLowerCase());
  });
  function openCallOffForMaterial(mat) {
    const po = s.pos.find(
      (p) =>
        p.holdAtSupplier &&
        ["ordered", "partial"].includes(p.status) &&
        p.lines.some((l) => l.materialId === mat.id && l.received < l.qty - 1e-6),
    );
    if (!po) {
      ctx.toast("PO Titip Supplier masih berstatus Draft. Konfirmasi dulu di Purchasing.", true);
      return;
    }
    const ln = po.lines.find((l) => l.materialId === mat.id);
    const rem = Math.max(0, Math.round((ln.qty - ln.received) * 10000) / 10000);
    setModal({
      type: "receive",
      id: po.id,
      materialId: mat.id,
      qty: rem,
    });
  }
  const movements = s.movements
    .filter((m) => !transaction || types[mode].includes(m.type))
    .slice()
    .reverse();
  // Live KPI Waste check for Outbound linked to an SPK
  const outboundKpi = (() => {
    if (mode !== "outbound" || !materialId || !orderId) return null;
    const ord = s.orders.find((o) => o.id === orderId);
    const mat = s.materials.find((m) => m.id === materialId);
    if (!ord || !mat) return null;
    const rule = window.SPKWasteHelper.matchRule(mat, s.wasteRules);
    const parseArea = (sizeStr) => {
      const m = String(sizeStr || "").toLowerCase().match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/);
      if (!m) return 0;
      const w = parseFloat(m[1].replace(",", ".")), l = parseFloat(m[2].replace(",", "."));
      const factor = /\bmm\b/.test(String(sizeStr).toLowerCase()) ? 1e-6 : /\bcm\b/.test(String(sizeStr).toLowerCase()) ? 1e-4 : 1;
      return w > 0 && l > 0 ? Math.round(w * l * factor * 10000) / 10000 : 0;
    };
    let stdQty = 0;
    (ord.lines || []).forEach((ln) => {
      const p = s.products.find((pr) => pr.id === ln.productId);
      const uArea = parseArea(ln.size);
      const b = (p?.bom || []).find((x) => x.materialId === materialId);
      if (b) {
        const mult = b.scaleByArea && uArea > 0 ? uArea : 1;
        stdQty += b.perUnit * mult * (Number(ln.qty) || 0);
      }
    });
    stdQty = Math.round(stdQty * 10000) / 10000;
    const spkJobIds = new Set(s.jobs.filter((j) => j.orderId === orderId).map((j) => j.id));
    let usedSoFar = 0;
    s.movements.forEach((mv) => {
      if (mv.materialId !== materialId) return;
      const matchSpk =
        mv.orderId === orderId ||
        (mv.type === "issue" && spkJobIds.has(mv.reference)) ||
        (mv.reference && mv.reference.includes(ord.number));
      if (!matchSpk) return;
      if (mv.type === "issue" || mv.type === "outbound") usedSoFar += Math.abs(mv.qty);
      if (mv.type === "return") usedSoFar -= Math.abs(mv.qty);
    });
    usedSoFar = Math.max(0, Math.round(usedSoFar * 10000) / 10000);
    const addQty = Math.max(0, Number(qty) || 0);
    const projected = Math.round((usedSoFar + addQty) * 10000) / 10000;
    const wastePct =
      stdQty > 0
        ? Math.round(((projected - stdQty) / stdQty) * 1000) / 10
        : projected > 0
          ? 100
          : 0;
    const status = window.SPKWasteHelper.evalStatus(wastePct, rule);
    const needReason = projected > stdQty && wastePct > (Number(rule.warnPct) || 0);
    return { ord, mat, rule, stdQty, usedSoFar, projected, wastePct, status, needReason };
  })();
  async function submit() {
    if (outboundKpi?.needReason && !reasonCode) {
      ctx.toast("Pemakaian melebihi batas toleransi waste. Pilih Kode Penyebab Miss terlebih dahulu.", true);
      return false;
    }
    const refText =
      reference ||
      (outboundKpi ? `${outboundKpi.ord.number}${reasonCode ? " · " + reasonCode : ""}` : "");
    const ok = await cmd(
      "inventoryMove",
      {
        materialId,
        qty,
        type: mode,
        reference: refText,
        ...(mode === "outbound" && orderId ? { orderId } : {}),
        ...(mode === "outbound" && reasonCode ? { reasonCode } : {}),
      },
      `${names[mode]} berhasil dicatat. Stok realtime diperbarui.`,
    );
    if (ok) {
      setQty("");
      setReference("");
      setReasonCode("");
    }
    return ok;
  }
  const pendingPoLines =
    mode === "inbound"
      ? s.pos
          .filter((po) => ["ordered", "partial"].includes(po.status))
          .flatMap((po) =>
            po.lines
              .filter((l) => l.received < l.qty - 1e-6)
              .map((l) => ({
                po,
                line: l,
                mat: s.materials.find((m) => m.id === l.materialId),
                remaining: Math.max(
                  0,
                  Math.round((l.qty - l.received) * 10000) / 10000,
                ),
              })),
          )
      : [];
  const pendingOcrQueue =
    mode === "inbound"
      ? (s.ocrQueue || []).filter((q) => q.status === "pending")
      : [];
  return h(
    React.Fragment,
    null,
    mode === "inbound" &&
      showOcrInbound &&
      window.SPKOcrInboundModal &&
      h(window.SPKOcrInboundModal, {
        key: activeOcrQueueItem?.id || "new",
        ctx,
        initialScan: activeOcrQueueItem,
        onClose: () => {
          setShowOcrInbound(false);
          setActiveOcrQueueItem(null);
        },
      }),
    mode === "inbound" &&
      pendingOcrQueue.length > 0 &&
      panel(
        `Antrean Scan SJ (${pendingOcrQueue.length})`,
        table(
          ["Foto", "No. SJ & Supplier", "Ref. PO", "Item", "Waktu & Pengirim", "Aksi"],
          pendingOcrQueue.map((q) =>
            h(
              "tr",
              { key: q.id },
              td(
                q.previewUrl && !String(q.filename || "").toLowerCase().endsWith(".pdf")
                  ? h("img", {
                      src: q.previewUrl,
                      alt: "SJ",
                      style: {
                        width: 48,
                        height: 36,
                        objectFit: "cover",
                        borderRadius: 4,
                        border: "1px solid #E2E8F0",
                      },
                    })
                  : badge("PDF", "ordered"),
              ),
              td(
                h("div", { className: "mono" }, q.docNumber || "—"),
                h("div", { className: "muted" }, q.supplierName || "Supplier tidak terbaca"),
              ),
              td(q.poRef ? h("span", { className: "mono" }, q.poRef) : "—"),
              td(`${(q.items || []).length} baris`),
              td(
                h("div", null, q.scannedBy || "HP Gudang"),
                h("div", { className: "muted" }, time(q.at)),
              ),
              td(
                h(
                  "div",
                  { className: "row", style: { gap: 6, flexWrap: "nowrap" } },
                  btn(
                    "Buka & Verifikasi",
                    () => {
                      setActiveOcrQueueItem(q);
                      setShowOcrInbound(true);
                    },
                    "primary",
                  ),
                  btn(
                    "Hapus",
                    () =>
                      cmd(
                        "deleteOcrQueue",
                        { id: q.id },
                        "Antrean scan SJ dihapus.",
                      ),
                    "link",
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    mode === "inbound" &&
      panel(
        `PO Menunggu Penerimaan (${pendingPoLines.length} item)`,
        pendingPoLines.length
          ? table(
              [
                "Nomor PO",
                "Supplier",
                "Tgl Kebutuhan",
                "SKU / Bahan",
                "Dipesan",
                "Diterima",
                "Sisa",
                "Aksi",
              ],
              pendingPoLines.map(({ po, line: l, mat, remaining }) =>
                h(
                  "tr",
                  { key: po.id + ":" + l.materialId },
                  td(
                    h("span", { className: "mono" }, po.number),
                    h(
                      "div",
                      { className: "row", style: { marginTop: 2, gap: 4 } },
                      badge(statusName[po.status] || po.status, po.status),
                      po.holdAtSupplier && badge("Titip Supplier", "unknown"),
                    ),
                  ),
                  td(po.supplier),
                  td(po.deliveryDate || "—"),
                  td(
                    h("span", { className: "mono" }, mat?.sku || "—"),
                    h("div", null, mat?.name || "—"),
                  ),
                  td(fmt(l.qty), " ", mat?.unit),
                  td(fmt(l.received), " ", mat?.unit),
                  td(badge(`${fmt(remaining)} ${mat?.unit || ""}`, "scheduled")),
                  td(
                    h(
                      "div",
                      { className: "row", style: { gap: 6, flexWrap: "nowrap" } },
                      h(SPKSuccessButton, {
                        label: "Terima",
                        disabled: busy,
                        onConfirm: async () =>
                          cmd(
                            "receive",
                            {
                              id: po.id,
                              materialId: l.materialId,
                              qty: remaining,
                            },
                            `${mat?.name || "Bahan"} (${fmt(remaining)} ${mat?.unit || ""}) diterima. Stok gudang bertambah.`,
                          ),
                      }),
                      btn(
                        "Parsial",
                        () =>
                          setModal({
                            type: "receive",
                            id: po.id,
                            materialId: l.materialId,
                            qty: remaining,
                          }),
                        "link",
                      ),
                    ),
                  ),
                ),
              ),
            )
          : h(
              "p",
              { className: "pad muted" },
              "Belum ada PO menunggu penerimaan. Konfirmasi PO di Purchasing terlebih dahulu.",
            ),
        h(
          "div",
          { className: "row", style: { gap: 8 } },
          window.SPKOcrInboundModal &&
            btn(
              showOcrInbound
                ? "Tutup Scan SJ"
                : "Scan SJ Supplier (OCR)",
              () => setShowOcrInbound((v) => !v),
              showOcrInbound ? "" : "primary",
            ),
          btn(
            showManualInbound
              ? "Tutup Inbound Manual"
              : "+ Inbound Manual (Non-PO)",
            () => setShowManualInbound((v) => !v),
          ),
        ),
      ),
    transaction &&
      (mode !== "inbound" || showManualInbound) &&
      panel(
        mode === "inbound" ? "Catat Inbound Manual (Non-PO)" : "Catat " + names[mode],
        h(
          "div",
          { className: "pad" },
          h(
            "div",
            { className: "grid3" },
            field(
              "SKU / nama bahan",
              select(
                materialId,
                setMaterialId,
                s.materials.map((m) => ({
                  id: m.id,
                  name: m.sku + " · " + m.name + " (" + m.unit + ")",
                })),
              ),
            ),
            field(
              mode === "opname" ? "Hasil hitung fisik" : "Qty " + names[mode],
              input(qty, setQty, "number", {
                min: mode === "opname" ? 0 : 0.000001,
                step: "any",
              }),
            ),
            field("Nomor referensi / alasan", input(reference, setReference)),
          ),
          mode === "outbound" &&
            h(
              "div",
              { className: "grid2", style: { marginTop: 10 } },
              field(
                "Nomor SPK (untuk kontrol KPI pemakaian bahan)",
                select(
                  orderId,
                  (v) => {
                    setOrderId(v);
                    if (v && !reference) {
                      const o = s.orders.find((x) => x.id === v);
                      if (o) setReference(o.number);
                    }
                  },
                  s.orders.map((o) => ({
                    id: o.id,
                    name: `${o.number} · ${o.customer || "—"}`,
                  })),
                  "Opsional / Non-SPK",
                ),
              ),
              outboundKpi?.needReason &&
                field(
                  "Kode Penyebab Miss (Wajib karena melebihi batas waste) *",
                  select(
                    reasonCode,
                    setReasonCode,
                    window.SPKWasteHelper.REASON_CODES,
                    "Pilih penyebab kelebihan bahan…",
                  ),
                ),
            ),
          outboundKpi &&
            h(
              "div",
              {
                style: {
                  marginTop: 10,
                  padding: "10px 12px",
                  borderRadius: 8,
                  border:
                    outboundKpi.status.level === "alert"
                      ? "1px solid #FECDCA"
                      : outboundKpi.status.level === "warn"
                        ? "1px solid #FEDF89"
                        : "1px solid #ABEFC6",
                  background:
                    outboundKpi.status.level === "alert"
                      ? "#FEF3F2"
                      : outboundKpi.status.level === "warn"
                        ? "#FFFAEB"
                        : "#ECFDF3",
                  fontSize: 12.5,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 8,
                },
              },
              h(
                "div",
                null,
                h("strong", null, `Kontrol KPI · ${outboundKpi.rule.name}: `),
                `Standar SPK ${fmt(outboundKpi.stdQty)} ${outboundKpi.mat.unit} · Sudah keluar ${fmt(outboundKpi.usedSoFar)} · Proyeksi ${fmt(outboundKpi.projected)} ${outboundKpi.mat.unit} (Selisih `,
                h("strong", null, `${outboundKpi.wastePct > 0 ? "+" : ""}${outboundKpi.wastePct}%`),
                ` · batas normal ≤${outboundKpi.rule.warnPct}%, alert >${outboundKpi.rule.alertPct}%)`,
              ),
              badge(outboundKpi.status.label, outboundKpi.status.badge),
            ),
          h("div", { className: "spacer" }),
          h(
            "div",
            { className: "row between" },
            h(
              "span",
              { className: "muted" },
              stock
                ? `Saldo: ${stock.stockKnown ? fmt(stock.onHand) : "belum diketahui"} ${stock.unit} · Reservasi: ${fmt(stock.reserved)} · Tersedia: ${stock.stockKnown ? fmt(stock.onHand - stock.reserved) : "—"}`
                : "Pilih bahan Warehouse",
            ),
            h(window.SPKSaveButton, {
              label: "Simpan " + names[mode],
              doneLabel: "Tersimpan!",
              disabled:
                busy ||
                !materialId ||
                qty === "" ||
                !reference ||
                (outboundKpi?.needReason && !reasonCode),
              onSave: submit,
            }),
          ),
          h(
            "p",
            { className: "muted" },
            mode === "opname"
              ? "Saldo disesuaikan ke hasil hitung fisik; selisih dicatat sebagai mutasi stok opname."
              : mode === "outbound"
                ? "Stok keluar tidak boleh melebihi saldo yang tersedia setelah reservasi produksi."
                : "Penerimaan pembelian dapat dicatat dari Purchasing agar terhubung ke PO. Inbound ini untuk penerimaan manual.",
          ),
        ),
      ),
    !transaction &&
      (() => {
        const groupCounts = (list, fn) => {
          const map = new Map();
          list.forEach((item) => {
            const k = fn(item) || "Lainnya";
            map.set(k, (map.get(k) || 0) + 1);
          });
          const total = list.length || 1;
          return [...map.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([label, count]) => ({
              label,
              count,
              pct: Math.round((count / total) * 100),
            }));
        };
        const matGroup = (m) => {
          const n = String(m.name || "").toUpperCase();
          if (/FLEXY|FLEXI|FRONTLITE|BACKLITE|FF\s/.test(n)) return "Flexy / Banner Roll";
          if (/STIKER|STICKER|VINYL|ONEWAY|ORACAL|RITRAMA/.test(n)) return "Stiker / Vinyl";
          if (/DURATRAN|PHOTOPAPER|ALBATROS|LUSTER|SATIN/.test(n)) return "Indoor / Satin / Duratrans";
          if (/X-?BANNER|ROLL\s*BANNER|TRIPOD|RANGKA/.test(n)) return "Display / Stand Banner";
          if (/TINTA|INK/.test(n)) return "Tinta";
          return "Lembaran / Lainnya";
        };
        const cards = [
          {
            id: "all",
            label: "Total SKU Bahan",
            value: s.inventory.length,
            sub: "Semua bahan di Warehouse",
            icon: "folder",
            bg: "#EFF8FF",
            color: "#175CD3",
            bdTitle: "Rincian Total SKU Bahan",
            bdRows: groupCounts(s.inventory, matGroup),
          },
          {
            id: "roll",
            label: "Bahan Roll Media",
            value: rollRows.length,
            sub: "Flexy, Stiker, Duratrans, Satin",
            icon: "activity",
            bg: "#FFF3E6",
            color: "#CC6100",
            bdTitle: "Rincian Ukuran Roll",
            bdRows: groupCounts(rollRows, (m) =>
              m.rollWidth > 0 && m.rollLength > 0
                ? `${fmt(m.rollWidth)}×${fmt(m.rollLength)} M`
                : "Roll Standar",
            ),
          },
          {
            id: "non_roll",
            label: "Unit / Lembaran & Tinta",
            value: nonRollRows.length,
            sub: "X-Banner, WPB, Akrilik, Tinta",
            icon: "fileText",
            bg: "#ECFDF3",
            color: "#027A48",
            bdTitle: "Rincian Unit / Lembaran",
            bdRows: groupCounts(nonRollRows, (m) => m.unit || "Lainnya"),
          },
          {
            id: "supplier_held",
            label: "Stok Titip Supplier",
            value: heldRows.length,
            sub: "Barang milik kita di gudang supplier",
            icon: "download",
            bg: "#F4F3FF",
            color: "#5925DC",
            bdTitle: "Rincian Stok Titip Supplier",
            bdRows: groupCounts(heldRows, (m) => m.supplier || "Supplier"),
          },
          {
            id: "alert",
            label: "Stok Menipis / Perlu PO",
            value: alertRows.length,
            sub:
              needPoCount > 0
                ? `${needPoCount} belum dibuatkan PO`
                : "Semua sudah masuk PO",
            icon: "alertTriangle",
            bg: "#FEF3F2",
            color: "#B42318",
            bdTitle: "Rincian Peringatan Stok",
            bdRows: groupCounts(alertRows, (m) =>
              m.shortage > 0
                ? m.shortageReason || "Perlu PO"
                : "Menunggu Kedatangan PO",
            ),
          },
        ];
        return h(
          "div",
          { className: "wp-kpi-grid" },
          cards.map((card) => {
            const isBdOpen = openBreakdown === card.id;
            return h(
              "div",
              { key: card.id, className: "wp-kpi-wrap" },
              h(
                "div",
                {
                  role: "button",
                  tabIndex: 0,
                  className:
                    "wp-kpi-card clickable" +
                    (stockCat === card.id ? " is-active" : ""),
                  onClick: () =>
                    setStockCat((prev) =>
                      prev === card.id && card.id !== "all" ? "all" : card.id,
                    ),
                },
                h(
                  "div",
                  { className: "wp-kpi-top" },
                  h(
                    "span",
                    {
                      className: "wp-kpi-icon",
                      style: { background: card.bg, color: card.color },
                    },
                    svgIcon(card.icon, 15),
                  ),
                  h("span", { className: "wp-kpi-label" }, card.label),
                  h(
                    "button",
                    {
                      type: "button",
                      className:
                        "wp-kpi-details-btn" + (isBdOpen ? " open" : ""),
                      onClick: (e) => {
                        e.stopPropagation();
                        setOpenBreakdown(isBdOpen ? "" : card.id);
                      },
                    },
                    "Details ",
                    isBdOpen ? "▴" : "▾",
                  ),
                ),
                h("div", { className: "wp-kpi-value" }, card.value),
                h("div", { className: "wp-kpi-sub" }, card.sub),
              ),
              isBdOpen &&
                h(
                  "div",
                  { className: "wp-kpi-breakdown" },
                  h(
                    "div",
                    { className: "wp-kpi-bd-head" },
                    h("span", { className: "wp-kpi-bd-title" }, card.bdTitle),
                    h(
                      "button",
                      {
                        type: "button",
                        className: "wp-kpi-bd-close",
                        onClick: () => setOpenBreakdown(""),
                        "aria-label": "Tutup breakdown",
                      },
                      "×",
                    ),
                  ),
                  card.bdRows.length
                    ? card.bdRows.map((br) =>
                        h(
                          "div",
                          { key: br.label, className: "wp-kpi-bd-row" },
                          h(
                            "div",
                            { className: "wp-kpi-bd-meta" },
                            h("span", { className: "wp-kpi-bd-name" }, br.label),
                            h(
                              "span",
                              { className: "wp-kpi-bd-nums" },
                              h("strong", null, br.count),
                              h("span", null, `${br.pct}%`),
                            ),
                          ),
                          h(
                            "div",
                            { className: "wp-kpi-bd-track" },
                            h("div", {
                              className: "wp-kpi-bd-bar",
                              style: { width: `${Math.max(4, br.pct)}%` },
                            }),
                          ),
                        ),
                      )
                    : h("div", { className: "muted", style: { fontSize: 12 } }, "Tidak ada data."),
                ),
            );
          }),
        );
      })(),
    !transaction &&
      alertRows.length > 0 &&
      h(
        "div",
        {
          className: "panel",
          style: {
            borderLeft: "4px solid #E8832A",
            background: "#FFFBF5",
            marginBottom: 14,
          },
        },
        h(
          "div",
          {
            className: "pad row between",
            style: { flexWrap: "wrap", gap: 12 },
          },
          h(
            "div",
            null,
            h(
              "div",
              { style: { fontWeight: 700, fontSize: 13.5, color: "#9A3412" } },
              `Alert Stok Minimum & Kekurangan Bahan (${alertRows.length} bahan)`,
            ),
            h(
              "div",
              { className: "muted", style: { fontSize: 12.5, marginTop: 2 } },
              needPoCount > 0
                ? `${needPoCount} bahan belum dibuatkan PO ke supplier. Klik "Buat PO di Purchasing" untuk langsung memproses pembelian.`
                : "Semua kekurangan sudah masuk ke PO terbuka. Menunggu penerimaan barang dari supplier.",
            ),
          ),
          h(
            "div",
            { className: "row", style: { gap: 8 } },
            btn(
              stockCat === "alert"
                ? `Tampilkan semua (${s.inventory.length})`
                : `Filter alert (${alertRows.length})`,
              () => setStockCat((v) => (v === "alert" ? "all" : "alert")),
            ),
            needPoCount > 0 &&
              btn(
                `Buat PO di Purchasing (${needPoCount})`,
                () => nav("purchasing"),
                "primary",
              ),
          ),
        ),
      ),
    !transaction &&
      panel(
        mode === "warehouse" ? "Stok Bahan" : "Stok Realtime",
        h(
          React.Fragment,
          null,
          h(
            "div",
            { className: "plan-toolbar row between" },
            input(query, setQuery, "search", {
              placeholder: "Cari SKU atau nama bahan…",
            }),
            h(
              "div",
              { className: "row" },
              mode === "warehouse" &&
                btn(
                  svgIcon("plus"),
                  () =>
                    setModal({
                      type: "material",
                      sku: "",
                      name: "",
                      unit: "",
                      minStock: "",
                      supplier: "",
                      email: "",
                    }),
                  "primary icon-btn",
                  { title: "Tambah bahan", "aria-label": "Tambah bahan" },
                ),
              mode === "warehouse" &&
                btn("Buat sampel bahan", () => cmd("materialSamples"), "", {
                  disabled: busy,
                }),
              mode === "warehouse" && btn("Salin master lokal", syncMasters),
            ),
          ),
          h(
            "div",
            { className: "wh-stock-table-wrap" },
            table(
              [
                "SKU Bahan",
                "Nama Bahan",
                "Satuan",
                "Supplier",
                "Saldo Fisik",
                "Titip Supplier",
                "Tersedia",
                "Stok Min.",
                "Kebutuhan",
                "PO Terbuka",
                "Kurang",
                ...(mode === "warehouse" ? ["Aksi"] : []),
              ],
              rows.map((m) =>
                h(
                  "tr",
                  {
                    key: m.id,
                    className: m.lowStock ? "wh-row-low" : undefined,
                  },
                  td(
                    h(
                      "div",
                      { className: "wh-inline-cell" },
                      h("span", { className: "wh-sku" }, m.sku),
                      m.sample && badge("Sampel"),
                    ),
                  ),
                  td(
                    h(
                      "span",
                      { className: "wh-clip wh-name", title: formatEydName(m.name) },
                      formatEydName(m.name),
                    ),
                  ),
                  td(h("span", { className: "wh-nowrap" }, m.unit || "—")),
                  td(
                    h(
                      "button",
                      {
                        type: "button",
                        className: "wh-clip wh-sup wh-sup-btn",
                        title: `Klik untuk edit supplier (${formatEydName(m.supplier)})`,
                        onClick: () =>
                          setModal({
                            type: "material",
                            ...m,
                          }),
                      },
                      formatEydName(m.supplier),
                    ),
                  ),
                  td(
                    m.stockKnown
                      ? h(
                          "div",
                          { className: "wh-inline-cell wh-num" },
                          h("strong", null, fmt(m.onHand)),
                          m.rollAreaM2 > 0 &&
                            h(
                              "span",
                              { className: "muted wh-sub-inline" },
                              `(${fmt(Math.round((m.onHand / m.rollAreaM2) * 10) / 10)} roll)`,
                            ),
                        )
                      : badge("Belum diisi", "unknown"),
                  ),
                  td(
                    m.supplierHeld > 0
                      ? h(
                          "div",
                          { className: "wh-inline-cell" },
                          h(
                            "span",
                            { style: { fontWeight: 600, color: "#5925DC" } },
                            fmt(m.supplierHeld),
                          ),
                          btn("Tarik", () => openCallOffForMaterial(m), "sm wh-calloff-btn"),
                        )
                      : h("span", { className: "muted" }, "—"),
                  ),
                  td(
                    m.stockKnown
                      ? h(
                          "span",
                          {
                            className: "wh-num",
                            style: m.lowStock
                              ? { color: "#B42318", fontWeight: 700 }
                              : undefined,
                          },
                          fmt(m.onHand - m.reserved),
                        )
                      : "—",
                  ),
                  td(
                    m.minStock > 0
                      ? h(
                          "div",
                          { className: "wh-inline-cell wh-num" },
                          h("span", null, fmt(m.minStock)),
                          m.lowStock && badge("Menipis", "short"),
                        )
                      : h("span", { className: "muted" }, "—"),
                  ),
                  td(h("span", { className: "wh-num" }, fmt(m.need))),
                  td(h("span", { className: "wh-num" }, fmt(m.ordered))),
                  td(
                    m.shortage === null
                      ? "—"
                      : h(
                          "span",
                          { title: m.shortage > 0 && m.shortageReason ? m.shortageReason : "" },
                          badge(fmt(m.shortage), m.shortage ? "short" : "ready"),
                        ),
                  ),
                  ...(mode === "warehouse"
                    ? [
                        td(
                          btn(
                            svgIcon("edit"),
                            () => setModal({ type: "material", ...m }),
                            "icon-btn wh-edit-btn",
                            {
                              title: "Edit bahan",
                              "aria-label": "Edit " + m.name,
                            },
                          ),
                        ),
                      ]
                    : []),
                ),
              ),
            ),
          ),
          h(
            "div",
            { className: "plan-footer muted" },
            "Diperbarui otomatis · stok Warehouse dibaca oleh Production Plan dan Purchasing.",
          ),
        ),
      ),
    panel(
      transaction ? "Riwayat " + names[mode] : "Mutasi stok terbaru",
      (() => {
        const toggleHistSort = (col) => {
          if (histSortBy === col) {
            setHistSortDir((d) => (d === "asc" ? "desc" : "asc"));
          } else {
            setHistSortBy(col);
            setHistSortDir(col === "at" ? "desc" : "asc");
          }
        };
        const sortHeader = (col, label) =>
          h(
            "button",
            {
              type: "button",
              onClick: () => toggleHistSort(col),
              style: {
                display: "inline-flex",
                alignItems: "center",
                gap: 2,
                background: "transparent",
                border: 0,
                padding: 0,
                margin: 0,
                font: "inherit",
                color: histSortBy === col ? "#CC6100" : "inherit",
                textTransform: "inherit",
                letterSpacing: "inherit",
                cursor: "pointer",
              },
            },
            label,
            whSortIcon(histSortBy === col, histSortDir),
          );
        const enriched = movements.map((m) => {
          const mat = s.materials.find((v) => v.id === m.materialId);
          const rollWidth = Number(mat?.rollWidth) || 0;
          const rollLength = Number(mat?.rollLength) || 0;
          const rollArea = Number(mat?.rollAreaM2) || 0;
          const qtyRoll =
            rollArea > 0
              ? Math.round((Math.abs(Number(m.qty) || 0) / rollArea) * 100) /
                100
              : null;
          const dateKey = m.at
            ? new Date(m.at).toLocaleDateString("en-CA", {
                timeZone: "Asia/Jakarta",
              })
            : "";
          return { m, mat, rollWidth, rollLength, qtyRoll, dateKey };
        });
        const q = histSearch.trim().toLowerCase();
        const filtered = enriched.filter(({ m, mat, dateKey }) => {
          if (histFrom && dateKey && dateKey < histFrom) return false;
          if (histTo && dateKey && dateKey > histTo) return false;
          if (!q) return true;
          return (
            `${mat?.sku || ""} ${mat?.name || ""} ${m.supplier || mat?.supplier || ""} ${m.type || ""} ${m.reference || ""}`
              .toLowerCase()
              .includes(q)
          );
        });
        const sorted = [...filtered].sort((a, b) => {
          let cmp = 0;
          if (histSortBy === "at") {
            cmp = (Date.parse(a.m.at) || 0) - (Date.parse(b.m.at) || 0);
          } else if (histSortBy === "name") {
            cmp = String(a.mat?.name || "").localeCompare(
              String(b.mat?.name || ""),
            );
          } else if (histSortBy === "supplier") {
            cmp = String(a.m.supplier || a.mat?.supplier || "").localeCompare(
              String(b.m.supplier || b.mat?.supplier || ""),
            );
          } else if (histSortBy === "width") {
            cmp = a.rollWidth - b.rollWidth;
          } else if (histSortBy === "qty") {
            cmp = (Number(a.m.qty) || 0) - (Number(b.m.qty) || 0);
          } else if (histSortBy === "roll") {
            cmp = (a.qtyRoll || 0) - (b.qtyRoll || 0);
          }
          return histSortDir === "asc" ? cmp : -cmp;
        });
        const hasFilter = !!(histSearch || histFrom || histTo);
        async function exportHistoryExcel() {
          try {
            if (!sorted.length) {
              ctx.toast("Tidak ada data riwayat untuk diexport.", true);
              return;
            }
            const hostWin =
              window.ExcelJS
                ? window
                : window.parent && window.parent !== window && window.parent.ExcelJS
                  ? window.parent
                  : null;
            const ExcelLib = hostWin ? hostWin.ExcelJS : null;
            const reportTitle = transaction
              ? `LAPORAN RIWAYAT ${names[mode].toUpperCase()} WAREHOUSE - WELLEN PRINT`
              : "LAPORAN MUTASI STOK WAREHOUSE - WELLEN PRINT";
            const periodLabel =
              histFrom || histTo
                ? `${histFrom || "Awal"} s/d ${histTo || "Hari ini"}`
                : "Semua Periode";
            const printedAt = new Date().toLocaleString("id-ID", {
              timeZone: "Asia/Jakarta",
              dateStyle: "medium",
              timeStyle: "short",
            });
            const totalRoll =
              Math.round(
                sorted.reduce((sum, r) => sum + (r.qtyRoll || 0), 0) * 100,
              ) / 100;
            const fileSlug = transaction ? mode : "mutasi-stok";
            const fileName = `Laporan_${fileSlug}_Wellen_${localDate()}.xlsx`;

            const triggerDownload = (blob, name) => {
              const targetDoc =
                window.parent && window.parent !== window && window.parent.document
                  ? window.parent.document
                  : document;
              const urlApi =
                window.parent && window.parent !== window && window.parent.URL
                  ? window.parent.URL
                  : URL;
              const url = urlApi.createObjectURL(blob);
              const a = targetDoc.createElement("a");
              a.href = url;
              a.download = name;
              a.style.display = "none";
              targetDoc.body.appendChild(a);
              a.click();
              setTimeout(() => {
                a.remove();
                urlApi.revokeObjectURL(url);
              }, 2000);
            };

            if (ExcelLib) {
              const wb = new ExcelLib.Workbook();
              wb.creator = "Wellen Print ERP";
              wb.created = new Date();
              const sheetName = (
                transaction ? "Riwayat_" + names[mode] : "Mutasi_Stok"
              )
                .replace(/[\[\]\*\?\/\\:]/g, " ")
                .slice(0, 31);
              const sheet = wb.addWorksheet(sheetName, {
                views: [{ showGridLines: true }],
              });

              // Row 1: Kop Surat / Title (A1:J1)
              sheet.mergeCells("A1:J1");
              const titleCell = sheet.getCell("A1");
              titleCell.value = reportTitle;
              titleCell.font = {
                name: "Calibri",
                size: 13,
                bold: true,
                color: { argb: "FFFFFFFF" },
              };
              titleCell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: "FF1F4E79" },
              };
              titleCell.alignment = {
                vertical: "middle",
                horizontal: "left",
                indent: 1,
              };
              sheet.getRow(1).height = 28;

              // Row 2: Subtitle / Periode
              sheet.mergeCells("A2:J2");
              const subCell = sheet.getCell("A2");
              subCell.value = `Periode: ${periodLabel}  |  Dicetak: ${printedAt}  |  Total Transaksi: ${sorted.length}  |  Total Roll: ${fmt(totalRoll)} roll`;
              subCell.font = {
                name: "Calibri",
                size: 9.5,
                italic: true,
                bold: true,
                color: { argb: "FF1F4E79" },
              };
              subCell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: "FFEBF3FA" },
              };
              subCell.alignment = {
                vertical: "middle",
                horizontal: "left",
                indent: 1,
              };
              subCell.border = {
                top: { style: "thin", color: { argb: "FF94A3B8" } },
                bottom: { style: "thin", color: { argb: "FF94A3B8" } },
              };
              sheet.getRow(2).height = 20;

              // Row 3: Separator
              sheet.getRow(3).height = 8;

              // Row 4: Colored Table Headers
              const headers = [
                "No",
                "Waktu",
                "SKU Bahan",
                "Nama Bahan",
                "Lebar Bahan",
                "Jenis",
                "Qty",
                "Satuan",
                "Qty Roll",
                "Referensi",
              ];
              const headerRow = sheet.getRow(4);
              headerRow.height = 26;
              headers.forEach((label, idx) => {
                const cell = headerRow.getCell(idx + 1);
                cell.value = label;
                cell.font = {
                  name: "Calibri",
                  size: 10,
                  bold: true,
                  color: { argb: "FFFFFFFF" },
                };
                cell.fill = {
                  type: "pattern",
                  pattern: "solid",
                  fgColor: { argb: "FF1F4E79" },
                };
                cell.alignment = {
                  vertical: "middle",
                  horizontal: "center",
                  wrapText: true,
                };
                cell.border = {
                  top: { style: "thin", color: { argb: "FF1F4E79" } },
                  left: { style: "thin", color: { argb: "FF94A3B8" } },
                  bottom: { style: "medium", color: { argb: "FF0F2C59" } },
                  right: { style: "thin", color: { argb: "FF94A3B8" } },
                };
              });

              const thinBorder = {
                top: { style: "thin", color: { argb: "FFE2E8F0" } },
                left: { style: "thin", color: { argb: "FFE2E8F0" } },
                bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
                right: { style: "thin", color: { argb: "FFE2E8F0" } },
              };

              sorted.forEach(
                ({ m, mat, rollWidth, rollLength, qtyRoll }, idx) => {
                  const row = sheet.getRow(idx + 5);
                  row.height = 22;
                  const bgArgb = idx % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC";
                  const lebarText =
                    rollWidth > 0
                      ? rollLength > 0
                        ? `${fmt(rollWidth)}×${fmt(rollLength)} M`
                        : `${fmt(rollWidth)} M`
                      : "—";
                  const vals = [
                    idx + 1,
                    time(m.at),
                    mat?.sku || "—",
                    mat?.name || "—",
                    lebarText,
                    String(m.type || "").toUpperCase(),
                    Number(m.qty) || 0,
                    mat?.unit || "—",
                    qtyRoll !== null ? qtyRoll : "—",
                    m.reference || "—",
                  ];
                  vals.forEach((v, cIdx) => {
                    const cell = row.getCell(cIdx + 1);
                    cell.value = v;
                    cell.font = {
                      name: "Calibri",
                      size: 10,
                      color: { argb: "FF1E293B" },
                    };
                    cell.fill = {
                      type: "pattern",
                      pattern: "solid",
                      fgColor: { argb: bgArgb },
                    };
                    cell.border = thinBorder;
                    const align =
                      cIdx === 0 ||
                      cIdx === 2 ||
                      cIdx === 4 ||
                      cIdx === 5 ||
                      cIdx === 7
                        ? "center"
                        : cIdx === 6 || cIdx === 8
                          ? "right"
                          : "left";
                    cell.alignment = { vertical: "middle", horizontal: align };
                    if ((cIdx === 6 || cIdx === 8) && typeof v === "number") {
                      cell.numFmt = "#,##0.##";
                    }
                  });
                },
              );

              // Total Row
              const totalRowIdx = sorted.length + 5;
              const totalRow = sheet.getRow(totalRowIdx);
              totalRow.height = 24;
              const totalQty =
                Math.round(
                  sorted.reduce((sum, r) => sum + (Number(r.m.qty) || 0), 0) *
                    100,
                ) / 100;
              const totalVals = [
                "",
                "TOTAL",
                "",
                `${sorted.length} transaksi`,
                "",
                "",
                totalQty,
                "",
                totalRoll > 0 ? totalRoll : "—",
                "",
              ];
              totalVals.forEach((v, cIdx) => {
                const cell = totalRow.getCell(cIdx + 1);
                cell.value = v;
                cell.font = {
                  name: "Calibri",
                  size: 10,
                  bold: true,
                  color: { argb: "FF1F4E79" },
                };
                cell.fill = {
                  type: "pattern",
                  pattern: "solid",
                  fgColor: { argb: "FFEBF3FA" },
                };
                cell.border = {
                  top: { style: "medium", color: { argb: "FF1F4E79" } },
                  bottom: { style: "medium", color: { argb: "FF1F4E79" } },
                  left: { style: "thin", color: { argb: "FFCBD5E1" } },
                  right: { style: "thin", color: { argb: "FFCBD5E1" } },
                };
                cell.alignment = {
                  vertical: "middle",
                  horizontal: cIdx === 6 || cIdx === 8 ? "right" : "left",
                };
                if ((cIdx === 6 || cIdx === 8) && typeof v === "number") {
                  cell.numFmt = "#,##0.##";
                }
              });

              sheet.columns = [
                { width: 6 },
                { width: 19 },
                { width: 20 },
                { width: 38 },
                { width: 15 },
                { width: 12 },
                { width: 12 },
                { width: 10 },
                { width: 12 },
                { width: 28 },
              ];

              const buf = await wb.xlsx.writeBuffer();
              const BlobCtor = hostWin.Blob || Blob;
              const blob = new BlobCtor([buf], {
                type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              });
              triggerDownload(blob, fileName);
              ctx.toast("Laporan Excel berhasil diunduh.");
              return;
            }

            // Styled HTML-Excel fallback if offline / CDN blocked
            const esc = (v) =>
              String(v ?? "")
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;");
            const bodyRows = sorted
              .map(({ m, mat, rollWidth, rollLength, qtyRoll }, idx) => {
                const bg = idx % 2 === 0 ? "#FFFFFF" : "#F8FAFC";
                const lebar =
                  rollWidth > 0
                    ? rollLength > 0
                      ? `${fmt(rollWidth)}×${fmt(rollLength)} M`
                      : `${fmt(rollWidth)} M`
                    : "—";
                return `<tr style="background:${bg}"><td align="center">${idx + 1}</td><td>${esc(time(m.at))}</td><td align="center">${esc(mat?.sku || "—")}</td><td>${esc(mat?.name || "—")}</td><td align="center">${esc(lebar)}</td><td align="center">${esc(String(m.type || "").toUpperCase())}</td><td align="right">${fmt(m.qty)}</td><td align="center">${esc(mat?.unit || "—")}</td><td align="right">${qtyRoll !== null ? fmt(qtyRoll) : "—"}</td><td>${esc(m.reference || "—")}</td></tr>`;
              })
              .join("");
            const htmlDoc = `<html><head><meta charset="utf-8"><style>table{border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:11pt}td,th{border:1px solid #CBD5E1;padding:5px 8px}</style></head><body><table><tr><th colspan="10" style="background:#1F4E79;color:#FFF;font-size:13pt;text-align:left;padding:10px">${esc(reportTitle)}</th></tr><tr><td colspan="10" style="background:#EBF3FA;color:#1F4E79;font-style:italic;font-weight:bold">Periode: ${esc(periodLabel)} | Dicetak: ${esc(printedAt)} | Total Transaksi: ${sorted.length} | Total Roll: ${fmt(totalRoll)} roll</td></tr><tr><td colspan="10" style="border:0;height:8px"></td></tr><tr style="background:#1F4E79;color:#FFF"><th>No</th><th>Waktu</th><th>SKU Bahan</th><th>Nama Bahan</th><th>Lebar Bahan</th><th>Jenis</th><th>Qty</th><th>Satuan</th><th>Qty Roll</th><th>Referensi</th></tr>${bodyRows}</table></body></html>`;
            const blob = new Blob(["\uFEFF" + htmlDoc], {
              type: "application/vnd.ms-excel;charset=utf-8",
            });
            triggerDownload(blob, fileName.replace(/\.xlsx$/, ".xls"));
            ctx.toast("Laporan Excel berhasil diunduh.");
          } catch (err) {
            console.error("[Warehouse Export Excel]", err);
            ctx.toast("Gagal download Excel: " + (err?.message || err), true);
          }
        }
        return h(
          React.Fragment,
          null,
          h(
            "div",
            {
              className: "plan-toolbar row between",
              style: { flexWrap: "wrap", gap: 8 },
            },
            h(
              "div",
              { className: "row", style: { gap: 8, flexWrap: "wrap" } },
              input(histSearch, setHistSearch, "search", {
                placeholder: "Cari SKU, nama bahan, referensi…",
              }),
              h(
                "div",
                { className: "row", style: { gap: 6, alignItems: "center" } },
                h("span", { className: "muted", style: { fontSize: 12 } }, "Tgl:"),
                input(histFrom, setHistFrom, "date", {
                  "aria-label": "Dari tanggal",
                  title: "Dari tanggal",
                }),
                h("span", { className: "muted", style: { fontSize: 12 } }, "–"),
                input(histTo, setHistTo, "date", {
                  "aria-label": "Sampai tanggal",
                  title: "Sampai tanggal",
                }),
              ),
              hasFilter &&
                btn("Reset", () => {
                  setHistSearch("");
                  setHistFrom("");
                  setHistTo("");
                }),
            ),
            h(
              "div",
              { className: "row", style: { gap: 8, alignItems: "center" } },
              h(
                "span",
                { className: "muted", style: { fontSize: 12 } },
                `${sorted.length} transaksi`,
              ),
              h(
                "button",
                {
                  type: "button",
                  className: "primary",
                  onClick: exportHistoryExcel,
                  disabled: !sorted.length,
                  style: {
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    height: 32,
                    padding: "0 12px",
                    borderRadius: 8,
                    fontSize: 12,
                  },
                  title: "Download laporan Excel berformat kop surat",
                },
                svgIcon("download", 16),
                h("span", null, "Download Excel"),
              ),
            ),
          ),
          table(
            [
              sortHeader("at", "Waktu"),
              sortHeader("name", "SKU / Bahan"),
              ...(mode === "inbound" || mode === "outbound"
                ? [sortHeader("supplier", "Supplier")]
                : []),
              sortHeader("width", "Lebar Bahan"),
              "Jenis",
              sortHeader("qty", "Qty"),
              sortHeader("roll", "Qty Roll"),
              "Referensi",
            ],
            sorted.map(({ m, mat, rollWidth, rollLength, qtyRoll }) =>
              h(
                "tr",
                { key: m.id },
                td(time(m.at)),
                td(
                  h("span", { className: "wh-sku" }, mat?.sku || "—"),
                  h("div", { className: "muted" }, formatEydName(mat?.name)),
                ),
                ...(mode === "inbound" || mode === "outbound"
                  ? [
                      td(
                        h(
                          "span",
                          {
                            className: "wh-clip wh-sup",
                            title: formatEydName(m.supplier || mat?.supplier),
                          },
                          formatEydName(m.supplier || mat?.supplier),
                        ),
                      ),
                    ]
                  : []),
                td(
                  rollWidth > 0
                    ? rollLength > 0
                      ? `${fmt(rollWidth)}×${fmt(rollLength)} m`
                      : `${fmt(rollWidth)} m`
                    : h("span", { className: "muted" }, "—"),
                ),
                td(m.type),
                td(fmt(m.qty), " ", mat?.unit),
                td(
                  qtyRoll !== null
                    ? badge(`${fmt(qtyRoll)} roll`, "ready")
                    : h("span", { className: "muted" }, "—"),
                ),
                td(m.reference),
              ),
            ),
          ),
          !sorted.length &&
            h(
              "p",
              { className: "pad muted" },
              "Tidak ada riwayat transaksi yang cocok dengan filter.",
            ),
        );
      })(),
    ),
    mode === "warehouse" &&
      h(
        "p",
        { className: "muted" },
        "Bahan yang belum memiliki saldo perlu dihitung melalui Warehouse → Stok Opname. Stok maksimum master bukan saldo fisik.",
      ),
  );
}
