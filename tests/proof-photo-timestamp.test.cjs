const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const rootDir = path.resolve(__dirname, '..');
const kurirSource = fs.readFileSync(path.join(rootDir, 'kurir.html'), 'utf8');
const appSource = fs.readFileSync(path.join(rootDir, 'js/app.js'), 'utf8');

function extractSlice(source, startMarker, endMarker) {
    const start = source.indexOf(startMarker);
    assert.notEqual(start, -1, `Missing start marker: ${startMarker}`);
    const end = source.indexOf(endMarker, start);
    assert.notEqual(end, -1, `Missing end marker: ${endMarker}`);
    return source.slice(start, end);
}

function createMockCanvasContext() {
    const calls = [];
    const ctx = {
        font: '',
        fillStyle: '',
        textAlign: '',
        textBaseline: '',
        shadowColor: '',
        shadowBlur: 0,
        shadowOffsetX: 0,
        shadowOffsetY: 0,
        save() { calls.push({type: 'save'}); },
        restore() { calls.push({type: 'restore'}); },
        beginPath() { calls.push({type: 'beginPath'}); },
        moveTo(x, y) { calls.push({type: 'moveTo', x, y}); },
        lineTo(x, y) { calls.push({type: 'lineTo', x, y}); },
        quadraticCurveTo(cpx, cpy, x, y) { calls.push({type: 'quadraticCurveTo', cpx, cpy, x, y}); },
        closePath() { calls.push({type: 'closePath'}); },
        fill() { calls.push({type: 'fill', fillStyle: ctx.fillStyle}); },
        drawImage(...args) { calls.push({type: 'drawImage', args}); },
        measureText(text) { return {width: String(text).length * 8}; },
        fillText(text, x, y) { calls.push({type: 'fillText', text, x, y}); }
    };
    return {ctx, calls};
}

function createKurirPhotoContext(options = {}) {
    const {ctx, calls} = createMockCanvasContext();
    const canvas = {
        width: 0,
        height: 0,
        getContext: () => ctx,
        toDataURL: () => 'data:image/jpeg;base64,MOCK'
    };
    const video = {videoWidth: 1280, videoHeight: 960};
    const capturedPreviews = [];

    class MockFileReader {
        readAsDataURL() {
            queueMicrotask(() => {
                this.onload?.({target: {result: 'data:image/jpeg;base64,RAW'}});
            });
        }
    }
    class MockImage {
        constructor() {
            this.naturalWidth = 1200;
            this.naturalHeight = 900;
            this.width = 1200;
            this.height = 900;
        }
        set src(_val) {
            queueMicrotask(() => {
                this.onload?.();
            });
        }
    }

    const c = vm.createContext({
        Intl,
        Date,
        Math,
        Boolean,
        Number,
        String,
        FileReader: MockFileReader,
        Image: MockImage,
        activeCameraTarget: options.activeCameraTarget || {previewId: 'preview-img-sj', boxId: 'box-upload-sj', inputId: 'input-camera-sj'},
        document: {
            getElementById(id) {
                if (id === 'proof-camera-video') return video;
                if (id === 'proof-camera-canvas') return canvas;
                return null;
            },
            createElement(tag) {
                if (tag === 'canvas') return canvas;
                return {};
            }
        },
        applyCapturedPhotoDataUrl(dataUrl, previewId, boxId) {
            capturedPreviews.push({dataUrl, previewId, boxId});
        },
        closeLiveCameraModal() {},
        showToast() {}
    });

    const helpersAndSnapshot = extractSlice(kurirSource, '    function formatProofPhotoTimestamp(', '    function closeLiveCameraModal(');
    const compressSlice = extractSlice(kurirSource, '    function compressImageFileToDataUrl(', '    async function handleImageSelection(');
    vm.runInContext(helpersAndSnapshot, c);
    vm.runInContext(compressSlice, c);

    return {c, ctx, calls, canvas, capturedPreviews};
}

test('formatProofPhotoTimestamp formats Asia/Jakarta WIB date/time and normalizes midnight 24 -> 00', () => {
    const {c} = createKurirPhotoContext();
    // 2026-12-08T17:05:09Z is 2026-12-09 00:05:09 WIB
    const midnightUtc = new Date('2026-12-08T17:05:09Z');
    const formatted = c.formatProofPhotoTimestamp(midnightUtc);
    assert.match(formatted, /^09 Des 2026 • 00:05:09 WIB$/);
    assert.ok(!formatted.includes('24:'), `Should not contain 24:xx, got ${formatted}`);

    // Afternoon WIB: 2026-12-08T08:20:15Z is 15:20:15 WIB
    const afternoonUtc = new Date('2026-12-08T08:20:15Z');
    assert.match(c.formatProofPhotoTimestamp(afternoonUtc), /^08 Des 2026 • 15:20:15 WIB$/);
});

test('shouldStampProofPhoto returns true only for sj and barang previews', () => {
    const {c} = createKurirPhotoContext();
    assert.equal(c.shouldStampProofPhoto('preview-img-sj'), true);
    assert.equal(c.shouldStampProofPhoto('preview-img-barang'), true);
    assert.equal(c.shouldStampProofPhoto('preview-img-pending'), false);
    assert.equal(c.shouldStampProofPhoto(''), false);
    assert.equal(c.shouldStampProofPhoto(null), false);
});

test('takeLiveCameraSnapshot stamps WIB timestamp for SJ and Barang, and skips pending', () => {
    for (const previewId of ['preview-img-sj', 'preview-img-barang']) {
        const {c, calls, capturedPreviews} = createKurirPhotoContext({
            activeCameraTarget: {previewId, boxId: 'box', inputId: 'input'}
        });
        c.takeLiveCameraSnapshot();
        const fillTextCalls = calls.filter(call => call.type === 'fillText');
        assert.equal(fillTextCalls.length, 1, `Expected 1 fillText call for ${previewId}`);
        assert.match(fillTextCalls[0].text, /\d{2} \w+ \d{4} • \d{2}:\d{2}:\d{2} WIB$/);
        assert.equal(capturedPreviews.length, 1);
    }

    const pendingCtx = createKurirPhotoContext({
        activeCameraTarget: {previewId: 'preview-img-pending', boxId: 'box-upload-pending', inputId: 'input-camera-pending'}
    });
    pendingCtx.c.takeLiveCameraSnapshot();
    const pendingFillText = pendingCtx.calls.filter(call => call.type === 'fillText');
    assert.equal(pendingFillText.length, 0);
});

test('compressImageFileToDataUrl stamps canvas only when addTimestamp is true', async () => {
    const withStamp = createKurirPhotoContext();
    await withStamp.c.compressImageFileToDataUrl({name: 'photo.jpg'}, 1000, 0.65, {
        addTimestamp: true,
        timestamp: new Date('2026-12-08T08:20:15Z')
    });
    const stampedText = withStamp.calls.filter(call => call.type === 'fillText');
    assert.equal(stampedText.length, 1);
    assert.equal(stampedText[0].text, '08 Des 2026 • 15:20:15 WIB');

    const withoutStamp = createKurirPhotoContext();
    await withoutStamp.c.compressImageFileToDataUrl({name: 'photo.jpg'}, 1000, 0.65);
    assert.equal(withoutStamp.calls.filter(call => call.type === 'fillText').length, 0);
});

test('js/app.js compressImageFile stamps small (<90KB) files when addTimestamp is true and sets __isTimestamped', async () => {
    const {ctx, calls} = createMockCanvasContext();
    const canvas = {
        width: 0,
        height: 0,
        getContext: () => ctx,
        toBlob(cb) { cb(new Blob(['jpeg-bytes'], {type: 'image/jpeg'})); }
    };
    class MockFileReader {
        readAsDataURL() {
            queueMicrotask(() => {
                this.onload?.({target: {result: 'data:image/jpeg;base64,RAW'}});
            });
        }
    }
    class MockImage {
        constructor() { this.width = 800; this.height = 600; }
        set src(_val) { queueMicrotask(() => { this.onload?.(); }); }
    }
    class MockFile {
        constructor(parts, name, opts) {
            this.parts = parts;
            this.name = name;
            this.type = opts.type;
            this.size = 1024;
        }
    }
    const c = vm.createContext({
        Intl, Date, Math, Boolean, Number, String,
        console: {log() {}},
        FileReader: MockFileReader,
        Image: MockImage,
        File: MockFile,
        Blob,
        window: {},
        document: {createElement: () => canvas}
    });
    const appCompressSlice = extractSlice(appSource, 'function formatProofPhotoTimestamp(', 'async function uploadToGoogleDrive(');
    vm.runInContext(appCompressSlice, c);

    const smallFile = {name: 'small.jpg', type: 'image/jpeg', size: 15 * 1024};
    const result = await c.compressImageFile(smallFile, 900, 0.65, {
        addTimestamp: true,
        timestamp: new Date('2026-12-08T08:20:15Z')
    });
    assert.equal(result.__isTimestamped, true);
    assert.equal(result.__isCompressed, true);
    const fillTextCalls = calls.filter(call => call.type === 'fillText');
    assert.equal(fillTextCalls.length, 1);
    assert.equal(fillTextCalls[0].text, '08 Des 2026 • 15:20:15 WIB');

    // Verify submitManualUploadPhoto passes addTimestamp for sj and item
    assert.match(appSource, /addTimestamp:\s*category === 'sj' \|\| category === 'item'/);
});

test('synced courier and admin assets contain drawProofPhotoTimestamp', () => {
    const syncedPaths = [
        'kurir-eri.html',
        'kurir-baihaqi.html',
        'public/kurir.html',
        'app/src/main/assets/kurir.html',
        'public/js/app.js',
        'app/src/main/assets/js/app.js'
    ];
    for (const relPath of syncedPaths) {
        const content = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
        assert.ok(content.includes('drawProofPhotoTimestamp'), `${relPath} should contain drawProofPhotoTimestamp`);
    }
});
