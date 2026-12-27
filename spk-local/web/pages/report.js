/* Per-SPK Usage Report: Material (BOM), Ink (CMYK ml/m2 Outdoor/Indoor), and Weight (kg). */
window.SPKLocalPages = window.SPKLocalPages || {};
window.SPKLocalPages.report = (ctx) => h(SpkUsageReport, { ctx });

function SpkUsageReport({ ctx }) {
  const { s, query, setQuery, product, material, cmd, busy } = ctx;
  const [dateFilter, setDateFilter] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [openIds, setOpenIds] = useState([]);
  const [showWasteConfig, setShowWasteConfig] = useState(false);
  const [draftRules, setDraftRules] = useState(() =>
    (s.wasteRules || []).map((r) => ({ ...r })),
  );
  useEffect(() => {
    if (!showWasteConfig) {
      setDraftRules((s.wasteRules || []).map((r) => ({ ...r })));
    }
  }, [s.wasteRules, showWasteConfig]);
  const isSuperAdmin = window.SPKWasteHelper?.isSuperAdmin?.() !== false;

  const INK_RATES = {
    outdoor: { C: 1.5, M: 1.5, Y: 2.5, K: 1.0 },
    indoor: { C: 0.5, M: 0.5, Y: 1.5, K: 0.5 },
  };

  const seedRatesBySku = new Map();
  const seedRatesByName = new Map();
  (window.WtrackMaterialSeed || []).forEach((m) => {
    if (m.sku && m.kgPerM2) seedRatesBySku.set(String(m.sku).toUpperCase(), Number(m.kgPerM2));
    if (m.name && m.kgPerM2) seedRatesByName.set(String(m.name).toUpperCase(), Number(m.kgPerM2));
  });

  const parseAreaM2 = (sizeStr) => {
    const raw = String(sizeStr || "").trim().toLowerCase();
    const match = raw.match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/);
    if (!match) return 0;
    const w = parseFloat(match[1].replace(",", "."));
    const len = parseFloat(match[2].replace(",", "."));
    if (!Number.isFinite(w) || !Number.isFinite(len) || w <= 0 || len <= 0) return 0;
    const factor = /\bmm\b/.test(raw) ? 1e-6 : /\bcm\b/.test(raw) ? 1e-4 : 1;
    return Math.round(w * len * factor * 10000) / 10000;
  };

  const detectCategory = (l, jobsForLine) => {
    const machineNames = jobsForLine
      .map((j) => s.machines.find((m) => m.id === j.machineId)?.name || "")
      .join(" ");
    const hay = [l.machineRaw, machineNames, l.name, l.materialRaw]
      .filter(Boolean)
      .join(" ")
      .toUpperCase();
    if (/\b(OUTDOOR|ALLWIN|512I|MATAN|FLORA|SOLVENT|FLEXY|FLEXI|FF\s*CHINA|FRONTLITE|BACKLITE)\b/.test(hay)) {
      return "outdoor";
    }
    return "indoor";
  };

  const getMaterialKgRate = (mat) => {
    if (!mat) return 0;
    const skuKey = String(mat.sku || "").toUpperCase();
    if (seedRatesBySku.has(skuKey)) return seedRatesBySku.get(skuKey);
    const baseSku = skuKey.replace(/-(?:090|120|150|220|320|510)$/, "");
    if (seedRatesBySku.has(baseSku)) return seedRatesBySku.get(baseSku);
    const nameKey = String(mat.name || "").toUpperCase();
    if (seedRatesByName.has(nameKey)) return seedRatesByName.get(nameKey);
    const baseName = nameKey.replace(/\s*\(ROLL\s[^)]+\)\s*$/i, "").trim();
    if (seedRatesByName.has(baseName)) return seedRatesByName.get(baseName);
    return 0;
  };

  const spkRows = (s.orders || [])
    .map((o) => {
      const lines = (o.lines || []).map((l) => {
        const p = product(l.productId);
        const lineJobs = (s.jobs || []).filter(
          (j) => j.lineId === l.id && j.status !== "cancelled" && j.step === 0,
        );
        const qty = lineJobs.length
          ? lineJobs.reduce((sum, j) => sum + (Number(j.qty) || 0), 0)
          : Number(l.qty) || 0;
        const unitArea = parseAreaM2(l.size);
        const totalArea = Math.round(unitArea * qty * 10000) / 10000;
        const category = detectCategory(l, lineJobs);
        const rate = INK_RATES[category];
        const ink = {
          C: Math.round(totalArea * rate.C * 100) / 100,
          M: Math.round(totalArea * rate.M * 100) / 100,
          Y: Math.round(totalArea * rate.Y * 100) / 100,
          K: Math.round(totalArea * rate.K * 100) / 100,
        };
        ink.total = Math.round((ink.C + ink.M + ink.Y + ink.K) * 100) / 100;

        const materials = (p?.bom || []).map((b) => {
          const mat = material(b.materialId);
          const mult = b.scaleByArea && unitArea > 0 ? unitArea : 1;
          const needQty = Math.round(b.perUnit * mult * qty * 10000) / 10000;
          const kgRate = getMaterialKgRate(mat);
          const weightKg = Math.round(needQty * kgRate * 1000) / 1000;
          return {
            sku: mat?.sku || "—",
            name: mat?.name || "—",
            unit: mat?.unit || "",
            qty: needQty,
            weightKg,
          };
        });
        const lineWeightKg =
          Math.round(materials.reduce((sum, m) => sum + m.weightKg, 0) * 1000) / 1000;

        return {
          line: l,
          product: p,
          qty,
          unitArea,
          totalArea,
          category,
          ink,
          materials,
          weightKg: lineWeightKg,
        };
      });

      const filteredLines = catFilter
        ? lines.filter((x) => x.category === catFilter)
        : lines;

      const sumArea =
        Math.round(filteredLines.reduce((a, b) => a + b.totalArea, 0) * 1000) / 1000;
      const sumInk = {
        C: Math.round(filteredLines.reduce((a, b) => a + b.ink.C, 0) * 100) / 100,
        M: Math.round(filteredLines.reduce((a, b) => a + b.ink.M, 0) * 100) / 100,
        Y: Math.round(filteredLines.reduce((a, b) => a + b.ink.Y, 0) * 100) / 100,
        K: Math.round(filteredLines.reduce((a, b) => a + b.ink.K, 0) * 100) / 100,
      };
      sumInk.total =
        Math.round((sumInk.C + sumInk.M + sumInk.Y + sumInk.K) * 100) / 100;
      const sumWeight =
        Math.round(filteredLines.reduce((a, b) => a + b.weightKg, 0) * 1000) / 1000;

      const matMap = new Map();
      filteredLines.forEach((ln) => {
        ln.materials.forEach((m) => {
          const key = m.sku + "|" + m.unit;
          const prev = matMap.get(key) || { ...m, qty: 0, weightKg: 0 };
          prev.qty = Math.round((prev.qty + m.qty) * 10000) / 10000;
          prev.weightKg = Math.round((prev.weightKg + m.weightKg) * 1000) / 1000;
          matMap.set(key, prev);
        });
      });

      return {
        order: o,
        lines: filteredLines,
        totalArea: sumArea,
        ink: sumInk,
        weightKg: sumWeight,
        materials: [...matMap.values()],
      };
    })
    .filter((row) => {
      if (!row.lines.length) return false;
      if (
        dateFilter &&
        row.order.date !== dateFilter &&
        row.order.at?.slice(0, 10) !== dateFilter
      ) {
        return false;
      }
      const q = (query || "").trim().toLowerCase();
      if (!q) return true;
      return [
        row.order.number,
        row.order.invoice,
        row.order.fileName,
        row.order.customer,
        ...row.lines.map((l) => l.line.name),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });

  const totals = spkRows.reduce(
    (acc, r) => {
      acc.area += r.totalArea;
      acc.C += r.ink.C;
      acc.M += r.ink.M;
      acc.Y += r.ink.Y;
      acc.K += r.ink.K;
      acc.ink += r.ink.total;
      acc.weight += r.weightKg;
      return acc;
    },
    { area: 0, C: 0, M: 0, Y: 0, K: 0, ink: 0, weight: 0 },
  );

  const isOpen = (id) => openIds.includes(id);
  const toggleOpen = (id) =>
    setOpenIds((prev) => (prev.includes(id) ? [] : [id]));

  function exportExcel() {
    if (typeof XLSX === "undefined") {
      ctx.toast("Library Excel belum tersedia.", true);
      return;
    }
    const summaryRows = [
      [
        "No. SPK",
        "Invoice",
        "Nama File",
        "Customer",
        "Tgl SPK",
        "Dateline",
        "Luas Cetak (m2)",
        "Tinta C (ml)",
        "Tinta M (ml)",
        "Tinta Y (ml)",
        "Tinta K (ml)",
        "Total Tinta (ml)",
        "Est. Berat (kg)",
        "Ringkasan Bahan",
      ],
      ...spkRows.map((r) => [
        r.order.number,
        r.order.invoice || "",
        r.order.fileName || "",
        r.order.customer || "",
        r.order.date || "",
        r.order.deadline || "",
        r.totalArea,
        r.ink.C,
        r.ink.M,
        r.ink.Y,
        r.ink.K,
        r.ink.total,
        r.weightKg,
        r.materials.map((m) => `${m.sku} ${m.name} (${m.qty} ${m.unit})`).join("; "),
      ]),
    ];
    const detailRows = [
      [
        "No. SPK",
        "Invoice",
        "Customer",
        "Item Desc",
        "SKU Barang Jadi",
        "Kategori",
        "Ukuran",
        "Qty",
        "Luas (m2)",
        "C (ml)",
        "M (ml)",
        "Y (ml)",
        "K (ml)",
        "Total Tinta (ml)",
        "Berat (kg)",
        "Bahan (BOM)",
      ],
      ...spkRows.flatMap((r) =>
        r.lines.map((ln) => [
          r.order.number,
          r.order.invoice || "",
          r.order.customer || "",
          ln.line.name,
          ln.product?.sku || "",
          ln.category.toUpperCase(),
          ln.line.size || "",
          ln.qty,
          ln.totalArea,
          ln.ink.C,
          ln.ink.M,
          ln.ink.Y,
          ln.ink.K,
          ln.ink.total,
          ln.weightKg,
          ln.materials.map((m) => `${m.sku} (${m.qty} ${m.unit})`).join("; "),
        ]),
      ),
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), "Per SPK");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(detailRows), "Rincian Item");
    XLSX.writeFile(wb, `Laporan_Pemakaian_SPK_${localDate()}.xlsx`);
  }

  const kpiCard = (iconBg, iconColor, iconName, label, value, sub) =>
    h(
      "div",
      { className: "wp-kpi-card" },
      h(
        "div",
        { className: "wp-kpi-top" },
        h(
          "span",
          {
            className: "wp-kpi-icon",
            style: { background: iconBg, color: iconColor },
          },
          svgIcon(iconName, 16, true),
        ),
        h("span", { className: "wp-kpi-label" }, label),
      ),
      h("div", { className: "wp-kpi-value" }, value),
      sub && h("div", { className: "muted", style: { fontSize: 11.5 } }, sub),
    );

  return h(
    React.Fragment,
    null,
    h(
      "div",
      { className: "wp-kpi-grid" },
      kpiCard("#EFF8FF", "#175CD3", "box", "Total SPK terlacak", spkRows.length, "Ringkasan bahan, tinta & berat"),
      kpiCard("#FFFAEB", "#B54708", "edit", "Total luas cetak", `${fmt(Math.round(totals.area * 100) / 100)} m²`, "Akumulasi P × L × Qty SPK"),
      kpiCard(
        "#FDF2FA",
        "#C11574",
        "alertCircle",
        "Total pemakaian tinta",
        `${fmt(Math.round(totals.ink * 10) / 10)} ml`,
        `C ${fmt(Math.round(totals.C * 10) / 10)} · M ${fmt(Math.round(totals.M * 10) / 10)} · Y ${fmt(Math.round(totals.Y * 10) / 10)} · K ${fmt(Math.round(totals.K * 10) / 10)} ml`,
      ),
      kpiCard("#ECFDF3", "#027A48", "checkCircle", "Total estimasi berat", `${fmt(Math.round(totals.weight * 100) / 100)} kg`, "Mengacu ke Master Berat KG/M2"),
    ),
    h(
      "div",
      { className: "notice info", style: { marginBottom: 14 } },
      "Acuan tinta: ",
      h("strong", null, "Outdoor"),
      " = C 1,5 · M 1,5 · Y 2,5 · K 1,0 ml/m² (6,5 ml/m²)  |  ",
      h("strong", null, "Indoor"),
      " = C 0,5 · M 0,5 · Y 1,5 · K 0,5 ml/m² (3,0 ml/m²).",
    ),
    panel(
      "Laporan Pemakaian Bahan, Tinta & Berat per SPK",
      h(
        React.Fragment,
        null,
        h(
          "div",
          { className: "plan-toolbar row between" },
          h(
            "div",
            { className: "row" },
            input(query, setQuery, "search", {
              placeholder: "Cari No. SPK, Invoice, Nama File, Customer…",
            }),
            input(dateFilter, setDateFilter, "date", {
              "aria-label": "Filter tanggal SPK",
            }),
            select(
              catFilter,
              setCatFilter,
              [
                { id: "outdoor", name: "Outdoor (6,5 ml/m²)" },
                { id: "indoor", name: "Indoor (3,0 ml/m²)" },
              ],
              "Semua kategori",
            ),
          ),
          h(
            "div",
            { className: "row" },
            btn("Expand All", () => setOpenIds(spkRows.map((r) => r.order.id)), "", {
              disabled: !spkRows.length || spkRows.every((r) => isOpen(r.order.id)),
            }),
            btn("Collapse All", () => setOpenIds([]), "", {
              disabled: !openIds.length,
            }),
            btn("Export Excel", exportExcel, "primary", {
              disabled: !spkRows.length,
            }),
          ),
        ),
        table(
          [
            "No. SPK",
            "Invoice / Nama File",
            "Klien",
            "LUAS (m²)",
            "Pemakaian Bahan",
            "TINTA C / M / Y / K (ml)",
            "Total Tinta",
            "Est. Berat",
          ],
          spkRows.flatMap((r) => [
            h(
              "tr",
              { key: r.order.id },
              td(
                btn(
                  (isOpen(r.order.id) ? "⌄  " : "›  ") + r.order.number,
                  () => toggleOpen(r.order.id),
                  "plan-number",
                ),
                h("div", { className: "muted" }, `${r.lines.length} item · ${r.order.date || "—"}`),
              ),
              td(
                h("span", { className: "mono" }, r.order.invoice || "—"),
                r.order.fileName &&
                  h("div", { className: "muted" }, r.order.fileName),
              ),
              td(r.order.customer || "—"),
              td(h("strong", null, `${fmt(r.totalArea)} m²`)),
              td(
                r.materials.length
                  ? r.materials.map((m) =>
                      h(
                        "div",
                        { key: m.sku + m.unit, style: { fontSize: 12 } },
                        h("span", { className: "mono" }, m.sku),
                        " · ",
                        h("strong", null, `${fmt(m.qty)} ${m.unit}`),
                      ),
                    )
                  : badge("BOM belum dipetakan", "unmapped"),
              ),
              td(
                h(
                  "span",
                  { className: "mono", style: { fontSize: 12 } },
                  `C ${fmt(r.ink.C)} · M ${fmt(r.ink.M)} · Y ${fmt(r.ink.Y)} · K ${fmt(r.ink.K)}`,
                ),
              ),
              td(h("strong", null, `${fmt(r.ink.total)} ml`)),
              td(h("strong", null, `${fmt(r.weightKg)} kg`)),
            ),
            ...(isOpen(r.order.id)
              ? [
                  h(
                    "tr",
                    { key: r.order.id + "-detail", className: "plan-detail-row" },
                    h(
                      "td",
                      { colSpan: 8 },
                      h(
                        "div",
                        { className: "plan-detail" },
                        table(
                          [
                            "Deskripsi Item / SKU",
                            "Kategori",
                            "UKURAN × QTY",
                            "LUAS (m²)",
                            "BAHAN (BOM)",
                            "C / M / Y / K (ml)",
                            "Total Tinta",
                            "Berat",
                          ],
                          r.lines.map((ln) =>
                            h(
                              "tr",
                              { key: ln.line.id },
                              td(
                                h("div", { style: { fontWeight: 500 } }, ln.line.name),
                                h("span", { className: "mono muted" }, ln.product?.sku || "—"),
                              ),
                              td(
                                badge(
                                  ln.category === "outdoor" ? "Outdoor" : "Indoor",
                                  ln.category === "outdoor" ? "short" : "ready",
                                ),
                              ),
                              td(`${ln.line.size || "—"} × ${fmt(ln.qty)}`),
                              td(`${fmt(ln.totalArea)} m²`),
                              td(
                                ln.materials.length
                                  ? ln.materials.map((m) =>
                                      h(
                                        "div",
                                        { key: m.sku, style: { fontSize: 12 } },
                                        `${m.sku} (${fmt(m.qty)} ${m.unit})`,
                                      ),
                                    )
                                  : "—",
                              ),
                              td(
                                h(
                                  "span",
                                  { className: "mono", style: { fontSize: 11.5 } },
                                  `${fmt(ln.ink.C)} / ${fmt(ln.ink.M)} / ${fmt(ln.ink.Y)} / ${fmt(ln.ink.K)}`,
                                ),
                              ),
                              td(`${fmt(ln.ink.total)} ml`),
                              td(`${fmt(ln.weightKg)} kg`),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ]
              : []),
          ]),
        ),
      ),
    ),
    // KPI Pemakaian Bahan (SPK vs Outbound) & Pengaturan Batas Waste (Super Admin)
    (() => {
      const rules = s.wasteRules || [];
      const varianceRows = [];
      (s.orders || []).forEach((o) => {
        const spkJobIds = new Set(
          (s.jobs || []).filter((j) => j.orderId === o.id).map((j) => j.id),
        );
        const machineNames = [
          ...new Set(
            (s.jobs || [])
              .filter((j) => j.orderId === o.id && j.machineId)
              .map((j) => s.machines.find((m) => m.id === j.machineId)?.name)
              .filter(Boolean),
          ),
        ];
        const operatorNames = [
          ...new Set(
            (s.jobs || [])
              .filter((j) => j.orderId === o.id && j.operatorId)
              .map((j) => s.operators.find((op) => op.id === j.operatorId)?.name)
              .filter(Boolean),
          ),
        ];
        // Collect BOM standard per materialId
        const stdMap = new Map();
        (o.lines || []).forEach((ln) => {
          const p = product(ln.productId);
          const uArea = parseAreaM2(ln.size);
          (p?.bom || []).forEach((b) => {
            const mult = b.scaleByArea && uArea > 0 ? uArea : 1;
            const need = b.perUnit * mult * (Number(ln.qty) || 0);
            stdMap.set(b.materialId, (stdMap.get(b.materialId) || 0) + need);
          });
        });
        // Collect actual movements per materialId for this SPK
        const actMap = new Map();
        const retMap = new Map();
        const reasonMap = new Map();
        (s.movements || []).forEach((mv) => {
          const matchSpk =
            mv.orderId === o.id ||
            (mv.type === "issue" && spkJobIds.has(mv.reference)) ||
            (mv.reference && mv.reference.includes(o.number));
          if (!matchSpk) return;
          if (mv.type === "issue" || mv.type === "outbound") {
            actMap.set(
              mv.materialId,
              (actMap.get(mv.materialId) || 0) + Math.abs(mv.qty),
            );
            if (mv.reasonCode) {
              const prev = reasonMap.get(mv.materialId) || [];
              if (!prev.includes(mv.reasonCode)) prev.push(mv.reasonCode);
              reasonMap.set(mv.materialId, prev);
            }
          }
          if (mv.type === "return") {
            retMap.set(
              mv.materialId,
              (retMap.get(mv.materialId) || 0) + Math.abs(mv.qty),
            );
          }
        });
        const matIds = new Set([...stdMap.keys(), ...actMap.keys()]);
        matIds.forEach((mId) => {
          const mat = material(mId);
          if (!mat) return;
          const std = Math.round((stdMap.get(mId) || 0) * 1000) / 1000;
          const out = Math.round((actMap.get(mId) || 0) * 1000) / 1000;
          const ret = Math.round((retMap.get(mId) || 0) * 1000) / 1000;
          const net = Math.max(0, Math.round((out - ret) * 1000) / 1000);
          const rule = window.SPKWasteHelper.matchRule(mat, rules);
          const diff = Math.round((net - std) * 1000) / 1000;
          const wastePct =
            net === 0
              ? 0
              : std > 0
                ? Math.round(((net - std) / std) * 1000) / 10
                : 100;
          const status = window.SPKWasteHelper.evalStatus(wastePct, rule);
          varianceRows.push({
            key: o.id + ":" + mId,
            order: o,
            mat,
            rule,
            std,
            out,
            ret,
            net,
            diff,
            wastePct,
            status,
            reasons: reasonMap.get(mId) || [],
            machineText: machineNames.join(", ") || "—",
            operatorText: operatorNames.join(", ") || "—",
          });
        });
      });

      const alertCount = varianceRows.filter((r) => r.status.level === "alert").length;
      const warnCount = varianceRows.filter((r) => r.status.level === "warn").length;
      const okCount = varianceRows.filter((r) => r.status.level === "ok").length;

      return panel(
        "KPI Pemakaian Bahan (Standar SPK vs Aktual Outbound) & Analisa Miss",
        h(
          React.Fragment,
          null,
          showWasteConfig &&
            isSuperAdmin &&
            h(
              "div",
              {
                style: {
                  margin: "12px 14px",
                  padding: 14,
                  background: "#F9FAFB",
                  border: "1px solid #EAECF0",
                  borderRadius: 10,
                },
              },
              h(
                "div",
                { className: "row between", style: { marginBottom: 10 } },
                h(
                  "div",
                  null,
                  h(
                    "div",
                    { style: { fontWeight: 700, fontSize: 13.5, color: "#101828" } },
                    "Pengaturan Batas Toleransi Waste KPI (Super Admin)",
                  ),
                  h(
                    "div",
                    { className: "muted", style: { fontSize: 12 } },
                    "Atur batas % Normal & Alert untuk 3 kategori utama atau tambah kategori bahan custom sesuai kebutuhan produksi.",
                  ),
                ),
                btn(
                  "+ Tambah Kategori Waste",
                  () =>
                    setDraftRules((prev) => [
                      ...prev,
                      {
                        id: "custom-" + Date.now(),
                        name: "",
                        matchType: "custom",
                        keywords: "",
                        warnPct: 10,
                        alertPct: 20,
                        locked: false,
                      },
                    ]),
                ),
              ),
              table(
                [
                  "Kategori Bahan",
                  "Kata Kunci / Match",
                  "BATAS NORMAL (≤ %)",
                  "BATAS ALERT (> %)",
                  "Aksi",
                ],
                draftRules.map((r, idx) =>
                  h(
                    "tr",
                    { key: r.id || idx },
                    td(
                      input(r.name, (v) =>
                        setDraftRules((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, name: v } : x)),
                        ),
                      ),
                    ),
                    td(
                      input(
                        r.keywords || "",
                        (v) =>
                          setDraftRules((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, keywords: v } : x,
                            ),
                          ),
                        "text",
                        { placeholder: "cth: akrilik, mika, uv" },
                      ),
                    ),
                    td(
                      input(
                        r.warnPct,
                        (v) =>
                          setDraftRules((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, warnPct: v } : x,
                            ),
                          ),
                        "number",
                        { min: 0, step: "any", style: { maxWidth: 100 } },
                      ),
                    ),
                    td(
                      input(
                        r.alertPct,
                        (v) =>
                          setDraftRules((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, alertPct: v } : x,
                            ),
                          ),
                        "number",
                        { min: 0, step: "any", style: { maxWidth: 100 } },
                      ),
                    ),
                    td(
                      !r.locked
                        ? btn(
                            "Hapus",
                            () =>
                              setDraftRules((prev) =>
                                prev.filter((_, i) => i !== idx),
                              ),
                            "danger",
                          )
                        : h("span", { className: "muted", style: { fontSize: 11.5 } }, "Default"),
                    ),
                  ),
                ),
              ),
              h(
                "div",
                {
                  className: "row",
                  style: { justifyContent: "flex-end", gap: 8, marginTop: 12 },
                },
                btn("Tutup", () => setShowWasteConfig(false)),
                h(window.SPKSaveButton, {
                  label: "Simpan",
                  doneLabel: "Tersimpan!",
                  disabled: busy,
                  onSave: async () => {
                    const ok = await cmd(
                      "saveWasteRules",
                      { rules: draftRules },
                      "Batas toleransi waste KPI berhasil diperbarui.",
                    );
                    if (ok) setTimeout(() => setShowWasteConfig(false), 650);
                    return ok;
                  },
                }),
              ),
            ),
          h(
            "div",
            { className: "pad row", style: { gap: 10, flexWrap: "wrap" } },
            badge(`Normal: ${okCount}`, "ready"),
            badge(`Waspada: ${warnCount}`, "unknown"),
            badge(`Tidak Wajar: ${alertCount}`, "short"),
            h(
              "span",
              { className: "muted", style: { fontSize: 12 } },
              rules
                .map((r) => `${r.name.split("(")[0].trim()}: ≤${r.warnPct}% / >${r.alertPct}%`)
                .join("  ·  "),
            ),
          ),
          table(
            [
              "SPK",
              "Bahan & Kategori Waste",
              "Standar SPK",
              "AKTUAL (NET)",
              "SELISIH (%)",
              "Status KPI",
              "Penyebab Selisih",
              "Mesin / Operator",
            ],
            varianceRows.map((vr) =>
              h(
                "tr",
                { key: vr.key },
                td(
                  h("strong", null, vr.order.number),
                  h("div", { className: "muted", style: { fontSize: 11 } }, vr.order.customer),
                ),
                td(
                  h("div", { style: { fontWeight: 500 } }, vr.mat.name),
                  h(
                    "div",
                    { className: "muted", style: { fontSize: 11 } },
                    `${vr.rule.name.split("(")[0].trim()} (≤${vr.rule.warnPct}% / >${vr.rule.alertPct}%)`,
                  ),
                ),
                td(`${fmt(vr.std)} ${vr.mat.unit}`),
                td(
                  `${fmt(vr.net)} ${vr.mat.unit}`,
                  vr.ret > 0 &&
                    h(
                      "div",
                      { className: "muted", style: { fontSize: 11 } },
                      `Keluar ${fmt(vr.out)} − Retur ${fmt(vr.ret)}`,
                    ),
                ),
                td(
                  vr.net === 0
                    ? h("span", { className: "muted" }, "Belum keluar")
                    : `${vr.diff > 0 ? "+" : ""}${fmt(vr.diff)} (${vr.wastePct > 0 ? "+" : ""}${vr.wastePct}%)`,
                ),
                td(
                  vr.net === 0
                    ? badge("Menunggu", "")
                    : badge(vr.status.label, vr.status.badge),
                ),
                td(
                  vr.reasons.length
                    ? vr.reasons.map((rc) =>
                        h("div", { key: rc, style: { fontSize: 11.5 } }, rc),
                      )
                    : h("span", { className: "muted" }, "—"),
                ),
                td(
                  h("div", { style: { fontSize: 12 } }, vr.machineText),
                  h("div", { className: "muted", style: { fontSize: 11 } }, vr.operatorText),
                ),
              ),
            ),
          ),
          !varianceRows.length &&
            h(
              "p",
              { className: "pad muted" },
              "Belum ada data pemakaian bahan. Lakukan pemetaan BOM di Production Plan atau catat Outbound di Warehouse.",
            ),
        ),
        isSuperAdmin &&
          btn(
            showWasteConfig
              ? "Tutup Pengaturan Waste"
              : "Atur Batas Waste (%) · Super Admin",
            () => setShowWasteConfig((v) => !v),
            "primary",
          ),
      );
    })(),
  );
}
