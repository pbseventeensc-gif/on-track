const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PasarMingguScope = require('../js/pasar_minggu_scope.js');

const ROOT = path.resolve(__dirname, '..');

function sliceCode(src, startMarker, endMarker) {
    const s = src.indexOf(startMarker);
    const e = src.indexOf(endMarker, s);
    assert.ok(s >= 0 && e > s, `Failed slicing ${startMarker}..${endMarker}`);
    return src.slice(s, e);
}

function makeFakeElement(id, opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const styles = new Map(Object.entries(opts.styles || {}));
    const classes = new Set(opts.classes || []);
    return {
        id,
        innerText: opts.innerText || '',
        getAttribute(name) { return attrs.has(name) ? attrs.get(name) : null; },
        setAttribute(name, val) { attrs.set(name, String(val)); },
        removeAttribute(name) { attrs.delete(name); },
        hasAttribute(name) { return attrs.has(name); },
        classList: {
            add(c) { classes.add(c); },
            remove(c) { classes.delete(c); },
            contains(c) { return classes.has(c); }
        },
        style: {
            setProperty(prop, val, priority) {
                styles.set(prop, { val, priority: priority || '' });
            },
            removeProperty(prop) {
                styles.delete(prop);
            },
            getPropertyValue(prop) {
                const entry = styles.get(prop);
                return entry ? entry.val : '';
            },
            getPropertyPriority(prop) {
                const entry = styles.get(prop);
                return entry ? entry.priority : '';
            },
            get display() {
                const entry = styles.get('display');
                return entry ? entry.val : '';
            },
            set display(val) {
                if (val === '' || val == null) styles.delete('display');
                else styles.set('display', { val: String(val), priority: '' });
            }
        },
        _children: opts.children || [],
        _titleEl: opts.titleEl || null,
        querySelector(sel) {
            if (sel === '.group-title') return this._titleEl;
            return null;
        },
        querySelectorAll(sel) {
            if (sel === '.sub-nav-item') return this._children;
            return [];
        }
    };
}

function createMasterDataHarness({ role = 'super_admin', branchId = 'pusat', headerBranch = 'all', activeViewId = 'view-dashboard' } = {}) {
    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    const navIds = [
        'nav-material-master',
        'nav-machine-master',
        'nav-operator-master',
        'nav-branch-master',
        'nav-warehouse-master',
        'nav-customers'
    ];
    const items = Object.fromEntries(navIds.map(id => [id, makeFakeElement(id)]));
    const masterGroup = makeFakeElement('group-master-data', {
        attrs: { 'data-group': 'master-data' },
        titleEl: { innerText: 'Master Data' },
        children: navIds.map(id => items[id])
    });
    const branchSelect = { id: 'header-branch-filter', value: headerBranch };
    const switchedTo = [];
    let currentActiveView = activeViewId ? { id: activeViewId } : null;

    const ctx = vm.createContext({
        window: { PasarMingguScope },
        document: {
            body: { classList: { toggle() {} } },
            getElementById(id) {
                if (id === 'header-branch-filter') return branchSelect;
                return items[id] || null;
            },
            querySelector(sel) {
                if (sel === '.sidebar-accordion-group[data-group="master-data"]') return masterGroup;
                if (sel === '.view-section.active') return currentActiveView;
                return null;
            },
            querySelectorAll(sel) {
                if (sel === '.sidebar-accordion-group') return [masterGroup];
                if (sel === '.sidebar-accordion-group .sub-nav-item') return navIds.map(id => items[id]);
                return [];
            }
        },
        Set,
        console,
        currentUserRole: role,
        currentUserBranchId: branchId,
        currentUserUid: '',
        currentUserEmail: '',
        isKawanLamaUser: (r) => String(r || '').toLowerCase() === 'kawan_lama',
        isPurchasingUser: () => false,
        getActiveTaskTypeScope: () => PasarMingguScope.getPasarMingguTaskScope(ctx.currentUserRole),
        getCurrentUserEmail: () => ctx.currentUserEmail,
        switchTab(tab) {
            switchedTo.push(tab);
            currentActiveView = { id: 'view-' + tab };
        }
    });

    vm.runInContext([
        sliceCode(appJs, 'function canAccessFleetInventory(', 'window.setCurrentUserRole ='),
        sliceCode(appJs, 'function isPasarMingguAdmin(', 'function escapeCourierText('),
        sliceCode(appJs, 'function normalizeAppBranchId(', 'function getCourierColor('),
        sliceCode(appJs, 'function getRoleDisplayName(', 'function switchTab(')
    ].join('\n'), ctx);

    return {
        ctx,
        items,
        masterGroup,
        branchSelect,
        switchedTo,
        setActiveView(id) { currentActiveView = id ? { id } : null; }
    };
}

test('mirror parity and initial FOUC guards for Master Data nav items', () => {
    const triples = [
        ['index.html', 'public/index.html', 'app/src/main/assets/index.html'],
        ['js/app.js', 'public/js/app.js', 'app/src/main/assets/js/app.js'],
        ['js/erp_sidebar.js', 'public/js/erp_sidebar.js', 'app/src/main/assets/js/erp_sidebar.js']
    ];
    for (const [rootRel, pubRel, androidRel] of triples) {
        const a = fs.readFileSync(path.join(ROOT, rootRel), 'utf8');
        const b = fs.readFileSync(path.join(ROOT, pubRel), 'utf8');
        const c = fs.readFileSync(path.join(ROOT, androidRel), 'utf8');
        assert.equal(b, a, `${pubRel} must match ${rootRel}`);
        assert.equal(c, a, `${androidRel} must match ${rootRel}`);
    }

    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.ok(html.includes('/js/app.js?v=20261222.2'), 'app.js cache-bust should be bumped');
    assert.ok(html.includes('/js/erp_sidebar.js?v=20261222.1'), 'erp_sidebar.js cache-bust should be bumped');

    for (const id of ['nav-material-master', 'nav-machine-master', 'nav-operator-master', 'nav-branch-master']) {
        const regex = new RegExp(`id="${id}"[^>]*data-access-hidden="1"[^>]*style="display:\\s*none;"`);
        assert.match(html, regex, `${id} should be hidden by default to prevent FOUC`);
    }
    const custMatch = html.match(/<a[^>]*id="nav-customers"[^>]*>/);
    assert.ok(custMatch, 'nav-customers link must exist');
    assert.ok(!custMatch[0].includes('data-access-hidden="1"'), 'nav-customers must be visible by default');
});

test('Super Admin on all and pusat shows only Database Customer inside Master Data', () => {
    const h = createMasterDataHarness({ role: 'super_admin', branchId: 'pusat', headerBranch: 'all' });
    for (const branch of ['all', 'pusat']) {
        h.branchSelect.value = branch;
        h.ctx.switchBranchFilter(branch);

        assert.equal(h.masterGroup.getAttribute('data-access-hidden'), null, `master-data group should be visible on ${branch}`);
        assert.equal(h.masterGroup.style.display, '', `master-data display should be cleared on ${branch}`);
        assert.equal(h.items['nav-customers'].getAttribute('data-access-hidden'), null, `nav-customers should be visible on ${branch}`);
        assert.equal(h.items['nav-customers'].style.display, '', `nav-customers display should be cleared on ${branch}`);

        for (const hiddenId of ['nav-material-master', 'nav-machine-master', 'nav-operator-master', 'nav-branch-master', 'nav-warehouse-master']) {
            assert.equal(h.items[hiddenId].getAttribute('data-access-hidden'), '1', `${hiddenId} must stay access-hidden on ${branch}`);
            assert.equal(h.items[hiddenId].style.getPropertyValue('display'), 'none', `${hiddenId} must be hidden on ${branch}`);
            assert.equal(h.items[hiddenId].style.getPropertyPriority('display'), 'important', `${hiddenId} must use !important on ${branch}`);
        }
    }
});

test('Super Admin switching to pasar_minggu hides entire Master Data and redirects from view-customers', () => {
    const h = createMasterDataHarness({ role: 'super_admin', branchId: 'pusat', headerBranch: 'pusat', activeViewId: 'view-customers' });
    h.branchSelect.value = 'pasar_minggu';
    h.ctx.switchBranchFilter('pasar_minggu');

    assert.equal(h.masterGroup.getAttribute('data-access-hidden'), '1');
    assert.equal(h.masterGroup.style.getPropertyValue('display'), 'none');
    assert.equal(h.items['nav-customers'].getAttribute('data-access-hidden'), '1');
    assert.equal(h.items['nav-customers'].style.getPropertyValue('display'), 'none');
    assert.deepEqual(h.switchedTo, ['dashboard']);

    // Switching back to pusat restores Master Data group + Database Customer only
    h.branchSelect.value = 'pusat';
    h.ctx.switchBranchFilter('pusat');
    assert.equal(h.masterGroup.getAttribute('data-access-hidden'), null);
    assert.equal(h.items['nav-customers'].getAttribute('data-access-hidden'), null);
    assert.equal(h.items['nav-material-master'].getAttribute('data-access-hidden'), '1');
    assert.equal(h.items['nav-branch-master'].getAttribute('data-access-hidden'), '1');

    // Switching to 'all' also keeps only Database Customer visible
    h.branchSelect.value = 'all';
    h.ctx.switchBranchFilter('all');
    assert.equal(h.masterGroup.getAttribute('data-access-hidden'), null);
    assert.equal(h.items['nav-customers'].getAttribute('data-access-hidden'), null);
    assert.equal(h.items['nav-machine-master'].getAttribute('data-access-hidden'), '1');
});

test('Restricted roles hide entire Master Data group via applyRoleAccessControl', () => {
    const roles = [
        ['admin_pasar_minggu', 'pasar_minggu'],
        ['admin_pasar_minggu_faktur', 'pasar_minggu'],
        ['admin_pasar_minggu_barang', 'pasar_minggu'],
        ['admin_cikokol', 'cikokol'],
        ['kawan_lama', 'pusat'],
        ['sales_admin', 'pusat']
    ];
    for (const [role, branchId] of roles) {
        const h = createMasterDataHarness({ role, branchId, headerBranch: branchId, activeViewId: 'view-customers' });
        h.ctx.applyRoleAccessControl();
        assert.equal(h.masterGroup.getAttribute('data-access-hidden'), '1', `master-data group must be hidden for ${role}`);
        assert.equal(h.masterGroup.style.getPropertyValue('display'), 'none', `master-data display must be none for ${role}`);
        assert.equal(h.items['nav-customers'].getAttribute('data-access-hidden'), '1', `nav-customers must be hidden for ${role}`);
    }
});

test('filterSidebarMenus never unhides data-access-hidden items or groups', () => {
    const erpSidebarJs = fs.readFileSync(path.join(ROOT, 'js/erp_sidebar.js'), 'utf8');

    const materialItem = makeFakeElement('nav-material-master', { attrs: { 'data-access-hidden': '1' }, innerText: 'Materials & SKU' });
    const machineItem = makeFakeElement('nav-machine-master', { attrs: { 'data-access-hidden': '1' }, innerText: 'Production Machines' });
    const customerItem = makeFakeElement('nav-customers', { innerText: 'Database Customer' });
    const masterGroup = makeFakeElement('group-master-data', {
        attrs: { 'data-group': 'master-data' },
        titleEl: { innerText: 'Master Data' },
        children: [materialItem, machineItem, customerItem]
    });

    const ctx = vm.createContext({
        window: { WTRACK_LOCAL_SANDBOX: true },
        document: {
            querySelectorAll(sel) {
                if (sel === '.sidebar-accordion-group') return [masterGroup];
                return [];
            },
            querySelector: () => null,
            getElementById: () => null,
            addEventListener() {},
            head: { appendChild() {} },
            documentElement: { appendChild() {} },
            createElement: () => makeFakeElement('style')
        },
        console
    });
    vm.runInContext(erpSidebarJs, ctx);

    for (const q of ['Material', 'Machine', 'Master', 'Customer', '']) {
        ctx.window.filterSidebarMenus(q);
        assert.equal(materialItem.style.getPropertyValue('display'), 'none', `materialItem must stay hidden for query "${q}"`);
        assert.equal(machineItem.style.getPropertyValue('display'), 'none', `machineItem must stay hidden for query "${q}"`);
    }

    // Customer shows on 'Customer' and 'Master'
    ctx.window.filterSidebarMenus('Customer');
    assert.equal(customerItem.style.display, 'flex');
    assert.equal(masterGroup.style.display, 'block');

    // When entire group is access-hidden (e.g. Pasar Minggu), no query reveals it
    masterGroup.setAttribute('data-access-hidden', '1');
    for (const q of ['Customer', 'Master', 'Material', '']) {
        ctx.window.filterSidebarMenus(q);
        assert.equal(masterGroup.style.getPropertyValue('display'), 'none', `hidden masterGroup must stay hidden for query "${q}"`);
    }
});
