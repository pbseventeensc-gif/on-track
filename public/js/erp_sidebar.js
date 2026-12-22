/**
 * Wellen Print ERP - Modular Sidebar Accordion & Navigation Controller
 * Mendukung pencarian instan, toggle grup accordion, mode collapsed icon-only, dan integrasi switchTab
 */

(function(window) {
    'use strict';

    // State accordion yang terbuka (default buka: job-intake dan production)
    const openGroups = new Set(['job-intake', 'production', 'qc-shipping']);

    function toggleSidebarGroup(groupId) {
        const groupEl = document.querySelector(`.sidebar-accordion-group[data-group="${groupId}"]`);
        if (!groupEl) return;

        const isCurrentlyOpen = groupEl.classList.contains('open');
        if (isCurrentlyOpen) {
            groupEl.classList.remove('open');
            openGroups.delete(groupId);
        } else {
            groupEl.classList.add('open');
            openGroups.add(groupId);
        }
    }

    function openGroupForView(viewId) {
        // Cari sub-item yang memiliki viewId ini
        const subItem = document.querySelector(`[onclick*="${viewId}"]`);
        if (subItem) {
            const parentGroup = subItem.closest('.sidebar-accordion-group');
            if (parentGroup) {
                parentGroup.classList.add('open');
                const gId = parentGroup.getAttribute('data-group');
                if (gId) openGroups.add(gId);
            }
        }
    }

    function filterSidebarMenus(query) {
        if (window.KawanLamaScope && typeof window.KawanLamaScope.isKawanLamaRole === 'function' && window.KawanLamaScope.isKawanLamaRole(window.currentUserRole)) {
            document.querySelectorAll('.sidebar-accordion-group').forEach(g => {
                g.style.display = 'none';
            });
            return;
        }
        const q = (query || '').toLowerCase().trim();
        const groups = document.querySelectorAll('.sidebar-accordion-group');

        groups.forEach(g => {
            if (g.getAttribute('data-access-hidden') === '1') {
                g.style.setProperty('display', 'none', 'important');
                return;
            }
            const titleEl = g.querySelector('.group-title');
            const groupTitle = titleEl ? titleEl.innerText.toLowerCase() : '';
            const subItems = g.querySelectorAll('.sub-nav-item');
            let hasMatchingSub = false;
            let hasVisibleSub = false;

            subItems.forEach(item => {
                if (item.getAttribute('data-access-hidden') === '1') {
                    item.style.setProperty('display', 'none', 'important');
                    return;
                }
                hasVisibleSub = true;
                const itemText = item.innerText.toLowerCase();
                if (!q || itemText.includes(q) || groupTitle.includes(q)) {
                    item.style.display = 'flex';
                    hasMatchingSub = true;
                } else {
                    item.style.display = 'none';
                }
            });

            if (!q) {
                // Kembalikan ke state semula
                const gId = g.getAttribute('data-group');
                if (openGroups.has(gId)) {
                    g.classList.add('open');
                } else {
                    g.classList.remove('open');
                }
                g.style.display = 'block';
            } else if (hasMatchingSub || (groupTitle.includes(q) && hasVisibleSub)) {
                g.classList.add('open');
                g.style.display = 'block';
            } else {
                g.style.display = 'none';
            }
        });
    }

    function openModulePlaceholder(title, category, el) {
        if (typeof window.isTabAllowedForRole === 'function' && typeof window.currentUserRole !== 'undefined') {
            if (!window.isTabAllowedForRole(window.currentUserRole, 'placeholder')) {
                if (typeof window.showToast === 'function') window.showToast('⚠️ Akses dibatasi.');
                return;
            }
        }
        // Sembunyikan seluruh view section
        document.querySelectorAll('.view-section').forEach(v => {
            v.classList.remove('active');
            v.style.display = 'none';
        });

        // Tampilkan view 404 placeholder
        const target = document.getElementById('view-placeholder-404');
        if (target) {
            target.classList.add('active');
            target.style.display = 'block';
        }

        const titleEl = document.getElementById('placeholder-404-title');
        if (titleEl) titleEl.innerText = title || 'Modul Belum Tersedia';

        const badgeEl = document.getElementById('placeholder-404-badge');
        if (badgeEl) badgeEl.innerText = category ? `${category} • 404 Dalam Pengembangan` : '404 • Modul Dalam Pengembangan';

        // Kelola class active di navigasi
        document.querySelectorAll('.nav-link-custom').forEach(l => l.classList.remove('active'));
        document.querySelectorAll('.sub-nav-item').forEach(l => l.classList.remove('active'));

        if (el) el.classList.add('active');

        // Buka grup accordion tempat item ini berada jika tertutup
        if (el) {
            const parentGroup = el.closest('.sidebar-accordion-group');
            if (parentGroup) {
                parentGroup.classList.add('open');
                const gId = parentGroup.getAttribute('data-group');
                if (gId) openGroups.add(gId);
            }
        }

        if (typeof window.updatePageTitleHeader === 'function') {
            window.updatePageTitleHeader(title || 'Modul', el, category);
        }

        const sb = document.getElementById('sidebar');
        const backdrop = document.getElementById('sidebar-backdrop');
        if (sb && window.innerWidth <= 991) sb.classList.remove('open');
        if (backdrop) backdrop.classList.remove('active');
    }

    // Ekspor ke window global
    window.toggleSidebarGroup = toggleSidebarGroup;
    window.openGroupForView = openGroupForView;
    window.filterSidebarMenus = filterSidebarMenus;
    window.openModulePlaceholder = openModulePlaceholder;

    // Terapkan tema warna soft (gradasi lembut, tanpa blok warna solid mencolok)
    function injectSoftThemeOnline() {
        if (typeof document === 'undefined' || document.getElementById('wtrack-soft-ui-theme')) return;
        const style = document.createElement('style');
        style.id = 'wtrack-soft-ui-theme';
        style.textContent = `
            /* Soft gradient buttons - no harsh solid blocks */
            .btn-primary,
            .btn-bulk-sj-blue {
                background: linear-gradient(135deg, #eff6ff 0%, #e0edff 100%) !important;
                border: 1px solid #bfdbfe !important;
                color: #1e40af !important;
                box-shadow: 0 1px 2px rgba(30, 64, 175, 0.06) !important;
                transition: background 0.18s ease, border-color 0.18s ease, transform 0.16s ease, box-shadow 0.18s ease;
            }
            .btn-primary:hover,
            .btn-bulk-sj-blue:hover {
                background: linear-gradient(135deg, #e0edff 0%, #dbeafe 100%) !important;
                border-color: #93c5fd !important;
                color: #1d4ed8 !important;
                transform: translateY(-1px);
                box-shadow: 0 3px 8px rgba(37, 99, 235, 0.10) !important;
            }
            .btn-bulk-sj-delete {
                background: linear-gradient(135deg, #fff1f2 0%, #ffe4e6 100%) !important;
                border: 1px solid #fecdd3 !important;
                color: #be123c !important;
                box-shadow: none !important;
                transition: background 0.18s ease, transform 0.16s ease;
            }
            .btn-bulk-sj-delete:hover {
                background: linear-gradient(135deg, #ffe4e6 0%, #fecdd3 100%) !important;
                color: #9f1239 !important;
                transform: translateY(-1px);
            }
            .btn-success {
                background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%) !important;
                border: 1px solid #a7f3d0 !important;
                color: #065f46 !important;
                box-shadow: 0 1px 2px rgba(6, 95, 70, 0.06) !important;
            }
            .btn-success:hover {
                background: linear-gradient(135deg, #d1fae5 0%, #a7f3d0 100%) !important;
                border-color: #6ee7b7 !important;
                color: #064e3b !important;
            }
            .btn-danger {
                background: linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%) !important;
                border: 1px solid #fecaca !important;
                color: #991b1b !important;
                box-shadow: 0 1px 2px rgba(153, 27, 27, 0.06) !important;
            }
            .btn-danger:hover {
                background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%) !important;
                border-color: #fca5a5 !important;
                color: #7f1d1d !important;
            }
            .btn-warning {
                background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%) !important;
                border: 1px solid #fde68a !important;
                color: #92400e !important;
                box-shadow: 0 1px 2px rgba(146, 64, 14, 0.06) !important;
            }
            .btn-warning:hover {
                background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%) !important;
                border-color: #fcd34d !important;
                color: #78350f !important;
            }
            .btn-info {
                background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%) !important;
                border: 1px solid #bae6fd !important;
                color: #075985 !important;
                box-shadow: 0 1px 2px rgba(7, 89, 133, 0.06) !important;
            }
            .btn-info:hover {
                background: linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%) !important;
                border-color: #7dd3fc !important;
                color: #0c4a6e !important;
            }
            .btn-secondary,
            .btn-dark {
                background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%) !important;
                border: 1px solid #cbd5e1 !important;
                color: #334155 !important;
                box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04) !important;
            }
            .btn-secondary:hover,
            .btn-dark:hover {
                background: linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%) !important;
                border-color: #94a3b8 !important;
                color: #0f172a !important;
            }

            /* Soft outline buttons */
            .btn-outline-primary {
                background: #f8fbff !important;
                border-color: #bfdbfe !important;
                color: #1e40af !important;
            }
            .btn-outline-primary:hover {
                background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%) !important;
                color: #1d4ed8 !important;
            }
            .btn-outline-success {
                background: #f4fdf9 !important;
                border-color: #a7f3d0 !important;
                color: #065f46 !important;
            }
            .btn-outline-success:hover {
                background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%) !important;
                color: #064e3b !important;
            }
            .btn-outline-danger {
                background: #fff8f8 !important;
                border-color: #fecaca !important;
                color: #991b1b !important;
            }
            .btn-outline-danger:hover {
                background: linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%) !important;
                color: #7f1d1d !important;
            }
            .btn-outline-warning {
                background: #fffdf5 !important;
                border-color: #fde68a !important;
                color: #92400e !important;
            }
            .btn-outline-warning:hover {
                background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%) !important;
                color: #78350f !important;
            }

            /* Soft gradient badges */
            .badge.bg-primary {
                background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%) !important;
                color: #1e40af !important;
                border: 1px solid #bfdbfe !important;
            }
            .badge.bg-success {
                background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%) !important;
                color: #065f46 !important;
                border: 1px solid #a7f3d0 !important;
            }
            .badge.bg-danger {
                background: linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%) !important;
                color: #991b1b !important;
                border: 1px solid #fecaca !important;
            }
            .badge.bg-warning {
                background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%) !important;
                color: #92400e !important;
                border: 1px solid #fde68a !important;
            }
            .badge.bg-info {
                background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%) !important;
                color: #075985 !important;
                border: 1px solid #bae6fd !important;
            }
            .badge.bg-secondary,
            .badge.bg-dark {
                background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%) !important;
                color: #475569 !important;
                border: 1px solid #e2e8f0 !important;
            }
            .badge.bg-primary.text-white,
            .badge.bg-success.text-white,
            .badge.bg-danger.text-white,
            .badge.bg-warning.text-white,
            .badge.bg-info.text-white,
            .badge.bg-secondary.text-white,
            .badge.bg-dark.text-white {
                color: inherit !important;
            }
            .badge.bg-primary.text-white { color: #1e40af !important; }
            .badge.bg-success.text-white { color: #065f46 !important; }
            .badge.bg-danger.text-white { color: #991b1b !important; }
            .badge.bg-warning.text-white { color: #92400e !important; }
            .badge.bg-info.text-white { color: #075985 !important; }
            .badge.bg-secondary.text-white,
            .badge.bg-dark.text-white { color: #475569 !important; }

            /* Clean neutral buttons (override any legacy solid fill) */
            .btn-light,
            .btn-outline-secondary,
            .btn-outline-dark,
            .btn-folder-browse,
            .aerotrack-pill-btn {
                background: #ffffff !important;
                border: 1px solid #e2e8f0 !important;
                color: #334155 !important;
                box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04) !important;
            }
            .btn-light:hover,
            .btn-outline-secondary:hover,
            .btn-outline-dark:hover,
            .btn-folder-browse:hover,
            .aerotrack-pill-btn:hover {
                background: #f8fafc !important;
                border-color: #cbd5e1 !important;
                color: #0f172a !important;
            }
            .btn-outline-info {
                background: #f0f9ff !important;
                border-color: #bae6fd !important;
                color: #075985 !important;
            }
            .btn-outline-info:hover {
                background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%) !important;
                color: #0c4a6e !important;
            }
            .btn-wellen-action,
            .dispatch-btn-modern {
                background: linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%) !important;
                border: 1px solid #fdba74 !important;
                color: #9a3412 !important;
                box-shadow: 0 1px 2px rgba(154, 52, 18, 0.06) !important;
            }
            .btn-wellen-action:hover,
            .dispatch-btn-modern:hover {
                background: linear-gradient(135deg, #ffedd5 0%, #fed7aa 100%) !important;
                border-color: #fb923c !important;
                color: #7c2d12 !important;
            }

            /* Monochrome icon-only action buttons (Edit, Delete, Switch, Restore): color on hover only */
            .wtrack-action-icon {
                width: 30px;
                height: 30px;
                padding: 0 !important;
                margin: 0;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                background: transparent !important;
                border: 1px solid transparent !important;
                border-radius: 8px !important;
                color: #64748b !important;
                font-size: 14px;
                line-height: 1;
                cursor: pointer;
                box-shadow: none !important;
                text-decoration: none !important;
                transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
            }
            .wtrack-action-icon i { color: inherit !important; }
            .wtrack-action-icon:hover {
                background: rgba(15, 23, 42, 0.06) !important;
                color: #0f172a !important;
                transform: translateY(-1px);
            }
            .wtrack-action-icon.is-edit:hover,
            .wtrack-action-icon.is-switch:hover {
                background: rgba(37, 99, 235, 0.10) !important;
                border-color: rgba(37, 99, 235, 0.18) !important;
                color: #2563eb !important;
            }
            .wtrack-action-icon.is-delete:hover {
                background: rgba(220, 38, 38, 0.10) !important;
                border-color: rgba(220, 38, 38, 0.18) !important;
                color: #dc2626 !important;
            }
            .wtrack-action-icon.is-restore:hover {
                background: rgba(217, 119, 6, 0.10) !important;
                border-color: rgba(217, 119, 6, 0.18) !important;
                color: #d97706 !important;
            }
            .wtrack-action-icon:disabled {
                opacity: 0.35 !important;
                cursor: not-allowed !important;
                pointer-events: none;
            }

            /* Refine SJ Pool icon buttons: monochrome at rest, subtle semantic color on hover */
            .pool-icon-btn { color: #64748b !important; }
            .pool-icon-btn.pool-icon-trash:hover {
                background: rgba(220, 38, 38, 0.10) !important;
                color: #dc2626 !important;
            }
            .pool-icon-btn.pool-icon-check:hover {
                background: rgba(5, 150, 105, 0.10) !important;
                color: #059669 !important;
            }
            .pool-icon-btn.pool-icon-link:hover,
            .pool-icon-btn.pool-icon-view:hover {
                background: rgba(37, 99, 235, 0.10) !important;
                color: #2563eb !important;
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    // Sembunyikan grup Production lama & item Analytics placeholder di online
    function hideLegacyProductionOnline() {
        if (window.WTRACK_LOCAL_SANDBOX) return;
        const prodGroup = document.querySelector('.sidebar-accordion-group[data-group="production"]');
        if (prodGroup) prodGroup.remove();
        openGroups.delete('production');
        [
            'nav-volume-comparison',
            'nav-analytics-efficiency',
            'nav-analytics-waste',
            'nav-analytics-cost'
        ].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.remove();
        });
    }

    injectSoftThemeOnline();
    hideLegacyProductionOnline();

    // Inisialisasi saat DOM siap
    document.addEventListener('DOMContentLoaded', () => {
        injectSoftThemeOnline();
        hideLegacyProductionOnline();
        openGroups.forEach(gId => {
            const el = document.querySelector(`.sidebar-accordion-group[data-group="${gId}"]`);
            if (el) el.classList.add('open');
        });
    });

})(typeof window !== 'undefined' ? window : global);
