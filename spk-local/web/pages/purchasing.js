/* purchasing pages — Wellen SPK local (Kekurangan Bahan, Purchase Orders, Master Supplier) */
window.SPKLocalPages = window.SPKLocalPages || {};

for (const mode of ["purchasing", "purchasing-orders", "purchasing-suppliers"]) {
  window.SPKLocalPages[mode] = (ctx) =>
    h(PurchasingPage, { ctx, mode, key: mode });
}

function PurchasingPage({ ctx, mode }) {
  const {
    s,
    busy,
    date,
    setModal,
    setPrint,
    nav,
    product,
    order,
    line,
    poSummary,
  } = ctx;

  const [statusFilter, setStatusFilter] = useState("all");
  const [shortFilter, setShortFilter] = useState("all");
  const [searchText, setSearchText] = useState("");
  const [openSupplier, setOpenSupplier] = useState("");
  const [skuSearch, setSkuSearch] = useState("");

  const shortages = s.inventory.filter((m) => m.shortage > 0);
  const spkShortCount = shortages.filter((m) => m.spkShortage > 0).length;
  const minShortCount = shortages.filter(
    (m) => !(m.spkShortage > 0) && m.lowStock,
  ).length;
  const openPos = s.pos.filter(
    (p) => !["received", "cancelled"].includes(p.status),
  );
  const openPoValue = openPos.reduce((sum, po) => sum + poSummary(po).total, 0);

  function openCreatePoModal() {
    setModal({
      type: "createPO",
      address: "",
      deliveryDate: date,
      terms: "",
      notes: "",
    });
  }

  function openPoDetail(po) {
    setModal({
      type: "po",
      id: po.id,
      email: po.email,
      address: po.address,
      deliveryDate: po.deliveryDate,
      terms: po.terms,
      notes: po.notes,
      holdAtSupplier: !!po.holdAtSupplier,
      tax: po.tax,
      discount: po.discount,
      qtys: po.lines.map((l) => l.qty),
      prices: po.lines.map((l) => l.price),
    });
  }

  function renderKpis() {
    const cards = [
      {
        id: "spk",
        label: "Kurang untuk SPK",
        value: spkShortCount,
        sub: "Bahan kurang untuk produksi",
        icon: "alertTriangle",
        bg: "#FEF3F2",
        color: "#B42318",
        active: mode === "purchasing" && shortFilter === "spk",
        onClick: () => {
          if (mode !== "purchasing") nav("purchasing");
          setShortFilter((v) => (v === "spk" ? "all" : "spk"));
        },
      },
      {
        id: "min",
        label: "Di Bawah Stok Min.",
        value: minShortCount,
        sub: "Alert reorder Warehouse",
        icon: "activity",
        bg: "#FFF3E6",
        color: "#CC6100",
        active: mode === "purchasing" && shortFilter === "min",
        onClick: () => {
          if (mode !== "purchasing") nav("purchasing");
          setShortFilter((v) => (v === "min" ? "all" : "min"));
        },
      },
      {
        id: "open_po",
        label: "PO Aktif / Terbuka",
        value: openPos.length,
        sub: `Dari total ${s.pos.length} PO`,
        icon: "fileText",
        bg: "#EFF8FF",
        color: "#175CD3",
        active: mode === "purchasing-orders" && statusFilter === "ordered",
        onClick: () => {
          if (mode !== "purchasing-orders") nav("purchasing-orders");
          setStatusFilter((v) => (v === "ordered" ? "all" : "ordered"));
        },
      },
      {
        id: "value",
        label: "Nilai PO Aktif",
        value: money(openPoValue),
        sub: "Draft, Dipesan & Parsial",
        icon: "check",
        bg: "#ECFDF3",
        color: "#027A48",
        active: mode === "purchasing-orders" && statusFilter === "all",
        onClick: () => {
          setStatusFilter("all");
          if (mode !== "purchasing-orders") nav("purchasing-orders");
        },
      },
    ];
    return h(
      "div",
      { className: "wp-kpi-grid" },
      cards.map((c) =>
        h(
          "button",
          {
            key: c.id,
            type: "button",
            className: "wp-kpi-card clickable" + (c.active ? " is-active" : ""),
            onClick: c.onClick,
          },
          h(
            "div",
            { className: "wp-kpi-top" },
            h(
              "span",
              {
                className: "wp-kpi-icon",
                style: { background: c.bg, color: c.color },
              },
              svgIcon(c.icon, 15),
            ),
            h("span", { className: "wp-kpi-label" }, c.label),
          ),
          h(
            "div",
            {
              className: "wp-kpi-value",
              style: c.id === "value" ? { fontSize: 19 } : undefined,
            },
            c.value,
          ),
          h("div", { className: "wp-kpi-sub" }, c.sub),
        ),
      ),
    );
  }

  function renderShortagesPanel() {
    const q = searchText.trim().toLowerCase();
    const filtered = shortages.filter((m) => {
      if (shortFilter === "spk" && !(m.spkShortage > 0)) return false;
      if (shortFilter === "min" && !(!(m.spkShortage > 0) && m.lowStock))
        return false;
      return (
        !q ||
        (m.sku + " " + m.name + " " + (m.supplier || ""))
          .toLowerCase()
          .includes(q)
      );
    });
    return panel(
      `Kekurangan Bahan & Reorder (${shortages.length})`,
      h(
        "div",
        null,
        h(
          "div",
          { className: "plan-toolbar row between" },
          input(searchText, setSearchText, "search", {
            placeholder: "Cari SKU, nama bahan, atau supplier…",
          }),
          h(
            "div",
            { className: "row", style: { gap: 8 } },
            btn("Lihat Purchase Orders", () => nav("purchasing-orders")),
            btn("Buat draft PO per supplier", openCreatePoModal, "primary", {
              disabled: busy || !shortages.length,
            }),
          ),
        ),
        table(
          [
            "SKU / Bahan",
            "Kebutuhan SPK",
            "Stok Min.",
            "Saldo",
            "Sudah Dipesan",
            "Perlu PO",
            "Alasan",
            "Supplier",
            "SPK Terkait",
          ],
          filtered.map((m) =>
            h(
              "tr",
              { key: m.id },
              td(
                h("span", { className: "mono" }, m.sku),
                h("div", null, m.name),
              ),
              td(fmt(m.need), " ", m.unit),
              td(m.minStock > 0 ? `${fmt(m.minStock)} ${m.unit}` : "—"),
              td(fmt(m.onHand)),
              td(fmt(m.ordered)),
              td(badge(`${fmt(m.shortage)} ${m.unit}`, "short")),
              td(
                badge(
                  m.shortageReason || "Kurang untuk SPK",
                  m.spkShortage > 0 ? "short" : "unknown",
                ),
              ),
              td(m.supplier || badge("Belum diisi", "unknown")),
              td(
                [
                  ...new Set(
                    s.jobs
                      .filter(
                        (j) =>
                          !j.issued &&
                          j.step === 0 &&
                          product(line(j)?.productId)?.bom.some(
                            (b) => b.materialId === m.id,
                          ),
                      )
                      .map((j) => order(j.orderId)?.number),
                  ),
                ].join(", ") || "—",
              ),
            ),
          ),
        ),
        !filtered.length &&
          h(
            "p",
            { className: "pad muted" },
            shortages.length
              ? "Tidak ada bahan yang cocok dengan pencarian."
              : "Tidak ada kekurangan terukur yang belum dipesan. Semua stok aman atau sudah masuk ke PO terbuka.",
          ),
      ),
    );
  }

  function renderPoTablePanel(compact) {
    const q = searchText.trim().toLowerCase();
    const list = s.pos
      .slice()
      .reverse()
      .filter((po) => {
        if (!compact && statusFilter !== "all" && po.status !== statusFilter)
          return false;
        if (
          !compact &&
          q &&
          !(po.number + " " + po.supplier + " " + (po.notes || ""))
            .toLowerCase()
            .includes(q)
        )
          return false;
        return true;
      });

    return panel(
      compact ? `Purchase Orders Terbaru (${s.pos.length})` : `Daftar Purchase Orders (${list.length})`,
      h(
        "div",
        null,
        !compact &&
          h(
            "div",
            { className: "plan-toolbar row between" },
            h(
              "div",
              { className: "row", style: { gap: 8, flexWrap: "wrap" } },
              input(searchText, setSearchText, "search", {
                placeholder: "Cari nomor PO atau supplier…",
              }),
              select(statusFilter, setStatusFilter, [
                { id: "all", name: "Semua status" },
                { id: "draft", name: "Draft" },
                { id: "ordered", name: "Dipesan" },
                { id: "partial", name: "Diterima sebagian" },
                { id: "received", name: "Diterima" },
                { id: "cancelled", name: "Dibatalkan" },
              ]),
            ),
            h(
              "div",
              { className: "row", style: { gap: 8 } },
              shortages.length > 0 &&
                btn(
                  `Buat draft PO (${shortages.length} bahan kurang)`,
                  openCreatePoModal,
                  "primary",
                  { disabled: busy },
                ),
            ),
          ),
        table(
          [
            "Nomor PO",
            "Supplier",
            "Item",
            "Tgl Kebutuhan",
            "Total",
            "Status",
            "Aksi",
          ],
          (compact ? list.slice(0, 8) : list).map((po) => {
            const receivedLines = po.lines.filter(
              (l) => l.received >= l.qty - 1e-6,
            ).length;
            return h(
              "tr",
              { key: po.id },
              td(
                h("span", { className: "mono" }, po.number),
                (po.holdAtSupplier || po.revision > 0) &&
                  h(
                    "div",
                    { className: "row", style: { marginTop: 2, gap: 4 } },
                    po.revision > 0 && badge(`Rev. ${po.revision}`, "scheduled"),
                    po.holdAtSupplier && badge("Titip Supplier", "unknown"),
                  ),
              ),
              td(
                po.supplier,
                po.email &&
                  h(
                    "div",
                    { className: "muted", style: { fontSize: 11 } },
                    po.email,
                  ),
              ),
              td(
                `${po.lines.length} SKU`,
                h(
                  "div",
                  { className: "muted", style: { fontSize: 11 } },
                  `${receivedLines}/${po.lines.length} diterima`,
                ),
              ),
              td(po.deliveryDate || "—"),
              td(money(poSummary(po).total)),
              td(badge(statusName[po.status] || po.status, po.status)),
              td(
                h(
                  "div",
                  { className: "row", style: { gap: 6, flexWrap: "wrap" } },
                  btn(
                    po.status === "ordered" || po.status === "partial"
                      ? "Detail / Terima"
                      : "Detail / Edit",
                    () => openPoDetail(po),
                  ),
                  btn("Print / PDF", () => setPrint({ type: "po", id: po.id })),
                  btn("Draft email", () => setModal({ type: "email", id: po.id })),
                ),
              ),
            );
          }),
        ),
        !list.length &&
          h(
            "p",
            { className: "pad muted" },
            "Belum ada Purchase Order. Buat Draft PO dari menu Kekurangan Bahan.",
          ),
      ),
    );
  }

  function renderSuppliersPage() {
    const map = new Map();
    for (const m of s.inventory) {
      const name = (m.supplier || "Belum diisi").trim();
      if (!map.has(name)) {
        map.set(name, {
          name,
          email: m.email || "",
          materials: [],
          shortCount: 0,
          openPoCount: 0,
          totalPoValue: 0,
        });
      }
      const entry = map.get(name);
      if (!entry.email && m.email) entry.email = m.email;
      entry.materials.push(m);
      if (m.shortage > 0 || m.lowStock) entry.shortCount++;
    }
    for (const po of s.pos) {
      const name = (po.supplier || "Belum diisi").trim();
      if (!map.has(name)) {
        map.set(name, {
          name,
          email: po.email || "",
          materials: [],
          shortCount: 0,
          openPoCount: 0,
          totalPoValue: 0,
        });
      }
      const entry = map.get(name);
      if (!entry.email && po.email) entry.email = po.email;
      if (!["received", "cancelled"].includes(po.status)) entry.openPoCount++;
      if (po.status !== "cancelled")
        entry.totalPoValue += poSummary(po).total;
    }

    const q = searchText.trim().toLowerCase();
    const suppliers = [...map.values()]
      .filter(
        (sup) =>
          !q ||
          (sup.name + " " + sup.email).toLowerCase().includes(q) ||
          sup.materials.some((m) =>
            (m.sku + " " + m.name).toLowerCase().includes(q),
          ),
      )
      .sort((a, b) => b.shortCount - a.shortCount || a.name.localeCompare(b.name));

    return panel(
      `Master Supplier (${suppliers.length})`,
      h(
        "div",
        null,
        h(
          "div",
          { className: "plan-toolbar row between" },
          input(searchText, setSearchText, "search", {
            placeholder: "Cari nama supplier, email, atau SKU bahan…",
          }),
          btn("Ke Kekurangan Bahan", () => nav("purchasing")),
        ),
        table(
          [
            "Supplier",
            "Email",
            "Jumlah SKU Bahan",
            "Bahan Perlu Reorder",
            "PO Aktif",
            "Total PO",
            "Aksi",
          ],
          suppliers.flatMap((sup) => {
            const isOpen = openSupplier === sup.name;
            const mainRow = h(
              "tr",
              { key: sup.name },
              td(h("strong", null, sup.name)),
              td(sup.email || h("span", { className: "muted" }, "—")),
              td(`${sup.materials.length} SKU`),
              td(
                sup.shortCount > 0
                  ? badge(`${sup.shortCount} bahan`, "short")
                  : badge("Aman", "ready"),
              ),
              td(sup.openPoCount),
              td(money(sup.totalPoValue)),
              td(
                h(
                  "div",
                  { className: "row", style: { gap: 6 } },
                  btn(
                    svgIcon("edit"),
                    () =>
                      setModal({
                        type: "renameSupplier",
                        oldName: sup.name === "Tanpa supplier" ? "" : sup.name,
                        newName: sup.name === "Tanpa supplier" ? "" : sup.name,
                        email: sup.email || "",
                        materialIds: sup.materials.map((m) => m.id),
                      }),
                    "icon-btn",
                    {
                      title: "Edit nama & email supplier",
                      "aria-label": "Edit supplier " + sup.name,
                    },
                  ),
                  btn(isOpen ? "Tutup SKU" : `Lihat SKU (${sup.materials.length})`, () => {
                    setOpenSupplier(isOpen ? "" : sup.name);
                    setSkuSearch("");
                  }),
                ),
              ),
            );
            if (!isOpen) return [mainRow];
            const skuQ = skuSearch.trim().toLowerCase();
            const filteredMats = sup.materials.filter((m) => {
              if (!skuQ) return true;
              return (
                String(m.sku || "").toLowerCase().includes(skuQ) ||
                String(m.name || "").toLowerCase().includes(skuQ) ||
                String(m.unit || "").toLowerCase().includes(skuQ)
              );
            });
            const subRow = h(
              "tr",
              { key: sup.name + ":sub", className: "sup-sku-subrow" },
              h(
                "td",
                { colSpan: 7, style: { padding: "12px 16px" } },
                h(
                  "div",
                  { className: "sup-sku-panel" },
                  h(
                    "div",
                    { className: "sup-sku-toolbar" },
                    h("input", {
                      type: "search",
                      className: "sup-sku-search",
                      value: skuSearch,
                      placeholder: `Cari SKU atau nama bahan pada ${sup.name}…`,
                      onChange: (e) => setSkuSearch(e.target.value),
                    }),
                    h(
                      "span",
                      { className: "muted", style: { fontSize: 12, whiteSpace: "nowrap" } },
                      `Menampilkan ${fmt(filteredMats.length)} dari ${fmt(sup.materials.length)} SKU`,
                    ),
                  ),
                  h(
                    "div",
                    { className: "sup-sku-scroll" },
                    h(
                      "table",
                      { className: "sup-sku-table" },
                      h(
                        "thead",
                        null,
                        h(
                          "tr",
                          null,
                          h("th", { style: { width: 44, textAlign: "center" } }, "No."),
                          h("th", null, "SKU Bahan"),
                          h("th", null, "Nama Bahan"),
                          h("th", null, "Satuan"),
                          h("th", { style: { textAlign: "right" } }, "Saldo Fisik"),
                          h("th", { style: { textAlign: "right" } }, "Stok Min."),
                          h("th", null, "Status"),
                          h("th", { style: { width: 56, textAlign: "center" } }, "Aksi"),
                        ),
                      ),
                      h(
                        "tbody",
                        null,
                        filteredMats.length === 0
                          ? h(
                              "tr",
                              null,
                              h(
                                "td",
                                { colSpan: 8, style: { textAlign: "center", padding: "18px", color: "#667085" } },
                                "Tidak ada SKU yang cocok dengan pencarian.",
                              ),
                            )
                          : filteredMats.map((m, idx) =>
                              h(
                                "tr",
                                { key: m.id },
                                h("td", { style: { textAlign: "center", color: "#667085" } }, idx + 1),
                                h("td", { style: { fontWeight: 600, color: "#344054" } }, m.sku || "—"),
                                h("td", { style: { fontWeight: 500, color: "#101828" } }, m.name || "—"),
                                h("td", null, m.unit || "—"),
                                h(
                                  "td",
                                  { style: { textAlign: "right", fontVariantNumeric: "tabular-nums" } },
                                  m.stockKnown ? fmt(m.onHand) : "—",
                                ),
                                h(
                                  "td",
                                  { style: { textAlign: "right", fontVariantNumeric: "tabular-nums" } },
                                  m.minStock > 0 ? fmt(m.minStock) : "—",
                                ),
                                h(
                                  "td",
                                  null,
                                  m.shortage > 0
                                    ? badge(`Kurang ${fmt(m.shortage)} ${m.unit}`, "short")
                                    : badge("Aman", "ready"),
                                ),
                                h(
                                  "td",
                                  { style: { textAlign: "center" } },
                                  btn(
                                    svgIcon("edit"),
                                    () => setModal({ type: "material", ...m }),
                                    "icon-btn wh-edit-btn",
                                    { title: "Edit supplier / stok min. bahan" },
                                  ),
                                ),
                              ),
                            ),
                      ),
                    ),
                  ),
                ),
              ),
            );
            return [mainRow, subRow];
          }),
        ),
      ),
    );
  }

  if (mode === "purchasing-orders") {
    return h(React.Fragment, null, renderKpis(), renderPoTablePanel(false));
  }
  if (mode === "purchasing-suppliers") {
    return h(React.Fragment, null, renderKpis(), renderSuppliersPage());
  }
  return h(
    React.Fragment,
    null,
    renderKpis(),
    renderShortagesPanel(),
    renderPoTablePanel(true),
  );
}
