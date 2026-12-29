/* Production modules inside the existing Wtrack navigation. Local server only. */
(function () {
  "use strict";
  const routes = {
    pool: ["production-plan", "PPIC", "Production"],
    view: ["prod-view", "Production View", "Production"],
    "op-by-id": ["operator-my", "Tugas Operator (By ID)", "Operator"],
    "op-branch": ["operator-branch", "Operator · Branch & Mesin", "Operator"],
    "op-a3": ["operator-a3", "Operator · Divisi A3", "Operator"],
    "op-indoor": ["operator-indoor", "Operator · Divisi Indoor", "Operator"],
    "op-outdoor": ["operator-outdoor", "Operator · Divisi Outdoor", "Operator"],
    qc: ["qc-panel", "Quality Control (QC)", "QC"],
    checker: ["checker-panel", "Checker", "QC"],
    import: ["import-spk", "SPK Import", "Production"],
    schedule: ["prod-scheduling", "Production Scheduling", "Production"],
    warehouse: ["stok-bahan", "Stok Bahan", "Warehouse"],
    inbound: ["warehouse-inbound", "Inbound", "Warehouse"],
    outbound: ["warehouse-outbound", "Outbound", "Warehouse"],
    opname: ["warehouse-opname", "Stok Opname", "Warehouse"],
    realtime: ["warehouse-realtime", "Stok Realtime", "Warehouse"],
    purchasing: ["purchasing-bahan", "Kekurangan Bahan", "Purchasing"],
    "purchasing-orders": ["purchasing-orders", "Purchase Orders", "Purchasing"],
    "purchasing-suppliers": [
      "purchasing-suppliers",
      "Master Supplier",
      "Purchasing",
    ],
    products: ["sku-barang-jadi", "SKU Barang Jadi", "Master Data"],
    wall: ["warehouse-monitor", "Dashboard Wall", "Production"],
    analytics: ["report-dashboard", "Report Dashboard", "Reports"],
    report: ["spk-report", "Laporan SPK (Bahan & Tinta)", "Reports"],
    history: ["warehouse-realtime", "Riwayat Proses", "Warehouse"],
  };
  let frame, view, activePage;
  function fitWall() {
    if (!frame || !view || view.style.display === "none") return;
    const banner = document.getElementById("local-sandbox-banner");
    const bannerRect = banner ? banner.getBoundingClientRect() : null;
    const bottom =
      bannerRect && bannerRect.height > 0 && bannerRect.top > 0
        ? bannerRect.top
        : window.innerHeight;
    const top = frame.getBoundingClientRect().top;
    const h = Math.max(520, Math.floor(bottom - top - 8));
    frame.style.height = h + "px";
    frame.style.minHeight = h + "px";
  }
  window.addEventListener("resize", fitWall);
  function syncScheduleHeaderDate(show, dateVal) {
    const titleEl = document.getElementById("esse-page-title-text");
    if (!titleEl || !titleEl.parentElement) return;
    let inp = document.getElementById("wtrack-sched-header-date");
    if (!inp) {
      inp = document.createElement("input");
      inp.type = "date";
      inp.id = "wtrack-sched-header-date";
      inp.setAttribute("aria-label", "Tanggal Production Scheduling");
      inp.style.cssText =
        "margin-left:12px;height:30px;padding:0 10px;border:1px solid #d0d5dd;border-radius:8px;font-size:12.5px;font-weight:500;color:#1d2939;background:#ffffff;cursor:pointer;vertical-align:middle;";
      const todayWib = new Date().toLocaleDateString("en-CA", {
        timeZone: "Asia/Jakarta",
      });
      inp.value = dateVal || todayWib;
      inp.addEventListener("change", () => {
        if (frame && frame.contentWindow) {
          try {
            frame.contentWindow.postMessage(
              { type: "production:setScheduleDate", date: inp.value },
              location.origin,
            );
          } catch (_) {}
        }
      });
      titleEl.parentElement.appendChild(inp);
    }
    if (dateVal) inp.value = dateVal;
    inp.style.display = show ? "inline-flex" : "none";
  }

  // Hide header date picker whenever user switches to another non-scheduling view
  if (typeof window.switchTab === "function" && !window.__wtrackSwitchTabHooked) {
    window.__wtrackSwitchTabHooked = true;
    const origSwitchTab = window.switchTab;
    window.switchTab = function (...args) {
      const res = origSwitchTab.apply(this, args);
      if (args[0] !== "production-local" || activePage !== "schedule") {
        syncScheduleHeaderDate(false);
      }
      return res;
    };
  }

  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin) return;
    if (e.data?.type === "production:scheduleDateChanged" && e.data.date) {
      syncScheduleHeaderDate(activePage === "schedule", e.data.date);
    }
  });

  function ensureCheckerSidebarGroup() {
    // Remove Production Outdoor & Indoor if cached in shell
    document.getElementById("nav-prod-outdoor")?.remove();
    document.getElementById("nav-prod-indoor")?.remove();
    // Move Dashboard Wall into Production group after Production View if it's still in Warehouse
    const wallLink = document.getElementById("nav-warehouse-monitor");
    const prodViewLink = document.getElementById("nav-prod-view");
    if (wallLink && prodViewLink && wallLink.closest('[data-group="warehouse-local"]')) {
      prodViewLink.insertAdjacentElement("afterend", wallLink);
    }
    const qcSub = document.querySelector('.sidebar-accordion-group[data-group="qc-local"] .sidebar-sub-items');
    let chkLink = document.getElementById("nav-checker-panel");
    if (qcSub) {
      if (!chkLink) {
        chkLink = document.createElement("a");
        chkLink.href = "#checker-panel";
        chkLink.className = "sub-nav-item";
        chkLink.id = "nav-checker-panel";
        chkLink.setAttribute("onclick", "WtrackProduction.open('checker',this);return false");
        qcSub.appendChild(chkLink);
      } else if (chkLink.parentElement !== qcSub) {
        qcSub.appendChild(chkLink);
      }
      chkLink.innerHTML = '<i class="bi bi-clipboard2-check-fill sub-icon"></i><span>Checker</span>';
    }
    document.querySelector('.sidebar-accordion-group[data-group="checker-local"]')?.remove();
    // Ensure Report Dashboard exists inside Reports group right before Laporan SPK
    const spkReportLink = document.getElementById("nav-spk-report");
    if (spkReportLink && !document.getElementById("nav-report-dashboard")) {
      const rdLink = document.createElement("a");
      rdLink.href = "#report-dashboard";
      rdLink.className = "sub-nav-item";
      rdLink.id = "nav-report-dashboard";
      rdLink.setAttribute("onclick", "WtrackProduction.open('analytics',this);return false");
      rdLink.innerHTML = '<i class="bi bi-bar-chart-line-fill sub-icon"></i><span>Report Dashboard</span>';
      spkReportLink.insertAdjacentElement("beforebegin", rdLink);
    }
  }
  function init() {
    ensureCheckerSidebarGroup();
    if (view) return;
    setTimeout(() => {
      fetchState({ lite: true })
        .then((st) => {
          reconcileMachinesWithServer(st.machines || []);
          reconcileOperatorsWithServer(st.operators || []);
          try {
            const rawLocal = localStorage.getItem("wtrack_local_trips");
            const localTrips = rawLocal ? JSON.parse(rawLocal) : [];
            if (Array.isArray(localTrips) && localTrips.length) {
              syncSjLinksToSpkServer(localTrips);
            }
          } catch {}
        })
        .catch(() => {});
    }, 300);
    const anchor = document.querySelector("#view-dashboard");
    if (!anchor) return;
    view = document.createElement("div");
    view.id = "view-production-local";
    view.className = "view-section";
    view.style.display = "none";
    frame = document.createElement("iframe");
    frame.id = "production-local-frame";
    frame.setAttribute("aria-label", "Production Plan");
    frame.allowFullscreen = true;
    frame.style.cssText =
      "display:block;width:100%;border:0;height:100dvh;min-height:600px;background:#f8fafc;";
    frame.addEventListener("load", () => {
      try {
        const lang =
          window.currentAppLanguage ||
          localStorage.getItem("wtrack_lang") ||
          "id";
        frame.contentWindow?.postMessage(
          { type: "wtrack:setLang", lang },
          location.origin,
        );
      } catch {}
    });
    view.append(frame);
    anchor.parentElement.append(view);
  }
  function open(page, el, fromChild = false) {
    if (page === "import") {
      open("pool", null, false);
      if (typeof window.openSPKImportModal === "function") {
        setTimeout(() => window.openSPKImportModal(), 50);
      }
      return;
    }
    init();
    if (!view) return;
    const route = routes[page] || routes.pool;
    activePage = page;
    if (page === "pool") {
      markPpicSeen(lastAlertState);
    } else if (page === "schedule") {
      markSchedSeen(lastAlertState);
    }
    document.querySelectorAll(".view-section").forEach((v) => {
      v.classList.remove("active");
      v.style.display = "none";
    });
    view.classList.add("active");
    view.style.display = "block";
    document
      .querySelectorAll(".nav-link-custom,.sub-nav-item")
      .forEach((n) => n.classList.remove("active"));
    const nav = el || document.getElementById("nav-" + route[0]);
    if (nav) {
      nav.classList.add("active");
      nav.closest(".sidebar-accordion-group")?.classList.add("open");
    }
    try {
      const lang =
        window.currentAppLanguage ||
        localStorage.getItem("wtrack_lang") ||
        "id";
      frame?.contentWindow?.postMessage(
        { type: "wtrack:setLang", lang },
        location.origin,
      );
    } catch {}
    window.updatePageTitleHeader?.(route[0], nav, route[2]);
    document.getElementById("esse-page-title-text").textContent = route[1];
    document.getElementById("esse-breadcrumb-current").textContent = route[1];
    try {
      const lang =
        window.currentAppLanguage ||
        localStorage.getItem("wtrack_lang") ||
        "id";
      window.translateSubtree?.(
        document.querySelector(".main-header") || document.body,
        lang,
      );
    } catch {}
    syncScheduleHeaderDate(page === "schedule");
    if (!fromChild) {
      const url = "/spk-local/?embedded=1#" + page;
      let switchedInPlace = false;
      try {
        const cw = frame.contentWindow;
        if (
          cw &&
          cw.location &&
          cw.location.pathname === "/spk-local/" &&
          cw.location.search === "?embedded=1"
        ) {
          cw.location.hash = "#" + page;
          switchedInPlace = true;
        }
      } catch {}
      if (!switchedInPlace) frame.src = url;
    }
    frame.removeAttribute("title");
    frame.setAttribute("aria-label", route[1]);
    fitWall();
    requestAnimationFrame(fitWall);
    history.replaceState(null, "", "#" + route[0]);
    document.querySelector("#sidebar")?.classList.remove("open");
    document.querySelector("#sidebar-backdrop")?.classList.remove("active");
  }
  let cachedToken = "";
  async function getToken() {
    if (cachedToken) return cachedToken;
    const res = await fetch("/spk-local/", { cache: "no-store" });
    const html = await res.text();
    const match = html.match(/name="spk-token" content="([^"]+)"/);
    cachedToken = match ? match[1] : "";
    return cachedToken;
  }
  async function fetchState({ lite = false, version = null } = {}) {
    const qs = [];
    if (lite) qs.push("lite=1");
    if (version !== null && version !== undefined) qs.push("version=" + encodeURIComponent(version));
    const url = "/spk-local/api/state" + (qs.length ? "?" + qs.join("&") : "");
    const res = await fetch(url, { cache: "no-store" });
    if (res.status === 204) return null;
    if (!res.ok) throw new Error("Gagal memuat status Production Plan lokal.");
    return res.json();
  }
  async function importDocuments(documents) {
    const token = await getToken();
    const state = await fetchState();
    const existingNums = new Set(
      (state.orders || []).map((o) =>
        String(o.number || "").trim().toLowerCase(),
      ),
    );
    const freshDocs = (documents || []).filter(
      (d) => d.number && !existingNums.has(String(d.number).trim().toLowerCase()),
    );
    if (!freshDocs.length) {
      throw new Error("Semua SPK yang dipilih sudah ada di Production Plan.");
    }
    const res = await fetch("/spk-local/api/command", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-SPK-Token": token,
      },
      body: JSON.stringify({
        action: "import",
        payload: { documents: freshDocs },
        version: state.version,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Gagal menyimpan SPK ke Production Plan.");
    }
    open("pool");
    if (frame) {
      frame.src = "/spk-local/?embedded=1&r=" + Date.now() + "#pool";
    }
    refreshAlerts();
    return {
      savedCount: freshDocs.length,
      skippedCount: (documents || []).length - freshDocs.length,
      state: data,
    };
  }
  /* --- Localhost Role Switcher ("View as ...") --- */
  const ROLE_STORAGE_KEY = "wtrack_local_view_role";
  const ROLE_DEFS = [
    {
      id: "super_admin",
      label: "View as Super Admin",
      short: "Super Admin",
      desc: "Akses penuh seluruh modul ERP",
      defaultPage: null,
      allowAll: true,
    },
    {
      id: "warehouse",
      label: "View as Warehouse",
      short: "Warehouse",
      desc: "Stok bahan, inbound, outbound, opname & master bahan",
      defaultPage: "warehouse",
      allowedIds: [
        "nav-stok-bahan",
        "nav-warehouse-inbound",
        "nav-warehouse-outbound",
        "nav-warehouse-opname",
        "nav-warehouse-realtime",
        "nav-warehouse-monitor",
        "nav-material-master",
      ],
    },
    {
      id: "production",
      label: "View as Production",
      short: "Production",
      desc: "SPK Import, Production Plan, jadwal, SKU jadi & laporan",
      defaultPage: "pool",
      allowedIds: [
        "nav-import-spk",
        "nav-production-plan",
        "nav-prod-scheduling",
        "nav-prod-view",
        "nav-warehouse-monitor",
        "nav-qc-panel",
        "nav-checker-panel",
        "nav-spk-report",
        "nav-sku-barang-jadi",
        "nav-machine-master",
        "nav-operator-master",
      ],
    },
    {
      id: "leader_production",
      label: "View as Leader Production",
      short: "Leader Production",
      desc: "Plan produksi, jadwal mesin, supervisi operator, QC, Checker & laporan SPK",
      defaultPage: "pool",
      allowedIds: [
        "nav-import-spk",
        "nav-production-plan",
        "nav-prod-scheduling",
        "nav-operator-my",
        "nav-operator-branch",
        "nav-operator-a3",
        "nav-operator-indoor",
        "nav-operator-outdoor",
        "nav-qc-panel",
        "nav-checker-panel",
        "nav-warehouse-realtime",
        "nav-warehouse-monitor",
        "nav-spk-report",
        "nav-sku-barang-jadi",
        "nav-machine-master",
        "nav-operator-master",
      ],
    },
    {
      id: "qc",
      label: "View as Petugas QC",
      short: "Petugas QC",
      desc: "Inspeksi Quality Control, scan QR & upload/ganti foto QC",
      defaultPage: "qc",
      allowedIds: ["nav-qc-panel", "nav-checker-panel"],
    },
    {
      id: "checker",
      label: "View as Checker",
      short: "Checker",
      desc: "Tabel hasil setelah Lolos QC, verifikasi packing & siap dikirim",
      defaultPage: "checker",
      allowedIds: ["nav-checker-panel"],
    },
    {
      id: "purchasing",
      label: "View as Purchasing",
      short: "Purchasing",
      desc: "Kekurangan bahan, Purchase Orders, supplier & stok realtime",
      defaultPage: "purchasing",
      allowedIds: [
        "nav-purchasing-bahan",
        "nav-purchasing-orders",
        "nav-purchasing-suppliers",
        "nav-warehouse-realtime",
      ],
    },
    {
      id: "operator",
      label: "View as Operator",
      short: "Operator",
      desc: "Tampilan khusus operator berdasarkan nama operator",
      defaultPage: "op-by-id",
      allowedIds: ["nav-operator-my"],
    },
  ];
  const OPERATOR_STORAGE_KEY = "wellen.spk.op.selectedId.v1";
  const OPERATOR_NAME_KEY = "wtrack_local_view_operator_name";
  let cachedOperators = [];

  function getSavedOperatorId() {
    try {
      return localStorage.getItem(OPERATOR_STORAGE_KEY) || "";
    } catch {
      return "";
    }
  }
  function getSavedOperatorName() {
    try {
      const id = getSavedOperatorId();
      if (id && cachedOperators.length) {
        const found = cachedOperators.find((o) => o.id === id);
        if (found?.name) return found.name;
      }
      return localStorage.getItem(OPERATOR_NAME_KEY) || "";
    } catch {
      return "";
    }
  }
  function readLocalOperatorsFallback() {
    try {
      if (
        window.OperatorMaster &&
        typeof window.OperatorMaster.read === "function"
      ) {
        const list = window.OperatorMaster.read();
        if (Array.isArray(list) && list.length) return list;
      }
      const raw = localStorage.getItem("wtrack_operators_v1");
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch {}
    return [];
  }

  function getLockedRole() {
    try {
      const locked =
        typeof window !== "undefined" ? String(window.WTRACK_LOCKED_ROLE || "").trim() : "";
      if (!locked) return null;
      const found = ROLE_DEFS.find((r) => r.id === locked && !r.disabled);
      return found ? found.id : null;
    } catch {
      return null;
    }
  }

  function getSavedRole() {
    const locked = getLockedRole();
    if (locked) return locked;
    try {
      const saved = localStorage.getItem(ROLE_STORAGE_KEY);
      const found = ROLE_DEFS.find((r) => r.id === saved && !r.disabled);
      return found ? found.id : "super_admin";
    } catch {
      return "super_admin";
    }
  }

  function injectRoleStyles() {
    if (document.getElementById("wtrack-role-switcher-css")) return;
    const style = document.createElement("style");
    style.id = "wtrack-role-switcher-css";
    style.textContent = `
      :root {
        --font-sans: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      }
      body, button, input, select, textarea { font-family: var(--font-sans) !important; }
      .table thead th, th, .sidebar-group-header .group-title, .stat-label, .badge {
        text-transform: none !important;
        letter-spacing: 0.01em !important;
      }
      .table thead th { font-size: 12px !important; font-weight: 600 !important; }
      .table tbody td { font-size: 13px !important; line-height: 1.4 !important; }
      .wtrack-role-hidden { display: none !important; }
      .wtrack-role-wrap { position: relative; display: inline-flex; align-items: center; margin-right: 4px; }
      .wtrack-role-btn {
        display: inline-flex; align-items: center; justify-content: space-between; gap: 10px;
        min-width: 196px; height: 38px; padding: 0 14px;
        background: #ffffff; color: #101828; font-family: 'Inter', system-ui, sans-serif;
        font-size: 13px; font-weight: 500; line-height: 1;
        border: 1.5px solid #D0D5DD; border-radius: 10px;
        cursor: pointer; transition: border-color .15s ease, box-shadow .15s ease, background .15s ease;
        white-space: nowrap;
      }
      .wtrack-role-btn:hover { border-color: #98A2B3; background: #FCFCFD; }
      .wtrack-role-btn.is-open,
      .wtrack-role-btn.is-scoped,
      .wtrack-role-btn:focus-visible {
        border-color: #E88B2E;
        box-shadow: 0 0 0 3px rgba(232, 139, 46, 0.22);
        outline: none;
      }
      .wtrack-role-chev {
        width: 15px; height: 15px; color: #667085; flex-shrink: 0;
        transition: transform .15s ease;
      }
      .wtrack-role-btn.is-open .wtrack-role-chev { transform: rotate(180deg); color: #CC6100; }
      .wtrack-role-menu {
        position: absolute; top: calc(100% + 6px); right: 0; z-index: 2500;
        width: 540px; max-width: calc(100vw - 24px); max-height: min(430px, 74vh);
        padding: 0; overflow: hidden;
        background: #ffffff; border: 1px solid #EAECF0; border-radius: 12px;
        box-shadow: 0 12px 28px -4px rgba(16, 24, 40, 0.14), 0 4px 10px -2px rgba(16, 24, 40, 0.06);
        display: none;
      }
      .wtrack-role-menu.open { display: grid; grid-template-columns: 240px 1fr; }
      @media (max-width: 640px) {
        .wtrack-role-menu { width: 300px; }
        .wtrack-role-menu.open { grid-template-columns: 1fr; overflow-y: auto; }
      }
      .wtrack-role-col-left {
        padding: 6px; border-right: 1px solid #EAECF0;
        max-height: min(428px, 74vh); overflow-y: auto;
      }
      .wtrack-role-col-right {
        display: flex; flex-direction: column; min-width: 0;
        padding: 6px 8px 8px; background: #FCFCFD;
        max-height: min(428px, 74vh);
      }
      .wtrack-role-op-search {
        width: 100%; height: 32px; padding: 0 10px; margin-bottom: 6px;
        border: 1px solid #D0D5DD; border-radius: 8px; background: #ffffff;
        font-size: 12.5px; color: #101828; outline: none;
      }
      .wtrack-role-op-search:focus {
        border-color: #E88B2E; box-shadow: 0 0 0 2px rgba(232, 139, 46, 0.18);
      }
      .wtrack-role-col-right .wtrack-op-sublist {
        display: flex !important; flex-direction: column; gap: 2px;
        flex: 1; min-height: 0; overflow-y: auto;
        margin: 0 !important; padding: 0 !important; border: 0 !important;
      }
      .wtrack-role-menu-head {
        padding: 5px 8px 7px; font-size: 11px; font-weight: 600;
        text-transform: none; letter-spacing: 0.02em; color: #667085;
        border-bottom: 1px solid #F2F4F7; margin-bottom: 4px;
      }
      .wtrack-role-item {
        width: 100%; text-align: left; background: transparent; border: 0;
        padding: 6px 9px; border-radius: 8px; cursor: pointer;
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        transition: background .12s ease;
      }
      .wtrack-role-item > div { min-width: 0; flex: 1; }
      .wtrack-role-item:hover:not(:disabled) { background: #F9FAFB; }
      .wtrack-role-item.active { background: #FFF7ED; }
      .wtrack-role-item:disabled { opacity: 0.55; cursor: not-allowed; }
      .wtrack-role-item-title {
        font-size: 12.5px; font-weight: 600; color: #101828; line-height: 1.25;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .wtrack-role-item.active .wtrack-role-item-title { color: #CC6100; }
      .wtrack-role-item-desc {
        font-size: 11px; color: #667085; line-height: 1.25; margin-top: 1px;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .wtrack-role-check {
        color: #CC6100; font-size: 15px; line-height: 1; margin-top: 1px; flex-shrink: 0;
      }
      .wtrack-role-badge {
        font-size: 10px; font-weight: 600; padding: 2px 7px; border-radius: 999px;
        background: #F2F4F7; color: #667085; flex-shrink: 0; margin-top: 1px;
      }
      .wtrack-nav-badge {
        margin-left: auto;
        display: inline-flex; align-items: center; justify-content: center;
        min-width: 18px; height: 18px; padding: 0 5px;
        border-radius: 999px; font-size: 10px; font-weight: 700; line-height: 1;
        flex-shrink: 0;
      }
      .wtrack-nav-badge.warn { background: #FEF0C7; color: #B54708; }
      .wtrack-nav-badge.danger { background: #FEE4E2; color: #B42318; }
      .wtrack-nav-badge.info { background: #E0F2FE; color: #026AA2; }
      .wtrack-notif-item {
        display: flex; align-items: flex-start; gap: 10px;
        width: 100%; text-align: left; background: #fff; border: 0;
        border-bottom: 1px solid #F2F4F7; padding: 10px 14px;
        cursor: pointer; transition: background .12s ease;
      }
      .wtrack-notif-item:hover { background: #FFF7ED; }
      .wtrack-notif-dot {
        width: 8px; height: 8px; border-radius: 999px; margin-top: 5px; flex-shrink: 0;
      }
      .wtrack-notif-dot.danger { background: #D92D20; }
      .wtrack-notif-dot.warn { background: #F79009; }
      .wtrack-notif-dot.info { background: #0BA5EC; }
      .wtrack-op-nav-wrap {
        margin-top: 6px; padding-top: 6px; border-top: 1px dashed rgba(148,163,184,0.35);
      }
      .wtrack-op-nav-head {
        padding: 4px 12px 4px 28px; font-size: 11px; font-weight: 700;
        text-transform: none; letter-spacing: 0.02em; color: #98A2B3;
      }
      .wtrack-op-nav-toggle {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        width: 100%; border: 0; background: transparent; cursor: pointer;
        padding: 6px 12px 6px 26px; border-radius: 8px;
        color: inherit; font-size: 12.5px; font-weight: 600; text-align: left;
        transition: background .12s ease, color .12s ease;
      }
      .wtrack-op-nav-toggle:hover { background: rgba(232,139,46,0.10); color: #CC6100; }
      .wtrack-op-nav-toggle .wtrack-op-chev {
        display: inline-block; font-size: 11px; opacity: 0.7;
        transition: transform .15s ease;
      }
      .wtrack-op-nav-toggle.is-open .wtrack-op-chev { transform: rotate(90deg); color: #CC6100; opacity: 1; }
      .wtrack-op-nav-list {
        display: none; flex-direction: column; gap: 1px;
        max-height: 220px; overflow-y: auto; margin-top: 2px;
      }
      .wtrack-op-nav-list.open { display: flex; }
      .wtrack-op-nav-item {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        padding: 6px 12px 6px 28px; border-radius: 8px; border: 0; background: transparent;
        color: inherit; font-size: 12.5px; text-align: left; cursor: pointer; width: 100%;
        transition: background .12s ease, color .12s ease;
      }
      .wtrack-op-nav-item:hover { background: rgba(232,139,46,0.10); color: #CC6100; }
      .wtrack-op-nav-item.active {
        background: rgba(232,139,46,0.16); color: #CC6100; font-weight: 600;
      }
      .wtrack-op-nav-branch {
        font-size: 10px; opacity: 0.7; flex-shrink: 0;
      }
      .wtrack-op-sublist {
        margin: 2px 0 4px 10px; padding: 4px 0 4px 8px;
        border-left: 2px solid #FED7AA;
        max-height: 210px; overflow-y: auto; display: none;
        flex-direction: column; gap: 2px;
      }
      .wtrack-op-sublist.open { display: flex; }
      .wtrack-op-subitem {
        width: 100%; text-align: left; background: transparent; border: 0;
        padding: 6px 8px; border-radius: 6px; cursor: pointer;
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        font-size: 12px; color: #344054; transition: background .12s ease;
      }
      .wtrack-op-subitem:hover { background: #FFF7ED; color: #CC6100; }
      .wtrack-op-subitem.active { background: #FFEDD5; color: #9A3412; font-weight: 600; }
      .wtrack-op-submeta { font-size: 10.5px; color: #667085; }
      .wtrack-op-branch-wrap {
        margin-top: 6px; padding-top: 6px; border-top: 1px dashed rgba(148,163,184,0.35);
      }
      .wtrack-op-branch-tree {
        display: flex; flex-direction: column; gap: 2px;
      }
      .wtrack-tree-branch-btn {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        width: 100%; text-align: left; border: 0; background: transparent;
        padding: 6px 12px 6px 26px; border-radius: 8px;
        color: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer;
        transition: background .12s ease, color .12s ease;
      }
      .wtrack-tree-branch-btn:hover { background: rgba(232,139,46,0.10); color: #CC6100; }
      .wtrack-tree-branch-btn.active { background: rgba(232,139,46,0.15); color: #CC6100; }
      .wtrack-tree-divs {
        display: none; flex-direction: column; gap: 1px;
        margin: 1px 0 3px 32px; padding-left: 8px;
        border-left: 1.5px solid rgba(148,163,184,0.35);
      }
      .wtrack-tree-divs.open { display: flex; }
      .wtrack-tree-div-btn {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        width: 100%; text-align: left; border: 0; background: transparent;
        padding: 5px 10px 5px 8px; border-radius: 7px;
        color: inherit; font-size: 12px; font-weight: 500; cursor: pointer;
        transition: background .12s ease, color .12s ease;
      }
      .wtrack-tree-div-btn:hover { background: rgba(232,139,46,0.10); color: #CC6100; }
      .wtrack-tree-div-btn.active { background: rgba(232,139,46,0.14); color: #CC6100; font-weight: 600; }
      .wtrack-tree-machines {
        display: none; flex-direction: column; gap: 1px;
        margin: 1px 0 3px 12px; padding-left: 8px;
        border-left: 1.5px dashed rgba(232,139,46,0.45);
      }
      .wtrack-tree-machines.open { display: flex; }
      .wtrack-tree-machine-btn {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        width: 100%; text-align: left; border: 0; background: transparent;
        padding: 4.5px 8px; border-radius: 6px;
        color: inherit; font-size: 11.5px; cursor: pointer;
        transition: background .12s ease, color .12s ease;
      }
      .wtrack-tree-machine-btn:hover { background: rgba(232,139,46,0.10); color: #CC6100; }
      .wtrack-tree-machine-btn.active {
        background: rgba(232,139,46,0.18); color: #CC6100; font-weight: 600;
      }
      .wtrack-tree-meta {
        font-size: 10px; opacity: 0.72; flex-shrink: 0;
      }
      .wtrack-tree-chev {
        font-size: 10px; opacity: 0.7; transition: transform .15s ease;
      }
      .wtrack-tree-chev.open { transform: rotate(90deg); }
      .wtrack-tree-opt-row {
        display: flex; align-items: center; gap: 6px;
        padding: 4px 8px; margin: 2px 0 4px;
        border-radius: 6px; cursor: pointer; user-select: none;
        font-size: 11px; font-weight: 500; color: #667085;
        background: rgba(148,163,184,0.08);
        transition: background .12s ease, color .12s ease;
      }
      .wtrack-tree-opt-row:hover {
        background: rgba(232,139,46,0.10); color: #CC6100;
      }
      .wtrack-tree-opt-row input[type="checkbox"] {
        width: 13px; height: 13px; margin: 0; accent-color: #CC6100; cursor: pointer;
      }
      .wtrack-tree-opt-row.is-on {
        background: rgba(232,139,46,0.12); color: #9A3412; font-weight: 600;
      }
    `;
    document.head.appendChild(style);
  }

  let lastAlertState = null;
  const PPIC_SEEN_KEY = "wtrack_ppic_seen_order_ids_v1";
  const SCHED_SEEN_KEY = "wtrack_sched_seen_order_ids_v1";
  function getSeenIds(storageKey) {
    try {
      const raw = localStorage.getItem(storageKey);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr.map(String) : []);
    } catch {
      return new Set();
    }
  }
  function getQueuedIdsByTarget(st, target) {
    const jobs = st?.jobs || [];
    const orders = st?.orders || [];
    const ordMap = new Map(orders.map((o) => [String(o.id), o]));
    return Array.from(
      new Set(
        jobs
          .filter((j) => {
            if (j.status !== "queue") return false;
            const ord = ordMap.get(String(j.orderId || ""));
            const needsPpic = Boolean(
              ord?.ppic?.requiresPpic && !ord?.ppic?.autoAssigned && !j.branchAssignedAt,
            );
            return target === "ppic" ? needsPpic : !needsPpic;
          })
          .map((j) => String(j.orderId || ""))
          .filter(Boolean),
      ),
    );
  }
  function markPpicSeen(st) {
    try {
      const ids = getQueuedIdsByTarget(st, "ppic");
      const seen = getSeenIds(PPIC_SEEN_KEY);
      ids.forEach((id) => seen.add(id));
      localStorage.setItem(PPIC_SEEN_KEY, JSON.stringify(ids.filter((id) => seen.has(id))));
    } catch {}
    setNavBadge("nav-production-plan", 0, "warn");
  }
  function markSchedSeen(st) {
    try {
      const ids = getQueuedIdsByTarget(st, "scheduling");
      const seen = getSeenIds(SCHED_SEEN_KEY);
      ids.forEach((id) => seen.add(id));
      localStorage.setItem(SCHED_SEEN_KEY, JSON.stringify(ids.filter((id) => seen.has(id))));
    } catch {}
    const pendingTransfer = (st?.machineTransferRequests || []).filter(
      (r) => r.status === "pending",
    ).length;
    setNavBadge("nav-prod-scheduling", pendingTransfer, pendingTransfer ? "danger" : "warn");
  }
  function setNavBadge(navId, count, tone) {
    const link = document.getElementById(navId);
    if (!link) return;
    let badge = link.querySelector(".wtrack-nav-badge");
    if (!count || count <= 0) {
      if (badge) badge.remove();
      return;
    }
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "wtrack-nav-badge";
      link.appendChild(badge);
    }
    badge.className = "wtrack-nav-badge " + (tone || "warn");
    badge.textContent = count > 99 ? "99+" : String(count);
  }

  function renderAlertsFromState(st) {
    if (!st) return;
    lastAlertState = st;
    const inv = st.inventory || [];
    window.WtrackWppOutbound = {
      summary: st.wppOutboundSummary || {},
      normalize(raw) {
        const str = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        return str.startsWith("WPP") && str.length >= 6 ? str : "";
      },
      get(raw) {
        const key = this.normalize(raw);
        return key ? this.summary[key] || null : null;
      },
    };
    const pos = st.pos || [];
    const jobs = st.jobs || [];

    const lowStockCount = inv.filter((m) => m.lowStock || m.shortage > 0).length;
    const needPoCount = inv.filter((m) => m.shortage > 0).length;
    const draftPoCount = pos.filter((p) => p.status === "draft").length;
    const pendingInboundPos = pos.filter((p) =>
      ["ordered", "partial"].includes(p.status),
    );
    const pendingInboundCount = pendingInboundPos.length;
    const ppicQueuedIds = getQueuedIdsByTarget(st, "ppic");
    const schedQueuedIds = getQueuedIdsByTarget(st, "scheduling");
    let unreadPpicCount = 0;
    if (activePage === "pool") {
      markPpicSeen(st);
      unreadPpicCount = 0;
    } else {
      const seenPpic = getSeenIds(PPIC_SEEN_KEY);
      unreadPpicCount = ppicQueuedIds.filter((id) => !seenPpic.has(id)).length;
    }
    let unreadSchedCount = 0;
    if (activePage === "schedule") {
      markSchedSeen(st);
      unreadSchedCount = 0;
    } else {
      const seenSched = getSeenIds(SCHED_SEEN_KEY);
      unreadSchedCount = schedQueuedIds.filter((id) => !seenSched.has(id)).length;
    }
    const queuedSpkCount = unreadPpicCount;
    const pendingTransferCount = (st.machineTransferRequests || []).filter(
      (r) => r.status === "pending",
    ).length;
    const schedBadgeCount = pendingTransferCount + unreadSchedCount;
    const waitingCheckerCount = jobs.filter(
      (j) =>
        j.status !== "cancelled" &&
        (j.qc?.status === "passed" || Boolean(j.qc?.scannedAt && j.qc?.photoDataUrl)) &&
        j.checker?.status !== "ready",
    ).length;

    // 1. Small numeric badges in sidebar
    setNavBadge("nav-stok-bahan", lowStockCount, "warn");
    setNavBadge("nav-warehouse-inbound", pendingInboundCount, "info");
    setNavBadge("nav-purchasing-bahan", needPoCount, "danger");
    setNavBadge("nav-purchasing-orders", draftPoCount, "warn");
    setNavBadge("nav-production-plan", queuedSpkCount, "warn");
    setNavBadge(
      "nav-prod-scheduling",
      schedBadgeCount,
      pendingTransferCount > 0 ? "danger" : "warn",
    );
    setNavBadge("nav-checker-panel", waitingCheckerCount, "info");

    // 2. Bell notification dropdown items (clickable -> jump to target page)
    const roleId = getSavedRole();
    const role = ROLE_DEFS.find((r) => r.id === roleId) || ROLE_DEFS[0];
    const allowSet = role.allowAll ? null : new Set(role.allowedIds || []);
    const canSee = (navId) => !allowSet || allowSet.has(navId);

    const items = [];
    if (pendingTransferCount > 0 && canSee("nav-prod-scheduling")) {
      items.push({
        navId: "nav-prod-scheduling",
        page: "schedule",
        tone: "danger",
        title: `${pendingTransferCount} pengajuan pindah mesin menunggu Approval Leader`,
        desc: "Klik untuk membuka Production Scheduling & setujui/tolak perpindahan mesin.",
      });
    }
    if (pendingInboundCount > 0 && canSee("nav-warehouse-inbound")) {
      items.push({
        navId: "nav-warehouse-inbound",
        page: "inbound",
        tone: "info",
        title: `${pendingInboundCount} PO menunggu penerimaan barang`,
        desc: "Klik untuk mencatat barang masuk di Warehouse → Inbound.",
      });
    }
    if (needPoCount > 0 && canSee("nav-purchasing-bahan")) {
      items.push({
        navId: "nav-purchasing-bahan",
        page: "purchasing",
        tone: "danger",
        title: `${needPoCount} bahan perlu dibuatkan PO`,
        desc: "Stok kurang untuk SPK atau di bawah stok minimum. Klik ke Purchasing.",
      });
    }
    if (draftPoCount > 0 && canSee("nav-purchasing-orders")) {
      items.push({
        navId: "nav-purchasing-orders",
        page: "purchasing-orders",
        tone: "warn",
        title: `${draftPoCount} Draft PO menunggu konfirmasi`,
        desc: "Lengkapi harga & konfirmasi agar PO berstatus Dipesan.",
      });
    }
    if (lowStockCount > 0 && canSee("nav-stok-bahan")) {
      items.push({
        navId: "nav-stok-bahan",
        page: "warehouse",
        tone: "warn",
        title: `${lowStockCount} bahan di bawah stok minimum`,
        desc: "Periksa saldo fisik & stok minimum di Warehouse → Stok Bahan.",
      });
    }
    if (queuedSpkCount > 0 && canSee("nav-production-plan")) {
      items.push({
        navId: "nav-production-plan",
        page: "pool",
        tone: "warn",
        title: `${queuedSpkCount} SPK menunggu penjadwalan`,
        desc: "Klik untuk membuka Production Plan & assign mesin.",
      });
    }

    const badgeEl = document.getElementById("notif-badge");
    const countTextEl = document.getElementById("notif-count-text");
    const listEl = document.getElementById("notif-list-container");

    if (badgeEl) {
      if (items.length > 0) {
        badgeEl.textContent = String(items.length);
        badgeEl.classList.remove("d-none");
      } else {
        badgeEl.textContent = "0";
        badgeEl.classList.add("d-none");
      }
    }
    if (countTextEl) {
      countTextEl.textContent = `${items.length} Baru`;
    }
    if (listEl) {
      if (!items.length) {
        listEl.innerHTML =
          '<div class="text-center py-4 text-muted extra-small">Tidak ada notifikasi baru.</div>';
      } else {
        listEl.innerHTML = "";
        items.forEach((it) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "wtrack-notif-item";
          btn.innerHTML = `
            <span class="wtrack-notif-dot ${it.tone}"></span>
            <div style="min-width:0;flex:1;">
              <div style="font-size:12.5px;font-weight:600;color:#101828;line-height:1.3;">${it.title}</div>
              <div style="font-size:11.5px;color:#667085;line-height:1.35;margin-top:2px;">${it.desc}</div>
            </div>
          `;
          btn.addEventListener("click", () => {
            const dd = document.getElementById("notif-dropdown");
            if (dd) {
              dd.classList.add("d-none");
              dd.style.display = "none";
            }
            open(it.page);
          });
          listEl.appendChild(btn);
        });
      }
    }
  }

  function syncOperatorActiveUI() {
    const roleId = getSavedRole();
    const activeOpId = roleId === "operator" ? getSavedOperatorId() : "";
    const activeOpName = roleId === "operator" ? getSavedOperatorName() : "";
    const labelEl = document.getElementById("wtrack-role-label");
    if (labelEl && roleId === "operator") {
      labelEl.textContent = activeOpName
        ? `View as Operator · ${activeOpName}`
        : "View as Operator";
    }
    document
      .querySelectorAll(".wtrack-op-nav-item, .wtrack-op-subitem")
      .forEach((el) => {
        el.classList.toggle("active", Boolean(activeOpId) && el.dataset.opId === activeOpId);
      });
  }

  function selectOperatorView(opId, opName, autoNavigate = true) {
    try {
      if (opId) localStorage.setItem(OPERATOR_STORAGE_KEY, opId);
      else localStorage.removeItem(OPERATOR_STORAGE_KEY);
      if (opName) localStorage.setItem(OPERATOR_NAME_KEY, opName);
      else localStorage.removeItem(OPERATOR_NAME_KEY);
    } catch {}
    applyRoleView("operator", false);
    syncOperatorActiveUI();
    renderOperatorBranchTree(cachedMachines);
    const pushOpToFrame = () => {
      try {
        if (frame?.contentWindow) {
          frame.contentWindow.postMessage(
            { type: "production:setOperator", operatorId: opId || "" },
            location.origin,
          );
        }
      } catch {}
    };
    if (autoNavigate) {
      if (activePage !== "op-by-id") {
        open("op-by-id");
      }
      pushOpToFrame();
      setTimeout(pushOpToFrame, 120);
      setTimeout(pushOpToFrame, 400);
    } else {
      pushOpToFrame();
    }
  }

  function renderOperatorMenus(operators) {
    const activeOps = (Array.isArray(operators) ? operators : [])
      .filter((o) => o && o.id && o.status !== "inactive")
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    if (activeOps.length) cachedOperators = activeOps;
    const list = cachedOperators.length
      ? cachedOperators
      : readLocalOperatorsFallback().filter((o) => o && o.id && o.status !== "inactive");

    // 1. Sidebar menu: Operator -> View as Operator (collapsible dropdown so sidebar stays compact)
    const sideWrap = document.getElementById("nav-view-as-operator-wrap");
    const sideList = document.getElementById("nav-view-as-operator-list");
    if (sideWrap && sideList) {
      let toggleBtn = sideWrap.querySelector(".wtrack-op-nav-toggle");
      if (!toggleBtn) {
        const oldHead = sideWrap.querySelector(".wtrack-op-nav-head");
        toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "wtrack-op-nav-toggle";
        toggleBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const willOpen = !sideList.classList.contains("open");
          sideList.classList.toggle("open", willOpen);
          toggleBtn.classList.toggle("is-open", willOpen);
        });
        if (oldHead) oldHead.replaceWith(toggleBtn);
        else sideWrap.insertBefore(toggleBtn, sideList);
      }
      toggleBtn.innerHTML = `<span>View as Operator <span class="wtrack-op-nav-branch">(${list.length})</span></span><span class="wtrack-op-chev">▸</span>`;
      sideList.innerHTML = "";
      list.forEach((op) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "wtrack-op-nav-item";
        b.dataset.opId = op.id;
        b.title = `View as Operator: ${op.name}${op.branch ? " (" + op.branch + ")" : ""}`;
        b.innerHTML = `
          <span style="display:inline-flex;align-items:center;gap:7px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            <i class="bi bi-person-circle" style="font-size:12px;opacity:0.8;flex-shrink:0;"></i>
            <span style="overflow:hidden;text-overflow:ellipsis;">${op.name}</span>
          </span>
          ${op.branch ? `<span class="wtrack-op-nav-branch">${op.branch}</span>` : ""}
        `;
        b.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          selectOperatorView(op.id, op.name, true);
        });
        sideList.appendChild(b);
      });
    }

    // 2. Top-bar Role Switcher sublist under "View as Operator"
    const topSub = document.getElementById("wtrack-role-op-sublist");
    if (topSub) {
      topSub.innerHTML = "";
      if (!list.length) {
        topSub.innerHTML =
          '<div style="padding:6px 8px;font-size:11.5px;color:#667085;">Belum ada data operator.</div>';
      } else {
        list.forEach((op) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "wtrack-op-subitem";
          b.dataset.opId = op.id;
          b.innerHTML = `
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${op.name}</span>
            <span class="wtrack-op-submeta">${op.branch || op.id}</span>
          `;
          b.addEventListener("click", (e) => {
            e.stopPropagation();
            const menu = document.querySelector("#wtrack-role-switcher .wtrack-role-menu");
            const trig = document.getElementById("wtrack-role-trigger");
            if (menu) menu.classList.remove("open");
            if (trig) {
              trig.classList.remove("is-open");
              trig.setAttribute("aria-expanded", "false");
            }
            selectOperatorView(op.id, op.name, true);
          });
          topSub.appendChild(b);
        });
      }
    }
    syncOperatorActiveUI();
  }

  const TREE_FILTER_KEY = "wellen.spk.op.treeFilter.v1";
  const DM1_NO_SUBCAT_KEY = "wtrack_dm1_no_subcat_v1";
  let cachedMachines = [];
  const openBranches = new Set();
  const openDivisions = new Set();

  function isDm1NoSubcat() {
    try {
      return localStorage.getItem(DM1_NO_SUBCAT_KEY) === "1";
    } catch {
      return false;
    }
  }

  function setDm1NoSubcat(enabled, notifyFrame = true) {
    const val = Boolean(enabled);
    try {
      localStorage.setItem(DM1_NO_SUBCAT_KEY, val ? "1" : "0");
    } catch {}
    if (val) {
      const cur = getSavedTreeFilter();
      if (cur.branch === "DM 1" && cur.division) {
        selectOperatorTreeFilter(
          {
            branch: "DM 1",
            division: "",
            divisionLabel: "",
            machineId: cur.machineId || "",
            machineName: cur.machineName || "",
          },
          activePage === "op-branch",
        );
      }
    }
    if (notifyFrame && frame?.contentWindow) {
      try {
        frame.contentWindow.postMessage(
          { type: "production:dm1NoSubcatChanged", enabled: val },
          location.origin,
        );
      } catch {}
    }
    renderOperatorBranchTree(cachedMachines);
  }

  function readLocalMachinesFallback() {
    try {
      if (
        window.MachineMaster &&
        typeof window.MachineMaster.read === "function"
      ) {
        const list = window.MachineMaster.read();
        if (Array.isArray(list) && list.length) return list;
      }
      const raw = localStorage.getItem("wtrack_machines_v1");
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch {}
    return [];
  }

  function resolveMachineDivision(m) {
    const raw = `${m?.category || ""} ${m?.name || ""}`.toLowerCase();
    if (/\b(a3|digital\s*offset|indigo)\b/.test(raw)) {
      return { key: "A3", label: "Divisi A3" };
    }
    if (/\b(indoor)\b/.test(raw)) {
      return { key: "Indoor", label: "Divisi Indoor" };
    }
    if (/\b(outdoor)\b/.test(raw)) {
      return { key: "Outdoor", label: "Divisi Outdoor" };
    }
    if (/\b(flatbed|uv)\b/.test(raw)) {
      return { key: "UV & Flatbed", label: "Divisi UV & Flatbed" };
    }
    if (/\b(laser|cutting|plotter)\b/.test(raw)) {
      return { key: "Laser & Cutting", label: "Divisi Laser & Cutting" };
    }
    if (/\b(finishing|proofing|seaming)\b/.test(raw)) {
      return { key: "Finishing & Proofing", label: "Divisi Finishing & Proofing" };
    }
    const cat = String(m?.category || "").trim();
    if (!cat) return { key: "Tanpa Sub Kategori", label: "Tanpa Sub Kategori" };
    return { key: cat, label: "Divisi " + cat };
  }

  function getSavedTreeFilter() {
    try {
      const raw = localStorage.getItem(TREE_FILTER_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function syncTreeActiveUI() {
    const cur = activePage === "op-branch" ? getSavedTreeFilter() : {};
    document.querySelectorAll(".wtrack-tree-branch-btn").forEach((el) => {
      const match =
        Boolean(cur.branch) &&
        el.dataset.branch === cur.branch &&
        !cur.division &&
        !cur.machineId;
      el.classList.toggle("active", match);
    });
    document.querySelectorAll(".wtrack-tree-div-btn").forEach((el) => {
      const match =
        Boolean(cur.branch && cur.division) &&
        el.dataset.branch === cur.branch &&
        el.dataset.division === cur.division &&
        !cur.machineId;
      el.classList.toggle("active", match);
    });
    document.querySelectorAll(".wtrack-tree-machine-btn").forEach((el) => {
      const match =
        Boolean(cur.machineId) && el.dataset.machineId === cur.machineId;
      el.classList.toggle("active", match);
    });
  }

  function selectOperatorTreeFilter(nextFilter, autoNavigate = true) {
    const clean = {
      branch: nextFilter.branch || "",
      division: nextFilter.division || "",
      divisionLabel: nextFilter.divisionLabel || "",
      machineId: nextFilter.machineId || "",
      machineName: nextFilter.machineName || "",
    };
    try {
      localStorage.setItem(TREE_FILTER_KEY, JSON.stringify(clean));
    } catch {}
    const titleParts = ["Operator"];
    if (clean.branch) titleParts.push(clean.branch);
    if (clean.divisionLabel) titleParts.push(clean.divisionLabel);
    if (clean.machineName) titleParts.push(clean.machineName);
    const fullTitle = titleParts.join(" · ");

    if (autoNavigate) {
      if (activePage === "op-branch" && frame?.contentWindow) {
        frame.contentWindow.postMessage(
          { type: "production:setOperatorTreeFilter", filter: clean },
          location.origin,
        );
      } else {
        open("op-branch");
      }
      const tEl = document.getElementById("esse-page-title-text");
      const bEl = document.getElementById("esse-breadcrumb-current");
      if (tEl) tEl.textContent = fullTitle;
      if (bEl) bEl.textContent = fullTitle;
    }
    syncTreeActiveUI();
  }

  function renderOperatorBranchTree(machines) {
    const activeMachines = (Array.isArray(machines) ? machines : []).filter(
      (m) => m && m.id && m.status !== "inactive",
    );
    if (activeMachines.length) cachedMachines = activeMachines;
    const rawList = cachedMachines.length
      ? cachedMachines
      : readLocalMachinesFallback().filter(
          (m) => m && m.id && m.status !== "inactive",
        );
    let list = rawList;
    if (getSavedRole() === "operator") {
      const opId = getSavedOperatorId();
      const opObj = (cachedOperators.length ? cachedOperators : readLocalOperatorsFallback()).find(
        (o) => o && o.id === opId,
      );
      const handled = Array.isArray(opObj?.machines)
        ? new Set(opObj.machines.map((mn) => String(mn || "").trim().toLowerCase()).filter(Boolean))
        : new Set();
      list = handled.size
        ? rawList.filter((m) => handled.has(String(m?.name || "").trim().toLowerCase()))
        : [];
    }

    const treeRoot = document.getElementById("nav-operator-branch-tree");
    if (!treeRoot) return;
    treeRoot.innerHTML = "";

    const branchOrder = ["DM 1", "DM 2", "DM 3", "Cikokol"];
    const byBranch = new Map();
    list.forEach((m) => {
      const br = String(m.branch || "DM 2").trim();
      if (!byBranch.has(br)) byBranch.set(br, []);
      byBranch.get(br).push(m);
    });
    const orderedBranches = [
      ...branchOrder.filter((b) => byBranch.has(b)),
      ...[...byBranch.keys()].filter((b) => !branchOrder.includes(b)),
    ];

    orderedBranches.forEach((br) => {
      const brMachines = byBranch.get(br) || [];
      const byDiv = new Map();
      brMachines.forEach((m) => {
        const div = resolveMachineDivision(m);
        if (!byDiv.has(div.key)) {
          byDiv.set(div.key, { ...div, machines: [] });
        }
        byDiv.get(div.key).machines.push(m);
      });

      const brWrap = document.createElement("div");
      const brBtn = document.createElement("button");
      brBtn.type = "button";
      brBtn.className = "wtrack-tree-branch-btn";
      brBtn.dataset.branch = br;
      const isBrOpen = openBranches.has(br);
      brBtn.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:6px;min-width:0;">
          <i class="bi bi-chevron-right wtrack-tree-chev ${isBrOpen ? "open" : ""}"></i>
          <i class="bi bi-building" style="font-size:11.5px;opacity:0.8;"></i>
          <span>${br}</span>
        </span>
        <span class="wtrack-tree-meta">${brMachines.length} mesin</span>
      `;

      const divsContainer = document.createElement("div");
      divsContainer.className = "wtrack-tree-divs" + (isBrOpen ? " open" : "");

      brBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const willOpen = !divsContainer.classList.contains("open");
        divsContainer.classList.toggle("open", willOpen);
        brBtn.querySelector(".wtrack-tree-chev")?.classList.toggle("open", willOpen);
        if (willOpen) openBranches.add(br);
        else openBranches.delete(br);
        selectOperatorTreeFilter({ branch: br }, true);
      });

      const dm1Flat = br === "DM 1";

      if (dm1Flat) {
        brMachines.forEach((m) => {
          const mBtn = document.createElement("button");
          mBtn.type = "button";
          mBtn.className = "wtrack-tree-machine-btn";
          mBtn.dataset.machineId = m.id;
          mBtn.title = `${m.name} (${br})`;
          mBtn.innerHTML = `
            <span style="display:inline-flex;align-items:center;gap:5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              <i class="bi bi-printer" style="font-size:10.5px;opacity:0.75;flex-shrink:0;"></i>
              <span style="overflow:hidden;text-overflow:ellipsis;">${m.name}</span>
            </span>
          `;
          mBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            selectOperatorTreeFilter(
              {
                branch: br,
                division: "",
                divisionLabel: "",
                machineId: m.id,
                machineName: m.name,
              },
              true,
            );
          });
          divsContainer.appendChild(mBtn);
        });
      } else {
        byDiv.forEach((divInfo) => {
          const divKeyId = `${br}::${divInfo.key}`;
          const isDivOpen = openDivisions.has(divKeyId);
          const divWrap = document.createElement("div");
          const divBtn = document.createElement("button");
          divBtn.type = "button";
          divBtn.className = "wtrack-tree-div-btn";
          divBtn.dataset.branch = br;
          divBtn.dataset.division = divInfo.key;
          divBtn.innerHTML = `
            <span style="display:inline-flex;align-items:center;gap:6px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              <i class="bi bi-chevron-right wtrack-tree-chev ${isDivOpen ? "open" : ""}"></i>
              <span style="overflow:hidden;text-overflow:ellipsis;">${divInfo.label}</span>
            </span>
            <span class="wtrack-tree-meta">${divInfo.machines.length}</span>
          `;

          const mContainer = document.createElement("div");
          mContainer.className = "wtrack-tree-machines" + (isDivOpen ? " open" : "");

          divBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const willOpen = !mContainer.classList.contains("open");
            mContainer.classList.toggle("open", willOpen);
            divBtn.querySelector(".wtrack-tree-chev")?.classList.toggle("open", willOpen);
            if (willOpen) openDivisions.add(divKeyId);
            else openDivisions.delete(divKeyId);
            selectOperatorTreeFilter(
              {
                branch: br,
                division: divInfo.key,
                divisionLabel: divInfo.label,
              },
              true,
            );
          });

          divInfo.machines.forEach((m) => {
            const mBtn = document.createElement("button");
            mBtn.type = "button";
            mBtn.className = "wtrack-tree-machine-btn";
            mBtn.dataset.machineId = m.id;
            mBtn.title = `${m.name} (${br} · ${divInfo.label})`;
            mBtn.innerHTML = `
              <span style="display:inline-flex;align-items:center;gap:5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                <i class="bi bi-printer" style="font-size:10.5px;opacity:0.75;flex-shrink:0;"></i>
                <span style="overflow:hidden;text-overflow:ellipsis;">${m.name}</span>
              </span>
            `;
            mBtn.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
              selectOperatorTreeFilter(
                {
                  branch: br,
                  division: divInfo.key,
                  divisionLabel: divInfo.label,
                  machineId: m.id,
                  machineName: m.name,
                },
                true,
              );
            });
            mContainer.appendChild(mBtn);
          });

          divWrap.appendChild(divBtn);
          divWrap.appendChild(mContainer);
          divsContainer.appendChild(divWrap);
        });
      }

      brWrap.appendChild(brBtn);
      brWrap.appendChild(divsContainer);
      treeRoot.appendChild(brWrap);
    });
    syncTreeActiveUI();
  }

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
  function machineListSig(list) {
    if (!Array.isArray(list)) return "";
    return JSON.stringify(
      list
        .filter((m) => m && m.id && m.status !== "inactive")
        .map((m) => [m.id, m.code || "", m.name || "", m.branch || "", m.category || "", m.status || ""]),
    );
  }
  function writeLocalMachinesFromServer(serverMachines) {
    const activeList = (Array.isArray(serverMachines) ? serverMachines : []).filter(
      (m) => m && m.id && m.status !== "inactive",
    );
    if (!activeList.length) return;
    try {
      const json = JSON.stringify(activeList);
      localStorage.setItem("wtrack_machines_v1", json);
      if (localStorage.getItem("wtrack_sandbox_v1:wtrack_machines_v1") !== null) {
        localStorage.setItem("wtrack_sandbox_v1:wtrack_machines_v1", json);
      }
    } catch (_) {}
    if (window.MachineMaster && typeof window.MachineMaster.render === "function") {
      try {
        window.MachineMaster.render();
      } catch (_) {}
    }
  }
  let lastReconciledMachinePushSig = "";
  function reconcileMachinesWithServer(serverMachines) {
    const sList = (Array.isArray(serverMachines) ? serverMachines : []).filter(
      (m) => m && m.id && m.status !== "inactive",
    );
    const lList = readLocalMachinesFallback().filter(
      (m) => m && m.id && m.status !== "inactive",
    );
    const serverCustom = sList.length > 0 && !isDefaultMachineSeed(sList);
    const localCustom = lList.length > 0 && !isDefaultMachineSeed(lList);
    if (serverCustom) {
      if (machineListSig(lList) !== machineListSig(sList)) {
        writeLocalMachinesFromServer(sList);
      }
      renderOperatorBranchTree(sList);
      return sList;
    }
    if (localCustom) {
      const sig = machineListSig(lList);
      if (sig !== lastReconciledMachinePushSig) {
        lastReconciledMachinePushSig = sig;
        syncMachinesToSpkServer({ machines: lList });
      }
      renderOperatorBranchTree(lList);
      return lList;
    }
    const chosen = sList.length ? sList : lList;
    renderOperatorBranchTree(chosen);
    return chosen;
  }

  function mergeMasterMachines(serverMachines) {
    const sList = (Array.isArray(serverMachines) ? serverMachines : []).filter(
      (m) => m && m.id && m.status !== "inactive",
    );
    if (sList.length && !isDefaultMachineSeed(sList)) return sList;
    const localList = readLocalMachinesFallback();
    if (!localList.length) return sList;
    const serverById = new Map(sList.map((m) => [m.id, m]));
    return localList
      .filter((lm) => lm && lm.id && lm.status !== "inactive")
      .map((lm) => {
        const sm = serverById.get(lm.id);
        return sm ? { ...sm, ...lm } : lm;
      });
  }

  async function syncMachinesToSpkServer(detail) {
    const machines = Array.isArray(detail?.machines)
      ? detail.machines
      : readLocalMachinesFallback();
    renderOperatorBranchTree(machines);
    try {
      const token = await getToken();
      const postSync = async () => {
        const state = await fetchState();
        return fetch("/spk-local/api/command", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-SPK-Token": token,
          },
          body: JSON.stringify({
            action: "syncMachines",
            payload: {
              machines,
              renamed:
                detail && detail.oldName && detail.newName
                  ? { id: detail.id || "", oldName: detail.oldName, newName: detail.newName }
                  : null,
            },
            version: state.version,
          }),
        });
      };
      let res = await postSync();
      if (res.status === 409) {
        await postSync();
      }
    } catch (_) {}
    if (frame && frame.contentWindow) {
      try {
        frame.contentWindow.postMessage(
          { type: "spk:machineMasterUpdated", detail: detail || {} },
          location.origin,
        );
      } catch (_) {}
    }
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
  function isDefaultOperatorSeed(list) {
    if (!Array.isArray(list) || !list.length) return true;
    return (
      list.length === DEFAULT_SEED_OP_NAMES.size &&
      list.every((o) =>
        DEFAULT_SEED_OP_NAMES.has(String(o?.name || "").trim().toLowerCase()),
      )
    );
  }
  function operatorListSig(list) {
    if (!Array.isArray(list)) return "";
    return JSON.stringify(
      list.map((o) => [
        o?.id || "",
        o?.name || "",
        o?.branch || "",
        o?.shift || "",
        o?.status || "",
        Array.isArray(o?.machines) ? o.machines : [],
      ]),
    );
  }
  function writeLocalOperatorsFromServer(serverOps) {
    if (!Array.isArray(serverOps) || !serverOps.length) return;
    try {
      const json = JSON.stringify(serverOps);
      localStorage.setItem("wtrack_operators_v1", json);
      if (localStorage.getItem("wtrack_sandbox_v1:wtrack_operators_v1") !== null) {
        localStorage.setItem("wtrack_sandbox_v1:wtrack_operators_v1", json);
      }
    } catch (_) {}
    if (window.OperatorMaster && typeof window.OperatorMaster.render === "function") {
      try {
        window.OperatorMaster.render();
      } catch (_) {}
    }
  }
  let lastReconciledOpPushSig = "";
  function reconcileOperatorsWithServer(serverOps) {
    const sOps = Array.isArray(serverOps) ? serverOps : [];
    const lOps = readLocalOperatorsFallback();
    const serverCustom = sOps.length > 0 && !isDefaultOperatorSeed(sOps);
    const localCustom = lOps.length > 0 && !isDefaultOperatorSeed(lOps);
    if (serverCustom) {
      if (operatorListSig(lOps) !== operatorListSig(sOps)) {
        writeLocalOperatorsFromServer(sOps);
      }
      renderOperatorMenus(sOps);
      return sOps;
    }
    if (localCustom) {
      const sig = operatorListSig(lOps);
      if (sig !== lastReconciledOpPushSig) {
        lastReconciledOpPushSig = sig;
        syncOperatorsToSpkServer({ operators: lOps });
      }
      renderOperatorMenus(lOps);
      return lOps;
    }
    const chosen = sOps.length ? sOps : lOps;
    renderOperatorMenus(chosen);
    return chosen;
  }

  async function syncOperatorsToSpkServer(detail) {
    const operators = Array.isArray(detail?.operators)
      ? detail.operators
      : readLocalOperatorsFallback();
    if (!operators.length) return;
    renderOperatorMenus(operators);
    try {
      const token = await getToken();
      const postCmd = async (action, payload) => {
        const state = await fetchState();
        let res = await fetch("/spk-local/api/command", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-SPK-Token": token,
          },
          body: JSON.stringify({ action, payload, version: state.version }),
        });
        if (res.status === 409) {
          const fresh = await fetchState();
          res = await fetch("/spk-local/api/command", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-SPK-Token": token,
            },
            body: JSON.stringify({ action, payload, version: fresh.version }),
          });
        }
        return res;
      };
      let res = await postCmd("syncOperators", { operators });
      if (!res.ok) {
        await postCmd("syncMasters", { operators, replace: true });
      }
    } catch (_) {}
    if (frame && frame.contentWindow) {
      try {
        frame.contentWindow.postMessage(
          { type: "spk:operatorMasterUpdated", detail: detail || {} },
          location.origin,
        );
      } catch (_) {}
    }
  }

  window.addEventListener("wtrack:machine-master-updated", (e) => {
    syncMachinesToSpkServer(e.detail || {});
  });
  window.addEventListener("wtrack:operator-master-updated", (e) => {
    syncOperatorsToSpkServer(e.detail || {});
  });

  async function refreshAlerts() {
    try {
      const st = await fetchState({
        lite: true,
        version: lastAlertState?.version ?? null,
      });
      if (!st) return;
      reconcileOperatorsWithServer(st.operators || []);
      reconcileMachinesWithServer(st.machines || []);
      renderAlertsFromState(st);
    } catch {
      renderOperatorMenus(readLocalOperatorsFallback());
      renderOperatorBranchTree(readLocalMachinesFallback());
    }
  }

  function applyRoleView(roleId, autoNavigate) {
    const locked = getLockedRole();
    if (locked) roleId = locked;
    const role = ROLE_DEFS.find((r) => r.id === roleId && !r.disabled) || ROLE_DEFS[0];
    if (!locked) {
      try {
        localStorage.setItem(ROLE_STORAGE_KEY, role.id);
      } catch {}
    }

    const sidebar = document.getElementById("sidebar");
    if (sidebar) {
      const topLinks = sidebar.querySelectorAll(":scope > nav > a.nav-link-custom, .sidebar-nav > a.nav-link-custom, #nav-dashboard, #nav-settings");
      const groups = sidebar.querySelectorAll(".sidebar-accordion-group");

      if (role.allowAll) {
        sidebar.querySelectorAll(".wtrack-role-hidden").forEach((el) => {
          el.classList.remove("wtrack-role-hidden");
        });
      } else {
        const allowSet = new Set(role.allowedIds || []);
        topLinks.forEach((a) => {
          if (a.id === "nav-logout" || a.id === "nav-install-pwa") return;
          a.classList.toggle("wtrack-role-hidden", !allowSet.has(a.id));
        });
        groups.forEach((grp) => {
          const items = grp.querySelectorAll("a.sub-nav-item");
          let visibleCount = 0;
          items.forEach((a) => {
            if (a.id === "nav-logout" || a.id === "nav-install-pwa") return;
            const show = allowSet.has(a.id);
            a.classList.toggle("wtrack-role-hidden", !show);
            if (show) visibleCount++;
          });
          grp.classList.toggle("wtrack-role-hidden", visibleCount === 0);
          if (visibleCount > 0) grp.classList.add("open");
        });
        sidebar
          .querySelectorAll(".wtrack-op-branch-wrap, .wtrack-op-nav-wrap")
          .forEach((el) => {
            el.classList.toggle("wtrack-role-hidden", role.id === "operator");
          });
      }
    }

    // Hide data-management banner for locked/scoped login roles
    if (locked) {
      const sandboxBanner = document.getElementById("local-sandbox-banner");
      if (sandboxBanner) sandboxBanner.style.setProperty("display", "none", "important");
      const profileName = document.getElementById("profile-name");
      if (profileName && window.WTRACK_AUTH_USER?.username) {
        profileName.innerText = `${role.short} (${window.WTRACK_AUTH_USER.username})`;
      }
    }

    // Update dropdown button label & active item state
    const btnEl = document.getElementById("wtrack-role-trigger");
    const labelEl = document.getElementById("wtrack-role-label");
    if (labelEl) {
      if (role.id === "operator") {
        const opName = getSavedOperatorName();
        labelEl.textContent = opName
          ? `View as Operator · ${opName}`
          : role.label;
      } else {
        labelEl.textContent = role.label;
      }
    }
    if (btnEl) btnEl.classList.toggle("is-scoped", role.id !== "super_admin");

    document.querySelectorAll(".wtrack-role-item").forEach((item) => {
      const isActive = item.dataset.role === role.id;
      item.classList.toggle("active", isActive);
      const check = item.querySelector(".wtrack-role-check");
      if (check) check.style.display = isActive ? "inline" : "none";
    });
    const opSub = document.getElementById("wtrack-role-op-sublist");
    if (opSub) opSub.classList.toggle("open", role.id === "operator");
    syncOperatorActiveUI();
    if (frame?.contentWindow) {
      try {
        frame.contentWindow.postMessage(
          { type: "production:roleChanged", roleId: role.id },
          location.origin,
        );
      } catch {}
    }

    if (lastAlertState) renderAlertsFromState(lastAlertState);
    if (autoNavigate && role.defaultPage) {
      open(role.defaultPage);
    }
  }

  function mountRoleSwitcher() {
    if (document.getElementById("wtrack-role-switcher")) return;
    const headerActions = document.querySelector(".top-header .header-actions");
    if (!headerActions) return;
    injectRoleStyles();

    const wrap = document.createElement("div");
    wrap.id = "wtrack-role-switcher";
    wrap.className = "wtrack-role-wrap";

    const locked = getLockedRole();
    if (locked) {
      const roleObj = ROLE_DEFS.find((r) => r.id === locked) || ROLE_DEFS[0];
      const badge = document.createElement("span");
      badge.className = "wtrack-role-btn is-scoped";
      badge.style.cursor = "default";
      const uname = window.WTRACK_AUTH_USER?.username || locked;
      badge.textContent = `${roleObj.short} · ${uname}`;
      wrap.appendChild(badge);
      headerActions.insertBefore(wrap, headerActions.firstChild);
      renderOperatorMenus(readLocalOperatorsFallback());
      renderOperatorBranchTree(readLocalMachinesFallback());
      applyRoleView(locked, true);
      return;
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "wtrack-role-trigger";
    btn.className = "wtrack-role-btn";
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = `<span id="wtrack-role-label">View as Super Admin</span><svg class="wtrack-role-chev" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 7.5L10 12l4.5-4.5"/></svg>`;

    const menu = document.createElement("div");
    menu.className = "wtrack-role-menu";
    menu.setAttribute("role", "listbox");

    const leftCol = document.createElement("div");
    leftCol.className = "wtrack-role-col-left";
    leftCol.innerHTML = `<div class="wtrack-role-menu-head">Pilih Role (Localhost)</div>`;

    const rightCol = document.createElement("div");
    rightCol.className = "wtrack-role-col-right";
    rightCol.innerHTML = `<div class="wtrack-role-menu-head">Pilih Operator</div>`;

    const opSearch = document.createElement("input");
    opSearch.type = "search";
    opSearch.id = "wtrack-role-op-search";
    opSearch.className = "wtrack-role-op-search";
    opSearch.placeholder = "Cari nama operator / cabang…";
    opSearch.addEventListener("click", (e) => e.stopPropagation());
    opSearch.addEventListener("input", () => {
      const q = opSearch.value.trim().toLowerCase();
      const subEl = document.getElementById("wtrack-role-op-sublist");
      if (!subEl) return;
      Array.from(subEl.children).forEach((child) => {
        const txt = (child.textContent || "").toLowerCase();
        child.style.display = !q || txt.includes(q) ? "" : "none";
      });
    });

    const sub = document.createElement("div");
    sub.id = "wtrack-role-op-sublist";
    sub.className = "wtrack-op-sublist open";

    rightCol.appendChild(opSearch);
    rightCol.appendChild(sub);

    ROLE_DEFS.forEach((r) => {
      const opt = document.createElement("button");
      opt.type = "button";
      opt.className = "wtrack-role-item";
      opt.dataset.role = r.id;
      if (r.disabled) opt.disabled = true;
      opt.innerHTML = `
        <div>
          <div class="wtrack-role-item-title">${r.label}</div>
          <div class="wtrack-role-item-desc" title="${r.desc}">${r.desc}</div>
        </div>
        ${
          r.disabled
            ? `<span class="wtrack-role-badge">${r.badge || "Next"}</span>`
            : `<span class="wtrack-role-check" style="display:none">✓</span>`
        }
      `;
      if (!r.disabled) {
        if (r.id === "operator") {
          opt.addEventListener("click", (e) => {
            e.stopPropagation();
            if (!sub.children.length) renderOperatorMenus(cachedOperators);
            opSearch.focus();
          });
        } else {
          opt.addEventListener("click", (e) => {
            e.stopPropagation();
            closeMenu();
            applyRoleView(r.id, true);
          });
        }
      }
      leftCol.appendChild(opt);
    });

    menu.appendChild(leftCol);
    menu.appendChild(rightCol);

    function closeMenu() {
      menu.classList.remove("open");
      btn.classList.remove("is-open");
      btn.setAttribute("aria-expanded", "false");
    }

    function closeAllDropdowns(target) {
      if (!target || !wrap.contains(target)) closeMenu();
      document.querySelectorAll(".dropdown-menu.show, .dropdown-menu.open").forEach((el) => {
        const parent = el.closest(".dropdown, .btn-group") || el.parentElement;
        if (!target || !parent || !parent.contains(target)) {
          el.classList.remove("show", "open");
          const toggler = parent && parent.querySelector('[aria-expanded="true"]');
          if (toggler) toggler.setAttribute("aria-expanded", "false");
        }
      });
    }

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = !menu.classList.contains("open");
      menu.classList.toggle("open", willOpen);
      btn.classList.toggle("is-open", willOpen);
      btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
      if (willOpen && !sub.children.length) {
        renderOperatorMenus(cachedOperators);
      }
    });

    document.addEventListener("pointerdown", (e) => {
      closeAllDropdowns(e.target);
    }, true);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAllDropdowns(null);
    });
    window.addEventListener("blur", () => {
      closeAllDropdowns(null);
    });
    window.addEventListener("message", (e) => {
      if (e.origin !== location.origin) return;
      if (e.data?.type === "spk:iframePointerDown") {
        closeAllDropdowns(null);
      } else if (e.data?.type === "production:dm1NoSubcatChanged") {
        openBranches.add("DM 1");
        setDm1NoSubcat(Boolean(e.data.enabled), false);
      }
    });
    window.addEventListener("storage", (e) => {
      if (e.key === DM1_NO_SUBCAT_KEY) {
        renderOperatorBranchTree(cachedMachines);
      }
    });

    wrap.appendChild(btn);
    wrap.appendChild(menu);
    headerActions.insertBefore(wrap, headerActions.firstChild);

    renderOperatorMenus(readLocalOperatorsFallback());
    renderOperatorBranchTree(readLocalMachinesFallback());
    // Apply persisted role on load (without overriding explicit URL hash)
    const initialRole = getSavedRole();
    applyRoleView(initialRole, false);
  }

  async function syncSjLinksToSpkServer(trips) {
    const list = Array.isArray(trips) ? trips : [];
    const withWpp = list
      .map((t) => {
        if (!t) return null;
        const rawWpp =
          t.wppKey ||
          t.invoice ||
          t.spkNumber ||
          t.destinations?.[0]?.wppKey ||
          t.destinations?.[0]?.invoice ||
          "";
        const norm = String(rawWpp || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (!norm.startsWith("WPP") || norm.length < 6) return null;
        const sjNumber = String(
          t.sjNumber || t.noSJ || t.destinations?.[0]?.sjNumber || t.destinations?.[0]?.noSJ || "",
        ).trim();
        if (!sjNumber) return null;
        return {
          id: t.id || `${norm}|${sjNumber}`,
          sjNumber,
          wppKey: norm,
          invoice: t.invoice || rawWpp,
          customer: t.customer || t.clientName || "",
          status: t.status || "pool",
          importedAt: t.importedAt || new Date().toISOString(),
        };
      })
      .filter(Boolean);
    if (!withWpp.length) return;
    try {
      const token = await getToken();
      const postSync = async () => {
        const state = await fetchState({ lite: true });
        return fetch("/spk-local/api/command", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-SPK-Token": token,
          },
          body: JSON.stringify({
            action: "syncSjLinks",
            payload: { trips: withWpp },
            version: state.version,
          }),
        });
      };
      let res = await postSync();
      if (res.status === 409) await postSync();
      try {
        localStorage.setItem("wtrack_spk_live_sync_ts", String(Date.now()));
      } catch {}
    } catch (_) {}
  }

  window.WtrackProduction = {
    open,
    importDocuments,
    fetchState,
    syncSjLinks: syncSjLinksToSpkServer,
    setViewRole: (roleId) => applyRoleView(roleId, true),
    getViewRole: getSavedRole,
    selectOperatorView,
  };
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || e.source !== frame?.contentWindow)
      return;
    if (e.data?.type === "production:stateChanged") {
      refreshAlerts();
      return;
    }
    if (e.data?.type === "production:operatorSelected") {
      if (e.data.operatorId) {
        selectOperatorView(e.data.operatorId, e.data.operatorName || "", false);
      }
      return;
    }
    if (e.data?.type === "production:openImportModal") {
      if (typeof window.openSPKImportModal === "function")
        window.openSPKImportModal();
      return;
    }
    if (e.data?.type === "production:navigate" && routes[e.data.page])
      open(e.data.page, null, true);
    if (e.data?.type === "production:height")
      fitWall();
  });
  const start = () => {
    init();
    mountRoleSwitcher();
    refreshAlerts();
    setInterval(refreshAlerts, 30000);
    const key = location.hash.slice(1);
    const page = Object.keys(routes).find((p) => routes[p][0] === key);
    if (page) {
      open(page);
    } else {
      const savedRole = getSavedRole();
      const roleDef = ROLE_DEFS.find((r) => r.id === savedRole);
      if (roleDef && roleDef.defaultPage) {
        open(roleDef.defaultPage);
        if (getLockedRole()) {
          setTimeout(() => open(roleDef.defaultPage), 200);
        }
      }
    }
  };
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", start);
  else start();
})();
