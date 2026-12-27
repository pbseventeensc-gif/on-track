// Sidebar additions exist only in HTML served by the localhost SPK sandbox.
const nav = (id, label, page, icon) =>
  `<a href="#${id}" class="sub-nav-item" id="nav-${id}" onclick="WtrackProduction.open('${page}',this);return false"><i class="bi ${icon} sub-icon"></i><span>${label}</span></a>`;
const group = (id, label, icon, items) =>
  `<div class="sidebar-accordion-group open" data-group="${id}"><div class="sidebar-group-header" onclick="toggleSidebarGroup('${id}')"><div class="d-flex align-items-center"><i class="bi ${icon} group-icon"></i><span class="group-title">${label}</span></div><i class="bi bi-chevron-down chevron-icon"></i></div><div class="sidebar-sub-items">${items}</div></div>`;
function decorateShell(html) {
  const replace = (id, page) => {
    const re = new RegExp('(id="' + id + '"[^>]*onclick=")[^"]*(")');
    html = html.replace(re, `$1WtrackProduction.open('${page}',this)$2`);
  };
  replace("nav-prod-scheduling", "schedule");
  replace("nav-prod-view", "view");
  replace("nav-spk", "pool");
  replace("nav-warehouse-master", "warehouse");
  html = html.replace(
    /(<a[^>]*id="nav-import-spk"[\s\S]*?<\/a>)/,
    "$1" +
      nav("production-plan", "PPIC", "pool", "bi-clipboard-data"),
  );
  html = html.replace(
    /(<a[^>]*id="nav-material-usage"[\s\S]*?<\/a>)/,
    nav(
      "report-dashboard",
      "Report Dashboard",
      "analytics",
      "bi-bar-chart-line-fill",
    ) +
      nav(
        "spk-report",
        "Laporan SPK (Bahan & Tinta)",
        "report",
        "bi-droplet-half",
      ),
  );
  html = html.replace(
    /(<a[^>]*id="nav-material-master"[\s\S]*?<\/a>)/,
    "$1" +
      nav("sku-barang-jadi", "SKU Barang Jadi", "products", "bi-upc-scan"),
  );
  html = html.replace(
    /(<a[^>]*id="nav-prod-view"[\s\S]*?<\/a>)/,
    "$1" +
      nav("warehouse-monitor", "Dashboard Wall", "wall", "bi-display"),
  );
  html = html.replace(/<a[^>]*id="nav-spk"[\s\S]*?<\/a>/, "");
  html = html.replace(/<a[^>]*id="nav-prod-machine-assign"[\s\S]*?<\/a>/, "");
  html = html.replace(/<a[^>]*id="nav-deskprint-prefile"[\s\S]*?<\/a>/, "");
  html = html.replace(/<a[^>]*id="nav-prod-outdoor"[\s\S]*?<\/a>/, "");
  html = html.replace(/<a[^>]*id="nav-prod-indoor"[\s\S]*?<\/a>/, "");
  html = html.replace(
    "<!-- 3. Inventory -->",
    group(
      "operator-local",
      "Operator",
      "bi-person-workspace",
      nav("operator-my", "Tugas Operator (By ID)", "op-by-id", "bi-person-badge") +
        '<div id="nav-operator-branch-wrap" class="wtrack-op-branch-wrap"><div class="wtrack-op-nav-head">Branch &amp; Divisi Mesin</div><div id="nav-operator-branch-tree" class="wtrack-op-branch-tree"></div></div>' +
        '<div id="nav-view-as-operator-wrap" class="wtrack-op-nav-wrap"><div class="wtrack-op-nav-head">View as Operator</div><div id="nav-view-as-operator-list" class="wtrack-op-nav-list"></div></div>',
    ) +
      group(
        "qc-local",
        "QC",
        "bi-patch-check",
        nav("qc-panel", "QC Inspection", "qc", "bi-qr-code-scan") +
          nav("checker-panel", "Checker", "checker", "bi-clipboard2-check-fill"),
      ) +
      group(
      "warehouse-local",
      "Warehouse",
      "bi-boxes",
      nav("stok-bahan", "Stok Bahan", "warehouse", "bi-box-seam") +
        nav("warehouse-inbound", "Inbound", "inbound", "bi-box-arrow-in-down") +
        nav("warehouse-outbound", "Outbound", "outbound", "bi-box-arrow-up") +
        nav("warehouse-opname", "Stok Opname", "opname", "bi-clipboard-check") +
        nav("warehouse-realtime", "Stok Realtime", "realtime", "bi-activity"),
    ) +
      group(
        "purchasing-local",
        "Purchasing",
        "bi-cart3",
        nav("purchasing-bahan", "Kekurangan Bahan", "purchasing", "bi-bag-check") +
          nav("purchasing-orders", "Purchase Orders", "purchasing-orders", "bi-receipt") +
          nav("purchasing-suppliers", "Master Supplier", "purchasing-suppliers", "bi-truck"),
      ) +
      "<!-- 3. Inventory -->",
  );
  return html.replace(
    "</body>",
    `<script src="/spk-local/integration.js?v=${Date.now()}"></script></body>`,
  );
}
module.exports = { decorateShell };
