/* print — Wellen SPK local */
(() => {
  const CANONICAL_DIVISIONS = [
    "Indoor",
    "Outdoor",
    "A3",
    "UV & Flatbed",
    "Cutting & Finishing",
  ];

  const normalizeDivisionName = (raw) => {
    const val = String(raw || "").trim();
    if (!val) return "";
    const low = val.toLowerCase();
    if (low === "all" || low === "semua" || low === "semua divisi") return "";
    if (/\b(a3|digital|konica|fuji|xerox|ricoh|indigo|docu|offset|print\s*a3)\b/.test(low)) return "A3";
    if (/\b(outdoor|allwin|flora|taimes|flexi|baliho|spanduk|solvent|ecosolvent)\b/.test(low)) return "Outdoor";
    if (/\b(uv|flatbed|swissq|swissqprint|impala|nyala|docan|dilli|jhf)\b/.test(low)) return "UV & Flatbed";
    if (/\b(cutting|laser|plotter|graphtec|summa|zund|kongberg|laminating|finishing|proofing|seaming)\b/.test(low)) return "Cutting & Finishing";
    if (/\b(indoor|sublime|sublim|latex|epson|roland|mimaki|mutoh|stiker|sticker|dtf|albatros|luster|vinyl)\b/.test(low)) return "Indoor";
    return val;
  };

  const resolveLineDivision = (s, line, lineJob) => {
    const m = lineJob && Array.isArray(s.machines)
      ? s.machines.find((x) => x.id === lineJob.machineId)
      : null;
    const combined = [m?.category, m?.division, m?.name, line?.machineRaw]
      .filter(Boolean)
      .join(" ");
    const norm = normalizeDivisionName(combined);
    return norm || String(m?.category || line?.machineRaw || "Produksi").trim() || "Produksi";
  };

  const buildOrderRows = (s, doc, jobs, isJob, activeDiv, activeMachineId, activeOperatorId) => {
    const allLines = (doc.lines || []).filter(
      (l) => !isJob || jobs.some((j) => j.lineId === l.id),
    );
    const enriched = [];
    allLines.forEach((l, idx) => {
      const activeLineJobs = jobs.filter((j) => j.lineId === l.id && j.status !== "cancelled");
      const fallbackJobs = activeLineJobs.length
        ? activeLineJobs
        : jobs.filter((j) => j.lineId === l.id).slice(0, 1);
      const jobEntries = fallbackJobs.length ? fallbackJobs : [null];
      jobEntries.forEach((lineJob, jIdx) => {
        const qtyVal = lineJob ? (lineJob.qty ?? l.qty) : l.qty;
        const divName = resolveLineDivision(s, l, lineJob);
        const assignedMachine = lineJob?.machineId && Array.isArray(s.machines)
          ? s.machines.find((x) => x.id === lineJob.machineId)
          : null;
        const assignedOperator = lineJob?.operatorId && Array.isArray(s.operators)
          ? s.operators.find((x) => x.id === lineJob.operatorId)
          : null;
        const machineName = assignedMachine?.name || l.machineRaw || divName;
        enriched.push({
          origNo: idx + 1,
          id: lineJob?.id ? `${l.id}:${lineJob.id}` : `${l.id}:${jIdx}`,
          lineId: l.id,
          jobId: lineJob?.id || "",
          machineId: assignedMachine?.id || "",
          machineName: assignedMachine?.name || "",
          machineRaw: l.machineRaw || "",
          machine: machineName,
          operatorId: assignedOperator?.id || lineJob?.operatorId || "",
          operatorName: assignedOperator?.name || "",
          division: divName,
          name: l.name || "",
          size: l.size || "",
          qty: Number(qtyVal) || 0,
          finishing: l.finishing || "",
          qrUrl:
            location.origin +
            "/spk-local/#qc?spk=" +
            encodeURIComponent(doc.id) +
            (lineJob?.id ? "&job=" + encodeURIComponent(lineJob.id) : "&line=" + (idx + 1)) +
            "&div=" +
            encodeURIComponent(divName),
          outboundQrUrl:
            location.origin +
            "/spk-local/#checker?spk=" +
            encodeURIComponent(doc.id) +
            (lineJob?.id ? "&job=" + encodeURIComponent(lineJob.id) : "&line=" + (idx + 1)) +
            "&div=" +
            encodeURIComponent(divName),
        });
      });
    });

    const opFiltered = activeOperatorId
      ? enriched.filter((r) => r.operatorId === activeOperatorId)
      : enriched;

    const divCounts = {};
    opFiltered.forEach((r) => {
      divCounts[r.division] = (divCounts[r.division] || 0) + 1;
    });
    const divFiltered = activeDiv
      ? opFiltered.filter((r) => r.division === activeDiv)
      : opFiltered;

    const machineMap = new Map();
    divFiltered.forEach((r) => {
      if (r.machineId && r.machineName) {
        const prev = machineMap.get(r.machineId);
        machineMap.set(r.machineId, {
          id: r.machineId,
          name: r.machineName,
          count: (prev?.count || 0) + 1,
        });
      }
    });
    const filtered = activeMachineId
      ? divFiltered.filter((r) => {
          if (r.machineId !== activeMachineId) return false;
          const rawDiv = normalizeDivisionName(r.machineRaw);
          const mcDiv = normalizeDivisionName(r.machineName);
          if (rawDiv && mcDiv && rawDiv !== mcDiv) return false;
          return true;
        })
      : divFiltered;
    const rows = filtered.map((r, idx) => ({ ...r, no: idx + 1 }));
    const machineSummary = [...new Set(rows.map((r) => r.machine).filter(Boolean))].join(", ");
    const operatorSummary = [...new Set(rows.map((r) => r.operatorName).filter(Boolean))].join(" / ");
    return {
      rows,
      totalLines: enriched.length,
      divCounts,
      availableMachines: [...machineMap.values()],
      machineSummary,
      operatorSummary,
      totalQty: rows.reduce((sum, r) => sum + r.qty, 0),
    };
  };

  const renderMachineCell = (r) =>
    h("div", { className: "spk-machine-name" }, r.machine || "—");

  const resolvePrinterActor = (activeOperatorObj) => {
    try {
      if (activeOperatorObj?.name) {
        return { by: activeOperatorObj.name, role: "operator" };
      }
      const roleMap = {
        super_admin: "Super Admin",
        ppic: "PPIC",
        kepala_produksi: "Kepala Produksi",
        operator: "Operator",
        qc: "Petugas QC",
        checker: "Checker",
        warehouse: "Warehouse",
        purchasing: "Purchasing",
      };
      const role = localStorage.getItem("wtrack_local_view_role") || "super_admin";
      const opName = localStorage.getItem("wellen.spk.op.selectedName.v1") || "";
      const qcName = localStorage.getItem("wellen.spk.qc.inspector.v1") || "";
      const chkName = localStorage.getItem("wellen.spk.checker.name.v1") || "";
      if (role === "operator" && opName) return { by: opName, role };
      if (role === "qc" && qcName) return { by: qcName, role };
      if (role === "checker" && chkName) return { by: chkName, role };
      return { by: roleMap[role] || role || "Admin", role };
    } catch {
      return { by: "Admin", role: "" };
    }
  };

  function SpkPrintView({
    s,
    setPrint,
    cmd,
    doc,
    jobs,
    isJob,
    initialDivision,
    initialMachineId,
    initialOperatorId,
    lockDivision,
    operatorView,
  }) {
    const defaultProof = /\bproof\b/i.test(
      `${doc.number || ""} ${doc.fileName || ""} ${doc.sourceFile || ""}`,
    );
    const [isProof, setIsProof] = React.useState(defaultProof);
    const [showItemQrs, setShowItemQrs] = React.useState(false);
    const [noteText, setNoteText] = React.useState(doc.note || "");
    const [showNoteBar, setShowNoteBar] = React.useState(false);
    const [designerText, setDesignerText] = React.useState(doc.designer || "");
    const normalizedInitDiv = normalizeDivisionName(initialDivision || "");
    const [activeDiv, setActiveDiv] = React.useState(normalizedInitDiv);
    const [activeMachineId, setActiveMachineId] = React.useState(initialMachineId || "");
    const [activeOperatorId, setActiveOperatorId] = React.useState(initialOperatorId || "");
    const activeOperatorObj = activeOperatorId && Array.isArray(s.operators)
      ? s.operators.find((u) => u.id === activeOperatorId)
      : null;

    const {
      rows,
      totalLines,
      divCounts,
      availableMachines,
      machineSummary,
      operatorSummary,
      totalQty,
    } = buildOrderRows(s, doc, jobs, isJob, activeDiv, activeMachineId, activeOperatorId);
    const availableDivs = [
      ...CANONICAL_DIVISIONS.filter((d) => divCounts[d] > 0),
      ...Object.keys(divCounts).filter((d) => !CANONICAL_DIVISIONS.includes(d)),
    ];
    const pickedMachineObj = availableMachines.find((m) => m.id === activeMachineId);
    const qrValue =
      location.origin +
      "/spk-local/#qc?spk=" +
      encodeURIComponent(doc.id) +
      (isJob && jobs[0] ? "&job=" + encodeURIComponent(jobs[0].id) : "") +
      (activeDiv ? "&div=" + encodeURIComponent(activeDiv) : "");
    const outboundQrValue =
      location.origin +
      "/spk-local/#checker?spk=" +
      encodeURIComponent(doc.id) +
      (isJob && jobs[0] ? "&job=" + encodeURIComponent(jobs[0].id) : "") +
      (activeDiv ? "&div=" + encodeURIComponent(activeDiv) : "");

    const renderSheet = (keySuffix) =>
      h(
        "div",
        { className: "spk-print-sheet" },
        h(
          "div",
          { className: "spk-print-top" },
          h(
            "div",
            { className: "spk-print-brand" },
            h("img", {
              src: "/spk-local/vendor/wellen-print-logo.jpg",
              alt: "Wellen Print",
              className: "spk-print-logo",
            }),
            h(
              "div",
              { className: "spk-print-customer" },
              h("span", { className: "spk-print-label" }, "Nama Pemberi Kerja :"),
              h("strong", { className: "spk-print-customer-val" }, doc.customer || "—"),
            ),
          ),
          h(
            "div",
            { className: "spk-print-topright" },
            h(
              "div",
              { className: "spk-print-docno" },
              h("div", { className: "spk-print-number" }, doc.number || "—"),
              (activeDiv || pickedMachineObj || machineSummary) &&
                h(
                  "div",
                  { className: "spk-print-div-badge" },
                  [
                    activeDiv ? `Divisi: ${activeDiv}` : null,
                    pickedMachineObj
                      ? `Mesin: ${pickedMachineObj.name}`
                      : machineSummary
                        ? `Mesin: ${machineSummary}`
                        : null,
                    activeDiv || pickedMachineObj || activeOperatorId ? `(${rows.length}/${totalLines} item)` : null,
                  ]
                    .filter(Boolean)
                    .join(" · "),
                ),
              isProof && h("div", { className: "spk-print-proof" }, "PROOF"),
            ),
            h(
              "div",
              { className: "spk-print-qr" },
              h(QR, { key: qrValue + ":" + keySuffix, value: qrValue, size: 70 }),
            ),
          ),
        ),
        h(
          "table",
          { className: "spk-print-table" },
          h(
            "thead",
            null,
            h(
              "tr",
              null,
              h("th", { className: "col-no" }, "No."),
              h("th", { className: "col-mesin" }, "Mesin"),
              h("th", { className: "col-nama" }, "Nama Barang"),
              h("th", { className: "col-ukuran" }, "Ukuran"),
              h("th", { className: "col-qty" }, "Qty"),
              h("th", { className: "col-fin" }, "Finishing"),
            ),
          ),
          h(
            "tbody",
            null,
            ...rows.map((r) =>
              h(
                "tr",
                { key: r.id, className: "spk-item-row" },
                h("td", { className: "col-no" }, r.no),
                h("td", { className: "col-mesin" }, renderMachineCell(r)),
                h("td", { className: "col-nama" }, r.name),
                h("td", { className: "col-ukuran" }, r.size),
                h("td", { className: "col-qty" }, fmt(r.qty)),
                h("td", { className: "col-fin" }, r.finishing),
              ),
            ),
            noteText.trim() &&
              h(
                "tr",
                { className: "spk-meta-row" },
                h("td", { className: "col-no" }, ""),
                h("td", { className: "col-mesin spk-meta-key" }, "Note"),
                h("td", { className: "col-nama spk-meta-val" }, ": ", noteText.trim()),
                h("td", { className: "col-ukuran" }, ""),
                h("td", { className: "col-qty" }, ""),
                h("td", { className: "col-fin" }, ""),
              ),
            doc.deadline &&
              h(
                "tr",
                { className: "spk-meta-row" },
                h("td", { className: "col-no" }, ""),
                h("td", { className: "col-mesin spk-meta-key" }, "Deadline"),
                h("td", { className: "col-nama spk-meta-val" }, ": ", doc.deadline),
                h("td", { className: "col-ukuran" }, ""),
                h("td", { className: "col-qty" }, ""),
                h("td", { className: "col-fin" }, ""),
              ),
            h(
              "tr",
              { className: "spk-spacer-row" },
              h("td", { className: "col-no" }, ""),
              h("td", { className: "col-mesin" }, ""),
              h("td", { className: "col-nama" }, ""),
              h("td", { className: "col-ukuran" }, ""),
              h("td", { className: "col-qty" }, ""),
              h("td", { className: "col-fin" }, ""),
            ),
          ),
          h(
            "tfoot",
            null,
            h(
              "tr",
              { className: "spk-total-row" },
              h("td", { className: "col-no" }, ""),
              h("td", { className: "col-mesin" }, ""),
              h("td", { className: "col-nama" }, ""),
              h("td", { className: "col-ukuran spk-total-label" }, "Total"),
              h("td", { className: "col-qty spk-total-qty" }, fmt(totalQty)),
              h("td", { className: "col-fin" }, ""),
            ),
          ),
        ),
        h(
          "div",
          { className: "spk-print-footer" },
          h(
            "div",
            { className: "spk-print-meta" },
            h(
              "div",
              null,
              h("span", null, "Nama File"),
              h("span", null, ": ", doc.fileName || "—"),
            ),
            h(
              "div",
              null,
              h("span", null, "Tgl"),
              h("span", null, ": ", doc.date || doc.at?.slice(0, 10) || "—"),
            ),
            h(
              "div",
              null,
              h("span", null, "Mesin"),
              h("span", null, ": ", machineSummary || "—"),
            ),
            h(
              "div",
              null,
              h("span", null, "Invoice"),
              h("span", null, ": ", doc.invoice || "—"),
            ),
          ),
          h(
            "div",
            { className: "spk-print-signs" },
            [
              { role: "Desain Oleh", name: designerText.trim() },
              { role: "Dibuat Oleh", name: doc.createdBy || "" },
              { role: "Operator", name: activeOperatorObj?.name || operatorSummary || doc.operatorName || "" },
              { role: "Diperiksa Oleh", name: doc.checkedBy || "" },
              { role: "Disetujui Oleh", name: doc.approvedBy || "" },
            ].map((sig) =>
              h(
                "div",
                { key: sig.role, className: "spk-sign-col" },
                h("div", { className: "spk-sign-role" }, sig.role),
                h(
                  "div",
                  { className: "spk-sign-line" },
                  "(",
                  h("span", { className: sig.name ? "has-name" : "" }, sig.name),
                  ")",
                ),
              ),
            ),
          ),
        ),
        showItemQrs &&
          h(
            "div",
            { className: "spk-item-qr-strip" },
            h("div", { className: "spk-item-qr-heading" }, "QR QC & OUTBOUND PER BARIS ITEM — " + doc.number),
            h(
              "div",
              { className: "spk-item-qr-grid" },
              rows.map((r) =>
                h(
                  "div",
                  { key: r.id, className: "spk-item-qr-card" },
                  h(
                    "div",
                    { className: "spk-item-qr-box" },
                    h(QR, { key: r.qrUrl + ":" + keySuffix, value: r.qrUrl, size: 58 }),
                  ),
                  h(
                    "div",
                    { className: "spk-item-qr-info" },
                    h("strong", null, `#${r.no} · ${r.machine || r.division} (${r.division})`),
                    h("div", { className: "spk-item-qr-name" }, r.name),
                    h("small", null, `Qty ${fmt(r.qty)}${r.size ? " · " + r.size : ""}`),
                  ),
                ),
              ),
            ),
          ),
      );

    return h(
      React.Fragment,
      null,
      h(
        "div",
        { className: "overlay" },
        h(
          "section",
          { className: "modal spk-print-modal" },
          h(
            "div",
            { className: "panel-head row between spk-print-head" },
            h(
              "h2",
              { className: "spk-print-title" },
              "Pratinjau Cetak SPK · " +
                doc.number +
                (activeDiv ? " · " + activeDiv : "") +
                (pickedMachineObj ? " · " + pickedMachineObj.name : ""),
            ),
            h(
              "div",
              { className: "spk-print-actions" },
              h(
                "button",
                {
                  type: "button",
                  className: `spk-icon-act${isProof ? " is-active" : ""}`,
                  title: "SPK Proof",
                  "aria-label": "SPK Proof",
                  "aria-pressed": isProof,
                  onClick: () => setIsProof((v) => !v),
                },
                h(
                  "svg",
                  { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" },
                  h("path", { d: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" }),
                  h("path", { d: "M9 12l2 2 4-4" }),
                ),
              ),
              h(
                "button",
                {
                  type: "button",
                  className: `spk-icon-act${showItemQrs ? " is-active" : ""}`,
                  title: "QR per Item",
                  "aria-label": "QR per Item",
                  "aria-pressed": showItemQrs,
                  onClick: () => setShowItemQrs((v) => !v),
                },
                h(
                  "svg",
                  { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" },
                  h("rect", { x: 3, y: 3, width: 7, height: 7, rx: 1 }),
                  h("rect", { x: 14, y: 3, width: 7, height: 7, rx: 1 }),
                  h("rect", { x: 3, y: 14, width: 7, height: 7, rx: 1 }),
                  h("path", { d: "M14 14h3v3h-3zM18 18h3v3h-3zM14 19h2M19 14h2" }),
                ),
              ),
              h(
                "button",
                {
                  type: "button",
                  className: `spk-icon-act${showNoteBar || noteText ? " is-active" : ""}`,
                  title: "Catatan & Nama Design",
                  "aria-label": "Catatan & Nama Design",
                  onClick: () => setShowNoteBar((v) => !v),
                },
                h(
                  "svg",
                  { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" },
                  h("path", { d: "M12 20h9" }),
                  h("path", { d: "M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" }),
                ),
                noteText ? h("span", { className: "spk-icon-dot" }) : null,
              ),
              h("span", { className: "spk-icon-sep" }),
              h(
                "button",
                {
                  type: "button",
                  className: "spk-icon-act spk-icon-print",
                  title: "Cetak / Simpan PDF",
                  "aria-label": "Cetak / Simpan PDF",
                  disabled: rows.length === 0,
                  onClick: async () => {
                    if (typeof cmd === "function" && doc?.id) {
                      const actor = resolvePrinterActor(activeOperatorObj);
                      try {
                        await cmd(
                          "recordSpkPrint",
                          {
                            orderIds: [doc.id],
                            by: actor.by,
                            role: actor.role,
                            division: activeDiv || "",
                            machine: pickedMachineObj?.name || "",
                          },
                          "",
                        );
                      } catch {}
                    }
                    window.print();
                  },
                },
                h(
                  "svg",
                  { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" },
                  h("polyline", { points: "6 9 6 2 18 2 18 9" }),
                  h("path", { d: "M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" }),
                  h("rect", { x: 6, y: 14, width: 12, height: 8 }),
                ),
              ),
              h(
                "button",
                {
                  type: "button",
                  className: "spk-icon-act spk-icon-close",
                  title: "Tutup",
                  "aria-label": "Tutup",
                  onClick: () => setPrint(null),
                },
                h(
                  "svg",
                  { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" },
                  h("line", { x1: 18, y1: 6, x2: 6, y2: 18 }),
                  h("line", { x1: 6, y1: 6, x2: 18, y2: 18 }),
                ),
              ),
            ),
          ),
          h(
            "div",
            { className: "body" },
            Array.isArray(doc.printLogs) &&
              doc.printLogs.length > 0 &&
              h(
                "div",
                {
                  style: {
                    marginBottom: 10,
                    padding: "7px 12px",
                    borderRadius: 8,
                    background: "#EFF8FF",
                    border: "1px solid #B2DDFF",
                    fontSize: 12,
                    color: "#175CD3",
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 8,
                    alignItems: "center",
                    justifyContent: "space-between",
                  },
                },
                h(
                  "strong",
                  null,
                  `Riwayat Cetak (${doc.printLogs.length}×): `,
                  h(
                    "span",
                    { style: { fontWeight: 500 } },
                    doc.printLogs
                      .slice(0, 3)
                      .map((lg) => {
                        const tStr = lg.at
                          ? new Date(lg.at).toLocaleString("id-ID", {
                              timeZone: "Asia/Jakarta",
                              day: "2-digit",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "";
                        return `${lg.by || "Admin"}${lg.division ? " (" + lg.division + ")" : ""} · ${tStr}`;
                      })
                      .join("  |  "),
                  ),
                ),
              ),
            showNoteBar &&
              h(
                "div",
                { className: "spk-print-note-bar spk-print-note-compact" },
                h("input", {
                  type: "text",
                  value: noteText,
                  placeholder: "Catatan opsional…",
                  onChange: (e) => setNoteText(e.target.value),
                }),
                h("input", {
                  type: "text",
                  value: designerText,
                  placeholder: "Nama Design…",
                  style: { maxWidth: 200 },
                  onChange: (e) => setDesignerText(e.target.value),
                }),
              ),
            rows.length === 0
              ? h(
                  "div",
                  { className: "spk-print-preview-frame spk-print-empty" },
                  `Tidak ada item untuk divisi ${activeDiv || "terpilih"} pada SPK ${doc.number}.`,
                )
              : h("div", { className: "spk-print-preview-frame" }, renderSheet("preview")),
          ),
        ),
      ),
      rows.length > 0 &&
        h("article", { className: "print-area spk-print-only" }, renderSheet("print")),
    );
  }

  function BatchSpkPrintView({
    s,
    setPrint,
    cmd,
    docs,
    initialDivision,
    initialMachineId,
    initialOperatorId,
    lockDivision,
    operatorView,
  }) {
    const [batchMode, setBatchMode] = React.useState("combined"); // "combined" | "pages"
    const [noteText, setNoteText] = React.useState("");
    const [showNoteBar, setShowNoteBar] = React.useState(false);
    const [activeOperatorId] = React.useState(initialOperatorId || "");

    const allDivCounts = {};
    let grandTotalLines = 0;
    const perDocAll = docs.map((doc) => {
      const jobs = s.jobs.filter((j) => j.orderId === doc.id);
      const built = buildOrderRows(s, doc, jobs, false, "", "", activeOperatorId);
      grandTotalLines += built.rows.length;
      Object.entries(built.divCounts).forEach(([d, c]) => {
        allDivCounts[d] = (allDivCounts[d] || 0) + c;
      });
      return { doc, jobs };
    });
    const availableDivs = [
      ...CANONICAL_DIVISIONS.filter((d) => allDivCounts[d] > 0),
      ...Object.keys(allDivCounts).filter((d) => !CANONICAL_DIVISIONS.includes(d)),
    ];
    const normalizedInit = normalizeDivisionName(initialDivision || "");
    const defaultDiv =
      normalizedInit ||
      (operatorView && activeOperatorId ? "" : availableDivs[0] || "");
    const [activeDiv, setActiveDiv] = React.useState(defaultDiv);
    const [activeMachineId, setActiveMachineId] = React.useState(initialMachineId || "");

    const batchMachineMap = new Map();
    perDocAll.forEach(({ doc, jobs }) => {
      const divBuilt = buildOrderRows(s, doc, jobs, false, activeDiv, "", activeOperatorId);
      divBuilt.availableMachines.forEach((m) => {
        const prev = batchMachineMap.get(m.id);
        batchMachineMap.set(m.id, {
          id: m.id,
          name: m.name,
          count: (prev?.count || 0) + m.count,
        });
      });
    });
    const batchAvailableMachines = [...batchMachineMap.values()];
    const pickedBatchMachine = batchAvailableMachines.find((m) => m.id === activeMachineId);

    const matchedDocs = perDocAll
      .map(({ doc, jobs }) => {
        const built = buildOrderRows(s, doc, jobs, false, activeDiv, activeMachineId, activeOperatorId);
        return { doc, jobs, ...built };
      })
      .filter((entry) => entry.rows.length > 0);

    const combinedRows = [];
    matchedDocs.forEach((entry) => {
      entry.rows.forEach((r) => {
        combinedRows.push({
          ...r,
          batchNo: combinedRows.length + 1,
          spkNumber: entry.doc.number || "—",
          customer: entry.doc.customer || "—",
          deadline: entry.doc.deadline || "—",
          fileName: entry.doc.fileName || "",
        });
      });
    });
    const combinedTotalQty = combinedRows.reduce((sum, r) => sum + r.qty, 0);
    const batchMachineSummary = [...new Set(combinedRows.map((r) => r.machine).filter(Boolean))].join(", ");
    const batchOperatorSummary = [...new Set(combinedRows.map((r) => r.operatorName).filter(Boolean))].join(" / ");
    const todayStr = new Date().toISOString().slice(0, 10);
    const batchQrValue =
      location.origin +
      "/spk-local/#qc?batch=" +
      encodeURIComponent(matchedDocs.map((m) => m.doc.number).join(",")) +
      (activeDiv ? "&div=" + encodeURIComponent(activeDiv) : "");

    const renderCombinedSheet = (keySuffix) =>
      h(
        "div",
        { className: "spk-print-sheet spk-batch-sheet" },
        h(
          "div",
          { className: "spk-print-top" },
          h(
            "div",
            { className: "spk-print-brand" },
            h("img", {
              src: "/spk-local/vendor/wellen-print-logo.jpg",
              alt: "Wellen Print",
              className: "spk-print-logo",
            }),
            h(
              "div",
              { className: "spk-print-customer" },
              h("span", { className: "spk-print-label" }, "Rekap Produksi :"),
              h(
                "strong",
                { className: "spk-print-customer-val" },
                [
                  activeDiv ? `Divisi ${activeDiv}` : "Semua Divisi",
                  pickedBatchMachine
                    ? pickedBatchMachine.name
                    : batchMachineSummary
                      ? batchMachineSummary
                      : null,
                ]
                  .filter(Boolean)
                  .join(" · "),
              ),
            ),
          ),
          h(
            "div",
            { className: "spk-print-topright" },
            h(
              "div",
              { className: "spk-print-docno" },
              h("div", { className: "spk-print-number" }, "Batch SPK"),
              h(
                "div",
                { className: "spk-print-div-badge" },
                `${matchedDocs.length} SPK · ${combinedRows.length} item · ${todayStr}`,
              ),
            ),
            h(
              "div",
              { className: "spk-print-qr" },
              h(QR, { key: batchQrValue + ":" + keySuffix, value: batchQrValue, size: 70 }),
            ),
          ),
        ),
        h(
          "table",
          { className: "spk-print-table spk-batch-table" },
          h(
            "thead",
            null,
            h(
              "tr",
              null,
              h("th", { className: "col-no" }, "No."),
              h("th", { className: "col-spk" }, "No. SPK"),
              h("th", { className: "col-cust" }, "Customer"),
              h("th", { className: "col-mesin" }, "Mesin"),
              h("th", { className: "col-nama" }, "Nama Barang"),
              h("th", { className: "col-ukuran" }, "Ukuran"),
              h("th", { className: "col-qty" }, "Qty"),
              h("th", { className: "col-fin" }, "Finishing"),
              h("th", { className: "col-dl" }, "Deadline"),
            ),
          ),
          h(
            "tbody",
            null,
            ...combinedRows.map((r) =>
              h(
                "tr",
                { key: r.spkNumber + ":" + r.id, className: "spk-item-row" },
                h("td", { className: "col-no" }, r.batchNo),
                h("td", { className: "col-spk" }, r.spkNumber),
                h("td", { className: "col-cust" }, r.customer),
                h("td", { className: "col-mesin" }, renderMachineCell(r)),
                h("td", { className: "col-nama" }, r.name),
                h("td", { className: "col-ukuran" }, r.size),
                h("td", { className: "col-qty" }, fmt(r.qty)),
                h("td", { className: "col-fin" }, r.finishing),
                h("td", { className: "col-dl" }, r.deadline),
              ),
            ),
            noteText.trim() &&
              h(
                "tr",
                { className: "spk-meta-row" },
                h("td", { className: "col-no" }, ""),
                h("td", { className: "col-spk spk-meta-key" }, "Note"),
                h(
                  "td",
                  { colSpan: 7, className: "spk-meta-val" },
                  ": ",
                  noteText.trim(),
                ),
              ),
          ),
          h(
            "tfoot",
            null,
            h(
              "tr",
              { className: "spk-total-row" },
              h("td", { colSpan: 6, className: "spk-total-label" }, "Total Qty"),
              h("td", { className: "col-qty spk-total-qty" }, fmt(combinedTotalQty)),
              h("td", { colSpan: 2 }, `${matchedDocs.length} SPK`),
            ),
          ),
        ),
        h(
          "div",
          { className: "spk-print-footer" },
          h(
            "div",
            { className: "spk-print-meta" },
            h(
              "div",
              null,
              h("span", null, "Divisi"),
              h("span", null, ": ", activeDiv || "Semua Divisi"),
            ),
            h(
              "div",
              null,
              h("span", null, "Mesin"),
              h("span", null, ": ", batchMachineSummary || "—"),
            ),
            h(
              "div",
              null,
              h("span", null, "Tgl Cetak"),
              h("span", null, ": ", todayStr),
            ),
          ),
          h(
            "div",
            { className: "spk-print-signs", style: { gridTemplateColumns: "repeat(3, minmax(0, 1fr))" } },
            [
              { role: "Leader Produksi", name: "" },
              { role: "Operator", name: batchOperatorSummary },
              { role: "QC / Checker", name: "" },
            ].map((sig) =>
              h(
                "div",
                { key: sig.role, className: "spk-sign-col" },
                h("div", { className: "spk-sign-role" }, sig.role),
                h(
                  "div",
                  { className: "spk-sign-line" },
                  "(",
                  h("span", { className: sig.name ? "has-name" : "" }, sig.name),
                  ")",
                ),
              ),
            ),
          ),
        ),
      );

    const renderPerSpkSheets = (keySuffix) =>
      h(
        "div",
        { className: "spk-batch-pages" },
        ...matchedDocs.map((entry, idx) => {
          const { doc, rows, totalLines, totalQty, machineSummary, operatorSummary } = entry;
          const docQr =
            location.origin +
            "/spk-local/#qc?spk=" +
            encodeURIComponent(doc.id) +
            (activeDiv ? "&div=" + encodeURIComponent(activeDiv) : "");
          const docOutboundQr =
            location.origin +
            "/spk-local/#checker?spk=" +
            encodeURIComponent(doc.id) +
            (activeDiv ? "&div=" + encodeURIComponent(activeDiv) : "");
          const isLast = idx === matchedDocs.length - 1;
          return h(
            "div",
            {
              key: doc.id + ":" + keySuffix,
              className: "spk-print-sheet" + (isLast ? "" : " spk-print-page-break"),
            },
            h(
              "div",
              { className: "spk-print-top" },
              h(
                "div",
                { className: "spk-print-brand" },
                h("img", {
                  src: "/spk-local/vendor/wellen-print-logo.jpg",
                  alt: "Wellen Print",
                  className: "spk-print-logo",
                }),
                h(
                  "div",
                  { className: "spk-print-customer" },
                  h("span", { className: "spk-print-label" }, "Nama Pemberi Kerja :"),
                  h("strong", { className: "spk-print-customer-val" }, doc.customer || "—"),
                ),
              ),
              h(
                "div",
                { className: "spk-print-topright" },
                h(
                  "div",
                  { className: "spk-print-docno" },
                  h("div", { className: "spk-print-number" }, doc.number || "—"),
                  (activeDiv || machineSummary) &&
                    h(
                      "div",
                      { className: "spk-print-div-badge" },
                      [
                        activeDiv ? `Divisi: ${activeDiv}` : null,
                        machineSummary ? `Mesin: ${machineSummary}` : null,
                        activeDiv || activeMachineId ? `(${rows.length}/${totalLines} item)` : null,
                      ]
                        .filter(Boolean)
                        .join(" · "),
                    ),
                ),
                h(
                  "div",
                  { className: "spk-print-qr" },
                  h(QR, { key: docQr + ":" + keySuffix, value: docQr, size: 70 }),
                ),
              ),
            ),
            h(
              "table",
              { className: "spk-print-table" },
              h(
                "thead",
                null,
                h(
                  "tr",
                  null,
                  h("th", { className: "col-no" }, "No."),
                  h("th", { className: "col-mesin" }, "Mesin"),
                  h("th", { className: "col-nama" }, "Nama Barang"),
                  h("th", { className: "col-ukuran" }, "Ukuran"),
                  h("th", { className: "col-qty" }, "Qty"),
                  h("th", { className: "col-fin" }, "Finishing"),
                ),
              ),
              h(
                "tbody",
                null,
                ...rows.map((r) =>
                  h(
                    "tr",
                    { key: r.id, className: "spk-item-row" },
                    h("td", { className: "col-no" }, r.no),
                    h("td", { className: "col-mesin" }, renderMachineCell(r)),
                    h("td", { className: "col-nama" }, r.name),
                    h("td", { className: "col-ukuran" }, r.size),
                    h("td", { className: "col-qty" }, fmt(r.qty)),
                    h("td", { className: "col-fin" }, r.finishing),
                  ),
                ),
                (noteText.trim() || doc.note) &&
                  h(
                    "tr",
                    { className: "spk-meta-row" },
                    h("td", { className: "col-no" }, ""),
                    h("td", { className: "col-mesin spk-meta-key" }, "Note"),
                    h(
                      "td",
                      { className: "col-nama spk-meta-val" },
                      ": ",
                      noteText.trim() || doc.note,
                    ),
                    h("td", { className: "col-ukuran" }, ""),
                    h("td", { className: "col-qty" }, ""),
                    h("td", { className: "col-fin" }, ""),
                  ),
                doc.deadline &&
                  h(
                    "tr",
                    { className: "spk-meta-row" },
                    h("td", { className: "col-no" }, ""),
                    h("td", { className: "col-mesin spk-meta-key" }, "Deadline"),
                    h("td", { className: "col-nama spk-meta-val" }, ": ", doc.deadline),
                    h("td", { className: "col-ukuran" }, ""),
                    h("td", { className: "col-qty" }, ""),
                    h("td", { className: "col-fin" }, ""),
                  ),
                h(
                  "tr",
                  { className: "spk-spacer-row" },
                  h("td", { className: "col-no" }, ""),
                  h("td", { className: "col-mesin" }, ""),
                  h("td", { className: "col-nama" }, ""),
                  h("td", { className: "col-ukuran" }, ""),
                  h("td", { className: "col-qty" }, ""),
                  h("td", { className: "col-fin" }, ""),
                ),
              ),
              h(
                "tfoot",
                null,
                h(
                  "tr",
                  { className: "spk-total-row" },
                  h("td", { className: "col-no" }, ""),
                  h("td", { className: "col-mesin" }, ""),
                  h("td", { className: "col-nama" }, ""),
                  h("td", { className: "col-ukuran spk-total-label" }, "Total"),
                  h("td", { className: "col-qty spk-total-qty" }, fmt(totalQty)),
                  h("td", { className: "col-fin" }, ""),
                ),
              ),
            ),
            h(
              "div",
              { className: "spk-print-footer" },
              h(
                "div",
                { className: "spk-print-meta" },
                h("div", null, h("span", null, "Nama File"), h("span", null, ": ", doc.fileName || "—")),
                h("div", null, h("span", null, "Tgl"), h("span", null, ": ", doc.date || doc.at?.slice(0, 10) || "—")),
                h("div", null, h("span", null, "Mesin"), h("span", null, ": ", machineSummary || "—")),
                h("div", null, h("span", null, "Invoice"), h("span", null, ": ", doc.invoice || "—")),
              ),
              h(
                "div",
                { className: "spk-print-signs" },
                [
                  { role: "Desain Oleh", name: doc.designer || "" },
                  { role: "Dibuat Oleh", name: doc.createdBy || "" },
                  { role: "Operator", name: activeOperatorObj?.name || operatorSummary || doc.operatorName || "" },
                  { role: "Diperiksa Oleh", name: doc.checkedBy || "" },
                  { role: "Disetujui Oleh", name: doc.approvedBy || "" },
                ].map((sig) =>
                  h(
                    "div",
                    { key: sig.role, className: "spk-sign-col" },
                    h("div", { className: "spk-sign-role" }, sig.role),
                    h(
                      "div",
                      { className: "spk-sign-line" },
                      "(",
                      h("span", { className: sig.name ? "has-name" : "" }, sig.name),
                      ")",
                    ),
                  ),
                ),
              ),
            ),
          );
        }),
      );

    const renderBody = (keySuffix) =>
      batchMode === "combined"
        ? renderCombinedSheet(keySuffix)
        : renderPerSpkSheets(keySuffix);

    return h(
      React.Fragment,
      null,
      h(
        "div",
        { className: "overlay" },
        h(
          "section",
          { className: "modal spk-print-modal" },
          h(
            "div",
            { className: "panel-head row between spk-print-head" },
            h(
              "h2",
              { className: "spk-print-title" },
              `Batch Print SPK (${matchedDocs.length}/${docs.length} SPK)${activeDiv ? " · " + activeDiv : ""}${pickedBatchMachine ? " · " + pickedBatchMachine.name : ""}`,
            ),
            h(
              "div",
              { className: "spk-print-actions" },
              h(
                "div",
                { className: "spk-mode-seg", role: "group", "aria-label": "Format Cetak" },
                h(
                  "button",
                  {
                    type: "button",
                    className: `spk-icon-act${batchMode === "combined" ? " is-active" : ""}`,
                    title: "Rekap Batch (1 Lembar)",
                    "aria-label": "Rekap Batch (1 Lembar)",
                    onClick: () => setBatchMode("combined"),
                  },
                  h(
                    "svg",
                    { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" },
                    h("rect", { x: 4, y: 3, width: 16, height: 18, rx: 2 }),
                    h("line", { x1: 8, y1: 8, x2: 16, y2: 8 }),
                    h("line", { x1: 8, y1: 12, x2: 16, y2: 12 }),
                    h("line", { x1: 8, y1: 16, x2: 13, y2: 16 }),
                  ),
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: `spk-icon-act${batchMode === "pages" ? " is-active" : ""}`,
                    title: `1 Halaman per SPK (${matchedDocs.length} hal)`,
                    "aria-label": `1 Halaman per SPK (${matchedDocs.length} hal)`,
                    onClick: () => setBatchMode("pages"),
                  },
                  h(
                    "svg",
                    { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" },
                    h("rect", { x: 8, y: 2, width: 12, height: 16, rx: 2 }),
                    h("path", { d: "M4 6v14a2 2 0 0 0 2 2h10" }),
                  ),
                ),
              ),
              h(
                "button",
                {
                  type: "button",
                  className: `spk-icon-act${showNoteBar || noteText ? " is-active" : ""}`,
                  title: "Catatan batch produksi",
                  "aria-label": "Catatan batch produksi",
                  onClick: () => setShowNoteBar((v) => !v),
                },
                h(
                  "svg",
                  { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" },
                  h("path", { d: "M12 20h9" }),
                  h("path", { d: "M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" }),
                ),
                noteText ? h("span", { className: "spk-icon-dot" }) : null,
              ),
              h("span", { className: "spk-icon-sep" }),
              h(
                "button",
                {
                  type: "button",
                  className: "spk-icon-act spk-icon-print",
                  title: "Cetak / Simpan PDF",
                  "aria-label": "Cetak / Simpan PDF",
                  disabled: combinedRows.length === 0,
                  onClick: async () => {
                    if (typeof cmd === "function" && matchedDocs.length) {
                      const actor = resolvePrinterActor(activeOperatorObj);
                      try {
                        await cmd(
                          "recordSpkPrint",
                          {
                            orderIds: matchedDocs.map((e) => e.doc.id).filter(Boolean),
                            by: actor.by,
                            role: actor.role,
                            division: activeDiv || "",
                            machine: pickedBatchMachine?.name || "",
                          },
                          "",
                        );
                      } catch {}
                    }
                    window.print();
                  },
                },
                h(
                  "svg",
                  { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" },
                  h("polyline", { points: "6 9 6 2 18 2 18 9" }),
                  h("path", { d: "M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" }),
                  h("rect", { x: 6, y: 14, width: 12, height: 8 }),
                ),
              ),
              h(
                "button",
                {
                  type: "button",
                  className: "spk-icon-act spk-icon-close",
                  title: "Tutup",
                  "aria-label": "Tutup",
                  onClick: () => setPrint(null),
                },
                h(
                  "svg",
                  { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" },
                  h("line", { x1: 18, y1: 6, x2: 6, y2: 18 }),
                  h("line", { x1: 6, y1: 6, x2: 18, y2: 18 }),
                ),
              ),
            ),
          ),
          h(
            "div",
            { className: "body" },
            showNoteBar &&
              h(
                "div",
                { className: "spk-print-note-bar spk-print-note-compact" },
                h("input", {
                  type: "text",
                  value: noteText,
                  placeholder: "Catatan batch produksi (opsional)…",
                  onChange: (e) => setNoteText(e.target.value),
                }),
              ),
            combinedRows.length === 0
              ? h(
                  "div",
                  { className: "spk-print-preview-frame spk-print-empty" },
                  `Tidak ada item divisi ${activeDiv || "terpilih"} pada ${docs.length} SPK yang dipilih.`,
                )
              : h("div", { className: "spk-print-preview-frame" }, renderBody("preview")),
          ),
        ),
      ),
      combinedRows.length > 0 &&
        h("article", { className: "print-area spk-print-only" }, renderBody("print")),
    );
  }

  window.SPKLocalPrint = function (ctx) {
    const {
      s,
      print,
      setPrint,
      cmd,
      material,
      order,
      poSummary,
    } = ctx;

    if (!print) return null;
    if (print.type === "batch") {
      const ids = Array.isArray(print.ids) ? print.ids : [];
      const docs = ids.map((id) => order(id)).filter(Boolean);
      if (!docs.length) return null;
      return h(BatchSpkPrintView, {
        key:
          "batch:" +
          ids.join(",") +
          ":" +
          (print.division || "") +
          ":" +
          (print.machineId || "") +
          ":" +
          (print.operatorId || ""),
        s,
        setPrint,
        cmd,
        docs,
        initialDivision: print.division || "",
        initialMachineId: print.machineId || "",
        initialOperatorId: print.operatorId || "",
        lockDivision: !!print.lockDivision,
        operatorView: !!print.operatorView,
      });
    }
    let doc =
      print.type === "po"
        ? s.pos.find((p) => p.id === print.id)
        : print.type === "job"
          ? order(s.jobs.find((j) => j.id === print.id)?.orderId)
          : order(print.id);
    if (!doc) return null;

    if (print.type !== "po") {
      const jobs =
        print.type === "job"
          ? s.jobs.filter((j) => j.id === print.id)
          : s.jobs.filter((j) => j.orderId === doc.id);
      return h(SpkPrintView, {
        key:
          doc.id +
          ":" +
          print.type +
          ":" +
          (print.division || "") +
          ":" +
          (print.machineId || "") +
          ":" +
          (print.operatorId || ""),
        s,
        setPrint,
        cmd,
        doc,
        jobs,
        isJob: print.type === "job",
        initialDivision: print.division || "",
        initialMachineId: print.machineId || "",
        initialOperatorId: print.operatorId || "",
        lockDivision: !!print.lockDivision,
        operatorView: !!print.operatorView,
      });
    }

    const qrValue = location.origin + "/spk-local/#purchasing";
    const total = poSummary(doc);
    const body = h(
      React.Fragment,
      null,
      h("p", null, "Supplier: ", doc.supplier, " · ", doc.email),
      h(
        "p",
        null,
        "Tanggal: ",
        time(doc.at),
        " · Dibutuhkan: ",
        doc.deliveryDate,
      ),
      h("p", null, "Alamat kirim: ", doc.address),
      table(
        ["SKU / bahan", "Qty", "Satuan", "Harga", "Jumlah"],
        doc.lines.map((l) =>
          h(
            "tr",
            { key: l.materialId },
            td(
              material(l.materialId)?.sku,
              " / ",
              material(l.materialId)?.name,
            ),
            td(fmt(l.qty)),
            td(material(l.materialId)?.unit),
            td(money(l.price)),
            td(money(l.qty * l.price)),
          ),
        ),
      ),
      h(
        "p",
        null,
        "Subtotal: ",
        money(total.subtotal),
        " · Diskon: ",
        money(doc.discount),
        " · Pajak: ",
        doc.tax,
        "%",
      ),
      h("h2", null, "Total: ", money(total.total)),
      h("p", null, "Pembayaran: ", doc.terms),
      h("p", null, "Catatan: ", doc.notes),
      h("p", null, "Status: ", statusName[doc.status]),
    );
    return h(
      React.Fragment,
      null,
      h(
        "div",
        { className: "overlay" },
        h(
          "section",
          { className: "modal" },
          h(
            "div",
            { className: "panel-head row between" },
            h("h2", null, "Pratinjau cetak · " + doc.number),
            btn("Tutup", () => setPrint(null)),
          ),
          h(
            "div",
            { className: "body" },
            h(
              "p",
              null,
              "Dokumen siap dicetak ukuran A4. Pilih Save as PDF untuk menyimpan lampiran.",
            ),
            h(QR, { value: qrValue }),
            btn("Cetak / Simpan PDF", () => window.print(), "primary"),
          ),
        ),
      ),
      h(
        "article",
        { className: "print-area" },
        h(
          "div",
          { className: "print-head" },
          h(
            "div",
            null,
            h("h1", null, "WELLEN PRINT"),
            h("h2", null, "PURCHASE ORDER"),
            h("p", { className: "mono" }, doc.number),
            doc.sample && h("strong", null, "SAMPEL LOKAL"),
          ),
          h(QR, { value: qrValue }),
        ),
        body,
        h(
          "div",
          { className: "signature" },
          h("span", null, "Dibuat oleh: __________________"),
          h("span", null, "Diperiksa: __________________"),
          h("span", null, "Diterima: __________________"),
        ),
      ),
    );
  };
})();
