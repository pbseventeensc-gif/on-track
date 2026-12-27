/* import page — Wellen SPK local */
window.SPKLocalPages = window.SPKLocalPages || {};
window.SPKLocalPages.import = function (ctx) {
  const {
    s,
    page,
    modal,
    notice,
    busy,
    query,
    open,
    preview,
    print,
    date,
    branch,
    setS,
    setPage,
    setModal,
    setNotice,
    setBusy,
    setQuery,
    setOpen,
    setPreview,
    setPrint,
    setDate,
    setBranch,
    toast,
    nav,
    cmd,
    saveModal,
    product,
    material,
    order,
    line,
    machine,
    operator,
    search,
    progress,
    readFiles,
    changeDoc,
    exportTemplate,
    schedule,
    jobCard,
    syncMasters,
    lineTable,
    poSummary,
    poBody,
    setM,
  } = ctx;
  function renderImport() {
    return h(
      React.Fragment,
      null,
      panel(
        "Import dokumen SPK",
        h(
          "div",
          { className: "pad" },
          h(
            "p",
            { className: "muted" },
            "Pilih folder atau file Excel. Nilai mesin tetap sesuai sumber; item tersimpan di SPK Pool setelah diperiksa.",
          ),
          h(
            "div",
            { className: "grid2" },
            h(
              "label",
              { className: "upload" },
              h("strong", null, "Import satu / banyak file"),
              h("input", {
                type: "file",
                accept: ".xlsx,.xls,.csv",
                multiple: true,
                disabled: busy,
                onChange: (e) => {
                  readFiles(e.target.files);
                  e.target.value = "";
                },
              }),
            ),
            h(
              "label",
              { className: "upload" },
              h("strong", null, "Import seluruh folder"),
              h("input", {
                type: "file",
                webkitdirectory: "",
                multiple: true,
                disabled: busy,
                onChange: (e) => {
                  readFiles(e.target.files);
                  e.target.value = "";
                },
              }),
            ),
          ),
          h("div", { className: "spacer" }),
          btn("Unduh template Excel", exportTemplate),
          h(
            "div",
            { className: "row", style: { marginTop: 12 } },
            h("span", { className: "muted" }, "5 file latihan import:"),
            [1, 2, 3, 4, 5].map((i) =>
              h(
                "a",
                {
                  className: "button",
                  key: i,
                  href:
                    "/spk-local/samples/contoh-spk-" +
                    String(i).padStart(3, "0") +
                    ".xlsx",
                  download: true,
                },
                "SPK " + i,
              ),
            ),
          ),
          h(
            "p",
            { className: "muted" },
            "Template berisi satu contoh baris. Hapus atau ganti sebelum import. Sheet tanpa tabel SPK akan dilaporkan, bukan diisi data pengganti.",
          ),
        ),
      ),
      preview &&
        panel(
          `Pratinjau · ${preview.documents.length} SPK · ${preview.documents.reduce((a, d) => a + d.lines.length, 0)} item`,
          h(
            "div",
            { className: "pad" },
            preview.errors.length > 0 &&
              h(
                "div",
                { className: "notice" },
                `${preview.errors.length} baris / sheet perlu diperiksa. Item tidak valid tidak akan disimpan.`,
                h(
                  "details",
                  null,
                  h("summary", null, "Lihat laporan"),
                  preview.errors.map((e, i) =>
                    h(
                      "p",
                      { key: i },
                      `${e.file} · ${e.sheet || ""} · Baris ${e.excelRow || "—"}: ${e.reason}`,
                    ),
                  ),
                ),
              ),
            preview.ignored.length > 0 &&
              h(
                "details",
                null,
                h(
                  "summary",
                  null,
                  `${preview.ignored.length} catatan / subtotal / footer diabaikan`,
                ),
                preview.ignored.map((e, i) =>
                  h(
                    "p",
                    { key: i },
                    `${e.file} · Baris ${e.excelRow}: ${e.reason}`,
                  ),
                ),
              ),
            preview.documents.map((d, i) =>
              h(
                "div",
                { className: "panel", key: i },
                h(
                  "div",
                  { className: "panel-head row" },
                  h("input", {
                    type: "checkbox",
                    checked: d.selected,
                    "aria-label": "Import " + (d.number || d.sourceFile),
                    onChange: (e) => changeDoc(i, "selected", e.target.checked),
                  }),
                  h("strong", null, d.selected ? "Akan diimport" : "Dilewati"),
                  d.alreadyExists &&
                    badge("Nomor SPK sudah ada — dilewati otomatis", "unknown"),
                ),
                h(
                  "div",
                  { className: "pad grid3" },
                  field(
                    "Nomor SPK *",
                    input(d.number, (v) => changeDoc(i, "number", v)),
                  ),
                  field(
                    "No. Invoice",
                    input(d.invoice, (v) => changeDoc(i, "invoice", v)),
                  ),
                  field(
                    "Customer",
                    input(d.customer, (v) => changeDoc(i, "customer", v)),
                  ),
                  field(
                    "Dateline",
                    input(d.deadline, (v) => changeDoc(i, "deadline", v)),
                  ),
                  h(
                    "div",
                    { className: "muted full" },
                    d.sourceFile,
                    " / ",
                    d.sheetName,
                  ),
                ),
                table(
                  [
                    "Baris Excel",
                    "Barang / SKU sumber",
                    "Mesin sumber",
                    "Bahan sumber",
                    "Ukuran",
                    "Qty / satuan",
                    "Finishing",
                  ],
                  d.lines.map((l, k) =>
                    h(
                      "tr",
                      { key: k },
                      td(l.excelRow),
                      td(
                        l.name,
                        h(
                          "div",
                          { className: "mono" },
                          l.sourceSku || "SKU baru dibuat saat simpan",
                        ),
                      ),
                      td(l.machineRaw || "—"),
                      td(l.materialRaw || "—"),
                      td(l.size || "—"),
                      td(fmt(l.qty), " ", l.unit || "(satuan belum diisi)"),
                      td(l.finishing || "—"),
                    ),
                  ),
                ),
              ),
            ),
            h(
              "div",
              { className: "row" },
              btn(
                "Simpan ke SPK Pool",
                async () => {
                  if (
                    preview.errors.length &&
                    !confirm(
                      "Ada baris / sheet yang tidak valid. Simpan hanya item valid sesuai pratinjau?",
                    )
                  )
                    return;
                  if (
                    await cmd(
                      "import",
                      {
                        documents: preview.documents.filter((d) => d.selected),
                      },
                      "SPK disimpan. Lanjutkan pemetaan SKU dan bahan.",
                    )
                  ) {
                    setPreview(null);
                    nav("pool");
                  }
                },
                "primary",
                {
                  disabled: busy || !preview.documents.some((d) => d.selected),
                },
              ),
              btn("Batalkan pratinjau", () => setPreview(null)),
            ),
          ),
        ),
    );
  }
  return renderImport();
};
