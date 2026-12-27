/* analytics — Wellen SPK Report Dashboard (Dynamic filtering, 1 item/operator/bahan per row, sticky scrollable table headers) */
(window.SPKLocalPages = window.SPKLocalPages || {}).analytics = function (ctx) {
  return h(ReportDashboardPage, { ctx });
};

function ReportDashboardPage({ ctx }) {
  const { s, toast } = ctx;
  const CHART_STORAGE_KEY = "wellen.spk.analytics.showChart.v1";

  const [showChart, setShowChart] = useState(() => {
    try {
      const saved = localStorage.getItem(CHART_STORAGE_KEY);
      return saved === null ? true : saved === "1";
    } catch {
      return true;
    }
  });
  const [chartMetric, setChartMetric] = useState("qty"); // spk | qty | items
  const [chartDim, setChartDim] = useState("mesin"); // mesin | operator | bahan | deskprint | klien | divisi
  const [dimMenuOpen, setDimMenuOpen] = useState(false);
  const dimMenuRef = useRef(null);

  useEffect(() => {
    if (!dimMenuOpen) return;
    const onDown = (e) => {
      if (dimMenuRef.current && !dimMenuRef.current.contains(e.target)) {
        setDimMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setDimMenuOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [dimMenuOpen]);

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [drillFilter, setDrillFilter] = useState(null); // { type, value }

  const [sorts, setSorts] = useState({
    spk: { key: "date", dir: "desc" },
    mesin: { key: "qty", dir: "desc" },
    operator: { key: "qty", dir: "desc" },
    bahan: { key: "qty", dir: "desc" },
    deskprint: { key: "qty", dir: "desc" },
    klien: { key: "qty", dir: "desc" },
  });
  const [pages, setPages] = useState({
    spk: 1,
    mesin: 1,
    operator: 1,
    bahan: 1,
    deskprint: 1,
    klien: 1,
  });

  const PAGE_SIZE = 12;

  const toggleChart = () => {
    setShowChart((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(CHART_STORAGE_KEY, next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  const toggleSort = (tbl, key) => {
    setSorts((prev) => {
      const cur = prev[tbl] || { key: "qty", dir: "desc" };
      const dir = cur.key === key && cur.dir === "desc" ? "asc" : "desc";
      return { ...prev, [tbl]: { key, dir } };
    });
    setPages((prev) => ({ ...prev, [tbl]: 1 }));
  };

  const setPage = (tbl, p) => setPages((prev) => ({ ...prev, [tbl]: p }));

  const applyDrill = (type, value) => {
    setDrillFilter((prev) =>
      prev && prev.type === type && prev.value === value ? null : { type, value },
    );
    setPages({ spk: 1, mesin: 1, operator: 1, bahan: 1, deskprint: 1, klien: 1 });
  };

  const resolveDiv = (raw) => {
    const low = String(raw || "").toLowerCase();
    if (/\b(a3|digital|konica|fuji|xerox|ricoh|indigo|docu|offset|print\s*a3)\b/.test(low)) return "A3";
    if (/\b(outdoor|allwin|flora|taimes|flexi|baliho|spanduk|solvent|ecosolvent)\b/.test(low)) return "Outdoor";
    if (/\b(uv|flatbed|swissq|impala|nyala|docan|dilli|jhf)\b/.test(low)) return "UV & Flatbed";
    if (/\b(cutting|laser|plotter|graphtec|summa|zund|kongberg|laminating|finishing|proofing|seaming)\b/.test(low)) return "Cutting";
    if (/\b(indoor|sublime|sublim|latex|epson|roland|mimaki|mutoh|stiker|sticker|dtf|albatros|luster|vinyl)\b/.test(low)) return "Indoor";
    return "Lainnya";
  };

  const formatReportDate = (raw) => {
    const str = String(raw || "").trim();
    if (!str) return "—";
    const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    let d = null;
    if (isoMatch) {
      d = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
    } else {
      const parsed = Date.parse(str);
      if (!Number.isNaN(parsed)) d = new Date(parsed);
    }
    if (!d || Number.isNaN(d.getTime())) return str.length > 14 ? str.slice(0, 14) : str;
    return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
  };

  const toIsoDate = (raw) => {
    const str = String(raw || "").trim();
    if (!str) return "";
    const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    const parsed = Date.parse(str);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString().slice(0, 10);
    return "";
  };

  const renderProgressCell = (pct) => {
    const val = Math.max(0, Math.min(100, Number(pct) || 0));
    const tone = val >= 100 ? "done" : val > 0 ? "mid" : "zero";
    return h(
      "td",
      { className: "pf-td r" },
      h(
        "div",
        { className: "pf-prog-cell" },
        h(
          "span",
          { className: "pf-prog-track" },
          h("span", { className: "pf-prog-fill is-" + tone, style: { width: val + "%" } }),
        ),
        h("span", { className: "pf-prog-num" }, `${val}%`),
      ),
    );
  };

  const renderShareCell = (share) => {
    const val = Math.max(0, Math.min(100, Number(share) || 0));
    return h(
      "td",
      { className: "pf-td r" },
      h(
        "div",
        { className: "pf-share-cell" },
        h(
          "span",
          { className: "pf-share-track" },
          h("span", { className: "pf-share-fill", style: { width: val + "%" } }),
        ),
        h("span", { className: "pf-share-num" }, `${val.toFixed(1)}%`),
      ),
    );
  };

  const renderStatusCell = (statusKey) => {
    const label =
      statusKey === "done" ? "Selesai" : statusKey === "progress" ? "Proses" : "Antrean";
    return h(
      "td",
      { className: "pf-td od-nowrap" },
      h("span", { className: "pf-status-pill is-" + statusKey }, label),
    );
  };

  const masterMachines = (() => {
    let localList = [];
    try {
      if (
        window.parent &&
        window.parent !== window &&
        window.parent.MachineMaster &&
        typeof window.parent.MachineMaster.read === "function"
      ) {
        const res = window.parent.MachineMaster.read();
        if (Array.isArray(res) && res.length) localList = res;
      }
    } catch {}
    if (!localList.length) {
      try {
        const raw = localStorage.getItem("wtrack_machines_v1");
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed) && parsed.length) localList = parsed;
      } catch {}
    }
    const localById = new Map(localList.map((m) => [m.id, m]));
    const localByCode = new Map(
      localList
        .filter((m) => m.code)
        .map((m) => [String(m.code).trim().toLowerCase(), m]),
    );
    const merged = (s.machines || []).map((m) => {
      const lm =
        localById.get(m.id) ||
        (m.code ? localByCode.get(String(m.code).trim().toLowerCase()) : null);
      return lm ? { ...m, ...lm } : m;
    });
    const seen = new Set(merged.map((m) => m.id));
    localList.forEach((lm) => {
      if (lm && lm.id && !seen.has(lm.id)) merged.push(lm);
    });
    return merged;
  })();

  const machinesById = new Map(masterMachines.map((m) => [m.id, m]));
  const machinesByNameLow = new Map(
    masterMachines.map((m) => [String(m.name || "").trim().toLowerCase(), m]),
  );
  const operatorsById = new Map((s.operators || []).map((o) => [o.id, o]));
  const productsById = new Map((s.products || []).map((p) => [p.id, p]));
  const materialsById = new Map((s.materials || []).map((m) => [m.id, m]));

  // Flatten all SPKs into atomic 1-item / 1-machine / 1-operator / 1-bahan rows
  const allItemRows = [];
  (s.orders || []).forEach((o) => {
    const orderJobs = (s.jobs || []).filter((j) => j.orderId === o.id && j.status !== "cancelled");
    const lines = o.lines || [];
    const dateStr = toIsoDate(o.date || o.at);
    const dateLabel = formatReportDate(o.date || o.at);
    const deskprint = String(o.designer || o.createdBy || "—").trim() || "—";
    const client = String(o.customer || "—").trim() || "—";

    lines.forEach((l, lIdx) => {
      const lJobs = orderJobs.filter((j) => j.lineId === l.id);
      const prod = l.productId ? productsById.get(l.productId) : null;
      const matFromBom = (prod?.bom || [])
        .map((b) => materialsById.get(b.materialId)?.name)
        .filter(Boolean);
      const rawMat = String(l.materialRaw || "").trim();
      const matLabel = rawMat || matFromBom[0] || "—";

      const jobList = lJobs.length ? lJobs : [null];
      jobList.forEach((j, jIdx) => {
        const mc =
          (j?.machineId ? machinesById.get(j.machineId) : null) ||
          (l.machineRaw
            ? machinesByNameLow.get(String(l.machineRaw).trim().toLowerCase())
            : null);
        const op = j?.operatorId ? operatorsById.get(j.operatorId) : null;
        const mName = mc?.name || "Belum Assign";
        const oName = op?.name || "Belum Assign";
        const div =
          mc?.category ||
          resolveDiv([mc?.category, mc?.name, l.machineRaw].filter(Boolean).join(" "));
        const br = mc?.branch || j?.branch || op?.branch || "—";
        const qty = Number(j ? (j.qty ?? l.qty) : l.qty) || 0;
        const doneQty = Number(j?.completedQty || 0);
        const status = j?.status || "queue";
        const isDone = status === "done";
        const statusKey = isDone ? "done" : ["running", "scheduled"].includes(status) ? "progress" : "queue";
        const pct = qty > 0 ? Math.min(100, Math.round((doneQty / qty) * 100)) : isDone ? 100 : 0;

        allItemRows.push({
          rowId: `${o.id}:${l.id || lIdx}:${j?.id || jIdx}`,
          orderId: o.id,
          number: o.number || "—",
          date: dateStr,
          dateLabel,
          client,
          deskprint,
          division: div,
          machine: mName,
          operator: oName,
          material: matLabel,
          branch: br,
          itemName: l.name || "—",
          qty,
          doneQty,
          pct,
          status,
          statusKey,
          isDone,
        });
      });
    });
  });

  // Dynamic item-level filtering: affects KPIs, chart, and ALL 6 tables simultaneously
  const filteredItems = allItemRows.filter((it) => {
    if (dateFrom && it.date && it.date < dateFrom) return false;
    if (dateTo && it.date && it.date > dateTo) return false;
    if (drillFilter) {
      if (drillFilter.type === "mesin" && it.machine !== drillFilter.value) return false;
      if (drillFilter.type === "operator" && it.operator !== drillFilter.value) return false;
      if (drillFilter.type === "bahan" && it.material !== drillFilter.value) return false;
      if (drillFilter.type === "deskprint" && it.deskprint !== drillFilter.value) return false;
      if (drillFilter.type === "klien" && it.client !== drillFilter.value) return false;
      if (drillFilter.type === "divisi" && it.division !== drillFilter.value) return false;
    }
    return true;
  });

  const uniqueSpkIds = new Set(filteredItems.map((it) => it.orderId));
  const totalSpkCount = uniqueSpkIds.size;
  const totalQtyAll = filteredItems.reduce((sum, x) => sum + x.qty, 0);
  const doneItemsAll = filteredItems.filter((x) => x.isDone).length;

  // Compute done SPK count dynamically from filtered items
  const spkStatusMap = new Map();
  filteredItems.forEach((it) => {
    const prev = spkStatusMap.get(it.orderId);
    spkStatusMap.set(it.orderId, prev === undefined ? it.isDone : prev && it.isDone);
  });
  const doneSpkCount = [...spkStatusMap.values()].filter(Boolean).length;

  const aggregateBy = (items, keyFn, metaFn) => {
    const map = new Map();
    items.forEach((it) => {
      const key = keyFn(it) || "—";
      let entry = map.get(key);
      if (!entry) {
        entry = {
          name: key,
          spkSet: new Set(),
          items: 0,
          qty: 0,
          doneItems: 0,
          clients: new Set(),
          divisions: new Set(),
          lastDate: "",
          meta: metaFn ? metaFn(it, key) : {},
        };
        map.set(key, entry);
      }
      entry.spkSet.add(it.orderId);
      entry.items += 1;
      entry.qty += it.qty;
      if (it.isDone) entry.doneItems += 1;
      if (it.date && (!entry.lastDate || it.date > entry.lastDate)) entry.lastDate = it.date;
      if (it.client && it.client !== "—") entry.clients.add(it.client);
      if (it.division) entry.divisions.add(it.division);
    });
    return [...map.values()].map((e) => ({
      ...e,
      spkCount: e.spkSet.size,
      clientCount: e.clients.size,
      subCat: [...e.divisions].join(", ") || "—",
      share: totalQtyAll > 0 ? Math.round((e.qty / totalQtyAll) * 1000) / 10 : 0,
      pct: e.items > 0 ? Math.round((e.doneItems / e.items) * 100) : 0,
    }));
  };

  const machineRows = aggregateBy(
    filteredItems,
    (it) => it.machine,
    (it, key) => {
      const mc = masterMachines.find((m) => m.name === key);
      return {
        branch: mc?.branch || it.branch || "—",
        division:
          mc?.category ||
          resolveDiv([mc?.category, mc?.name, it.division].filter(Boolean).join(" ")),
      };
    },
  );
  const operatorRows = aggregateBy(
    filteredItems,
    (it) => it.operator,
    (it, key) => {
      const op = (s.operators || []).find((u) => u.name === key);
      return {
        branch: op?.branch || it.branch || "—",
      };
    },
  );
  const materialRows = aggregateBy(
    filteredItems,
    (it) => it.material,
    (it, key) => {
      const mat = (s.materials || []).find(
        (m) => String(m.name || "").toLowerCase() === String(key).toLowerCase(),
      );
      return {
        category: mat?.category || it.division || "Bahan",
        stock: mat ? `${fmt(mat.stock || 0)} ${mat.unit || ""}`.trim() : "—",
      };
    },
  );
  const deskprintRows = aggregateBy(filteredItems, (it) => it.deskprint);
  const clientRows = aggregateBy(filteredItems, (it) => it.client);
  const divisionRows = aggregateBy(filteredItems, (it) => it.division);

  const sortRows = (rows, tbl) => {
    const { key, dir } = sorts[tbl] || { key: "qty", dir: "desc" };
    const mul = dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = a[key] ?? a.meta?.[key] ?? "";
      const vb = b[key] ?? b.meta?.[key] ?? "";
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * mul;
      return String(va).localeCompare(String(vb), "id") * mul;
    });
  };

  const paginate = (rows, tbl) => {
    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const cur = Math.min(pages[tbl] || 1, totalPages);
    const start = (cur - 1) * PAGE_SIZE;
    const slice = rows.slice(start, start + PAGE_SIZE);
    return {
      slice,
      cur,
      totalPages,
      total,
      showing: total ? `${start + 1}–${Math.min(start + PAGE_SIZE, total)} / ${total}` : "0",
    };
  };

  const sortHead = (tbl, key, label, right = false) => {
    const cur = sorts[tbl] || {};
    const arrow = cur.key === key ? (cur.dir === "asc" ? " ↑" : " ↓") : "";
    return h(
      "th",
      { className: "pf-th" + (right ? " r" : ""), scope: "col" },
      h(
        "button",
        {
          type: "button",
          className: "pf-sortbtn",
          onClick: () => toggleSort(tbl, key),
        },
        label,
        arrow && h("span", { "aria-hidden": "true" }, arrow),
      ),
    );
  };

  const exportSheet = (sheetName, rows) => {
    if (typeof XLSX === "undefined") {
      toast && toast("Library Excel belum siap.", true);
      return;
    }
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    XLSX.writeFile(wb, `Report_${sheetName.replace(/\s+/g, "_")}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast && toast(`Export ${sheetName} (${rows.length} baris) berhasil.`);
  };

  const exportAllWorkbook = () => {
    if (typeof XLSX === "undefined") {
      toast && toast("Library Excel belum siap.", true);
      return;
    }
    const wb = XLSX.utils.book_new();
    const add = (name, data) => {
      const ws = XLSX.utils.json_to_sheet(data.length ? data : [{ Info: "Kosong" }]);
      XLSX.utils.book_append_sheet(wb, ws, name);
    };
    add(
      "Semua SPK",
      filteredItems.map((it) => ({
        "No. SPK": it.number,
        Tanggal: it.date,
        Klien: it.client,
        Deskprint: it.deskprint,
        "Sub Kategori": it.division,
        Mesin: it.machine,
        Operator: it.operator,
        Bahan: it.material,
        Qty: it.qty,
        "Progres %": it.pct,
      })),
    );
    add("Mesin", machineRows.map((r) => ({ Mesin: r.name, Branch: r.meta.branch, "Sub Kategori": r.meta.division, SPK: r.spkCount, Item: r.items, Qty: r.qty, "Share %": r.share, "Selesai %": r.pct })));
    add("Operator", operatorRows.map((r) => ({ Operator: r.name, Branch: r.meta.branch, "Sub Kategori": r.subCat, SPK: r.spkCount, Item: r.items, Qty: r.qty, "Share %": r.share, "Selesai %": r.pct })));
    add("Bahan", materialRows.map((r) => ({ Bahan: r.name, Kategori: r.meta.category, SPK: r.spkCount, Item: r.items, Qty: r.qty, Stok: r.meta.stock })));
    add("Deskprint", deskprintRows.map((r) => ({ Deskprint: r.name, SPK: r.spkCount, Klien: r.clientCount, Item: r.items, Qty: r.qty, "Share %": r.share, "Selesai %": r.pct })));
    add("Klien", clientRows.map((r) => ({ Klien: r.name, "Sub Kategori": r.subCat, SPK: r.spkCount, Item: r.items, Qty: r.qty, "Share %": r.share, "SPK Terakhir": r.lastDate })));
    XLSX.writeFile(wb, `Report_Dashboard_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast && toast("Export Report Dashboard berhasil.");
  };

  // Vertical Bar Chart data
  const chartSourceMap = {
    mesin: { label: "Mesin", rows: machineRows, drillType: "mesin" },
    operator: { label: "Operator", rows: operatorRows, drillType: "operator" },
    bahan: { label: "Bahan", rows: materialRows, drillType: "bahan" },
    deskprint: { label: "Deskprint", rows: deskprintRows, drillType: "deskprint" },
    klien: { label: "Klien", rows: clientRows, drillType: "klien" },
    divisi: { label: "Sub Kategori", rows: divisionRows, drillType: "divisi" },
  };
  const activeChart = chartSourceMap[chartDim] || chartSourceMap.mesin;
  const metricVal = (r) =>
    chartMetric === "spk" ? r.spkCount : chartMetric === "items" ? r.items : r.qty;
  const metricTitle =
    chartMetric === "spk" ? "SPK" : chartMetric === "items" ? "Item" : "Qty";

  const chartData = [...activeChart.rows]
    .sort((a, b) => metricVal(b) - metricVal(a))
    .slice(0, 12);
  const rawMax = Math.max(1, ...chartData.map(metricVal));
  const niceMax = (() => {
    const mag = Math.pow(10, Math.floor(Math.log10(rawMax)));
    return Math.ceil(rawMax / mag) * mag;
  })();
  const yTicks = [niceMax, Math.round(niceMax * 0.75), Math.round(niceMax * 0.5), Math.round(niceMax * 0.25), 0];

  const resetFilters = () => {
    setDateFrom("");
    setDateTo("");
    setDrillFilter(null);
    setPages({ spk: 1, mesin: 1, operator: 1, bahan: 1, deskprint: 1, klien: 1 });
  };

  const hasFilters = Boolean(dateFrom || dateTo || drillFilter);

  const spkPg = paginate(sortRows(filteredItems, "spk"), "spk");
  const mesinPg = paginate(sortRows(machineRows, "mesin"), "mesin");
  const opPg = paginate(sortRows(operatorRows, "operator"), "operator");
  const bahanPg = paginate(sortRows(materialRows, "bahan"), "bahan");
  const deskPg = paginate(sortRows(deskprintRows, "deskprint"), "deskprint");
  const klienPg = paginate(sortRows(clientRows, "klien"), "klien");

  const renderPager = (pg, tbl) =>
    h(
      "div",
      { className: "pf-foot" },
      h("span", null, pg.showing),
      h(
        "div",
        { className: "row", style: { gap: 8 } },
        h("span", null, `${pg.cur} / ${pg.totalPages}`),
        btn("‹", () => setPage(tbl, Math.max(1, pg.cur - 1)), "", {
          disabled: pg.cur <= 1,
          style: { padding: "2px 8px", fontSize: 13 },
          title: "Sebelumnya",
        }),
        btn("›", () => setPage(tbl, Math.min(pg.totalPages, pg.cur + 1)), "", {
          disabled: pg.cur >= pg.totalPages,
          style: { padding: "2px 8px", fontSize: 13 },
          title: "Berikutnya",
        }),
      ),
    );

  const renderChartToggleIcon = (visible) =>
    h(
      "svg",
      {
        className: "pf-anim-ico pf-ico-chart" + (visible ? " is-on" : " is-off"),
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: "2",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true",
      },
      h("rect", { className: "pf-bar-1", x: "4", y: "13", width: "3.5", height: "7", rx: "1" }),
      h("rect", { className: "pf-bar-2", x: "10.25", y: "8", width: "3.5", height: "12", rx: "1" }),
      h("rect", { className: "pf-bar-3", x: "16.5", y: "4", width: "3.5", height: "16", rx: "1" }),
      h("line", { className: "pf-slash", x1: "3", y1: "3", x2: "21", y2: "21" }),
    );

  const renderDownloadIcon = () =>
    h(
      "svg",
      {
        className: "pf-anim-ico pf-ico-dl",
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: "2",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true",
      },
      h("path", { className: "pf-dl-arrow", d: "M12 4v11m0 0l-4-4m4 4l4-4" }),
      h("path", { d: "M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" }),
    );

  const iconBtn = (iconNode, onClick, title, extraClass = "") =>
    h(
      "button",
      {
        type: "button",
        className: "pf-ico-btn " + extraClass,
        onClick,
        title,
        "aria-label": title,
      },
      iconNode,
    );

  const cellClip = (text, cls = "") =>
    h("td", { className: "pf-td " + cls, title: text || "" }, h("span", { className: "pf-clip" }, text || "—"));

  return h(
    "div",
    { className: "pf-wrap" },

    h(
      "div",
      { className: "pf-body" },

      // Active dynamic filter chips (only shown when a filter is active)
      hasFilters &&
        h(
          "div",
          { className: "pf-cluster" },
          drillFilter &&
            h(
              "span",
              { className: "pf-chip" },
              `${({ mesin: "Mesin", operator: "Operator", bahan: "Bahan", deskprint: "Deskprint", klien: "Klien", divisi: "Sub Kategori" }[drillFilter.type] || drillFilter.type)}: ${drillFilter.value}`,
              h(
                "button",
                {
                  type: "button",
                  className: "pf-chip-x",
                  onClick: () => setDrillFilter(null),
                  "aria-label": "Hapus filter",
                },
                "×",
              ),
            ),
          (dateFrom || dateTo) &&
            h(
              "span",
              { className: "pf-chip" },
              `${dateFrom || "…"} → ${dateTo || "…"}`,
              h(
                "button",
                {
                  type: "button",
                  className: "pf-chip-x",
                  onClick: () => {
                    setDateFrom("");
                    setDateTo("");
                  },
                  "aria-label": "Hapus filter tanggal",
                },
                "×",
              ),
            ),
          btn("Reset", resetFilters, "link"),
        ),

      // ============ 3 PRESSABLE KPI CARDS ============
      h(
        "div",
        { className: "pf-kpi-grid" },
        [
          {
            metric: "qty",
            title: "Total Qty",
            val: fmt(totalQtyAll),
            sub: `${fmt(doneItemsAll)} / ${fmt(filteredItems.length)} item`,
            badgeTxt: `${filteredItems.length ? Math.round((doneItemsAll / filteredItems.length) * 100) : 0}%`,
          },
          {
            metric: "spk",
            title: "Total SPK",
            val: fmt(totalSpkCount),
            sub: `${fmt(doneSpkCount)} selesai · ${fmt(clientRows.length)} klien`,
            badgeTxt: `${totalSpkCount ? Math.round((doneSpkCount / totalSpkCount) * 100) : 0}%`,
          },
          {
            metric: "items",
            title: "Total Item",
            val: fmt(filteredItems.length),
            sub: `${fmt(machineRows.length)} mesin · ${fmt(operatorRows.length)} operator`,
            badgeTxt: `${fmt(materialRows.length)} bahan`,
          },
        ].map((k) =>
          h(
            "button",
            {
              key: k.metric,
              type: "button",
              className: "pf-kpi" + (chartMetric === k.metric ? " is-active" : ""),
              onClick: () => setChartMetric(k.metric),
            },
            h("span", { className: "pf-kpi-title" }, k.title),
            h("span", { className: "pf-kpi-value" }, k.val),
            h("span", { className: "pf-kpi-delta" }, k.badgeTxt),
            h("span", { className: "pf-kpi-sub" }, k.sub),
          ),
        ),
      ),

      // ============ COLLAPSIBLE VERTICAL BAR CHART CARD ============
      h(
        "section",
        { className: "pf-card" },
        h(
          "div",
          {
            className: "pf-card-head",
            style: showChart ? undefined : { borderBottom: "none" },
          },
          h("h2", { className: "pf-card-title" }, `${metricTitle} · ${activeChart.label}`),
          h(
            "div",
            { className: "row", style: { gap: 8 } },
            h(
              "div",
              { ref: dimMenuRef, className: "pf-dd-wrap" },
              h(
                "button",
                {
                  type: "button",
                  className: "pf-dd-btn" + (dimMenuOpen ? " is-open" : ""),
                  "aria-haspopup": "listbox",
                  "aria-expanded": dimMenuOpen ? "true" : "false",
                  onClick: () => setDimMenuOpen((v) => !v),
                },
                h("span", null, activeChart.label),
                h(
                  "svg",
                  {
                    className: "pf-dd-chev",
                    viewBox: "0 0 20 20",
                    fill: "none",
                    stroke: "currentColor",
                    strokeWidth: "1.8",
                    strokeLinecap: "round",
                    strokeLinejoin: "round",
                    "aria-hidden": "true",
                  },
                  h("path", { d: "M5.5 7.5L10 12l4.5-4.5" }),
                ),
              ),
              dimMenuOpen &&
                h(
                  "div",
                  { className: "pf-dd-menu", role: "listbox" },
                  ...[
                    ["mesin", "Mesin"],
                    ["operator", "Operator"],
                    ["bahan", "Bahan"],
                    ["deskprint", "Deskprint"],
                    ["klien", "Klien"],
                    ["divisi", "Sub Kategori"],
                  ].map(([dKey, dLbl]) =>
                    h(
                      "button",
                      {
                        key: dKey,
                        type: "button",
                        role: "option",
                        "aria-selected": chartDim === dKey ? "true" : "false",
                        className: "pf-dd-item" + (chartDim === dKey ? " is-active" : ""),
                        onClick: () => {
                          setChartDim(dKey);
                          setDimMenuOpen(false);
                        },
                      },
                      h("span", null, dLbl),
                      chartDim === dKey && h("span", { className: "pf-dd-check" }, "✓"),
                    ),
                  ),
                ),
            ),
            iconBtn(
              renderChartToggleIcon(showChart),
              toggleChart,
              showChart ? "Sembunyikan Grafik" : "Tampilkan Grafik",
              showChart ? "is-active" : "",
            ),
            iconBtn(renderDownloadIcon(), exportAllWorkbook, "Export Excel (.xlsx)"),
          ),
        ),
        showChart &&
          h(
            "div",
            { className: "pf-card-body" },
            chartData.length === 0
              ? h("div", { className: "pf-empty" }, "Tidak ada data.")
              : h(
                  "div",
                  { className: "pf-vchart" },
                  h("div", { className: "pf-vchart-y" }, ...yTicks.map((t, i) => h("span", { key: i }, fmt(t)))),
                  h(
                    "div",
                    { className: "pf-vchart-plot" },
                    h(
                      "div",
                      { className: "pf-vchart-grid" },
                      ...yTicks.map((t, i) => h("div", { key: i, className: "pf-vchart-line" })),
                    ),
                    h(
                      "div",
                      { className: "pf-vchart-cols" },
                      ...chartData.map((row) => {
                        const val = metricVal(row);
                        const hPct = Math.max(3, Math.round((val / niceMax) * 100));
                        const isPicked =
                          drillFilter &&
                          drillFilter.type === activeChart.drillType &&
                          drillFilter.value === row.name;
                        return h(
                          "button",
                          {
                            key: row.name,
                            type: "button",
                            className: "pf-vcol" + (isPicked ? " is-picked" : ""),
                            title: `${row.name}: ${fmt(val)}`,
                            onClick: () => applyDrill(activeChart.drillType, row.name),
                          },
                          h("span", { className: "pf-vcol-val" }, fmt(val)),
                          h(
                            "div",
                            { className: "pf-vcol-bar-wrap" },
                            h("div", { className: "pf-vcol-bar", style: { height: hPct + "%" } }),
                          ),
                          h("span", { className: "pf-vcol-lbl" }, row.name),
                        );
                      }),
                    ),
                  ),
                ),
          ),
        ),

      // ============ CARD 1: SEMUA SPK (1 BARIS = 1 ITEM / 1 MESIN / 1 OPERATOR / 1 BAHAN) ============
      h(
        "section",
        { className: "pf-card" },
        h(
          "div",
          { className: "pf-card-head" },
          h(
            "div",
            { className: "row", style: { gap: 8 } },
            h("h2", { className: "pf-card-title" }, "Semua SPK"),
            h("span", { className: "pf-card-sub" }, `${fmt(totalSpkCount)} SPK · ${fmt(filteredItems.length)} item`),
          ),
          h(
            "div",
            { className: "row", style: { gap: 8, flexWrap: "wrap" } },
            input(
              dateFrom,
              (v) => {
                setDateFrom(v);
                setPages({ spk: 1, mesin: 1, operator: 1, bahan: 1, deskprint: 1, klien: 1 });
              },
              "date",
              { title: "Dari Tanggal" },
            ),
            input(
              dateTo,
              (v) => {
                setDateTo(v);
                setPages({ spk: 1, mesin: 1, operator: 1, bahan: 1, deskprint: 1, klien: 1 });
              },
              "date",
              { title: "Sampai Tanggal" },
            ),
            iconBtn(
              renderDownloadIcon(),
              () =>
                exportSheet(
                  "Semua SPK",
                  filteredItems.map((it) => ({
                    "No. SPK": it.number,
                    Tanggal: it.date,
                    Klien: it.client,
                    Deskprint: it.deskprint,
                    "Sub Kategori": it.division,
                    Mesin: it.machine,
                    Operator: it.operator,
                    Bahan: it.material,
                    Qty: it.qty,
                    "Progres %": it.pct,
                  })),
                ),
              "Export SPK",
            ),
          ),
        ),
        h(
          "div",
          { className: "pf-table-wrap pf-scroll-tbl" },
          h(
            "table",
            { className: "pf-table" },
            h(
              "thead",
              null,
              h(
                "tr",
                null,
                sortHead("spk", "number", "No. SPK"),
                sortHead("spk", "date", "Tgl"),
                sortHead("spk", "client", "Klien"),
                sortHead("spk", "deskprint", "Deskprint"),
                sortHead("spk", "division", "Sub Kategori"),
                sortHead("spk", "machine", "Mesin"),
                sortHead("spk", "operator", "Operator"),
                sortHead("spk", "material", "Bahan"),
                sortHead("spk", "qty", "Qty", true),
              ),
            ),
            h(
              "tbody",
              null,
              spkPg.slice.length === 0
                ? h("tr", null, h("td", { colSpan: 9, className: "pf-td pf-empty" }, "Tidak ada data."))
                : spkPg.slice.map((it) =>
                    h(
                      "tr",
                      { key: it.rowId },
                      h("td", { className: "pf-td pf-spk-code od-nowrap" }, it.number),
                      h("td", { className: "pf-td pf-date-cell od-nowrap" }, it.dateLabel || "—"),
                      cellClip(it.client),
                      cellClip(it.deskprint),
                      h("td", { className: "pf-td od-nowrap" }, it.division),
                      cellClip(it.machine, "pf-name"),
                      cellClip(it.operator),
                      cellClip(it.material),
                      h("td", { className: "pf-td r pf-name" }, fmt(it.qty)),
                    ),
                  ),
            ),
            h(
              "tfoot",
              null,
              h(
                "tr",
                null,
                h("td", { className: "pf-td", colSpan: 8 }, "Total"),
                h("td", { className: "pf-td r" }, fmt(totalQtyAll)),
              ),
            ),
          ),
        ),
        renderPager(spkPg, "spk"),
      ),

      // ============ CARD 2: MESIN ============
      h(
        "section",
        { className: "pf-card" },
        h(
          "div",
          { className: "pf-card-head" },
          h(
            "div",
            { className: "row", style: { gap: 8 } },
            h("h2", { className: "pf-card-title" }, "Mesin"),
            h("span", { className: "pf-card-sub" }, fmt(machineRows.length)),
          ),
          iconBtn(
            renderDownloadIcon(),
            () =>
              exportSheet(
                "Mesin",
                machineRows.map((r) => ({
                  Mesin: r.name,
                  Branch: r.meta.branch,
                  "Sub Kategori": r.meta.division,
                  SPK: r.spkCount,
                  Item: r.items,
                  Qty: r.qty,
                  "Share %": r.share,
                  "Selesai %": r.pct,
                })),
              ),
            "Export Mesin",
          ),
        ),
        h(
          "div",
          { className: "pf-table-wrap pf-scroll-tbl" },
          h(
            "table",
            { className: "pf-table" },
            h(
              "thead",
              null,
              h(
                "tr",
                null,
                sortHead("mesin", "name", "Mesin"),
                h("th", { className: "pf-th" }, "Branch"),
                h("th", { className: "pf-th" }, "Sub Kategori"),
                sortHead("mesin", "spkCount", "SPK", true),
                sortHead("mesin", "items", "Item", true),
                sortHead("mesin", "qty", "Qty", true),
                h("th", { className: "pf-th pf-chev" }, ""),
              ),
            ),
            h(
              "tbody",
              null,
              mesinPg.slice.map((r) =>
                h(
                  "tr",
                  {
                    key: r.name,
                    className: "pf-press" + (drillFilter?.type === "mesin" && drillFilter.value === r.name ? " is-picked" : ""),
                    onClick: () => applyDrill("mesin", r.name),
                  },
                  cellClip(r.name, "pf-name"),
                  h("td", { className: "pf-td od-nowrap" }, r.meta.branch),
                  h("td", { className: "pf-td od-nowrap" }, r.meta.division),
                  h("td", { className: "pf-td r" }, fmt(r.spkCount)),
                  h("td", { className: "pf-td r" }, fmt(r.items)),
                  h("td", { className: "pf-td r pf-name" }, fmt(r.qty)),
                  h("td", { className: "pf-td pf-chev" }, "›"),
                ),
              ),
            ),
            h(
              "tfoot",
              null,
              h(
                "tr",
                null,
                h("td", { className: "pf-td", colSpan: 3 }, "Total"),
                h("td", { className: "pf-td r" }, fmt(totalSpkCount)),
                h("td", { className: "pf-td r" }, fmt(filteredItems.length)),
                h("td", { className: "pf-td r" }, fmt(totalQtyAll)),
                h("td", { className: "pf-td" }, ""),
              ),
            ),
          ),
        ),
        renderPager(mesinPg, "mesin"),
      ),

      // ============ CARD 3: OPERATOR ============
      h(
        "section",
        { className: "pf-card" },
        h(
          "div",
          { className: "pf-card-head" },
          h(
            "div",
            { className: "row", style: { gap: 8 } },
            h("h2", { className: "pf-card-title" }, "Operator"),
            h("span", { className: "pf-card-sub" }, fmt(operatorRows.length)),
          ),
          iconBtn(
            renderDownloadIcon(),
            () =>
              exportSheet(
                "Operator",
                operatorRows.map((r) => ({
                  Operator: r.name,
                  Branch: r.meta.branch,
                  "Sub Kategori": r.subCat,
                  SPK: r.spkCount,
                  Item: r.items,
                  Qty: r.qty,
                  "Share %": r.share,
                  "Selesai %": r.pct,
                })),
              ),
            "Export Operator",
          ),
        ),
        h(
          "div",
          { className: "pf-table-wrap pf-scroll-tbl" },
          h(
            "table",
            { className: "pf-table" },
            h(
              "thead",
              null,
              h(
                "tr",
                null,
                sortHead("operator", "name", "Operator"),
                h("th", { className: "pf-th" }, "Branch"),
                h("th", { className: "pf-th" }, "Sub Kategori"),
                sortHead("operator", "spkCount", "SPK", true),
                sortHead("operator", "items", "Item", true),
                sortHead("operator", "qty", "Qty", true),
                h("th", { className: "pf-th pf-chev" }, ""),
              ),
            ),
            h(
              "tbody",
              null,
              opPg.slice.map((r) =>
                h(
                  "tr",
                  {
                    key: r.name,
                    className: "pf-press" + (drillFilter?.type === "operator" && drillFilter.value === r.name ? " is-picked" : ""),
                    onClick: () => applyDrill("operator", r.name),
                  },
                  cellClip(r.name, "pf-name"),
                  h("td", { className: "pf-td od-nowrap" }, r.meta.branch),
                  cellClip(r.subCat),
                  h("td", { className: "pf-td r" }, fmt(r.spkCount)),
                  h("td", { className: "pf-td r" }, fmt(r.items)),
                  h("td", { className: "pf-td r pf-name" }, fmt(r.qty)),
                  h("td", { className: "pf-td pf-chev" }, "›"),
                ),
              ),
            ),
            h(
              "tfoot",
              null,
              h(
                "tr",
                null,
                h("td", { className: "pf-td", colSpan: 3 }, "Total"),
                h("td", { className: "pf-td r" }, fmt(totalSpkCount)),
                h("td", { className: "pf-td r" }, fmt(filteredItems.length)),
                h("td", { className: "pf-td r" }, fmt(totalQtyAll)),
                h("td", { className: "pf-td" }, ""),
              ),
            ),
          ),
        ),
        renderPager(opPg, "operator"),
      ),

      // ============ CARD 4: BAHAN ============
      h(
        "section",
        { className: "pf-card" },
        h(
          "div",
          { className: "pf-card-head" },
          h(
            "div",
            { className: "row", style: { gap: 8 } },
            h("h2", { className: "pf-card-title" }, "Bahan"),
            h("span", { className: "pf-card-sub" }, fmt(materialRows.length)),
          ),
          iconBtn(
            renderDownloadIcon(),
            () =>
              exportSheet(
                "Bahan",
                materialRows.map((r) => ({
                  Bahan: r.name,
                  Kategori: r.meta.category,
                  SPK: r.spkCount,
                  Item: r.items,
                  Qty: r.qty,
                  "Share %": r.share,
                  Stok: r.meta.stock,
                })),
              ),
            "Export Bahan",
          ),
        ),
        h(
          "div",
          { className: "pf-table-wrap pf-scroll-tbl" },
          h(
            "table",
            { className: "pf-table" },
            h(
              "thead",
              null,
              h(
                "tr",
                null,
                sortHead("bahan", "name", "Bahan"),
                h("th", { className: "pf-th" }, "Kategori"),
                sortHead("bahan", "spkCount", "SPK", true),
                sortHead("bahan", "items", "Item", true),
                sortHead("bahan", "qty", "Qty", true),
                h("th", { className: "pf-th r" }, "Stok"),
                h("th", { className: "pf-th pf-chev" }, ""),
              ),
            ),
            h(
              "tbody",
              null,
              bahanPg.slice.map((r) =>
                h(
                  "tr",
                  {
                    key: r.name,
                    className: "pf-press" + (drillFilter?.type === "bahan" && drillFilter.value === r.name ? " is-picked" : ""),
                    onClick: () => applyDrill("bahan", r.name),
                  },
                  cellClip(r.name, "pf-name"),
                  h("td", { className: "pf-td od-nowrap" }, r.meta.category),
                  h("td", { className: "pf-td r" }, fmt(r.spkCount)),
                  h("td", { className: "pf-td r" }, fmt(r.items)),
                  h("td", { className: "pf-td r pf-name" }, fmt(r.qty)),
                  h("td", { className: "pf-td r od-nowrap" }, r.meta.stock),
                  h("td", { className: "pf-td pf-chev" }, "›"),
                ),
              ),
            ),
            h(
              "tfoot",
              null,
              h(
                "tr",
                null,
                h("td", { className: "pf-td", colSpan: 2 }, "Total"),
                h("td", { className: "pf-td r" }, fmt(totalSpkCount)),
                h("td", { className: "pf-td r" }, fmt(filteredItems.length)),
                h("td", { className: "pf-td r" }, fmt(totalQtyAll)),
                h("td", { className: "pf-td" }, ""),
                h("td", { className: "pf-td" }, ""),
              ),
            ),
          ),
        ),
        renderPager(bahanPg, "bahan"),
      ),

      // ============ CARD 5: DESKPRINT ============
      h(
        "section",
        { className: "pf-card" },
        h(
          "div",
          { className: "pf-card-head" },
          h(
            "div",
            { className: "row", style: { gap: 8 } },
            h("h2", { className: "pf-card-title" }, "Deskprint"),
            h("span", { className: "pf-card-sub" }, fmt(deskprintRows.length)),
          ),
          iconBtn(
            renderDownloadIcon(),
            () =>
              exportSheet(
                "Deskprint",
                deskprintRows.map((r) => ({
                  Deskprint: r.name,
                  SPK: r.spkCount,
                  Klien: r.clientCount,
                  Item: r.items,
                  Qty: r.qty,
                  "Share %": r.share,
                  "Selesai %": r.pct,
                })),
              ),
            "Export Deskprint",
          ),
        ),
        h(
          "div",
          { className: "pf-table-wrap pf-scroll-tbl" },
          h(
            "table",
            { className: "pf-table" },
            h(
              "thead",
              null,
              h(
                "tr",
                null,
                sortHead("deskprint", "name", "Deskprint"),
                sortHead("deskprint", "spkCount", "SPK", true),
                sortHead("deskprint", "clientCount", "Klien", true),
                sortHead("deskprint", "items", "Item", true),
                sortHead("deskprint", "qty", "Qty", true),
                h("th", { className: "pf-th pf-chev" }, ""),
              ),
            ),
            h(
              "tbody",
              null,
              deskPg.slice.map((r) =>
                h(
                  "tr",
                  {
                    key: r.name,
                    className: "pf-press" + (drillFilter?.type === "deskprint" && drillFilter.value === r.name ? " is-picked" : ""),
                    onClick: () => applyDrill("deskprint", r.name),
                  },
                  cellClip(r.name, "pf-name"),
                  h("td", { className: "pf-td r" }, fmt(r.spkCount)),
                  h("td", { className: "pf-td r" }, fmt(r.clientCount)),
                  h("td", { className: "pf-td r" }, fmt(r.items)),
                  h("td", { className: "pf-td r pf-name" }, fmt(r.qty)),
                  h("td", { className: "pf-td pf-chev" }, "›"),
                ),
              ),
            ),
            h(
              "tfoot",
              null,
              h(
                "tr",
                null,
                h("td", { className: "pf-td" }, "Total"),
                h("td", { className: "pf-td r" }, fmt(totalSpkCount)),
                h("td", { className: "pf-td r" }, fmt(clientRows.length)),
                h("td", { className: "pf-td r" }, fmt(filteredItems.length)),
                h("td", { className: "pf-td r" }, fmt(totalQtyAll)),
                h("td", { className: "pf-td" }, ""),
              ),
            ),
          ),
        ),
        renderPager(deskPg, "deskprint"),
      ),

      // ============ CARD 6: KLIEN ============
      h(
        "section",
        { className: "pf-card" },
        h(
          "div",
          { className: "pf-card-head" },
          h(
            "div",
            { className: "row", style: { gap: 8 } },
            h("h2", { className: "pf-card-title" }, "Klien"),
            h("span", { className: "pf-card-sub" }, fmt(clientRows.length)),
          ),
          iconBtn(
            renderDownloadIcon(),
            () =>
              exportSheet(
                "Klien",
                clientRows.map((r) => ({
                  Klien: r.name,
                  "Sub Kategori": r.subCat,
                  SPK: r.spkCount,
                  Item: r.items,
                  Qty: r.qty,
                  "Share %": r.share,
                  "SPK Terakhir": r.lastDate,
                })),
              ),
            "Export Klien",
          ),
        ),
        h(
          "div",
          { className: "pf-table-wrap pf-scroll-tbl" },
          h(
            "table",
            { className: "pf-table" },
            h(
              "thead",
              null,
              h(
                "tr",
                null,
                sortHead("klien", "name", "Klien"),
                h("th", { className: "pf-th" }, "Sub Kategori"),
                sortHead("klien", "spkCount", "SPK", true),
                sortHead("klien", "items", "Item", true),
                sortHead("klien", "qty", "Qty", true),
                sortHead("klien", "lastDate", "Terakhir"),
                h("th", { className: "pf-th pf-chev" }, ""),
              ),
            ),
            h(
              "tbody",
              null,
              klienPg.slice.map((r) =>
                h(
                  "tr",
                  {
                    key: r.name,
                    className: "pf-press" + (drillFilter?.type === "klien" && drillFilter.value === r.name ? " is-picked" : ""),
                    onClick: () => applyDrill("klien", r.name),
                  },
                  cellClip(r.name, "pf-name"),
                  cellClip(r.subCat),
                  h("td", { className: "pf-td r" }, fmt(r.spkCount)),
                  h("td", { className: "pf-td r" }, fmt(r.items)),
                  h("td", { className: "pf-td r pf-name" }, fmt(r.qty)),
                  h("td", { className: "pf-td pf-date-cell od-nowrap" }, formatReportDate(r.lastDate)),
                  h("td", { className: "pf-td pf-chev" }, "›"),
                ),
              ),
            ),
            h(
              "tfoot",
              null,
              h(
                "tr",
                null,
                h("td", { className: "pf-td", colSpan: 2 }, "Total"),
                h("td", { className: "pf-td r" }, fmt(totalSpkCount)),
                h("td", { className: "pf-td r" }, fmt(filteredItems.length)),
                h("td", { className: "pf-td r" }, fmt(totalQtyAll)),
                h("td", { className: "pf-td" }, ""),
                h("td", { className: "pf-td" }, ""),
              ),
            ),
          ),
        ),
        renderPager(klienPg, "klien"),
      ),
    ),
  );
}
