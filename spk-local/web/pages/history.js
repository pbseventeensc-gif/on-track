/* history page — Wellen SPK local */
window.SPKLocalPages = window.SPKLocalPages || {};
window.SPKLocalPages.history = function (ctx) {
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
  function renderHistory() {
    return panel(
      "Riwayat seluruh proses",
      table(
        ["Waktu", "Tindakan", "Referensi", "Detail"],
        s.audit
          .slice()
          .reverse()
          .map((a) =>
            h(
              "tr",
              { key: a.id },
              td(time(a.at)),
              td(a.action),
              td(h("span", { className: "mono" }, a.reference || "—")),
              td(a.detail || "—"),
            ),
          ),
      ),
    );
  }
  return renderHistory();
};
