/**
 * WTRACK ERP - MASTER MESIN PRODUKSI
 * Mengelola pembagian unit mesin cetak & finishing pada 4 Branch:
 * DM 1, DM 2 (Indoor & Outdoor), DM 3, dan Cikokol.
 * Mendukung fitur Add (Tambah), Edit (Ubah), Toggle Status, dan Filter Cabang.
 */
(function (root) {
    'use strict';

    const STORAGE_KEY = 'wtrack_machines_v1';
    const CATEGORY_STORAGE_KEY = 'wtrack_machine_categories_v1';

    const DEFAULT_CATEGORIES = [
        { value: 'Indoor', label: 'Indoor (Eco-Solvent / Latex / High-Res)' },
        { value: 'Outdoor', label: 'Outdoor (Solvent / Konica / Seiko)' },
        { value: 'Flatbed UV', label: 'Flatbed UV / Rigid' },
        { value: 'UV Hybrid', label: 'UV Hybrid (Roll & Flatbed)' },
        { value: 'UV Flatbed', label: 'UV Flatbed (Media Tebal)' },
        { value: 'Cutting Plotter', label: 'Cutting Plotter / JWEI / Summa' },
        { value: 'CNC Laser Cutting', label: 'CNC Laser Cutting' },
        { value: 'Digital Offset A3', label: 'Digital Offset A3+ (HP Indigo)' },
        { value: 'Finishing', label: 'Finishing / Seaming / Laminasi' },
        { value: 'Proofing', label: 'Proofing & Sample' }
    ];

    const DEFAULT_MACHINES = [
        // DM 1: Flatbed, CNC, Laser, Cutting
        { id: 'MSN-DM1-01', code: 'MSN-DM1-01', name: 'SQ IMPALA 5', branch: 'DM 1', category: 'Flatbed UV', width: '2.5m x 1.6m', status: 'active', notes: 'Rigid board & acrylic' },
        { id: 'MSN-DM1-02', code: 'MSN-DM1-02', name: 'SUMMA', branch: 'DM 1', category: 'Cutting Plotter', width: '1.6m', status: 'active', notes: 'Contour cut sticker' },
        { id: 'MSN-DM1-04', code: 'MSN-DM1-04', name: 'LASER', branch: 'DM 1', category: 'CNC Laser Cutting', width: '1.3m x 2.5m', status: 'active', notes: 'Cutting & engraving acrylic/kayu' },
        { id: 'MSN-DM1-05', code: 'MSN-DM1-05', name: 'DOCAN', branch: 'DM 1', category: 'UV Flatbed', width: '2.5m x 1.3m', status: 'active', notes: 'UV printing media tebal' },

        // DM 2: Indoor (6 jenis mesin, total 12 unit)
        { id: 'MSN-DM2-IN-01', code: 'MSN-DM2-IN-01', name: 'EPSON S60X2 - Unit 1', branch: 'DM 2', category: 'Indoor', width: '1.6m', status: 'active', notes: 'Eco-solvent indoor' },
        { id: 'MSN-DM2-IN-02', code: 'MSN-DM2-IN-02', name: 'EPSON S60X2 - Unit 2', branch: 'DM 2', category: 'Indoor', width: '1.6m', status: 'active', notes: 'Eco-solvent indoor' },
        { id: 'MSN-DM2-IN-03', code: 'MSN-DM2-IN-03', name: 'EPSON S60X2 - Unit 3', branch: 'DM 2', category: 'Indoor', width: '1.6m', status: 'active', notes: 'Eco-solvent indoor' },
        { id: 'MSN-DM2-IN-04', code: 'MSN-DM2-IN-04', name: 'EPSON S80 - Unit 1', branch: 'DM 2', category: 'Indoor', width: '1.6m', status: 'active', notes: 'High-res sticker indoor' },
        { id: 'MSN-DM2-IN-05', code: 'MSN-DM2-IN-05', name: 'EPSON S80 - Unit 2', branch: 'DM 2', category: 'Indoor', width: '1.6m', status: 'active', notes: 'High-res sticker indoor' },
        { id: 'MSN-DM2-IN-06', code: 'MSN-DM2-IN-06', name: 'EPSON S80 - Unit 3', branch: 'DM 2', category: 'Indoor', width: '1.6m', status: 'active', notes: 'High-res sticker indoor' },
        { id: 'MSN-DM2-IN-07', code: 'MSN-DM2-IN-07', name: 'EPSON S80 - Unit 4', branch: 'DM 2', category: 'Indoor', width: '1.6m', status: 'active', notes: 'High-res sticker indoor' },
        { id: 'MSN-DM2-IN-08', code: 'MSN-DM2-IN-08', name: 'LATEX', branch: 'DM 2', category: 'Indoor', width: '1.6m', status: 'active', notes: 'HP Latex odorless printing' },
        { id: 'MSN-DM2-IN-09', code: 'MSN-DM2-IN-09', name: 'UV PULMEN', branch: 'DM 2', category: 'Indoor', width: '1.6m', status: 'active', notes: 'UV roll to roll' },
        { id: 'MSN-DM2-IN-10', code: 'MSN-DM2-IN-10', name: 'JWEI 3.2', branch: 'DM 2', category: 'Indoor', width: '3.2m', status: 'active', notes: 'Digital flatbed cutting lebar' },
        { id: 'MSN-DM2-IN-11', code: 'MSN-DM2-IN-11', name: 'JWEI 1.6 - Unit 1', branch: 'DM 2', category: 'Indoor', width: '1.6m', status: 'active', notes: 'Digital flatbed cutting 1.6m' },
        { id: 'MSN-DM2-IN-12', code: 'MSN-DM2-IN-12', name: 'JWEI 1.6 - Unit 2', branch: 'DM 2', category: 'Indoor', width: '1.6m', status: 'active', notes: 'Digital flatbed cutting 1.6m' },

        // DM 2: Outdoor (2 jenis mesin, total 8 unit)
        { id: 'MSN-DM2-OUT-01', code: 'MSN-DM2-OUT-01', name: '1024 i lebar 3.2 - Unit 1', branch: 'DM 2', category: 'Outdoor', width: '3.2m', status: 'active', notes: 'Konica 1024i printhead' },
        { id: 'MSN-DM2-OUT-02', code: 'MSN-DM2-OUT-02', name: '1024 i lebar 3.2 - Unit 2', branch: 'DM 2', category: 'Outdoor', width: '3.2m', status: 'active', notes: 'Konica 1024i printhead' },
        { id: 'MSN-DM2-OUT-03', code: 'MSN-DM2-OUT-03', name: '1024 i lebar 3.2 - Unit 3', branch: 'DM 2', category: 'Outdoor', width: '3.2m', status: 'active', notes: 'Konica 1024i printhead' },
        { id: 'MSN-DM2-OUT-04', code: 'MSN-DM2-OUT-04', name: '512i lebar 3.2 - Unit 1', branch: 'DM 2', category: 'Outdoor', width: '3.2m', status: 'active', notes: 'Seiko 512i high speed' },
        { id: 'MSN-DM2-OUT-05', code: 'MSN-DM2-OUT-05', name: '512i lebar 3.2 - Unit 2', branch: 'DM 2', category: 'Outdoor', width: '3.2m', status: 'active', notes: 'Seiko 512i high speed' },
        { id: 'MSN-DM2-OUT-06', code: 'MSN-DM2-OUT-06', name: '512i lebar 3.2 - Unit 3', branch: 'DM 2', category: 'Outdoor', width: '3.2m', status: 'active', notes: 'Seiko 512i high speed' },
        { id: 'MSN-DM2-OUT-07', code: 'MSN-DM2-OUT-07', name: '512i lebar 3.2 - Unit 4', branch: 'DM 2', category: 'Outdoor', width: '3.2m', status: 'active', notes: 'Seiko 512i high speed' },
        { id: 'MSN-DM2-OUT-08', code: 'MSN-DM2-OUT-08', name: '512i lebar 3.2 - Unit 5', branch: 'DM 2', category: 'Outdoor', width: '3.2m', status: 'active', notes: 'Seiko 512i high speed' },

        // DM 3: Outdoor Super-Wide, Proofing
        { id: 'MSN-DM3-OUT-01', code: 'MSN-DM3-OUT-01', name: 'EFI MATAN 5M - UNIT 1', branch: 'DM 3', category: 'Outdoor', width: '5.0m', status: 'active', notes: 'Super-wide 5 meter roll to roll' },
        { id: 'MSN-DM3-OUT-02', code: 'MSN-DM3-OUT-02', name: 'EFI MATAN 5M - UNIT 2', branch: 'DM 3', category: 'Outdoor', width: '5.0m', status: 'active', notes: 'Super-wide 5 meter roll to roll' },
        { id: 'MSN-DM3-04', code: 'MSN-DM3-04', name: 'ROLAND ECO (PROOF)', branch: 'DM 3', category: 'Proofing', width: '1.6m', status: 'active', notes: 'Khusus pekerjaan proofing & sampel' },

        // Cikokol: Digital Offset A3
        { id: 'MSN-CKK-01', code: 'MSN-CKK-01', name: 'HP INDIGO A3', branch: 'Cikokol', category: 'Digital Offset A3', width: 'A3+ (33x48cm)', status: 'active', notes: 'Brosur, kartu nama, booklet' }
    ];

    let branchFilter = 'all';
    let searchQuery = '';

    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const arg = value => esc(JSON.stringify(String(value)));

    function parseSpeed(value) {
        if (value === null || value === undefined) return null;
        const normalized = String(value).trim().replace(',', '.');
        if (!normalized) return null;
        const num = Number(normalized);
        if (!Number.isFinite(num) || num <= 0) return null;
        return Math.round(num * 100) / 100;
    }

    function formatSpeedNumber(num) {
        if (num === null || num === undefined || !Number.isFinite(num) || num <= 0) return '';
        return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
    }

    function formatSpeed(value) {
        const num = parseSpeed(value);
        return num !== null ? `${formatSpeedNumber(num)} m²/jam` : '-';
    }

    function updateSpeedPreview(rawValue) {
        const previewEl = root.document?.getElementById('machine-speed-shift-preview');
        if (!previewEl) return;
        const val = rawValue !== undefined ? rawValue : root.document?.getElementById('machine-speed')?.value;
        const num = parseSpeed(val);
        previewEl.value = num !== null ? `${formatSpeedNumber(num * 8)} m² / shift (8 jam)` : '-';
    }

    function read() {
        try {
            const raw = root.localStorage?.getItem(STORAGE_KEY);
            if (raw !== null && raw !== undefined) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) return parsed;
            }
        } catch (e) {
            console.warn('[MachineMaster] Gagal membaca storage lokal:', e);
        }
        write(DEFAULT_MACHINES);
        return DEFAULT_MACHINES;
    }

    function write(list) {
        try {
            if (root.localStorage) {
                root.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
            }
        } catch (e) {
            console.warn('[MachineMaster] Gagal menyimpan storage lokal:', e);
        }
    }

    function readCategories() {
        let list = null;
        try {
            const raw = root.localStorage?.getItem(CATEGORY_STORAGE_KEY);
            if (raw !== null && raw !== undefined) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    list = parsed
                        .map(item => {
                            if (typeof item === 'string') {
                                const v = item.trim();
                                return v ? { value: v, label: v } : null;
                            }
                            const v = String(item?.value ?? '').trim();
                            if (!v) return null;
                            const l = String(item?.label ?? '').trim() || v;
                            return { value: v, label: l };
                        })
                        .filter(Boolean);
                }
            }
        } catch (e) {
            console.warn('[MachineMaster] Gagal membaca sub-kategori:', e);
        }
        if (!list || list.length === 0) {
            list = DEFAULT_CATEGORIES.map(c => ({ ...c }));
            writeCategories(list);
        }
        return list;
    }

    function writeCategories(list) {
        try {
            if (root.localStorage) {
                root.localStorage.setItem(CATEGORY_STORAGE_KEY, JSON.stringify(list));
            }
        } catch (e) {
            console.warn('[MachineMaster] Gagal menyimpan sub-kategori:', e);
        }
    }

    function getCategoryOptions(includeValue) {
        const categories = readCategories();
        const extra = String(includeValue || '').trim();
        if (extra && !categories.some(c => c.value === extra)) {
            categories.push({ value: extra, label: extra });
        }
        return categories;
    }

    function populateCategorySelect(selectedValue) {
        const selectEl = root.document?.getElementById('machine-category');
        if (!selectEl) return;
        const options = getCategoryOptions(selectedValue);
        const allowEmpty = '<option value="">Tanpa Sub Kategori</option>';
        selectEl.innerHTML = allowEmpty + options
            .map(c => `<option value="${esc(c.value)}">${esc(c.label)}</option>`)
            .join('');
        const targetVal = selectedValue === ''
            ? ''
            : (selectedValue && options.some(c => c.value === selectedValue)
                ? selectedValue
                : (options[0]?.value || ''));
        selectEl.value = targetVal;
    }

    function openCategoryManager() {
        renderCategoryManager();
        resetCategoryForm();
        const dialog = root.document?.getElementById('machine-category-manager');
        if (dialog && typeof dialog.showModal === 'function') {
            if (!dialog.open) dialog.showModal();
        }
        const nameInput = root.document?.getElementById('cat-value');
        if (nameInput) nameInput.focus();
    }

    function resetCategoryForm() {
        const set = (id, val) => { const el = root.document?.getElementById(id); if (el) el.value = val; };
        set('cat-edit-original', '');
        set('cat-value', '');
        set('cat-label', '');
        const submitBtn = root.document?.getElementById('cat-submit-btn');
        if (submitBtn) submitBtn.textContent = 'Tambah Sub-Kategori';
        const cancelBtn = root.document?.getElementById('cat-cancel-edit-btn');
        if (cancelBtn) cancelBtn.style.display = 'none';
    }

    function editCategory(originalValue) {
        const item = readCategories().find(c => c.value === originalValue);
        if (!item) return;
        const set = (id, val) => { const el = root.document?.getElementById(id); if (el) el.value = val; };
        set('cat-edit-original', item.value);
        set('cat-value', item.value);
        set('cat-label', item.label === item.value ? '' : item.label);
        const submitBtn = root.document?.getElementById('cat-submit-btn');
        if (submitBtn) submitBtn.textContent = 'Simpan Perubahan';
        const cancelBtn = root.document?.getElementById('cat-cancel-edit-btn');
        if (cancelBtn) cancelBtn.style.display = '';
        const nameInput = root.document?.getElementById('cat-value');
        if (nameInput) {
            nameInput.focus();
            nameInput.select();
        }
    }

    function saveCategory() {
        const val = id => root.document?.getElementById(id)?.value?.trim() || '';
        const original = val('cat-edit-original');
        const value = val('cat-value');
        const label = val('cat-label') || value;

        if (!value) {
            root.alert?.('Nama sub-kategori wajib diisi.');
            return;
        }

        const categories = readCategories();
        const duplicate = categories.find(
            c => c.value.toLowerCase() === value.toLowerCase() && c.value !== original
        );
        if (duplicate) {
            root.alert?.(`Sub-kategori "${value}" sudah ada.`);
            return;
        }

        let updatedMachines = 0;
        if (original) {
            const idx = categories.findIndex(c => c.value === original);
            if (idx >= 0) {
                categories[idx] = { value, label };
            }
            if (original !== value) {
                const machines = read();
                machines.forEach(m => {
                    if (m.category === original) {
                        m.category = value;
                        m.updatedAt = new Date().toISOString();
                        updatedMachines++;
                    }
                });
                if (updatedMachines > 0) {
                    write(machines);
                    propagateMachineUpdate(null, null, machines);
                }
            }
        } else {
            categories.push({ value, label });
        }

        writeCategories(categories);
        const selectEl = root.document?.getElementById('machine-category');
        const prevSelected = selectEl?.value || '';
        const nextSelected = original && prevSelected === original ? value : (!original ? value : prevSelected);

        if (updatedMachines > 0) {
            const editorOpen = root.document?.getElementById('machine-editor')?.open;
            const catOpen = root.document?.getElementById('machine-category-manager')?.open;
            if (!editorOpen && !catOpen) render();
            else updateTableCategoriesInDom(original, value);
        }

        populateCategorySelect(nextSelected);
        renderCategoryManager();
        resetCategoryForm();
        root.showToast?.(
            original
                ? (updatedMachines > 0
                    ? `Sub-kategori diperbarui (${updatedMachines} mesin ikut diperbarui).`
                    : 'Sub-kategori berhasil diperbarui.')
                : `Sub-kategori "${value}" berhasil ditambahkan.`
        );
    }

    function updateTableCategoriesInDom(oldVal, newVal) {
        const cells = root.document?.querySelectorAll('#view-machine-master .mm-kind');
        if (!cells) return;
        cells.forEach(el => {
            if (el.textContent.trim() === oldVal) el.textContent = newVal;
        });
    }

    function deleteCategory(value) {
        const categories = readCategories();
        if (categories.length <= 1) {
            root.alert?.('Minimal harus ada 1 sub-kategori mesin.');
            return;
        }
        const usedCount = read().filter(m => m.category === value).length;
        const msg = usedCount > 0
            ? `Sub-kategori "${value}" sedang dipakai oleh ${usedCount} mesin. Hapus dari daftar pilihan dropdown? (Data mesin yang sudah ada tidak akan dihapus)`
            : `Hapus sub-kategori "${value}"?`;
        if (!confirm(msg)) return;

        const next = categories.filter(c => c.value !== value);
        writeCategories(next);
        const selectEl = root.document?.getElementById('machine-category');
        const currentSelected = selectEl?.value === value ? (next[0]?.value || '') : (selectEl?.value || '');
        populateCategorySelect(currentSelected);
        renderCategoryManager();
        if (root.document?.getElementById('cat-edit-original')?.value === value) {
            resetCategoryForm();
        }
        root.showToast?.(`Sub-kategori "${value}" dihapus.`);
    }

    function renderCategoryManager() {
        const listEl = root.document?.getElementById('machine-category-list');
        if (!listEl) return;
        const categories = readCategories();
        const machines = read();
        listEl.innerHTML = categories.map(cat => {
            const count = machines.filter(m => m.category === cat.value).length;
            const hasDesc = cat.label && cat.label !== cat.value;
            return `
                <div class="d-flex align-items-center justify-content-between gap-2 py-2 px-2 border-bottom">
                    <div class="min-w-0">
                        <div class="fw-semibold small text-dark text-truncate">${esc(cat.value)}</div>
                        ${hasDesc ? `<div class="text-muted text-truncate" style="font-size: 11px;">${esc(cat.label)}</div>` : ''}
                    </div>
                    <div class="d-flex align-items-center gap-2 flex-shrink-0">
                        <span class="badge bg-light text-secondary border rounded-pill" style="font-size: 10.5px; font-weight: 500;">${count} mesin</span>
                        <button type="button" class="mm-icon-button" title="Edit sub-kategori" onclick="MachineMaster.editCategory(${arg(cat.value)})">
                            <i class="bi bi-pencil"></i>
                        </button>
                        <button type="button" class="mm-icon-button text-danger" title="Hapus sub-kategori" onclick="MachineMaster.deleteCategory(${arg(cat.value)})">
                            <i class="bi bi-trash"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    }

    function filterBranch(branch) {
        branchFilter = branch || 'all';
        render();
    }

    function search(query) {
        searchQuery = (query || '').toLowerCase().trim();
        render();
        const input = root.document.getElementById('machine-search');
        if (input) {
            input.focus();
            input.setSelectionRange(input.value.length, input.value.length);
        }
    }

    function getBranchCodes() {
        let branchCodes = ['DM 1', 'DM 2', 'DM 3', 'Cikokol'];
        if (root.BranchMaster && typeof root.BranchMaster.getAllCodes === 'function') {
            const dynamicCodes = root.BranchMaster.getAllCodes();
            if (Array.isArray(dynamicCodes) && dynamicCodes.length > 0) branchCodes = dynamicCodes;
        }
        return branchCodes;
    }

    function add() {
        const branchSelect = root.document?.getElementById('machine-branch');
        if (branchSelect) {
            const codes = getBranchCodes();
            branchSelect.innerHTML = codes.map(b => `<option value="${b}">${b}</option>`).join('');
        }
        const defaultCat = readCategories()[0]?.value || 'Indoor';
        populateCategorySelect(defaultCat);

        const set = (key, val) => { const el = root.document.getElementById(key); if (el) el.value = val; };
        set('machine-edit-id', '');
        set('machine-code', `MSN-AUTO-${Math.floor(100 + Math.random() * 900)}`);
        set('machine-name', '');
        set('machine-branch', branchFilter !== 'all' ? branchFilter : 'DM 1');
        set('machine-category', defaultCat);
        set('machine-width', '1.6m');
        set('machine-speed', '');
        set('machine-status', 'active');
        set('machine-notes', '');
        updateSpeedPreview('');

        const title = root.document.getElementById('machine-form-title');
        if (title) title.textContent = 'Tambah Mesin Baru';

        const dialog = root.document.getElementById('machine-editor');
        if (dialog && typeof dialog.showModal === 'function') dialog.showModal();
        const nameInput = root.document.getElementById('machine-name');
        if (nameInput) nameInput.focus();
    }

    function edit(id) {
        const row = read().find(m => m.id === id);
        if (!row) return;

        const branchSelect = root.document?.getElementById('machine-branch');
        if (branchSelect) {
            const codes = getBranchCodes();
            branchSelect.innerHTML = codes.map(b => `<option value="${b}">${b}</option>`).join('');
        }
        const initialCat = row.category === '' ? '' : (row.category || readCategories()[0]?.value || 'Indoor');
        populateCategorySelect(initialCat);

        const set = (key, val) => { const el = root.document.getElementById(key); if (el) el.value = val; };
        set('machine-edit-id', row.id);
        set('machine-code', row.code || row.id);
        set('machine-name', row.name || '');
        set('machine-branch', row.branch || 'DM 1');
        set('machine-category', initialCat);
        const speedNum = parseSpeed(row.speedM2PerHour);
        set('machine-width', row.width || '');
        set('machine-speed', speedNum !== null ? formatSpeedNumber(speedNum) : '');
        set('machine-status', row.status || 'active');
        set('machine-notes', row.notes || '');
        updateSpeedPreview(speedNum !== null ? speedNum : '');

        const title = root.document.getElementById('machine-form-title');
        if (title) title.textContent = `Edit Mesin · ${row.name}`;

        const dialog = root.document.getElementById('machine-editor');
        if (dialog && typeof dialog.showModal === 'function') dialog.showModal();
        const nameInput = root.document.getElementById('machine-name');
        if (nameInput) nameInput.focus();
    }

    function propagateMachineUpdate(prevMachine, savedMachine, allMachines) {
        const oldName = String(prevMachine?.name || '').trim();
        const newName = String(savedMachine?.name || '').trim();
        const oldLow = oldName.toLowerCase();
        const renamed = Boolean(oldName && newName && oldLow !== newName.toLowerCase());
        const deleted = Boolean(oldName && !savedMachine);

        if (renamed || deleted) {
            // 1. Cascade to OperatorMaster (wtrack_operators_v1)
            try {
                const rawOps = root.localStorage?.getItem('wtrack_operators_v1');
                const ops = rawOps
                    ? JSON.parse(rawOps)
                    : (root.OperatorMaster && typeof root.OperatorMaster.read === 'function'
                        ? root.OperatorMaster.read()
                        : null);
                if (Array.isArray(ops)) {
                    let changed = false;
                    ops.forEach(op => {
                        if (Array.isArray(op.machines)) {
                            const nextList = [];
                            const seen = new Set();
                            op.machines.forEach(mn => {
                                const isMatch = String(mn || '').trim().toLowerCase() === oldLow;
                                if (deleted && isMatch) {
                                    changed = true;
                                    return;
                                }
                                const mapped = (renamed && isMatch) ? newName : mn;
                                if (mapped !== mn) changed = true;
                                const k = String(mapped || '').trim().toLowerCase();
                                if (k && !seen.has(k)) {
                                    seen.add(k);
                                    nextList.push(mapped);
                                }
                            });
                            op.machines = nextList;
                        }
                    });
                    if (changed) {
                        root.localStorage?.setItem('wtrack_operators_v1', JSON.stringify(ops));
                        if (root.OperatorMaster && typeof root.OperatorMaster.render === 'function') {
                            try { root.OperatorMaster.render(); } catch (_) {}
                        }
                    }
                }
            } catch (e) {
                console.warn('[MachineMaster] Gagal cascade rename/hapus ke OperatorMaster:', e);
            }

            // 2. Cascade to local SPK / production job caches if present
            ['wtrack_spk_list_v1', 'wtrack_production_jobs_v1', 'wtrack_spk_records_v1'].forEach(key => {
                try {
                    const raw = root.localStorage?.getItem(key);
                    if (!raw) return;
                    const parsed = JSON.parse(raw);
                    if (!Array.isArray(parsed)) return;
                    let dirty = false;
                    const replaceStr = val => {
                        if (typeof val === 'string' && val.trim().toLowerCase() === oldLow) {
                            dirty = true;
                            return newName;
                        }
                        return val;
                    };
                    parsed.forEach(rec => {
                        if (!rec || typeof rec !== 'object') return;
                        rec.machine = replaceStr(rec.machine);
                        rec.machineName = replaceStr(rec.machineName);
                        rec.machineRaw = replaceStr(rec.machineRaw);
                        if (Array.isArray(rec.lines)) {
                            rec.lines.forEach(l => {
                                if (!l || typeof l !== 'object') return;
                                l.machine = replaceStr(l.machine);
                                l.machineName = replaceStr(l.machineName);
                                l.machineRaw = replaceStr(l.machineRaw);
                            });
                        }
                        if (Array.isArray(rec.items)) {
                            rec.items.forEach(l => {
                                if (!l || typeof l !== 'object') return;
                                l.machine = replaceStr(l.machine);
                                l.machineName = replaceStr(l.machineName);
                                l.machineRaw = replaceStr(l.machineRaw);
                            });
                        }
                    });
                    if (dirty) root.localStorage?.setItem(key, JSON.stringify(parsed));
                } catch (_) {}
            });
        }

        // 3. Notify integration.js & all open tabs / iframes
        try {
            root.dispatchEvent?.(new CustomEvent('wtrack:machine-master-updated', {
                detail: {
                    id: savedMachine?.id || prevMachine?.id || '',
                    oldName,
                    newName,
                    machine: savedMachine || null,
                    machines: allMachines || read(),
                },
            }));
        } catch (_) {}
        try {
            root.localStorage?.setItem('wtrack_spk_live_sync_ts', String(Date.now()));
        } catch (_) {}
        try {
            if (typeof BroadcastChannel !== 'undefined') {
                const ch = new BroadcastChannel('wtrack_spk_live_sync');
                ch.postMessage({ type: 'machine-master-updated', id: savedMachine?.id || '', oldName, newName, ts: Date.now() });
                ch.close();
            }
        } catch (_) {}
    }

    async function save() {
        try {
            const val = id => root.document.getElementById(id)?.value?.trim() || '';
            const id = val('machine-edit-id');
            const code = val('machine-code') || `MSN-${Date.now().toString().slice(-4)}`;
            const name = val('machine-name');
            const branch = val('machine-branch') || 'DM 1';
            const catEl = root.document.getElementById('machine-category');
            const category = catEl ? catEl.value.trim() : 'Indoor';
            const width = val('machine-width') || '-';
            const speedM2PerHour = parseSpeed(val('machine-speed'));
            const status = val('machine-status') || 'active';
            const notes = val('machine-notes') || '';

            if (!name) {
                root.alert?.('Nama mesin wajib diisi.');
                return;
            }

            const database = read();
            let prevMachine = null;
            let savedMachine = null;
            if (id) {
                const idx = database.findIndex(m => m.id === id);
                if (idx >= 0) {
                    prevMachine = { ...database[idx] };
                    savedMachine = { ...database[idx], code, name, branch, category, width, speedM2PerHour, status, notes, updatedAt: new Date().toISOString() };
                    database[idx] = savedMachine;
                }
            } else {
                savedMachine = {
                    id: root.crypto?.randomUUID ? root.crypto.randomUUID() : `MSN_${Date.now()}`,
                    code,
                    name,
                    branch,
                    category,
                    width,
                    speedM2PerHour,
                    status,
                    notes,
                    createdAt: new Date().toISOString()
                };
                database.push(savedMachine);
            }

            write(database);
            propagateMachineUpdate(prevMachine, savedMachine, database);
            render();
            const dialog = root.document.getElementById('machine-editor');
            if (dialog && typeof dialog.close === 'function') dialog.close();
            root.showToast?.(
                prevMachine && prevMachine.name !== name
                    ? `Nama mesin diperbarui (${prevMachine.name} → ${name}) & disinkronkan ke seluruh SPK.`
                    : 'Data mesin berhasil disimpan.'
            );
        } catch (err) {
            console.error('[MachineMaster] Gagal simpan:', err);
            root.alert?.('Gagal menyimpan data mesin: ' + err.message);
        }
    }

    async function toggleStatus(id) {
        try {
            const database = read();
            const row = database.find(m => m.id === id);
            if (!row) return;

            const prev = { ...row };
            row.status = row.status === 'active' ? 'maintenance' : 'active';
            row.updatedAt = new Date().toISOString();
            write(database);
            propagateMachineUpdate(prev, row, database);
            render();
            root.showToast?.(`Status ${row.name} diubah menjadi ${row.status === 'active' ? 'Aktif' : 'Maintenance'}.`);
        } catch (err) {
            console.error('[MachineMaster] Gagal toggle status:', err);
        }
    }

    async function deleteMachine(id) {
        if (!confirm('Apakah Anda yakin ingin menghapus mesin ini dari database?')) return;
        const before = read();
        const removed = before.find(m => m.id === id) || null;
        const database = before.filter(m => m.id !== id);
        write(database);
        propagateMachineUpdate(removed, null, database);
        render();
        root.showToast?.('Mesin berhasil dihapus.');
    }

    function init() {
        if (root.document && !root.document.getElementById('view-machine-master')) {
            const view = root.document.createElement('div');
            view.id = 'view-machine-master';
            view.className = 'view-section';
            view.style.display = 'none';
            const poolEl = root.document.getElementById('view-pool') || root.document.getElementById('view-material-master');
            if (poolEl && poolEl.parentElement) poolEl.parentElement.appendChild(view);
        }
    }

    function open() {
        init();
        if (typeof root.switchTab === 'function') {
            root.switchTab('machine-master', root.document.getElementById('nav-machine-master'));
        }
        render();
    }

    function render() {
        const container = root.document.getElementById('view-machine-master');
        if (!container) return;

        const database = read();
        const countTotal = database.length;
        const countActive = database.filter(m => m.status === 'active').length;
        const countMaint = database.filter(m => m.status === 'maintenance').length;

        // Filtering
        const filtered = database.filter(m => {
            const matchBranch = branchFilter === 'all' || m.branch === branchFilter;
            const matchSearch = !searchQuery || (
                (m.name || '').toLowerCase().includes(searchQuery) ||
                (m.code || '').toLowerCase().includes(searchQuery) ||
                (m.category || '').toLowerCase().includes(searchQuery) ||
                (m.branch || '').toLowerCase().includes(searchQuery) ||
                (m.notes || '').toLowerCase().includes(searchQuery)
            );
            return matchBranch && matchSearch;
        });

        const totalActiveSpeed = filtered.reduce((sum, m) => {
            if (m.status !== 'active' && m.status !== 'printing') return sum;
            const s = parseSpeed(m.speedM2PerHour);
            return sum + (s !== null ? s : 0);
        }, 0);

        const branchCodes = getBranchCodes();
        const tabBtn = (val, label, count) => `
            <button type="button" class="mm-tab ${branchFilter === val ? 'is-active' : ''}" onclick="MachineMaster.filterBranch('${val}')" aria-pressed="${branchFilter === val}">
                ${label} <span>${count}</span>
            </button>
        `;

        const tabsHtml = [
            tabBtn('all', 'Semua Cabang', countTotal),
            ...branchCodes.map(code => {
                const count = database.filter(m => {
                    const b = (m.branch || '').trim().toLowerCase();
                    const target = code.trim().toLowerCase();
                    return b === target || (target.includes('cikokol') && b.includes('cikokol'));
                }).length;
                return tabBtn(code, code, count);
            })
        ].join('');

        container.innerHTML = `
            <section class="machine-master material-master">
                <!-- Heading -->
                <header class="mm-heading">
                    <div>
                        <div class="mm-eyebrow">Produksi & Workstation</div>
                        <h4>Database Mesin Produksi</h4>
                        <p>Kelola alokasi unit mesin fisik pada 4 Branch (DM 1, DM 2, DM 3, dan Cikokol).</p>
                    </div>
                    <div class="mm-heading-actions">
                        <button type="button" class="mm-button" onclick="MachineMaster.openCategoryManager()">
                            <i class="bi bi-tags me-1"></i> Kelola Sub-Kategori
                        </button>
                        <button type="button" class="mm-button mm-button-primary" onclick="MachineMaster.add()">
                            <i class="bi bi-plus-lg me-1"></i> Tambah Mesin
                        </button>
                    </div>
                </header>

                <!-- Card Container -->
                <div class="mm-card">
                    <!-- Toolbar & Filter Tabs -->
                    <div class="mm-toolbar">
                        <div class="mm-tabs" aria-label="Filter cabang mesin">
                            ${tabsHtml}
                        </div>
                        <label class="mm-search">
                            <i class="bi bi-search"></i>
                            <input id="machine-search" placeholder="Cari nama mesin, kode, atau tipe..." value="${esc(searchQuery)}" oninput="MachineMaster.search(this.value)">
                        </label>
                    </div>

                    <!-- Table -->
                    <div class="mm-table-scroll">
                        <table class="mm-table">
                            <colgroup>
                                <col style="width: 140px;">
                                <col style="min-width: 210px;">
                                <col style="width: 105px;">
                                <col style="width: 145px;">
                                <col style="width: 120px;">
                                <col style="width: 120px;">
                                <col style="width: 115px;">
                                <col style="width: 110px;">
                            </colgroup>
                            <thead>
                                <tr>
                                    <th>Kode Mesin</th>
                                    <th>Nama Unit Mesin</th>
                                    <th>Branch</th>
                                    <th>Sub-Kategori</th>
                                    <th>Kapasitas Lebar</th>
                                    <th>Kecepatan</th>
                                    <th>Status</th>
                                    <th class="mm-actions-heading">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${filtered.length === 0 ? `
                                    <tr><td colspan="8" class="mm-empty">Tidak ada mesin yang sesuai filter pencarian.</td></tr>
                                ` : filtered.map(row => `
                                    <tr>
                                        <td><span class="mm-sku font-monospace">${esc(row.code || row.id)}</span></td>
                                        <td>
                                            <div class="mm-name font-semibold" title="${esc(row.name)}">${esc(row.name)}</div>
                                            ${row.notes ? `<div class="mm-alias" title="${esc(row.notes)}">${esc(row.notes)}</div>` : ''}
                                        </td>
                                        <td>
                                            <span class="badge ${row.branch === 'Cikokol' ? 'bg-warning-subtle text-warning-emphasis' : 'bg-primary-subtle text-primary'} border px-2 py-0.5 rounded-pill" style="font-size:11px; font-weight:500;">
                                                ${esc(row.branch)}
                                            </span>
                                        </td>
                                        <td><span class="mm-kind">${esc(row.category || 'Tanpa Sub Kategori')}</span></td>
                                        <td class="font-monospace text-muted" style="font-size: 12px;">${esc(row.width || '-')}</td>
                                        <td class="font-monospace ${parseSpeed(row.speedM2PerHour) !== null ? 'text-dark fw-semibold' : 'text-muted'}" style="font-size: 12px;">${esc(formatSpeed(row.speedM2PerHour))}</td>
                                        <td>
                                            ${row.status === 'active' ? `
                                                <span class="mm-status"><span></span>Aktif</span>
                                            ` : row.status === 'printing' ? `
                                                <span class="badge bg-primary text-white border px-2 py-0.5 rounded-pill" style="font-size: 11px;">Sedang Cetak</span>
                                            ` : `
                                                <span class="mm-status is-inactive"><span></span>Maintenance</span>
                                            `}
                                        </td>
                                        <td>
                                            <div class="mm-row-actions">
                                                <button type="button" class="mm-icon-button" title="Ubah data mesin" aria-label="Edit ${esc(row.name)}" onclick="MachineMaster.edit(${arg(row.id)})">
                                                    <i class="bi bi-pencil"></i>
                                                </button>
                                                <button type="button" class="mm-icon-button ${row.status === 'active' ? 'mm-disable' : 'mm-enable'}" title="${row.status === 'active' ? 'Set Maintenance' : 'Set Aktif'}" onclick="MachineMaster.toggleStatus(${arg(row.id)})">
                                                    <i class="bi bi-power"></i>
                                                </button>
                                                <button type="button" class="mm-icon-button text-danger" title="Hapus mesin" onclick="MachineMaster.deleteMachine(${arg(row.id)})">
                                                    <i class="bi bi-trash"></i>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>

                    <!-- Footer -->
                    <footer class="mm-footer">
                        <span>Menampilkan <strong>${filtered.length}</strong> dari <strong>${countTotal}</strong> unit mesin</span>
                        <div class="d-flex align-items-center gap-3 flex-wrap">
                            ${totalActiveSpeed > 0 ? `<span class="text-primary fw-semibold font-monospace"><i class="bi bi-speedometer2 me-1"></i>${esc(formatSpeed(totalActiveSpeed))} (${esc(formatSpeedNumber(totalActiveSpeed * 8))} m²/shift)</span>` : ''}
                            <span class="text-success"><i class="bi bi-check-circle-fill me-1"></i>${countActive} Aktif</span>
                            <span class="text-muted"><i class="bi bi-tools me-1"></i>${countMaint} Maintenance</span>
                        </div>
                    </footer>
                </div>

                <!-- Modal Dialog Editor Add / Edit Mesin -->
                <dialog id="machine-editor" class="mm-editor" aria-labelledby="machine-form-title" onclick="if(event.target===this)this.close()">
                    <div class="mm-editor-heading">
                        <h5 id="machine-form-title">Data Mesin</h5>
                        <button type="button" class="mm-icon-button" aria-label="Tutup form" onclick="document.getElementById('machine-editor').close()">
                            <i class="bi bi-x-lg"></i>
                        </button>
                    </div>
                    <form onsubmit="event.preventDefault(); MachineMaster.save()">
                        <input type="hidden" id="machine-edit-id">
                        
                        <div class="row g-2 mb-2">
                            <div class="col-md-5">
                                <label class="form-label small mb-1">Kode Mesin</label>
                                <input id="machine-code" class="form-control font-monospace form-control-sm" required autocomplete="off">
                            </div>
                            <div class="col-md-7">
                                <label class="form-label small mb-1">Nama Unit Mesin</label>
                                <input id="machine-name" class="form-control form-control-sm" placeholder="Contoh: EPSON S80 - Unit 1" required autocomplete="off">
                            </div>
                        </div>

                        <div class="row g-2 mb-2">
                            <div class="col-md-6">
                                <label class="form-label small mb-1">Branch / Cabang</label>
                                <select id="machine-branch" class="form-select form-select-sm">
                                    ${branchCodes.map(b => `<option value="${b}">${b}</option>`).join('')}
                                </select>
                            </div>
                            <div class="col-md-6">
                                <div class="d-flex align-items-center justify-content-between mb-1">
                                    <label class="form-label small mb-0" for="machine-category">Sub-Kategori</label>
                                    <button type="button" class="btn btn-link btn-sm p-0 text-decoration-none" style="font-size: 11.5px;" onclick="MachineMaster.openCategoryManager()">
                                        <i class="bi bi-pencil-square me-1"></i>Kelola
                                    </button>
                                </div>
                                <select id="machine-category" class="form-select form-select-sm">
                                    ${readCategories().map(c => `<option value="${esc(c.value)}">${esc(c.label)}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="row g-2 mb-2">
                            <div class="col-md-6">
                                <label class="form-label small mb-1" for="machine-width">Kapasitas Lebar</label>
                                <input id="machine-width" class="form-control form-control-sm" placeholder="Contoh: 1.6m, 3.2m, 5.0m, A3+" autocomplete="off">
                            </div>
                            <div class="col-md-6">
                                <label class="form-label small mb-1" for="machine-speed">Kecepatan Mesin</label>
                                <div class="input-group input-group-sm">
                                    <input id="machine-speed" type="number" min="0" step="0.1" class="form-control font-monospace" placeholder="Contoh: 18" autocomplete="off" oninput="MachineMaster.updateSpeedPreview(this.value)">
                                    <span class="input-group-text">m²/jam</span>
                                </div>
                            </div>
                        </div>

                        <div class="row g-2 mb-2">
                            <div class="col-md-6">
                                <label class="form-label small mb-1" for="machine-status">Status Operasi</label>
                                <select id="machine-status" class="form-select form-select-sm">
                                    <option value="active">Siap Operasi (Aktif)</option>
                                    <option value="maintenance">Maintenance / Perbaikan</option>
                                </select>
                            </div>
                            <div class="col-md-6">
                                <label class="form-label small mb-1" for="machine-speed-shift-preview">Estimasi Output (8 Jam)</label>
                                <input id="machine-speed-shift-preview" class="form-control form-control-sm font-monospace bg-light text-muted" value="-" readonly tabindex="-1">
                            </div>
                        </div>

                        <div class="mb-3">
                            <label class="form-label small mb-1">Catatan / Keterangan Khusus</label>
                            <input id="machine-notes" class="form-control form-control-sm" placeholder="Catatan media atau peruntukan mesin...">
                        </div>

                        <div class="mm-editor-footer">
                            <button type="button" class="mm-button" onclick="document.getElementById('machine-editor').close()">Batal</button>
                            <button type="submit" class="mm-button mm-button-primary">Simpan Data Mesin</button>
                        </div>
                    </form>
                </dialog>

                <!-- Modal Dialog Kelola Sub-Kategori Mesin -->
                <dialog id="machine-category-manager" class="mm-editor" aria-labelledby="machine-cat-title" onclick="if(event.target===this)this.close()">
                    <div class="mm-editor-heading">
                        <h5 id="machine-cat-title">Kelola Sub-Kategori Mesin</h5>
                        <button type="button" class="mm-icon-button" aria-label="Tutup kelola sub-kategori" onclick="document.getElementById('machine-category-manager').close()">
                            <i class="bi bi-x-lg"></i>
                        </button>
                    </div>
                    <form onsubmit="event.preventDefault(); MachineMaster.saveCategory()" class="mb-3 pb-3 border-bottom">
                        <input type="hidden" id="cat-edit-original">
                        <div class="row g-2 mb-2">
                            <div class="col-md-5">
                                <label class="form-label small mb-1" for="cat-value">Nama Sub-Kategori</label>
                                <input id="cat-value" class="form-control form-control-sm" placeholder="Contoh: Flatbed UV" required autocomplete="off">
                            </div>
                            <div class="col-md-7">
                                <label class="form-label small mb-1" for="cat-label">Keterangan Dropdown (opsional)</label>
                                <input id="cat-label" class="form-control form-control-sm" placeholder="Contoh: Flatbed UV / Rigid" autocomplete="off">
                            </div>
                        </div>
                        <div class="d-flex justify-content-end gap-2">
                            <button type="button" id="cat-cancel-edit-btn" class="mm-button" style="display: none;" onclick="MachineMaster.resetCategoryForm()">Batal Edit</button>
                            <button type="submit" id="cat-submit-btn" class="mm-button mm-button-primary">Tambah Sub-Kategori</button>
                        </div>
                    </form>
                    <div class="small text-muted mb-1">Daftar Sub-Kategori Tersimpan</div>
                    <div id="machine-category-list" style="max-height: 280px; overflow-y: auto; border: 1px solid #eaecf0; border-radius: 8px; background: #fff;"></div>
                    <div class="mm-editor-footer mt-3">
                        <button type="button" class="mm-button" onclick="document.getElementById('machine-category-manager').close()">Tutup</button>
                    </div>
                </dialog>
            </section>
        `;
    }

    const api = {
        read,
        write,
        readCategories,
        open,
        render,
        add,
        edit,
        save,
        toggleStatus,
        deleteMachine,
        openCategoryManager,
        editCategory,
        resetCategoryForm,
        saveCategory,
        deleteCategory,
        filterBranch,
        search,
        parseSpeed,
        formatSpeed,
        updateSpeedPreview
    };

    root.MachineMaster = api;
    root.document?.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);
