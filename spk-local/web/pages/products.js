/* products page — Wellen SPK local */
window.SPKLocalPages = window.SPKLocalPages || {};
window.SPKLocalPages.products = (ctx) => h(ProductsPage, { ctx });
function ProductsPage({ ctx }) {
  const {
    s,
    busy,
    query,
    setModal,
    setQuery,
    material,
    search,
  } = ctx;
  const [catFilter, setCatFilter] = useState("all");
  const sorted = [...s.products].sort(
    (a, b) =>
      (b.isMaster ? 1 : 0) - (a.isMaster ? 1 : 0) ||
      String(a.sku).localeCompare(String(b.sku)),
  );
  const mappedCount = sorted.filter((p) => (p.bom || []).length > 0).length;
  const unmappedCount = sorted.length - mappedCount;
  const autoMatchCount = sorted.filter((p) => (p.keywords || []).length > 0).length;
  const filtered = sorted.filter((p) => {
    if (catFilter === "mapped" && !(p.bom || []).length) return false;
    if (catFilter === "unmapped" && (p.bom || []).length > 0) return false;
    if (catFilter === "keywords" && !(p.keywords || []).length) return false;
    return search(
      [p.sku, p.name, ...(p.keywords || []), p.materialRaw, p.finishing].join(" "),
    );
  });
  return h(
    React.Fragment,
    null,
    h(
      "div",
      { className: "wp-kpi-grid" },
      [
        {
          id: "all",
          label: "Total SKU Barang Jadi",
          value: sorted.length,
          sub: "Semua kombinasi produk",
          icon: "folder",
          bg: "#EFF8FF",
          color: "#175CD3",
        },
        {
          id: "mapped",
          label: "Sudah Ada BOM",
          value: mappedCount,
          sub: "Resep bahan baku siap pakai",
          icon: "check",
          bg: "#ECFDF3",
          color: "#027A48",
        },
        {
          id: "unmapped",
          label: "Belum Dipetakan",
          value: unmappedCount,
          sub: "Perlu atur komposisi bahan",
          icon: "alertTriangle",
          bg: "#FEF3F2",
          color: "#B42318",
        },
        {
          id: "keywords",
          label: "Auto-Match Aktif",
          value: autoMatchCount,
          sub: "Otomatis cocok saat import SPK",
          icon: "activity",
          bg: "#FFF3E6",
          color: "#CC6100",
        },
      ].map((c) =>
        h(
          "button",
          {
            key: c.id,
            type: "button",
            className:
              "wp-kpi-card clickable" + (catFilter === c.id ? " is-active" : ""),
            onClick: () =>
              setCatFilter((prev) =>
                prev === c.id && c.id !== "all" ? "all" : c.id,
              ),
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
          h("div", { className: "wp-kpi-value" }, c.value),
          h("div", { className: "wp-kpi-sub" }, c.sub),
        ),
      ),
    ),
    h(
      "div",
      { className: "notice info" },
      "Master SKU Barang Jadi menyimpan kombinasi bahan baku (BOM) untuk pekerjaan digital printing yang berulang. Saat import SPK, Item Desc yang cocok otomatis memakai SKU & resep bahan ini (dan tetap bisa diganti manual di Production Plan).",
    ),
      panel(
        `Master SKU Barang Jadi (${filtered.length})`,
        h(
          React.Fragment,
          null,
          h(
            "div",
            { className: "plan-toolbar row between" },
            input(query, setQuery, "search", {
              placeholder: "Cari SKU, nama barang jadi, atau kata kunci…",
            }),
            btn(
              svgIcon("plus", 15),
              () =>
                setModal({
                  type: "newProduct",
                  sku: "",
                  name: "",
                  unit: "Pcs",
                  keywords: "",
                }),
              "primary icon-btn",
              {
                title: "Tambah SKU Barang Jadi",
                "aria-label": "Tambah SKU Barang Jadi",
              },
            ),
          ),
          table(
            [
              "SKU Barang Jadi",
              "Nama Barang Jadi / Kata Kunci",
              "Satuan",
              "KOMBINASI BAHAN (BOM)",
              "Aksi",
            ],
            filtered.map((p) =>
              h(
                "tr",
                { key: p.id },
                td(
                  h("span", { className: "mono" }, p.sku),
                  p.isMaster && h("div", null, badge("Master", "ready")),
                ),
                td(
                  h("strong", { style: { fontWeight: 500, color: "#101828" } }, p.name),
                  p.keywords?.length
                    ? h(
                        "div",
                        { className: "muted", style: { fontSize: 11.5 } },
                        "Auto-match: " + p.keywords.join(" · "),
                      )
                    : (p.size || p.materialRaw || p.finishing) &&
                        h(
                          "div",
                          { className: "muted", style: { fontSize: 11.5 } },
                          [p.size, p.materialRaw, p.finishing]
                            .filter(Boolean)
                            .join(" · "),
                        ),
                ),
                td(p.unit || badge("Belum diisi", "unmapped")),
                td(
                  p.bom.length
                    ? p.bom.map((b) => {
                        const mat = material(b.materialId);
                        return h(
                          "div",
                          { key: b.materialId, style: { fontSize: 12.5 } },
                          h("span", { className: "mono" }, mat?.sku || "—"),
                          " · ",
                          mat?.name || "—",
                          " — ",
                          h(
                            "strong",
                            null,
                            b.scaleByArea
                              ? `${fmt(b.perUnit)} ${mat?.unit || ""} × luas (P×L)`
                              : `${fmt(b.perUnit)} ${mat?.unit || ""}`,
                          ),
                        );
                      })
                    : badge("Belum dipetakan", "unmapped"),
                ),
                td(
                  h(
                    "div",
                    { className: "row" },
                    btn(
                      svgIcon("edit", 15),
                      () => setModal({ type: "product", ...p }),
                      "icon-btn",
                      {
                        title: "Edit SKU / satuan",
                        "aria-label": "Edit " + p.sku,
                      },
                    ),
                    btn("Atur BOM", () =>
                      setModal({
                        type: "bom",
                        id: p.id,
                        bom: p.bom.length
                          ? p.bom.map((b) => ({ ...b }))
                          : [{ materialId: "", perUnit: "" }],
                      }),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
    ),
  );
}
