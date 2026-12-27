/* Production Plan follows the existing Delivery Order table. */
window.SPKLocalPages = window.SPKLocalPages || {};
window.SPKLocalPages.pool = (ctx) => h(ProductionPlan, { key: "pool", ctx, mode: "pool" });
window.SPKLocalPages.view = (ctx) => h(ProductionPlan, { key: "view", ctx, mode: "view" });
window.SPKLocalPages["op-by-id"] = (ctx) => h(ProductionPlan, { key: "op-by-id", ctx, mode: "view", byOperator: true });
window.SPKLocalPages["op-branch"] = (ctx) => h(ProductionPlan, { key: "op-branch", ctx, mode: "view", isOperatorTree: true });
window.SPKLocalPages["op-a3"] = (ctx) => h(ProductionPlan, { key: "op-a3", ctx, mode: "view", lockedDivision: "A3" });
window.SPKLocalPages["op-indoor"] = (ctx) => h(ProductionPlan, { key: "op-indoor", ctx, mode: "view", lockedDivision: "Indoor" });
window.SPKLocalPages["op-outdoor"] = (ctx) => h(ProductionPlan, { key: "op-outdoor", ctx, mode: "view", lockedDivision: "Outdoor" });
function ProductionPlan({ ctx, mode = "pool", lockedDivision = "", byOperator = false, isOperatorTree = false }) {
  const isView = mode === "view";
  const isOperator = Boolean(lockedDivision) || byOperator || isOperatorTree;
  const {
    s,
    query,
    setQuery,
    open,
    setOpen,
    nav,
    cmd,
    product,
    material,
    setModal,
    setPrint,
    busy,
    progress,
  } = ctx;
  const VIEW_COLS = [
    { key: "number", label: "No. SPK" },
    { key: "customer", label: "Nama PT" },
    { key: "machines", label: "Mesin Assign" },
    { key: "preview", label: "Preview" },
    { key: "deskprint", label: "Deskprint" },
    { key: "importDate", label: "Tgl Import" },
    { key: "spkDate", label: "Tanggal SPK" },
    { key: "deadline", label: "Dateline" },
    { key: "status", label: "Status" },
    { key: "progress", label: "Progres" },
    { key: "actions", label: "Aksi" },
  ];
  const colStorageKey = lockedDivision
    ? `wellen.spk.op.${lockedDivision.toLowerCase()}.cols.v1`
    : "wellen.spk.prodview.cols.v1";
  const readSavedTreeFilter = () => {
    if (!isOperatorTree) return {};
    try {
      return JSON.parse(localStorage.getItem("wellen.spk.op.treeFilter.v1") || "{}");
    } catch {
      return {};
    }
  };
  const [selected, setSelected] = useState([]),
    [selectedJobs, setSelectedJobs] = useState([]),
    [openIds, setOpenIds] = useState(() => (open ? [open] : [])),
    [designModal, setDesignModal] = useState(null),
    [tab, setTab] = useState(isView ? "all" : "ready"),
    [division, setDivision] = useState(
      () => lockedDivision || readSavedTreeFilter().division || "",
    ),
    [filterDate, setFilterDate] = useState(""),
    [branch, setBranch] = useState(() => readSavedTreeFilter().branch || ""),
    [dm1NoSubcat, setDm1NoSubcat] = useState(() => {
      try {
        return localStorage.getItem("wtrack_dm1_no_subcat_v1") === "1";
      } catch {
        return false;
      }
    }),
    [machineFilter, setMachineFilter] = useState(
      () => readSavedTreeFilter().machineId || "",
    ),
    [operatorFilter, setOperatorFilter] = useState(() => {
      if (!byOperator) return "";
      try {
        return localStorage.getItem("wellen.spk.op.selectedId.v1") || "";
      } catch {
        return "";
      }
    }),
    [draftMachines, setDraftMachines] = useState({}),
    [colPickerOpen, setColPickerOpen] = useState(false),
    colPickerRef = useRef(null),
    [visibleCols, setVisibleCols] = useState(() => {
      const def = Object.fromEntries(VIEW_COLS.map((c) => [c.key, true]));
      try {
        const saved = JSON.parse(localStorage.getItem(colStorageKey) || "{}");
        return { ...def, ...saved };
      } catch {
        return def;
      }
    });
  useEffect(() => {
    if (!colPickerOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setColPickerOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [colPickerOpen]);
  const dm1FlatMode = isOperatorTree && branch === "DM 1";
  const activeDivision = lockedDivision || (dm1FlatMode ? "" : division);
  const toggleDm1NoSubcat = (nextVal) => {
    const enabled = Boolean(nextVal);
    setDm1NoSubcat(enabled);
    if (enabled && branch === "DM 1") setDivision("");
    try {
      localStorage.setItem("wtrack_dm1_no_subcat_v1", enabled ? "1" : "0");
    } catch {}
    if (EMBEDDED && window.parent && window.parent !== window) {
      try {
        window.parent.postMessage(
          { type: "production:dm1NoSubcatChanged", enabled },
          location.origin,
        );
      } catch {}
    }
  };
  useEffect(() => {
    if (!isOperatorTree) return;
    const applyTreeFilter = (f) => {
      if (!f || typeof f !== "object") return;
      setBranch(f.branch || "");
      setDivision(f.division || "");
      setMachineFilter(f.machineId || "");
      setOpenIds([]);
    };
    const onMsg = (e) => {
      if (e.origin !== location.origin) return;
      if (e.data?.type === "production:setOperatorTreeFilter") {
        applyTreeFilter(e.data.filter);
      } else if (e.data?.type === "production:dm1NoSubcatChanged") {
        const en = Boolean(e.data.enabled);
        setDm1NoSubcat(en);
        if (en) setDivision("");
      }
    };
    const onStorage = (e) => {
      if (e.key === "wellen.spk.op.treeFilter.v1") {
        try {
          applyTreeFilter(JSON.parse(e.newValue || "{}"));
        } catch {}
      } else if (e.key === "wtrack_dm1_no_subcat_v1") {
        const en = e.newValue === "1";
        setDm1NoSubcat(en);
        if (en) setDivision("");
      }
    };
    window.addEventListener("message", onMsg);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("message", onMsg);
      window.removeEventListener("storage", onStorage);
    };
  }, [isOperatorTree]);
  const setSelectedOperator = (idVal, notifyParent = true) => {
    setOperatorFilter(idVal);
    setOpenIds([]);
    if (byOperator) {
      try {
        if (idVal) localStorage.setItem("wellen.spk.op.selectedId.v1", idVal);
        else localStorage.removeItem("wellen.spk.op.selectedId.v1");
      } catch {}
      if (notifyParent && EMBEDDED && window.parent && window.parent !== window) {
        const opObj = s.operators.find((op) => op.id === idVal) || null;
        window.parent.postMessage(
          {
            type: "production:operatorSelected",
            operatorId: idVal || "",
            operatorName: opObj?.name || "",
          },
          location.origin,
        );
      }
    }
  };
  useEffect(() => {
    if (!byOperator) return;
    const syncFromStorage = () => {
      try {
        const saved = localStorage.getItem("wellen.spk.op.selectedId.v1") || "";
        setOperatorFilter((prev) => (prev === saved ? prev : saved));
      } catch {}
    };
    syncFromStorage();
    const onMsg = (e) => {
      if (e.origin !== location.origin) return;
      if (e.data?.type === "production:setOperator") {
        setSelectedOperator(e.data.operatorId || "", false);
      }
    };
    const onStorage = (e) => {
      if (e.key === "wellen.spk.op.selectedId.v1") {
        setOperatorFilter(e.newValue || "");
      }
    };
    window.addEventListener("message", onMsg);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", syncFromStorage);
    window.addEventListener("hashchange", syncFromStorage);
    return () => {
      window.removeEventListener("message", onMsg);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", syncFromStorage);
      window.removeEventListener("hashchange", syncFromStorage);
    };
  }, [byOperator]);
  const activeOperatorObj = operatorFilter
    ? s.operators.find((op) => op.id === operatorFilter) || null
    : null;
  const operatorOwnsJobMachine = (j) => {
    if (!activeOperatorObj || !j?.machineId) return false;
    const handled = Array.isArray(activeOperatorObj.machines)
      ? activeOperatorObj.machines
          .map((mn) => String(mn || "").trim().toLowerCase())
          .filter(Boolean)
      : [];
    if (!handled.length) return false;
    const mc = s.machines.find((x) => x.id === j.machineId);
    if (!mc?.name) return false;
    return handled.includes(String(mc.name).trim().toLowerCase());
  };
  const orderMatchesOperator = (o) => {
    if (!byOperator) return true;
    if (!operatorFilter || !activeOperatorObj) return false;
    return jobsFor(o).some((j) => {
      const l = (o.lines || []).find((x) => x.id === j.lineId);
      return jobMatchesScope(j, l);
    });
  };
  const toggleCol = (key) => {
    setVisibleCols((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!Object.values(next).some(Boolean)) return prev;
      try {
        localStorage.setItem(colStorageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const showAllCols = () => {
    const all = Object.fromEntries(VIEW_COLS.map((c) => [c.key, true]));
    setVisibleCols(all);
    try {
      localStorage.setItem(colStorageKey, JSON.stringify(all));
    } catch {}
  };
  const activeViewCols = VIEW_COLS.filter((c) => visibleCols[c.key]);
  useEffect(() => {
    if (!designModal) return;
    const onKey = (e) => {
      if (e.key === "Escape") setDesignModal(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [designModal]);
  const makePlaceholderArt = (o) => {
    const firstLine = o.lines?.[0] || {};
    const titleText = (firstLine.name || o.fileName || o.number || "Artwork").slice(0, 26);
    const subText = [firstLine.machineRaw || "Production", o.fileName || o.customer || ""]
      .filter(Boolean)
      .join(" · ")
      .slice(0, 34);
    const sizeText = (firstLine.size || "600 x 1600 mm") + " · CMYK · 3 mm bleed";
    const esc = (v) =>
      String(v || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="420" viewBox="0 0 260 420"><rect width="260" height="420" fill="#F9FAFB"/><rect x="10" y="10" width="240" height="400" fill="#FFFFFF" stroke="#4F7DF3" stroke-width="1.5" stroke-dasharray="6 4"/><circle cx="130" cy="86" r="40" fill="#DCE6FF"/><circle cx="130" cy="86" r="26" fill="#9BB6F9"/><text x="130" y="92" text-anchor="middle" fill="#101828" font-family="Inter,system-ui,sans-serif" font-size="16" font-weight="800">WP</text><text x="130" y="162" text-anchor="middle" fill="#101828" font-family="Inter,system-ui,sans-serif" font-size="14" font-weight="700">${esc(titleText)}</text><text x="130" y="182" text-anchor="middle" fill="#667085" font-family="Inter,system-ui,sans-serif" font-size="10.5">${esc(subText)}</text><rect x="64" y="202" width="132" height="4" rx="2" fill="#7EA2F7"/><rect x="82" y="213" width="96" height="4" rx="2" fill="#BFD2FC"/><rect x="44" y="256" width="172" height="78" rx="8" fill="#E8F0FE"/><text x="130" y="299" text-anchor="middle" fill="#475467" font-family="Inter,system-ui,sans-serif" font-size="10.5">Print-ready artwork mock</text><text x="130" y="388" text-anchor="middle" fill="#667085" font-family="Inter,system-ui,sans-serif" font-size="9.5">${esc(sizeText)}</text></svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  };
  const isOpen = (id) => openIds.includes(id);
  const toggleOpen = (id) =>
    setOpenIds((prev) => (prev.includes(id) ? [] : [id]));
  const jobsFor = (o) =>
    s.jobs.filter((j) => j.orderId === o.id && j.status !== "cancelled");
  const isJobDone = (j) => {
    if (!j) return false;
    if (j.status === "done") return true;
    const target = Number(j.qty) || 0;
    const done = Math.max(Number(j.completedQty) || 0, Number(j.actualPrintedQty) || 0);
    return target > 0 && done >= target;
  };
  const scopedJobsFor = (o) => {
    const all = jobsFor(o);
    if (!isView) return all;
    const hasScope = Boolean(
      activeDivision || branch || machineFilter || (byOperator && operatorFilter),
    );
    if (!hasScope) return all;
    const scoped = all.filter((j) => {
      const l = (o.lines || []).find((x) => x.id === j.lineId);
      return jobMatchesScope(j, l);
    });
    return scoped.length ? scoped : all;
  };
  const isJobBranchAssigned = (j) =>
    Boolean(j && (j.branchAssignedAt || j.machineId || j.status !== "queue"));
  const stateFor = (o) => {
    const jobs = scopedJobsFor(o);
    if (!jobs.length) return "ready";
    if (jobs.every((j) => isJobDone(j))) return "done";
    if (!isView) {
      return jobs.some((j) => j.status === "queue" && !j.branchAssignedAt)
        ? "ready"
        : "assigned";
    }
    return jobs.some((j) => j.status === "queue") ? "ready" : "assigned";
  };
  const progressFor = (o) => {
    const jobs = scopedJobsFor(o);
    if (!jobs.length) return 0;
    const sumRatio = jobs.reduce((acc, j) => {
      const qty = Number(j.qty) || 0;
      if (isJobDone(j)) return acc + 1;
      if (qty <= 0) return acc;
      const done = Math.max(Number(j.completedQty) || 0, Number(j.actualPrintedQty) || 0);
      return acc + Math.min(1, done / qty);
    }, 0);
    return Math.round((sumRatio / jobs.length) * 100);
  };
  const jobBranch = (j) => {
    const m = s.machines.find((x) => x.id === j.machineId);
    if (m?.branch) return m.branch;
    if (j.branch) return j.branch;
    const ord = s.orders.find((o) => o.id === j.orderId);
    const l = ord?.lines?.find((x) => x.id === j.lineId);
    if (l && lineDivision(l, j) === "A3") return "Cikokol";
    return "";
  };
  const lineDivision = (l, job) => {
    const m = job ? s.machines.find((x) => x.id === job.machineId) : null;
    const raw = [m?.category, m?.division, m?.name, l?.machineRaw]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (/\b(a3|digital|konica|fuji|xerox|ricoh|indigo|docu|offset|laser|print\s*a3)\b/.test(raw)) {
      return "A3";
    }
    if (/\b(outdoor|allwin|flora|taimes|flexi|baliho|spanduk|solvent|ecosolvent)\b/.test(raw)) {
      return "Outdoor";
    }
    if (/\b(indoor|sublime|sublim|swissq|uv|flatbed|latex|epson|roland|mimaki|mutoh|stiker|sticker|dtf)\b/.test(raw)) {
      return "Indoor";
    }
    return "";
  };
  const machinesForDivision = (divName) => {
    const activeMachines = s.machines.filter((m) => m.status !== "inactive");
    if (!divName) return activeMachines;
    const want = divName.toLowerCase();
    return activeMachines.filter((m) => {
      const cat = String(m.category || "").toLowerCase();
      const name = String(m.name || "").toLowerCase();
      if (want === "indoor") return cat === "indoor";
      if (want === "outdoor") return cat === "outdoor";
      if (want === "a3") return /\ba3\b|digital/.test(cat + " " + name);
      return cat.includes(want) || name.includes(want);
    });
  };
  const orderDivisions = (o) => {
    const divs = new Set();
    for (const l of o.lines || []) {
      const lJobs = s.jobs.filter((j) => j.lineId === l.id && j.status !== "cancelled");
      if (lJobs.length) {
        lJobs.forEach((j) => {
          const d = lineDivision(l, j);
          if (d) divs.add(d);
        });
      } else {
        const d = lineDivision(l, null);
        if (d) divs.add(d);
      }
    }
    return ["A3", "Indoor", "Outdoor"].filter((d) => divs.has(d));
  };
  const resolveMachineDivKey = (m) => {
    const raw = `${m?.category || ""} ${m?.name || ""}`.toLowerCase();
    if (/\b(a3|digital\s*offset|indigo)\b/.test(raw)) return "A3";
    if (/\b(indoor)\b/.test(raw)) return "Indoor";
    if (/\b(outdoor)\b/.test(raw)) return "Outdoor";
    if (/\b(flatbed|uv)\b/.test(raw)) return "UV & Flatbed";
    if (/\b(laser|cutting|plotter)\b/.test(raw)) return "Laser & Cutting";
    if (/\b(finishing|proofing|seaming)\b/.test(raw)) return "Finishing & Proofing";
    return String(m?.category || "Produksi").trim();
  };
  const jobMatchesScope = (j, l) => {
    if (byOperator) {
      if (!operatorFilter || !activeOperatorObj) return false;
      if (j.operatorId !== operatorFilter) return false;
      if (!operatorOwnsJobMachine(j)) return false;
    }
    if (machineFilter && j.machineId !== machineFilter) return false;
    if (branch && jobBranch(j) !== branch) return false;
    if (activeDivision) {
      const m = s.machines.find((x) => x.id === j.machineId);
      const divMatch = isOperatorTree && m
        ? resolveMachineDivKey(m) === activeDivision || lineDivision(l, j) === activeDivision
        : lineDivision(l, j) === activeDivision;
      if (!divMatch) return false;
    }
    return true;
  };
  const matchesDivision = (o, div) => {
    if (!div) return true;
    if (isOperatorTree) {
      return jobsFor(o).some((j) => {
        const l = (o.lines || []).find((x) => x.id === j.lineId);
        const m = s.machines.find((x) => x.id === j.machineId);
        return (m && resolveMachineDivKey(m) === div) || lineDivision(l, j) === div;
      });
    }
    return orderDivisions(o).includes(div);
  };
  const isPpicOrder = (o) => Boolean(o?.ppic?.requiresPpic);
  const isPpicAutoAssigned = (o) =>
    Boolean(o?.ppic?.requiresPpic && o?.ppic?.autoAssigned && stateFor(o) === "ready");
  const ppicBypassCount = !isView
    ? (s.orders || []).filter((o) => !isPpicOrder(o)).length
    : 0;
  const viewOrdersPool = isView
    ? s.orders.filter(
        (o) =>
          stateFor(o) !== "ready" &&
          (!byOperator || orderMatchesOperator(o)) &&
          (!isOperatorTree ||
            jobsFor(o).some((j) => {
              const l = (o.lines || []).find((x) => x.id === j.lineId);
              return jobMatchesScope(j, l);
            })),
      )
    : s.orders.filter((o) => isPpicOrder(o));
  const counts = { all: 0, ready: 0, auto_assign: 0, assigned: 0, done: 0 };
  viewOrdersPool.forEach((o) => {
    const st = stateFor(o);
    if (isView && activeDivision && !matchesDivision(o, activeDivision)) return;
    counts.all++;
    if (!isView && isPpicAutoAssigned(o)) {
      counts.auto_assign++;
    } else {
      counts[st]++;
    }
  });
  const divisionCounts = {
    "": viewOrdersPool.length,
    A3: viewOrdersPool.filter((o) => matchesDivision(o, "A3")).length,
    Indoor: viewOrdersPool.filter((o) => matchesDivision(o, "Indoor")).length,
    Outdoor: viewOrdersPool.filter((o) => matchesDivision(o, "Outdoor")).length,
  };
  const operatorTotalQty = isOperator
    ? viewOrdersPool
        .filter((o) => !activeDivision || matchesDivision(o, activeDivision))
        .reduce((sum, o) => {
          for (const l of o.lines || []) {
            const lJobs = s.jobs.filter(
              (j) =>
                j.lineId === l.id &&
                j.status !== "cancelled" &&
                jobMatchesScope(j, l),
            );
            for (const j of lJobs) sum += Number(j.qty) || 0;
          }
          return sum;
        }, 0)
    : 0;
  const orders = viewOrdersPool.filter(
    (o) =>
      (tab === "all" ||
        (!isView && tab === "auto_assign"
          ? isPpicAutoAssigned(o)
          : !isView && tab === "ready"
            ? stateFor(o) === "ready" && !isPpicAutoAssigned(o)
            : stateFor(o) === tab)) &&
      (!isView || matchesDivision(o, activeDivision)) &&
      [o.number, o.invoice, o.fileName, o.customer, o.designer, o.createdBy, ...o.lines.map((l) => l.name)]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (!filterDate ||
        o.date === filterDate ||
        o.at?.slice(0, 10) === filterDate) &&
      (!branch || jobsFor(o).some((j) => jobBranch(j) === branch)) &&
      (!machineFilter || jobsFor(o).some((j) => j.machineId === machineFilter)),
  );
  const toggle = (list, set, key, checked) =>
    set(
      checked ? [...new Set([...list, key])] : list.filter((id) => id !== key),
    );
  const chosenJobs = s.jobs.filter(
    (j) =>
      j.status === "queue" &&
      (selected.includes(j.orderId) || selectedJobs.includes(j.id)),
  );
  const assign = (ids) => setModal({ type: "assign", jobIds: ids });
  function readiness(o) {
    const jobs = jobsFor(o).filter((j) => !["done"].includes(j.status));
    if (!jobs.length) return badge("Selesai", "done");
    const bad = jobs.filter((j) => !j.readiness.ok);
    const requirements = new Map();
    for (const j of jobs.filter(
      (j) => j.step === 0 && !j.issued && !j.reserved,
    )) {
      const l = o.lines.find((l) => l.id === j.lineId);
      for (const b of product(l.productId)?.bom || [])
        requirements.set(
          b.materialId,
          (requirements.get(b.materialId) || 0) + b.perUnit * j.qty,
        );
    }
    if (
      !bad.length &&
      [...requirements].some(([id, qty]) => {
        const inventory = s.inventory.find((m) => m.id === id);
        return (
          inventory?.stockKnown &&
          qty > inventory.onHand - inventory.reserved + 1e-6
        );
      })
    )
      return badge("Bahan kurang", "short");
    return bad.length
      ? badge(
          [...new Set(bad.map((j) => j.readiness.label))].join(" · "),
          bad.some((j) => j.readiness.kind === "short") ? "short" : "unknown",
        )
      : badge("Bahan siap", "ready");
  }
  const ID_MONTHS = [
    "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
    "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
  ];
  const MONTH_MAP = {
    jan: 0, januari: 0, january: 0,
    feb: 1, februari: 1, february: 1,
    mar: 2, maret: 2, march: 2,
    apr: 3, april: 3,
    mei: 4, may: 4,
    jun: 5, juni: 5, june: 5,
    jul: 6, juli: 6, july: 6,
    agu: 7, agt: 7, agustus: 7, aug: 7, august: 7,
    sep: 8, sept: 8, september: 8,
    okt: 9, oktober: 9, oct: 9, october: 9,
    nov: 10, nop: 10, november: 10,
    des: 11, desember: 11, dec: 11, december: 11,
  };
  function fmtDateId(raw, { showTime = false } = {}) {
    const s = String(raw || "").trim();
    if (!s) return { text: "—", sub: "", raw: "" };
    const pad2 = (n) => String(n).padStart(2, "0");
    // 1. ISO timestamp or YYYY-MM-DD
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}:\d{2}))?/);
    if (iso) {
      if (s.includes("T") && (s.endsWith("Z") || /[+-]\d{2}:?\d{2}$/.test(s))) {
        const d = new Date(s);
        if (!Number.isNaN(d.getTime())) {
          const parts = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Jakarta",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          }).formatToParts(d);
          const get = (t) => parts.find((p) => p.type === t)?.value || "";
          const mIdx = Number(get("month")) - 1;
          return {
            text: `${get("day")} ${ID_MONTHS[mIdx] || get("month")} ${get("year")}`,
            sub: showTime ? `${get("hour")}:${get("minute")}` : "",
            raw: s,
          };
        }
      }
      const mIdx = Number(iso[2]) - 1;
      return {
        text: `${iso[3]} ${ID_MONTHS[mIdx] || iso[2]} ${iso[1]}`,
        sub: showTime && iso[4] ? iso[4] : "",
        raw: s,
      };
    }
    // 2. DD/MM/YYYY or DD-MM-YYYY
    const dmy = s.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+(\d{1,2}:\d{2}))?/);
    if (dmy) {
      const yr = dmy[3].length === 2 ? "20" + dmy[3] : dmy[3];
      const mIdx = Number(dmy[2]) - 1;
      if (mIdx >= 0 && mIdx <= 11) {
        return {
          text: `${pad2(dmy[1])} ${ID_MONTHS[mIdx]} ${yr}`,
          sub: showTime && dmy[4] ? dmy[4] : "",
          raw: s,
        };
      }
    }
    // 3. Text date e.g. "07 Oct 2026 16:30:34" or "SABTU 21 NOV 2026"
    const txt = s.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{2,4})(?:\s+(\d{1,2}:\d{2}))?/);
    if (txt) {
      const mIdx = MONTH_MAP[txt[2].toLowerCase()];
      if (mIdx !== undefined) {
        const yr = txt[3].length === 2 ? "20" + txt[3] : txt[3];
        return {
          text: `${pad2(txt[1])} ${ID_MONTHS[mIdx]} ${yr}`,
          sub: showTime && txt[4] ? txt[4] : "",
          raw: s,
        };
      }
    }
    return { text: s, sub: "", raw: s };
  }
  function renderDateCell(raw, opts) {
    const f = fmtDateId(raw, opts);
    return h(
      "td",
      { style: { whiteSpace: "nowrap" }, title: f.raw || undefined },
      h("div", null, f.text),
      f.sub ? h("div", { className: "muted", style: { fontSize: "11px" } }, f.sub) : null,
    );
  }
  function formatItemDesc(rawName) {
    const parts = String(rawName || "")
      .split(/\s*[_-]\s*/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (!parts.length) return [h("div", { key: 0, style: { fontWeight: 500, color: "#101828" } }, "—")];
    return parts.map((part, idx) =>
      h(
        "div",
        {
          key: idx,
          style:
            idx === 0
              ? { fontWeight: 600, color: "#101828", lineHeight: 1.35 }
              : { fontWeight: 400, color: "#344054", fontSize: "0.92em", lineHeight: 1.35 },
        },
        part,
      ),
    );
  }
  const renderDivisionCell = (o, divName) => {
    const divJobs = [];
    for (const l of o.lines || []) {
      const lJobs = s.jobs.filter((j) => j.lineId === l.id && j.status !== "cancelled");
      for (const j of lJobs) {
        if (lineDivision(l, j) === divName) divJobs.push({ job: j, line: l });
      }
    }
    if (!divJobs.length) {
      return h("td", { style: { color: "#98a2b3", textAlign: "center" } }, "—");
    }
    const totalQty = divJobs.reduce((sum, x) => sum + (Number(x.job.qty) || 0), 0);
    const doneQty = divJobs.reduce((sum, x) => sum + (Number(x.job.completedQty) || 0), 0);
    const allDone = divJobs.every((x) => x.job.status === "done");
    const anyRunning = divJobs.some((x) => x.job.status === "running");
    const anyScheduled = divJobs.some((x) => x.job.status === "scheduled");
    const procLabel = allDone
      ? "Selesai"
      : anyRunning
        ? "Berjalan"
        : anyScheduled
          ? "Terjadwal"
          : "Antre";
    const procKind = allDone
      ? "done"
      : anyRunning
        ? "scheduled"
        : anyScheduled
          ? "ready"
          : "unknown";
    const jobIds = divJobs.map((x) => x.job.id);
    return h(
      "td",
      { style: { whiteSpace: "nowrap", verticalAlign: "top" } },
      h(
        "div",
        {
          style: {
            display: "flex",
            alignItems: "center",
            gap: 6,
            marginBottom: 4,
          },
        },
        badge(procLabel, procKind),
      ),
      h(
        "div",
        { style: { fontSize: 12, fontWeight: 700, color: "#101828" } },
        doneQty > 0 && !allDone
          ? `${fmt(doneQty)} / ${fmt(totalQty)}`
          : `Qty ${fmt(totalQty)}`,
      ),
    );
  };
  function detail(o) {
    const visibleLines =
      isView && (activeDivision || byOperator)
        ? o.lines.filter((l) => {
            const lJobs = s.jobs.filter(
              (j) =>
                j.lineId === l.id &&
                j.status !== "cancelled" &&
                (!byOperator || jobMatchesScope(j, l)),
            );
            if (byOperator && !lJobs.length) return false;
            if (!activeDivision) return true;
            return lJobs.length
              ? lJobs.some((j) => lineDivision(l, j) === activeDivision)
              : lineDivision(l, null) === activeDivision;
          })
        : o.lines;
    return h(
      "tr",
      { key: o.id + "detail", className: "plan-detail-row" },
      h(
        "td",
        { colSpan: isView ? activeViewCols.length + 1 : 11 },
        h(
          "div",
          { className: "plan-detail" },
          h(
            "div",
            { className: "row between" },
            h(
              "strong",
              null,
              "Item SPK · " + o.number + (isView && activeDivision ? " · Divisi " + activeDivision : ""),
            ),
            !isView &&
              btn(
                "Assign baris terpilih",
                () => assign(chosenJobs.map((j) => j.id)),
                "primary",
                { disabled: busy || !chosenJobs.length },
              ),
          ),
          table(
            isView
              ? ["Item Desc", "Note", "Mesin", "Qty", "Status"]
              : [
                  "Pilih",
                  "Item Desc / SKU Barang Jadi",
                  "Mesin",
                  "Qty",
                  "Kebutuhan bahan / stok Warehouse",
                  "Status",
                  "Aksi",
                ],
            visibleLines.flatMap((l) => {
              const p = product(l.productId);
              const masterProducts = s.products.filter(
                (x) => x.isMaster || x.id === p?.id,
              );
              const lineArea = (() => {
                const str = String(l.size || "").trim().toLowerCase();
                const m = str.match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/);
                if (!m) return 0;
                const w = parseFloat(m[1].replace(",", "."));
                const len = parseFloat(m[2].replace(",", "."));
                if (!Number.isFinite(w) || !Number.isFinite(len) || w <= 0 || len <= 0) return 0;
                const f = /\bmm\b/.test(str) ? 1e-6 : /\bcm\b/.test(str) ? 1e-4 : 1;
                return Math.round(w * len * f * 10000) / 10000;
              })();
              return s.jobs
                .filter(
                  (j) =>
                    j.lineId === l.id &&
                    j.status !== "cancelled" &&
                    (!byOperator || jobMatchesScope(j, l)),
                )
                .map((j) => {
                  if (isView) {
                    const isDone = j.status === "done";
                    const isRunning = j.status === "running";
                    const divMachines = isOperator
                      ? machinesForDivision(lockedDivision)
                      : [];
                    const selectedMachine = s.machines.find((m) => m.id === j.machineId);
                    const hasDraft = Object.prototype.hasOwnProperty.call(draftMachines, j.id);
                    const dropdownValue = hasDraft
                      ? draftMachines[j.id]
                      : divMachines.some((m) => m.id === j.machineId)
                        ? j.machineId
                        : "";
                    const machineOptions = divMachines.map((m) => ({
                      id: m.id,
                      name: `${m.name}${m.branch ? " · " + m.branch : ""}`,
                    }));
                    const noteVal = l.note || o.note || "";
                    return h(
                      "tr",
                      { key: j.id },
                      h(
                        "td",
                        { style: { verticalAlign: "top" } },
                        h("div", { style: { marginBottom: 2 } }, ...formatItemDesc(l.name)),
                        h(
                          "small",
                          {
                            className: "muted",
                            style: { display: "block", marginBottom: isOperator ? 6 : 0 },
                          },
                          [l.size, l.finishing].filter(Boolean).join(" · "),
                        ),
                        isOperator &&
                          h(
                            "div",
                            { style: { maxWidth: 280 } },
                            select(
                              dropdownValue,
                              (v) => {
                                setDraftMachines((prev) => ({ ...prev, [j.id]: v }));
                              },
                              machineOptions,
                              `Pilih Mesin ${lockedDivision}…`,
                            ),
                          ),
                      ),
                      h(
                        "td",
                        { style: { verticalAlign: "top", maxWidth: 220 } },
                        noteVal
                          ? h(
                              "div",
                              {
                                style: {
                                  fontSize: 12,
                                  color: "#b54708",
                                  fontWeight: 500,
                                  lineHeight: 1.35,
                                  whiteSpace: "pre-wrap",
                                },
                              },
                              noteVal,
                            )
                          : h("span", { className: "muted" }, "—"),
                      ),
                      h(
                        "td",
                        { style: { verticalAlign: "top" } },
                        h(
                          "strong",
                          { style: { fontSize: "1.2em", lineHeight: 1.25 } },
                          (isOperator && (isRunning || isDone) && selectedMachine?.name) ||
                            l.machineRaw ||
                            "—",
                        ),
                      ),
                      h(
                        "td",
                        { style: { verticalAlign: "top" } },
                        h(
                          "strong",
                          { style: { fontSize: "1.35em", lineHeight: 1.2 } },
                          fmt(j.qty),
                          l.unit || p.unit ? " " + (l.unit || p.unit) : "",
                        ),
                      ),
                      h(
                        "td",
                        { style: { verticalAlign: "top", whiteSpace: "nowrap" } },
                        (() => {
                          const itemPct =
                            j.qty > 0
                              ? Math.min(100, Math.round((Number(j.completedQty || 0) / j.qty) * 100))
                              : 0;
                          const labelText = isDone
                            ? "Selesai Cetak"
                            : isRunning
                              ? "Proses Print"
                              : j.status === "scheduled"
                                ? "Terjadwal"
                                : "Antre";
                          const badgeKind = isDone
                            ? "done"
                            : isRunning
                              ? "scheduled"
                              : j.status === "scheduled"
                                ? "ready"
                                : "unknown";
                          return h(
                            "div",
                            { style: { display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" } },
                            badge(labelText, badgeKind),
                            h(
                              "span",
                              { className: "muted", style: { fontSize: 11.5 } },
                              isDone
                                ? `Hasil: ${fmt(j.actualPrintedQty || j.completedQty)} / ${fmt(j.qty)} (100%)`
                                : `${fmt(j.completedQty)} / ${fmt(j.qty)} (${itemPct}%)`,
                            ),
                            j.excessQty > 0 &&
                              h(
                                "span",
                                {
                                  style: {
                                    fontSize: 11,
                                    color: "#b42318",
                                    fontWeight: 600,
                                  },
                                },
                                `${j.excessType === "reject" ? "Reject" : "Kelebihan"} +${fmt(j.excessQty)}`,
                              ),
                          );
                        })(),
                      ),
                    );
                  }
                  return h(
                    "tr",
                    { key: j.id },
                    td(
                      h("input", {
                        type: "checkbox",
                        checked: selectedJobs.includes(j.id),
                        disabled: j.status !== "queue",
                        "aria-label": "Pilih item " + l.name,
                        onChange: (e) =>
                          toggle(
                            selectedJobs,
                            setSelectedJobs,
                            j.id,
                            e.target.checked,
                          ),
                      }),
                    ),
                    h(
                      "td",
                      { style: { verticalAlign: "top" } },
                      h("div", { style: { marginBottom: 2 } }, ...formatItemDesc(l.name)),
                      h(
                        "small",
                        { className: "muted", style: { display: "block", marginBottom: 6 } },
                        [l.size, l.finishing].filter(Boolean).join(" · "),
                      ),
                      !j.reserved && !j.issued
                        ? select(
                            p?.id || "",
                            (v) => {
                              if (v && v !== p?.id) {
                                cmd(
                                  "assignLineProduct",
                                  { lineId: l.id, productId: v },
                                  "SKU barang jadi & bahan diperbarui otomatis.",
                                );
                              }
                            },
                            masterProducts.map((mp) => ({
                              id: mp.id,
                              name: mp.sku + " · " + mp.name,
                            })),
                            "Pilih SKU Barang Jadi…",
                          )
                        : h("span", { className: "mono" }, p?.sku),
                    ),
                    h(
                      "td",
                      { style: { verticalAlign: "top" } },
                      h(
                        "strong",
                        { style: { fontSize: "1.2em", lineHeight: 1.25 } },
                        l.machineRaw || "—",
                      ),
                    ),
                    h(
                      "td",
                      { style: { verticalAlign: "top" } },
                      h(
                        "strong",
                        { style: { fontSize: "1.35em", lineHeight: 1.2 } },
                        fmt(j.qty),
                        l.unit || p.unit ? " " + (l.unit || p.unit) : "",
                      ),
                      h(
                        "div",
                        { className: "muted" },
                        j.part ? "Bagian " + j.part : j.stepName,
                      ),
                    ),
                    h(
                      "td",
                      { style: { verticalAlign: "top" } },
                      p.bom.length
                        ? p.bom.map((b) => {
                            const inv = s.inventory.find(
                              (m) => m.id === b.materialId,
                            );
                            const mult = b.scaleByArea && lineArea > 0 ? lineArea : 1;
                            const needQty = Math.round(b.perUnit * mult * j.qty * 10000) / 10000;
                            return h(
                              "div",
                              { key: b.materialId, className: "need-line" },
                              h("strong", null, material(b.materialId)?.sku),
                              " · ",
                              material(b.materialId)?.name,
                              h(
                                "div",
                                { className: "muted" },
                                "Butuh ",
                                fmt(needQty),
                                " ",
                                material(b.materialId)?.unit,
                                " / tersedia ",
                                inv?.stockKnown
                                  ? fmt(inv.onHand - inv.reserved)
                                  : "belum diisi",
                              ),
                            );
                          })
                        : badge("Pemetaan bahan belum diisi", "unmapped"),
                      btn(
                        "Atur bahan",
                        () =>
                          setModal({
                            type: "bom",
                            id: p.id,
                            spkNumber: o.number,
                            spkQty: j.qty,
                            spkUnit: l.unit || p.unit,
                            bom: p.bom.length
                              ? p.bom.map((b) => ({ ...b }))
                              : [{ materialId: "", perUnit: "" }],
                          }),
                        "link",
                      ),
                      h(
                        "div",
                        null,
                        btn(
                          "SKU / satuan",
                          () => setModal({ type: "product", ...p }),
                          "link",
                        ),
                      ),
                    ),
                    td(
                      badge(
                        j.status === "queue" && j.branchAssignedAt
                          ? `Branch ${j.branch}`
                          : statusName[j.status],
                        j.status === "queue" && j.branchAssignedAt ? "scheduled" : j.status,
                      ),
                      h(
                        "div",
                        null,
                        badge(j.readiness.label, j.readiness.kind),
                      ),
                    ),
                    td(
                      h(
                        "div",
                        { className: "row" },
                        j.status === "queue" &&
                          btn(
                            j.branchAssignedAt ? "Ubah Branch" : "Assign",
                            () => assign([j.id]),
                            j.branchAssignedAt ? "" : "primary",
                          ),
                        !["cancelled", "done"].includes(j.status) &&
                          (() => {
                            const hasNextStep = s.jobs.some((x) =>
                              x.dependsOn.includes(j.id),
                            );
                            const splitBlockedReason = j.issued
                              ? "Tidak bisa split karena bahan sudah dikeluarkan / produksi berjalan"
                              : j.reserved
                                ? "Lepas reservasi bahan di Detail terlebih dahulu untuk split"
                                : hasNextStep
                                  ? "Tidak bisa split karena sudah ada tahap lanjutan"
                                  : "";
                            return btn(
                              "Split qty",
                              () =>
                                setModal({
                                  type: "split",
                                  id: j.id,
                                  values: [j.qty / 2, j.qty / 2],
                                }),
                              "",
                              splitBlockedReason
                                ? { disabled: true, title: splitBlockedReason }
                                : {},
                            );
                          })(),
                        btn(
                          "Detail",
                          () => setModal({ type: "job", id: j.id }),
                          "link",
                        ),
                      ),
                    ),
                  );
                });
            }),
          ),
        ),
      ),
    );
  }
  const activeJobs = s.jobs.filter((j) => !["done", "cancelled"].includes(j.status));
  const unmappedJobsCount = activeJobs.filter((j) => {
    const l = s.orders.flatMap((o) => o.lines).find((x) => x.id === j.lineId);
    return !(product(l?.productId)?.bom || []).length;
  }).length;
  const shortJobsCount = activeJobs.filter((j) => j.readiness?.kind === "short").length;

  const kpiCard = (iconBg, iconColor, iconName, label, value) =>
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
    );

  return h(
    React.Fragment,
    null,
    h(
      "div",
      { className: "wp-kpi-grid" },
      ...(byOperator || isOperator
        ? [
            kpiCard(
              "#EFF8FF",
              "#175CD3",
              "box",
              lockedDivision ? `Total SPK ${lockedDivision}` : "SPK Ditugaskan",
              counts.all,
            ),
            kpiCard("#FFFAEB", "#B54708", "activity", "Proses Print", counts.assigned),
            kpiCard(
              "#F4F3FF",
              "#5925DC",
              "layers",
              lockedDivision ? `Total Qty ${lockedDivision}` : "Total Qty Tugas",
              fmt(operatorTotalQty),
            ),
            kpiCard("#ECFDF3", "#027A48", "checkCircle", "Selesai Cetak", counts.done),
          ]
        : isView
        ? [
            kpiCard("#EFF8FF", "#175CD3", "box", "Sedang Produksi", counts.assigned),
            kpiCard("#F4F3FF", "#5925DC", "layers", "Divisi A3", divisionCounts.A3),
            kpiCard("#FFFAEB", "#B54708", "activity", "Divisi Indoor", divisionCounts.Indoor),
            kpiCard("#ECFDF3", "#027A48", "checkCircle", "Divisi Outdoor / Selesai", `${divisionCounts.Outdoor} / ${counts.done}`),
          ]
        : [
            kpiCard("#EFF8FF", "#175CD3", "box", "SPK PPIC Menunggu Assign", counts.ready),
            kpiCard("#FEF3F2", "#B42318", "alertCircle", "Auto Assign (> 2 Jam)", counts.auto_assign),
            kpiCard("#FFFAEB", "#B54708", "layers", "Langsung ke Produksi (Non-PPIC)", ppicBypassCount),
            kpiCard("#ECFDF3", "#027A48", "checkCircle", "SPK PPIC Sudah Assign / Selesai", counts.assigned + counts.done),
          ]),
    ),
    h(
      "section",
      { className: "plan-table panel" },
    h(
      "div",
      { className: "plan-tabs" },
      (isView
        ? [
            ["all", "Semua"],
            ["assigned", "Sedang Produksi"],
            ["done", "Selesai"],
          ]
        : [
            ["ready", "Belum Assign"],
            ["auto_assign", "Auto Assign"],
            ["assigned", "Sudah Assign"],
            ["done", "Selesai"],
          ]
      ).map(([key, label]) =>
        btn(
          h(
            React.Fragment,
            null,
            label,
            h(
              "span",
              {
                className: "tab-count",
                style:
                  key === "auto_assign" && counts.auto_assign > 0
                    ? { background: "#DC2626", color: "#fff" }
                    : undefined,
              },
              counts[key],
            ),
          ),
          () => {
            setTab(key);
            setSelected([]);
            setSelectedJobs([]);
          },
          tab === key ? "active" : "",
        ),
      ),
    ),
    isView &&
      !isOperator &&
      h(
        "div",
        {
          className: "plan-division-bar row",
          style: {
            padding: "10px 16px 2px",
            gap: 8,
            flexWrap: "wrap",
            alignItems: "center",
          },
        },
        h("span", { className: "muted", style: { fontWeight: 600, fontSize: 12 } }, "Divisi:"),
        [
          ["", "Semua Divisi"],
          ["A3", "A3"],
          ["Indoor", "Indoor"],
          ["Outdoor", "Outdoor"],
        ].map(([divKey, label]) =>
          btn(
            h(
              React.Fragment,
              null,
              label,
              " ",
              h("span", { className: "tab-count" }, divisionCounts[divKey]),
            ),
            () => {
              setDivision(divKey);
              setSelected([]);
              setSelectedJobs([]);
            },
            division === divKey ? "primary" : "",
            { key: divKey || "all-div" },
          ),
        ),
      ),
    (() => {
      const branchMachines = s.machines.filter(
        (m) => m.status !== "inactive" && (!branch || m.branch === branch),
      );
      const divOptions = [
        ...new Set(branchMachines.map((m) => resolveMachineDivKey(m))),
      ].map((d) => ({ id: d, name: `Divisi ${d}` }));
      const divMachines = branchMachines.filter(
        (m) => !activeDivision || resolveMachineDivKey(m) === activeDivision,
      );
      const pickedMachine = s.machines.find((m) => m.id === machineFilter);
      return h(
        "div",
        { className: "plan-toolbar row between" },
        h(
          "div",
          { className: "row", style: { flexWrap: "wrap", gap: 8 } },
          input(query, setQuery, "search", {
            placeholder: "Cari nomor SPK atau customer…",
          }),
          input(filterDate, setFilterDate, "date", {
            "aria-label": "Tanggal SPK",
          }),
          btn(
            h(
              "span",
              { style: { display: "inline-flex", alignItems: "center", gap: 4 } },
              svgIcon("print"),
              selected.length > 0 &&
                h(
                  "span",
                  {
                    style: {
                      fontSize: 11,
                      fontWeight: 700,
                      lineHeight: 1,
                    },
                  },
                  selected.length,
                ),
            ),
            () =>
              setPrint({
                type: "batch",
                ids: selected.slice(),
                division: activeDivision || "",
                machineId: machineFilter || "",
                operatorId: byOperator ? operatorFilter || "" : "",
                lockDivision: !!lockedDivision,
                operatorView: isOperator,
              }),
            selected.length > 0 ? "primary" : "icon-btn",
            {
              disabled: selected.length === 0,
              title: selected.length
                ? `Batch Print (${selected.length} SPK)`
                : "Pilih SPK untuk Batch Print",
              "aria-label": "Batch Print SPK",
              style: { height: 34, padding: selected.length > 0 ? "0 10px" : "0 8px" },
            },
          ),
          !byOperator &&
            select(
              branch,
              (v) => {
                setBranch(v);
                if (isOperatorTree) {
                  setDivision("");
                  setMachineFilter("");
                }
              },
              [...new Set(s.machines.map((m) => m.branch))].map((b) => ({
                id: b,
                name: b,
              })),
              "Semua Branch",
            ),
          byOperator &&
            activeOperatorObj &&
            (() => {
              const handled = new Set(
                (activeOperatorObj.machines || []).map((mn) =>
                  String(mn || "").trim().toLowerCase(),
                ),
              );
              const myMachines = s.machines.filter(
                (m) =>
                  m.status !== "inactive" &&
                  handled.has(String(m.name || "").trim().toLowerCase()),
              );
              if (myMachines.length <= 1) return null;
              return select(
                machineFilter,
                setMachineFilter,
                myMachines.map((m) => ({ id: m.id, name: m.name })),
                "Semua Mesin Saya",
              );
            })(),
          isOperatorTree &&
            !dm1FlatMode &&
            select(
              division,
              (v) => {
                setDivision(v);
                setMachineFilter("");
              },
              divOptions,
              "Semua Divisi",
            ),
          isOperatorTree &&
            select(
              machineFilter,
              setMachineFilter,
              divMachines.map((m) => ({
                id: m.id,
                name: `${m.name}${!branch && m.branch ? " (" + m.branch + ")" : ""}`,
              })),
              "Semua Mesin",
            ),
        ),
        h(
          "div",
          { className: "row" },
          isOperatorTree &&
            (branch || activeDivision || pickedMachine) &&
            h(
              "span",
              { className: "muted", style: { fontSize: 12 } },
              [
                branch || "Semua Branch",
                !dm1FlatMode
                  ? activeDivision
                    ? `Divisi ${activeDivision}`
                    : "Semua Divisi"
                  : null,
                pickedMachine ? pickedMachine.name : "Semua Mesin",
              ]
                .filter(Boolean)
                .join(" · "),
            ),
          !isOperator &&
            btn(
              "Expand All",
              () => setOpenIds(orders.map((o) => o.id)),
              "",
              { disabled: !orders.length || orders.every((o) => isOpen(o.id)) },
            ),
          !isOperator &&
            btn(
              "Collapse All",
              () => setOpenIds([]),
              "",
              { disabled: !openIds.length },
            ),
        isView &&
          btn(
            `Pilih Kolom (${activeViewCols.length}/${VIEW_COLS.length})`,
            () => setColPickerOpen((v) => !v),
            colPickerOpen ? "primary" : "",
          ),
        btn(
          svgIcon("refresh"),
          () => ctx.toast("Data diperbarui otomatis setiap 5 detik."),
          "icon-btn",
          { title: isView ? "Refresh Production View" : "Refresh Production Plan", "aria-label": isView ? "Refresh Production View" : "Refresh Production Plan" },
        ),
        ),
      );
    })(),
    !isView &&
      h(
        "div",
        { className: "plan-assign-strip row between" },
        h(
          "div",
          null,
          h("strong", null, "Assign SPK ke mesin"),
          h(
            "div",
            { className: "muted" },
            chosenJobs.length
              ? `${selected.length} SPK · ${chosenJobs.length} baris kerja dipilih`
              : "Pilih beberapa SPK sekaligus atau buka SPK untuk memilih baris item.",
          ),
        ),
        h(
          "div",
          { className: "row", style: { gap: 8 } },
          btn(
            "Assign Terpilih",
            () => assign(chosenJobs.map((j) => j.id)),
            "primary",
            { disabled: busy || !chosenJobs.length },
          ),
        ),
      ),
    isView &&
      colPickerOpen &&
      h(
        "div",
        {
          className: "spk-col-picker-bar",
          style: {
            background: "#F8FAFC",
            borderBottom: "1px solid #EAECF0",
            padding: "10px 16px",
          },
        },
        h(
          "div",
          {
            className: "row between",
            style: { marginBottom: 8 },
          },
          h("strong", { style: { fontSize: 12, color: "#344054" } }, "Tampilkan Kolom"),
          h(
            "div",
            { className: "row", style: { gap: 10 } },
            btn("Semua", showAllCols, "link", { style: { fontSize: 11.5, padding: 0 } }),
            btn("Tutup", () => setColPickerOpen(false), "link", { style: { fontSize: 11.5, padding: 0 } }),
          ),
        ),
        h(
          "div",
          { style: { display: "flex", flexWrap: "wrap", gap: "6px 8px" } },
          VIEW_COLS.map((col) => {
            const checked = !!visibleCols[col.key];
            return h(
              "label",
              {
                key: col.key,
                style: {
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "4px 10px",
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: checked ? 600 : 500,
                  cursor: "pointer",
                  border: checked ? "1px solid #FED7AA" : "1px solid #E4E7EC",
                  background: checked ? "#FFF7ED" : "#FFFFFF",
                  color: checked ? "#9A3412" : "#344054",
                },
              },
              h("input", {
                type: "checkbox",
                checked,
                onChange: () => toggleCol(col.key),
                style: { cursor: "pointer" },
              }),
              col.label,
            );
          }),
        ),
      ),
    h(
      "div",
      { className: "plan-table-scroll" + (isView ? " is-view-scroll" : "") },
      table(
        isView
          ? [
            h("input", {
              type: "checkbox",
              "aria-label": "Pilih semua SPK",
              checked:
                orders.length > 0 && orders.every((o) => selected.includes(o.id)),
              onChange: (e) =>
                setSelected(e.target.checked ? orders.map((o) => o.id) : []),
            }),
            ...activeViewCols.map((c) => c.label),
          ]
        : [
            h("input", {
              type: "checkbox",
              "aria-label": "Pilih semua SPK",
              checked:
                orders.length > 0 && orders.every((o) => selected.includes(o.id)),
              onChange: (e) =>
                setSelected(e.target.checked ? orders.map((o) => o.id) : []),
            }),
            "No. SPK",
            "Nama PT",
            "Preview",
            "Deskprint",
            "Tgl Import",
            "Tanggal SPK",
            "Deadline",
            "Kebutuhan Bahan",
            "Status",
            "Aksi",
          ],
      orders.flatMap((o) => {
        const orderVisibleJobs = jobsFor(o).filter((j) => {
          const l = (o.lines || []).find((x) => x.id === j.lineId);
          return jobMatchesScope(j, l);
        });
        const resolveStrictDiv = (raw) => {
          const low = String(raw || "").trim().toLowerCase();
          if (!low) return "";
          if (/\b(a3|digital|konica|fuji|xerox|ricoh|indigo|docu|offset|print\s*a3)\b/.test(low)) return "A3";
          if (/\b(outdoor|allwin|flora|taimes|flexi|baliho|spanduk|solvent|ecosolvent)\b/.test(low)) return "Outdoor";
          if (/\b(uv|flatbed|swissq|impala|nyala|docan|dilli|jhf)\b/.test(low)) return "UV & Flatbed";
          if (/\b(cutting|laser|plotter|graphtec|summa|zund|kongberg|laminating|finishing|proofing|seaming)\b/.test(low)) return "Cutting";
          if (/\b(indoor|sublime|sublim|latex|epson|roland|mimaki|mutoh|stiker|sticker|dtf|albatros|luster|vinyl)\b/.test(low)) return "Indoor";
          return "";
        };
        const jobMatchesAssignedMachine = (j) => {
          const l = (o.lines || []).find((x) => x.id === j.lineId);
          const mc = j.machineId ? s.machines.find((x) => x.id === j.machineId) : null;
          if (!l || !mc) return true;
          const rawDiv = resolveStrictDiv(l.machineRaw);
          const mcDiv = resolveStrictDiv(`${mc.category || ""} ${mc.name || ""}`);
          if (rawDiv && mcDiv && rawDiv !== mcDiv) return false;
          return true;
        };
        const openOperatorDrawer = (preferredMachineId) => {
          const scopedJobs = orderVisibleJobs.length ? orderVisibleJobs : jobsFor(o);
          const focusMachineId =
            preferredMachineId || machineFilter || scopedJobs[0]?.machineId || "";
          const machineJobs = focusMachineId
            ? scopedJobs.filter((j) => j.machineId === focusMachineId)
            : scopedJobs;
          const strictJobs = machineJobs.filter(jobMatchesAssignedMachine);
          const targetJobs = strictJobs.length
            ? strictJobs
            : machineJobs.length
              ? machineJobs
              : scopedJobs;
          const first = targetJobs[0];
          if (!first) return;
          setModal({
            type: "operatorSpk",
            orderId: o.id,
            jobId: first.id,
            machineId: focusMachineId,
            jobIds: targetJobs.map((x) => x.id),
            printedQty:
              first.actualPrintedQty > 0
                ? first.actualPrintedQty
                : first.completedQty > 0
                  ? first.completedQty
                  : first.qty,
            excessType: first.excessType || "overprint",
            excessNote: first.excessNote || "",
            transferMachineId: "",
            transferReason: "",
          });
        };
        const pendingTransfersForOrder = (s.machineTransferRequests || []).filter(
          (r) => r.orderId === o.id && r.status === "pending",
        );
        const excessJobsForOrder = orderVisibleJobs.filter((j) => j.excessQty > 0);
        const cellMap = {
          customer: td(o.customer || "—"),
          number: td(
            btn(
              (isOperator ? "" : isOpen(o.id) ? "⌄  " : "›  ") + o.number,
              () => (isOperator ? openOperatorDrawer() : toggleOpen(o.id)),
              "plan-number",
              isOperator
                ? { title: "Klik untuk buka panel hasil cetak & pindah mesin" }
                : {},
            ),
            h(
              "div",
              { className: "muted" },
              isOperator ? orderVisibleJobs.length : o.lines.length,
              " item",
              o.sample ? " · Sampel" : "",
            ),
            Array.isArray(o.printLogs) &&
              o.printLogs.length > 0 &&
              (() => {
                const lastP = o.printLogs[0];
                const lastTime = lastP?.at
                  ? new Date(lastP.at).toLocaleTimeString("id-ID", {
                      timeZone: "Asia/Jakarta",
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: false,
                    })
                  : "";
                const tip = o.printLogs
                  .slice(0, 5)
                  .map((lg) => {
                    const t = lg.at
                      ? new Date(lg.at).toLocaleString("id-ID", {
                          timeZone: "Asia/Jakarta",
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "";
                    return `${lg.by || "Admin"}${lg.division ? " (" + lg.division + ")" : ""} · ${t}`;
                  })
                  .join("\n");
                return h(
                  "div",
                  {
                    title: "Log Print SPK:\n" + tip,
                    style: {
                      fontSize: 10.5,
                      color: "#027A48",
                      fontWeight: 600,
                      marginTop: 2,
                      whiteSpace: "nowrap",
                    },
                  },
                  `🖨 ${o.printLogs.length}× · ${lastP.by || "Admin"}${lastTime ? " " + lastTime : ""}`,
                );
              })(),
            isOperator &&
              pendingTransfersForOrder.length > 0 &&
              h(
                "div",
                { style: { marginTop: 4 } },
                badge("Menunggu Approval Pindah Mesin", "unknown"),
              ),
            isOperator &&
              excessJobsForOrder.length > 0 &&
              h(
                "div",
                { style: { marginTop: 4 } },
                badge(
                  excessJobsForOrder.some((j) => j.excessType === "reject")
                    ? `Ada Reject (+${fmt(excessJobsForOrder.reduce((a, b) => a + (b.excessQty || 0), 0))})`
                    : `Kelebihan Cetak (+${fmt(excessJobsForOrder.reduce((a, b) => a + (b.excessQty || 0), 0))})`,
                  excessJobsForOrder.some((j) => j.excessType === "reject")
                    ? "short"
                    : "unknown",
                ),
              ),
          ),
          machines: td(
            (() => {
              const scopeJobs = byOperator
                ? orderVisibleJobs
                : orderVisibleJobs.length
                  ? orderVisibleJobs
                  : jobsFor(o);
              const assignedMap = new Map();
              scopeJobs.forEach((j) => {
                if (!j.machineId) return;
                const mc = s.machines.find((m) => m.id === j.machineId);
                if (!mc) return;
                const op = j.operatorId
                  ? s.operators.find((u) => u.id === j.operatorId)
                  : null;
                const prev = assignedMap.get(mc.id) || {
                  id: mc.id,
                  name: mc.name,
                  count: 0,
                  ops: new Set(),
                };
                prev.count += 1;
                if (op?.name) prev.ops.add(op.name);
                assignedMap.set(mc.id, prev);
              });
              const list = [...assignedMap.values()];
              if (!list.length) {
                return h("span", { className: "muted", style: { fontSize: 12 } }, "Belum assign");
              }
              return h(
                "div",
                { className: "op-assigned-machines" },
                ...list.map((mc) => {
                  const opsText = [...mc.ops].join(", ");
                  return h(
                    "button",
                    {
                      key: mc.id,
                      type: "button",
                      className: "op-machine-link",
                      title: `Klik untuk cetak SPK ${o.number} khusus mesin ${mc.name}${opsText ? " (Op: " + opsText + ")" : ""}`,
                      onClick: (e) => {
                        e.stopPropagation();
                        setPrint({
                          type: "spk",
                          id: o.id,
                          division: activeDivision || "",
                          machineId: mc.id,
                          operatorId: byOperator ? operatorFilter || "" : "",
                          lockDivision: !!lockedDivision,
                          operatorView: isOperator,
                        });
                      },
                    },
                    mc.name,
                  );
                }),
              );
            })(),
          ),
          preview: td(
            h(
              "button",
              {
                type: "button",
                className: "wp-thumb",
                onClick: () =>
                  setDesignModal({
                    order: o,
                    src: o.designUrl || makePlaceholderArt(o),
                  }),
                title: "Klik untuk melihat preview desain",
                "aria-label": "Preview desain " + o.number,
              },
              h("img", {
                src: o.designUrl || makePlaceholderArt(o),
                alt: "Preview " + o.number,
              }),
            ),
          ),
          deskprint: td(o.designer || o.createdBy || "—"),
          importDate: renderDateCell(o.at),
          spkDate: renderDateCell(o.date, { showTime: true }),
          deadline: renderDateCell(o.deadline),
          divA3: renderDivisionCell(o, "A3"),
          divIndoor: renderDivisionCell(o, "Indoor"),
          divOutdoor: renderDivisionCell(o, "Outdoor"),
          readiness: td(readiness(o)),
          status: td(
            !isView && isPpicAutoAssigned(o)
              ? badge("⚠ > 2 Jam · Auto Assign", "short")
              : badge(
                  isView
                    ? stateFor(o) === "done"
                      ? "Selesai Cetak"
                      : "Proses Print"
                    : {
                        ready: "Belum Assign",
                        assigned: "Sudah Assign",
                        done: "Selesai Cetak",
                      }[stateFor(o)],
                  stateFor(o) === "done"
                    ? "done"
                    : stateFor(o) === "ready"
                      ? "ready"
                      : "scheduled",
                ),
            !isView &&
              Array.isArray(o.ppic?.matchedRules) &&
              o.ppic.matchedRules.length > 0 &&
              h(
                "div",
                { className: "muted", style: { fontSize: 10.5, marginTop: 3, lineHeight: 1.3 } },
                o.ppic.matchedRules
                  .map((r) => `${r.label}: ${fmt(r.value)} ${r.unit === "m2" ? "m²" : "pcs"}`)
                  .join(" · "),
              ),
          ),
          progress: td(
            progressFor(o) + "%",
            h(
              "div",
              { className: "progress" },
              h("span", { style: { width: progressFor(o) + "%" } }),
            ),
          ),
          actions: td(
            h(
              "div",
              { className: "plan-actions" },
              !isView &&
                btn(
                  "Assign",
                  () =>
                    assign(
                      jobsFor(o)
                        .filter((j) => j.status === "queue")
                        .map((j) => j.id),
                    ),
                  "",
                  {
                    disabled:
                      busy || !jobsFor(o).some((j) => j.status === "queue"),
                  },
                ),
              isOperator &&
                h(
                  "button",
                  {
                    type: "button",
                    className: "op-view-btn",
                    onClick: () => openOperatorDrawer(),
                    title: "Lihat & Input Hasil Cetak",
                    "aria-label": "Lihat & Input Hasil Cetak " + o.number,
                  },
                  h(
                    "svg",
                    {
                      className: "op-eye-svg",
                      viewBox: "0 0 24 24",
                      fill: "none",
                      stroke: "currentColor",
                      strokeWidth: "2",
                      strokeLinecap: "round",
                      strokeLinejoin: "round",
                      "aria-hidden": "true",
                    },
                    h("path", {
                      className: "op-eye-lid",
                      d: "M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z",
                    }),
                    h("circle", {
                      className: "op-eye-pupil",
                      cx: "12",
                      cy: "12",
                      r: "3",
                    }),
                  ),
                ),
              btn(
                svgIcon("print"),
                () =>
                  setPrint({
                    type: "spk",
                    id: o.id,
                    division: activeDivision || "",
                    machineId: machineFilter || "",
                    operatorId: byOperator ? operatorFilter || "" : "",
                    lockDivision: !!lockedDivision,
                    operatorView: isOperator,
                  }),
                "icon-btn",
                {
                  title: activeDivision
                    ? `Print ${o.number} (Divisi ${activeDivision})`
                    : "Print " + o.number,
                  "aria-label": activeDivision
                    ? `Print ${o.number} Divisi ${activeDivision}`
                    : "Print " + o.number,
                },
              ),
              !isOperator &&
                btn(
                  svgIcon("chevron"),
                  () => toggleOpen(o.id),
                  "icon-btn",
                  {
                    title: "Detail " + o.number,
                    "aria-label": "Detail " + o.number,
                  },
                ),
              !isOperator &&
                btn(
                  svgIcon("trash"),
                  () => {
                    if (confirm("Hapus " + o.number + "?"))
                      cmd("deleteOrder", { id: o.id });
                  },
                  "icon-btn danger",
                  {
                    title: "Hapus " + o.number,
                    "aria-label": "Hapus " + o.number,
                  },
                ),
            ),
          ),
        };
        const orderedKeys = isView
          ? activeViewCols.map((c) => c.key)
          : [
              "number",
              "customer",
              "preview",
              "deskprint",
              "importDate",
              "spkDate",
              "deadline",
              "readiness",
              "status",
              "actions",
            ];
        const rowAlertOverdue = !isView && isPpicAutoAssigned(o);
        return [
          h(
            "tr",
            {
              key: o.id,
              style: rowAlertOverdue
                ? { background: "#FEF2F2", boxShadow: "inset 3px 0 0 #DC2626" }
                : undefined,
            },
            td(
              h("input", {
                type: "checkbox",
                "aria-label": "Pilih " + o.number,
                checked: selected.includes(o.id),
                onChange: (e) =>
                  toggle(selected, setSelected, o.id, e.target.checked),
              }),
            ),
            ...orderedKeys.map((k) => cellMap[k]),
          ),
          ...(isOpen(o.id) ? [detail(o)] : []),
        ];
      }),
      ),
    ),
    h(
      "div",
      { className: "plan-footer row between" },
      h(
        "span",
        { className: "muted" },
        `${orders.length} SPK ditampilkan · kebutuhan bahan dihitung dari item dan stok Warehouse`,
      ),
      h(
        "div",
        { className: "row" },
        btn("Buat 5 SPK sampel", () => cmd("samples"), "link", {
          disabled: busy || s.orders.some((o) => o.sample),
        }),
        btn(
          "Hapus sampel",
          () => {
            if (confirm("Hapus seluruh sampel uji?")) cmd("deleteSamples");
          },
          "link danger",
          { disabled: busy || !s.orders.some((o) => o.sample) },
        ),
      ),
    ),
    ),
    designModal &&
      ReactDOM.createPortal(
        h(
          "div",
          {
            className: "wp-design-overlay",
            onClick: () => setDesignModal(null),
          },
          h(
            "section",
            {
              className: "wp-design-modal",
              role: "dialog",
              "aria-modal": true,
              "aria-label": "Preview Desain " + designModal.order.number,
              onClick: (e) => e.stopPropagation(),
            },
            h(
              "div",
              { className: "wp-design-modal-head" },
              h(
                "div",
                { className: "wp-design-modal-title-wrap" },
                h(
                  "span",
                  { className: "wp-design-modal-icon" },
                  h(
                    "svg",
                    {
                      width: 18,
                      height: 18,
                      viewBox: "0 0 24 24",
                      fill: "none",
                      stroke: "currentColor",
                      strokeWidth: 1.9,
                      strokeLinecap: "round",
                      strokeLinejoin: "round",
                    },
                    h("rect", { x: 3, y: 3, width: 18, height: 18, rx: 2 }),
                    h("circle", { cx: 8.5, cy: 8.5, r: 1.5 }),
                    h("polyline", { points: "21 15 16 10 5 21" }),
                  ),
                ),
                h(
                  "div",
                  null,
                  h(
                    "div",
                    { className: "wp-design-modal-title" },
                    designModal.order.fileName ||
                      designModal.order.lines?.[0]?.name ||
                      designModal.order.number,
                  ),
                  h(
                    "div",
                    { className: "wp-design-modal-sub" },
                    `${designModal.order.number} · ${designModal.order.customer || "—"}`,
                  ),
                ),
              ),
              h(
                "button",
                {
                  type: "button",
                  className: "wp-design-modal-x",
                  "aria-label": "Tutup preview",
                  onClick: () => setDesignModal(null),
                },
                "×",
              ),
            ),
            h(
              "div",
              { className: "wp-design-modal-body" },
              h(
                "div",
                { className: "wp-design-modal-canvas" },
                h("img", {
                  src: designModal.src,
                  alt: "Preview " + designModal.order.number,
                }),
              ),
              h(
                "p",
                { className: "wp-design-modal-caption" },
                `${designModal.order.fileName ? "File: " + designModal.order.fileName + " · " : ""}rev 1 · belum di-approve Deskprint. File cetak asli tetap tersimpan di NAS; ini adalah preview sementara.`,
              ),
            ),
            h(
              "div",
              { className: "wp-design-modal-foot" },
              h(
                "button",
                {
                  type: "button",
                  className: "wp-design-close-btn",
                  onClick: () => setDesignModal(null),
                },
                "Close",
              ),
            ),
          ),
        ),
        document.body,
      ),
  );
}
