'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const kurirHtml = fs.readFileSync(path.join(ROOT, 'kurir.html'), 'utf8').replace(/\r\n/g, '\n');

function slice(src, startMarker, endMarker) {
    const start = src.indexOf(startMarker);
    assert.ok(start !== -1, `Missing start marker: ${startMarker}`);
    const end = src.indexOf(endMarker, start);
    assert.ok(end !== -1 && end > start, `Missing end marker: ${endMarker}`);
    return src.slice(start, end);
}

function haversineMeters(lat1, lng1, lat2, lng2) {
    const toRad = d => (d * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function loadGpsContext({
    shipment,
    currentCourier = { uid: 'wDg4SHuLaXSMzJ21rr9OdH5JnVs2', branchId: 'pasar_minggu' },
    livePos,
    lastGoodFix = null,
    lastAdminTrackingConfigData = null
}) {
    const branchBlock = slice(kurirHtml, 'function normalizeCourierBranchKey(', 'function initAdminTrackingConfigListener(');
    const gpsBlock = [
        'async function getActiveGeofenceRadiusMeters(branchHint = \'\') {',
        slice(kurirHtml, '    async function getActiveGeofenceRadiusMeters(', '    function recordGoodCourierFix(pos) {').split('\n').slice(1).join('\n'),
        slice(kurirHtml, '    function recordGoodCourierFix(pos) {', '    function formatRadiusLabel(r) {')
    ].join('\n');

    const ctx = vm.createContext({
        window: {},
        gpsConfig: { radius: 200, coords: null, lastGoodFix },
        gpsConfigSyncedFromServer: !!lastAdminTrackingConfigData,
        lastAdminTrackingConfigData,
        currentCourier,
        masterShipments: [shipment],
        calcHaversineMeters: haversineMeters,
        updateGpsUi: () => {},
        firestoreDb: null,
        navigator: {
            geolocation: {
                getCurrentPosition: (ok) => ok(livePos),
                watchPosition: (ok) => {
                    queueMicrotask(() => ok(livePos));
                    return 1;
                },
                clearWatch: () => {}
            }
        },
        setTimeout,
        clearTimeout,
        Date,
        Number,
        Math,
        Promise,
        Error,
        console
    });
    ctx.window = ctx;
    vm.runInContext(branchBlock + '\n' + gpsBlock, ctx);
    return ctx;
}

test('stale fallback fix from Kalibata City never overrides a closer live indoor fix at AZKO Cawang', async () => {
    const azkoCawang = {
        id: 'TRIP_1798611983864_STOP_1',
        branchId: 'pasar_minggu',
        latitude: -6.254412,
        longitude: 106.86343
    };
    const threeMinAgo = Date.now() - 3 * 60 * 1000;
    const ctx = loadGpsContext({
        shipment: azkoCawang,
        lastGoodFix: {
            lat: -6.2570137,
            lng: 106.8533033,
            accuracy: 15,
            timestamp: threeMinAgo
        },
        livePos: {
            coords: {
                latitude: -6.2545,
                longitude: 106.8635,
                accuracy: 320
            }
        }
    });

    const res = await ctx.validateCourierPhotoRadius(azkoCawang.id);
    assert.equal(res.ok, true, `Expected indoor AZKO Cawang to pass, got: ${res.error}`);
});

test('recent accurate fallback fix (< 3 min) still rescues indoor coarse GPS when courier was just outside the same store', async () => {
    const azkoCawang = {
        id: 'TRIP_1798611983864_STOP_1',
        branchId: 'pasar_minggu',
        latitude: -6.254412,
        longitude: 106.86343
    };
    const ninetySecAgo = Date.now() - 90 * 1000;
    const ctx = loadGpsContext({
        shipment: azkoCawang,
        lastGoodFix: {
            lat: -6.2548,
            lng: 106.8636,
            accuracy: 20,
            timestamp: ninetySecAgo
        },
        livePos: {
            coords: {
                latitude: -6.290,
                longitude: 106.86343,
                accuracy: 2500
            }
        }
    });

    const res = await ctx.validateCourierPhotoRadius(azkoCawang.id);
    assert.equal(res.ok, true, `Expected recent storefront fix to rescue indoor coarse GPS, got: ${res.error}`);
    assert.ok(res.distanceMeters < 200);
});

test('per-shipment branchId geofence radius is used even when currentCourier.branchId is missing', async () => {
    const shipment = {
        id: 'pm-stop-1',
        branchId: 'pasar_minggu',
        latitude: -6.254412,
        longitude: 106.86343
    };
    const ctx = loadGpsContext({
        shipment,
        currentCourier: { uid: 'wDg4SHuLaXSMzJ21rr9OdH5JnVs2' }, // branchId missing
        lastAdminTrackingConfigData: {
            geofenceRadius: 200,
            branches: {
                pusat: { geofenceRadius: 200 },
                pasar_minggu: { geofenceRadius: 500 }
            }
        },
        livePos: {
            coords: {
                latitude: -6.2575,
                longitude: 106.86343, // ~343m away: fails Pusat 200m, passes Pasar Minggu 500m
                accuracy: 15
            }
        }
    });

    const res = await ctx.validateCourierPhotoRadius(shipment.id);
    assert.equal(res.ok, true, `Expected Pasar Minggu 500m radius to apply, got: ${res.error}`);
    assert.equal(res.radiusMeters, 500);
});

test('Pasar Minggu courier profile resolves Reizky with branchId=pasar_minggu without loginEmail autocomplete collisions', () => {
    const block = [
        slice(kurirHtml, '    const MASTER_COURIERS_LIST = [', '    const COMPANY_FLEET_VEHICLES'),
        slice(kurirHtml, '    function resolveCourierProfile(', '    function getNormalizedAvatarUrl('),
        slice(kurirHtml, '    function findLoginCourierMatch(', '    // State Kurir Aktif')
    ].join('\n');
    const ctx = vm.createContext({});
    vm.runInContext(block, ctx);

    const reizky = ctx.resolveCourierProfile('reizky@gmail.com', 'wDg4SHuLaXSMzJ21rr9OdH5JnVs2');
    assert.equal(reizky.name, 'Reizky');
    assert.equal(reizky.branchId, 'pasar_minggu');
    assert.equal(reizky.courierType, 'barang');

    assert.equal(ctx.findLoginCourierMatch('rizki'), null);
    assert.equal(ctx.findLoginCourierMatch('ja'), null);
    assert.equal(ctx.findLoginCourierMatch('p'), null);
});

test('compressImageFileToDataUrl uses createImageBitmap for Blobs without FileReader.readAsDataURL and zeroes canvas memory', async () => {
    const compressSlice = slice(kurirHtml, '    function compressImageFileToDataUrl(', '    async function handleImageSelection(');
    let fileReaderCalled = false;
    let bitmapClosed = false;
    const createdCanvases = [];

    class MockBlob {
        constructor(parts, opts = {}) {
            this.parts = parts;
            this.type = opts.type || 'image/jpeg';
        }
    }
    class MockFileReader {
        readAsDataURL() {
            fileReaderCalled = true;
            queueMicrotask(() => this.onload?.({ target: { result: 'data:image/jpeg;base64,RAW' } }));
        }
    }
    class MockImage {
        constructor() { this.naturalWidth = 1200; this.naturalHeight = 900; }
        set src(_v) { queueMicrotask(() => this.onload?.()); }
    }

    const ctx = vm.createContext({
        Blob: MockBlob,
        FileReader: MockFileReader,
        Image: MockImage,
        createImageBitmap: async () => ({
            width: 3200,
            height: 2400,
            close() { bitmapClosed = true; }
        }),
        document: {
            createElement(tag) {
                if (tag === 'canvas') {
                    const c = {
                        width: 0,
                        height: 0,
                        getContext: () => ({ drawImage() {} }),
                        toDataURL: () => 'data:image/jpeg;base64,BITMAP_COMPRESSED'
                    };
                    createdCanvases.push(c);
                    return c;
                }
                return {};
            }
        },
        Math,
        Promise
    });
    vm.runInContext(compressSlice, ctx);

    const blob = new MockBlob(['bytes'], { type: 'image/jpeg' });
    const out = await ctx.compressImageFileToDataUrl(blob, 880, 0.6);
    assert.equal(out, 'data:image/jpeg;base64,BITMAP_COMPRESSED');
    assert.equal(fileReaderCalled, false, 'Must NOT call FileReader.readAsDataURL for Blob when createImageBitmap is available');
    assert.equal(bitmapClosed, true, 'Must close ImageBitmap after drawing');
    assert.equal(createdCanvases.length, 1);
    assert.equal(createdCanvases[0].width, 0, 'Canvas width must be zeroed after toDataURL');
    assert.equal(createdCanvases[0].height, 0, 'Canvas height must be zeroed after toDataURL');
});

test('openCameraCapture starts getUserMedia immediately without awaiting GPS first, and closes modal if GPS later fails', async () => {
    const camSlice = slice(kurirHtml, '    let activeCameraTarget = { previewId: \'\', boxId: \'\', inputId: \'\' };', '    function closeLiveCameraModal(');
    const events = [];
    let resolveGps;
    let modalHidden = false;
    let modalShown = false;

    const ctx = vm.createContext({
        activeSjPhotoLimit: 5,
        currentSJPhotos: [],
        currentUploadTripId: 'trip-1',
        currentPendingTripId: null,
        gpsConfig: { coords: null },
        masterShipments: [{ id: 'trip-1', customer: 'AZKO Green Terrace TMII', latitude: -6.304, longitude: 106.887 }],
        validateCourierPhotoRadius: () => new Promise(res => { resolveGps = res; }),
        showToast: (m) => events.push(['toast', m]),
        showProofSaveError: (m) => events.push(['error', m]),
        closeLiveCameraModal: () => { modalHidden = true; events.push(['hideModal']); },
        triggerNativeCameraFallback: () => events.push(['native']),
        navigator: {
            mediaDevices: {
                getUserMedia: async () => {
                    events.push(['getUserMedia']);
                    return { getTracks: () => [{ stop() {} }] };
                }
            }
        },
        document: {
            getElementById: (id) => {
                if (id === 'proof-camera-video') return { srcObject: null, play: async () => {} };
                if (id === 'liveCameraCaptureModal') return { id };
                if (id === 'upload-modal-store-name') return { innerText: 'AZKO Green Terrace TMII' };
                return null;
            }
        },
        bootstrap: {
            Modal: {
                getOrCreateInstance: () => ({ show() { modalShown = true; events.push(['showModal']); } }),
                getInstance: () => ({ hide() { modalHidden = true; events.push(['hideModal']); } })
            }
        },
        Intl, Date, Math, Number, String, Boolean, Promise, Error, console
    });
    vm.runInContext(camSlice, ctx);

    const openPromise = ctx.openCameraCapture('preview-img-sj', 'box-upload-sj', 'input-camera-sj');
    // Before GPS resolves, getUserMedia must already be called
    await new Promise(r => setImmediate(r));
    assert.ok(events.some(e => e[0] === 'getUserMedia'), 'getUserMedia must start immediately on user gesture');
    assert.equal(modalShown, true, 'Camera modal must open immediately without waiting on GPS');

    resolveGps({ ok: false, error: 'Terlalu jauh dari titik tujuan!' });
    await openPromise;
    await new Promise(r => setImmediate(r));
    assert.equal(modalHidden, true, 'Modal must close if background GPS check fails');
    assert.ok(events.some(e => e[0] === 'error' && e[1].includes('Terlalu jauh')));
});

test('proof draft persistence restores shipments screen, upload modal, and queued Pasar Minggu SJ photos after reload', async () => {
    const start = kurirHtml.indexOf('    // Proof Draft Persistence');
    assert.ok(start !== -1, 'kurir.html must define Proof Draft Persistence helpers');
    const end = kurirHtml.indexOf('    // Modal Upload Photo & Selesaikan', start);
    assert.ok(end > start);

    const storage = new Map();
    const navigated = [];
    const opened = [];
    const ctx = vm.createContext({
        window: {},
        localStorage: {
            getItem: (k) => storage.has(k) ? storage.get(k) : null,
            setItem: (k, v) => storage.set(k, String(v)),
            removeItem: (k) => storage.delete(k)
        },
        document: {
            getElementById: (id) => ({
                value: id === 'upload-modal-sj-badge' ? 'SJ-GT-01' : (id === 'active-upload-sj-no' ? 'TRIP_1798611983864_STOP_3' : ''),
                innerText: 'AZKO Green Terrace TMII',
                textContent: '',
                className: ''
            })
        },
        currentCourier: { uid: 'wDg4SHuLaXSMzJ21rr9OdH5JnVs2', canonicalId: 'reizky', branchId: 'pasar_minggu' },
        currentUploadTripId: 'TRIP_1798611983864_STOP_3',
        currentPendingTripId: null,
        currentPendingStopIndex: 1,
        currentSJPhotos: ['data:image/jpeg;base64,SJ1', 'data:image/jpeg;base64,SJ2'],
        currentSJPhoto: 'data:image/jpeg;base64,SJ1',
        currentBarangPhoto: '',
        currentPendingPhoto: '',
        masterShipments: [{
            id: 'TRIP_1798611983864_STOP_3',
            noSJ: '#SJ-GT-01',
            destination: 'AZKO Green Terrace TMII',
            status: 'pending',
            stopIndex: 4,
            branchId: 'pasar_minggu'
        }],
        navigateToScreen: (s) => navigated.push(s),
        openUploadCompleteModal: (id, sj, store) => opened.push({ id, sj, store }),
        openPendingReportModal: () => {},
        renderSjPhotoPreviewList: () => {},
        applyCapturedPhotoDataUrl: () => {},
        activeSjPhotoLimit: 5,
        Date,
        JSON,
        Promise,
        Map,
        Set,
        console
    });
    ctx.window = ctx;
    vm.runInContext(kurirHtml.slice(start, end), ctx);
    ctx.currentUploadTripId = 'TRIP_1798611983864_STOP_3';

    await ctx.persistActiveCourierProofDraft({ awaitingExternalPicker: true });
    assert.equal(ctx.window.__wtrackHasActiveProofDraft(), true);

    // Simulate reload: reset in-memory state, keep localStorage + fallback draft store
    ctx.currentSJPhotos = [];
    ctx.currentSJPhoto = '';
    ctx.currentUploadTripId = null;
    await ctx.tryRestoreActiveCourierProofDraft();

    assert.deepEqual(navigated, ['shipments']);
    assert.equal(opened.length, 1);
    assert.equal(opened[0].id, 'TRIP_1798611983864_STOP_3');
    assert.equal(ctx.currentSJPhotos.length, 2);
});

test('CourierUpdates.canReload() blocks auto-reload while file picker or proof draft is active', () => {
    const window = {
        location: { protocol: 'https:', reload() {} },
        navigator: { onLine: true },
        FleetService: { hasUnsavedDraft: () => false },
        __wtrackFilePickerActiveUntil: Date.now() + 60000,
        __wtrackHasActiveProofDraft: () => false,
        document: {
            hidden: false,
            currentScript: { dataset: { build: 'old' } },
            activeElement: null,
            querySelector: (sel) => sel === '.app-screen.active' ? { id: 'screen-home' } : null,
            addEventListener() {}
        },
        addEventListener() {},
        setInterval() {}
    };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/courier_updates.js'), 'utf8'), { window });

    assert.equal(window.CourierUpdates.canReload(), false, 'Must block reload while file picker is active');

    window.__wtrackFilePickerActiveUntil = 0;
    window.__wtrackHasActiveProofDraft = () => true;
    assert.equal(window.CourierUpdates.canReload(), false, 'Must block reload while active proof draft exists');

    window.__wtrackHasActiveProofDraft = () => false;
    assert.equal(window.CourierUpdates.canReload(), true, 'Allowed when home screen is idle and no draft/picker is active');
});
