const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const PasarMingguScope = require('../js/pasar_minggu_scope.js');

const ROOT = path.resolve(__dirname, '..');

test('isPasarMingguAdminRole recognizes Pasar Minggu role aliases and branch_admin + pasar_minggu', () => {
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('admin_pasar_minggu', ''), true);
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('admin_pasar_minggu_faktur', ''), true);
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('admin_pasar_minggu_barang', ''), true);
    assert.equal(PasarMingguScope.getPasarMingguTaskScope('admin_pasar_minggu'), 'all');
    assert.equal(PasarMingguScope.getPasarMingguTaskScope('admin_pasar_minggu_faktur'), 'tukar_faktur');
    assert.equal(PasarMingguScope.getPasarMingguTaskScope('admin_pasar_minggu_barang'), 'barang');
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('pasar_minggu_admin', ''), true);
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('branch_admin', 'pasar_minggu'), true);
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('branch', 'Pasar Minggu'), true);

    assert.equal(PasarMingguScope.isPasarMingguAdminRole('branch_admin', 'cikokol'), false);
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('super_admin', 'pusat'), false);
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('kawan_lama', ''), false);
});

test('inferRoleAndBranchFromEmail detects Pasar Minggu admin emails', () => {
    const res1 = PasarMingguScope.inferRoleAndBranchFromEmail('admin.pasarminggu@wellenprint.com');
    assert.deepEqual(res1, {
        role: 'admin_pasar_minggu',
        branchId: 'pasar_minggu',
        branchName: 'Pasar Minggu',
        taskTypeScope: 'all'
    });

    const res2 = PasarMingguScope.inferRoleAndBranchFromEmail('kurir.pasming@wellenprint.com');
    assert.equal(res2?.branchId, 'pasar_minggu');

    const res3 = PasarMingguScope.inferRoleAndBranchFromEmail('adminfinance@gmail.com');
    assert.equal(res3?.role, 'admin_pasar_minggu_faktur');
    assert.equal(res3?.branchId, 'pasar_minggu');
    assert.equal(res3?.taskTypeScope, 'tukar_faktur');

    const res4 = PasarMingguScope.inferRoleAndBranchFromEmail('adminlogistic@gmail.com');
    assert.equal(res4?.role, 'admin_pasar_minggu_barang');
    assert.equal(res4?.branchId, 'pasar_minggu');
    assert.equal(res4?.taskTypeScope, 'barang');

    assert.equal(PasarMingguScope.inferRoleAndBranchFromEmail('admin.cikokol@wellenprint.com'), null);
    assert.equal(PasarMingguScope.inferRoleAndBranchFromEmail('superadmin@wellenprint.com'), null);
});

test('isTabAllowedForPasarMinggu allows only the 6 Pasar Minggu tabs (including pod-archive) and denies all others', () => {
    for (const allowed of ['dashboard', 'monitor', 'dispatch', 'courier-audit', 'pod-archive', 'settings']) {
        assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu(allowed), true, `Expected ${allowed} to be allowed`);
    }
    for (const denied of ['pool', 'customers', 'material-usage', 'import-sj', 'chat', 'fleet-inventory', 'fleet', 'reports', 'branch-workstation', 'spk', 'import-spk']) {
        assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu(denied), false, `Expected ${denied} to be denied`);
    }
    assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu('settings', 'admin_pasar_minggu'), true);
    assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu('settings', 'admin_pasar_minggu_faktur'), false);
    assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu('settings', 'admin_pasar_minggu_barang'), false);
    assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu('pod-archive', 'admin_pasar_minggu_faktur'), true);
    assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu('pod-archive', 'admin_pasar_minggu_barang'), true);
});

test('normalizeCourierType, normalizeTaskType, and isCrossAssignment handle barang vs tukar_faktur', () => {
    assert.equal(PasarMingguScope.normalizeCourierType({ role: 'kurir' }), 'barang');
    assert.equal(PasarMingguScope.normalizeCourierType({ courierType: 'tukar_faktur' }), 'tukar_faktur');
    assert.equal(PasarMingguScope.normalizeCourierType({ 'courier Type': 'tukar_faktur' }), 'tukar_faktur');
    assert.equal(PasarMingguScope.normalizeCourierType({ role: 'kurir_faktur' }), 'tukar_faktur');

    assert.equal(PasarMingguScope.normalizeTaskType({}), 'barang');
    assert.equal(PasarMingguScope.normalizeTaskType({ taskType: 'tukar_faktur' }), 'tukar_faktur');

    assert.equal(PasarMingguScope.isCrossAssignment({ courierType: 'barang' }, 'tukar_faktur'), true);
    assert.equal(PasarMingguScope.isCrossAssignment({ courierType: 'tukar_faktur' }, 'barang'), true);
    assert.equal(PasarMingguScope.isCrossAssignment({ courierType: 'tukar_faktur' }, 'tukar_faktur'), false);

    assert.equal(PasarMingguScope.matchesTaskTypeFilter({ taskType: 'tukar_faktur' }, 'all'), true);
    assert.equal(PasarMingguScope.matchesTaskTypeFilter({ taskType: 'tukar_faktur' }, 'tukar_faktur'), true);
    assert.equal(PasarMingguScope.matchesTaskTypeFilter({ taskType: 'tukar_faktur' }, 'barang'), false);
    assert.equal(PasarMingguScope.matchesTaskTypeFilter({}, 'barang'), true);
});

test('index.html, app.js, courier_audit.js, kurir.html and public/ mirrors have required Pasar Minggu wiring', () => {
    const files = [
        'index.html',
        'public/index.html',
        'js/app.js',
        'public/js/app.js',
        'js/courier_audit.js',
        'public/js/courier_audit.js',
        'kurir.html',
        'public/kurir.html'
    ];
    for (const rel of files) {
        assert.equal(fs.existsSync(path.join(ROOT, rel)), true, `Missing ${rel}`);
    }

    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.ok(indexHtml.includes('value="pasar_minggu"'));
    assert.ok(indexHtml.includes('id="recent-task-type-filter"'));
    assert.ok(indexHtml.includes('id="audit-task-type-filter"'));
    assert.ok(indexHtml.includes('id="task-type-faktur"'));
    assert.ok(indexHtml.includes('pasar_minggu_scope.js'));

    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    assert.ok(appJs.includes('isPasarMingguAdmin'));
    assert.ok(appJs.includes('function normalizeTripTaskType'));
    assert.ok(appJs.includes("return 'Super Admin';"));
    assert.ok(appJs.includes('Kurir Tukar Faktur'));
    assert.ok(appJs.includes('onDispatchTaskTypeChange'));
    assert.ok(appJs.includes("setProperty('display', 'none', 'important')"));
    assert.ok(appJs.includes("if (activeBranch === 'pasar_minggu')"));

    const auditJs = fs.readFileSync(path.join(ROOT, 'js/courier_audit.js'), 'utf8');
    assert.ok(auditJs.includes('audit-task-type-filter'));

    const kurirHtml = fs.readFileSync(path.join(ROOT, 'kurir.html'), 'utf8');
    assert.ok(kurirHtml.includes('upload-modal-doc-label'));
    assert.ok(kurirHtml.includes('Foto Tanda Terima Tukar Faktur'));
    assert.ok(kurirHtml.includes('syncCourierProfileFromFirestore'));
});
