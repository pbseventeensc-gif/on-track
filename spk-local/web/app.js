/* Wellen SPK local workspace. React 18; no production services. */
"use strict";
const EMBEDDED = new URLSearchParams(location.search).get("embedded") === "1";
if (EMBEDDED) {
  document.documentElement.classList.add("embedded");
  document.addEventListener(
    "pointerdown",
    () => {
      if (window.parent && window.parent !== window) {
        try {
          window.parent.postMessage({ type: "spk:iframePointerDown" }, location.origin);
        } catch (_) {}
      }
    },
    true,
  );
}
const h = React.createElement,
  { useState, useEffect, useRef } = React;
const labels = {
  import: "SPK Import",
  pool: "PPIC",
  view: "Production View",
  "op-by-id": "Tugas Operator (By ID)",
  "op-branch": "Operator · Branch & Mesin",
  "op-a3": "Operator · Divisi A3",
  "op-indoor": "Operator · Divisi Indoor",
  "op-outdoor": "Operator · Divisi Outdoor",
  qc: "Quality Control (QC)",
  checker: "Checker",
  products: "SKU Barang Jadi",
  schedule: "Production Scheduling",
  warehouse: "Stok Bahan",
  inbound: "Inbound",
  outbound: "Outbound",
  opname: "Stok Opname",
  realtime: "Stok Realtime",
  purchasing: "Kekurangan Bahan",
  "purchasing-orders": "Purchase Orders",
  "purchasing-suppliers": "Master Supplier",
  wall: "Dashboard Wall",
  analytics: "Report Dashboard",
  report: "Laporan SPK (Bahan & Tinta)",
  history: "Riwayat Proses",
};
const statusName = {
  queue: "Antre",
  scheduled: "Terjadwal",
  running: "Dikerjakan",
  paused: "Dijeda",
  done: "Selesai Cetak",
  cancelled: "Dibatalkan",
  draft: "Draft",
  ordered: "Dipesan",
  partial: "Diterima sebagian",
  received: "Diterima",
};
const money = (n) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
const fmt = (n) =>
  new Intl.NumberFormat("id-ID", { maximumFractionDigits: 4 }).format(n ?? 0);
const time = (s) =>
  s
    ? new Date(s).toLocaleString("id-ID", {
        timeZone: "Asia/Jakarta",
        dateStyle: "short",
        timeStyle: "short",
      })
    : "Belum dijadwalkan";
const localDate = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
function formatSyncRelative(iso) {
  if (!iso) return { text: "Belum ada", tone: "unmapped" };
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return { text: "Baru saja", tone: "ready" };
  const min = Math.floor(ms / 60000);
  if (min < 1) return { text: "Baru saja", tone: "ready" };
  if (min <= 15) return { text: `${min} mnt lalu`, tone: "ready" };
  if (min <= 60) return { text: `${min} mnt lalu`, tone: "paused" };
  const hr = Math.floor(min / 60);
  if (hr < 24) return { text: `${hr} jam lalu`, tone: "unmapped" };
  const day = Math.floor(hr / 24);
  return { text: `${day} hr lalu`, tone: "unmapped" };
}
function formatSyncTitle(syncStatus) {
  if (!syncStatus || !syncStatus.last_sync_at) {
    return "Belum ada koneksi dari Watcher Windows.";
  }
  const spk = syncStatus.spk?.last_sync_at ? time(syncStatus.spk.last_sync_at) : "—";
  const sj = syncStatus.sj?.last_sync_at ? time(syncStatus.sj.last_sync_at) : "—";
  return `Sync terakhir: ${time(syncStatus.last_sync_at)}\nSPK: ${spk}\nSJ: ${sj}`;
}
function SPKSaveButton({
  label = "Simpan",
  doneLabel = "Tersimpan!",
  onSave,
  onClick,
  disabled,
}) {
  const saveHandler = onSave || onClick;
  const [phase, setPhase] = useState("idle"); // idle | processing | validating | done
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  async function handleClick() {
    if (disabled || phase !== "idle") return;
    setPhase("processing");
    const tVal = setTimeout(() => {
      if (mountedRef.current)
        setPhase((p) => (p === "processing" ? "validating" : p));
    }, 220);
    try {
      await new Promise((r) => setTimeout(r, 240));
      const res = saveHandler ? await saveHandler() : false;
      clearTimeout(tVal);
      if (!mountedRef.current) return;
      if (res !== false) {
        setPhase("validating");
        await new Promise((r) => setTimeout(r, 140));
        if (!mountedRef.current) return;
        setPhase("done");
        setTimeout(() => {
          if (mountedRef.current) setPhase("idle");
        }, 900);
      } else {
        setPhase("idle");
      }
    } catch {
      clearTimeout(tVal);
      if (mountedRef.current) setPhase("idle");
    }
  }
  const isBusy = phase === "processing" || phase === "validating";
  const text =
    phase === "processing"
      ? "Processing…"
      : phase === "validating"
        ? "Validating…"
        : phase === "done"
          ? doneLabel
          : label;
  return h(
    "button",
    {
      type: "button",
      className:
        "wp-save-btn phase-" +
        phase +
        (isBusy ? " is-busy" : "") +
        (phase === "done" ? " is-done" : ""),
      disabled: disabled || phase !== "idle",
      onClick: handleClick,
    },
    h("span", { className: "wp-save-fill", "aria-hidden": true }),
    h(
      "span",
      { className: "wp-save-content" },
      isBusy &&
        h(
          "svg",
          { className: "wp-save-arc", viewBox: "0 0 20 20" },
          h("circle", { cx: 10, cy: 10, r: 7.5 }),
        ),
      phase === "done" &&
        h(
          "svg",
          { className: "wp-success-check", viewBox: "0 0 20 20" },
          h("path", { d: "M4.5 10.5L8.3 14.3L15.8 6.5" }),
        ),
      h("span", null, text),
    ),
  );
}
window.SPKSaveButton = SPKSaveButton;

window.SPKWasteHelper = {
  REASON_CODES: [
    { id: "REJECT_PRINT", name: "REJECT_PRINT — Salah cetak / warna / banding / head strike" },
    { id: "REJECT_FINISHING", name: "REJECT_FINISHING — Sobek / salah potong / laminasi" },
    { id: "REJECT_FILE", name: "REJECT_FILE — Salah ukuran / desain dari pra-cetak" },
    { id: "WASTE_LEBAR", name: "WASTE_LEBAR — Roll pas habis, pakai roll lebih lebar" },
    { id: "AMBIL_1_ROLL", name: "AMBIL_1_ROLL — Keluar 1 roll utuh (sisa akan diretur)" },
    { id: "LAINNYA", name: "LAINNYA — Alasan khusus (tulis di referensi)" },
  ],
  reasonLabel(code) {
    const found = this.REASON_CODES.find((r) => r.id === code);
    return found ? found.name : code || "—";
  },
  matchRule(mat, rules) {
    const list = Array.isArray(rules) && rules.length ? rules : [];
    if (!list.length) return { id: "roll", name: "Roll Media", warnPct: 10, alertPct: 20 };
    const name = String(mat?.name || "").toLowerCase();
    const unit = String(mat?.unit || "").toLowerCase();
    // 1. Custom keyword rules first (so admin-added rules take priority!)
    const custom = list.filter((r) => !r.locked && r.keywords);
    for (const r of custom) {
      const kws = String(r.keywords)
        .split(/[,;]+/)
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
      if (kws.some((k) => name.includes(k) || unit === k)) return r;
    }
    // 2. Built-in matchType / unit / rollAreaM2
    if (mat?.rollAreaM2 > 0 || unit === "roll") {
      const r = list.find((x) => x.matchType === "roll" || x.id === "roll");
      if (r) return r;
    }
    if (unit === "pcs" || unit === "unit") {
      const r = list.find((x) => x.matchType === "unit" || x.id === "unit");
      if (r) return r;
    }
    // 3. Keyword fallback on all rules
    for (const r of list) {
      const kws = String(r.keywords || "")
        .split(/[,;]+/)
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
      if (kws.some((k) => name.includes(k))) return r;
    }
    return list.find((x) => x.matchType === "sheet" || x.id === "sheet") || list[0];
  },
  evalStatus(wastePct, rule) {
    const warn = Number(rule?.warnPct) || 0;
    const alert = Number(rule?.alertPct) || warn;
    if (wastePct > alert + 1e-6) return { level: "alert", label: "Tidak Wajar", badge: "short" };
    if (wastePct > warn + 1e-6) return { level: "warn", label: "Waspada", badge: "unknown" };
    return { level: "ok", label: "Normal", badge: "ready" };
  },
  isSuperAdmin() {
    try {
      const role =
        window.parent?.WtrackProduction?.getViewRole?.() ||
        localStorage.getItem("wtrack_local_view_role") ||
        "super_admin";
      return role === "super_admin";
    } catch {
      return true;
    }
  },
};
const DP_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DP_DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
function formatDpDisplay(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || "").trim());
  if (!m) return "";
  const mo = DP_MONTHS[Number(m[2]) - 1] || m[2];
  return `${mo} ${Number(m[3])}, ${m[1]}`;
}
function WtrackDatePicker({ value, onChange, placeholder, style, disabled, ...rest }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const popRef = useRef(null);
  const [popPos, setPopPos] = useState(null);
  const todayStr = localDate();
  const parseYmd = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "").trim());
    return m ? { y: Number(m[1]), m: Number(m[2]) - 1, d: Number(m[3]) } : null;
  };
  const init = parseYmd(value) || parseYmd(todayStr) || { y: 2026, m: 10, d: 24 };
  const [viewYear, setViewYear] = useState(init.y);
  const [viewMonth, setViewMonth] = useState(init.m);

  useEffect(() => {
    const p = parseYmd(value);
    if (p) {
      setViewYear(p.y);
      setViewMonth(p.m);
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const updatePos = () => {
      if (!wrapRef.current) return;
      const rect = wrapRef.current.getBoundingClientRect();
      const popW = 296;
      const popH = 336;
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - popW - 8));
      const below = rect.bottom + 8;
      const above = rect.top - 8 - popH;
      const top =
        below + popH <= window.innerHeight - 8
          ? below
          : above >= 8
            ? above
            : Math.max(8, window.innerHeight - popH - 8);
      setPopPos({ top: Math.round(top), left: Math.round(left) });
    };
    updatePos();
    const onDown = (e) => {
      if (wrapRef.current && wrapRef.current.contains(e.target)) return;
      if (popRef.current && popRef.current.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", updatePos);
    window.addEventListener("scroll", updatePos, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updatePos);
      window.removeEventListener("scroll", updatePos, true);
    };
  }, [open]);

  const shiftMonth = (delta) => {
    const dt = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
  };

  const cells = [];
  if (open) {
    const first = new Date(viewYear, viewMonth, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
    const toYmd = (y, mIdx, d) => {
      const dt = new Date(y, mIdx, d);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    };
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      cells.push({ ymd: toYmd(viewYear, viewMonth - 1, d), day: d, outside: true });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ ymd: toYmd(viewYear, viewMonth, d), day: d, outside: false });
    }
    let nextDay = 1;
    while (cells.length % 7 !== 0) {
      cells.push({ ymd: toYmd(viewYear, viewMonth + 1, nextDay), day: nextDay, outside: true });
      nextDay++;
    }
  }

  const label = formatDpDisplay(value);
  const calIcon = h(
    "svg",
    { className: "wt-dp-cal-ico", viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" },
    h("rect", { x: 3, y: 4.5, width: 14, height: 12.5, rx: 2.2 }),
    h("path", { d: "M6.5 2.5v3M13.5 2.5v3M3 8.5h14" }),
  );
  const chevrons = h(
    "svg",
    { className: "wt-dp-chev", viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" },
    h("path", { d: "M5 6.2 8 3.5l3 2.7M5 9.8 8 12.5l3-2.7" }),
  );

  const popNode =
    open && popPos
      ? h(
          "div",
          {
            ref: popRef,
            className: "wt-dp-pop",
            style: {
              position: "fixed",
              top: `${popPos.top}px`,
              left: `${popPos.left}px`,
              right: "auto",
              zIndex: 9999,
            },
          },
          h(
            "div",
            { className: "wt-dp-head" },
            h(
              "button",
              {
                type: "button",
                className: "wt-dp-nav",
                "aria-label": "Bulan sebelumnya",
                onClick: () => shiftMonth(-1),
              },
              h("svg", { width: 14, height: 14, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" }, h("path", { d: "M10 3.5 5.5 8 10 12.5" })),
            ),
            h("div", { className: "wt-dp-title" }, `${DP_MONTHS[viewMonth]} ${viewYear}`),
            h(
              "button",
              {
                type: "button",
                className: "wt-dp-nav",
                "aria-label": "Bulan berikutnya",
                onClick: () => shiftMonth(1),
              },
              h("svg", { width: 14, height: 14, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" }, h("path", { d: "M6 3.5 10.5 8 6 12.5" })),
            ),
          ),
          h(
            "div",
            { className: "wt-dp-dow" },
            DP_DOW.map((d) => h("span", { key: d }, d)),
          ),
          h(
            "div",
            { className: "wt-dp-grid" },
            cells.map((c) => {
              const isSel = Boolean(value) && c.ymd === value;
              const isToday = c.ymd === todayStr;
              return h(
                "button",
                {
                  key: c.ymd,
                  type: "button",
                  className:
                    "wt-dp-day" +
                    (c.outside ? " is-outside" : "") +
                    (isToday ? " is-today" : "") +
                    (isSel ? " is-selected" : ""),
                  onClick: () => {
                    onChange(isSel ? "" : c.ymd);
                    setOpen(false);
                  },
                },
                c.day,
              );
            }),
          ),
        )
      : null;

  return h(
    "div",
    { ref: wrapRef, className: "wt-dp-wrap", style },
    h(
      "button",
      {
        type: "button",
        disabled,
        className: "wt-dp-trigger" + (open ? " is-open" : "") + (!label ? " is-empty" : ""),
        "aria-label": rest["aria-label"] || "Pilih Tanggal",
        "aria-expanded": open,
        onClick: () => !disabled && setOpen((v) => !v),
      },
      calIcon,
      h("span", { className: "wt-dp-text" }, label || placeholder || "Pilih Tanggal"),
      chevrons,
    ),
    popNode &&
      (typeof ReactDOM !== "undefined" && typeof ReactDOM.createPortal === "function"
        ? ReactDOM.createPortal(popNode, document.body)
        : popNode),
  );
}
function WtrackSearchInput({ value, onChange, placeholder = "Cari…", className = "", style, ...rest }) {
  const inputRef = useRef(null);
  const val = value ?? "";
  return h(
    "span",
    {
      className: `wt-search-wrap${val ? " has-val" : ""}${className ? " " + className : ""}`,
      style,
    },
    h(
      "svg",
      {
        className: "wt-search-ic",
        width: 14,
        height: 14,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true",
      },
      h("circle", { cx: 11, cy: 11, r: 7 }),
      h("line", { x1: 20, y1: 20, x2: 16.65, y2: 16.65 }),
    ),
    h("input", {
      ref: inputRef,
      type: "text",
      className: "wt-search-in",
      value: val,
      placeholder,
      onChange: (e) => onChange(e.target.value),
      ...rest,
    }),
    val &&
      h(
        "button",
        {
          type: "button",
          className: "wt-search-clr",
          "aria-label": "Hapus pencarian",
          onClick: () => {
            onChange("");
            if (inputRef.current) inputRef.current.focus();
          },
        },
        h(
          "svg",
          {
            width: 12,
            height: 12,
            viewBox: "0 0 24 24",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: 2.2,
            strokeLinecap: "round",
            strokeLinejoin: "round",
          },
          h("line", { x1: 18, y1: 6, x2: 6, y2: 18 }),
          h("line", { x1: 6, y1: 6, x2: 18, y2: 18 }),
        ),
      ),
  );
}
const input = (value, onChange, type = "text", extra = {}) =>
  type === "date"
    ? h(WtrackDatePicker, { value: value ?? "", onChange, ...extra })
    : type === "search"
      ? h(WtrackSearchInput, { value: value ?? "", onChange, ...extra })
      : h("input", {
          value: value ?? "",
          onChange: (e) => onChange(e.target.value),
          type,
          ...extra,
        });
function WtrackSelect({ value, onChange, options, placeholder = "Pilih…" }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [pos, setPos] = useState({ top: 0, left: 0, width: 220, maxHeight: 280 });
  const triggerRef = useRef(null);
  const searchRef = useRef(null);
  const items = Array.isArray(options) ? options : [];
  const valStr = value === null || value === undefined ? "" : String(value);
  const selectedItem = items.find((o) => String(o.id) === valStr);
  const displayText = selectedItem ? selectedItem.name : placeholder;
  const searchable = items.length > 5;

  const updatePos = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(Math.max(rect.width, 230), vw - 20);
    const left = Math.max(10, Math.min(rect.left, vw - width - 10));
    const below = Math.max(0, vh - rect.bottom - 14);
    const above = Math.max(0, rect.top - 14);
    const placeAbove = below < 220 && above > below;
    const maxHeight = Math.min(340, placeAbove ? above : below);
    if (placeAbove) {
      setPos({
        top: null,
        bottom: Math.max(10, vh - rect.top + 6),
        left,
        width,
        maxHeight,
      });
    } else {
      setPos({
        top: rect.bottom + 6,
        bottom: null,
        left,
        width,
        maxHeight,
      });
    }
  };

  useEffect(() => {
    if (!open) return;
    updatePos();
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onScrollOrResize = () => updatePos();
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    if (searchable && searchRef.current) {
      setTimeout(() => searchRef.current?.focus(), 20);
    }
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open, searchable]);

  const q = search.trim().toLowerCase();
  const filtered = q
    ? items.filter((o) => String(o.name || "").toLowerCase().includes(q))
    : items;

  const choose = (nextVal) => {
    setOpen(false);
    setSearch("");
    onChange(nextVal);
  };

  const chevron = h(
    "svg",
    {
      className: "wtrack-select-chevron",
      width: 16,
      height: 16,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 2,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
    },
    h("polyline", { points: "6 9 12 15 18 9" }),
  );

  const checkIcon = h(
    "span",
    { className: "wtrack-item-check", "aria-hidden": "true" },
    h(
      "svg",
      {
        width: 15,
        height: 15,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2.5,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      },
      h("polyline", { points: "20 6 9 17 4 12" }),
    ),
  );

  const menu =
    open &&
    ReactDOM.createPortal(
      h(
        React.Fragment,
        null,
        h("div", {
          className: "wtrack-dropdown-backdrop show",
          onClick: (e) => {
            e.stopPropagation();
            setOpen(false);
          },
        }),
        h(
          "div",
          {
            className: "wtrack-custom-dropdown-menu",
            role: "listbox",
            style: {
              ...(pos.bottom != null
                ? { bottom: pos.bottom + "px", top: "auto" }
                : { top: (pos.top ?? 0) + "px", bottom: "auto" }),
              left: pos.left + "px",
              width: pos.width + "px",
              maxHeight: pos.maxHeight + "px",
            },
            onClick: (e) => e.stopPropagation(),
          },
          searchable &&
            h(
              "div",
              { className: "wtrack-dropdown-search-wrapper" },
              h(
                "div",
                { className: "wtrack-dropdown-search-box" },
                h(
                  "svg",
                  {
                    className: "wtrack-dropdown-search-icon",
                    width: 14,
                    height: 14,
                    viewBox: "0 0 24 24",
                    fill: "none",
                    stroke: "currentColor",
                    strokeWidth: 2,
                    strokeLinecap: "round",
                    strokeLinejoin: "round",
                  },
                  h("circle", { cx: 11, cy: 11, r: 8 }),
                  h("line", { x1: 21, y1: 21, x2: 16.65, y2: 16.65 }),
                ),
                h("input", {
                  ref: searchRef,
                  type: "text",
                  className: "wtrack-dropdown-search-input",
                  placeholder: "Cari opsi…",
                  value: search,
                  onChange: (e) => setSearch(e.target.value),
                }),
                search &&
                  h(
                    "button",
                    {
                      type: "button",
                      className: "wtrack-dropdown-search-clear",
                      "aria-label": "Hapus pencarian",
                      onClick: () => {
                        setSearch("");
                        searchRef.current?.focus();
                      },
                    },
                    "×",
                  ),
              ),
            ),
          h(
            "div",
            { className: "wtrack-dropdown-items-list" },
            !q &&
              h(
                "div",
                {
                  role: "option",
                  "aria-selected": valStr === "",
                  className:
                    "wtrack-dropdown-item" + (valStr === "" ? " active" : ""),
                  onClick: () => choose(""),
                },
                h("span", null, placeholder),
                valStr === "" && checkIcon,
              ),
            filtered.length
              ? filtered.map((o) => {
                  const isSel = String(o.id) === valStr;
                  return h(
                    "div",
                    {
                      key: o.id,
                      role: "option",
                      "aria-selected": isSel,
                      className:
                        "wtrack-dropdown-item" + (isSel ? " active" : ""),
                      onClick: () => choose(String(o.id)),
                    },
                    h("span", null, o.name),
                    isSel && checkIcon,
                  );
                })
              : h(
                  "div",
                  { className: "wtrack-dropdown-empty" },
                  "Tidak ada hasil ditemukan",
                ),
          ),
        ),
      ),
      document.body,
    );

  return h(
    React.Fragment,
    null,
    h(
      "button",
      {
        ref: triggerRef,
        type: "button",
        className: "wtrack-custom-select-trigger" + (open ? " active" : ""),
        "aria-haspopup": "listbox",
        "aria-expanded": open,
        onClick: (e) => {
          e.stopPropagation();
          if (!open) updatePos();
          setOpen((v) => !v);
        },
      },
      h(
        "span",
        {
          className:
            "wtrack-select-text" + (!selectedItem ? " is-placeholder" : ""),
        },
        displayText,
      ),
      chevron,
    ),
    menu,
  );
}
const select = (value, onChange, options, placeholder = "Pilih…") =>
  h(WtrackSelect, { value, onChange, options, placeholder });
const btn = (text, onClick, cls = "", extra = {}) =>
  h("button", { type: "button", className: cls, onClick, ...extra }, text);
function LottieIcon({ name, size = 16, autoplay = false }) {
  const ref = useRef(null);
  const animRef = useRef(null);
  const map = {
    plus: "plusCircle",
    edit: "edit",
    print: "printer",
    chevron: "chevronDown",
    trash: "trash2",
    refresh: "refreshCcw",
    box: "box",
    package: "package",
    alertTriangle: "alertTriangle",
    alertCircle: "alertCircle",
    checkCircle: "checkCircle",
  };
  const uaKey = map[name] || name;

  useEffect(() => {
    const el = ref.current;
    const data = window.USEANIMATIONS_DATA?.[uaKey];
    if (!el || !window.lottie || !data) return;
    el.innerHTML = "";
    const anim = window.lottie.loadAnimation({
      container: el,
      renderer: "svg",
      loop: false,
      autoplay: false,
      animationData: JSON.parse(JSON.stringify(data.animationData || data)),
    });
    animRef.current = anim;
    if (autoplay) {
      anim.goToAndPlay(0, true);
    } else {
      anim.goToAndStop(0, true);
    }
    const host = el.closest("button, .wp-kpi-card") || el;
    const onPlay = () => animRef.current?.goToAndPlay(0, true);
    const onLeave = () => animRef.current?.goToAndStop(0, true);
    host.addEventListener("mouseenter", onPlay);
    host.addEventListener("click", onPlay);
    host.addEventListener("mouseleave", onLeave);
    return () => {
      host.removeEventListener("mouseenter", onPlay);
      host.removeEventListener("click", onPlay);
      host.removeEventListener("mouseleave", onLeave);
      try {
        anim.destroy();
      } catch (_) {}
      animRef.current = null;
    };
  }, [uaKey, autoplay]);

  return h("span", {
    ref,
    className: "ua-lottie-icon",
    style: { width: size + "px", height: size + "px" },
    "aria-hidden": "true",
  });
}
const svgIcon = (name, size = 16, autoplay = false) =>
  h(LottieIcon, { name, size, autoplay });
const badge = (text, kind = "") =>
  h("span", { className: "badge " + kind }, text);
const field = (title, element) => h("label", null, title, element);
function getPagerItems(current, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(totalPages - 1, current + 1);
  if (left > 2) pages.push("…");
  for (let p = left; p <= right; p++) pages.push(p);
  if (right < totalPages - 1) pages.push("…");
  pages.push(totalPages);
  return pages;
}

function SPKPaginatedTable({ heads, rows, opts }) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(
    Number(opts?.pageSize) > 0 ? Number(opts.pageSize) : 20,
  );
  const total = safeRows.length;
  const paginate = opts?.paginate !== false && total > 10;
  const totalPages = paginate ? Math.max(1, Math.ceil(total / pageSize)) : 1;
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = paginate ? (safePage - 1) * pageSize : 0;
  const endIdx = paginate ? Math.min(total, startIdx + pageSize) : total;
  const visibleRows = paginate ? safeRows.slice(startIdx, endIdx) : safeRows;

  return h(
    "div",
    { className: "spk-table-block" },
    paginate &&
      h(
        "div",
        { className: "spk-pager-bar" },
        h(
          "div",
          { className: "spk-pager-left" },
          h(
            "span",
            { className: "spk-pager-info" },
            `Menampilkan ${startIdx + 1}–${endIdx} dari ${total}`,
          ),
          h(
            "div",
            { className: "spk-pager-size" },
            [10, 20, 50, 100].map((sz) =>
              h(
                "button",
                {
                  key: sz,
                  type: "button",
                  className: `spk-pager-btn${pageSize === sz ? " active" : ""}`,
                  onClick: () => {
                    setPageSize(sz);
                    setPage(1);
                  },
                },
                `${sz} / hal`,
              ),
            ),
          ),
        ),
        h(
          "div",
          { className: "spk-pager-nav" },
          h(
            "button",
            {
              type: "button",
              className: "spk-pager-btn",
              disabled: safePage <= 1,
              title: "Sebelumnya",
              "aria-label": "Sebelumnya",
              onClick: () => setPage(safePage - 1),
            },
            "‹",
          ),
          getPagerItems(safePage, totalPages).map((item, idx) =>
            item === "…"
              ? h("span", { key: `d_${idx}`, className: "spk-pager-dots" }, "…")
              : h(
                  "button",
                  {
                    key: item,
                    type: "button",
                    className: `spk-pager-btn${safePage === item ? " active" : ""}`,
                    onClick: () => setPage(item),
                  },
                  String(item),
                ),
          ),
          h(
            "button",
            {
              type: "button",
              className: "spk-pager-btn",
              disabled: safePage >= totalPages,
              title: "Berikutnya",
              "aria-label": "Berikutnya",
              onClick: () => setPage(safePage + 1),
            },
            "›",
          ),
        ),
      ),
    h(
      "div",
      { className: "table-wrap" },
      h(
        "table",
        null,
        h(
          "thead",
          null,
          h(
            "tr",
            null,
            heads.map((v, i) => h("th", { key: i }, v)),
          ),
        ),
        h(
          "tbody",
          null,
          visibleRows.length
            ? visibleRows
            : h(
                "tr",
                null,
                h(
                  "td",
                  { colSpan: heads.length, className: "empty" },
                  "Belum ada data.",
                ),
              ),
        ),
      ),
    ),
  );
}

const table = (heads, rows, opts) =>
  h(SPKPaginatedTable, { heads, rows, opts });
const panel = (title, body, actions) =>
  h(
    "section",
    { className: "panel" },
    h(
      "div",
      { className: "panel-head row between" },
      title ? h("h2", null, title) : null,
      actions,
    ),
    body,
  );
const td = (...children) => h("td", null, ...children);
const empty = (title, text) =>
  h("div", { className: "empty" }, h("strong", null, title), text);
function QR({ value, size = 110 }) {
  const ref = useRef();
  useEffect(() => {
    if (ref.current) {
      ref.current.innerHTML = "";
      new QRCode(ref.current, {
        text: value,
        width: size,
        height: size,
        correctLevel: QRCode.CorrectLevel.M,
      });
    }
  }, [value, size]);
  return h("div", { className: "qr", ref });
}
function App() {
  const [s, setS] = useState(null),
    [page, setPage] = useState(
      location.hash.startsWith("#qc")
        ? "qc"
        : location.hash.startsWith("#checker")
          ? "checker"
          : location.hash.startsWith("#spk=")
            ? "pool"
            : location.hash.startsWith("#job=")
              ? "schedule"
              : location.hash.slice(1) in labels
                ? location.hash.slice(1)
                : "pool",
    );
  const [modal, setModal] = useState(
      location.hash.startsWith("#job=")
        ? { type: "job", id: location.hash.slice(5) }
        : null,
    ),
    [notice, setNotice] = useState(null),
    [busy, setBusy] = useState(false),
    [query, setQuery] = useState(""),
    [open, setOpen] = useState(
      location.hash.startsWith("#spk=") ? location.hash.slice(5) : "",
    ),
    [preview, setPreview] = useState(null),
    [print, setPrint] = useState(null),
    [date, setDate] = useState(localDate()),
    [branch, setBranch] = useState("");
  const [wallSync, setWallSync] = useState(null);
  useEffect(() => {
    document.documentElement.dataset.spkPage = page;
    if (EMBEDDED)
      parent.postMessage(
        { type: "production:navigate", page },
        location.origin,
      );
  }, [page]);
  useEffect(() => {
    if (!EMBEDDED) return;
    const observer = new ResizeObserver(() =>
      parent.postMessage(
        { type: "production:height", height: document.body.scrollHeight + 16 },
        location.origin,
      ),
    );
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);
  const stateRef = useRef(s);
  stateRef.current = s;
  useEffect(() => {
    const onHash = () => {
      if (location.hash.startsWith("#qc")) {
        setPage("qc");
        setModal(null);
      } else if (location.hash.startsWith("#checker")) {
        setPage("checker");
        setModal(null);
      } else if (location.hash.startsWith("#job=")) {
        setPage("schedule");
        setModal({ type: "job", id: location.hash.slice(5) });
      } else if (location.hash.startsWith("#spk=")) {
        setPage("pool");
        setOpen(location.hash.slice(5));
        setModal(null);
      } else if (location.hash.slice(1) in labels) {
        setPage(location.hash.slice(1));
        setModal(null);
      }
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const lastMasterSigRef = useRef("");
  const rawServerOpSigRef = useRef("");
  const rawServerOpsRef = useRef([]);
  function readLocalMasterMachines() {
    try {
      if (
        window.parent &&
        window.parent !== window &&
        window.parent.MachineMaster &&
        typeof window.parent.MachineMaster.read === "function"
      ) {
        const res = window.parent.MachineMaster.read();
        if (Array.isArray(res) && res.length) return res;
      }
    } catch {}
    for (const k of [
      "wtrack_sandbox_v1:wtrack_machines_v1",
      "wtrack_machines_v1",
    ]) {
      try {
        const raw = localStorage.getItem(k);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed) && parsed.length) return parsed;
      } catch {}
    }
    return [];
  }
  function readLocalMasterOperators() {
    try {
      if (
        window.parent &&
        window.parent !== window &&
        window.parent.OperatorMaster &&
        typeof window.parent.OperatorMaster.read === "function"
      ) {
        const res = window.parent.OperatorMaster.read();
        if (Array.isArray(res) && res.length) return res;
      }
    } catch {}
    for (const k of [
      "wtrack_sandbox_v1:wtrack_operators_v1",
      "wtrack_operators_v1",
    ]) {
      try {
        const raw = localStorage.getItem(k);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed) && parsed.length) return parsed;
      } catch {}
    }
    return [];
  }
  const DEFAULT_SEED_OP_NAMES = new Set([
    "budi santoso",
    "hendra gunawan",
    "rian hidayat",
    "agus prasetyo",
    "dani saputra",
    "eko wahyudi",
    "joko susilo",
    "arif wicaksono",
    "fajar ramadhan",
  ]);
  function isDefaultMachineSeed(list) {
    if (!Array.isArray(list) || !list.length) return true;
    const hasUpdated = list.some((m) => Boolean(m?.updatedAt || m?.createdAt));
    if (hasUpdated) return false;
    return (
      list.length === 30 &&
      list.some((m) => m?.id === "MSN-DM2-IN-01" && m?.name === "EPSON S60X2 - Unit 1") &&
      list.some((m) => m?.id === "MSN-DM1-03" && m?.name === "YH 13")
    );
  }
  function isDefaultOperatorSeed(list) {
    if (!Array.isArray(list) || !list.length) return true;
    return (
      list.length === DEFAULT_SEED_OP_NAMES.size &&
      list.every((o) =>
        DEFAULT_SEED_OP_NAMES.has(String(o?.name || "").trim().toLowerCase()),
      )
    );
  }
  function computeMasterSig(localMachines, localOperators) {
    const mSig = localMachines.length
      ? localMachines.map((m) => `${m.id}|${m.code}|${m.name}|${m.branch}|${m.category}|${m.status}`).join(";")
      : "";
    const oSig = localOperators.length
      ? localOperators.map((o) => `${o.id}|${o.name}|${o.branch}|${o.shift}|${o.status}|${(o.machines || []).join(",")}`).join(";")
      : "";
    return mSig + "||" + oSig;
  }
  function applyLocalMasterMachines(st) {
    if (!st || typeof st !== "object") return st;
    const localMachines = readLocalMasterMachines();
    const localOperators = readLocalMasterOperators();
    lastMasterSigRef.current = computeMasterSig(localMachines, localOperators);
    if (!localMachines.length && !localOperators.length) return st;

    const serverMachines = Array.isArray(st.machines) ? st.machines : [];
    const serverHasCustomMachines =
      serverMachines.length > 0 && !isDefaultMachineSeed(serverMachines);
    const localHasCustomMachines =
      localMachines.length > 0 && !isDefaultMachineSeed(localMachines);

    const serverById = new Map(serverMachines.map((m) => [m.id, m]));
    const localById = new Map(localMachines.map((m) => [m.id, m]));
    const localByCode = new Map(
      localMachines
        .filter((m) => m.code)
        .map((m) => [String(m.code).trim().toLowerCase(), m]),
    );
    const renameMap = new Map();
    let mergedMachines;
    if (serverHasCustomMachines) {
      // Cross-device sync: SQLite server has customized machines -> server wins so PC Windows & Mac stay in sync
      mergedMachines = serverMachines;
      const activeServerMachines = serverMachines.filter(
        (m) => m && m.id && m.status !== "inactive",
      );
      try {
        const sSig = JSON.stringify(
          activeServerMachines.map((m) => [m.id, m.code || "", m.name || "", m.branch || "", m.category || "", m.status || ""]),
        );
        const lSig = JSON.stringify(
          localMachines.map((m) => [m.id, m.code || "", m.name || "", m.branch || "", m.category || "", m.status || ""]),
        );
        if (activeServerMachines.length && sSig !== lSig) {
          const json = JSON.stringify(activeServerMachines);
          localStorage.setItem("wtrack_machines_v1", json);
          if (localStorage.getItem("wtrack_sandbox_v1:wtrack_machines_v1") !== null) {
            localStorage.setItem("wtrack_sandbox_v1:wtrack_machines_v1", json);
          }
        }
      } catch (_) {}
    } else if (localHasCustomMachines) {
      serverMachines.forEach((m) => {
        const lm =
          localById.get(m.id) ||
          (m.code ? localByCode.get(String(m.code).trim().toLowerCase()) : null);
        if (!lm) return;
        const oldName = String(m.name || "").trim();
        const newName = String(lm.name || "").trim();
        if (oldName && newName && oldName.toLowerCase() !== newName.toLowerCase()) {
          renameMap.set(oldName.toLowerCase(), newName);
        }
      });
      mergedMachines = localMachines
        .filter((lm) => lm && lm.id)
        .map((lm) => {
          const sm = serverById.get(lm.id);
          return {
            ...(sm || {}),
            ...lm,
            name: String(lm.name || "").trim() || sm?.name || "",
            category: lm.category !== undefined ? lm.category : sm?.category || "",
          };
        });
      const keptIds = new Set(mergedMachines.map((m) => m.id));
      const referencedIds = new Set((st.jobs || []).map((j) => j.machineId).filter(Boolean));
      serverMachines.forEach((m) => {
        if (m && m.id && !keptIds.has(m.id) && referencedIds.has(m.id)) {
          mergedMachines.push({ ...m, status: "inactive" });
        }
      });
    } else {
      mergedMachines = serverMachines.length ? serverMachines : localMachines;
    }
    const mapName = (val) => {
      const low = String(val || "").trim().toLowerCase();
      return low && renameMap.has(low) ? renameMap.get(low) : val;
    };
    const mergedById = new Map(mergedMachines.map((m) => [m.id, m]));

    // Cross-device sync: if SQLite server has customized operators, server wins so Mac & Cloudflare PC Admin stay in sync.
    const serverOps = Array.isArray(st.operators) ? st.operators : [];
    const serverHasCustomOps = serverOps.length > 0 && !isDefaultOperatorSeed(serverOps);
    const localHasCustomOps = localOperators.length > 0 && !isDefaultOperatorSeed(localOperators);
    const baseOperators = serverHasCustomOps
      ? serverOps
      : localHasCustomOps
        ? localOperators
        : serverOps.length
          ? serverOps
          : localOperators;
    if (serverHasCustomOps) {
      try {
        const sSig = JSON.stringify(serverOps.map((o) => [o.id, o.name, o.branch, o.shift, o.status, o.machines]));
        const lSig = JSON.stringify(localOperators.map((o) => [o.id, o.name, o.branch, o.shift, o.status, o.machines]));
        if (sSig !== lSig) {
          localStorage.setItem("wtrack_operators_v1", JSON.stringify(serverOps));
          if (localStorage.getItem("wtrack_sandbox_v1:wtrack_operators_v1") !== null) {
            localStorage.setItem("wtrack_sandbox_v1:wtrack_operators_v1", JSON.stringify(serverOps));
          }
        }
      } catch (_) {}
    }
    const nextOperators = baseOperators.map((op) => {
      if (!Array.isArray(op.machines) || !renameMap.size) return op;
      const seen = new Set();
      const nextList = [];
      op.machines.forEach((mn) => {
        const mapped = mapName(mn);
        const k = String(mapped || "").trim().toLowerCase();
        if (k && !seen.has(k)) {
          seen.add(k);
          nextList.push(mapped);
        }
      });
      return { ...op, machines: nextList };
    });

    const nextOrders = renameMap.size
      ? (st.orders || []).map((ord) => ({
          ...ord,
          lines: (ord.lines || []).map((l) => ({
            ...l,
            machineRaw: mapName(l.machineRaw),
          })),
        }))
      : st.orders;

    const opById = new Map(nextOperators.map((o) => [o.id, o]));
    const activeOps = nextOperators.filter((o) => o.status === "active");
    const norm = (v) => String(v || "").trim().toLowerCase();
    const opOwnsMachine = (op, mcName) =>
      Boolean(op && mcName && (op.machines || []).some((mn) => norm(mn) === norm(mcName)));

    const nextJobs = (st.jobs || []).map((j) => {
      const mc = j.machineId ? mergedById.get(j.machineId) : null;
      let nextOperatorId = j.operatorId;
      if (mc && j.status !== "cancelled" && localOperators.length) {
        const curOp = nextOperatorId ? opById.get(nextOperatorId) : null;
        const curValid =
          curOp && curOp.status === "active" && opOwnsMachine(curOp, mc.name);
        if (!curValid) {
          const replacement =
            activeOps.find(
              (o) => opOwnsMachine(o, mc.name) && norm(o.branch) === norm(mc.branch),
            ) || activeOps.find((o) => opOwnsMachine(o, mc.name));
          if (replacement) nextOperatorId = replacement.id;
        }
      }
      if (!mc && nextOperatorId === j.operatorId) return j;
      return {
        ...j,
        operatorId: nextOperatorId,
        branch: (mc && mc.branch) || j.branch,
        ...(j.machineName && mc ? { machineName: mc.name } : {}),
      };
    });
    const nextTransfers = renameMap.size
      ? (st.machineTransferRequests || []).map((req) => ({
          ...req,
          fromMachineName:
            (req.fromMachineId && mergedById.get(req.fromMachineId)?.name) ||
            mapName(req.fromMachineName),
          toMachineName:
            (req.toMachineId && mergedById.get(req.toMachineId)?.name) ||
            mapName(req.toMachineName),
        }))
      : st.machineTransferRequests;
    return {
      ...st,
      machines: mergedMachines,
      operators: nextOperators,
      orders: nextOrders,
      jobs: nextJobs,
      machineTransferRequests: nextTransfers,
    };
  }
  async function refresh(force = false) {
    const currentVersion =
      !force && stateRef.current && typeof stateRef.current.version === "number"
        ? stateRef.current.version
        : null;
    const url =
      currentVersion !== null
        ? `/spk-local/api/state?version=${currentVersion}`
        : "/spk-local/api/state";
    const r = await fetch(url);
    if (r.status === 204) {
      const curSig = computeMasterSig(readLocalMasterMachines(), readLocalMasterOperators());
      if (curSig && curSig !== lastMasterSigRef.current && stateRef.current) {
        const patched = applyLocalMasterMachines(stateRef.current);
        stateRef.current = patched;
        setS(patched);
      }
      setWallSync(Date.now());
      return;
    }
    if (!r.ok) throw Error("Server lokal tidak merespons");
    const rawData = await r.json();
    rawServerOpsRef.current = Array.isArray(rawData.operators) ? rawData.operators : [];
    rawServerOpSigRef.current = JSON.stringify(
      rawServerOpsRef.current.map((o) => [o.id, o.name, o.branch, o.status, o.machines]),
    );
    const next = applyLocalMasterMachines(rawData);
    stateRef.current = next;
    setS(next);
    setWallSync(Date.now());
  }
  useEffect(() => {
    refresh(true).catch((e) => toast(e.message, true));
    const poll = () => {
      if (document.hidden) return;
      refresh(false).catch(() =>
        toast(
          "Koneksi server lokal terputus. Periksa server sebelum melanjutkan.",
          true,
        ),
      );
    };
    const interval = setInterval(poll, 3000);
    const onVisible = () => {
      if (!document.hidden) poll();
    };
    const onStorage = (e) => {
      if (
        e.key === "wtrack_machines_v1" ||
        e.key === "wtrack_operators_v1" ||
        e.key === "wtrack_sandbox_v1:wtrack_machines_v1" ||
        e.key === "wtrack_sandbox_v1:wtrack_operators_v1"
      ) {
        refresh(true).catch(() => {});
      } else if (e.key === "wtrack_spk_live_sync_ts") {
        poll();
      }
    };
    const onMsg = (e) => {
      if (
        e.origin === location.origin &&
        (e.data?.type === "spk:machineMasterUpdated" ||
          e.data?.type === "spk:operatorMasterUpdated")
      ) {
        refresh(true).catch(() => {});
      }
    };
    let bc = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        bc = new BroadcastChannel("wtrack_spk_live_sync");
        bc.onmessage = (ev) => {
          if (
            ev?.data?.type === "machine-master-updated" ||
            ev?.data?.type === "operator-master-updated"
          ) {
            refresh(true).catch(() => {});
          } else {
            poll();
          }
        };
      }
    } catch {}
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("storage", onStorage);
    window.addEventListener("message", onMsg);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("message", onMsg);
      try {
        bc?.close();
      } catch {}
    };
  }, []);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => setNotice(null), 7000);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  function toast(text, error = false) {
    setNotice({ text, error });
  }
  function nav(p) {
    setPage(p);
    setQuery("");
    location.hash = p;
  }
  async function cmd(
    action,
    payload = {},
    message = "Tersimpan di database lokal",
  ) {
    if (busy) return false;
    setBusy(true);
    try {
      const r = await fetch("/spk-local/api/command", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-SPK-Token": document.querySelector("meta[name=spk-token]").content,
        },
        body: JSON.stringify({
          action,
          payload,
          version: stateRef.current.version,
        }),
      });
      const data = await r.json();
      if (!r.ok) {
        if (r.status === 409) await refresh();
        throw Error(data.error);
      }
      rawServerOpsRef.current = Array.isArray(data.operators) ? data.operators : [];
      rawServerOpSigRef.current = JSON.stringify(
        rawServerOpsRef.current.map((o) => [o.id, o.name, o.branch, o.status, o.machines]),
      );
      const nextData = applyLocalMasterMachines(data);
      stateRef.current = nextData;
      setS(nextData);
      setWallSync(Date.now());
      toast(message);
      try {
        localStorage.setItem("wtrack_spk_live_sync_ts", String(Date.now()));
      } catch {}
      try {
        if (typeof BroadcastChannel !== "undefined") {
          const ch = new BroadcastChannel("wtrack_spk_live_sync");
          ch.postMessage({ version: data.version, ts: Date.now() });
          ch.close();
        }
      } catch {}
      if (EMBEDDED) {
        parent.postMessage({ type: "production:stateChanged" }, location.origin);
      }
      return true;
    } catch (e) {
      toast(e.message, true);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function saveModal(action, payload) {
    const ok = await cmd(action, payload);
    if (ok) {
      setTimeout(() => setModal(null), 650);
    }
    return ok;
  }
  const product = (id) => s.products.find((v) => v.id === id),
    material = (id) => s.materials.find((v) => v.id === id),
    order = (id) => s.orders.find((v) => v.id === id),
    line = (j) => order(j.orderId)?.lines.find((l) => l.id === j.lineId),
    machine = (id) => s.machines.find((v) => v.id === id),
    operator = (id) => s.operators.find((v) => v.id === id);
  const search = (txt) =>
    String(txt).toLowerCase().includes(query.toLowerCase());
  function progress(o) {
    const ratios = o.lines.map((l) => {
      const jobs = s.jobs.filter(
        (j) => j.lineId === l.id && j.status !== "cancelled",
      );
      const stages = [...new Set(jobs.map((j) => j.step))];
      if (!stages.length) return 0;
      return (
        stages.reduce((sum, stage) => {
          const parts = jobs.filter((j) => j.step === stage);
          const denom = parts.reduce((n, j) => n + (Number(j.qty) || 0), 0);
          if (denom <= 0) return sum + (parts.every((j) => j.status === "done") ? 1 : 0);
          const doneSum = parts.reduce((n, j) => {
            const q = Number(j.qty) || 0;
            const d =
              j.status === "done"
                ? q
                : Math.min(q, Math.max(Number(j.completedQty) || 0, Number(j.actualPrintedQty) || 0));
            return n + d;
          }, 0);
          return sum + Math.min(1, doneSum / denom);
        }, 0) / stages.length
      );
    });
    return ratios.length
      ? Math.round((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 100)
      : 0;
  }
  async function readFiles(files) {
    setBusy(true);
    try {
      const docs = [],
        errors = [],
        ignored = [];
      for (const file of Array.from(files)) {
        if (!/\.(xlsx|xls|csv)$/i.test(file.name)) continue;
        const wb = XLSX.read(await file.arrayBuffer(), {
          type: "array",
          cellDates: true,
        });
        for (const sheetName of wb.SheetNames) {
          const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], {
            header: 1,
            defval: "",
            raw: false,
          });
          if (!rows.some((r) => r.some((v) => String(v).trim()))) continue;
          try {
            const result = SPKImportParser.parseRows(
              rows,
              file.webkitRelativePath || file.name,
              sheetName,
              XLSX.utils.sheet_to_json(wb.Sheets[sheetName], {
                header: 1,
                defval: "",
                raw: true,
              }),
            );
            docs.push(...result.documents);
            errors.push(
              ...result.errors.map((e) => ({
                ...e,
                file: file.name,
                sheet: sheetName,
              })),
            );
            ignored.push(
              ...result.ignored.map((e) => ({
                ...e,
                file: file.name,
                sheet: sheetName,
              })),
            );
          } catch (e) {
            errors.push({ file: file.name, reason: e.message });
          }
        }
      }
      const grouped = new Map();
      docs.forEach((doc) => {
        const key = doc.number
          ? doc.number.toLowerCase()
          : doc.sourceFile + "|" + doc.sheetName;
        if (grouped.has(key)) grouped.get(key).lines.push(...doc.lines);
        else grouped.set(key, doc);
      });
      setPreview({
        documents: [...grouped.values()].map((doc) => {
          const alreadyExists = stateRef.current.orders.some(
            (o) => o.number.toLowerCase() === doc.number.toLowerCase(),
          );
          return { ...doc, selected: !alreadyExists, alreadyExists };
        }),
        errors,
        ignored,
      });
      if (!docs.length)
        toast("Tidak ada item SPK valid. Periksa laporan import.", true);
    } catch (e) {
      toast(e.message, true);
    } finally {
      setBusy(false);
    }
  }
  function changeDoc(i, key, value) {
    setPreview((prev) => ({
      ...prev,
      documents: prev.documents.map((d, x) =>
        x === i ? { ...d, [key]: value } : d,
      ),
    }));
  }
  function exportTemplate() {
    const rows = [
      [
        "No SPK",
        "No Invoice",
        "Customer",
        "Tanggal SPK",
        "Tanggal Dateline",
        "SKU Barang Jadi",
        "Nama Barang",
        "Mesin",
        "Bahan",
        "Ukuran",
        "Qty",
        "Satuan",
        "Finishing",
      ],
      [
        "SPK-ANDA-001",
        "INV-2026-001",
        "Customer Anda",
        "2026-11-18",
        "2026-11-25",
        "",
        "Banner",
        "Outdoor",
        "Flexi 280",
        "1 x 2 m",
        10,
        "pcs",
        "Mata ayam",
      ],
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "SPK");
    XLSX.writeFile(wb, "template-spk.xlsx");
  }
  function schedule(j, machineId = "", start = "") {
    setModal({
      type: "schedule",
      id: j.id,
      machineId: machineId || j.machineId,
      operatorId: j.operatorId,
      start:
        start ||
        (j.start
          ? new Date(Date.parse(j.start) + 7 * 3600000)
              .toISOString()
              .slice(0, 16)
          : date + "T08:00"),
      minutes: j.minutes || 60,
      notes: j.notes || "",
    });
  }
  function jobCard(j) {
    const l = line(j),
      p = product(l?.productId);
    return h(
      "article",
      {
        key: j.id,
        className: "job-card",
        draggable: ["queue", "scheduled"].includes(j.status),
        onDragStart: (e) => e.dataTransfer.setData("text/spk-job", j.id),
      },
      h(
        "div",
        { className: "row between" },
        h("strong", null, order(j.orderId)?.number),
        badge(statusName[j.status], j.status),
      ),
      h("div", null, l?.name),
      h(
        "small",
        null,
        `${p?.sku} · ${fmt(j.qty)} ${l?.unit} · ${j.stepName}${j.part ? " · Bagian " + j.part : ""}`,
      ),
      h(
        "div",
        { className: "row" },
        badge(j.readiness.label, j.readiness.kind),
      ),
      h("small", null, time(j.start), j.start ? ` · ${j.minutes} menit` : ""),
      j.operatorId && h("small", null, operator(j.operatorId)?.name),
      h(
        "div",
        { className: "progress" },
        h("span", { style: { width: (j.completedQty / j.qty) * 100 + "%" } }),
      ),
      h(
        "div",
        { className: "row", style: { marginTop: 8 } },
        btn("Detail", () => setModal({ type: "job", id: j.id }), "link"),
        ["queue", "scheduled"].includes(j.status) &&
          btn("Jadwalkan", () => schedule(j), "link"),
      ),
    );
  }
  function readBrowserOperators() {
    try {
      if (
        EMBEDDED &&
        window.parent &&
        window.parent.OperatorMaster &&
        typeof window.parent.OperatorMaster.read === "function"
      ) {
        const list = window.parent.OperatorMaster.read();
        if (Array.isArray(list) && list.length) return list;
      }
    } catch (_) {}
    for (const k of [
      "wtrack_sandbox_v1:wtrack_operators_v1",
      "wtrack_operators_v1",
    ]) {
      try {
        const raw = localStorage.getItem(k);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length) return parsed;
        }
      } catch (_) {}
    }
    return null;
  }
  const opSyncedRef = useRef("");
  useEffect(() => {
    if (!s || busy) return;
    const browserOps = readBrowserOperators();
    if (!browserOps || !browserOps.length) return;
    // Never overwrite a customized server with a fresh browser's default seed
    if (isDefaultOperatorSeed(browserOps)) return;
    if (!isDefaultOperatorSeed(rawServerOpsRef.current)) return;
    const sig = JSON.stringify(
      browserOps.map((o) => [o.id, o.name, o.branch, o.status, o.machines]),
    );
    const serverSig = rawServerOpSigRef.current;
    if (sig === serverSig || opSyncedRef.current === sig) return;
    opSyncedRef.current = sig;
    cmd(
      "syncMasters",
      { operators: browserOps, replace: true },
      "Daftar operator disinkronkan dari Master Operator ke server.",
    );
  }, [s?.version, s?.operators]);
  async function syncMasters() {
    const payload = { replace: true };
    for (const [key, storage] of [
      ["machines", "wtrack_machines_v1"],
      ["operators", "wtrack_operators_v1"],
      ["materials", "wtrack_warehouse_master_v1"],
    ]) {
      const raw =
        localStorage.getItem("wtrack_sandbox_v1:" + storage) ||
        localStorage.getItem(storage);
      if (raw) payload[key] = JSON.parse(raw);
    }
    const browserOps = readBrowserOperators();
    if (browserOps && browserOps.length) payload.operators = browserOps;
    const rawPoolMats = localStorage.getItem("wtrack_sandbox_v1:wtrack_pool_materials_v1");
    if (rawPoolMats) {
      try {
        const poolMats = JSON.parse(rawPoolMats);
        if (Array.isArray(poolMats)) {
          const mapped = poolMats
            .filter((m) => m && m.active !== false && m.sku && m.name)
            .map((m) => ({
              sku: String(m.sku).trim(),
              name: String(m.name).trim(),
              unit: m.unit || "m²",
              supplier: m.supplier || "",
              email: m.email || "",
            }));
          payload.materials = [...(payload.materials || []), ...mapped];
        }
      } catch (_) {}
    }
    if (!Object.keys(payload).length) {
      toast(
        "Master browser localhost ini belum tersedia. Master mesin/operator bawaan Wtrack sudah dimuat. Buka dashboard Wtrack di origin yang sama untuk mengisi master.",
      );
      return;
    }
    await cmd(
      "syncMasters",
      payload,
      "Master lokal disalin. Stok maksimum tidak dianggap saldo stok.",
    );
  }

  function lineTable(o, collapsed) {
    return table(
      [
        "Ringkas",
        "SKU barang jadi / item",
        "Mesin Excel",
        "Bahan Excel / ukuran",
        "Qty",
        "Pemetaan",
        "Pekerjaan",
      ],
      o.lines
        .filter((l) => l.collapsed === collapsed)
        .map((l) => {
          const p = product(l.productId);
          return h(
            "tr",
            { key: l.id },
            td(
              h("input", {
                type: "checkbox",
                checked: l.collapsed,
                "aria-label": "Ringkas " + l.name,
                onChange: (e) =>
                  cmd("collapse", { id: l.id, value: e.target.checked }),
              }),
            ),
            td(
              h("strong", null, l.name),
              h("div", { className: "mono" }, p.sku),
              h("div", { className: "muted" }, l.finishing),
            ),
            td(l.machineRaw || "—"),
            td(l.materialRaw || "—", h("div", { className: "muted" }, l.size)),
            td(fmt(l.qty), " ", l.unit || p.unit || "—"),
            td(
              badge(
                p.confirmed ? "Terpetakan" : "Belum dipetakan",
                p.confirmed ? "ready" : "unmapped",
              ),
              h(
                "div",
                null,
                btn(
                  "Atur SKU / BOM",
                  () => {
                    nav("products");
                    setQuery(p.sku);
                  },
                  "link",
                ),
              ),
            ),
            td(
              s.jobs
                .filter((j) => j.lineId === l.id)
                .map((j) =>
                  h(
                    "div",
                    { key: j.id, className: "row" },
                    badge(j.stepName + ": " + statusName[j.status], j.status),
                    btn(
                      "Detail",
                      () => setModal({ type: "job", id: j.id }),
                      "link",
                    ),
                  ),
                ),
            ),
          );
        }),
    );
  }

  function poSummary(po) {
    const subtotal = po.lines.reduce((a, l) => a + l.qty * l.price, 0),
      net = subtotal - po.discount;
    return { subtotal, total: net * (1 + po.tax / 100) };
  }
  function poBody(po) {
    return `Kepada ${po.supplier},\n\nMohon diproses pesanan pembelian ${po.number}:\n\n${po.lines.map((l) => `${material(l.materialId)?.sku} — ${material(l.materialId)?.name}: ${fmt(l.qty)} ${material(l.materialId)?.unit} × ${money(l.price)} = ${money(l.qty * l.price)}`).join("\n")}\n\nTotal: ${money(poSummary(po).total)}\nDibutuhkan: ${po.deliveryDate}\nAlamat kirim: ${po.address}\nPembayaran: ${po.terms}\nCatatan: ${po.notes}\n\nMohon konfirmasi ketersediaan dan tanggal pengiriman.\nTerima kasih,\nWellen Print`;
  }

  function setM(key, v) {
    setModal((m) => ({ ...m, [key]: v }));
  }

  if (!s)
    return h(
      "div",
      { className: "pad" },
      h("h1", null, "Wellen Production"),
      h("p", null, "Memuat database lokal…"),
      notice && h("div", { className: "notice" }, notice.text),
      btn("Coba lagi", () => refresh().catch((e) => toast(e.message, true))),
    );
  const stats = [
    ["SPK masuk", s.orders.length, "Dokumen"],
    [
      "Pekerjaan aktif",
      s.jobs.filter((j) => !["done", "cancelled"].includes(j.status)).length,
      "Per item / tahap",
    ],
    [
      "Bahan kurang",
      s.inventory.filter((m) => m.shortage > 0).length,
      "SKU belum dipesan",
    ],
    ["Selesai", s.jobs.filter((j) => j.status === "done").length, "Pekerjaan"],
  ];
  const context = {
    s,
    wallSync,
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
  };
  if (page === "wall" && EMBEDDED) return window.SPKLocalPages.wall(context);
  return h(
    React.Fragment,
    null,
    h(
      "div",
      { className: page === "wall" ? "shell wall-shell" : "shell" },
      h(
        "aside",
        { className: "sidebar" },
        h(
          "div",
          { className: "brand" },
          "wellen",
          h("span", null, " / "),
          "production",
        ),
        h("div", { className: "nav-label" }, "Workspace lokal"),
        Object.entries(labels).map(([key, title]) =>
          btn(title, () => nav(key), page === key ? "active" : "", { key }),
        ),
        h(
          "div",
          { className: "side-bottom" },
          badge("PRODUCTION", "ready"),
          h("p", null, "Data tersimpan di server produksi"),
          h("a", { href: "/" }, "← Dashboard Wtrack"),
          h(
            "p",
            null,
            h(
              "a",
              {
                href: "/spk-local/api/backup",
                download: "spk-local-backup.json",
              },
              "Unduh backup JSON",
            ),
          ),
          h("p", null, h("a", { href: "/logout" }, "Keluar (Logout)")),
        ),
      ),
      h(
        "main",
        { className: "main" },
        page === "wall" ? window.SPKLocalPages.wall(context) : h(
          React.Fragment,
          null,
        h(
          "header",
          { className: "topbar" },
          h("span", null, "Production / ", labels[page]),
          h(
            "div",
            { className: "row" },
            (() => {
              const syncInfo = formatSyncRelative(s.syncStatus?.last_sync_at);
              return h(
                "span",
                { title: formatSyncTitle(s.syncStatus) },
                badge(`Sync Windows: ${syncInfo.text}`, syncInfo.tone),
              );
            })(),
            h(
              "span",
              { className: "muted" },
              busy ? "Menyimpan…" : "Tersimpan",
            ),
          ),
        ),
        h(
          "div",
          { className: "content" },
          h(
            "div",
            { className: "header" },
            h(
              "div",
              { className: "muted" },
              "WELLEN PRINT · PRODUCTION OPERATIONS",
            ),
            h("h1", null, labels[page]),
            h(
              "p",
              { className: "muted" },
              "SPK, bahan, mesin, dan pembelian dalam satu alur kerja lokal.",
            ),
          ),
          h(
            "div",
            { className: "stats" },
            stats.map(([title, value, sub]) =>
              h(
                "div",
                { className: "stat", key: title },
                h("span", null, title),
                h("strong", null, value),
                h("span", null, sub),
              ),
            ),
          ),
          window.SPKLocalPages[page](context),
        ),
        ),
      ),
    ),
    window.SPKLocalDialogs(context),
    window.SPKLocalPrint(context),
    notice &&
      h(
        "div",
        { role: "status", className: "toast" + (notice.error ? " error" : "") },
        notice.text,
      ),
  );
}
ReactDOM.createRoot(document.getElementById("root")).render(h(App));
