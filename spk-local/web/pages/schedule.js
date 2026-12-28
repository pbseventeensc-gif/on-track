/* Scaled machine timeline, following the ERP reference screenshot. */
window.SPKLocalPages = window.SPKLocalPages || {};
window.SPKLocalPages.schedule = (ctx) => h(ProductionTimeline, { ctx });
const QUEUE_COLS_KEY = "wtrack_schedule_queue_cols_v3";
const QUEUE_COL_DEFS = [
  { id: "spk", label: "No. SPK", defaultOn: true, sortable: true },
  { id: "client", label: "Client", defaultOn: true },
  { id: "spkDate", label: "Tgl SPK", defaultOn: true, sortable: true },
  { id: "dateline", label: "Deadline", defaultOn: true, sortable: true },
  { id: "spkKind", label: "Jenis", defaultOn: true },
  { id: "fileName", label: "Nama File", defaultOn: true },
  { id: "invoice", label: "No. Invoice", defaultOn: false },
  { id: "item", label: "Item / Bahan", defaultOn: true },
  { id: "qty", label: "Qty", defaultOn: true },
  { id: "branch", label: "Branch", defaultOn: true, sortable: true },
  { id: "machine", label: "Mesin", defaultOn: true },
  { id: "cutting", label: "Cutting", defaultOn: true },
  { id: "aksi", label: "Aksi", defaultOn: true },
];
const ID_KEEP_UPPER = new Set([
  "PT", "CV", "UD", "PD", "RS", "RSUD", "BRI", "BCA", "BNI", "UV", "A3", "PVC",
  "QR", "POP", "LED", "DM", "HP", "EFI", "JWEI", "SQ", "YH", "SJ", "DO", "SKU",
  "POSM", "AC", "WPP", "SPK",
]);
const ID_KEEP_LOWER = new Set([
  "di", "ke", "dari", "dan", "atau", "yang", "untuk", "pada", "dengan", "tanpa", "per",
  "mm", "cm", "m", "pcs", "set", "kg", "gr", "ml", "l",
]);
function formatIdText(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  return s
    .replace(/\s+/g, " ")
    .split(" ")
    .map((word, idx) => {
      if (!word) return "";
      if (/^(SPK|WPP)[-_0-9]/i.test(word)) return word.toUpperCase();
      if (/^swissq$/i.test(word)) return "SwissQ";
      if (/^tbk\.?$/i.test(word)) return word.endsWith(".") ? "Tbk." : "Tbk";
      const clean = word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
      const up = clean.toUpperCase();
      const lo = clean.toLowerCase();
      if (ID_KEEP_UPPER.has(up)) {
        return word.replace(clean, up);
      }
      if (idx > 0 && ID_KEEP_LOWER.has(lo)) {
        return word.replace(clean, lo);
      }
      // Keep mixed/code tokens containing digits & uppercase like AQR-CSE605RBC
      if (/[0-9]/.test(clean) && /[A-Za-z]/.test(clean) && clean.length >= 4 && /[-_()]/.test(word)) {
        return word;
      }
      return word.replace(/[A-Za-zÀ-ÿ]+/g, (seg) => {
        const sUp = seg.toUpperCase();
        const sLo = seg.toLowerCase();
        if (ID_KEEP_UPPER.has(sUp)) return sUp;
        if (sLo === "mm" || sLo === "cm" || sLo === "pcs") return sLo;
        return sLo.charAt(0).toUpperCase() + sLo.slice(1);
      });
    })
    .join(" ");
}
function formatDeadlineNoDay(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const stripped = s
    .replace(
      /^(?:senin|selasa|rabu|kamis|jum['’]?at|sabtu|minggu|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b[\s,.-]*/i,
      "",
    )
    .replace(/\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:wib|wita|wit|am|pm))?$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!stripped) return "";
  return stripped.replace(/[A-Za-z]+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}
const RIGID_CUT_RE = /\b(pvc|wpb|mika|acrylic|akrilik|impraboard|infraboard)\b/i;
const STICKER_CUT_RE = /\b(stiker|sticker|vinyl|ritrama|oracal|graftac|chromo|cromo)\b/i;
const CUTTER_MACHINE_RE = /\b(summa|jwei|jiwai|laser|cutting|plotter|cnc)\b/i;
function isRigidCuttingMaterial(ln, ord) {
  const txt = `${ln?.name || ""} ${ln?.materialRaw || ""} ${ln?.finishing || ""} ${ord?.fileName || ""}`;
  return RIGID_CUT_RE.test(txt);
}
function isStickerMaterial(ln, ord) {
  const txt = `${ln?.name || ""} ${ln?.materialRaw || ""} ${ln?.finishing || ""} ${ord?.fileName || ""}`;
  return STICKER_CUT_RE.test(txt);
}
function getCuttingMachines(activeMachines) {
  const list = (activeMachines || []).filter((m) =>
    CUTTER_MACHINE_RE.test(`${m.name || ""} ${m.category || ""}`),
  );
  return list.length ? list : activeMachines || [];
}
function getCuttingMachinesForBranch(branchName, cuttingMachines) {
  const br = String(branchName || "").trim().toLowerCase();
  const list = cuttingMachines || [];
  if (!br) return list;
  return list.filter(
    (m) => String(m.branch || "").trim().toLowerCase() === br,
  );
}
function defaultCuttingMachine(branchName, cuttingMachines) {
  const br = String(branchName || "").trim().toLowerCase();
  const list = getCuttingMachinesForBranch(branchName, cuttingMachines);
  if (!list.length) return null;
  if (br === "dm 1") {
    return list.find((m) => /summa/i.test(m.name || "")) || list[0];
  }
  if (br === "dm 2") {
    return list.find((m) => /jwei|jiwai/i.test(m.name || "")) || list[0];
  }
  return list[0];
}
function cutIconSvg() {
  return h(
    "svg",
    {
      viewBox: "0 0 16 16",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.6,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    },
    h("circle", { cx: 4, cy: 4.5, r: 1.7 }),
    h("circle", { cx: 4, cy: 11.5, r: 1.7 }),
    h("path", { d: "M5.4 5.6L13.5 11.5M5.4 10.4L13.5 4.5" }),
  );
}
const ID_MONTHS = {
  jan: 0, januari: 0, feb: 1, februari: 1, mar: 2, maret: 2,
  apr: 3, april: 3, mei: 4, may: 4, jun: 5, juni: 5,
  jul: 6, juli: 6, agu: 7, agt: 7, agustus: 7, aug: 7,
  sep: 8, sept: 8, september: 8, okt: 9, oct: 9, oktober: 9,
  nov: 10, november: 10, des: 11, dec: 11, desember: 11,
};
function parseFlexDate(raw) {
  const s = String(raw || "").trim();
  if (!s) return 0;
  const iso = Date.parse(s);
  if (Number.isFinite(iso)) return iso;
  const m = s.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (m) {
    const mon = ID_MONTHS[m[2].toLowerCase()];
    if (mon !== undefined)
      return Date.UTC(Number(m[3]), mon, Number(m[1]));
  }
  const dmy = s.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (dmy) {
    const yr = dmy[3].length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
    return Date.UTC(yr, Number(dmy[2]) - 1, Number(dmy[1]));
  }
  return 0;
}
function sortIconSvg(active, dir) {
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
    h("path", {
      d: "M6 1.5L9 4.75H3L6 1.5Z",
      fill: upColor,
    }),
    h("path", {
      d: "M6 10.5L3 7.25H9L6 10.5Z",
      fill: downColor,
    }),
  );
}
function detectSpkKind(ord, ln) {
  const explicit = String(ord?.spkKind || ln?.spkKind || "").toLowerCase();
  if (explicit === "reject") return "reject";
  if (explicit === "proof" || explicit === "sample") return "proof";
  if (explicit === "production") return "production";
  const text = `${ord?.number || ""} ${ord?.customer || ""} ${ln?.name || ""} ${ln?.materialRaw || ""} ${ord?.fileName || ""}`.toLowerCase();
  if (/\b(reject|reprint|cetak ulang|rusak)\b/.test(text)) return "reject";
  if (/\b(proof|proofing|sample|sampel|dummy|test\s*print)\b/.test(text))
    return "proof";
  return "production";
}
const SPK_KIND_META = {
  production: {
    label: "Production",
    bg: "#F2F4F7",
    color: "#344054",
  },
  proof: {
    label: "Proof",
    bg: "#FFF3E6",
    color: "#CC6100",
  },
  reject: {
    label: "Reject",
    bg: "#FEF3F2",
    color: "#B42318",
  },
};
function loadQueueCols() {
  const defaults = Object.fromEntries(
    QUEUE_COL_DEFS.map((c) => [c.id, c.defaultOn]),
  );
  try {
    const raw = localStorage.getItem(QUEUE_COLS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

function ProductionTimeline({ ctx }) {
  const {
    s,
    date,
    setDate,
    branch,
    setBranch,
    order,
    line,
    machine,
    operator,
    schedule,
    setModal,
    cmd,
    busy,
  } = ctx;
  const [mode, setMode] = useState("timeline"),
    [searchMachine, setSearchMachine] = useState(""),
    [searchJob, setSearchJob] = useState(""),
    [spkKindFilter, setSpkKindFilter] = useState(""),
    [categoryFilter, setCategoryFilter] = useState(""),
    [showMachines, setShowMachines] = useState(true),
    [showTimeline, setShowTimeline] = useState(true),
    [selectedIds, setSelectedIds] = useState([]),
    [visibleCols, setVisibleCols] = useState(loadQueueCols),
    [colMenuOpen, setColMenuOpen] = useState(false),
    [colMenuPos, setColMenuPos] = useState(null),
    [sortBy, setSortBy] = useState(""),
    [sortDir, setSortDir] = useState("asc"),
    [focus, setFocus] = useState(""),
    [step, setStep] = useState(60),
    [groups, setGroups] = useState({}),
    [cuttingPrefs, setCuttingPrefs] = useState({}),
    [jobViewFilter, setJobViewFilter] = useState("all"),
    [dragOverMachineId, setDragOverMachineId] = useState(""),
    [hoverBar, setHoverBar] = useState(null),
    [expandedSpkIds, setExpandedSpkIds] = useState([]),
    [queuePage, setQueuePage] = useState(1),
    [queueDivFilter, setQueueDivFilter] = useState(""),
    [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    setQueuePage(1);
  }, [searchJob, spkKindFilter, queueDivFilter, branch]);
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const onMsg = (e) => {
      if (e.origin !== location.origin) return;
      if (e.data?.type === "production:setScheduleDate" && e.data.date) {
        setDate(e.data.date);
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);
  useEffect(() => {
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage(
          { type: "production:scheduleDateChanged", date },
          location.origin,
        );
      } catch (_) {}
    }
  }, [date]);
  const colMenuRef = useRef(null);
  const colPopoverRef = useRef(null);
  function computeColMenuPos() {
    const el = colMenuRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUp = spaceBelow < 290 || spaceAbove >= 250;
    return {
      right: Math.max(12, window.innerWidth - rect.right),
      ...(openUp
        ? { bottom: Math.max(12, window.innerHeight - rect.top + 6) }
        : { top: rect.bottom + 6 }),
      maxHeight: Math.max(160, Math.min(340, (openUp ? spaceAbove : spaceBelow) - 18)),
    };
  }
  useEffect(() => {
    if (!colMenuOpen) return;
    setColMenuPos(computeColMenuPos());
    const onDoc = (e) => {
      const inTrigger = colMenuRef.current && colMenuRef.current.contains(e.target);
      const inPop = colPopoverRef.current && colPopoverRef.current.contains(e.target);
      if (!inTrigger && !inPop) setColMenuOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setColMenuOpen(false);
    };
    const onReposition = () => setColMenuPos(computeColMenuPos());
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [colMenuOpen]);
  function toggleQueueCol(id) {
    setVisibleCols((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      if (!QUEUE_COL_DEFS.some((c) => next[c.id])) return prev;
      try {
        localStorage.setItem(QUEUE_COLS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }
  function resetQueueCols() {
    const defaults = Object.fromEntries(
      QUEUE_COL_DEFS.map((c) => [c.id, c.defaultOn]),
    );
    setVisibleCols(defaults);
    try {
      localStorage.setItem(QUEUE_COLS_KEY, JSON.stringify(defaults));
    } catch {}
  }
  const activeBranchMachines = s.machines.filter(
    (m) => m.status === "active" && (!branch || m.branch === branch),
  );
  const categoryCounts = activeBranchMachines.reduce((acc, m) => {
    const c = m.category || "Mesin";
    acc[c] = (acc[c] || 0) + 1;
    return acc;
  }, {});
  const categoryOptions = Object.keys(categoryCounts)
    .sort((a, b) => categoryCounts[b] - categoryCounts[a] || a.localeCompare(b))
    .map((c) => ({ id: c, name: `${c} (${categoryCounts[c]})` }));
  const visible = activeBranchMachines.filter(
    (m) =>
      (!categoryFilter || (m.category || "Mesin") === categoryFilter) &&
      (m.name + " " + m.category)
        .toLowerCase()
        .includes(searchMachine.toLowerCase()),
  );
  const queue = s.jobs.filter((j) => {
    if (j.status !== "queue") return false;
    if (branch && j.branch && j.branch !== branch) return false;
    const ord = order(j.orderId);
    // SPK yang wajib PPIC ditahan di PPIC sampai PPIC assign atau melewati 2 jam (Auto Assign)
    if (ord?.ppic?.requiresPpic && !ord?.ppic?.autoAssigned && !j.branchAssignedAt) {
      return false;
    }
    const ln = line(j);
    if (spkKindFilter && detectSpkKind(ord, ln) !== spkKindFilter) return false;
    return (
      (ord?.number || "") +
      " " +
      (ord?.customer || "") +
      " " +
      (ord?.fileName || "") +
      " " +
      (ln?.name || "")
    )
      .toLowerCase()
      .includes(searchJob.toLowerCase());
  });
  const allActiveMachines = s.machines.filter((m) => m.status === "active");
  const cuttingMachines = getCuttingMachines(allActiveMachines);
  const getCuttingState = (j) => {
    const isCutStep =
      String(j.stepName || "").toLowerCase().includes("cut") ||
      (Array.isArray(j.dependsOn) && j.dependsOn.length > 0);
    if (isCutStep) return { enabled: false, machineId: "", isRigid: false, isSticker: false, lockedOff: true };
    const ln = line(j);
    const ord = order(j.orderId);
    const isRigid = isRigidCuttingMaterial(ln, ord);
    const isSticker = isStickerMaterial(ln, ord);
    const targetBranch = j.branch || branch || "";
    const branchCutters = getCuttingMachinesForBranch(targetBranch, cuttingMachines);
    const defMachine = defaultCuttingMachine(targetBranch, cuttingMachines);
    const pref = cuttingPrefs[j.id];
    const pickedId =
      pref?.machineId && branchCutters.some((cm) => cm.id === pref.machineId)
        ? pref.machineId
        : defMachine?.id || "";
    return {
      enabled:
        branchCutters.length > 0 &&
        (pref !== undefined ? Boolean(pref.enabled) : isRigid),
      machineId: pickedId,
      options: branchCutters,
      isRigid,
      isSticker,
      lockedOff: false,
    };
  };
  const toggleCuttingPref = (j) => {
    const cur = getCuttingState(j);
    const defMachine = defaultCuttingMachine(j.branch || branch || "", cuttingMachines);
    setCuttingPrefs((prev) => ({
      ...prev,
      [j.id]: {
        enabled: !cur.enabled,
        machineId: cur.machineId || defMachine?.id || "",
      },
    }));
  };
  const setCuttingMachinePref = (j, machineId) => {
    setCuttingPrefs((prev) => ({
      ...prev,
      [j.id]: {
        enabled: Boolean(machineId),
        machineId,
      },
    }));
  };

  // Compute incoming (queued) job counts per machine for Machine List & Timeline badges
  const queuedCountByMachine = (() => {
    const counts = new Map();
    const bump = (mid) => {
      if (!mid) return;
      counts.set(mid, (counts.get(mid) || 0) + 1);
    };
    const norm = (v) => String(v || "").trim().toLowerCase();
    for (const j of queue) {
      const targetBranch = norm(j.branch || branch || "");
      const branchPool = targetBranch
        ? allActiveMachines.filter((m) => norm(m.branch) === targetBranch)
        : allActiveMachines;
      const pool = branchPool.length ? branchPool : allActiveMachines;
      const raw = norm(line(j)?.machineRaw || "");
      let best = null;
      let bestScore = -1;
      for (const m of pool) {
        let sc = 0;
        if (raw) {
          const name = norm(m.name);
          const cat = norm(m.category);
          if (name === raw) sc = 100;
          else if (name.includes(raw) || (name.length >= 3 && raw.includes(name))) sc = 80;
          else if (cat === raw) sc = 60;
          else if (cat && (cat.includes(raw) || (cat.length >= 3 && raw.includes(cat)))) sc = 40;
        }
        if (sc > bestScore) {
          bestScore = sc;
          best = m;
        }
      }
      if (best) bump(best.id);
      const cutSt = getCuttingState(j);
      if (cutSt.enabled && cutSt.machineId && cutSt.machineId !== best?.id) {
        bump(cutSt.machineId);
      }
    }
    return counts;
  })();

  const dayStart = Date.parse(date + "T00:00:00+07:00"),
    dayEnd = dayStart + 86400000;
  const placed = s.jobs.filter(
    (j) =>
      j.start &&
      j.status !== "cancelled" &&
      Date.parse(j.start) < dayEnd &&
      Date.parse(j.start) + j.minutes * 60000 > dayStart,
  );
  const begin = Math.min(
      480,
      ...placed.map((j) =>
        Math.max(0, (Date.parse(j.start) - dayStart) / 60000),
      ),
    ),
    end = Math.max(
      1200,
      ...placed.map((j) =>
        Math.min(1440, (Date.parse(j.start) - dayStart) / 60000 + j.minutes),
      ),
    );
  const startHour = Math.floor(begin / 60) * 60,
    endHour = Math.ceil(end / 60) * 60,
    scale = 120 / step,
    width = (endHour - startHour) * scale;
  const lanes = visible.filter((m) => !focus || m.id === focus),
    category = (m) => m.category || "Mesin";
  const categories = [...new Set(lanes.map(category))];
  const tickLabel = (t) =>
    String(Math.floor(t / 60)).padStart(2, "0") +
    ":" +
    String(t % 60).padStart(2, "0");
  const ticks = [];
  for (let m = startHour; m <= endHour; m += step) ticks.push(m);
  function drop(e, m) {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/spk-job");
    const j = s.jobs.find((j) => j.id === id);
    if (!j) return;
    const bounds = e.currentTarget.getBoundingClientRect();
    const mins = Math.max(
      0,
      Math.min(
        1439,
        Math.round((startHour + (e.clientX - bounds.left) / scale) / 15) * 15,
      ),
    );
    schedule(j, m.id, date + "T" + tickLabel(mins));
  }
  function drag(e, j) {
    e.dataTransfer.setData("text/spk-job", j.id);
    e.dataTransfer.effectAllowed = "move";
  }
  async function directScheduleJobs(jobIds) {
    const targetJobs = (jobIds || [])
      .map((id) => s.jobs.find((j) => j.id === id))
      .filter((j) => j && j.status === "queue");
    if (!targetJobs.length) return;

    const norm = (v) => String(v || "").trim().toLowerCase();
    const activeMachines = s.machines.filter((m) => m.status === "active");
    const activeOps = s.operators.filter((o) => o.status === "active");

    const opsForMachine = (m) => {
      if (!m) return [];
      const mName = norm(m.name);
      const mBranch = norm(m.branch);
      const exact = activeOps.filter(
        (o) =>
          norm(o.branch) === mBranch &&
          (o.machines || []).some((mn) => norm(mn) === mName),
      );
      if (exact.length) return exact;
      return activeOps.filter((o) =>
        (o.machines || []).some((mn) => norm(mn) === mName),
      );
    };

    const pickMachineForJob = (j) => {
      if (focus) {
        const focused = activeMachines.find((m) => m.id === focus);
        if (focused && opsForMachine(focused).length) return focused;
      }
      const targetBranch = norm(j.branch || branch || "");
      const branchPool = targetBranch
        ? activeMachines.filter((m) => norm(m.branch) === targetBranch)
        : activeMachines;
      const pool = branchPool.length ? branchPool : activeMachines;
      const raw = norm(line(j)?.machineRaw || "");

      const score = (m) => {
        const hasOp = opsForMachine(m).length > 0 ? 10 : 0;
        if (!raw) return hasOp;
        const name = norm(m.name);
        const cat = norm(m.category);
        if (name === raw) return 100 + hasOp;
        if (name.includes(raw) || (name.length >= 3 && raw.includes(name)))
          return 80 + hasOp;
        if (cat === raw) return 60 + hasOp;
        if (cat && (cat.includes(raw) || (cat.length >= 3 && raw.includes(cat))))
          return 40 + hasOp;
        return hasOp;
      };

      const ranked = [...pool].sort((a, b) => score(b) - score(a));
      return ranked.find((m) => opsForMachine(m).length > 0) || ranked[0] || null;
    };

    const baseStartMs = Date.parse(`${date}T09:00:00+07:00`);
    const earliestBase = Number.isFinite(baseStartMs)
      ? baseStartMs
      : Date.now();

    const activeIntervals = s.jobs
      .filter(
        (x) =>
          x.start &&
          ["scheduled", "running"].includes(x.status) &&
          !targetJobs.some((j) => j.id === x.id),
      )
      .map((x) => ({
        machineId: x.machineId,
        operatorId: x.operatorId,
        start: Date.parse(x.start),
        end: Date.parse(x.start) + Number(x.minutes || 60) * 60000,
      }))
      .filter((x) => Number.isFinite(x.start) && Number.isFinite(x.end));

    const findFreeStart = (machineId, operatorId, durMs) => {
      let t = earliestBase;
      for (let guard = 0; guard < 300; guard++) {
        const conflict = activeIntervals.find(
          (iv) =>
            (iv.machineId === machineId || iv.operatorId === operatorId) &&
            t < iv.end &&
            t + durMs > iv.start,
        );
        if (!conflict) break;
        t = conflict.end;
      }
      return t;
    };

    const assignments = [];
    const missingOpMachines = new Set();
    for (const j of targetJobs) {
      const m = pickMachineForJob(j);
      if (!m) {
        ctx.toast("Tidak ada mesin aktif untuk menjadwalkan pekerjaan ini.", true);
        return;
      }
      const mOps = opsForMachine(m);
      if (!mOps.length) {
        missingOpMachines.add(m.name);
        continue;
      }
      const op = mOps[0];
      const durMin = Math.max(15, Number(j.minutes || 60));
      const durMs = durMin * 60000;
      const slotStart = findFreeStart(m.id, op.id, durMs);
      activeIntervals.push({
        machineId: m.id,
        operatorId: op.id,
        start: slotStart,
        end: slotStart + durMs,
      });
      const entry = {
        id: j.id,
        machineId: m.id,
        operatorId: op.id,
        start: new Date(slotStart).toISOString(),
        minutes: durMin,
      };
      const cutSt = getCuttingState(j);
      if (cutSt.enabled && cutSt.machineId && cutSt.machineId !== m.id) {
        const cutM = activeMachines.find((x) => x.id === cutSt.machineId);
        if (cutM) {
          const cutOps = opsForMachine(cutM);
          const cutOp = cutOps[0] || null;
          const cutDurMin = 30;
          const cutDurMs = cutDurMin * 60000;
          let cutStart = slotStart + durMs;
          if (cutOp) {
            for (let guard = 0; guard < 300; guard++) {
              const conflict = activeIntervals.find(
                (iv) =>
                  (iv.machineId === cutM.id || iv.operatorId === cutOp.id) &&
                  cutStart < iv.end &&
                  cutStart + cutDurMs > iv.start,
              );
              if (!conflict) break;
              cutStart = conflict.end;
            }
            activeIntervals.push({
              machineId: cutM.id,
              operatorId: cutOp.id,
              start: cutStart,
              end: cutStart + cutDurMs,
            });
          }
          entry.cuttingMachineId = cutM.id;
          entry.cuttingOperatorId = cutOp?.id || "";
          entry.cuttingStart = new Date(cutStart).toISOString();
          entry.cuttingMinutes = cutDurMin;
          entry.cuttingNotes = `Add-on Cutting · ${cutM.name}`;
        }
      }
      assignments.push(entry);
    }

    if (!assignments.length) {
      ctx.toast(
        `Mesin ${[...missingOpMachines].join(", ")} belum memiliki operator aktif di Master Operator.`,
        true,
      );
      return;
    }

    const ok = await cmd(
      "assign",
      { assignments },
      `${assignments.length} pekerjaan langsung dijadwalkan ke timeline.`,
    );
    if (ok) {
      setSelectedIds((prev) =>
        prev.filter((id) => !assignments.some((a) => a.id === id)),
      );
      // Fallback if running server hasn't been restarted to load cuttingMachineId inside `assign`:
      // automatically create & schedule the Cutting step via addStep + schedule!
      const cutEntries = assignments.filter((a) => a.cuttingMachineId);
      if (cutEntries.length) {
        try {
          const token =
            document.querySelector("meta[name=spk-token]")?.content || "";
          const fetchLatest = async () => {
            const r = await fetch("/spk-local/api/state");
            return r.ok ? r.json() : null;
          };
          let latest = await fetchLatest();
          let createdCut = 0;
          for (const entry of cutEntries) {
            if (!latest) break;
            const already = (latest.jobs || []).some(
              (x) => Array.isArray(x.dependsOn) && x.dependsOn.includes(entry.id),
            );
            if (already) continue;
            const r1 = await fetch("/spk-local/api/command", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-SPK-Token": token,
              },
              body: JSON.stringify({
                action: "addStep",
                payload: { id: entry.id, name: "Cutting" },
                version: latest.version,
              }),
            });
            if (!r1.ok) continue;
            latest = await r1.json();
            const newCutJob = (latest.jobs || []).find(
              (x) => Array.isArray(x.dependsOn) && x.dependsOn.includes(entry.id),
            );
            if (newCutJob && entry.cuttingOperatorId && entry.cuttingStart) {
              const r2 = await fetch("/spk-local/api/command", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "X-SPK-Token": token,
                },
                body: JSON.stringify({
                  action: "schedule",
                  payload: {
                    id: newCutJob.id,
                    machineId: entry.cuttingMachineId,
                    operatorId: entry.cuttingOperatorId,
                    start: entry.cuttingStart,
                    minutes: entry.cuttingMinutes || 30,
                    notes: entry.cuttingNotes || "Add-on Cutting",
                  },
                  version: latest.version,
                }),
              });
              if (r2.ok) {
                latest = await r2.json();
                createdCut++;
              }
            }
          }
          if (createdCut > 0 && typeof ctx.refresh === "function") {
            await ctx.refresh(true);
            ctx.toast(
              `${assignments.length} pekerjaan + ${createdCut} tahap Cutting dijadwalkan ke timeline.`,
            );
          }
        } catch (_) {}
      }
    }
  }
  function formatDisplayDate(isoDate) {
    try {
      const d = new Date(isoDate + "T00:00:00+07:00");
      return d.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return isoDate;
    }
  }
  function machineList() {
    const listCats = [...new Set(visible.map(category))];
    return panel(
      "MACHINE LIST",
      h(
        "div",
        { className: "machine-list-body" },
        h(
          "p",
          { className: "machine-list-caption" },
          `Tags show each machine’s load on ${formatDisplayDate(date)}.`,
        ),
        listCats.map((cat, idx) => {
          const catMachines = visible.filter((m) => category(m) === cat);
          const catQueued = catMachines.reduce(
            (sum, m) => sum + (queuedCountByMachine.get(m.id) || 0),
            0,
          );
          const catPlaced = catMachines.reduce(
            (sum, m) => sum + placed.filter((j) => j.machineId === m.id).length,
            0,
          );
          const isCollapsed =
            groups[cat] !== undefined ? !!groups[cat] : idx > 0;
          return h(
            "div",
            { className: "machine-group", key: cat },
            h(
              "button",
              {
                type: "button",
                className:
                  "machine-group-title" + (isCollapsed ? " collapsed" : ""),
                onClick: () =>
                  setGroups((prev) => ({ ...prev, [cat]: !isCollapsed })),
              },
              h(
                "span",
                { style: { display: "inline-flex", alignItems: "center", gap: 6 } },
                `${cat} (${catMachines.length})`,
                catQueued > 0 &&
                  h(
                    "span",
                    {
                      className: "sched-count-badge is-new",
                      title: `${catQueued} job baru masuk menunggu dijadwalkan`,
                    },
                    `+${catQueued}`,
                  ),
                catPlaced > 0 &&
                  h(
                    "span",
                    {
                      className: "sched-count-badge is-placed",
                      title: `${catPlaced} job terjadwal hari ini`,
                    },
                    catPlaced,
                  ),
              ),
              h(
                "svg",
                {
                  className: "machine-group-chev",
                  viewBox: "0 0 20 20",
                  fill: "none",
                  stroke: "currentColor",
                  strokeWidth: 1.8,
                  strokeLinecap: "round",
                  strokeLinejoin: "round",
                },
                h("path", { d: "M5.5 7.5L10 12l4.5-4.5" }),
              ),
            ),
            !isCollapsed &&
              catMachines.map((m) => {
                const jobs = placed.filter((j) => j.machineId === m.id);
                const newJobsCount = queuedCountByMachine.get(m.id) || 0;
                const running = jobs.some((j) => j.status === "running");
                const isMaint = m.status === "maintenance";
                const tagLabel = isMaint
                  ? "MAINTENANCE"
                  : running
                    ? "RUNNING"
                    : jobs.length
                      ? jobs.length + " JOB"
                      : "IDLE";
                const tagClass = isMaint
                  ? "maintenance"
                  : running
                    ? "running"
                    : jobs.length
                      ? "scheduled"
                      : "idle";
                return h(
                  "button",
                  {
                    type: "button",
                    key: m.id,
                    className:
                      "machine-list-item" + (focus === m.id ? " active" : ""),
                    onClick: () => setFocus(focus === m.id ? "" : m.id),
                    title: `${m.name} · ${m.branch || ""}${newJobsCount ? ` · ${newJobsCount} job baru masuk` : ""}`,
                  },
                  h(
                    "span",
                    {
                      style: {
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        minWidth: 0,
                      },
                    },
                    h("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, m.name),
                    newJobsCount > 0 &&
                      h(
                        "span",
                        {
                          className: "sched-count-badge is-new",
                          title: `${newJobsCount} job baru masuk`,
                        },
                        newJobsCount,
                      ),
                    jobs.length > 0 &&
                      h(
                        "span",
                        {
                          className: "sched-count-badge is-placed",
                          title: `${jobs.length} job terjadwal hari ini`,
                        },
                        jobs.length,
                      ),
                  ),
                  h("span", { className: "wp-tag " + tagClass }, tagLabel),
                );
              }),
          );
        }),
      ),
      h(
        "div",
        { className: "row", style: { gap: 6 } },
        btn("Show all", () => {
          setFocus("");
          setCategoryFilter("");
          setGroups(Object.fromEntries(listCats.map((c) => [c, false])));
        }),
        btn("Hide", () => setShowMachines(false), "sm"),
      ),
    );
  }
  function grid() {
    const filteredLanes =
      jobViewFilter === "job"
        ? lanes.filter(
            (m) =>
              placed.some((j) => j.machineId === m.id) ||
              (queuedCountByMachine.get(m.id) || 0) > 0,
          )
        : jobViewFilter === "non-job"
          ? lanes.filter(
              (m) =>
                !placed.some((j) => j.machineId === m.id) &&
                (queuedCountByMachine.get(m.id) || 0) === 0,
            )
          : lanes;
    const activeCategories = [...new Set(filteredLanes.map(category))];
    const nowMinOfDay = (nowMs - dayStart) / 60000;
    const showNowLine = nowMinOfDay >= startHour && nowMinOfDay <= endHour;
    const nowLeft = showNowLine ? (nowMinOfDay - startHour) * scale : 0;
    const nowTimeLabel = showNowLine
      ? tickLabel(Math.floor(nowMinOfDay))
      : "";
    const morningShadeW =
      startHour < 540 ? Math.min(endHour, 540 - startHour) * scale : 0;
    const shiftStartLeft =
      540 >= startHour && 540 <= endHour ? (540 - startHour) * scale : null;
    const shiftNightLeft =
      1260 >= startHour && 1260 <= endHour ? (1260 - startHour) * scale : null;
    const nightShadeW =
      endHour > 1260 ? (endHour - Math.max(startHour, 1260)) * scale : 0;

    return panel(
      "",
      h(
        "div",
        {
          className: "timeline-scroll",
          onScroll: () => hoverBar && setHoverBar(null),
        },
        h(
          "div",
          { className: "timeline-grid", style: { width: width + 213 } },
          h(
            "div",
            { className: "timeline-hours" },
            h("div", { className: "timeline-machine sticky-machine" }, "MESIN"),
            h("div", { className: "timeline-job-col" }, "JOB"),
            h(
              "div",
              { className: "timeline-track", style: { width, height: 36 } },
              ticks.map((t) =>
                h(
                  "span",
                  {
                    key: t,
                    className: "timeline-hour",
                    style: { left: (t - startHour) * scale },
                  },
                  tickLabel(t),
                ),
              ),
              showNowLine &&
                h(
                  "span",
                  {
                    className: "timeline-now-pill",
                    style: { left: nowLeft },
                  },
                  nowTimeLabel,
                ),
            ),
          ),
          activeCategories.length === 0 &&
            h(
              "div",
              {
                className: "muted",
                style: { padding: "22px 14px", fontSize: 12.5 },
              },
              "Belum ada mesin yang memiliki jadwal atau antrean pada filter ini.",
            ),
          activeCategories.map((cat) =>
            h(
              React.Fragment,
              { key: cat },
              h(
                "div",
                { className: "timeline-category" },
                h("span", { className: "timeline-category-label" }, cat),
              ),
              filteredLanes
                .filter((m) => category(m) === cat)
                .map((m) => {
                  const lanePlacedCount = placed.filter((j) => j.machineId === m.id).length;
                  const laneNewCount = queuedCountByMachine.get(m.id) || 0;
                  const laneTotalCount = lanePlacedCount + laneNewCount;
                  const dotClass =
                    m.status === "maintenance"
                      ? "is-maint"
                      : lanePlacedCount > 0
                        ? "is-busy"
                        : laneNewCount > 0
                          ? "is-queued"
                          : "is-idle";
                  const isDragTarget = dragOverMachineId === m.id;
                  return h(
                    "div",
                    { className: "timeline-lane", key: m.id },
                    h(
                      "div",
                      {
                        className: "timeline-machine sticky-machine",
                        title: `${m.name} · ${m.branch || ""}${m.width ? " · " + m.width : ""}`,
                      },
                      h(
                        "div",
                        {
                          style: {
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            minWidth: 0,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                          },
                        },
                        h("span", { className: "sched-status-dot " + dotClass }),
                        h(
                          "strong",
                          {
                            style: {
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            },
                          },
                          String(m.name || "").toUpperCase(),
                        ),
                      ),
                    ),
                    h(
                      "div",
                      {
                        className: "timeline-job-col",
                        title:
                          laneTotalCount > 0
                            ? `${laneTotalCount} total job (${laneNewCount} baru · ${lanePlacedCount} terjadwal)`
                            : "Belum ada job",
                      },
                      laneTotalCount > 0
                        ? h(
                            "span",
                            {
                              className:
                                "sched-count-badge " +
                                (laneNewCount > 0 ? "is-new" : "is-placed"),
                            },
                            laneTotalCount,
                          )
                        : h("span", { style: { color: "#D0D5DD", fontWeight: 400 } }, "—"),
                    ),
                    h(
                      "div",
                      {
                        className:
                          "timeline-track drop-track" +
                          (isDragTarget ? " is-drag-over" : ""),
                        style: {
                          width,
                          backgroundSize: step * scale + "px 100%",
                        },
                        onDragOver: (e) => {
                          e.preventDefault();
                          if (dragOverMachineId !== m.id) setDragOverMachineId(m.id);
                        },
                        onDragLeave: () => {
                          if (dragOverMachineId === m.id) setDragOverMachineId("");
                        },
                        onDrop: (e) => {
                          setDragOverMachineId("");
                          drop(e, m);
                        },
                        "data-machine-id": m.id,
                      },
                      morningShadeW > 0 &&
                        h("span", {
                          className: "timeline-shift-shade",
                          style: { left: 0, width: morningShadeW },
                        }),
                      nightShadeW > 0 &&
                        h("span", {
                          className: "timeline-shift-shade",
                          style: { left: shiftNightLeft || 0, width: nightShadeW },
                        }),
                      shiftStartLeft !== null &&
                        h("span", {
                          className: "timeline-shift-line",
                          style: { left: shiftStartLeft },
                        }),
                      shiftNightLeft !== null &&
                        h("span", {
                          className: "timeline-shift-line",
                          style: { left: shiftNightLeft },
                        }),
                      showNowLine &&
                        h("span", {
                          className: "timeline-now-line",
                          style: { left: nowLeft },
                        }),
                      isDragTarget &&
                        h(
                          "span",
                          { className: "timeline-drop-hint" },
                          "Lepas SPK di sini…",
                        ),
                      placed
                        .filter((j) => j.machineId === m.id)
                        .map((j) => {
                          const left =
                            Math.max(
                              0,
                              (Date.parse(j.start) - dayStart) / 60000 -
                                startHour,
                            ) * scale;
                          const end = Math.min(
                            endHour,
                            (Date.parse(j.start) - dayStart) / 60000 +
                              j.minutes,
                          );
                          const isCut = String(j.stepName || "").toLowerCase().includes("cut");
                          return h(
                            "button",
                            {
                              key: j.id,
                              className:
                                "schedule-bar " +
                                j.status +
                                (isCut ? " is-cutting" : ""),
                              draggable: ["scheduled", "queue"].includes(
                                j.status,
                              ),
                              onDragStart: (e) => {
                                setHoverBar(null);
                                drag(e, j);
                              },
                              onMouseEnter: (e) => {
                                const rect = e.currentTarget.getBoundingClientRect();
                                const x = Math.min(
                                  window.innerWidth - 280,
                                  Math.max(12, rect.left),
                                );
                                const y =
                                  rect.bottom + 8 + 150 > window.innerHeight
                                    ? Math.max(12, rect.top - 148)
                                    : rect.bottom + 8;
                                setHoverBar({ job: j, machine: m, x, y });
                              },
                              onMouseLeave: () => setHoverBar(null),
                              onClick: () => {
                                setHoverBar(null);
                                setModal({ type: "job", id: j.id });
                              },
                              style: {
                                left,
                                minWidth: Math.max(
                                  138,
                                  (end -
                                    Math.max(
                                      startHour,
                                      (Date.parse(j.start) - dayStart) /
                                        60000,
                                    )) *
                                    scale -
                                    4,
                                ),
                                width: "max-content",
                              },
                            },
                            j.status === "running" &&
                              h("span", { className: "schedule-bar-dot" }),
                            isCut &&
                              h(
                                "span",
                                { className: "schedule-bar-cut-ico" },
                                cutIconSvg(),
                              ),
                            h("strong", null, order(j.orderId)?.number || "—"),
                          );
                        }),
                    ),
                  );
                }),
            ),
          ),
        ),
        hoverBar &&
          ReactDOM.createPortal(
            (() => {
              const hj = hoverBar.job;
              const ho = order(hj.orderId);
              const hl = line(hj);
              const hop = operator(hj.operatorId);
              const pct =
                hj.qty > 0
                  ? Math.min(
                      100,
                      Math.round((Number(hj.completedQty || 0) / hj.qty) * 100),
                    )
                  : 0;
              return h(
                "div",
                {
                  className: "sched-hover-card",
                  style: { left: hoverBar.x, top: hoverBar.y },
                },
                h(
                  "div",
                  { className: "sched-hover-head" },
                  h("span", { className: "sched-hover-spk" }, ho?.number || "SPK"),
                  badge(
                    hj.stepName === "Cutting"
                      ? "Cutting"
                      : statusName[hj.status] || hj.status,
                    hj.status,
                  ),
                ),
                h(
                  "div",
                  { className: "sched-hover-row" },
                  h("span", null, "Customer"),
                  h("strong", null, ho?.customer || "—"),
                ),
                h(
                  "div",
                  { className: "sched-hover-row" },
                  h("span", null, "Item"),
                  h("strong", null, hl?.name || "—"),
                ),
                h(
                  "div",
                  { className: "sched-hover-row" },
                  h("span", null, "Mesin / Op"),
                  h(
                    "strong",
                    null,
                    `${hoverBar.machine?.name || "—"} · ${hop?.name || "—"}`,
                  ),
                ),
                h(
                  "div",
                  { className: "sched-hover-row" },
                  h("span", null, "Qty / Progres"),
                  h(
                    "strong",
                    null,
                    `${fmt(hj.qty)} ${hl?.unit || ""} (${pct}%)`,
                  ),
                ),
                h(
                  "div",
                  { className: "sched-hover-row" },
                  h("span", null, "Jadwal"),
                  h("strong", null, `${time(hj.start)} WIB · ${hj.minutes} mnt`),
                ),
              );
            })(),
            document.body,
          ),
      ),
      h(
        "div",
        { className: "timeline-head-controls" },
        h(
          "div",
          { className: "sched-legend" },
          h(
            "span",
            { className: "sched-legend-item" },
            h("span", { className: "sched-legend-swatch", style: { background: "#CC6100" } }),
            "Terjadwal",
          ),
          h(
            "span",
            { className: "sched-legend-item" },
            h("span", { className: "sched-legend-swatch", style: { background: "#175CD3" } }),
            "Jalan",
          ),
          h(
            "span",
            { className: "sched-legend-item" },
            h("span", { className: "sched-legend-swatch", style: { background: "#059669" } }),
            "Selesai",
          ),
          h(
            "span",
            { className: "sched-legend-item" },
            h("span", { className: "sched-legend-swatch", style: { background: "#4F46E5" } }),
            "Cutting",
          ),
        ),
        h(
          "div",
          { className: "sched-seg", role: "group", "aria-label": "Filter baris mesin" },
          h(
            "button",
            {
              type: "button",
              className: jobViewFilter === "all" ? "active" : "",
              onClick: () => setJobViewFilter("all"),
            },
            "Semua",
          ),
          h(
            "button",
            {
              type: "button",
              className: jobViewFilter === "job" ? "active" : "",
              onClick: () => setJobViewFilter("job"),
            },
            "Job",
          ),
          h(
            "button",
            {
              type: "button",
              className: jobViewFilter === "non-job" ? "active" : "",
              onClick: () => setJobViewFilter("non-job"),
            },
            "Non Job",
          ),
        ),
        h(
          "div",
          { className: "timeline-cat-wrap" },
          select(
            categoryFilter,
            (v) => {
              setCategoryFilter(v);
              setFocus("");
            },
            categoryOptions,
            "Mesin",
          ),
        ),
        h(
          "div",
          { className: "timeline-step-wrap" },
          select(String(step), (v) => setStep(Number(v)), [
            { id: "30", name: "30 menit" },
            { id: "60", name: "1 jam" },
            { id: "120", name: "2 jam" },
          ]),
        ),
      ),
    );
  }
  function load() {
    const days = Array.from({ length: 14 }, (_, i) =>
      new Date(dayStart + i * 86400000 + 7 * 3600000)
        .toISOString()
        .slice(0, 10),
    );
    return panel(
      "LOAD · 14 DAYS",
      table(
        ["MESIN", ...days.map((d) => d.slice(5))],
        visible.map((m) =>
          h(
            "tr",
            { key: m.id },
            td(
              h("strong", null, m.name),
              h("div", { className: "muted" }, m.branch),
            ),
            ...days.map((d) => {
              const begin = Date.parse(d + "T00:00:00+07:00"),
                end = begin + 86400000;
              const minutes = s.jobs
                .filter(
                  (j) =>
                    j.machineId === m.id && j.start && j.status !== "cancelled",
                )
                .reduce(
                  (sum, j) =>
                    sum +
                    Math.max(
                      0,
                      (Math.min(end, Date.parse(j.start) + j.minutes * 60000) -
                        Math.max(begin, Date.parse(j.start))) /
                        60000,
                    ),
                  0,
                );
              return td(
                badge(
                  minutes ? fmt(minutes / 60) + " jam" : "—",
                  minutes ? "scheduled" : "",
                ),
              );
            }),
          ),
        ),
      ),
    );
  }
  const pausedJobs = s.jobs.filter((j) => j.status === "paused");
  const downMachines = s.machines.filter((m) => m.status === "maintenance");
  return h(
    React.Fragment,
    null,
    h(
      "div",
      {
        className: "sched-top-bar",
        style: {
          marginBottom: 10,
        },
      },
      // Satu bar tunggal paling atas: Tanggal + 2 Shift WIB + Branch + tombol aksi
      h(
        "div",
        {
          className: "row between",
          style: {
            padding: "7px 12px",
            background: "#ffffff",
            border: "1px solid #eaecf0",
            borderRadius: 10,
            gap: 8,
            flexWrap: "nowrap",
            overflowX: "auto",
            boxShadow: "0 1px 2px rgba(16,24,40,0.04)",
          },
        },
        h(
          "div",
          {
            className: "row",
            style: {
              gap: 8,
              fontSize: 12,
              color: "#475467",
              flexWrap: "nowrap",
              alignItems: "center",
              flexShrink: 0,
            },
          },
          h(
            "span",
            {
              style: {
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "4px 9px",
                borderRadius: 6,
                background: "#f9fafb",
                border: "1px solid #eaecf0",
                fontSize: 11.5,
                whiteSpace: "nowrap",
                flexShrink: 0,
              },
            },
            h("strong", { style: { color: "#101828" } }, "2 Shift WIB:"),
            h("span", null, "Pagi 09:00–21:00"),
            h("span", { style: { color: "#d0d5dd" } }, "|"),
            h("span", null, "Malam 21:00–09:00"),
          ),
          h(
            "div",
            { style: { width: 145, flexShrink: 0 } },
            select(
              branch,
              setBranch,
              [...new Set(s.machines.map((m) => m.branch))].map((b) => ({
                id: b,
                name: b,
              })),
              "All branches",
            ),
          ),
        ),
        h(
          "div",
          { className: "row", style: { gap: 6, flexWrap: "nowrap", flexShrink: 0 } },
          (() => {
            const pendingTransfers = (s.machineTransferRequests || []).filter(
              (r) => r.status === "pending",
            );
            return btn(
              h(
                React.Fragment,
                null,
                svgIcon("checkCircle", 14),
                " Switch Mesin",
                pendingTransfers.length > 0 &&
                  h(
                    "span",
                    {
                      style: {
                        marginLeft: 4,
                        background: "#dc2626",
                        color: "#fff",
                        borderRadius: 999,
                        padding: "1px 6px",
                        fontSize: 11,
                        fontWeight: 700,
                      },
                    },
                    pendingTransfers.length,
                  ),
              ),
              () => setModal({ type: "transferApprovals" }),
              pendingTransfers.length > 0 ? "primary" : "",
              {
                style: {
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 12,
                  padding: "5px 10px",
                },
              },
            );
          })(),
          btn(
            h(
              React.Fragment,
              null,
              svgIcon("refresh", 14),
              " Handover Shift",
            ),
            () =>
              setModal({
                type: "handover",
                jobId: "",
                completedQty: 0,
                nextOperatorId: "",
                nextShift: "Shift Malam (21:00 - 09:00)",
                start: date + "T21:00",
                note: "",
              }),
            "",
            { style: { display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, padding: "5px 10px" } },
          ),
          btn(
            h(
              React.Fragment,
              null,
              svgIcon("alertTriangle", 14),
              " Mesin Mati / Pindah",
            ),
            () =>
              setModal({
                type: "breakdown",
                machineId: "",
                targetMachineId: "",
                targetOperatorId: "",
                reason: "",
                completedMap: {},
                rejectMap: {},
              }),
            "",
            { style: { display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, padding: "5px 10px" } },
          ),
          btn(
            h(
              React.Fragment,
              null,
              svgIcon("alertCircle", 14),
              " Sisipkan Urgent",
            ),
            () =>
              setModal({
                type: "urgent",
                urgentJobId: "",
                machineId: "",
                operatorId: "",
                mode: "queue_jump",
                pausedCompletedQty: 0,
                reason: "",
              }),
            "primary",
            { style: { display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, padding: "5px 10px" } },
          ),
        ),
      ),
    ),
    (pausedJobs.length > 0 || downMachines.length > 0) &&
      h(
        "div",
        {
          style: {
            marginBottom: 10,
            padding: "8px 12px",
            background: "#fffbeb",
            border: "1px solid #fde68a",
            borderRadius: 8,
            display: "flex",
            flexDirection: "column",
            gap: 6,
            fontSize: 12,
          },
        },
        downMachines.map((dm) =>
          h(
            "div",
            { key: dm.id, className: "row between" },
            h(
              "span",
              { style: { color: "#92400e" } },
              h("strong", null, `Mesin Servis: ${dm.name}`),
              dm.breakdownReason ? ` · ${dm.breakdownReason}` : "",
            ),
            btn(
              "Aktifkan Kembali",
              () =>
                cmd(
                  "restoreMachine",
                  { machineId: dm.id },
                  `Mesin ${dm.name} kembali aktif.`,
                ),
              "",
              { disabled: busy, style: { padding: "3px 9px", fontSize: 11.5 } },
            ),
          ),
        ),
        pausedJobs.map((pj) =>
          h(
            "div",
            { key: pj.id, className: "row between" },
            h(
              "span",
              { style: { color: "#92400e" } },
              h("strong", null, `Dijeda: ${order(pj.orderId)?.number || "SPK"}`),
              ` · ${line(pj)?.name || ""} (${fmt(pj.completedQty)}/${fmt(pj.qty)})`,
              pj.pausedReason ? ` — ${pj.pausedReason}` : "",
            ),
            btn(
              "Lanjutkan",
              () =>
                cmd(
                  "resumeJob",
                  { jobId: pj.id },
                  `Pekerjaan ${order(pj.orderId)?.number || ""} dilanjutkan kembali.`,
                ),
              "primary",
              { disabled: busy, style: { padding: "3px 10px", fontSize: 11.5 } },
            ),
          ),
        ),
      ),
    mode === "load"
      ? load()
      : showTimeline &&
          h(
            "div",
            {
              className: "timeline-layout no-machine-list",
            },
            grid(),
          ),
    panel(
      "Incoming SPK Queue",
      (() => {
        const toggleSort = (colId) => {
          if (sortBy === colId) {
            setSortDir((d) => (d === "asc" ? "desc" : "asc"));
          } else {
            setSortBy(colId);
            setSortDir("asc");
          }
        };
        const sortedQueue = sortBy
          ? [...queue].sort((a, b) => {
              const oa = order(a.orderId);
              const ob = order(b.orderId);
              let cmp = 0;
              if (sortBy === "spk") {
                cmp = String(oa?.number || "").localeCompare(
                  String(ob?.number || ""),
                  "id",
                  { numeric: true },
                );
              } else if (sortBy === "dateline") {
                const da = parseFlexDate(oa?.deadline);
                const db = parseFlexDate(ob?.deadline);
                cmp =
                  da && db
                    ? da - db
                    : String(oa?.deadline || "").localeCompare(
                        String(ob?.deadline || ""),
                      );
              } else if (sortBy === "spkDate") {
                const da = parseFlexDate(oa?.date) || Date.parse(oa?.at || "") || 0;
                const db = parseFlexDate(ob?.date) || Date.parse(ob?.at || "") || 0;
                cmp = da - db;
              } else if (sortBy === "branch") {
                cmp = String(a?.branch || "").localeCompare(
                  String(b?.branch || ""),
                  "id",
                  { numeric: true },
                );
              }
              return sortDir === "asc" ? cmp : -cmp;
            })
          : queue;
        const detectQueueDiv = (ln) => {
          const raw = String(ln?.machineRaw || "").toLowerCase();
          if (/\b(a3|indigo|hp\s*a3|digital\s*press)\b/.test(raw)) return "A3";
          if (/\b(swissq|sq\b|impala|docan|yh|flatbed|uv)\b/.test(raw)) return "Flatbed / UV";
          if (/\b(512|1024|matan|5m|outdoor|solvent|seaming)\b/.test(raw)) return "Outdoor";
          if (/\b(laser|summa|jwei|cut|cutting|cnc|plotter)\b/.test(raw)) return "Cutting";
          if (/\b(epson|latex|indoor|roland|sublime)\b/.test(raw)) return "Indoor";
          return "Lainnya";
        };
        const queueDivFiltered = queueDivFilter
          ? sortedQueue.filter((j) => detectQueueDiv(line(j)) === queueDivFilter)
          : sortedQueue;
        const divCountsMap = new Map();
        for (const j of sortedQueue) {
          const dv = detectQueueDiv(line(j));
          if (!divCountsMap.has(dv)) divCountsMap.set(dv, new Set());
          divCountsMap.get(dv).add(j.orderId);
        }
        const divPillOptions = ["Flatbed / UV", "Indoor", "Outdoor", "A3", "Cutting", "Lainnya"].filter(
          (dv) => (divCountsMap.get(dv)?.size || 0) > 0,
        );
        const groupMap = new Map();
        for (const j of queueDivFiltered) {
          const key = j.orderId || j.id;
          if (!groupMap.has(key)) {
            groupMap.set(key, {
              orderId: key,
              ord: order(j.orderId),
              jobs: [],
            });
          }
          groupMap.get(key).jobs.push(j);
        }
        let spkGroups = [...groupMap.values()].map((g) => {
          const allOrdJobs = s.jobs.filter(
            (x) => x.orderId === g.orderId && x.status !== "cancelled",
          );
          const assignedCount = allOrdJobs.filter((x) => x.status !== "queue").length;
          const totalQty = g.jobs.reduce((sum, x) => sum + (Number(x.qty) || 0), 0);
          const mcCounts = new Map();
          for (const x of g.jobs) {
            const mLabel = String(line(x)?.machineRaw || "—").trim() || "—";
            mcCounts.set(mLabel, (mcCounts.get(mLabel) || 0) + 1);
          }
          const machineSummary = [...mcCounts.entries()].sort((a, b) => b[1] - a[1]);
          const deadlineMs = parseFlexDate(g.ord?.deadline) || Infinity;
          return {
            ...g,
            totalOrderJobs: allOrdJobs.length,
            assignedCount,
            totalQty,
            machineSummary,
            deadlineMs,
          };
        });
        if (!sortBy) {
          spkGroups.sort((a, b) => {
            if (a.deadlineMs !== b.deadlineMs) return a.deadlineMs - b.deadlineMs;
            return String(b.ord?.at || "").localeCompare(String(a.ord?.at || ""));
          });
        }
        const PAGE_SIZE = 25;
        const totalPages = Math.max(1, Math.ceil(spkGroups.length / PAGE_SIZE));
        const safePage = Math.min(queuePage, totalPages);
        const pagedGroups = spkGroups.slice(
          (safePage - 1) * PAGE_SIZE,
          safePage * PAGE_SIZE,
        );
        const isSpkOpen = (oid) => expandedSpkIds.includes(oid);
        const toggleSpkOpen = (oid) =>
          setExpandedSpkIds((prev) => (prev.includes(oid) ? [] : [oid]));
        const toggleSpkSelection = (g) => {
          const gIds = g.jobs.map((x) => x.id);
          const allIn = gIds.every((id) => activeSelected.includes(id));
          setSelectedIds((prev) =>
            allIn
              ? prev.filter((id) => !gIds.includes(id))
              : [...new Set([...prev, ...gIds])],
          );
        };
        const uniqueSpkCount = spkGroups.length;
        const queueIdSet = new Set(queueDivFiltered.map((j) => j.id));
        const activeSelected = selectedIds.filter((id) => queueIdSet.has(id));
        const allChecked =
          queueDivFiltered.length > 0 && activeSelected.length === queueDivFiltered.length;
        const toggleOne = (id) =>
          setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
          );
        const toggleAll = () =>
          setSelectedIds(allChecked ? [] : queueDivFiltered.map((j) => j.id));
        const shownCols = QUEUE_COL_DEFS.filter((c) => visibleCols[c.id]);
        const renderCell = (colId, j) => {
          const ord = order(j.orderId);
          const ln = line(j);
          switch (colId) {
            case "spk": {
              const pLogs = Array.isArray(ord?.printLogs) ? ord.printLogs : [];
              const lastP = pLogs[0];
              const lastTime = lastP?.at
                ? new Date(lastP.at).toLocaleTimeString("id-ID", {
                    timeZone: "Asia/Jakarta",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  })
                : "";
              const tip = pLogs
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
              return td(
                h(
                  "span",
                  { className: "plan-number", style: { fontWeight: 600 } },
                  ord?.number || "—",
                ),
                pLogs.length > 0 &&
                  h(
                    "div",
                    {
                      title: "Log Print SPK:\n" + tip,
                      style: {
                        fontSize: 10,
                        color: "#027A48",
                        fontWeight: 600,
                        marginTop: 2,
                        whiteSpace: "nowrap",
                      },
                    },
                    `🖨 ${pLogs.length}× · ${lastP.by || "Admin"}${lastTime ? " " + lastTime : ""}`,
                  ),
              );
            }
            case "client":
              return h(
                "td",
                { className: "q-col-client", title: ord?.customer || "" },
                formatIdText(ord?.customer) || "—",
              );
            case "spkDate": {
              const rawDt = ord?.date || ord?.at || "";
              let dLine = "";
              let tLine = "";
              if (rawDt) {
                const parsed = new Date(rawDt);
                if (!Number.isNaN(parsed.getTime())) {
                  dLine = parsed.toLocaleDateString("id-ID", {
                    timeZone: "Asia/Jakarta",
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  });
                  if (/[T ]\d{2}:\d{2}/.test(String(rawDt))) {
                    tLine = parsed.toLocaleTimeString("id-ID", {
                      timeZone: "Asia/Jakarta",
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: false,
                    });
                  }
                } else {
                  const m = String(rawDt).match(/^(\d{1,2}\s+\w+\s+\d{4})(?:\s+(\d{2}:\d{2}))?/);
                  dLine = m ? m[1] : String(rawDt);
                  tLine = m && m[2] ? m[2] : "";
                }
              }
              return h(
                "td",
                { className: "q-col-date", title: String(rawDt) },
                dLine
                  ? h(
                      React.Fragment,
                      null,
                      h("div", { style: { fontWeight: 500, color: "#101828" } }, dLine),
                      tLine && h("div", { className: "muted", style: { fontSize: 10.5 } }, tLine),
                    )
                  : h("span", { className: "muted" }, "—"),
              );
            }
            case "dateline":
              return td(
                ord?.deadline
                  ? badge(ord.deadline, "scheduled")
                  : h("span", { className: "muted" }, "—"),
              );
            case "spkKind": {
              const kind = detectSpkKind(ord, ln);
              const meta = SPK_KIND_META[kind] || SPK_KIND_META.production;
              return td(
                h(
                  "span",
                  {
                    style: {
                      display: "inline-flex",
                      alignItems: "center",
                      padding: "3px 9px",
                      borderRadius: 6,
                      fontSize: 11.5,
                      fontWeight: 600,
                      background: meta.bg,
                      color: meta.color,
                      whiteSpace: "nowrap",
                    },
                  },
                  meta.label,
                ),
              );
            }
            case "invoice":
              return td(
                ord?.invoice
                  ? h("span", { className: "mono" }, ord.invoice)
                  : h("span", { className: "muted" }, "—"),
              );
            case "fileName":
              return h(
                "td",
                { className: "q-col-file", title: ord?.fileName || ln?.fileName || "" },
                formatIdText(ord?.fileName || ln?.fileName) || h("span", { className: "muted" }, "—"),
              );
            case "item":
              return h(
                "td",
                { className: "q-col-item", title: `${ln?.name || ""}${ln?.materialRaw ? " · " + ln.materialRaw : ""}` },
                h("div", { className: "q-item-2line" }, formatIdText(ln?.name) || "—"),
                ln?.materialRaw && h("div", { className: "muted q-item-sub" }, formatIdText(ln.materialRaw)),
              );
            case "qty":
              return td(fmt(j.qty - j.completedQty), " ", ln?.unit);
            case "branch": {
              const br = String(j.branch || "").trim();
              if (!br) return td(h("span", { className: "muted" }, "—"));
              const isCikokol = br.toLowerCase().includes("cikokol");
              return td(
                h(
                  "span",
                  {
                    style: {
                      display: "inline-block",
                      padding: "2px 8px",
                      borderRadius: 999,
                      fontSize: 11.5,
                      fontWeight: 600,
                      background: isCikokol ? "#FFF7ED" : "#EFF8FF",
                      color: isCikokol ? "#B54708" : "#175CD3",
                      border: isCikokol ? "1px solid #FED7AA" : "1px solid #B2DDFF",
                      whiteSpace: "nowrap",
                    },
                  },
                  br,
                ),
              );
            }
            case "machine":
              return td(formatIdText(ln?.machineRaw) || "—");
            case "cutting": {
              const cutSt = getCuttingState(j);
              if (cutSt.lockedOff) {
                return td(h("span", { className: "muted", style: { fontSize: 11.5 } }, "Tahap Cutting"));
              }
              const cutHint = /(potong\s*bentuk|kiss\s*cut|die\s*cut|cutting|laser|cnc|summa|jwei)/i.test(
                `${ln?.name || ""} ${ln?.finishing || ""} ${ln?.materialRaw || ""}`,
              );
              if (!cutSt.enabled && !cutSt.isRigid && !cutSt.isSticker && !cutHint) {
                return td(h("span", { className: "muted" }, "—"));
              }
              return td(
                h(
                  "div",
                  { className: "cut-addon-wrap" },
                  h(
                    "button",
                    {
                      type: "button",
                      className: "cut-addon-btn" + (cutSt.enabled ? " is-on" : ""),
                      onClick: () => toggleCuttingPref(j),
                      title: cutSt.enabled
                        ? "Add-on mesin cutting aktif (klik untuk matikan)"
                        : cutSt.isSticker
                          ? "Bahan Stiker — klik untuk tambah add-on mesin cutting"
                          : "Klik untuk tambah add-on mesin cutting",
                    },
                    cutIconSvg(),
                    h(
                      "span",
                      null,
                      cutSt.enabled
                        ? cutSt.isRigid
                          ? "Cutting (Auto)"
                          : "Cutting"
                        : "+ Cutting",
                    ),
                  ),
                  cutSt.enabled &&
                    (cutSt.options || []).length > 0 &&
                    h(
                      "select",
                      {
                        className: "cut-addon-select",
                        value: cutSt.machineId,
                        "aria-label": "Pilih mesin cutting",
                        onChange: (e) => setCuttingMachinePref(j, e.target.value),
                      },
                      (cutSt.options || []).map((cm) =>
                        h(
                          "option",
                          { key: cm.id, value: cm.id },
                          cm.name,
                        ),
                      ),
                    ),
                ),
              );
            }
            case "aksi":
              return td(
                btn("Assign", () => directScheduleJobs([j.id])),
                btn(
                  "Split",
                  () =>
                    setModal({
                      type: "split",
                      id: j.id,
                      values: [j.qty / 2, j.qty / 2],
                    }),
                  "link",
                ),
              );
            default:
              return td("—");
          }
        };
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
              input(searchJob, setSearchJob, "search", {
                placeholder: "Search SPK, customer or item…",
              }),
              h(
                "div",
                { style: { minWidth: 165, flex: "none" } },
                select(
                  spkKindFilter,
                  setSpkKindFilter,
                  [
                    { id: "production", name: "Production" },
                    { id: "proof", name: "Proof" },
                    { id: "reject", name: "Reject" },
                  ],
                  "All SPK kinds",
                ),
              ),
              h(
                "span",
                {
                  style: {
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 12,
                    color: "#667085",
                    fontWeight: 500,
                  },
                  title: `${uniqueSpkCount} SPK (${queue.length} baris item)`,
                },
                "Total SPK",
                h(
                  "span",
                  {
                    style: {
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      minWidth: 22,
                      height: 20,
                      padding: "0 7px",
                      borderRadius: 999,
                      background: "#FEF0C7",
                      color: "#B54708",
                      fontSize: 11,
                      fontWeight: 700,
                    },
                  },
                  uniqueSpkCount,
                ),
              ),
            ),
            h(
              "div",
              { className: "row", style: { gap: 8, flexWrap: "wrap" } },
              btn(
                `Kolom (${shownCols.length}/${QUEUE_COL_DEFS.length})`,
                () => setColMenuOpen((v) => !v),
                colMenuOpen ? "primary" : "",
              ),
              activeSelected.length > 0 &&
                btn("Batal pilih", () => setSelectedIds([])),
              btn(
                activeSelected.length > 0
                  ? `Gabung & Assign (${activeSelected.length})`
                  : "Gabung & Assign",
                () => directScheduleJobs(activeSelected),
                "primary",
                { disabled: activeSelected.length === 0 },
              ),
            ),
          ),
          divPillOptions.length > 1 &&
            h(
              "div",
              { className: "spk-q-div-bar" },
              h(
                "button",
                {
                  type: "button",
                  className: `spk-q-div-pill${!queueDivFilter ? " is-active" : ""}`,
                  onClick: () => setQueueDivFilter(""),
                },
                "Semua",
                h("span", { className: "spk-q-div-cnt" }, new Set(sortedQueue.map((j) => j.orderId)).size),
              ),
              ...divPillOptions.map((dv) =>
                h(
                  "button",
                  {
                    key: dv,
                    type: "button",
                    className: `spk-q-div-pill${queueDivFilter === dv ? " is-active" : ""}`,
                    onClick: () => setQueueDivFilter((cur) => (cur === dv ? "" : dv)),
                  },
                  dv,
                  h("span", { className: "spk-q-div-cnt" }, divCountsMap.get(dv)?.size || 0),
                ),
              ),
            ),
          colMenuOpen &&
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
                { className: "row between", style: { marginBottom: 8 } },
                h("strong", { style: { fontSize: 12, color: "#344054" } }, "Tampilkan Kolom"),
                h(
                  "div",
                  { className: "row", style: { gap: 10 } },
                  h(
                    "button",
                    {
                      type: "button",
                      className: "link",
                      style: { fontSize: 11.5, padding: 0 },
                      onClick: resetQueueCols,
                    },
                    "Reset",
                  ),
                  h(
                    "button",
                    {
                      type: "button",
                      className: "link",
                      style: { fontSize: 11.5, padding: 0 },
                      onClick: () => setColMenuOpen(false),
                    },
                    "Tutup",
                  ),
                ),
              ),
              h(
                "div",
                { style: { display: "flex", flexWrap: "wrap", gap: "6px 8px" } },
                QUEUE_COL_DEFS.map((col) => {
                  const checked = !!visibleCols[col.id];
                  return h(
                    "label",
                    {
                      key: col.id,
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
                      onChange: () => toggleQueueCol(col.id),
                      style: { cursor: "pointer", accentColor: "#CC6100" },
                    }),
                    col.label,
                  );
                }),
              ),
            ),
          table(
            [
              h("input", {
                type: "checkbox",
                checked: allChecked,
                onChange: toggleAll,
                "aria-label": "Pilih semua antrean",
                style: { cursor: "pointer" },
              }),
              "No. SPK",
              "Customer / File",
              "Mesin / Divisi",
              "Total Qty",
              "Progres",
              "Deadline",
              "Aksi",
            ],
            pagedGroups.length === 0
              ? [
                  h(
                    "tr",
                    { key: "empty" },
                    h(
                      "td",
                      {
                        colSpan: 8,
                        style: {
                          textAlign: "center",
                          padding: "24px 12px",
                          color: "#667085",
                          fontSize: 13,
                        },
                      },
                      "Tidak ada SPK di antrean.",
                    ),
                  ),
                ]
              : pagedGroups.flatMap((g) => {
                  const ord = g.ord || {};
                  const open = isSpkOpen(g.orderId);
                  const gIds = g.jobs.map((x) => x.id);
                  const selCount = gIds.filter((id) => activeSelected.includes(id)).length;
                  const gAllChecked = selCount === gIds.length && gIds.length > 0;
                  const gPartial = selCount > 0 && selCount < gIds.length;
                  const pLogs = Array.isArray(ord.printLogs) ? ord.printLogs : [];
                  const summaryRow = h(
                    "tr",
                    {
                      key: "grp-" + g.orderId,
                      className: `spk-grp-row${open ? " is-open" : ""}${gAllChecked ? " is-selected" : ""}`,
                    },
                    td(
                      h("input", {
                        type: "checkbox",
                        checked: gAllChecked,
                        ref: (el) => {
                          if (el) el.indeterminate = gPartial;
                        },
                        onChange: () => toggleSpkSelection(g),
                        "aria-label": "Pilih SPK " + (ord.number || ""),
                        style: { cursor: "pointer" },
                      }),
                    ),
                    td(
                      btn(
                        (open ? "⌄  " : "›  ") + (ord.number || "—"),
                        () => toggleSpkOpen(g.orderId),
                        "plan-number",
                      ),
                      h(
                        "div",
                        { className: "muted" },
                        g.jobs.length,
                        " item",
                        ord.invoice ? ` · ${ord.invoice}` : "",
                        pLogs.length > 0 ? ` · Cetak ${pLogs.length}×` : "",
                      ),
                    ),
                    td(
                      h("div", { className: "spk-grp-cust" }, formatIdText(ord.customer) || "—"),
                      ord.fileName && h("div", { className: "spk-grp-sub" }, formatIdText(ord.fileName)),
                    ),
                    td(
                      h(
                        "div",
                        { className: "spk-grp-machines" },
                        ...g.machineSummary.slice(0, 2).map(([mName, cnt]) =>
                          h(
                            "span",
                            { key: mName, className: "spk-grp-mc-pill" },
                            `${formatIdText(mName)} ×${cnt}`,
                          ),
                        ),
                        g.machineSummary.length > 2 &&
                          h(
                            "span",
                            { className: "spk-grp-mc-pill is-more" },
                            `+${g.machineSummary.length - 2}`,
                          ),
                      ),
                    ),
                    td(
                      h(
                        "strong",
                        { style: { fontVariantNumeric: "tabular-nums" } },
                        fmt(g.totalQty),
                      ),
                    ),
                    td(
                      h(
                        "span",
                        {
                          className: `spk-grp-prog${g.assignedCount > 0 ? " is-part" : ""}`,
                        },
                        `${g.assignedCount}/${g.totalOrderJobs}`,
                      ),
                    ),
                    td(
                      h(
                        "span",
                        { className: "spk-grp-deadline" },
                        formatDeadlineNoDay(ord.deadline) || "—",
                      ),
                    ),
                    td(
                      h(
                        "div",
                        { className: "row", style: { gap: 6, flexWrap: "nowrap" } },
                        btn(
                          g.jobs.length > 1 ? `Assign (${g.jobs.length})` : "Assign",
                          () => directScheduleJobs(gIds),
                          "spk-assign-neutral",
                          {
                            style: { padding: "4px 10px", fontSize: 12, height: 28 },
                            title: `Assign semua ${g.jobs.length} item di ${ord.number || "SPK"} sekaligus`,
                          },
                        ),
                      ),
                    ),
                  );
                  if (!open) return [summaryRow];
                  const hasAnyCuttingInSpk = g.jobs.some((j) => {
                    const cutSt = getCuttingState(j);
                    if (cutSt.lockedOff || cutSt.enabled || cutSt.isRigid || cutSt.isSticker) return true;
                    const l = line(j);
                    return /(potong\s*bentuk|kiss\s*cut|die\s*cut|cutting|laser|cnc|summa|jwei)/i.test(
                      `${l?.name || ""} ${l?.finishing || ""} ${l?.materialRaw || ""}`,
                    );
                  });
                  const detailCols = shownCols.filter(
                    (c) =>
                      c.id !== "spk" &&
                      c.id !== "dateline" &&
                      (c.id !== "cutting" || hasAnyCuttingInSpk),
                  );
                  const detailRow = h(
                    "tr",
                    { key: "det-" + g.orderId, className: "spk-grp-detail-row" },
                    h(
                      "td",
                      { colSpan: 8, style: { padding: "0 0 8px 28px", background: "#F9FAFB" } },
                      h(
                        "div",
                        { className: "spk-grp-detail-wrap" },
                        colMenuOpen &&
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
                { className: "row between", style: { marginBottom: 8 } },
                h("strong", { style: { fontSize: 12, color: "#344054" } }, "Tampilkan Kolom"),
                h(
                  "div",
                  { className: "row", style: { gap: 10 } },
                  h(
                    "button",
                    {
                      type: "button",
                      className: "link",
                      style: { fontSize: 11.5, padding: 0 },
                      onClick: resetQueueCols,
                    },
                    "Reset",
                  ),
                  h(
                    "button",
                    {
                      type: "button",
                      className: "link",
                      style: { fontSize: 11.5, padding: 0 },
                      onClick: () => setColMenuOpen(false),
                    },
                    "Tutup",
                  ),
                ),
              ),
              h(
                "div",
                { style: { display: "flex", flexWrap: "wrap", gap: "6px 8px" } },
                QUEUE_COL_DEFS.map((col) => {
                  const checked = !!visibleCols[col.id];
                  return h(
                    "label",
                    {
                      key: col.id,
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
                      onChange: () => toggleQueueCol(col.id),
                      style: { cursor: "pointer", accentColor: "#CC6100" },
                    }),
                    col.label,
                  );
                }),
              ),
            ),
          table(
                          [
                            "",
                            ...detailCols.map((c) => c.label),
                          ],
                          g.jobs.map((j) => {
                            const checked = activeSelected.includes(j.id);
                            return h(
                              "tr",
                              {
                                key: j.id,
                                draggable: true,
                                onDragStart: (e) => drag(e, j),
                                className: "queue-drag-row",
                                style: checked ? { background: "#FFF7ED" } : undefined,
                              },
                              td(
                                h("input", {
                                  type: "checkbox",
                                  checked,
                                  onChange: () => toggleOne(j.id),
                                  "aria-label": "Pilih " + (ord.number || ""),
                                  style: { cursor: "pointer" },
                                }),
                              ),
                              ...detailCols.map((c) => renderCell(c.id, j)),
                            );
                          }),
                        ),
                      ),
                    ),
                  );
                  return [summaryRow, detailRow];
                }),
            { paginate: false },
          ),
          spkGroups.length > 0 &&
            h(
              "div",
              { className: "spk-q-pager row between" },
              h(
                "span",
                { className: "muted", style: { fontSize: 12 } },
                `Menampilkan ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, spkGroups.length)} dari ${spkGroups.length} SPK (${queueDivFiltered.length} item)`,
              ),
              totalPages > 1 &&
                h(
                  "div",
                  { className: "row", style: { gap: 6 } },
                  btn("‹ Prev", () => setQueuePage((p) => Math.max(1, p - 1)), "", {
                    disabled: safePage <= 1,
                    style: { height: 28, padding: "0 10px", fontSize: 12 },
                  }),
                  h(
                    "span",
                    { style: { fontSize: 12, fontWeight: 600, color: "#344054", padding: "0 4px" } },
                    `Hal ${safePage} / ${totalPages}`,
                  ),
                  btn("Next ›", () => setQueuePage((p) => Math.min(totalPages, p + 1)), "", {
                    disabled: safePage >= totalPages,
                    style: { height: 28, padding: "0 10px", fontSize: 12 },
                  }),
                ),
            ),
        );
      })(),
    ),
  );
}
