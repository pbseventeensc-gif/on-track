const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PasarMingguScope = require('../js/pasar_minggu_scope.js');
const DeliveryIdentity = require('../js/delivery_identity.js');

const ROOT = path.resolve(__dirname, '..');

function loadExtractDestinationPhotos() {
    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    const start = appJs.indexOf('function safeSplitPhotoUrls(');
    const end = appJs.indexOf('function hasRealProofPhoto(');
    assert.ok(start >= 0 && end > start, 'Could not locate photo helpers in js/app.js');
    const ctx = vm.createContext({ window: {} });
    vm.runInContext(appJs.slice(start, end), ctx);
    return ctx.extractDestinationPhotos;
}

function createKurirProofHarness({ branchId = 'pasar_minggu', origin = 'Wellen Pasar Minggu', courierBranchId = 'pasar_minggu' } = {}) {
    const html = fs.readFileSync(path.join(ROOT, 'kurir.html'), 'utf8').replace(/\r\n/g, '\n');
    const start = html.indexOf("    let currentSJPhoto = '';");
    const end = html.indexOf('        renderHomeScreen();', start);
    assert.ok(start >= 0 && end > start, 'Could not locate proof upload logic in kurir.html');

    const elements = {
        'preview-img-sj': { src: '', style: {} },
        'preview-img-barang': { src: '', style: {} },
        'preview-grid-sj': { innerHTML: '', classList: { _s: new Set(['d-none']), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, toggle(c, f) { f ? this._s.add(c) : this._s.delete(c); }, contains(c) { return this._s.has(c); } } },
        'box-upload-sj': { classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, toggle(c, f) { f ? this._s.add(c) : this._s.delete(c); }, contains(c) { return this._s.has(c); } } },
        'box-upload-barang': { classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, toggle(c, f) { f ? this._s.add(c) : this._s.delete(c); }, contains(c) { return this._s.has(c); } } },
        'upload-sj-count-badge': { textContent: '', classList: { _s: new Set(['d-none']), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } } },
        'upload-sj-multi-hint': { classList: { _s: new Set(['d-none']), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); } } },
        'btn-camera-sj': { classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, toggle(c, f) { f ? this._s.add(c) : this._s.delete(c); }, contains(c) { return this._s.has(c); } } },
        'btn-gallery-sj': { classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, toggle(c, f) { f ? this._s.add(c) : this._s.delete(c); }, contains(c) { return this._s.has(c); } } },
        'proof-save-status': { textContent: '', className: '' },
        'upload-modal-sj-badge': { value: 'SJ-PM-100', focus() {} }
    };

    const submitBtn = { disabled: false, innerHTML: 'Konfirmasi Pengantaran' };
    const uploadCalls = [];
    const toasts = [];
    let updatedPayload = null;

    const tripDoc = {
        id: 'TRIP_PM_MULTI_1',
        tripId: 'TRIP_PM_MULTI_1',
        branchId,
        status: 'in_progress',
        destinations: [
            { deliveryId: 'del-1', stopIndex: 1, locationName: 'Toko Multi SJ', address: 'Jl. Pasar Minggu', status: 'in_progress' }
        ]
    };

    const target = {
        id: 'TRIP_PM_MULTI_1_STOP_0',
        rootTripId: 'TRIP_PM_MULTI_1',
        deliveryId: 'del-1',
        stopIndex: 1,
        noSJ: '#SJ-PM-100',
        branchId,
        origin,
        destination: 'Toko Multi SJ',
        address: 'Jl. Pasar Minggu'
    };

    const ctx = vm.createContext({
        window: {},
        localStorage: { getItem: () => null, setItem() {} },
        firebase: { firestore: { Timestamp: { now: () => ({ seconds: 1700000000 }) } } },
        currentUploadTripId: target.id,
        currentCourier: { uid: 'kurir-1', branchId: courierBranchId },
        masterShipments: [target],
        DeliveryIdentity,
        document: {
            getElementById: (id) => elements[id] || null,
            querySelector: (sel) => sel === '#uploadCompleteModal .btn-brand-primary' ? submitBtn : null
        },
        showToast: (msg) => toasts.push(msg),
        validateCourierPhotoRadius: async () => ({ ok: true, lat: -6.28, lng: 106.84 }),
        resolveProofPhotoStampMeta: () => ({ customerName: 'Toko Multi SJ', latitude: -6.28, longitude: 106.84 }),
        shouldStampProofPhoto: () => true,
        compressImageFileToDataUrl: async (file) => `data:image/jpeg;base64,${file.name || 'img'}`,
        uploadProofPhotoOnline: async (dataUrl, folder) => {
            uploadCalls.push({ dataUrl, folder });
            return `https://cdn.example.com/${folder}/${uploadCalls.length}.jpg`;
        },
        firestoreDb: {
            collection: () => ({ doc: (id) => ({ id }) }),
            runTransaction: async (fn) => {
                await fn({
                    get: async () => ({ exists: true, data: () => tripDoc }),
                    update: (_ref, payload) => { updatedPayload = payload; }
                });
            }
        },
        console
    });

    vm.runInContext(html.slice(start, end) + '\n    }\n', ctx);
    ctx.compressImageFileToDataUrl = async (file) => `data:image/jpeg;base64,${file.name || 'img'}`;
    ctx.renderHomeScreen = () => {};
    ctx.renderShipmentsScreen = () => {};
    ctx.bootstrap = { Modal: { getInstance: () => null } };
    ctx.setActiveLimitForTarget = () => {
        vm.runInContext(`activeSjPhotoLimit = getActiveSjPhotoLimit(masterShipments[0]); renderSjPhotoPreviewList();`, ctx);
    };
    ctx.setActiveLimitForTarget();

    return { ctx, elements, uploadCalls, toasts, getUpdatedPayload: () => updatedPayload };
}

test('PasarMingguScope.getMaxSjPhotoCount returns 5 for all Pasar Minggu roles/branch and 1 otherwise', () => {
    assert.equal(PasarMingguScope.PASAR_MINGGU_MAX_SJ_PHOTOS, 5);
    assert.equal(PasarMingguScope.PASAR_MINGGU_MAX_ITEM_PHOTOS, 1);

    assert.equal(PasarMingguScope.getMaxSjPhotoCount('pasar_minggu'), 5);
    assert.equal(PasarMingguScope.getMaxSjPhotoCount('admin_pasar_minggu'), 5);
    assert.equal(PasarMingguScope.getMaxSjPhotoCount('admin_pasar_minggu_faktur'), 5);
    assert.equal(PasarMingguScope.getMaxSjPhotoCount('admin_pasar_minggu_barang'), 5);
    assert.equal(PasarMingguScope.getMaxSjPhotoCount('purchasing'), 5);
    assert.equal(PasarMingguScope.getMaxSjPhotoCount('branch_admin', 'pasar_minggu'), 5);

    assert.equal(PasarMingguScope.getMaxSjPhotoCount('pusat'), 1);
    assert.equal(PasarMingguScope.getMaxSjPhotoCount('cikokol'), 1);
    assert.equal(PasarMingguScope.getMaxSjPhotoCount('super_admin', 'pusat'), 1);
});

test('extractDestinationPhotos preserves 1-5 SJ photos without leaking SJ #2-#5 into itemUrls', () => {
    const extractDestinationPhotos = loadExtractDestinationPhotos();
    const sjList = [
        'https://cdn.example.com/sj/1.jpg',
        'https://cdn.example.com/sj/2.jpg',
        'https://cdn.example.com/sj/3.jpg',
        'https://cdn.example.com/sj/4.jpg',
        'https://cdn.example.com/sj/5.jpg'
    ];
    const itemUrl = 'https://cdn.example.com/item/1.jpg';

    const res = extractDestinationPhotos({
        proofPhotoSj: sjList.join(','),
        proofPhotoSjItems: sjList,
        proofPhotoItems: [itemUrl],
        proofPhotoUrl: itemUrl
    });

    assert.deepEqual(Array.from(res.sjUrls), sjList);
    assert.equal(res.sjUrl, sjList.join(','));
    assert.deepEqual(Array.from(res.itemUrls), [itemUrl]);
    assert.equal(res.itemUrl, itemUrl);

    // When only 3 SJ photos are uploaded (no barang photo yet), itemUrls stays empty instead of duplicating SJ #2-#3
    const sjOnly = extractDestinationPhotos({
        proofPhotoSj: sjList.slice(0, 3).join(','),
        proofPhotoSjItems: sjList.slice(0, 3)
    });
    assert.deepEqual(Array.from(sjOnly.sjUrls), sjList.slice(0, 3));
    assert.deepEqual(Array.from(sjOnly.itemUrls), []);
});

test('kurir.html Pasar Minggu queues up to 5 SJ photos locally and uploads all in one batch on submit', async () => {
    const { ctx, elements, uploadCalls, toasts, getUpdatedPayload } = createKurirProofHarness({
        branchId: 'pasar_minggu',
        origin: 'Wellen Pasar Minggu',
        courierBranchId: 'pasar_minggu'
    });

    // Select 3 photos first -> NO cloud upload yet
    const ev1 = {
        target: {
            files: [{ name: 'sj1' }, { name: 'sj2' }, { name: 'sj3' }],
            value: 'fake'
        }
    };
    await ctx.handleImageSelection(ev1, 'preview-img-sj', 'box-upload-sj');
    assert.equal(uploadCalls.length, 0, 'Should NOT upload to cloud while capturing SJ photos');
    assert.equal(elements['upload-sj-count-badge'].textContent, '3/5');

    // Remove #2 locally, then add 3 more -> total 5 (1, 3, 4, 5, 6), 7th is truncated
    ctx.removeCapturedSjPhoto(1);
    assert.equal(elements['upload-sj-count-badge'].textContent, '2/5');

    const ev2 = {
        target: {
            files: [{ name: 'sj4' }, { name: 'sj5' }, { name: 'sj6' }, { name: 'sj7' }],
            value: 'fake2'
        }
    };
    await ctx.handleImageSelection(ev2, 'preview-img-sj', 'box-upload-sj');
    assert.equal(uploadCalls.length, 0, 'Still NO cloud upload until Konfirmasi Pengantaran');
    assert.equal(elements['upload-sj-count-badge'].textContent, '5/5');
    assert.ok(elements['btn-camera-sj'].classList.contains('is-disabled'));
    assert.ok(toasts.some(t => t.includes('Maksimal 5 foto SJ')));

    // Add 1 barang photo
    await ctx.handleImageSelection({ target: { files: [{ name: 'brg1' }], value: 'b' } }, 'preview-img-barang', 'box-upload-barang');
    assert.equal(uploadCalls.length, 0);

    // Now confirm delivery -> batch upload all 5 SJ + 1 Barang
    await ctx.submitParcelProof();
    assert.equal(uploadCalls.length, 6, 'Should upload 5 SJ + 1 Barang on submit');
    assert.equal(uploadCalls.filter(c => c.folder === 'proofs_sj').length, 5);
    assert.equal(uploadCalls.filter(c => c.folder === 'proofs_item').length, 1);

    const payload = getUpdatedPayload();
    assert.ok(payload);
    const dest = payload.destinations[0];
    assert.equal(dest.status, 'done');
    assert.equal(dest.proofPhotoSjItems.length, 5);
    assert.equal(dest.proofPhotoSj.split(',').length, 5);
    assert.equal(dest.proofPhotoItems.length, 1);
});

test('kurir.html non-Pasar Minggu stays strictly at 1 SJ photo', async () => {
    const { ctx, elements, uploadCalls } = createKurirProofHarness({
        branchId: 'pusat',
        origin: 'Wellen Pusat',
        courierBranchId: 'pusat'
    });

    await ctx.handleImageSelection({
        target: { files: [{ name: 'sj1' }, { name: 'sj2' }], value: 'p' }
    }, 'preview-img-sj', 'box-upload-sj');

    assert.equal(uploadCalls.length, 0);
    assert.equal(elements['upload-sj-count-badge'].classList.contains('d-none'), true);

    await ctx.submitParcelProof();
    assert.equal(uploadCalls.length, 1);
});

test('public/ mirrors match root files for all Pasar Minggu multi-SJ edits', () => {
    const pairs = [
        ['js/pasar_minggu_scope.js', 'public/js/pasar_minggu_scope.js'],
        ['js/app.js', 'public/js/app.js'],
        ['js/courier_audit.js', 'public/js/courier_audit.js'],
        ['index.html', 'public/index.html'],
        ['kurir.html', 'public/kurir.html']
    ];
    for (const [src, dst] of pairs) {
        const a = fs.readFileSync(path.join(ROOT, src), 'utf8');
        const b = fs.readFileSync(path.join(ROOT, dst), 'utf8');
        assert.equal(a, b, `Mirror mismatch: ${src} vs ${dst}`);
    }
});
