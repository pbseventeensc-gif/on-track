/**
 * WTRACK LOGISTICS - MANAJEMEN & IMPORT SPK PRODUKSI (PUSAT & CIKOKOL)
 * Mengelola antrian Surat Perintah Kerja (SPK) produksi di Pusat & Cikokol,
 * pemantauan mesin cetak, serta konversi 1-klik SPK menjadi Surat Jalan.
 */

(function(window) {
    'use strict';

    let spkOrdersList = [];
    let currentSpkBranchFilter = 'all'; // 'all' | 'pusat' | 'cikokol'
    const expandedSpkNumbers = new Set();

    function escapeHtmlAttr(val) {
        return String(val ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    const ID_LOWER_WORDS = new Set(['dan', 'di', 'ke', 'dari', 'yang', 'untuk', 'atau', 'pada', 'dengan', 'dalam', 'oleh', 'per', 'serta', 'bagi', 'tentang', 'x', 's/d']);
    const KEEP_UPPER_WORDS = new Set(['SPK', 'SJ', 'WPP', 'PO', 'UV', 'PVC', 'PP', 'PE', 'PET', 'HVS', 'MDF', 'ACP', 'LED', 'DTG', 'DTF', 'HP', 'CNC', 'FF', 'QC', 'PT', 'CV', 'DM', 'POP', 'POSM']);
    const KEEP_LOWER_UNITS = new Set(['gr', 'gsm', 'mm', 'cm', 'm']);
    function toIndonesianTitleCase(text) {
        const str = String(text ?? '').trim();
        if (!str || str === '-') return str;
        let wordIndex = 0;
        return str.replace(/[^\s_]+/g, (word) => {
            const isFirst = wordIndex++ === 0;
            const clean = word.replace(/[^A-Za-z0-9-]/g, '');
            const upper = clean.toUpperCase();
            if (KEEP_UPPER_WORDS.has(upper)) return word.toUpperCase();
            if (KEEP_LOWER_UNITS.has(clean.toLowerCase())) return word.toLowerCase();
            // Jika mengandung angka dan huruf dipisah tanda hubung (misal CONTOH-EXCEL-001), rapikan tiap bagian
            if (word.includes('-')) {
                return word.split('-').map((seg, sIdx) => {
                    const segUpper = seg.toUpperCase();
                    if (KEEP_UPPER_WORDS.has(segUpper)) return segUpper;
                    if (/^\d+$/.test(seg)) return seg;
                    if (/\d/.test(seg)) return seg;
                    const segLower = seg.toLowerCase();
                    if ((isFirst && sIdx === 0) || !ID_LOWER_WORDS.has(segLower)) {
                        return segLower.replace(/[a-z]/, (ch) => ch.toUpperCase());
                    }
                    return segLower;
                }).join('-');
            }
            if (/\d/.test(word)) return word;
            const lower = word.toLowerCase();
            if (!isFirst && ID_LOWER_WORDS.has(clean.toLowerCase())) return lower;
            return lower.replace(/[a-z]/, (ch) => ch.toUpperCase());
        });
    }

    function formatSpkNumber(val) {
        let str = String(val ?? '').trim();
        if (!str || str === '-') return '-';
        if (/^SPK\s*[:\-_/]?\s*/i.test(str)) {
            str = 'SPK-' + str.replace(/^SPK\s*[:\-_/]?\s*/i, '');
        } else if (/^\d{3,4}[-_]\d{3,}/.test(str)) {
            // Misal di Excel hanya tertulis "1126-03344" -> jadikan komplit "SPK-1126-03344"
            str = 'SPK-' + str;
        }
        return toIndonesianTitleCase(str);
    }

    function formatDeadlineDisplay(val, fallback = '-') {
        if (!val || val === '-' || val === 'undefined' || val === 'null') return fallback;
        if (val instanceof Date && !isNaN(val.getTime())) {
            const day = String(val.getDate()).padStart(2, '0');
            const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
            return `${day} ${monthNames[val.getMonth()]} ${val.getFullYear()}`;
        }
        let s = String(val).trim();
        if (!s) return fallback;

        // Excel serial number (misal 45615)
        if (/^\d{5}$/.test(s)) {
            const num = parseInt(s, 10);
            if (num > 30000 && num < 60000) {
                const d = new Date(Math.round((num - 25569) * 86400 * 1000));
                if (!isNaN(d.getTime())) {
                    const day = String(d.getDate()).padStart(2, '0');
                    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
                    return `${day} ${monthNames[d.getMonth()]} ${d.getFullYear()}`;
                }
            }
        }

        // Format tanggal ISO YYYY-MM-DD
        if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
            const parts = s.split('T')[0].split('-');
            const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
            const mIdx = parseInt(parts[1], 10) - 1;
            const day = parts[2];
            const year = parts[0];
            const timePart = s.includes('T') ? ' ' + s.split('T')[1].slice(0, 5) : '';
            return `${day} ${monthNames[mIdx] || parts[1]} ${year}${timePart}`;
        }

        return s;
    }

    function toggleSPKExpand(spkNumber) {
        const key = String(spkNumber || '').trim();
        if (!key) return;
        if (expandedSpkNumbers.has(key)) {
            expandedSpkNumbers.delete(key);
        } else {
            expandedSpkNumbers.clear();
            expandedSpkNumbers.add(key);
        }
        renderSPKView();
    }

    function groupSpkOrders(list) {
        const map = new Map();
        (list || []).forEach(item => {
            const rawKey = String(item.spkNumber || item.spkId || item.id || '-').trim();
            const key = formatSpkNumber(rawKey);
            if (!map.has(key)) {
                map.set(key, {
                    spkNumber: key,
                    primaryId: item.spkId || item.id || key,
                    invoice: item.invoice || item.invoiceNumber || '-',
                    clientName: item.clientName || item.customer || 'Wellen DM',
                    productionBranch: item.productionBranch || item.branch || 'DM 2',
                    deadlineAt: formatDeadlineDisplay(item.deadlineAt || item.deadline, '17:00 WIB'),
                    jobReceivedAt: item.jobReceivedAt || '',
                    items: []
                });
            } else {
                const existing = map.get(key);
                const candidateInvoice = String(item.invoice || item.invoiceNumber || '').trim();
                if ((!existing.invoice || existing.invoice === '-') && candidateInvoice && candidateInvoice !== '-') {
                    existing.invoice = candidateInvoice;
                }
            }
            map.get(key).items.push(item);
        });
        return Array.from(map.values());
    }

    const MESIN_LIST = [
        { id: "swissq", name: "SwissQPrint Impala 5", img: "/assets/mesin/SwissQPrint-Impala-5.webp" },
        { id: "indigo", name: "HP Indigo 7R", img: "/assets/mesin/HP-Indigo-7R.webp" },
        { id: "latex", name: "HP Latex 3600", img: "/assets/mesin/HP-Latex-3600.webp" },
        { id: "uv_white", name: "UV Printer White Ink", img: "/assets/mesin/UV-Printer-White-Ink.webp" },
        { id: "roland", name: "Roland Ecosolvent", img: "/assets/mesin/Roland-Ecosolvent.webp" },
        { id: "dtg", name: "DTG Kornit Storm Hexa", img: "/assets/mesin/DTG-Kornit-Storm-Hexa.webp" },
        { id: "kongsberg", name: "Esko Kongsberg Cutting", img: "/assets/mesin/Esko-Kosnberg-Cutting.webp" },
        { id: "polar", name: "Polar 115PF Cutting", img: "/assets/mesin/Polar-115PF-Cutting-Machine.webp" },
        { id: "laser", name: "CNC Laser Cutting", img: "/assets/mesin/CNC-Laser-Cutting.webp" },
        { id: "binder", name: "Horizon Perfect Binder", img: "/assets/mesin/Horiznon-Perfect-Binder.webp" }
    ];

    const SPK_STORAGE_KEY = 'wtrack_spk_orders';
    const SPK_SEEDED_KEY = 'wtrack_spk_seeded_v2';
    let isSpkInitialized = false;

    // Inisialisasi data SPK dari LocalStorage atau demo pertama kali
    function initSpkData(force = false) {
        if (isSpkInitialized && !force) return;
        isSpkInitialized = true;

        if (typeof localStorage !== 'undefined') {
            const stored = localStorage.getItem(SPK_STORAGE_KEY);
            if (stored !== null) {
                try {
                    const parsed = JSON.parse(stored);
                    if (Array.isArray(parsed)) {
                        // Otomatis bersihkan 3 SPK demo/mock bawaan agar tidak muncul lagi
                        spkOrdersList = parsed.filter(item => {
                            const idStr = String(item.spkId || item.id || '');
                            const numStr = String(item.spkNumber || '');
                            return !idStr.startsWith('SPK_20261103') && !numStr.includes('SPK/XI/2026/010');
                        });
                        return;
                    }
                } catch (e) {
                    console.warn("Gagal membaca cache SPK lokal:", e);
                }
            }
        }

        // Default kosong, tidak ada mock data SPK otomatis
        if (!spkOrdersList || spkOrdersList.length === 0) {
            spkOrdersList = [];
        }
    }

    // Simpan antrian SPK ke browser LocalStorage
    function saveSpkData() {
        try {
            localStorage.setItem(SPK_STORAGE_KEY, JSON.stringify(spkOrdersList.slice(0, 500)));
            localStorage.setItem(SPK_SEEDED_KEY, 'true');
        } catch (e) {
            console.warn("Gagal menyimpan cache SPK:", e);
        }
    }

    // Render Tampilan SPK View
    function renderSPKView() {
        initSpkData(true);
        initModalCleanListeners();

        const viewContainer = document.getElementById('view-spk');
        if (!viewContainer) return;

        // Inisialisasi struktur layout jika belum ada
        if (!document.getElementById('spk-table-body')) {
            viewContainer.innerHTML = `
                <!-- HEADER SPK -->
                <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                    <div class="d-flex align-items-center gap-2">
                        <span class="fw-semibold text-dark" style="font-size: 13.5px;">Antrian SPK Produksi</span>
                        <span class="badge bg-primary px-2 py-0.5 rounded-pill extra-small fw-medium" id="spk-header-badge">${spkOrdersList.length} SPK Aktif</span>
                    </div>
                    <div class="d-flex align-items-center flex-wrap gap-2">
                        <button class="btn btn-light border btn-sm px-2.5 py-1.5" style="border-radius:8px; font-size: 12px;" onclick="renderSPKView()" title="Refresh Data">
                            <i class="bi bi-arrow-clockwise"></i>
                        </button>
                    </div>
                </div>

                <!-- STATISTIK BADGES 4 BRANCH -->
                <div class="row row-cols-2 row-cols-md-5 g-2.5 mb-3">
                    <div class="col">
                        <div class="card border p-3 bg-white h-100" style="border-radius: 10px; border-color: #eaecf0 !important; box-shadow: 0 1px 2px rgba(16,24,40,0.04);">
                            <div class="d-flex align-items-center justify-content-between">
                                <div>
                                    <div class="text-muted extra-small fw-medium text-uppercase">Total SPK</div>
                                    <div class="fw-semibold text-dark mt-1 mb-0" style="font-size: 18px;" id="spk-stat-total">${spkOrdersList.length}</div>
                                </div>
                                <span class="p-2 rounded-2 bg-light text-primary" style="font-size: 15px;"><i class="bi bi-printer"></i></span>
                            </div>
                        </div>
                    </div>
                    <div class="col">
                        <div class="card border p-3 bg-white h-100" style="border-radius: 10px; border-color: #eaecf0 !important; box-shadow: 0 1px 2px rgba(16,24,40,0.04);">
                            <div class="d-flex align-items-center justify-content-between">
                                <div>
                                    <div class="text-muted extra-small fw-medium text-uppercase">DM 1</div>
                                    <div class="fw-semibold text-primary mt-1 mb-0" style="font-size: 18px;" id="spk-stat-dm1">0</div>
                                </div>
                                <span class="p-2 rounded-2 bg-light text-primary" style="font-size: 15px;"><i class="bi bi-building"></i></span>
                            </div>
                        </div>
                    </div>
                    <div class="col">
                        <div class="card border p-3 bg-white h-100" style="border-radius: 10px; border-color: #eaecf0 !important; box-shadow: 0 1px 2px rgba(16,24,40,0.04);">
                            <div class="d-flex align-items-center justify-content-between">
                                <div>
                                    <div class="text-muted extra-small fw-medium text-uppercase">DM 2</div>
                                    <div class="fw-semibold text-primary mt-1 mb-0" style="font-size: 18px;" id="spk-stat-dm2">0</div>
                                </div>
                                <span class="p-2 rounded-2 bg-light text-primary" style="font-size: 15px;"><i class="bi bi-grid-3x3-gap"></i></span>
                            </div>
                        </div>
                    </div>
                    <div class="col">
                        <div class="card border p-3 bg-white h-100" style="border-radius: 10px; border-color: #eaecf0 !important; box-shadow: 0 1px 2px rgba(16,24,40,0.04);">
                            <div class="d-flex align-items-center justify-content-between">
                                <div>
                                    <div class="text-muted extra-small fw-medium text-uppercase">DM 3</div>
                                    <div class="fw-semibold text-purple mt-1 mb-0" style="font-size: 18px; color: #7c3aed;" id="spk-stat-dm3">0</div>
                                </div>
                                <span class="p-2 rounded-2 bg-light" style="font-size: 15px; color: #7c3aed;"><i class="bi bi-layers"></i></span>
                            </div>
                        </div>
                    </div>
                    <div class="col">
                        <div class="card border p-3 bg-white h-100" style="border-radius: 10px; border-color: #eaecf0 !important; box-shadow: 0 1px 2px rgba(16,24,40,0.04);">
                            <div class="d-flex align-items-center justify-content-between">
                                <div>
                                    <div class="text-muted extra-small fw-medium text-uppercase">Cikokol</div>
                                    <div class="fw-semibold text-warning-emphasis mt-1 mb-0" style="font-size: 18px;" id="spk-stat-cikokol">0</div>
                                </div>
                                <span class="p-2 rounded-2 bg-light text-warning" style="font-size: 15px;"><i class="bi bi-cpu"></i></span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- TABEL SPK (AEROTRACK ERP UI STYLE) -->
                <div class="aerotrack-table-container bg-white shadow-sm mb-4">
                    <div class="aerotrack-filter-bar d-flex flex-wrap align-items-center justify-content-between gap-2 border-bottom">
                        <div class="d-flex align-items-center gap-2 flex-wrap">
                            <span class="fw-semibold text-dark extra-small"><i class="bi bi-funnel me-1"></i>Filter Cabang:</span>
                            <div class="aerotrack-pill-nav mb-0">
                                <button class="aerotrack-pill-btn active py-1 px-2.5" id="btn-spk-filter-all" onclick="window.spkManager.filterSpkBranch('all')">Semua Cabang</button>
                                <button class="aerotrack-pill-btn py-1 px-2.5" id="btn-spk-filter-dm1" onclick="window.spkManager.filterSpkBranch('DM 1')">DM 1</button>
                                <button class="aerotrack-pill-btn py-1 px-2.5" id="btn-spk-filter-dm2" onclick="window.spkManager.filterSpkBranch('DM 2')">DM 2</button>
                                <button class="aerotrack-pill-btn py-1 px-2.5" id="btn-spk-filter-dm3" onclick="window.spkManager.filterSpkBranch('DM 3')">DM 3</button>
                                <button class="aerotrack-pill-btn py-1 px-2.5" id="btn-spk-filter-cikokol" onclick="window.spkManager.filterSpkBranch('Cikokol')">Cikokol</button>
                            </div>
                            <button class="btn btn-sm btn-outline-danger aerotrack-input py-1 px-2.5" id="btn-spk-main-bulk-delete" style="display: none;" onclick="window.spkManager.deleteSelectedMainSPK()" title="Hapus SPK terpilih">
                                <i class="bi bi-trash me-1"></i> Hapus Terpilih
                            </button>
                        </div>
                        <div class="d-flex align-items-center gap-2">
                            <button class="btn btn-sm btn-outline-primary aerotrack-input fw-semibold px-2.5" id="btn-spk-main-bulk-schedule" style="display: none;" onclick="window.SPKScheduler && window.SPKScheduler.openBulkScheduleModal('main')" title="Jadwalkan SPK terpilih ke mesin & operator">
                                <i class="bi bi-calendar2-check me-1"></i> Jadwalkan Terpilih
                            </button>
                            <button class="btn btn-sm btn-outline-primary aerotrack-input fw-semibold px-3" onclick="openSPKImportModal()">
                                <i class="bi bi-upload me-1"></i> Import SPK
                            </button>
                        </div>
                    </div>
                    <div class="table-responsive">
                        <table class="table aerotrack-table align-middle mb-0">
                            <thead>
                                <tr>
                                    <th style="width: 38px;" class="text-center">
                                        <input type="checkbox" class="form-check-input" id="check-all-main-spk" onchange="window.spkManager.toggleAllMainSPK(this.checked)">
                                    </th>
                                    <th style="width: 44px;" class="text-center">No</th>
                                    <th style="width: 180px; min-width: 175px;">Nomor SPK & Cabang</th>
                                    <th style="width: 145px;">Invoice</th>
                                    <th style="min-width: 170px;">Customer / Klien</th>
                                    <th style="min-width: 200px;">Nama Barang & Size</th>
                                    <th style="width: 90px;">Qty</th>
                                    <th style="width: 135px;">Dateline</th>
                                    <th style="width: 145px;">Status</th>
                                    <th style="width: 105px;" class="text-center">Aksi</th>
                                    <th style="width: 44px;" class="text-center"><i class="bi bi-printer text-muted" title="Cetak Lembar Kerja"></i></th>
                                    <th style="width: 44px;" class="text-center"><i class="bi bi-trash text-muted"></i></th>
                                </tr>
                            </thead>
                            <tbody id="spk-table-body">
                                <tr><td colspan="12" class="text-center py-5 text-muted">Memuat data SPK...</td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        }

        const tbody = document.getElementById('spk-table-body');
        if (!tbody) return;

        const allGroups = groupSpkOrders(spkOrdersList);
        const filteredGroups = allGroups.filter(grp => {
            if (currentSpkBranchFilter === 'all') return true;
            const targetNorm = normalizeBranch(currentSpkBranchFilter);
            return grp.items.some(it => normalizeBranch(it.productionBranch || it.branch) === targetNorm);
        });

        // Update Counter (berdasarkan Nomor SPK unik)
        const countTotal = allGroups.length;
        const countDm1 = allGroups.filter(g => g.items.some(s => normalizeBranch(s.productionBranch || s.branch) === 'DM 1')).length;
        const countDm2 = allGroups.filter(g => g.items.some(s => normalizeBranch(s.productionBranch || s.branch) === 'DM 2')).length;
        const countDm3 = allGroups.filter(g => g.items.some(s => normalizeBranch(s.productionBranch || s.branch) === 'DM 3')).length;
        const countCikokol = allGroups.filter(g => g.items.some(s => normalizeBranch(s.productionBranch || s.branch) === 'Cikokol')).length;

        const countTotalEl = document.getElementById('spk-stat-total');
        const countDm1El = document.getElementById('spk-stat-dm1');
        const countDm2El = document.getElementById('spk-stat-dm2');
        const countDm3El = document.getElementById('spk-stat-dm3');
        const countCikokolEl = document.getElementById('spk-stat-cikokol');
        const headerBadge = document.getElementById('spk-header-badge');

        if (countTotalEl) countTotalEl.innerText = countTotal;
        if (countDm1El) countDm1El.innerText = countDm1;
        if (countDm2El) countDm2El.innerText = countDm2;
        if (countDm3El) countDm3El.innerText = countDm3;
        if (countCikokolEl) countCikokolEl.innerText = countCikokol;
        if (headerBadge) headerBadge.innerText = `${countTotal} SPK Aktif`;

        // Update active class on filter buttons
        const filterKey = currentSpkBranchFilter.toLowerCase().replace(/\s+/g, '');
        ['all', 'dm1', 'dm2', 'dm3', 'cikokol'].forEach(b => {
            const btn = document.getElementById(`btn-spk-filter-${b}`);
            if (btn) {
                if (b === filterKey || (b === 'all' && currentSpkBranchFilter === 'all')) {
                    btn.classList.add('active');
                } else {
                    btn.classList.remove('active');
                }
            }
        });

        if (filteredGroups.length === 0) {
            tbody.innerHTML = `<tr><td colspan="12" class="text-center py-5 text-muted">
                <i class="bi bi-printer fs-2 d-block mb-2 text-muted"></i>
                Tidak ada data SPK untuk filter cabang ini.<br>
                <button class="btn btn-primary btn-sm mt-3 fw-bold" onclick="openSPKImportModal()">
                    <i class="bi bi-file-earmark-excel me-1"></i> Import SPK
                </button>
            </td></tr>`;
            return;
        }

        tbody.innerHTML = filteredGroups.map((grp, idx) => {
            const firstItem = grp.items[0] || {};
            const spkNum = grp.spkNumber;
            const isExpanded = expandedSpkNumbers.has(spkNum);
            const safeSpkNum = spkNum.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            const safePrimaryId = String(firstItem.spkId || firstItem.id || spkNum).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

            const bNorm = normalizeBranch(firstItem.productionBranch || firstItem.branch);
            let branchBadge = `<span class="aerotrack-badge badge-primary" style="font-weight: 400 !important;">${bNorm}</span>`;
            if (bNorm === 'DM 3') branchBadge = `<span class="aerotrack-badge badge-purple" style="font-weight: 400 !important;">DM 3</span>`;
            else if (bNorm === 'Cikokol') branchBadge = `<span class="aerotrack-badge badge-warning" style="font-weight: 400 !important;">Cikokol</span>`;

            // Hitung ringkasan item, mesin, dan total qty
            const itemCount = grp.items.length;
            const totalQtyNum = grp.items.reduce((acc, it) => {
                const m = String(it.qty || '').match(/(\d+(?:[.,]\d+)?)/);
                return acc + (m ? parseFloat(m[1].replace(',', '.')) : 1);
            }, 0);
            const uniqueMachines = Array.from(new Set(grp.items.map(it => toIndonesianTitleCase(it.machine || it.machineName || 'Digital Print')).filter(Boolean)));
            const machinesSummary = uniqueMachines.slice(0, 2).join(', ') + (uniqueMachines.length > 2 ? ` +${uniqueMachines.length - 2}` : '');

            const itemPreviewTitle = itemCount === 1
                ? toIndonesianTitleCase(firstItem.jobTitle || firstItem.namaProduk || firstItem.namaBarang || '-')
                : `${itemCount} Item Pekerjaan (Klik Nomor SPK untuk detail)`;
            const itemPreviewSub = itemCount === 1
                ? (firstItem.specs || `Ukuran: ${firstItem.ukuran || '-'} | Finishing: ${toIndonesianTitleCase(firstItem.finishing || '-')}`)
                : grp.items.slice(0, 2).map((it, i) => `${i + 1}. ${toIndonesianTitleCase(it.jobTitle || it.namaProduk || it.namaBarang || '-')}`).join(' · ') + (itemCount > 2 ? ` … (+${itemCount - 2} lainnya)` : '');

            const allLinked = grp.items.every(it => Boolean(it.linkedSjId));
            const groupStatus = firstItem.productionStatus || 'received';

            const convertBtn = allLinked
                ? `<span class="aerotrack-badge badge-success" style="font-weight: 400 !important;"><i class="bi bi-check-all me-1"></i>SJ Dibuat</span>`
                : `<button class="btn btn-sm btn-wellen-action py-1 px-2.5 text-nowrap d-inline-flex align-items-center justify-content-center gap-1 shadow-xs" style="font-size: 0.78rem; height: 32px; font-weight: 500; border-radius: 6px; color: #ffffff !important;" onclick="window.spkManager.convertSPKToSuratJalan('${safePrimaryId}')" title="Buat Surat Jalan & masukkan ke SJ Pool">
                    <i class="bi bi-arrow-right-circle me-1" style="color: #ffffff !important;"></i>Buat SJ
                   </button>`;

            const detailRowsHtml = isExpanded ? `
                <tr>
                    <td colspan="12" class="p-2.5 pool-line-detail" style="background:#F8F9FA;white-space:normal;">
                        <div class="d-flex justify-content-between align-items-center gap-2 mb-2 px-1">
                            <div class="d-flex align-items-center gap-2">
                                <span class="d-inline-block bg-primary rounded-pill me-1" style="width:3px;height:13px;vertical-align:middle;"></span>
                                <span class="fw-semibold text-dark" style="font-size:12.5px;">Rincian Item SPK · <span class="font-monospace text-primary">${escapeHtmlAttr(toIndonesianTitleCase(spkNum))}</span></span>
                                <span class="badge bg-white text-dark border" style="font-size:10.5px;font-weight:400;border-color:#D0D5DD !important;">${itemCount} baris item · Total ${totalQtyNum} Pcs</span>
                            </div>
                            <button type="button" class="btn btn-link btn-sm p-0 text-muted text-decoration-none" onclick="window.spkManager.toggleSPKExpand('${safeSpkNum}')" style="font-size:13px;" title="Tutup detail"><i class="bi bi-x-lg"></i></button>
                        </div>
                        <div class="pool-lines-wrap bg-white border rounded-3 overflow-hidden">
                            <table class="table align-middle mb-0 pool-lines-table" style="font-size:12px;">
                                <thead style="background:#F9FAFB;">
                                    <tr>
                                        <th class="text-center" style="width:42px;text-transform:none;font-weight:600;">No</th>
                                        <th style="width:140px;text-transform:none;font-weight:600;">Mesin</th>
                                        <th style="min-width:220px;text-transform:none;font-weight:600;">Nama Barang</th>
                                        <th style="width:110px;text-transform:none;font-weight:600;">Ukuran</th>
                                        <th class="text-end" style="width:90px;text-transform:none;font-weight:600;">Jumlah</th>
                                        <th style="width:160px;text-transform:none;font-weight:600;">Finishing</th>
                                        <th style="width:145px;text-transform:none;font-weight:600;">Status Item</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${grp.items.map((sub, sIdx) => {
                                        const subId = String(sub.spkId || sub.id || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                                        const subUkuran = sub.ukuran || ((sub.specs || '').match(/Size:\s*([^|]+)/i)?.[1]?.trim()) || '-';
                                        const subFinishing = toIndonesianTitleCase(sub.finishing || ((sub.specs || '').match(/Fin:\s*(.+)$/i)?.[1]?.trim()) || '-');
                                        return `
                                            <tr>
                                                <td class="text-center text-muted" style="font-weight:400;">${sIdx + 1}</td>
                                                <td class="text-dark" style="font-weight:400;">${escapeHtmlAttr(toIndonesianTitleCase(sub.machine || sub.machineName || '-'))}</td>
                                                <td class="text-dark" style="font-weight:400;white-space:normal;">${escapeHtmlAttr(toIndonesianTitleCase(sub.namaBarang || sub.jobTitle || sub.namaProduk || '-'))}</td>
                                                <td class="text-dark" style="font-weight:400;">${escapeHtmlAttr(subUkuran)}</td>
                                                <td class="text-end text-dark" style="font-weight:400;">${escapeHtmlAttr(toIndonesianTitleCase(String(sub.qty || '1 Pcs')))}</td>
                                                <td class="text-dark" style="font-weight:400;">${escapeHtmlAttr(subFinishing)}</td>
                                                <td>
                                                    <select class="aerotrack-select py-0 px-2" style="width: 130px; font-size: 0.75rem; height: 28px; font-weight:400;" onchange="window.spkManager.updateSPKStatus('${subId}', this.value)">
                                                        <option value="received" ${sub.productionStatus === 'received' ? 'selected' : ''}>Antri Cetak</option>
                                                        <option value="printing" ${sub.productionStatus === 'printing' ? 'selected' : ''}>Cetak</option>
                                                        <option value="finishing" ${sub.productionStatus === 'finishing' ? 'selected' : ''}>Finishing/Cut</option>
                                                        <option value="packing" ${sub.productionStatus === 'packing' ? 'selected' : ''}>Packing</option>
                                                        <option value="completed" ${sub.productionStatus === 'completed' ? 'selected' : ''}>Selesai (Siap SJ)</option>
                                                    </select>
                                                </td>
                                            </tr>
                                        `;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    </td>
                </tr>
            ` : '';

            const invoiceDisplay = String(grp.invoice || firstItem.invoice || firstItem.invoiceNumber || '-').trim() || '-';

            return `
                <tr>
                    <td class="text-center" style="width: 38px;">
                        <input type="checkbox" class="form-check-input main-spk-row-checkbox" value="${safeSpkNum}" onchange="window.spkManager.updateMainSPKSelection()">
                    </td>
                    <td class="text-center text-dark" style="width: 44px; font-weight: 400;">${idx + 1}</td>
                    <td style="width: 180px; min-width: 175px;">
                        <button type="button" class="btn btn-link p-0 aerotrack-id-link font-monospace text-start text-nowrap" style="font-size: 12.5px; font-weight: 500 !important;" onclick="window.spkManager.toggleSPKExpand('${safeSpkNum}')" aria-expanded="${isExpanded}" title="Klik untuk buka / tutup rincian item SPK">
                            <i class="bi bi-chevron-${isExpanded ? 'down' : 'right'} me-1"></i>${escapeHtmlAttr(spkNum)}
                        </button>
                        <small class="d-block text-muted" style="font-size: 11px; font-weight: 400 !important;">${itemCount} item</small>
                        <div class="mt-1 d-flex align-items-center gap-1">${branchBadge}</div>
                    </td>
                    <td style="width: 145px;">
                        <span class="text-dark font-monospace text-truncate d-inline-block" style="max-width: 135px; font-size: 0.78rem; font-weight: 500;" title="${escapeHtmlAttr(invoiceDisplay)}">${escapeHtmlAttr(invoiceDisplay)}</span>
                    </td>
                    <td style="min-width: 180px;">
                        <span class="text-dark text-truncate d-inline-block" style="max-width: 200px; font-weight: 400;" title="${escapeHtmlAttr(toIndonesianTitleCase(grp.clientName))}">${escapeHtmlAttr(toIndonesianTitleCase(grp.clientName))}</span>
                        <small class="text-muted extra-small d-block text-truncate" style="max-width: 220px; font-weight: 400;">${escapeHtmlAttr(itemPreviewTitle)}</small>
                    </td>
                    <td style="min-width: 220px;">
                        <span class="text-dark d-block text-truncate" style="max-width: 240px; font-size: 0.78rem; font-weight: 400;" title="${escapeHtmlAttr(itemPreviewSub)}">${escapeHtmlAttr(itemPreviewSub)}</span>
                        <div class="d-flex align-items-center flex-wrap gap-1 mt-0.5">
                            <span class="aerotrack-badge" style="font-weight: 400 !important;"><i class="bi bi-cpu me-1 text-primary"></i>${escapeHtmlAttr(machinesSummary || 'Digital Print')}</span>
                        </div>
                    </td>
                    <td style="width: 90px;">
                        <span class="text-dark" style="font-weight: 500;">${totalQtyNum} Pcs</span>
                    </td>
                    <td style="width: 135px;">
                        <span class="text-dark d-inline-flex align-items-center gap-1 font-monospace" style="font-size: 0.78rem; font-weight: 500;">
                            <i class="bi bi-calendar-event text-danger me-1"></i>${escapeHtmlAttr(formatDeadlineDisplay(grp.deadlineAt || grp.deadline, '17:00 WIB'))}
                        </span>
                    </td>
                    <td style="width: 145px;">
                        <select class="aerotrack-select py-0 px-2" style="width: 130px; font-size: 0.78rem; height: 32px; font-weight: 400;" onchange="window.spkManager.updateSPKStatus('${safeSpkNum}', this.value)">
                            <option value="received" ${groupStatus === 'received' ? 'selected' : ''}>Antri Cetak</option>
                            <option value="printing" ${groupStatus === 'printing' ? 'selected' : ''}>Cetak</option>
                            <option value="finishing" ${groupStatus === 'finishing' ? 'selected' : ''}>Finishing/Cut</option>
                            <option value="packing" ${groupStatus === 'packing' ? 'selected' : ''}>Packing</option>
                            <option value="completed" ${groupStatus === 'completed' ? 'selected' : ''}>Selesai (Siap SJ)</option>
                        </select>
                    </td>
                    <td class="text-center" style="width: 105px;">
                        ${convertBtn}
                    </td>
                    <td class="text-center" style="width: 44px;">
                        <button type="button" class="mm-icon-button" onclick="window.spkManager.printWorkOrderSlip('${safePrimaryId}')" title="Cetak Lembar Kerja & QR Code" aria-label="Cetak Lembar Kerja">
                            <i class="bi bi-printer"></i>
                        </button>
                    </td>
                    <td class="text-center" style="width: 44px;">
                        <button type="button" class="mm-icon-button mm-disable" onclick="window.spkManager.deleteSPKOrder('${safeSpkNum}')" title="Hapus SPK" aria-label="Hapus SPK">
                            <i class="bi bi-trash"></i>
                        </button>
                    </td>
                </tr>
                ${detailRowsHtml}
            `;
        }).join('');

        updateMainSPKSelection();
    }

    // Hapus Single SPK dari Antrian Utama
    function deleteSPKOrder(spkIdentifier) {
        if (!confirm("Hapus pekerjaan SPK ini dari antrian produksi?")) return;

        const targetId = String(spkIdentifier || '').trim();
        const initialLen = spkOrdersList.length;
        spkOrdersList = spkOrdersList.filter(s => {
            const sid = String(s.spkId || s.id || s.spkNumber || '').trim();
            return sid !== targetId && s.spkId !== targetId && s.id !== targetId && s.spkNumber !== targetId;
        });

        if (spkOrdersList.length < initialLen) {
            saveSpkData();
            if (typeof window.showToast === 'function') {
                window.showToast("🗑️ SPK berhasil dihapus.");
            }
            renderSPKView();
        }
    }

    // Toggle All Checkbox di View Utama SPK
    function toggleAllMainSPK(checked) {
        document.querySelectorAll('.main-spk-row-checkbox').forEach(cb => cb.checked = checked);
        updateMainSPKSelection();
    }

    // Update Status Tombol Bulk Delete & Schedule di View Utama SPK
    function updateMainSPKSelection() {
        const checkedBoxes = document.querySelectorAll('.main-spk-row-checkbox:checked');
        const bulkDelBtn = document.getElementById('btn-spk-main-bulk-delete');
        const bulkSchedBtn = document.getElementById('btn-spk-main-bulk-schedule');
        const count = checkedBoxes ? checkedBoxes.length : 0;
        if (bulkDelBtn) {
            bulkDelBtn.style.display = count > 0 ? 'inline-block' : 'none';
            bulkDelBtn.title = `Hapus ${count} SPK terpilih`;
        }
        if (bulkSchedBtn) {
            bulkSchedBtn.style.display = count > 0 ? 'inline-block' : 'none';
            bulkSchedBtn.title = `Jadwalkan ${count} SPK terpilih`;
        }
    }

    // Hapus Massal SPK yang Dicentang di View Utama SPK
    function deleteSelectedMainSPK() {
        const checkedBoxes = Array.from(document.querySelectorAll('.main-spk-row-checkbox:checked'));
        if (checkedBoxes.length === 0) return;

        if (!confirm(`Hapus ${checkedBoxes.length} pekerjaan SPK terpilih dari antrian produksi?`)) return;

        const idsToDelete = new Set(checkedBoxes.map(cb => String(cb.value).trim()));
        spkOrdersList = spkOrdersList.filter(s => {
            const sid = String(s.spkId || s.id || s.spkNumber || '').trim();
            return !idsToDelete.has(sid) && !idsToDelete.has(String(s.spkId)) && !idsToDelete.has(String(s.id)) && !idsToDelete.has(String(s.spkNumber));
        });

        saveSpkData();
        if (typeof window.showToast === 'function') {
            window.showToast(`🗑️ ${idsToDelete.size} SPK berhasil dihapus.`);
        }
        renderSPKView();
    }

    // Filter Cabang SPK
    function filterSpkBranch(branch) {
        currentSpkBranchFilter = branch;
        renderSPKView();
    }

    // Update Status SPK (Bisa per-item spkId atau seluruh grup spkNumber)
    function updateSPKStatus(spkIdOrNumber, newStatus) {
        const key = String(spkIdOrNumber || '').trim();
        const matches = spkOrdersList.filter(s => s.spkId === key || s.id === key || s.spkNumber === key);
        if (matches.length === 0) return;
        matches.forEach(m => { m.productionStatus = newStatus; });
        saveSpkData();
        if (typeof window.showToast === 'function') {
            window.showToast(`Status ${matches[0].spkNumber} diperbarui.`);
        }
        renderSPKView();
    }

    // 1-Click Konversi SPK Selesai menjadi Surat Jalan
    function convertSPKToSuratJalan(spkInput) {
        let spk = null;
        if (typeof spkInput === 'string') {
            spk = spkOrdersList.find(s => s.spkId === spkInput || s.id === spkInput || s.spkNumber === spkInput);
        } else if (typeof spkInput === 'object' && spkInput !== null) {
            spk = spkInput;
        }
        if (!spk) return null;

        const groupItems = spk.spkNumber
            ? spkOrdersList.filter(s => s.spkNumber === spk.spkNumber)
            : [spk];
        const itemsList = groupItems.length > 0 ? groupItems : [spk];

        if (spk.isSplit && spk.parentSpkId) {
            const agg = getSPKAggregateStatus(spk.parentSpkId, spkOrdersList);
            if (agg && agg.status !== 'completed') {
                const confirmed = (typeof window !== 'undefined' && typeof window.confirm === 'function')
                    ? window.confirm(`Perhatian: SPK ${spk.parentSpkNumber || spk.spkNumber} di-split ke ${agg.totalParts} mesin dan baru ${agg.completedParts} bagian selesai. Ingin membuat Surat Jalan parsial?`)
                    : true;
                if (!confirmed) return null;
            }
        }

        const todayDate = new Date();
        const dateFolder = todayDate.toISOString().slice(0, 10);
        const tripId = `TRIP_FROM_SPK_${Date.now()}`;
        const shortCode = (typeof window.sjImportEngine !== 'undefined') ? window.sjImportEngine.generateUniqueCode('WK') : 'WK-SPK1';
        const sjNumber = spk.noSJ || `SJ/SPK/${todayDate.getFullYear()}/${String(todayDate.getMonth()+1).padStart(2,'0')}/${Math.floor(1000 + Math.random() * 9000)}`;
        const qrPayload = `WTRACK|SJ|${tripId}|${sjNumber}|${shortCode}`;

        // Deteksi Region alamat jika ada
        const clientAddr = spk.alamatKlien || spk.address || '';
        const region = (typeof window.sjImportEngine !== 'undefined') 
            ? window.sjImportEngine.detectRegion(clientAddr, spk.clientName || spk.customer) 
            : (spk.region || 'Jakarta Pusat');

        const branch = spk.productionBranch || spk.branch || 'pusat';

        const sjItems = itemsList.map((it, idx) => ({
            no: idx + 1,
            nama: it.namaBarang || it.namaProduk || it.jobTitle || 'Produk Cetak',
            ukuran: it.ukuran || ((it.specs || '').match(/Size:\s*([^|]+)/i)?.[1]?.trim()) || '-',
            qty: it.qty || 1,
            satuan: it.satuan || 'Pcs'
        }));

        const newTrip = {
            id: tripId,
            tripId: tripId,
            noSJ: sjNumber,
            sjNumber: sjNumber,
            uniqueCode: shortCode,
            shortCode: shortCode,
            qrPayload: qrPayload,
            dateFolder: dateFolder,
            date: dateFolder,
            customer: spk.clientName || spk.customer || 'Klien Percetakan',
            address: clientAddr || `Alamat Klien ${spk.clientName || spk.customer || ''}`,
            region: region,
            printLocation: branch,
            originBranch: branch,
            branchId: branch,
            branchWorkflowStatus: (branch === 'cikokol') ? 'packing' : 'ready',
            status: 'pool',
            items: sjItems,
            destinations: [{
                stopIndex: 1,
                sjNumber: sjNumber,
                shortCode: shortCode,
                locationName: spk.clientName || spk.customer || 'Klien',
                address: clientAddr || 'Alamat Pengiriman',
                itemsSummary: sjItems.map(i => `${i.nama} (${i.ukuran})`).join(' | '),
                qty: spk.qty || '1 Koli',
                items: sjItems,
                latitude: -6.2088,
                longitude: 106.8456,
                status: 'pending'
            }]
        };

        if (window.allCurrentTrips) {
            window.allCurrentTrips.unshift(newTrip);
        }
        if (window.mockDatabase && window.mockDatabase.suratJalanList) {
            window.mockDatabase.suratJalanList.unshift(newTrip);
        }

        itemsList.forEach(it => { it.linkedSjId = tripId; });
        saveSpkData();

        if (typeof window.showToast === 'function') {
            window.showToast(`✅ Berhasil membuat Surat Jalan (${sjNumber}) dari ${spk.spkNumber || spk.noSPK || 'SPK'}! Data masuk ke SJ Pool.`);
        }

        if (typeof renderSPKView === 'function') {
            try { renderSPKView(); } catch(e) {}
        }
        if (typeof window.renderUnifiedPoolView === 'function') {
            try { window.renderUnifiedPoolView(); } catch(e) {}
        }

        if (typeof window.loadPoolTrips === 'function') window.loadPoolTrips();
        if (typeof window.renderRecentShipments === 'function') window.renderRecentShipments();

        return newTrip;
    }

    // Helper normalisasi nama branch ke 4 Branch resmi Wellen
    function normalizeBranch(b) {
        if (!b) return 'DM 2';
        const s = String(b).trim().toLowerCase();
        if (s === 'dm 1' || s === 'dm1') return 'DM 1';
        if (s === 'dm 2' || s === 'dm2' || s === 'pusat') return 'DM 2';
        if (s === 'dm 3' || s === 'dm3') return 'DM 3';
        if (s === 'cikokol') return 'Cikokol';
        return 'DM 2';
    }

    // Helper mengambil daftar mesin per branch
    function getMachinesForBranch(branch) {
        const normBranch = normalizeBranch(branch);
        if (typeof window !== 'undefined' && window.MachineMaster && typeof window.MachineMaster.read === 'function') {
            const all = window.MachineMaster.read();
            if (Array.isArray(all) && all.length > 0) {
                const filtered = all.filter(m => normalizeBranch(m.branch) === normBranch && m.status !== 'maintenance');
                if (filtered.length > 0) return filtered;
            }
        }

        if (normBranch === 'DM 1') {
            return [
                { id: 'MSN-DM1-01', name: 'SQ IMPALA 5' },
                { id: 'MSN-DM1-02', name: 'SUMMA' },
                { id: 'MSN-DM1-03', name: 'YH 13' },
                { id: 'MSN-DM1-04', name: 'LASER' },
                { id: 'MSN-DM1-05', name: 'DOCAN' }
            ];
        } else if (normBranch === 'DM 3') {
            return [
                { id: 'MSN-DM3-01', name: 'EFI MATAN 5M - Unit 1' },
                { id: 'MSN-DM3-02', name: 'EFI MATAN 5M - Unit 2' },
                { id: 'MSN-DM3-03', name: 'Seaming' },
                { id: 'MSN-DM3-04', name: 'Roland ECO (Proof)' }
            ];
        } else if (normBranch === 'Cikokol') {
            return [
                { id: 'MSN-CIK-01', name: 'HP Indigo A3' }
            ];
        } else {
            return [
                { id: 'MSN-DM2-IN-01', name: 'EPSON S60X2 - Unit 1' },
                { id: 'MSN-DM2-IN-04', name: 'EPSON S80 - Unit 1' },
                { id: 'MSN-DM2-IN-08', name: 'LATEX' },
                { id: 'MSN-DM2-IN-09', name: 'UV PULMEN' },
                { id: 'MSN-DM2-IN-10', name: 'JWEI 3.2' },
                { id: 'MSN-DM2-IN-11', name: 'JWEI 1.6 - Unit 1' },
                { id: 'MSN-DM2-OUT-01', name: 'Mesin 1024 i lebar 3.2 - Unit 1' },
                { id: 'MSN-DM2-OUT-04', name: 'Mesin 512i lebar 3.2 - Unit 1' }
            ];
        }
    }

    // State Preview SPK Import
    let currentSPKPreviewList = [];
    let currentSplittingItemIndex = -1;
    let currentSplitParts = [];

    // Klasifikasi baris SPK import untuk mendeteksi nomor SPK yang sudah pernah diimpor (seperti SJ Import)
    function classifySpkImportRows(rows, existingList) {
        initSpkData();
        let existing = Array.isArray(existingList) ? existingList : (spkOrdersList || []);
        try {
            if (typeof localStorage !== 'undefined') {
                const raw = localStorage.getItem(SPK_STORAGE_KEY);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (Array.isArray(parsed) && parsed.length) existing = parsed;
                }
            }
        } catch(e) {}

        const normalizeKey = key => {
            if (!key) return '';
            return formatSpkNumber(String(key).trim()).toUpperCase().replace(/\s+/g, '');
        };

        const storedNumbers = new Set(existing.map(it => normalizeKey(it.spkNumber || it.noSPK || it.id)).filter(Boolean));
        const seenFilesBySpk = new Map();

        return (rows || []).map((row, idx) => {
            const key = normalizeKey(row.spkNumber || row.id || row.spkId);
            let duplicateReason = '';

            if (key && storedNumbers.has(key)) {
                duplicateReason = 'Sudah pernah diimpor';
            } else if (key) {
                const fileOfOrigin = seenFilesBySpk.get(key);
                if (fileOfOrigin !== undefined && fileOfOrigin !== (row.sourceFile || `file_${idx}`)) {
                    duplicateReason = 'Duplikat dalam unggahan ini';
                } else {
                    seenFilesBySpk.set(key, row.sourceFile || `file_${idx}`);
                }
            }

            const isDup = Boolean(duplicateReason);
            return {
                ...row,
                duplicateReason,
                isDuplicate: isDup,
                previewSelected: row.previewSelected !== undefined ? (!isDup && row.previewSelected) : !isDup
            };
        });
    }

    // Reset Modal Preview SPK ke Tampilan Bersih (Clean)
    function resetSPKImportPreview() {
        currentSPKPreviewList = [];
        currentSplittingItemIndex = -1;
        currentSplitParts = [];
        if (typeof document !== 'undefined') {
            const fileInput = document.getElementById('spk-excel-native-input');
            if (fileInput) fileInput.value = '';
            const folderInput = document.getElementById('spk-folder-native-input');
            if (folderInput) folderInput.value = '';
        }
        renderSPKPreviewTable();
    }

    // Buka Modal Import SPK dengan Tampilan Bersih (Clean)
    function openSPKImportModal() {
        resetSPKImportPreview();
        if (typeof document !== 'undefined') {
            initModalCleanListeners();
            const modalEl = document.getElementById('modal-spk-import-preview');
            if (modalEl && typeof bootstrap !== 'undefined') {
                const bs = bootstrap.Modal.getOrCreateInstance(modalEl);
                bs.show();
            }
        }
    }

    // Pasang listener pada event modal ditutup (hidden.bs.modal) agar selalu bersih saat dibuka berikutnya
    function initModalCleanListeners() {
        if (typeof document === 'undefined') return;
        const modalEl = document.getElementById('modal-spk-import-preview');
        if (!modalEl || typeof modalEl.addEventListener !== 'function') return;
        if (modalEl._cleanListenerAttached) return;
        modalEl._cleanListenerAttached = true;
        if (modalEl.dataset) modalEl.dataset.cleanListenerAttached = 'true';
        modalEl.addEventListener('hidden.bs.modal', () => {
            resetSPKImportPreview();
        });
    }

    // Render Tabel Preview SPK di Modal
    function renderSPKPreviewTable() {
        const tbody = document.getElementById('spk-import-preview-tbody');
        const countBadge = document.getElementById('spk-import-count-badge');
        const bulkDelBtn = document.getElementById('btn-spk-bulk-delete');
        const checkAll = document.getElementById('check-all-preview-spk');
        const commitBtn = document.getElementById('btn-spk-commit-import');

        const nonDuplicateRows = currentSPKPreviewList.filter(s => !s.duplicateReason);
        const duplicateRows = currentSPKPreviewList.filter(s => s.duplicateReason);
        const uniqueValidCount = new Set(nonDuplicateRows.map(s => formatSpkNumber(s.spkNumber || s.id || '').toUpperCase().replace(/\s+/g, '')).filter(Boolean)).size;
        const uniqueDuplicateCount = new Set(duplicateRows.map(s => formatSpkNumber(s.spkNumber || s.id || '').toUpperCase().replace(/\s+/g, '')).filter(Boolean)).size;

        if (countBadge) {
            if (currentSPKPreviewList.length === 0) {
                countBadge.innerText = '0 SPK';
            } else if (duplicateRows.length > 0) {
                countBadge.innerText = `${uniqueValidCount} SPK baru · ${uniqueDuplicateCount} duplikat dilewati`;
            } else {
                countBadge.innerText = `${uniqueValidCount} SPK`;
            }
        }

        if (commitBtn) {
            const hasSavable = currentSPKPreviewList.some(s => !s.duplicateReason && s.previewSelected !== false);
            if (!hasSavable) {
                commitBtn.disabled = true;
                commitBtn.style.opacity = '0.5';
                commitBtn.style.cursor = 'not-allowed';
            } else {
                commitBtn.disabled = false;
                commitBtn.style.opacity = '1';
                commitBtn.style.cursor = 'pointer';
            }
        }

        if (checkAll) {
            const savableRows = nonDuplicateRows.filter(s => s.previewSelected !== false);
            checkAll.disabled = nonDuplicateRows.length === 0;
            checkAll.checked = nonDuplicateRows.length > 0 && savableRows.length === nonDuplicateRows.length;
            checkAll.indeterminate = nonDuplicateRows.length > 0 && savableRows.length > 0 && savableRows.length < nonDuplicateRows.length;
        }

        if (!tbody) return;

        if (currentSPKPreviewList.length === 0) {
            tbody.innerHTML = `<tr>
                <td colspan="12" class="text-center py-5 text-muted">
                    <div class="py-4">
                        <i class="bi bi-file-earmark-arrow-up fs-1 text-primary d-inline-block mb-2" style="opacity: 0.75;"></i>
                        <div class="fw-semibold text-dark mb-1" style="font-size: 0.92rem;">Belum Ada File SPK yang Dipilih</div>
                        <div class="text-muted extra-small" style="font-weight: 400;">Silakan klik tombol <b>File</b> atau <b>Folder</b> di atas untuk memuat file Excel (.xlsx / .xls) atau .csv</div>
                    </div>
                </td>
            </tr>`;
            if (bulkDelBtn) bulkDelBtn.style.display = 'none';
            if (checkAll) {
                checkAll.checked = false;
                checkAll.disabled = true;
            }
            return;
        }

        tbody.innerHTML = currentSPKPreviewList.map((s, idx) => {
            const spkNumDisplay = formatSpkNumber(s.spkNumber || s.spkId || '-');
            const invoiceDisplay = String(s.invoice || s.invoiceNumber || '-').trim() || '-';
            const clientDisplay = toIndonesianTitleCase(s.clientName || s.customer || '-');
            const machineDisplay = toIndonesianTitleCase(s.machine || s.machineName || '-');
            const barangDisplay = toIndonesianTitleCase(s.namaBarang || s.jobTitle || '-');
            const qtyDisplay = toIndonesianTitleCase(s.qty || '1 Pcs');
            const finishingDisplay = toIndonesianTitleCase(s.finishing || '-');
            const deadlineDisplay = formatDeadlineDisplay(s.deadline || s.deadlineAt, '-');
            const isDup = Boolean(s.duplicateReason);
            const isChecked = !isDup && s.previewSelected !== false;

            return `
                <tr class="${isDup ? 'table-light opacity-75' : ''}">
                    <td class="text-center" style="width: 38px;">
                        <input type="checkbox" class="form-check-input spk-preview-row-checkbox" data-index="${idx}" ${isDup ? 'disabled' : isChecked ? 'checked' : ''} onchange="window.spkManager && window.spkManager.updateSPKRowSelection(${idx}, this.checked)">
                    </td>
                    <td class="text-center text-dark" style="width: 38px; font-weight: 400;">${idx + 1}</td>
                    <td style="width: 180px; min-width: 170px;">
                        <span class="fw-normal text-dark font-monospace text-nowrap d-inline-block" style="font-size: 0.82rem;" title="${escapeHtmlAttr(spkNumDisplay)}">${escapeHtmlAttr(spkNumDisplay)}</span>
                        ${isDup ? `<small class="d-block text-warning" style="font-size: 11px;"><i class="bi bi-exclamation-triangle me-1"></i>${escapeHtmlAttr(s.duplicateReason)} — dilewati</small>` : ''}
                    </td>
                    <td style="width: 140px;">
                        <span class="fw-normal text-dark font-monospace text-truncate d-inline-block" style="max-width: 130px; font-size: 0.8rem;" title="${escapeHtmlAttr(invoiceDisplay)}">${escapeHtmlAttr(invoiceDisplay)}</span>
                    </td>
                    <td style="width: 155px;">
                        <span class="fw-normal text-dark text-truncate d-inline-block" style="max-width: 145px; font-size: 0.8rem;" title="${clientDisplay}">${clientDisplay}</span>
                    </td>
                    <td style="width: 135px;">
                        <span class="fw-normal text-dark text-truncate d-inline-block" style="max-width: 125px; font-size: 0.8rem;" title="${machineDisplay}">${machineDisplay}</span>
                    </td>
                    <td style="min-width: 200px;">
                        <span class="fw-normal text-dark text-truncate d-inline-block" style="max-width: 240px; font-size: 0.8rem;" title="${barangDisplay}">${barangDisplay}</span>
                    </td>
                    <td style="width: 100px;">
                        <span class="fw-normal text-dark" style="font-size: 0.8rem;">${s.ukuran || '-'}</span>
                    </td>
                    <td class="text-end" style="width: 80px;">
                        <span class="fw-normal text-dark" style="font-size: 0.8rem;">${qtyDisplay}</span>
                    </td>
                    <td style="width: 120px;">
                        <span class="fw-normal text-dark text-truncate d-inline-block" style="max-width: 110px; font-size: 0.8rem;" title="${finishingDisplay}">${finishingDisplay}</span>
                    </td>
                    <td style="width: 125px;">
                        <span class="fw-normal text-dark font-monospace text-nowrap d-inline-flex align-items-center gap-1" style="font-size: 0.78rem;" title="${escapeHtmlAttr(deadlineDisplay)}"><i class="bi bi-calendar-event text-danger"></i>${escapeHtmlAttr(deadlineDisplay)}</span>
                    </td>
                    <td class="text-center" style="width: 38px;">
                        <button type="button" class="mm-icon-button mm-disable" onclick="window.spkManager && window.spkManager.deleteSPKRow(${idx})" title="Hapus baris ini" aria-label="Hapus baris ini">
                            <i class="bi bi-trash"></i>
                        </button>
                    </td>
                </tr>
            `;
        }).join('');

        updateSPKSelection();
    }

    function onPreviewBranchChange(idx, branch) {
        if (!currentSPKPreviewList[idx]) return;
        const norm = normalizeBranch(branch);
        currentSPKPreviewList[idx].originBranch = norm;
        currentSPKPreviewList[idx].branch = norm;
        currentSPKPreviewList[idx].productionBranch = norm;

        const machines = getMachinesForBranch(norm);
        currentSPKPreviewList[idx].machineName = machines[0]?.name || 'Digital Print';
        currentSPKPreviewList[idx].machine = currentSPKPreviewList[idx].machineName;
        currentSPKPreviewList[idx].machineId = machines[0]?.id || '';
        renderSPKPreviewTable();
    }

    function onPreviewMachineChange(idx, machineName) {
        if (!currentSPKPreviewList[idx]) return;
        currentSPKPreviewList[idx].machineName = machineName;
        currentSPKPreviewList[idx].machine = machineName;
    }

    function openSplitModal(index) {
        if (index < 0 || index >= currentSPKPreviewList.length) return;
        currentSplittingItemIndex = index;
        const item = currentSPKPreviewList[index];

        const rawQty = parseFloat(String(item.qty || '1').replace(/[^\d.]/g, '')) || 1;
        const half1 = Math.ceil(rawQty / 2);
        const half2 = rawQty - half1;
        const currBranch = normalizeBranch(item.productionBranch || item.branch);
        const machines = getMachinesForBranch(currBranch);
        const defaultMachine = machines[0]?.name || item.machineName || 'Digital Print';

        currentSplitParts = [
            { qty: half1, branch: currBranch, machineName: defaultMachine },
            { qty: half2, branch: currBranch, machineName: machines[1]?.name || defaultMachine }
        ];

        const nameEl = document.getElementById('split-item-name');
        const specsEl = document.getElementById('split-item-specs');
        const qtyEl = document.getElementById('split-item-total-qty');

        if (nameEl) nameEl.textContent = item.namaBarang || item.jobTitle || 'Item SPK';
        if (specsEl) specsEl.textContent = `Ukuran: ${item.ukuran || '-'} | Finishing: ${item.finishing || '-'}`;
        if (qtyEl) qtyEl.textContent = `${rawQty} Pcs`;

        renderSplitModalParts();
        updateSplitValidation();

        const modalEl = document.getElementById('modal-spk-split');
        if (modalEl && typeof bootstrap !== 'undefined' && bootstrap.Modal) {
            bootstrap.Modal.getOrCreateInstance(modalEl).show();
        }
    }

    function renderSplitModalParts() {
        const container = document.getElementById('split-parts-container');
        if (!container) return;

        container.innerHTML = currentSplitParts.map((part, pIdx) => {
            const letter = String.fromCharCode(65 + pIdx);
            const branch = normalizeBranch(part.branch);
            const machines = getMachinesForBranch(branch);

            return `
                <div class="p-2.5 bg-white rounded-3 border d-flex align-items-center gap-2 flex-wrap" style="border-color:#EAECF0 !important;">
                    <span class="badge bg-secondary px-2 py-1" style="font-size:11px;">Part ${letter}</span>
                    <div style="width: 100px;">
                        <input type="number" class="form-control form-control-sm aerotrack-input text-end font-monospace split-part-qty" data-index="${pIdx}" value="${part.qty}" min="1" oninput="window.spkManager.onSplitPartQtyChange(${pIdx}, this.value)" placeholder="Qty">
                    </div>
                    <div style="width: 110px;">
                        <select class="form-select form-select-sm aerotrack-select" onchange="window.spkManager.onSplitPartBranchChange(${pIdx}, this.value)">
                            <option value="DM 1" ${branch === 'DM 1' ? 'selected' : ''}>DM 1</option>
                            <option value="DM 2" ${branch === 'DM 2' ? 'selected' : ''}>DM 2</option>
                            <option value="DM 3" ${branch === 'DM 3' ? 'selected' : ''}>DM 3</option>
                            <option value="Cikokol" ${branch === 'Cikokol' ? 'selected' : ''}>Cikokol</option>
                        </select>
                    </div>
                    <div style="flex: 1; min-width: 160px;">
                        <select class="form-select form-select-sm aerotrack-select" onchange="window.spkManager.onSplitPartMachineChange(${pIdx}, this.value)">
                            ${machines.map(m => `<option value="${m.name}" ${part.machineName === m.name ? 'selected' : ''}>${m.name}</option>`).join('')}
                        </select>
                    </div>
                    ${currentSplitParts.length > 2 ? `
                        <button type="button" class="btn btn-sm btn-light border py-1 px-2 text-danger" onclick="window.spkManager.removeSplitPartRow(${pIdx})" title="Hapus bagian ini">
                            <i class="bi bi-x-lg"></i>
                        </button>
                    ` : ''}
                </div>
            `;
        }).join('');
    }

    function addSplitPartRow() {
        const pIdx = currentSplitParts.length;
        const lastPart = currentSplitParts[pIdx - 1] || { branch: 'DM 2' };
        const branch = normalizeBranch(lastPart.branch);
        const machines = getMachinesForBranch(branch);
        currentSplitParts.push({
            qty: 1,
            branch: branch,
            machineName: machines[0]?.name || 'Digital Print'
        });
        renderSplitModalParts();
        updateSplitValidation();
    }

    function removeSplitPartRow(pIdx) {
        if (currentSplitParts.length <= 2) return;
        currentSplitParts.splice(pIdx, 1);
        renderSplitModalParts();
        updateSplitValidation();
    }

    function onSplitPartQtyChange(pIdx, val) {
        if (currentSplitParts[pIdx]) {
            currentSplitParts[pIdx].qty = parseFloat(val) || 0;
            updateSplitValidation();
        }
    }

    function onSplitPartBranchChange(pIdx, branch) {
        if (currentSplitParts[pIdx]) {
            currentSplitParts[pIdx].branch = branch;
            const machines = getMachinesForBranch(branch);
            currentSplitParts[pIdx].machineName = machines[0]?.name || 'Digital Print';
            renderSplitModalParts();
            updateSplitValidation();
        }
    }

    function onSplitPartMachineChange(pIdx, machineName) {
        if (currentSplitParts[pIdx]) {
            currentSplitParts[pIdx].machineName = machineName;
        }
    }

    function updateSplitValidation() {
        const item = currentSPKPreviewList[currentSplittingItemIndex];
        if (!item) return;

        const originalQty = parseFloat(String(item.qty || '1').replace(/[^\d.]/g, '')) || 1;
        const totalSplit = currentSplitParts.reduce((sum, p) => sum + (parseFloat(p.qty) || 0), 0);
        const diff = originalQty - totalSplit;

        const alertEl = document.getElementById('split-validation-alert');
        const applyBtn = document.getElementById('btn-apply-split');

        if (alertEl) {
            if (Math.abs(diff) < 0.001) {
                alertEl.className = 'p-2.5 rounded-3 border bg-success-subtle border-success text-success d-flex align-items-center justify-content-between';
                alertEl.innerHTML = `<span><i class="bi bi-check-circle me-1.5"></i>Kuantitas pas: <b>${totalSplit}</b> dari <b>${originalQty}</b> pcs</span>`;
                if (applyBtn) applyBtn.disabled = false;
            } else if (diff > 0) {
                alertEl.className = 'p-2.5 rounded-3 border bg-warning-subtle border-warning text-warning-emphasis d-flex align-items-center justify-content-between';
                alertEl.innerHTML = `<span><i class="bi bi-exclamation-triangle me-1.5"></i>Kurang <b>${diff}</b> pcs (Terbagi ${totalSplit} dari ${originalQty})</span>`;
                if (applyBtn) applyBtn.disabled = true;
            } else {
                alertEl.className = 'p-2.5 rounded-3 border bg-danger-subtle border-danger text-danger d-flex align-items-center justify-content-between';
                alertEl.innerHTML = `<span><i class="bi bi-x-circle me-1.5"></i>Berlebih <b>${Math.abs(diff)}</b> pcs (Terbagi ${totalSplit} dari ${originalQty})</span>`;
                if (applyBtn) applyBtn.disabled = true;
            }
        }
    }

    function applySplit() {
        if (currentSplittingItemIndex < 0 || !currentSPKPreviewList[currentSplittingItemIndex]) return;

        try {
            splitSPKItem(currentSPKPreviewList, currentSplittingItemIndex, currentSplitParts);
            renderSPKPreviewTable();

            const modalEl = document.getElementById('modal-spk-split');
            if (modalEl && typeof bootstrap !== 'undefined' && bootstrap.Modal) {
                const inst = bootstrap.Modal.getInstance(modalEl);
                if (inst) inst.hide();
            }

            if (typeof window.showToast === 'function') {
                window.showToast(`✂️ SPK berhasil di-split ke ${currentSplitParts.length} bagian mesin.`);
            }
        } catch (err) {
            alert(err.message || 'Gagal menerapkan split SPK');
        }
    }

    function revertSplit(parentSpkId) {
        if (!confirm("Satukan kembali pecahan SPK ini menjadi 1 item utuh?")) return;
        revertSplitSPKItem(currentSPKPreviewList, parentSpkId);
        renderSPKPreviewTable();
        if (typeof window.showToast === 'function') {
            window.showToast("↩️ SPK berhasil disatukan kembali.");
        }
    }

    // Hapus satu baris SPK di preview
    function deleteSPKRow(index) {
        if (index >= 0 && index < currentSPKPreviewList.length) {
            currentSPKPreviewList.splice(index, 1);
            renderSPKPreviewTable();
        }
    }

    // Update pemilihan per baris di preview SPK
    function updateSPKRowSelection(idx, checked) {
        if (currentSPKPreviewList[idx] && !currentSPKPreviewList[idx].duplicateReason) {
            currentSPKPreviewList[idx].previewSelected = checked;
        }
        updateSPKSelection();
        const commitBtn = document.getElementById('btn-spk-commit-import');
        if (commitBtn) {
            const hasSavable = currentSPKPreviewList.some(s => !s.duplicateReason && s.previewSelected !== false);
            commitBtn.disabled = !hasSavable;
            commitBtn.style.opacity = hasSavable ? '1' : '0.5';
            commitBtn.style.cursor = hasSavable ? 'pointer' : 'not-allowed';
        }
    }

    // Centang / Lepas semua baris preview SPK (hanya baris valid, baris duplikat tetap disabled)
    function toggleAllSPKPreview(checked) {
        currentSPKPreviewList.forEach(s => {
            if (!s.duplicateReason) {
                s.previewSelected = checked;
            }
        });
        document.querySelectorAll('.spk-preview-row-checkbox:not(:disabled)').forEach(cb => cb.checked = checked);
        updateSPKSelection();
        const commitBtn = document.getElementById('btn-spk-commit-import');
        if (commitBtn) {
            const hasSavable = currentSPKPreviewList.some(s => !s.duplicateReason && s.previewSelected !== false);
            commitBtn.disabled = !hasSavable;
            commitBtn.style.opacity = hasSavable ? '1' : '0.5';
            commitBtn.style.cursor = hasSavable ? 'pointer' : 'not-allowed';
        }
    }

    // Update status tombol bulk delete SPK dan check-all
    function updateSPKSelection() {
        const checkedBoxes = document.querySelectorAll('.spk-preview-row-checkbox:not(:disabled):checked');
        const bulkDelBtn = document.getElementById('btn-spk-bulk-delete');
        const checkAll = document.getElementById('check-all-preview-spk');
        const nonDuplicateCount = currentSPKPreviewList.filter(s => !s.duplicateReason).length;

        if (bulkDelBtn) {
            bulkDelBtn.style.display = checkedBoxes.length > 0 ? 'inline-block' : 'none';
            bulkDelBtn.title = `Hapus ${checkedBoxes.length} SPK terpilih`;
        }
        if (checkAll) {
            checkAll.disabled = nonDuplicateCount === 0;
            checkAll.checked = nonDuplicateCount > 0 && checkedBoxes.length === nonDuplicateCount;
            checkAll.indeterminate = nonDuplicateCount > 0 && checkedBoxes.length > 0 && checkedBoxes.length < nonDuplicateCount;
        }
    }

    // Bulk hapus baris yang dicentang di preview SPK
    function deleteSelectedSPKRows() {
        const checkedBoxes = Array.from(document.querySelectorAll('.spk-preview-row-checkbox:checked'));
        if (checkedBoxes.length === 0) return;

        const indicesToDelete = checkedBoxes.map(cb => parseInt(cb.getAttribute('data-index'), 10)).sort((a, b) => b - a);
        indicesToDelete.forEach(idx => {
            if (idx >= 0 && idx < currentSPKPreviewList.length) {
                currentSPKPreviewList.splice(idx, 1);
            }
        });

        renderSPKPreviewTable();
        if (typeof window.showToast === 'function') {
            window.showToast(`🗑️ ${indicesToDelete.length} SPK dihapus dari daftar preview.`);
        }
    }

    // Parse Satu File Excel SPK
    async function parseSPKFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = function(e) {
                try {
                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const sheet = workbook.Sheets[workbook.SheetNames[0]];
                    const rows2D = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
                    if (!rows2D || rows2D.length === 0) return resolve([]);

                    let detectedClientName = 'Wellen DM';
                    let detectedSpkNumber = '';
                    let detectedInvoice = '';
                    let detectedDeadline = '';
                    let detectedDate = '';
                    let detectedFileName = '';
                    let headerRowIndex = -1;

                    // Scan seluruh baris sheet (atas & bawah) untuk metadata SPK, Klien, Invoice, Dateline, Tgl
                    for (let r = 0; r < rows2D.length; r++) {
                        const rowCells = rows2D[r].map(c => String(c || '').trim());
                        for (let c = 0; c < rowCells.length; c++) {
                            const cellVal = rowCells[c];
                            if (!cellVal) continue;
                            // Cek jika satu sel berisi "Nama Pemberi Kerja : PT ..." atau sel sebelahnya adalah nilainya
                            const mClientInline = cellVal.match(/^(?:nama\s*pemberi\s*kerja|pemberi\s*kerja|customer|pelanggan|klien)\s*[:\-]\s*(.+)$/i);
                            if (mClientInline && mClientInline[1].trim()) {
                                detectedClientName = mClientInline[1].trim();
                            } else if (/^(?:nama\s*pemberi\s*kerja|pemberi\s*kerja|customer|pelanggan|klien)\s*[:\-]?$/i.test(cellVal)) {
                                const nextNonEmpty = rowCells.slice(c + 1).find(v => v && !/^[:\-]$/.test(v));
                                if (nextNonEmpty) detectedClientName = nextNonEmpty.replace(/^[:\-]\s*/, '').trim();
                            }
                            const mSpkInline = cellVal.match(/^(?:no\.?\s*spk|nomor\s*spk|spk)\s*[:\-]\s*(.+)$/i);
                            if (mSpkInline && mSpkInline[1].trim() && !detectedSpkNumber) {
                                detectedSpkNumber = mSpkInline[1].trim();
                            } else if (/^(?:no\.?\s*spk|nomor\s*spk|spk)\s*[:\-]?$/i.test(cellVal) && !detectedSpkNumber) {
                                const nextSpk = rowCells.slice(c + 1).find(v => v && !/^[:\-]$/.test(v));
                                if (nextSpk) detectedSpkNumber = nextSpk.replace(/^[:\-]\s*/, '').trim();
                            }
                            const mInvInline = cellVal.match(/^(?:no\.?\s*inv(?:oice)?|nomor\s*inv(?:oice)?|invoice|no\.?\s*faktur|faktur)\s*[:\-]\s*(.+)$/i);
                            if (mInvInline && mInvInline[1].trim() && !detectedInvoice) {
                                detectedInvoice = mInvInline[1].trim();
                            } else if (/^(?:no\.?\s*inv(?:oice)?|nomor\s*inv(?:oice)?|invoice|no\.?\s*faktur|faktur)\s*[:\-]?$/i.test(cellVal) && !detectedInvoice) {
                                const nextInv = rowCells.slice(c + 1).find(v => v && !/^[:\-]$/.test(v));
                                if (nextInv) detectedInvoice = nextInv.replace(/^[:\-]\s*/, '').trim();
                            }
                            const mDeadlineInline = cellVal.match(/^(?:deadline|dateline|tgl\s*dateline|tgl\s*deadline|tanggal\s*dateline|tanggal\s*deadline|jatuh\s*tempo|due\s*date)\s*[:\-]\s*(.+)$/i);
                            if (mDeadlineInline && mDeadlineInline[1].trim() && !detectedDeadline) {
                                detectedDeadline = mDeadlineInline[1].trim();
                            } else if (/^(?:deadline|dateline|tgl\s*dateline|tgl\s*deadline|tanggal\s*dateline|tanggal\s*deadline|jatuh\s*tempo|due\s*date)\s*[:\-]?$/i.test(cellVal) && !detectedDeadline) {
                                const nextDl = rowCells.slice(c + 1).find(v => v && !/^[:\-]$/.test(v));
                                if (nextDl) detectedDeadline = nextDl.replace(/^[:\-]\s*/, '').trim();
                            }
                            const mDateInline = cellVal.match(/^(?:tgl|tanggal|tanggal\s*spk)\s*[:\-]\s*(.+)$/i);
                            if (mDateInline && mDateInline[1].trim() && !detectedDate) {
                                detectedDate = mDateInline[1].trim();
                            } else if (/^(?:tgl|tanggal|tanggal\s*spk)\s*[:\-]?$/i.test(cellVal) && !detectedDate) {
                                const nextDate = rowCells.slice(c + 1).find(v => v && !/^[:\-]$/.test(v));
                                if (nextDate) detectedDate = nextDate.replace(/^[:\-]\s*/, '').trim();
                            }
                            const mFileInline = cellVal.match(/^(?:nama\s*file|file\s*name)\s*[:\-]\s*(.+)$/i);
                            if (mFileInline && mFileInline[1].trim() && !detectedFileName) {
                                detectedFileName = mFileInline[1].trim();
                            } else if (/^(?:nama\s*file|file\s*name)\s*[:\-]?$/i.test(cellVal) && !detectedFileName) {
                                let nextFile = rowCells.slice(c + 1).find(v => v && !/^[:\-]$/.test(v));
                                if (!nextFile && r + 1 < rows.length) {
                                    const belowRow = (rows[r + 1] || []).map(v => String(v || '').trim());
                                    const belowSame = belowRow[c] || belowRow.find(v => v && !/^(dibuat|diperiksa|disetujui|dateline|deadline|invoice|total|\(_+\))/i.test(v));
                                    if (belowSame) nextFile = belowSame;
                                }
                                if (nextFile) detectedFileName = nextFile.replace(/^[:\-]\s*/, '').trim();
                            }
                        }
                        if (r < 12 && !detectedSpkNumber) {
                            const rowStr = rowCells.join(' ');
                            const matchSpkCode = rowStr.match(/\b(SPK[-_\/][A-Za-z0-9\-_\/]+|\d{3,4}[-_]\d{4,}|WPP\s*[-_0-9]+)\b/i);
                            if (matchSpkCode && matchSpkCode[1]) {
                                detectedSpkNumber = matchSpkCode[1].trim();
                            }
                        }

                        if (headerRowIndex === -1 && r < 20) {
                            const lowerCells = rowCells.map(c => c.toLowerCase());
                            const hasMesin = lowerCells.some(c => c.includes('mesin') || c === 'n');
                            const hasBarang = lowerCells.some(c => c.includes('nama barang') || c.includes('barang'));
                            if (hasMesin || hasBarang) {
                                headerRowIndex = r;
                            }
                        }
                    }

                    if (!detectedSpkNumber && file && file.name) {
                        const baseName = String(file.name).replace(/\.[^.]+$/, '').trim();
                        const fnSpk = baseName.match(/\b(WPP\s*[-_0-9]+|SPK[-_\/]?[A-Za-z0-9\-_]+|\d{3,4}[-_]\d{4,})\b/i);
                        if (fnSpk && fnSpk[1]) detectedSpkNumber = fnSpk[1].trim();
                    }

                    if (headerRowIndex === -1) headerRowIndex = 0;

                    const headerCells = rows2D[headerRowIndex].map(c => String(c || '').toLowerCase().trim());
                    const getCol = (key) => headerCells.findIndex(h => h.includes(key));
                    // Cari kolom berdasarkan beberapa kandidat nama (prioritas urut), kembalikan -1 jika tidak ada
                    const findCol = (...keys) => {
                        for (const k of keys) {
                            const exact = headerCells.findIndex(h => h === k);
                            if (exact >= 0) return exact;
                        }
                        for (const k of keys) {
                            const idx = getCol(k);
                            if (idx >= 0) return idx;
                        }
                        return -1;
                    };
                    const pick = (idx, fallback) => (idx >= 0 ? idx : fallback);

                    const colMesin = pick(findCol('mesin'), 1);
                    // Utamakan "Nama Barang" agar tidak salah ambil kolom seperti "SKU Barang Jadi"
                    const colBarang = pick(findCol('nama barang', 'nama produk', 'barang'), 2);
                    const colUkuran = pick(findCol('ukuran', 'size'), 3);
                    const colQty = pick(findCol('qty', 'jumlah'), 4);
                    const colSatuan = findCol('satuan');
                    const colFinishing = pick(findCol('finishing', 'finis'), 5);
                    const colNoSpk = findCol('no spk', 'nomor spk', 'no. spk', 'spk');
                    const colInvoice = findCol('no invoice', 'nomor invoice', 'no. invoice', 'no inv', 'no. inv', 'invoice', 'inv', 'no faktur', 'faktur');
                    const colCustomer = findCol('nama pemberi kerja', 'pemberi kerja', 'customer', 'pelanggan', 'klien');
                    const colDeadline = findCol('tgl dateline', 'tgl deadline', 'tanggal dateline', 'tanggal deadline', 'dateline', 'deadline', 'due date', 'jatuh tempo', 'target', 'tgl selesai');

                    const cell = (row, idx) => (idx >= 0 ? String(row[idx] ?? '').trim() : '');
                    const isFooterText = (txt) => /^(total|sub ?total|grand total|catatan|keterangan|mengetahui|dibuat oleh|diperiksa oleh|disetujui oleh|disetujui|dateline|deadline|invoice|nama file|tgl\b|tanggal\b|\(_+\))/i.test(txt);
                    const isMetaOrFooterRow = (row) => {
                        const nonEmpty = row.map(c => String(c || '').trim()).filter(Boolean);
                        if (!nonEmpty.length) return true;
                        const first = nonEmpty[0];
                        return /^(dateline|deadline|tgl\s*dateline|tgl\s*deadline|invoice|no\.?\s*inv(?:oice)?|nama\s*file|tgl|tanggal|total|sub\s*total|grand\s*total|catatan|keterangan|dibuat\s*oleh|diperiksa\s*oleh|disetujui\s*oleh|\(_+\))\b/i.test(first);
                    };

                    const fallbackFileSpk = (file && file.name)
                        ? String(file.name).replace(/\.[^.]+$/, '').trim()
                        : 'SPK-001';
                    let lastSpkNumber = detectedSpkNumber || fallbackFileSpk;
                    let lastInvoice = detectedInvoice || '';
                    let lastCustomer = detectedClientName;
                    const extracted = [];
                    for (let r = headerRowIndex + 1; r < rows2D.length; r++) {
                        const row = rows2D[r];
                        if (!row || row.every(c => String(c || '').trim() === '')) continue;
                        if (isMetaOrFooterRow(row)) continue;

                        const mesin = toIndonesianTitleCase(cell(row, colMesin));
                        const namaBarang = toIndonesianTitleCase(cell(row, colBarang));
                        const ukuran = cell(row, colUkuran) || '-';
                        const qtyRaw = cell(row, colQty) || '1';
                        const satuan = toIndonesianTitleCase(cell(row, colSatuan));
                        const finishing = toIndonesianTitleCase(cell(row, colFinishing)) || '-';

                        // Hanya ambil baris yang benar-benar berisi Nama Barang dari Excel (abaikan baris total/catatan/footer)
                        if (!namaBarang || isFooterText(namaBarang)) continue;

                        const rowSpk = cell(row, colNoSpk);
                        if (rowSpk) lastSpkNumber = rowSpk;
                        const rowInvoice = cell(row, colInvoice);
                        if (rowInvoice) lastInvoice = rowInvoice;
                        const rowCustomer = cell(row, colCustomer);
                        if (rowCustomer) lastCustomer = rowCustomer;

                        const spkNumber = formatSpkNumber(lastSpkNumber);
                        const invoiceValue = (lastInvoice || detectedInvoice || '').trim() || '-';
                        const customer = toIndonesianTitleCase(lastCustomer || detectedClientName);
                        const qty = /[a-z]/i.test(qtyRaw) ? toIndonesianTitleCase(qtyRaw) : `${qtyRaw} ${satuan || 'Pcs'}`;
                        const rawRowDeadline = cell(row, colDeadline);
                        const rowDeadline = rawRowDeadline || detectedDeadline || '17:00 WIB';
                        const formattedDeadline = formatDeadlineDisplay(rowDeadline, '17:00 WIB');

                        extracted.push({
                            id: `SPK_IMP_${Date.now()}_${extracted.length}`,
                            spkId: `SPK_IMP_${Date.now()}_${extracted.length}`,
                            spkNumber,
                            invoice: invoiceValue,
                            invoiceNumber: invoiceValue,
                            fileName: detectedFileName || '',
                            date: detectedDate || '',
                            clientName: customer,
                            customer,
                            jobTitle: namaBarang,
                            namaBarang,
                            ukuran,
                            qty,
                            finishing,
                            machine: mesin,
                            machineName: mesin,
                            deadline: formattedDeadline,
                            deadlineAt: formattedDeadline,
                            sourceFile: file.name
                        });
                    }

                    resolve(extracted);
                } catch(err) {
                    reject(err);
                }
            };
            reader.onerror = reject;
            reader.readAsArrayBuffer(file);
        });
    }

    // Proses Banyak File SPK (Multi-file & Folder Upload)
    async function processMultipleSPKFiles(fileList) {
        const rawFiles = Array.from(fileList || []);
        const files = rawFiles.filter(f => {
            const name = (f.name || '').toLowerCase();
            return !name.startsWith('~$') && !name.startsWith('.') && (name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv'));
        });

        if (files.length === 0) {
            alert("Tidak ada file Excel (.xlsx / .xls) atau .csv SPK yang valid.");
            return;
        }

        if (typeof window.showToast === 'function') {
            window.showToast(`Membaca ${files.length} file SPK...`, "info");
        }

        const allSPK = [];
        for (let i = 0; i < files.length; i++) {
            try {
                const spks = await parseSPKFile(files[i]);
                if (Array.isArray(spks)) {
                    spks.forEach(s => allSPK.push(s));
                }
            } catch (err) {
                console.warn(`Gagal parse file SPK "${files[i].name}":`, err);
            }
        }

        if (allSPK.length === 0) {
            alert("Tidak ada data SPK yang valid terbaca dari file!");
            return;
        }

        currentSPKPreviewList = classifySpkImportRows(allSPK);
        renderSPKPreviewTable();

        const modalEl = document.getElementById('modal-spk-import-preview');
        if (modalEl && typeof bootstrap !== 'undefined') {
            const bs = bootstrap.Modal.getOrCreateInstance(modalEl);
            bs.show();
        }

        const validRows = currentSPKPreviewList.filter(s => !s.duplicateReason);
        const dupRows = currentSPKPreviewList.filter(s => s.duplicateReason);
        const uniqueValidCount = new Set(
            validRows.map(s => String(s.spkNumber || s.sourceFile || '').trim().toLowerCase()).filter(Boolean)
        ).size;
        const uniqueDupCount = new Set(
            dupRows.map(s => String(s.spkNumber || s.sourceFile || '').trim().toLowerCase()).filter(Boolean)
        ).size;

        if (typeof window.showToast === 'function') {
            if (validRows.length === 0) {
                window.showToast(`⚠️ Semua SPK (${uniqueDupCount} SPK) sudah pernah diimpor sebelumnya / duplikat.`, "warning");
            } else if (dupRows.length > 0) {
                window.showToast(`✅ Berhasil memuat ${uniqueValidCount} SPK baru (${uniqueDupCount} SPK duplikat dilewati) ke preview!`, "info");
            } else {
                window.showToast(`✅ Berhasil memuat ${uniqueValidCount} SPK (${allSPK.length} baris item) ke preview!`, "success");
            }
        }
    }

    // Trigger Import File Excel SPK (Bisa 1 atau banyak file)
    function handleSPKExcelImport(event) {
        const files = event.target.files;
        if (!files || files.length === 0) return;

        processMultipleSPKFiles(files).finally(() => {
            event.target.value = '';
        });
    }

    // Trigger Import Folder SPK
    function handleSPKFolderSelected(event) {
        const files = event.target.files;
        if (!files || files.length === 0) return;

        processMultipleSPKFiles(files).finally(() => {
            event.target.value = '';
        });
    }

    // Set Data Contoh ke Preview SPK
    function setSPKPreviewData(sampleList) {
        currentSPKPreviewList = classifySpkImportRows(sampleList || []);
        renderSPKPreviewTable();
    }

    // Simpan SPK dari Preview ke Database & Antrian Utama (Lewati duplikat seperti SJ Import)
    function commitSPKImportPreview() {
        const notifyAlert = msg => {
            if (typeof window !== 'undefined' && typeof window.alert === 'function') window.alert(msg);
            else if (typeof alert === 'function') alert(msg);
            else console.warn(msg);
        };

        if (!currentSPKPreviewList || currentSPKPreviewList.length === 0) {
            notifyAlert("Tidak ada data SPK di preview untuk disimpan!");
            return;
        }

        initSpkData();
        const storedNumbers = new Set((spkOrdersList || []).map(it => formatSpkNumber(it.spkNumber || it.noSPK || it.id).toUpperCase().replace(/\s+/g, '')).filter(Boolean));

        const rowsToSave = currentSPKPreviewList.filter(s => {
            const key = formatSpkNumber(s.spkNumber || s.id || '').toUpperCase().replace(/\s+/g, '');
            if (s.duplicateReason || storedNumbers.has(key)) return false;
            return s.previewSelected !== false;
        });

        if (rowsToSave.length === 0) {
            notifyAlert("Semua SPK terpilih duplikat / sudah pernah diimpor. Tidak ada SPK baru yang disimpan.");
            return;
        }

        const branchSelects = document.querySelectorAll('.spk-preview-branch-select');
        branchSelects.forEach((sel, idx) => {
            if (currentSPKPreviewList[idx]) {
                currentSPKPreviewList[idx].originBranch = sel.value;
                currentSPKPreviewList[idx].branch = sel.value;
                currentSPKPreviewList[idx].productionBranch = sel.value;
            }
        });

        if (typeof window !== 'undefined' && window.WtrackProduction && typeof window.WtrackProduction.importDocuments === 'function') {
            const groupedDocs = new Map();
            rowsToSave.forEach(s => {
                const rawSpk = s.spkNumber || s.id || s.spkId || '';
                const spkNum = formatSpkNumber(rawSpk) || `SPK-${Date.now()}`;
                const key = spkNum.toUpperCase().replace(/\s+/g, '');
                if (!groupedDocs.has(key)) {
                    groupedDocs.set(key, {
                        number: spkNum,
                        invoice: String(s.invoice || s.invoiceNumber || '').replace(/^-$/, '').trim(),
                        fileName: String(s.fileName || '').trim(),
                        customer: s.clientName || s.customer || 'Wellen DM',
                        date: s.date || new Date().toISOString().slice(0, 10),
                        deadline: String(s.deadline || s.deadlineAt || '').replace(/^-$/, '').trim(),
                        sourceFile: s.sourceFile || '',
                        sheetName: s.sheetName || 'SPK',
                        lines: []
                    });
                }
                const qtyText = String(s.qty || '1').trim();
                const qtyMatch = qtyText.match(/(\d+(?:[.,]\d+)?)/);
                const qtyNum = qtyMatch ? parseFloat(qtyMatch[1].replace(',', '.')) : 1;
                const unitText = qtyText.replace(/[\d.,]+/g, '').trim() || 'pcs';
                groupedDocs.get(key).lines.push({
                    name: s.namaBarang || s.jobTitle || '-',
                    qty: qtyNum > 0 ? qtyNum : 1,
                    unit: unitText,
                    size: s.ukuran && s.ukuran !== '-' ? s.ukuran : '',
                    materialRaw: s.materialRaw || '',
                    machineRaw: s.machine || s.machineName || '',
                    finishing: s.finishing && s.finishing !== '-' ? s.finishing : '',
                    sourceSku: s.sourceSku || '',
                    sourceFile: s.sourceFile || '',
                    sourceSheet: s.sheetName || 'SPK'
                });
            });
            const docsToImport = Array.from(groupedDocs.values());
            const commitBtn = document.getElementById('btn-spk-commit-import');
            if (commitBtn) commitBtn.disabled = true;
            window.WtrackProduction.importDocuments(docsToImport)
                .then(res => {
                    const modalEl = document.getElementById('modal-spk-import-preview');
                    if (modalEl && typeof bootstrap !== 'undefined') {
                        const bs = bootstrap.Modal.getInstance(modalEl);
                        if (bs) bs.hide();
                    }
                    resetSPKImportPreview();
                    if (typeof window.showToast === 'function') {
                        window.showToast(`✅ Berhasil menyimpan ${res.savedCount} SPK ke Production Plan!${res.skippedCount > 0 ? ` (${res.skippedCount} duplikat dilewati)` : ''}`);
                    }
                })
                .catch(err => {
                    notifyAlert(err?.message || 'Gagal menyimpan SPK ke Production Plan.');
                })
                .finally(() => {
                    if (commitBtn) commitBtn.disabled = false;
                });
            return;
        }

        let savedCount = 0;
        const reversedRows = [...rowsToSave].reverse();
        reversedRows.forEach(s => {
            const isCikokol = (s.originBranch || s.branch) === 'cikokol';
            const rawSpk = s.spkNumber || s.id || s.spkId || '';
            const spkItem = {
                spkId: s.spkId || s.id || `SPK_${Date.now()}_${savedCount}`,
                id: s.id || s.spkId || `SPK_${Date.now()}_${savedCount}`,
                spkNumber: formatSpkNumber(rawSpk) || `SPK-${s.machine || 'WL'}-${savedCount + 1}`,
                invoice: String(s.invoice || s.invoiceNumber || '-').trim() || '-',
                invoiceNumber: String(s.invoice || s.invoiceNumber || '-').trim() || '-',
                clientName: s.clientName || 'Wellen DM',
                customer: s.customer || s.clientName || 'Wellen DM',
                jobTitle: s.namaBarang || s.jobTitle || '-',
                namaProduk: s.namaBarang || s.jobTitle || '-',
                namaBarang: s.namaBarang || s.jobTitle || '-',
                ukuran: s.ukuran || '-',
                finishing: s.finishing || '-',
                specs: `Size: ${s.ukuran || '-'} | Fin: ${s.finishing || '-'}`,
                qty: s.qty || '1 Pcs',
                machine: s.machine || s.machineName || '-',
                machineName: s.machine || s.machineName || '-',
                productionBranch: s.originBranch || s.branch,
                branch: s.originBranch || s.branch,
                productionStatus: isCikokol ? "printing" : "received",
                jobReceivedAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + " WIB",
                deadline: s.deadline || s.deadlineAt || "17:00 WIB",
                deadlineAt: s.deadline || s.deadlineAt || "17:00 WIB",
                linkedSjId: ""
            };
            spkOrdersList.unshift(spkItem);
            savedCount++;
        });

        saveSpkData();

        const modalEl = document.getElementById('modal-spk-import-preview');
        if (modalEl && typeof bootstrap !== 'undefined') {
            const bs = bootstrap.Modal.getInstance(modalEl);
            if (bs) bs.hide();
        }

        resetSPKImportPreview();

        const uniqueSpkCount = new Set(rowsToSave.map(s => String(s.spkNumber || '').trim().toLowerCase()).filter(Boolean)).size || 1;
        const duplicateSkipped = currentSPKPreviewList.length - rowsToSave.length;
        if (typeof window.showToast === 'function') {
            window.showToast(`✅ Berhasil menyimpan ${uniqueSpkCount} SPK (${savedCount} baris item) ke Production Plan!${duplicateSkipped > 0 ? ` (${duplicateSkipped} baris duplikat dilewati)` : ''}`);
        }

        if (typeof window.switchTab === 'function') {
            window.switchTab('spk');
        } else {
            renderSPKView();
        }
    }

    // Set Lokasi Cabang Produksi Massal di Preview SPK
    function setBulkBranch(targetBranch) {
        const checkboxes = document.querySelectorAll('.spk-preview-row-checkbox:checked');
        if (checkboxes.length === 0) {
            alert("Pilih minimal satu SPK terlebih dahulu!");
            return;
        }
        const normTarget = normalizeBranch(targetBranch);
        checkboxes.forEach(cb => {
            const idx = parseInt(cb.getAttribute('data-index'), 10);
            if (currentSPKPreviewList[idx]) {
                currentSPKPreviewList[idx].originBranch = normTarget;
                currentSPKPreviewList[idx].branch = normTarget;
                currentSPKPreviewList[idx].productionBranch = normTarget;
                const machines = getMachinesForBranch(normTarget);
                currentSPKPreviewList[idx].machineName = machines[0]?.name || 'Digital Print';
                currentSPKPreviewList[idx].machine = currentSPKPreviewList[idx].machineName;
                currentSPKPreviewList[idx].machineId = machines[0]?.id || '';
            }
        });
        renderSPKPreviewTable();
        if (typeof window.showToast === 'function') {
            window.showToast(`${checkboxes.length} SPK diatur untuk Cabang ${normTarget}.`);
        }
    }

    /**
     * Membagi (split) sebuah SPK menjadi beberapa sub-tugas mesin
     */
    function splitSPKItem(list, targetIndex, splits) {
        if (!Array.isArray(list) || targetIndex < 0 || targetIndex >= list.length) {
            throw new Error("Item SPK yang dituju tidak valid");
        }
        if (!Array.isArray(splits) || splits.length < 2) {
            throw new Error("Pembagian SPK membutuhkan minimal 2 bagian");
        }

        const parent = list[targetIndex];
        const rawQtyStr = String(parent.qty || '1').replace(/[^\d.]/g, '');
        const parentQty = parseFloat(rawQtyStr) || 1;

        let totalSplitQty = 0;
        for (const s of splits) {
            const partQty = parseFloat(s.qty);
            if (isNaN(partQty) || partQty <= 0) {
                throw new Error("Kuantitas setiap pecahan SPK harus bernilai positif");
            }
            totalSplitQty += partQty;
        }

        if (Math.abs(totalSplitQty - parentQty) > 0.001) {
            throw new Error(`Jumlah kuantitas pecahan (${totalSplitQty}) tidak sesuai dengan kuantitas awal (${parentQty})`);
        }

        const parentId = parent.spkId || parent.id || `SPK_${Date.now()}_${targetIndex}`;
        const baseSpkNumber = parent.parentSpkNumber || parent.spkNumber || `SPK-${Date.now()}`;
        const totalParts = splits.length;

        const subItems = splits.map((s, idx) => {
            const partLetter = String.fromCharCode(65 + idx);
            return {
                ...parent,
                spkId: `${parentId}_PART_${partLetter}`,
                id: `${parentId}_PART_${partLetter}`,
                spkNumber: `${baseSpkNumber}/${partLetter}`,
                parentSpkId: parentId,
                parentSpkNumber: baseSpkNumber,
                isSplit: true,
                splitPart: partLetter,
                splitTotalParts: totalParts,
                originalQty: parentQty,
                qty: s.qty,
                productionBranch: s.branch || parent.productionBranch || 'DM 2',
                branch: s.branch || parent.branch || 'DM 2',
                originBranch: s.branch || parent.originBranch || 'DM 2',
                machineName: s.machineName || parent.machineName || 'Digital Print',
                machine: s.machineName || parent.machine || 'Digital Print',
                machineId: s.machineId || ''
            };
        });

        list.splice(targetIndex, 1, ...subItems);
        return list;
    }

    /**
     * Mengembalikan sub-tugas hasil split kembali menjadi 1 item utuh
     */
    function revertSplitSPKItem(list, parentSpkId) {
        if (!Array.isArray(list) || !parentSpkId) return list;

        const firstIndex = list.findIndex(item => item.parentSpkId === parentSpkId);
        if (firstIndex === -1) return list;

        const matchingParts = list.filter(item => item.parentSpkId === parentSpkId);
        if (matchingParts.length === 0) return list;

        const firstPart = matchingParts[0];
        const restoredQty = firstPart.originalQty || matchingParts.reduce((acc, p) => acc + (parseFloat(p.qty) || 0), 0);
        const restoredSpkNumber = firstPart.parentSpkNumber || String(firstPart.spkNumber).replace(/\/[A-Z]$/, '');

        const restoredItem = {
            ...firstPart,
            spkId: parentSpkId,
            id: parentSpkId,
            spkNumber: restoredSpkNumber,
            qty: restoredQty,
            isSplit: false
        };
        delete restoredItem.parentSpkId;
        delete restoredItem.parentSpkNumber;
        delete restoredItem.splitPart;
        delete restoredItem.splitTotalParts;
        delete restoredItem.originalQty;

        const indices = [];
        for (let i = 0; i < list.length; i++) {
            if (list[i].parentSpkId === parentSpkId) {
                indices.push(i);
            }
        }

        for (let i = indices.length - 1; i >= 0; i--) {
            list.splice(indices[i], 1);
        }

        list.splice(firstIndex, 0, restoredItem);
        return list;
    }

    /**
     * Menghitung status agregat dari sebuah SPK yang di-split
     */
    function getSPKAggregateStatus(parentSpkId, list) {
        if (!Array.isArray(list) || !parentSpkId) {
            return { status: 'unknown', completedParts: 0, totalParts: 0 };
        }
        const parts = list.filter(item => item.parentSpkId === parentSpkId);
        if (parts.length === 0) {
            const single = list.find(item => (item.spkId === parentSpkId || item.id === parentSpkId));
            const isCompleted = single && (single.productionStatus === 'completed' || single.productionStatus === 'packing');
            return {
                status: isCompleted ? 'completed' : (single?.productionStatus || 'received'),
                completedParts: isCompleted ? 1 : 0,
                totalParts: 1
            };
        }

        const totalParts = parts.length;
        const completedParts = parts.filter(p => p.productionStatus === 'completed' || p.productionStatus === 'packing').length;

        let status = 'received';
        if (completedParts === totalParts) {
            status = 'completed';
        } else if (completedParts > 0 || parts.some(p => p.productionStatus === 'printing' || p.productionStatus === 'finishing')) {
            status = 'partial';
        }

        return {
            status,
            completedParts,
            totalParts,
            parts: parts.map(p => ({
                spkNumber: p.spkNumber,
                splitPart: p.splitPart,
                status: p.productionStatus,
                machineName: p.machineName,
                qty: p.qty
            }))
        };
    }

    /**
     * Format payload unik QR Code untuk lembar kerja SPK
     */
    function generateSPKQRCodePayload(spkItem) {
        if (!spkItem) return '';
        const spkNum = spkItem.spkNumber || spkItem.noSPK || 'SPK';
        const partCode = spkItem.splitPart || (spkItem.isSplit ? 'PART' : 'ALL');
        const machineId = spkItem.machineId || spkItem.machineName || '-';
        return `WTRACK:SPK:${spkNum}:${partCode}:${machineId}`;
    }

    function printWorkOrderSlip(spkId) {
        const spk = spkOrdersList.find(s => (s.spkId === spkId || s.id === spkId || s.spkNumber === spkId));
        if (!spk) return null;
        const payload = generateSPKQRCodePayload(spk);

        if (typeof window === 'undefined' || typeof window.open !== 'function') {
            return payload;
        }

        const printWin = window.open('', '_blank', 'width=650,height=750');
        if (!printWin || !printWin.document) {
            if (typeof window.alert === 'function') {
                window.alert(`Lembar Kerja SPK: ${spk.spkNumber}\nQR Code: ${payload}`);
            }
            return payload;
        }

        printWin.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8">
                <title>Lembar Kerja SPK - ${spk.spkNumber}</title>
                <style>
                    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 24px; color: #1e293b; line-height: 1.4; }
                    .header { border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center; }
                    .title { font-size: 18px; font-weight: 800; color: #0f172a; }
                    .badge { display: inline-block; padding: 4px 10px; border-radius: 6px; font-size: 12px; font-weight: 700; background: #e2e8f0; color: #0f172a; }
                    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 20px; }
                    .info-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 14px; }
                    .info-label { font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 600; margin-bottom: 2px; }
                    .info-value { font-size: 13.5px; font-weight: 700; color: #0f172a; }
                    .qr-box { border: 2px dashed #94a3b8; border-radius: 12px; padding: 20px; text-align: center; margin-top: 20px; background: #f8fafc; }
                    .qr-text { font-family: monospace; font-size: 13px; font-weight: 600; color: #334155; word-break: break-all; margin-top: 8px; }
                    @media print { .no-print { display: none; } }
                </style>
            </head>
            <body>
                <div class="header">
                    <div>
                        <div class="title">LEMBAR KERJA PRODUKSI WELLEN</div>
                        <div style="font-size: 12px; color: #64748b;">Tiket Kerja Mesin, QC & Packing</div>
                    </div>
                    <div class="badge">${spk.productionBranch || 'DM 2'}</div>
                </div>
                <div class="info-grid">
                    <div class="info-box">
                        <div class="info-label">Nomor SPK</div>
                        <div class="info-value">${spk.spkNumber} ${spk.isSplit ? `<span style="color:#f59e0b;">(Part ${spk.splitPart}/${spk.splitTotalParts})</span>` : ''}</div>
                    </div>
                    <div class="info-box">
                        <div class="info-label">Mesin Produksi</div>
                        <div class="info-value">${spk.machineName || 'Mesin Digital'}</div>
                    </div>
                    <div class="info-box">
                        <div class="info-label">Pelanggan / Klien</div>
                        <div class="info-value">${spk.clientName || spk.customer || '-'}</div>
                    </div>
                    <div class="info-box">
                        <div class="info-label">Target Kuantitas</div>
                        <div class="info-value">${spk.qty} Pcs</div>
                    </div>
                    <div class="info-box" style="grid-column: span 2;">
                        <div class="info-label">Nama Barang / Produk & Ukuran</div>
                        <div class="info-value">${spk.jobTitle || spk.namaProduk || spk.namaBarang || '-'} (${spk.specs || spk.ukuran || '-'})</div>
                    </div>
                    <div class="info-box" style="grid-column: span 2;">
                        <div class="info-label">Instruksi Finishing</div>
                        <div class="info-value">${spk.finishing || 'Sesuai Standar Cetak'}</div>
                    </div>
                </div>
                <div class="qr-box">
                    <div style="font-size: 11px; font-weight: 700; color: #475467; text-transform: uppercase;">QR Code Pelacakan Tablet (QC, Packing & Gudang)</div>
                    <div class="qr-text">${payload}</div>
                </div>
                <div class="no-print" style="margin-top: 24px; text-align: center;">
                    <button onclick="window.print()" style="padding: 8px 24px; font-size: 13px; font-weight: 600; cursor: pointer; border-radius: 6px; background: #0f172a; color: white; border: none;">Cetak Lembar Kerja</button>
                </div>
            </body>
            </html>
        `);
        printWin.document.close();
        return payload;
    }

    // Export API
    const spkAPI = {
        renderSPKView,
        toggleSPKExpand,
        groupSpkOrders,
        formatSpkNumber,
        formatDeadlineDisplay,
        filterSpkBranch,
        updateSPKStatus,
        convertSPKToSuratJalan,
        handleSPKExcelImport,
        handleSPKUpload: handleSPKExcelImport,
        handleSPKFolderSelected,
        renderSPKPreviewTable,
        deleteSPKRow,
        toggleAllSPKPreview,
        updateSPKSelection,
        deleteSelectedSPKRows,
        setBulkBranch,
        setSPKPreviewData,
        commitSPKImportPreview,
        deleteSPKOrder,
        toggleAllMainSPK,
        updateMainSPKSelection,
        deleteSelectedMainSPK,
        splitSPKItem,
        revertSplitSPKItem,
        getSPKAggregateStatus,
        generateSPKQRCodePayload,
        printWorkOrderSlip,
        openSplitModal,
        renderSplitModalParts,
        addSplitPartRow,
        removeSplitPartRow,
        onSplitPartQtyChange,
        onSplitPartBranchChange,
        onSplitPartMachineChange,
        updateSplitValidation,
        applySplit,
        revertSplit,
        onPreviewBranchChange,
        onPreviewMachineChange,
        normalizeBranch,
        getMachinesForBranch,
        openSPKImportModal,
        resetSPKImportPreview,
        initModalCleanListeners,
        classifySpkImportRows,
        updateSPKRowSelection
    };

    window.spkManager = spkAPI;
    window.SPKManager = spkAPI;
    window.commitSPKImportPreview = commitSPKImportPreview;
    window.resetSPKImportPreview = resetSPKImportPreview;
    window.openSPKImportModal = openSPKImportModal;

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initModalCleanListeners);
        } else {
            initModalCleanListeners();
        }
    }

})(typeof window !== 'undefined' ? window : global);
