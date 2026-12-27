/* Wellen production wall — 1:1 with Production Dashboard.dc.html. */
window.SPKLocalPages = window.SPKLocalPages || {};

function spkWallDate(value) {
  const text = String(value || "").trim();
  let match = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  if (match) return match[0].slice(0, 10);
  match = text.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
  if (match)
    return `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  match = text.toLowerCase().match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);
  const months = {
    jan: 1,
    feb: 2,
    mar: 3,
    apr: 4,
    mei: 5,
    may: 5,
    jun: 6,
    jul: 7,
    agu: 8,
    ags: 8,
    aug: 8,
    sep: 9,
    okt: 10,
    oct: 10,
    nov: 11,
    des: 12,
    dec: 12,
  };
  if (match && months[match[2].slice(0, 3)])
    return `${match[3]}-${String(months[match[2].slice(0, 3)]).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  return "";
}

function spkWallModel(s, scope, today) {
  const matchBranch = (b) => {
    if (!scope) return true;
    const norm = (v) =>
      String(v || "")
        .trim()
        .toLowerCase()
        .replace(/^dm\s*0?(\d)$/, "dm $1");
    if (scope === "Daan Mogot") return /^dm\s*\d$/i.test(norm(b));
    if (scope === "TGR01") return norm(b) === "cikokol" || norm(b) === "tgr01";
    if (scope === "Pasar Minggu")
      return /^pm\s*0?\d$/i.test(norm(b)) || norm(b) === "pasar minggu";
    return norm(b) === norm(scope);
  };
  const machines = s.machines.filter((m) => matchBranch(m.branch));
  const machineIds = new Set(machines.map((m) => m.id));
  const jobs = s.jobs.filter(
    (j) => j.status !== "cancelled" && (!scope || machineIds.has(j.machineId)),
  );
  const active = jobs.filter((j) => j.status !== "done");
  const activeOrders = s.orders.filter((o) =>
    active.some((j) => j.orderId === o.id),
  );
  const late = activeOrders.filter(
    (o) => spkWallDate(o.deadline) && spkWallDate(o.deadline) < today,
  );
  const due = activeOrders.filter((o) => spkWallDate(o.deadline) === today);
  const blocked = active.filter(
    (j) => j.status !== "running" && (!j.readiness || !j.readiness.ok),
  );
  const running = active.filter((j) => j.status === "running");
  const onMachine = active.filter(
    (j) =>
      j.status === "running" ||
      j.status === "paused" ||
      (j.status === "scheduled" && Boolean(j.machineId)),
  );
  const busyIds = new Set(onMachine.map((j) => j.machineId).filter(Boolean));
  const liveMachines = machines.filter((m) => m.status === "active");
  const finished = jobs.filter(
    (j) =>
      j.status === "done" &&
      (s.audit.some(
        (a) =>
          (a.action === "progress" || a.action === "recordPrintResult") &&
          a.reference === j.id &&
          (a.detail === `Qty ${j.qty}` || a.detail.startsWith("Cetak ")) &&
          new Date(a.at).toLocaleDateString("en-CA", {
            timeZone: "Asia/Jakarta",
          }) === today,
      ) ||
        (j.completedAt &&
          new Date(j.completedAt).toLocaleDateString("en-CA", {
            timeZone: "Asia/Jakarta",
          }) === today)),
  );
  const alerts = activeOrders
    .map((o) => {
      const pending = active.filter((j) => j.orderId === o.id);
      const reasons = [
        ...new Set(
          pending
            .filter((j) => j.status !== "running" && (!j.readiness || !j.readiness.ok))
            .map((j) => j.readiness?.label || "Menunggu bahan"),
        ),
      ];
      const overdue = late.some((x) => x.id === o.id);
      if (overdue) reasons.unshift("Melewati tenggat " + o.deadline);
      return { ...o, reasons, overdue };
    })
    .filter((o) => o.reasons.length)
    .sort(
      (a, b) =>
        Number(b.overdue) - Number(a.overdue) ||
        String(a.number || "").localeCompare(String(b.number || "")),
    );
  return {
    machines,
    jobs,
    active,
    late,
    due,
    blocked,
    running,
    onMachine,
    finished,
    alerts,
    waiting: active.filter((j) => !onMachine.includes(j)),
    busy: liveMachines.filter((m) => busyIds.has(m.id)).length,
    available: liveMachines.length,
    idle: liveMachines.filter((m) => !busyIds.has(m.id)).length,
    service: machines.filter((m) => m.status === "maintenance"),
    unassigned: active.filter((j) => !j.machineId).length,
  };
}

const WALL_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];
const WALL_DOWS = [
  "Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu",
];
const ROWS_PER_PAGE = 7;
const ATT_ROWS_WITH_SERVICE = 5;
const SERVICE_CELLS = 6;
const TICKER_EVENTS = 12;
const TICKER_MIN_CHARS = 180;
const TICKER_SECONDS_PER_CHAR = 0.14;
const STALL_MS = 2 * 3600000;
const CTL_MS = 5000;
const MQ_REM_PER_S = 6;
const MQ_MOVE_SHARE = 0.76;
const MQ_MIN_S = 4;

function wallPad(n) {
  return String(n).padStart(2, "0");
}
function wallDaysBetween(fromIso, toIso) {
  const a = new Date(fromIso + "T00:00:00");
  const b = new Date(toIso + "T00:00:00");
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return Math.round((b - a) / 86400000);
}
function wallFmtShortDate(iso) {
  if (!iso) return "-";
  const d = new Date(iso + "T00:00:00");
  return Number.isNaN(d.getTime())
    ? iso
    : `${d.getDate()} ${WALL_MONTHS[d.getMonth()]}`;
}
function wallFmtDur(ms) {
  const m = Math.max(0, Math.floor(ms / 60000));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}j ${wallPad(m % 60)}m`;
  return `${Math.floor(h / 24)} hari ${h % 24}j`;
}
function isWallJobQcPassed(j) {
  const qc = j?.qc || {};
  return qc.status === "passed" || Boolean(qc.scannedAt && qc.photoDataUrl);
}
function resolveWallLineKey(j, m, l) {
  const raw = `${m?.category || ""} ${m?.name || ""} ${l?.machineRaw || ""} ${j?.title || ""}`.toLowerCase();
  if (/\b(a3|indigo|digital\s*offset|konica|fujifilm)\b/.test(raw)) return "A3";
  if (/\b(indoor|epson\s*s60|mutoh|canon|latex)\b/.test(raw)) return "Indoor";
  if (/\b(outdoor|allwin|matan|taimes|flora|jhf)\b/.test(raw)) return "Outdoor";
  if (/\b(uv|flatbed|impala|mimaki|swissq)\b/.test(raw)) return "UV & Flatbed";
  if (/\b(laser|cutting|summa|zund|polar|finishing|seaming|lamin)\b/.test(raw))
    return "Cutting & Finishing";
  return "Indoor";
}
function wallStageKey(j) {
  if (j.status === "done") {
    if (isWallJobQcPassed(j)) return "PACKING";
    return "DONE_PRINT";
  }
  if (j.qc?.status === "scanned" || j.qc?.status === "returned") return "QC";
  const raw = String(j.stepName || "Cetak").toLowerCase();
  if (raw.includes("setup") || raw.includes("prefile")) return "SETUP";
  if (raw.includes("finish") || raw.includes("seaming") || raw.includes("lamin") || raw.includes("potong") || raw.includes("cutting"))
    return "FINISHING";
  if (raw.includes("qc")) return "QC";
  if (raw.includes("pack")) return "PACKING";
  if (raw.includes("subkon") || raw.includes("subcon")) return "SUBCON_OUT";
  if (j.status === "queue" && !j.machineId) return "SETUP";
  return "PRINTING";
}
const WALL_STAGE_LABEL = {
  SETUP: "Setup",
  PRINTING: "Cetak",
  DONE_PRINT: "Selesai Cetak",
  FINISHING: "Finishing",
  QC: "QC",
  PACKING: "Packing",
  SUBCON_OUT: "Subkon",
};
const WALL_ALL_STAGES = [
  "SETUP",
  "PRINTING",
  "DONE_PRINT",
  "FINISHING",
  "QC",
  "PACKING",
  "SUBCON_OUT",
];
const WALL_LINE_OPTIONS = [
  { id: "Indoor", label: "Indoor" },
  { id: "Outdoor", label: "Outdoor" },
  { id: "A3", label: "A3" },
  { id: "UV & Flatbed", label: "UV & Flatbed" },
  { id: "Cutting & Finishing", label: "Cutting & Finishing" },
];
const WALL_CONFIG_KEY = "wpProdBoardCustomConfig_v1";
function readWallCustomConfig() {
  const defaults = {
    lines: [],
    showKpis: true,
    showStages: true,
    showLiveList: true,
    showDoneInLive: true,
    showAttention: true,
    showTicker: true,
  };
  try {
    const raw = localStorage.getItem(WALL_CONFIG_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      ...defaults,
      ...(parsed && typeof parsed === "object" ? parsed : {}),
      lines: Array.isArray(parsed?.lines) ? parsed.lines : [],
    };
  } catch {
    return defaults;
  }
}

function SPKWall({ ctx }) {
  const { s, nav, order, line, machine, operator, wallSync } = ctx;
  const [plant, setPlantState] = React.useState(() => {
    try {
      return localStorage.getItem("wpProdBoardPlant") || "";
    } catch {
      return "";
    }
  });
  const [customConfig, setCustomConfigState] = React.useState(readWallCustomConfig);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [toolbarHidden, setToolbarHidden] = React.useState(() => {
    try {
      return localStorage.getItem("wpProdBoardToolbarHidden_v1") === "1";
    } catch {
      return false;
    }
  });
  const toggleToolbarHidden = () => {
    setToolbarHidden((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("wpProdBoardToolbarHidden_v1", next ? "1" : "0");
      } catch {}
      return next;
    });
  };
  const [now, setNow] = React.useState(Date.now());
  const [paused, setPaused] = React.useState(false);
  const [pageIdx, setPageIdx] = React.useState(0);
  const [ctlVisible, setCtlVisible] = React.useState(false);
  const boardRef = React.useRef(null);
  const ctlTimerRef = React.useRef(null);
  const fullscreenDoc = EMBEDDED ? parent.document : document;

  const updateCustomConfig = (patch) => {
    setCustomConfigState((prev) => {
      const next = typeof patch === "function" ? patch(prev) : { ...prev, ...patch };
      try {
        localStorage.setItem(WALL_CONFIG_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
    setPageIdx(0);
  };
  const toggleLineFilter = (lineId) => {
    if (!lineId) {
      updateCustomConfig({ lines: [] });
      return;
    }
    updateCustomConfig((prev) => {
      const cur = Array.isArray(prev.lines) ? prev.lines : [];
      const next = cur.includes(lineId)
        ? cur.filter((x) => x !== lineId)
        : [...cur, lineId];
      return { ...prev, lines: next };
    });
  };

  const setPlant = (nextVal) => {
    setPlantState(nextVal);
    setPageIdx(0);
    try {
      localStorage.setItem("wpProdBoardPlant", nextVal);
    } catch {}
  };

  const toggleFull = async () => {
    try {
      if (fullscreenDoc.fullscreenElement) await fullscreenDoc.exitFullscreen();
      else await fullscreenDoc.documentElement.requestFullscreen();
    } catch {}
  };

  const wakeControls = () => {
    setCtlVisible(true);
    clearTimeout(ctlTimerRef.current);
    ctlTimerRef.current = setTimeout(() => setCtlVisible(false), CTL_MS);
  };

  React.useEffect(() => {
    ctlTimerRef.current = setTimeout(() => setCtlVisible(false), CTL_MS);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(timer);
      clearTimeout(ctlTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => setPageIdx((p) => p + 1), 10000);
    return () => clearInterval(timer);
  }, [paused, plant]);

  React.useEffect(() => {
    const onKey = (e) => {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)
      )
        return;
      const k = e.key.toLowerCase();
      if (k === "f") {
        e.preventDefault();
        toggleFull();
      }
      if (k === "p") {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Measure and animate overflowing marquee spans (.mq-in)
  React.useEffect(() => {
    const root = boardRef.current;
    if (!root) return;
    const uPx = Math.min(window.innerWidth / 120, window.innerHeight / 67.5) || 16;
    const items = Array.from(root.querySelectorAll(".mq-in")).map((inner) => ({
      inner,
      over: Math.ceil(
        inner.offsetWidth - (inner.parentElement?.clientWidth || inner.offsetWidth),
      ),
    }));
    items.forEach(({ inner, over }) => {
      const key = over > 1 ? String(over) : "";
      if (inner.dataset.mq === key) return;
      inner.dataset.mq = key;
      inner.classList.toggle("mq-run", Boolean(key));
      if (!key) {
        inner.style.removeProperty("--mq-shift");
        return;
      }
      inner.style.setProperty("--mq-shift", -over + "px");
      inner.style.setProperty(
        "--mq-dur",
        Math.max(
          MQ_MIN_S,
          over / (MQ_REM_PER_S * uPx * MQ_MOVE_SHARE),
        ).toFixed(1) + "s",
      );
    });
  });

  const mq = (text) =>
    h(
      "span",
      { className: "mq" },
      h("span", { className: "mq-in", "data-mq": "" }, text),
    );

  const nowDate = new Date(now);
  const today = nowDate.toLocaleDateString("en-CA", {
    timeZone: "Asia/Jakarta",
  });
  const rawModel = spkWallModel(s, plant, today);
  const activeLines = Array.isArray(customConfig.lines) ? customConfig.lines : [];
  const matchCustomLine = (j, mObj) => {
    if (!activeLines.length) return true;
    const m = mObj || (j ? machine(j.machineId) : null);
    const l = j ? line(j) : null;
    return activeLines.includes(resolveWallLineKey(j, m, l));
  };
  const filteredMachines = rawModel.machines.filter((m) => matchCustomLine(null, m));
  const filteredJobs = rawModel.jobs.filter((j) => matchCustomLine(j, null));
  const filteredActive = filteredJobs.filter((j) => j.status !== "done");
  const filteredDone = filteredJobs.filter((j) => j.status === "done");
  const filteredOnMachine = filteredActive.filter(
    (j) =>
      j.status === "running" ||
      j.status === "paused" ||
      (j.status === "scheduled" && Boolean(j.machineId)),
  );
  const filteredBusyIds = new Set(
    filteredOnMachine.map((j) => j.machineId).filter(Boolean),
  );
  const filteredLiveMachines = filteredMachines.filter((m) => m.status === "active");
  const filteredActiveOrders = s.orders.filter((o) =>
    filteredActive.some((j) => j.orderId === o.id),
  );
  const model = {
    ...rawModel,
    machines: filteredMachines,
    jobs: filteredJobs,
    active: filteredActive,
    doneJobs: filteredDone,
    onMachine: filteredOnMachine,
    late: filteredActiveOrders.filter(
      (o) => spkWallDate(o.deadline) && spkWallDate(o.deadline) < today,
    ),
    due: filteredActiveOrders.filter((o) => spkWallDate(o.deadline) === today),
    finished: rawModel.finished.filter((j) => matchCustomLine(j, null)),
    busy: filteredLiveMachines.filter((m) => filteredBusyIds.has(m.id)).length,
    available: filteredLiveMachines.length,
    idle: filteredLiveMachines.filter((m) => !filteredBusyIds.has(m.id)).length,
    service: filteredMachines.filter((m) => m.status === "maintenance"),
  };
  const lastUpdateByJobId = new Map();
  (s.audit || []).forEach((a) => {
    if (a && a.reference && a.at) {
      const ts = Date.parse(a.at);
      if (Number.isFinite(ts)) {
        const prev = lastUpdateByJobId.get(a.reference) || 0;
        if (ts > prev) lastUpdateByJobId.set(a.reference, ts);
      }
    }
  });
  const clock = (stamp) =>
    new Date(stamp).toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta" });
  const stale = !wallSync || now - wallSync > 120000;

  // Shift WIB info (Shift 1: 08:00-16:00 / 09:00-21:00)
  const jktHour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      hour12: false,
    }).format(nowDate),
  );
  const jktMin = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      minute: "2-digit",
    }).format(nowDate),
  );
  const isShift1 = jktHour >= 8 && jktHour < 16;
  const isShift2 = jktHour >= 16 && jktHour < 24;
  const shiftName = isShift1 ? "Shift 1" : isShift2 ? "Shift 2" : "Shift 3";
  const shiftRange = isShift1
    ? "08:00-16:00"
    : isShift2
      ? "16:00-00:00"
      : "00:00-08:00";
  const endHour = isShift1 ? 16 : isShift2 ? 24 : 8;
  const minsLeft = Math.max(0, (endHour - jktHour) * 60 - jktMin);
  const shiftLine = `${shiftName} · ${shiftRange} · berakhir dalam ${wallFmtDur(minsLeft * 60000)}`;
  const activeOpNames = [
    ...new Set(
      model.onMachine
        .map((j) => operator(j.operatorId)?.name)
        .filter(Boolean),
    ),
  ];
  const crewLine = activeOpNames.length
    ? `Bertugas: ${activeOpNames.slice(0, 4).join(", ")}`
    : "Bertugas: jadwal belum diatur";

  // Enriched overdue / attention flags per active job
  const SEVERITY = {
    late: 0,
    hold: 1,
    today: 2,
    qc: 3,
    stalled: 4,
    unassigned: 5,
  };
  const enrichedJobs = model.active.map((j) => {
    const o = order(j.orderId) || {};
    const l = line(j) || {};
    const m = machine(j.machineId);
    const dueIso = spkWallDate(o.deadline);
    const sisa = dueIso ? wallDaysBetween(today, dueIso) : null;
    const stKey = wallStageKey(j);
    const stLabel = WALL_STAGE_LABEL[stKey] || "Cetak";
    const isActivelyRunning = j.status === "running";
    const onHold = j.status === "paused" || j.onHold === true;
    const refTs = j.startedAt ? Date.parse(j.startedAt) : NaN;
    const quietMs = Number.isFinite(refTs) ? Math.max(0, now - refTs) : 0;
    const isStalled =
      isActivelyRunning &&
      Number.isFinite(refTs) &&
      Number(j.completedQty || 0) === 0 &&
      quietMs >= STALL_MS;
    const isQcRet = j.qc?.status === "returned" || Number(j.rejectQty || 0) > 0;
    const opName = operator(j.operatorId)?.name || "";
    const flags = [];
    if (dueIso && sisa !== null && sisa < 0) {
      flags.push({
        key: "late",
        tag: `TELAT ${Math.abs(sisa)}HR`,
        short: "terlambat",
        detail: `${stLabel} · tenggat ${wallFmtShortDate(dueIso)}`,
      });
    }
    if (onHold) {
      flags.push({
        key: "hold",
        tag: "Ditahan",
        short: "ditahan",
        detail:
          j.pausedReason || j.readiness?.label || "Menunggu kesiapan bahan",
      });
    }
    if (dueIso && sisa === 0) {
      flags.push({
        key: "today",
        tag: "Hari Ini",
        short: "jatuh tempo hari ini",
        detail: `${stLabel} · ${opName || "Belum ada operator"}`,
      });
    }
    if (isQcRet) {
      flags.push({
        key: "qc",
        tag: "Retur QC",
        short: "retur QC",
        detail: `Dikembalikan QC 1x · ${stLabel}`,
      });
    }
    if (isStalled) {
      flags.push({
        key: "stalled",
        tag: "Macet",
        short: "macet",
        detail: `Tak ada laporan progres ${wallFmtDur(quietMs)} · ${m?.name || l.machineRaw || "Mesin"}`,
      });
    }
    if (!j.operatorId) {
      flags.push({
        key: "unassigned",
        tag: "Tanpa PIC",
        short: "tanpa PIC",
        detail: `${stLabel} · menunggu operator`,
      });
    }
    return {
      j,
      o,
      l,
      m,
      spk: o.number || "SPK",
      customer: o.customer || "-",
      dueIso,
      sisa,
      stage: stKey,
      running: j.status === "running",
      onHold,
      qcReturn: isQcRet,
      stalled: isStalled,
      late: Boolean(dueIso && sisa !== null && sisa < 0),
      today: Boolean(dueIso && sisa === 0),
      flags,
      quietMs,
    };
  });

  // 1. KPI Tiles
  const lateJobs = enrichedJobs
    .filter((x) => x.late)
    .sort((a, b) => (a.sisa ?? 0) - (b.sisa ?? 0));
  const dueTodayJobs = enrichedJobs.filter((x) => x.today);
  const holdJobs = enrichedJobs.filter((x) => x.onHold);
  const qcReturnCount = enrichedJobs.filter((x) => x.qcReturn).length;
  const stalledCount = enrichedJobs.filter((x) => x.stalled).length;
  const runningCount = model.onMachine.length;
  const waitingCount = Math.max(0, model.active.length - runningCount);
  const totalGoodDone = model.finished.reduce(
    (a, j) => a + Number(j.completedQty || j.qty || 0),
    0,
  );
  const totalRejectDone = model.jobs.reduce(
    (a, j) => a + Number(j.rejectQty || 0),
    0,
  );
  const rejectText =
    totalGoodDone + totalRejectDone > 0 && totalRejectDone > 0
      ? (
          (totalRejectDone / (totalGoodDone + totalRejectDone)) *
          100
        )
          .toFixed(1)
          .replace(".", ",") + "%"
      : "-";
  const onTimeFinished = model.finished.filter((j) => {
    const o = order(j.orderId);
    const d = spkWallDate(o?.deadline);
    return !d || d >= today;
  }).length;

  const kpiList = [
    {
      label: "Terlambat",
      value: model.late.length,
      cls: model.late.length ? "k k-alarm" : "k k-ok",
      sub1: lateJobs.length
        ? `Terlama ${Math.abs(lateJobs[0].sisa)} hari`
        : model.late.length
          ? "Melewati tenggat"
          : "Aman",
      sub2: lateJobs.length
        ? lateJobs[0].spk
        : model.late[0]?.number || "Nihil",
    },
    {
      label: "Tenggat hari ini",
      value: model.due.length,
      cls: model.due.length ? "k k-warn" : "k",
      sub1: model.due.length
        ? `${dueTodayJobs.filter((x) => x.running).length} berjalan`
        : "Tak ada",
      sub2: model.due.length
        ? `${Math.max(0, dueTodayJobs.length - dueTodayJobs.filter((x) => x.running).length)} menunggu`
        : "jatuh tempo",
    },
    {
      label: "Ditahan",
      value: holdJobs.length || qcReturnCount,
      cls: holdJobs.length || qcReturnCount ? "k k-warn" : "k k-ok",
      sub1: `${qcReturnCount} retur QC`,
      sub2: `${stalledCount} macet`,
    },
    {
      label: "Di lini produksi",
      value: model.active.length,
      cls: "k",
      sub1: `${runningCount} berjalan`,
      sub2: `${waitingCount} menunggu`,
    },
    {
      label: "Selesai cetak / hari ini",
      value: model.doneJobs.length,
      cls: "k k-ok",
      sub1: `${model.finished.length} hari ini · Reject ${rejectText}`,
      sub2: `${model.doneJobs.filter((j) => isWallJobQcPassed(j)).length} lolos QC · ${onTimeFinished} tepat waktu`,
    },
  ];

  // 2. Stage Flow Cards (SETUP, CETAK, SELESAI CETAK, FINISHING, QC, PACKING, SUBKON)
  const doneWaitingQc = model.doneJobs.filter((j) => !isWallJobQcPassed(j));
  const donePassedQc = model.doneJobs.filter((j) => isWallJobQcPassed(j));
  const stageRaw = WALL_ALL_STAGES.map((st, idx) => {
    if (st === "DONE_PRINT") {
      return {
        st,
        name: WALL_STAGE_LABEL[st],
        total: model.doneJobs.length,
        run: donePassedQc.length,
        wait: doneWaitingQc.length,
        runLabel: `${doneWaitingQc.length} antre QC`,
        waitLabel: `${donePassedQc.length} lolos QC`,
        late: 0,
        chev: true,
        queue: false,
        doneHighlight: model.doneJobs.length > 0,
      };
    }
    if (st === "QC") {
      const inQcActive = enrichedJobs.filter((x) => x.stage === "QC");
      const totalQc = inQcActive.length + doneWaitingQc.length;
      const scannedQc =
        inQcActive.filter((x) => x.j.qc?.status === "scanned").length +
        doneWaitingQc.filter((j) => j.qc?.status === "scanned").length;
      const waitQc = Math.max(0, totalQc - scannedQc);
      return {
        st,
        name: WALL_STAGE_LABEL[st],
        total: totalQc,
        run: scannedQc,
        wait: waitQc,
        runLabel: `${scannedQc} diperiksa`,
        waitLabel: `${waitQc} antre QC`,
        late: inQcActive.filter((x) => x.late).length,
        chev: true,
        queue: false,
      };
    }
    if (st === "PACKING") {
      let localChkMap = {};
      try {
        localChkMap = JSON.parse(
          localStorage.getItem("wellen.spk.checker.local.v1") || "{}",
        );
      } catch {}
      const readyShip = donePassedQc.filter(
        (j) =>
          j.checker?.status === "ready" || localChkMap[j.id]?.status === "ready",
      ).length;
      const waitPack = Math.max(0, donePassedQc.length - readyShip);
      return {
        st,
        name: WALL_STAGE_LABEL[st],
        total: donePassedQc.length,
        run: readyShip,
        wait: waitPack,
        runLabel: `${readyShip} siap kirim`,
        waitLabel: `${waitPack} packing`,
        late: 0,
        chev: true,
        queue: false,
      };
    }
    const js = enrichedJobs.filter((x) => x.stage === st);
    const run = js.filter(
      (x) =>
        x.j.status === "running" ||
        (x.j.status === "scheduled" && Boolean(x.j.machineId)),
    ).length;
    const wait = Math.max(0, js.length - run);
    const lateCnt = js.filter((x) => x.late).length;
    return {
      st,
      name: WALL_STAGE_LABEL[st],
      total: js.length,
      run,
      wait,
      runLabel: `${run} berjalan`,
      waitLabel: `${wait} menunggu`,
      late: lateCnt,
      chev: idx < WALL_ALL_STAGES.length - 2,
      queue: false,
    };
  });
  const filledStages = stageRaw.filter(
    (x) => x.total > 0 && x.st !== "DONE_PRINT",
  );
  const meanStage = filledStages.length
    ? filledStages.reduce((a, b) => a + b.total, 0) / filledStages.length
    : 0;
  stageRaw.forEach((x) => {
    if (x.st !== "DONE_PRINT") {
      x.queue = x.total >= 3 && x.total >= 1.5 * meanStage;
    }
  });

  // 3. Live Rows ("Sedang di mesin & Selesai Cetak") & Attention Rows ("Perlu perhatian")
  const liveCandidates = customConfig.showDoneInLive !== false
    ? [...model.onMachine, ...model.doneJobs]
    : model.onMachine.slice();
  const jobLastTs = (j) =>
    Math.max(
      lastUpdateByJobId.get(j.id) || 0,
      Date.parse(j.updatedAt || j.completedAt || j.startedAt || "") || 0,
    );
  const liveList = liveCandidates
    .slice()
    .sort(
      (a, b) =>
        jobLastTs(b) - jobLastTs(a) ||
        Number(Boolean(b.urgent)) - Number(Boolean(a.urgent)) ||
        Number(b.status === "running") - Number(a.status === "running") ||
        (machine(a.machineId)?.name || "ZZZ").localeCompare(
          machine(b.machineId)?.name || "ZZZ",
        ) ||
        (order(a.orderId)?.number || "").localeCompare(
          order(b.orderId)?.number || "",
        ),
    )
    .map((j) => {
      const o = order(j.orderId) || {};
      const l = line(j) || {};
      const m = machine(j.machineId);
      const lineKey = resolveWallLineKey(j, m, l);
      const rawName = String(m?.name || l.machineRaw || "Tanpa mesin");
      const parts = rawName.split(/\s+-\s+/);
      const mMain = parts[0] || rawName;
      const mUnit = `${parts[1] || m?.branch || "-"} · ${lineKey}`;
      const isDone = j.status === "done";
      const refTime = isDone
        ? j.completedAt || j.updatedAt || j.startedAt || o.at
        : j.startedAt || j.start || o.at;
      const diffMs = refTime ? Math.max(0, now - new Date(refTime).getTime()) : 0;
      const elapsed = isDone
        ? "Selesai Cetak"
        : Number.isFinite(diffMs) && diffMs > 0
          ? wallFmtDur(diffMs)
          : "0m";
      const reportedQty = Number(
        j.actualPrintedQty ?? j.completedQty ?? (isDone ? j.qty : 0),
      );
      const hasOut = isDone || reportedQty > 0;
      const pctVal = isDone
        ? 100
        : hasOut && j.qty > 0
          ? Math.min(100, Math.round((reportedQty / j.qty) * 100))
          : null;
      const dueIso = spkWallDate(o.deadline);
      const sisa = dueIso ? wallDaysBetween(today, dueIso) : null;
      const chip = isDone
        ? isWallJobQcPassed(j)
          ? "Lolos QC"
          : "Selesai Cetak"
        : dueIso && sisa !== null && sisa < 0
          ? `TELAT ${Math.abs(sisa)}HR`
          : dueIso && sisa === 0
            ? "Hari Ini"
            : "";
      const chipCls = isDone
        ? "tag tag-done"
        : dueIso && sisa !== null && sisa < 0
          ? "tag tag-late"
          : "tag tag-today";
      return {
        id: j.id,
        machine: mMain,
        unit: mUnit,
        spk: o.number || "SPK",
        customer: o.customer || "-",
        item: l.name || "-",
        operator: operator(j.operatorId)?.name || "Belum ada operator",
        elapsed,
        pct: pctVal,
        qty: hasOut
          ? `${fmt(reportedQty)} / ${fmt(j.qty)} ${(l.unit || "PCS").toUpperCase()}`
          : "Belum dilapor",
        chip,
        chipCls,
      };
    });

  const attentionList = enrichedJobs
    .filter((x) => x.flags.length > 0)
    .sort(
      (a, b) =>
        SEVERITY[a.flags[0].key] - SEVERITY[b.flags[0].key] ||
        String(a.spk).localeCompare(String(b.spk)),
    );

  const slicePage = (arr, perPage) => {
    const pages = Math.max(1, Math.ceil(arr.length / perPage));
    const p = pageIdx % pages;
    return {
      rows: arr.slice(p * perPage, (p + 1) * perPage),
      pages,
      p,
      bodyCls: "p-rows " + (pages > 1 && pageIdx % 2 ? "pg-b" : "pg-a"),
      dots:
        pages > 1
          ? Array.from({ length: pages }, (_, i) =>
              "dot" + (i === p ? " on" : ""),
            )
          : [],
      pageText: paused
        ? "Dijeda" + (pages > 1 ? ` · ${p + 1} / ${pages}` : "")
        : pages > 1
          ? `${p + 1} / ${pages}`
          : "",
    };
  };

  const lvPage = slicePage(liveList, ROWS_PER_PAGE);
  const attPage = slicePage(
    attentionList,
    model.service.length ? ATT_ROWS_WITH_SERVICE : ROWS_PER_PAGE,
  );
  const svcShown =
    model.service.length > SERVICE_CELLS
      ? model.service.slice(0, SERVICE_CELLS - 1)
      : model.service;
  const serviceCells = svcShown
    .map((m) => ({
      id: m.id,
      name: [m.name, m.category || m.branch].filter(Boolean).join(" · "),
      group: "SERVIS",
      grpCls: "svc-grp svc-serv od-fixed od-nowrap",
    }))
    .concat(
      model.service.length > SERVICE_CELLS
        ? [
            {
              id: "__more",
              name: `+${model.service.length - svcShown.length} lainnya`,
              group: "",
              grpCls: "svc-grp od-fixed",
            },
          ]
        : [],
    );

  // 4. Bottom Ticker Events
  const actionLabels = {
    import: "Dirilis dari Rencana produksi",
    autoImport: "Auto-import SPK masuk",
    schedule: "Dijadwalkan ke mesin",
    bulkAssign: "Ditugaskan ke mesin & operator",
    start: "Siap → Berjalan",
    setJobMachine: "Proses cetak dimulai di mesin",
    progress: "Laporan progres cetak",
    recordPrintResult: "Hasil cetak dilaporkan operator",
    requestMachineTransfer: "Pengajuan pindah mesin ke Kepala Leader",
    decideMachineTransfer: "Keputusan pindah mesin oleh Kepala Leader",
    qcUpdate: "Inspeksi Quality Control diperbarui",
    checkerUpdate: "Packing selesai · Barang siap dikirim",
  };
  const scopedJobIds = new Set(model.jobs.map((j) => j.id));
  const scopedOrderIds = new Set(model.jobs.map((j) => j.orderId));
  const rawAudit = s.audit
    .filter(
      (a) =>
        a.action !== "syncMasters" &&
        (!plant ||
          scopedJobIds.has(a.reference) ||
          scopedOrderIds.has(a.reference)),
    )
    .slice(-TICKER_EVENTS)
    .reverse();
  const tickerBase = rawAudit.length
    ? rawAudit.map((a) => {
        const d = new Date(a.at);
        const isToday =
          d.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }) === today;
        const hm = d.toLocaleTimeString("en-GB", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
        });
        const when = isToday
          ? hm
          : `${d.getDate()} ${WALL_MONTHS[d.getMonth()]} ${hm}`;
        const jb = s.jobs.find((j) => j.id === a.reference);
        const ord = order(a.reference) || (jb && order(jb.orderId));
        const opObj = jb && operator(jb.operatorId);
        const parts = [
          ord?.number || "SPK",
          opObj ? `Operator · ${opObj.name}` : "Produksi",
          actionLabels[a.action] || a.action,
          a.detail || "",
        ].filter(Boolean);
        return { when, text: parts.join(" · ") };
      })
    : model.onMachine.slice(0, 6).map((j) => {
        const ord = order(j.orderId);
        const opObj = operator(j.operatorId);
        const m = machine(j.machineId);
        const refD = new Date(j.startedAt || j.start || now);
        const hm = refD.toLocaleTimeString("en-GB", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
        });
        return {
          when: `${refD.getDate()} ${WALL_MONTHS[refD.getMonth()]} ${hm}`,
          text: `${ord?.number || "SPK"} · Operator · ${opObj?.name || "-"} · ${m?.name || "Mesin"}: ${j.status === "running" ? "Siap → Berjalan" : "Terjadwal"}`,
        };
      });

  let tickerHalf = tickerBase.slice();
  const charSize = (arr) =>
    arr.reduce((acc, e) => acc + e.when.length + e.text.length + 3, 0);
  for (
    let g = 0;
    tickerBase.length && g < 8 && charSize(tickerHalf) < TICKER_MIN_CHARS;
    g++
  ) {
    tickerHalf = tickerHalf.concat(tickerBase);
  }
  const tickerDuration =
    Math.max(
      40,
      Math.round((charSize(tickerHalf) * TICKER_SECONDS_PER_CHAR) / 10) * 10,
    ) + "s";
  const tickerItems = tickerHalf.concat(tickerHalf);

  const usePct =
    model.available > 0 ? Math.round((model.busy / model.available) * 100) : 0;
  const pctOf = (n, tot) =>
    (tot > 0 ? Math.round((n / tot) * 1000) / 10 : 0) + "%";

  const plantGroups = [
    [{ value: "", label: "Semua plant", code: false }],
    [
      { value: "Daan Mogot", label: "Daan Mogot", code: false },
      { value: "DM 1", label: "DM01", code: true },
      { value: "DM 2", label: "DM02", code: true },
      { value: "DM 3", label: "DM03", code: true },
    ],
    [
      { value: "Pasar Minggu", label: "Pasar Minggu", code: false },
      { value: "PM01", label: "PM01", code: true },
      { value: "PM02", label: "PM02", code: true },
    ],
    [
      { value: "Cikokol", label: "Cikokol", code: false },
      { value: "TGR01", label: "TGR01", code: true },
    ],
  ];
  const basePlantLabel = !plant
    ? "Semua plant"
    : plant === "Daan Mogot"
      ? "Plant Daan Mogot"
      : plant === "DM 1"
        ? "Plant DM01 · Daan Mogot"
        : plant === "DM 2"
          ? "Plant DM02 · Daan Mogot"
          : plant === "DM 3"
            ? "Plant DM03 · Daan Mogot"
            : plant === "TGR01"
              ? "Plant TGR01 · Cikokol"
              : plant === "PM01" || plant === "PM02"
                ? `Plant ${plant} · Pasar Minggu` +
                  (model.machines.length ? "" : " · belum ada mesin")
                : `Plant ${plant}` +
                  (model.machines.length ? "" : " · belum ada mesin");
  const plantLabel =
    basePlantLabel +
    (activeLines.length ? ` · Lini ${activeLines.join(", ")}` : " · Semua Lini");

  return h(
    "div",
    {
      ref: boardRef,
      className:
        "mon " +
        (ctlVisible ? "on" : "idle") +
        (toolbarHidden ? " mon-ctl-hidden" : ""),
      "data-screen-label": "Production monitor",
      "aria-label": "Dashboard Wall Wellen",
      onMouseMove: wakeControls,
    },
    // Row 1: Top Header
    h(
      "header",
      { className: "m-top" },
      h(
        "div",
        { className: "m-brand" },
        h("img", {
          className: "m-mark",
          src: "/assets/wellen-wall-mark.svg",
          alt: "Wellen Print",
          width: 22,
          height: 40,
        }),
        h(
          "div",
          { className: "od-stat" },
          h(
            "div",
            { className: "od-row", style: { gap: "calc(0.6 * var(--u))" } },
            h("h1", { className: "m-title" }, "Lantai produksi"),
            h(
              "button",
              {
                type: "button",
                className: "m-cfg-btn",
                onClick: () => setSettingsOpen(true),
                title: "Kustomisasi Lini (Indoor, Outdoor, A3, dll.) & Tampilan",
              },
              "⚙ Kustom Lini",
            ),
          ),
          h("div", { className: "m-plant" }, mq(plantLabel)),
        ),
      ),
      h(
        "div",
        null,
        h("div", { className: "sh1" }, mq(shiftLine)),
        h("div", { className: "sh2" }, mq(crewLine)),
      ),
      h(
        "div",
        { className: "m-live " + (stale ? "live-stale" : "live-ok") },
        h(
          "div",
          { className: "lv1" },
          h("span", { className: "m-dot" }),
          h("span", null, stale ? "Data Usang" : "Langsung"),
        ),
        h(
          "div",
          { className: "lv2" },
          wallSync
            ? (stale ? "Terakhir diperbarui " : "Diperbarui ") + clock(wallSync)
            : "Diperbarui " + clock(now),
        ),
      ),
      h(
        "div",
        { className: "m-clock" },
        h("div", { className: "m-time" }, clock(now)),
        h(
          "div",
          { className: "od-stat" },
          h("div", { className: "m-date" }, WALL_DOWS[nowDate.getDay()]),
          h(
            "div",
            { className: "m-date" },
            `${nowDate.getDate()} ${WALL_MONTHS[nowDate.getMonth()]} ${nowDate.getFullYear()}`,
          ),
        ),
      ),
    ),

    // Row 2: 5 Main KPI Tiles
    customConfig.showKpis !== false
      ? h(
          "section",
          { className: "m-kpis", "aria-label": "Angka utama" },
          kpiList.map((k) =>
            h(
              "div",
              { key: k.label, className: k.cls },
              h("div", { className: "k-label od-truncate" }, k.label),
              h(
                "div",
                { className: "od-row k-body" },
                h("div", { className: "k-num od-fixed" }, String(k.value)),
                h(
                  "div",
                  { className: "od-stat od-fill k-subs" },
                  h("div", null, mq(k.sub1)),
                  h("div", null, mq(k.sub2)),
                ),
              ),
            ),
          ),
        )
      : h("div", null),

    // Row 3: 7 Pipeline Flow Stages (including SELESAI CETAK) + Machine Summary
    customConfig.showStages !== false
      ? h(
          "section",
          { className: "m-flow", "aria-label": "Alur lini" },
          stageRaw.map((st) =>
            h(
              "div",
              {
                key: st.st,
                className:
                  "s" +
                  (st.chev ? " s-chev" : "") +
                  (st.queue ? " s-queue" : "") +
                  (st.doneHighlight ? " s-done-active" : ""),
              },
              h(
                "div",
                { className: "od-row s-head" },
                h("div", { className: "s-name od-fill od-truncate" }, st.name),
                st.late > 0 &&
                  h(
                    "span",
                    { className: "tag tag-late od-fixed" },
                    `${st.late} telat`,
                  ),
              ),
              h(
                "div",
                { className: "od-row s-main" },
                h("div", { className: "s-num od-fixed" }, String(st.total)),
                h(
                  "div",
                  { className: "od-stat od-fill s-subs" },
                  h("div", null, mq(st.runLabel || `${st.run} berjalan`)),
                  h("div", null, mq(st.waitLabel || `${st.wait} menunggu`)),
                ),
              ),
              h(
                "div",
                { className: "s-flag" },
                mq(
                  st.doneHighlight
                    ? "Siap ke QC / Packing"
                    : st.queue
                      ? "Antrean menumpuk"
                      : "",
                ),
              ),
              h(
                "div",
                { className: "s-bar" },
                h("div", {
                  className: "s-bar-run",
                  style: { width: pctOf(st.run, st.total) },
                }),
                h("div", {
                  className: "s-bar-wait",
                  style: { width: pctOf(st.wait, st.total) },
                }),
              ),
            ),
          ),
          h(
            "div",
            { className: "s" },
            h(
              "div",
              { className: "od-row s-head" },
              h("div", { className: "s-name od-fill od-truncate" }, "Mesin"),
              h(
                "div",
                { className: "s-meta od-fixed od-nowrap" },
                `${model.available} aktif`,
              ),
            ),
            h(
              "div",
              { className: "mc-grid" },
              h(
                "div",
                { className: "od-stat" },
                h("div", { className: "mc-num c-run" }, String(model.busy)),
                h("div", { className: "mc-cap" }, "Berjalan"),
              ),
              h(
                "div",
                { className: "od-stat" },
                h("div", { className: "mc-num" }, String(model.idle)),
                h("div", { className: "mc-cap" }, "Diam"),
              ),
              h(
                "div",
                { className: "od-stat" },
                h(
                  "div",
                  { className: "mc-num c-warn" },
                  String(model.service.length),
                ),
                h("div", { className: "mc-cap" }, "Servis"),
              ),
            ),
            h(
              "div",
              { className: "s-flag", style: { color: "var(--m-text2)" } },
              mq(`${usePct}% mesin aktif berjalan`),
            ),
            h(
              "div",
              { className: "s-bar" },
              h("div", {
                className: "s-bar-run",
                style: { width: `${usePct}%` },
              }),
            ),
          ),
        )
      : h("div", null),

    // Row 4: Two Lists ("Sedang di mesin & Selesai Cetak" & "Perlu perhatian")
    h(
      "div",
      {
        className: "m-lists",
        style:
          customConfig.showLiveList === false ||
          customConfig.showAttention === false
            ? { gridTemplateColumns: "1fr" }
            : undefined,
      },
      // Left: Sedang di mesin & Selesai Cetak
      customConfig.showLiveList !== false &&
        h(
          "section",
          { className: "m-panel", "aria-label": "Sedang di mesin" },
          h(
            "div",
            { className: "od-row p-head" },
            h(
              "div",
              { className: "p-title od-fill" },
              customConfig.showDoneInLive !== false
                ? "Sedang di mesin & Selesai cetak"
                : "Sedang di mesin",
            ),
            h(
              "div",
              { className: "p-count od-fixed od-nowrap" },
              `${model.onMachine.length} berjalan · ${model.doneJobs.length} selesai cetak`,
            ),
            h(
              "div",
              { className: "p-pager od-fixed" },
              lvPage.dots.map((cls, idx) =>
                h("span", { key: idx, className: cls }),
              ),
              h("span", { className: "p-pg" }, lvPage.pageText),
            ),
          ),
          h(
            "div",
            { className: "p-body" },
            liveList.length === 0
              ? h(
                  "div",
                  { className: "p-empty" },
                  h(
                    "div",
                    { className: "p-empty-t" },
                    "Tidak ada mesin berjalan di lini ini",
                  ),
                  h(
                    "div",
                    { className: "p-empty-s" },
                    "Jadwalkan atau mulai pekerjaan dari Production Plan / Operator.",
                  ),
                )
              : h(
                  "div",
                  { className: lvPage.bodyCls },
                  lvPage.rows.map((r, i) =>
                    h(
                      "div",
                      { key: r.id, className: "lr", style: { "--i": i } },
                      h(
                        "div",
                        { className: "od-stat" },
                        h("div", { className: "r1" }, mq(r.machine)),
                        h("div", { className: "r2" }, mq(r.unit)),
                      ),
                      h(
                        "div",
                        { className: "od-stat" },
                        h("div", { className: "r1 mono" }, mq(r.spk)),
                        h(
                          "div",
                          { className: "od-row r2" },
                          r.chip &&
                            h(
                              "span",
                              { className: r.chipCls + " od-fixed" },
                              r.chip,
                            ),
                          h(
                            "span",
                            { className: "od-fill" },
                            mq(`${r.customer} · ${r.item}`),
                          ),
                        ),
                      ),
                      h(
                        "div",
                        { className: "od-stat" },
                        h("div", { className: "r1" }, mq(r.operator)),
                        h("div", { className: "r2 mono" }, r.elapsed),
                      ),
                      h(
                        "div",
                        { className: "od-stat" },
                        h(
                          "div",
                          { className: "od-row r1" },
                          h(
                            "span",
                            { className: "mono od-fixed" },
                            r.pct === null ? "-" : `${r.pct}%`,
                          ),
                          h(
                            "span",
                            { className: "od-fill r-qty" },
                            mq(r.qty),
                          ),
                        ),
                        h(
                          "div",
                          { className: "pbar" },
                          h("div", {
                            className: "pbar-fill",
                            style: {
                              width: `${r.pct || 0}%`,
                              background:
                                r.pct === 100
                                  ? "var(--m-ok)"
                                  : "var(--m-run)",
                            },
                          }),
                        ),
                      ),
                    ),
                  ),
                ),
          ),
        ),

      // Right: Perlu perhatian + Mesin mati / servis
      customConfig.showAttention !== false &&
        h(
          "section",
          { className: "m-panel", "aria-label": "Perlu perhatian" },
          h(
            "div",
            { className: "od-row p-head" },
            h("div", { className: "p-title od-fill" }, "Perlu perhatian"),
            h(
              "div",
              { className: "p-count od-fixed od-nowrap" },
              `${attentionList.length} perlu ditindak`,
            ),
            h(
              "div",
              { className: "p-pager od-fixed" },
              attPage.dots.map((cls, idx) =>
                h("span", { key: idx, className: cls }),
              ),
              h("span", { className: "p-pg" }, attPage.pageText),
            ),
          ),
          h(
            "div",
            {
              className:
                "p-body" + (serviceCells.length > 0 ? " p-split" : ""),
            },
            h(
              "div",
              { className: "p-jobs" },
              attentionList.length === 0
                ? h(
                    "div",
                    {
                      className:
                        "p-empty" + (serviceCells.length > 0 ? " tight" : ""),
                    },
                    h("div", { className: "p-empty-t" }, "Semua aman"),
                    h(
                      "div",
                      { className: "p-empty-s" },
                      "Tidak ada SPK terlambat, retur QC, atau macet.",
                    ),
                  )
                : h(
                    "div",
                    { className: attPage.bodyCls },
                    attPage.rows.map((item, i) => {
                      const top = item.flags[0];
                      const rest = item.flags.slice(1).map((f) => f.short);
                      const detailText =
                        top.detail +
                        (rest.length ? ` · juga ${rest.join(", ")}` : "");
                      return h(
                        "div",
                        {
                          key: item.j.id,
                          className: "ar",
                          style: { "--i": i },
                        },
                        h(
                          "div",
                          null,
                          h(
                            "span",
                            { className: `tag tag-${top.key}` },
                            top.tag,
                          ),
                        ),
                        h(
                          "div",
                          { className: "od-stat" },
                          h(
                            "div",
                            { className: "od-row r1" },
                            h("span", { className: "mono od-fixed" }, item.spk),
                            h("span", { className: "od-fill" }, mq(item.customer)),
                          ),
                          h("div", { className: "r2" }, mq(detailText)),
                        ),
                      );
                    }),
                  ),
            ),
            serviceCells.length > 0 &&
              h(
                "div",
                { className: "p-svc" },
                h(
                  "div",
                  { className: "od-row svc-head" },
                  h(
                    "div",
                    { className: "svc-title od-fill" },
                    "Mesin mati / servis",
                  ),
                  h(
                    "div",
                    { className: "svc-count od-fixed" },
                    String(model.service.length),
                  ),
                ),
                h(
                  "div",
                  { className: "svc-grid" },
                  serviceCells.map((sc) =>
                    h(
                      "div",
                      { key: sc.id, className: "od-row svc-cell" },
                      h("span", { className: "svc-name od-fill" }, mq(sc.name)),
                      h("span", { className: sc.grpCls }, sc.group),
                    ),
                  ),
                ),
              ),
          ),
        ),
    ),

    // Row 5: Bottom Ticker
    customConfig.showTicker !== false
      ? h(
          "footer",
          { className: "od-row m-ticker", "aria-label": "Aktivitas terbaru" },
          h(
            "div",
            { className: "tk-label od-fixed" },
            h("span", { className: "m-dot" }),
            h("span", null, "Terbaru"),
          ),
          h(
            "div",
            { className: "tk-view od-fill" },
            tickerItems.length === 0
              ? h(
                  "span",
                  { className: "tk-empty" },
                  "Belum ada aktivitas produksi tercatat.",
                )
              : h(
                  "div",
                  {
                    className: "tk-track",
                    style: { animationDuration: tickerDuration },
                  },
                  tickerItems.map((it, idx) =>
                    h(
                      "span",
                      { key: idx, className: "tk-item" },
                      h("span", { className: "tk-when" }, it.when),
                      h("span", null, it.text),
                    ),
                  ),
                ),
          ),
        )
      : h("div", null),

    // Docked Top Toolbar (.m-ctl) or Compact Floating Unhide Tab (.mon-unhide-tab)
    toolbarHidden
      ? h(
          "button",
          {
            type: "button",
            className: "mon-unhide-tab",
            onClick: toggleToolbarHidden,
            title: "Tampilkan toolbar atas",
            "aria-label": "Tampilkan toolbar atas",
          },
          h(
            "svg",
            {
              width: 14,
              height: 14,
              viewBox: "0 0 20 20",
              fill: "none",
              stroke: "currentColor",
              strokeWidth: "2.2",
              strokeLinecap: "round",
              strokeLinejoin: "round",
              "aria-hidden": "true",
            },
            h("path", { d: "M5 7.5L10 12.5L15 7.5" }),
          ),
        )
      : h(
          "div",
          {
            className: "m-ctl" + (ctlVisible ? " on" : ""),
            role: "toolbar",
            "aria-label": "Kontrol papan",
          },
      h(
        "div",
        {
          className: "ctl-plants",
          role: "group",
          "aria-label": "Plant & Lini produksi",
        },
        plantGroups.map((grp, gIdx) =>
          h(
            "div",
            { key: "pg-" + gIdx, className: "ctl-grp" },
            grp.map((p) => {
              const active = plant === p.value;
              return h(
                "button",
                {
                  key: p.label,
                  type: "button",
                  className:
                    "cb" +
                    (p.code ? " cb-code" : "") +
                    (active ? " cb-on" : ""),
                  "aria-pressed": active,
                  onClick: () => setPlant(p.value),
                },
                p.label,
              );
            }),
          ),
        ),
        h(
          "div",
          { className: "ctl-grp", "aria-label": "Filter Lini" },
          h(
            "button",
            {
              type: "button",
              className: "cb" + (activeLines.length === 0 ? " cb-on" : ""),
              onClick: () => toggleLineFilter(""),
            },
            "Semua Lini",
          ),
          WALL_LINE_OPTIONS.map((ln) => {
            const on = activeLines.includes(ln.id);
            return h(
              "button",
              {
                key: ln.id,
                type: "button",
                className: "cb" + (on ? " cb-on" : ""),
                onClick: () => toggleLineFilter(ln.id),
              },
              ln.label,
            );
          }),
        ),
      ),
      h(
        "button",
        {
          type: "button",
          className: "cb",
          onClick: () => setSettingsOpen(true),
        },
        "⚙ Kustom",
      ),
      h(
        "button",
        {
          type: "button",
          className: "cb",
          onClick: () => setPaused((p) => !p),
        },
        paused ? "Lanjutkan" : "Jeda",
      ),
      h(
        "button",
        { type: "button", className: "cb", onClick: toggleFull },
        "Layar penuh",
      ),
      h(
        "button",
        {
          type: "button",
          className: "cb",
          onClick: async () => {
            if (fullscreenDoc.fullscreenElement) {
              await fullscreenDoc.exitFullscreen().catch(() => {});
            }
            nav("pool");
          },
        },
        "Keluar",
      ),
      h(
        "button",
        {
          type: "button",
          className: "cb cb-hide-ctl",
          onClick: toggleToolbarHidden,
          title: "Sembunyikan toolbar atas",
          "aria-label": "Sembunyikan toolbar atas",
        },
        h(
          "svg",
          {
            width: 14,
            height: 14,
            viewBox: "0 0 20 20",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: "2.2",
            strokeLinecap: "round",
            strokeLinejoin: "round",
            "aria-hidden": "true",
          },
          h("path", { d: "M5 12.5L10 7.5L15 12.5" }),
        ),
      ),
    ),

    // Custom Settings Modal (.mon-settings-backdrop)
    settingsOpen &&
      h(
        "div",
        {
          className: "mon-settings-backdrop",
          onClick: () => setSettingsOpen(false),
        },
        h(
          "div",
          {
            className: "mon-settings-dialog",
            onClick: (e) => e.stopPropagation(),
          },
          h(
            "div",
            { className: "mon-settings-head" },
            h("h2", null, "Pengaturan Custom Lini & Tampilan Dashboard Wall"),
            h(
              "button",
              {
                type: "button",
                className: "cb",
                onClick: () => setSettingsOpen(false),
              },
              "Selesai",
            ),
          ),
          h(
            "div",
            { className: "mon-settings-sec" },
            h(
              "div",
              { className: "mon-settings-label" },
              "1. Filter Lini Produksi (Bisa Pilih Satu atau Kombinasi Lini)",
            ),
            h(
              "div",
              { className: "mon-chip-grid" },
              h(
                "button",
                {
                  type: "button",
                  className: "cb" + (activeLines.length === 0 ? " cb-on" : ""),
                  onClick: () => toggleLineFilter(""),
                },
                "Semua Lini",
              ),
              WALL_LINE_OPTIONS.map((ln) => {
                const on = activeLines.includes(ln.id);
                return h(
                  "button",
                  {
                    key: ln.id,
                    type: "button",
                    className: "cb" + (on ? " cb-on" : ""),
                    onClick: () => toggleLineFilter(ln.id),
                  },
                  "Lini " + ln.label,
                );
              }),
            ),
          ),
          h(
            "div",
            { className: "mon-settings-sec" },
            h(
              "div",
              { className: "mon-settings-label" },
              "2. Filter Plant / Cabang",
            ),
            h(
              "div",
              { className: "mon-chip-grid" },
              plantGroups.flat().map((p) => {
                const active = plant === p.value;
                return h(
                  "button",
                  {
                    key: p.label,
                    type: "button",
                    className: "cb" + (active ? " cb-on" : ""),
                    onClick: () => setPlant(p.value),
                  },
                  p.label,
                );
              }),
            ),
          ),
          h(
            "div",
            { className: "mon-settings-sec" },
            h(
              "div",
              { className: "mon-settings-label" },
              "3. Komponen & Bagian yang Ditampilkan di Layar",
            ),
            h(
              "div",
              { className: "mon-check-grid" },
              [
                ["showKpis", "5 Kartu Angka Utama (KPI)"],
                ["showStages", "Alur Tahap Lini (termasuk Selesai Cetak)"],
                ["showLiveList", "Panel Sedang di Mesin & Operator"],
                ["showDoneInLive", "Tampilkan Selesai Cetak di Daftar Mesin"],
                ["showAttention", "Panel Perlu Perhatian & Mesin Servis"],
                ["showTicker", "Ticker Aktivitas Terbaru (Bawah)"],
              ].map(([key, label]) =>
                h(
                  "label",
                  { key, className: "mon-check-item" },
                  h("input", {
                    type: "checkbox",
                    checked: customConfig[key] !== false,
                    onChange: (e) =>
                      updateCustomConfig({ [key]: e.target.checked }),
                  }),
                  h("span", null, label),
                ),
              ),
            ),
          ),
          h(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                paddingTop: 12,
                borderTop: "1px solid #344054",
              },
            },
            h(
              "button",
              {
                type: "button",
                className: "cb",
                onClick: () => {
                  setPlant("");
                  updateCustomConfig({
                    lines: [],
                    showKpis: true,
                    showStages: true,
                    showLiveList: true,
                    showDoneInLive: true,
                    showAttention: true,
                    showTicker: true,
                  });
                },
              },
              "Reset ke Default",
            ),
            h(
              "button",
              {
                type: "button",
                className: "cb cb-on",
                onClick: () => setSettingsOpen(false),
              },
              "Simpan & Tutup",
            ),
          ),
        ),
      ),
  );
}

window.SPKLocalPages.wall = (ctx) => h(SPKWall, { ctx });
