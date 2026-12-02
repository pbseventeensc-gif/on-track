const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const spkSource = fs.readFileSync(path.join(root, 'js/spk_manager.js'), 'utf8');

function setupEnvironment() {
    const mockStorage = {};
    const elements = {};

    function getOrCreateElement(id) {
        if (!elements[id]) {
            elements[id] = {
                id,
                innerHTML: '',
                innerText: '',
                value: '',
                style: {},
                checked: false,
                children: [],
                classList: {
                    add: () => {},
                    remove: () => {},
                    contains: () => false
                },
                setAttribute: () => {},
                getAttribute: () => null
            };
        }
        return elements[id];
    }

    const mockDocument = {
        getElementById: (id) => {
            if (id === 'spk-table-body' && !elements._spkTableBodyCreated) {
                elements._spkTableBodyCreated = true;
                return null;
            }
            return getOrCreateElement(id);
        },
        querySelectorAll: (selector) => {
            if (selector.includes('spk-preview-row-checkbox:checked')) {
                return [
                    { getAttribute: () => '0', checked: true }
                ];
            }
            if (selector.includes('spk-preview-branch-select')) {
                return [];
            }
            return [];
        },
        querySelector: (sel) => null,
        addEventListener: () => {}
    };

    const mockMachines = [
        { id: 'MSN-DM1-01', name: 'SQ IMPALA 5', branch: 'DM 1', status: 'active' },
        { id: 'MSN-DM2-01', name: 'EPSON S80 - Unit 1', branch: 'DM 2', status: 'active' },
        { id: 'MSN-DM2-02', name: 'Mesin 512i lebar 3.2 - Unit 1', branch: 'DM 2', status: 'active' },
        { id: 'MSN-DM3-01', name: 'EFI MATAN 5M - Unit 1', branch: 'DM 3', status: 'active' },
        { id: 'MSN-CIK-01', name: 'HP Indigo A3', branch: 'Cikokol', status: 'active' }
    ];

    const mockWindow = {
        localStorage: {
            getItem: (k) => (k in mockStorage ? mockStorage[k] : null),
            setItem: (k, v) => { mockStorage[k] = String(v); },
            removeItem: (k) => { delete mockStorage[k]; },
            clear: () => {}
        },
        document: mockDocument,
        MachineMaster: {
            read: () => mockMachines
        },
        showToast: () => {},
        confirm: () => true,
        alert: () => {}
    };

    const fn = new Function('window', 'document', 'localStorage', spkSource);
    fn(mockWindow, mockDocument, mockWindow.localStorage);
    return { mockWindow, elements };
}

test('SPK preview table shows raw Excel machine text and client without branch or split columns', () => {
    const { mockWindow, elements } = setupEnvironment();
    const { setSPKPreviewData, renderSPKPreviewTable } = mockWindow.spkManager;

    setSPKPreviewData([
        {
            spkId: 'PREVIEW_1',
            spkNumber: 'SPK-PREV-01',
            clientName: 'PT ASPIRASI HIDUP INDONESIA',
            namaBarang: 'Banner Outdoor 3.2m',
            ukuran: '3x1m',
            qty: 100,
            machine: 'Outdoor',
            finishing: 'Mata ayam'
        }
    ]);

    renderSPKPreviewTable();

    const tbody = elements['spk-import-preview-tbody'];
    assert.ok(!tbody.innerHTML.includes('spk-preview-branch-select'), 'Branch selector must be removed');
    assert.ok(!tbody.innerHTML.includes('spk-preview-machine-select'), 'Machine dropdown must be removed');
    assert.ok(!tbody.innerHTML.includes('openSplitModal'), 'Split column must be removed from preview');
    assert.ok(tbody.innerHTML.includes('SPK-Prev-01'), 'Must show formatted SPK number column');
    assert.ok(tbody.innerHTML.includes('PT Aspirasi Hidup Indonesia'), 'Must show formatted Klien column');
    assert.ok(tbody.innerHTML.includes('Outdoor'), 'Must show machine value from Excel');
    assert.ok(!tbody.innerHTML.includes('Pekerjaan Cetak'), 'Must not inject placeholder job name');
});

test('splitSPKItem divides an SPK item into multiple machine parts while keeping preview table pure Excel', () => {
    const { mockWindow, elements } = setupEnvironment();
    const { setSPKPreviewData, renderSPKPreviewTable, splitSPKItem } = mockWindow.spkManager;

    const list = [
        {
            spkId: 'PREVIEW_SPLIT_1',
            spkNumber: 'SPK-SPLIT-01',
            clientName: 'Wellen DM',
            namaBarang: 'Sticker Vinyl Ritrama',
            ukuran: '1x1m',
            qty: 1000,
            productionBranch: 'DM 2',
            machineName: 'EPSON S80 - Unit 1'
        }
    ];

    splitSPKItem(list, 0, [
        { qty: 600, branch: 'DM 2', machineName: 'EPSON S80 - Unit 1' },
        { qty: 400, branch: 'DM 2', machineName: 'EPSON S80 - Unit 2' }
    ]);

    assert.strictEqual(list.length, 2, 'Must split into 2 items');
    assert.strictEqual(list[0].splitPart, 'A', 'First part is A');
    assert.strictEqual(list[1].splitPart, 'B', 'Second part is B');

    setSPKPreviewData(list);
    renderSPKPreviewTable();

    const tbody = elements['spk-import-preview-tbody'];
    assert.ok(tbody.innerHTML.includes('Wellen DM'), 'Must render client column in preview');
    assert.ok(!tbody.innerHTML.includes('revertSplit'), 'Split column is removed from preview table');
});

test('openSPKImportModal and resetSPKImportPreview ensure a clean initial state when opened anew', () => {
    const { mockWindow, elements } = setupEnvironment();
    const { setSPKPreviewData, renderSPKPreviewTable, resetSPKImportPreview, openSPKImportModal } = mockWindow.spkManager;

    // Simulate existing/dirty data from previous import
    setSPKPreviewData([
        { spkId: 'OLD_1', spkNumber: 'SPK-OLD-01', clientName: 'Old Client', namaBarang: 'Old Item', qty: 10 }
    ]);
    renderSPKPreviewTable();
    assert.strictEqual(elements['spk-import-count-badge'].innerText, '1 SPK');

    // Open anew / reset
    resetSPKImportPreview();

    const tbody = elements['spk-import-preview-tbody'];
    const badge = elements['spk-import-count-badge'];
    const checkAll = elements['check-all-preview-spk'];
    const commitBtn = elements['btn-spk-commit-import'];

    assert.strictEqual(badge.innerText, '0 SPK', 'Badge must reset to 0 SPK');
    assert.strictEqual(checkAll.checked, false, 'Check-all must be unchecked');
    assert.strictEqual(commitBtn.disabled, true, 'Commit button must be disabled when empty');
    assert.ok(tbody.innerHTML.includes('Belum Ada File SPK yang Dipilih'), 'Must show clean placeholder message');
});

test('classifySpkImportRows and commitSPKImportPreview reject duplicate SPKs matching SJ Import behavior', () => {
    const { mockWindow, elements } = setupEnvironment();
    const { classifySpkImportRows, setSPKPreviewData, renderSPKPreviewTable, commitSPKImportPreview } = mockWindow.spkManager;

    // 1. Set existing SPK in storage (already imported before)
    mockWindow.localStorage.setItem('wtrack_spk_orders', JSON.stringify([
        { spkId: 'EXISTING_1', spkNumber: 'SPK-1126-03344', clientName: 'Client A', namaBarang: 'Banner', qty: 10 }
    ]));

    // 2. Incoming rows from an Excel file: 1 duplicate (SPK-1126-03344) and 1 new (SPK-1126-03350)
    const incomingRows = [
        { spkId: 'IMP_1', spkNumber: 'SPK-1126-03344', clientName: 'Client A', namaBarang: 'Banner', qty: 10, sourceFile: 'file1.xlsx' },
        { spkId: 'IMP_2', spkNumber: 'SPK-1126-03350', clientName: 'Client B', namaBarang: 'Sticker', qty: 5, sourceFile: 'file2.xlsx' },
        // Another row with SPK-1126-03350 from a different file in the same upload batch:
        { spkId: 'IMP_3', spkNumber: 'SPK-1126-03350', clientName: 'Client B', namaBarang: 'Sticker Part 2', qty: 5, sourceFile: 'file3.xlsx' }
    ];

    const classified = classifySpkImportRows(incomingRows);

    assert.strictEqual(classified[0].duplicateReason, 'Sudah pernah diimpor', 'Existing SPK in storage must be marked as Sudah pernah diimpor');
    assert.strictEqual(classified[0].previewSelected, false, 'Duplicate must not be selected by default');

    assert.strictEqual(classified[1].duplicateReason, '', 'New SPK from first file must have no duplicate reason');
    assert.strictEqual(classified[1].previewSelected, true, 'New SPK must be selected by default');

    assert.strictEqual(classified[2].duplicateReason, 'Duplikat dalam unggahan ini', 'Same SPK from a different file in upload must be flagged as Duplikat dalam unggahan ini');

    // 3. Test rendering preview table with duplicates
    setSPKPreviewData(incomingRows);
    renderSPKPreviewTable();

    const tbody = elements['spk-import-preview-tbody'];
    const badge = elements['spk-import-count-badge'];
    const commitBtn = elements['btn-spk-commit-import'];

    assert.ok(tbody.innerHTML.includes('Sudah pernah diimpor — dilewati'), 'Must display warning message for duplicate SPK');
    assert.ok(tbody.innerHTML.includes('disabled'), 'Duplicate row checkbox must be disabled');
    assert.ok(badge.innerText.includes('duplikat dilewati'), 'Badge must state skipped duplicates count');
    assert.strictEqual(commitBtn.disabled, false, 'Commit button should be enabled because 1 new SPK exists');

    // 4. Test all-duplicate scenario (re-importing exact same file)
    let alertCalled = false;
    let alertMsg = '';
    mockWindow.alert = (msg) => { alertCalled = true; alertMsg = msg; };

    setSPKPreviewData([
        { spkId: 'IMP_1', spkNumber: 'SPK-1126-03344', clientName: 'Client A', namaBarang: 'Banner', qty: 10, sourceFile: 'file1.xlsx' }
    ]);
    renderSPKPreviewTable();

    assert.strictEqual(commitBtn.disabled, true, 'Commit button must be disabled when all rows are duplicates');
    assert.ok(badge.innerText.includes('0 SPK baru · 1 duplikat dilewati'), 'Badge shows 0 new SPK and 1 skipped duplicate');

    // Calling commit when all are duplicate must block and alert
    commitSPKImportPreview();
    assert.ok(alertCalled, 'Must show alert when committing only duplicates');
    assert.ok(alertMsg.includes('duplikat'), 'Alert message must explain that duplicates are skipped');
});

test('SPK Management and SPK Import preview render dedicated Invoice and Dateline columns with colspan 12', () => {
    const { mockWindow, elements } = setupEnvironment();
    const { formatDeadlineDisplay, renderSPKView, setSPKPreviewData, renderSPKPreviewTable, commitSPKImportPreview } = mockWindow.spkManager;

    // 1. Verify formatDeadlineDisplay unit logic
    assert.strictEqual(formatDeadlineDisplay(''), '-');
    assert.strictEqual(formatDeadlineDisplay(null), '-');
    assert.strictEqual(formatDeadlineDisplay('17:00 WIB'), '17:00 WIB');
    assert.strictEqual(formatDeadlineDisplay('2026-11-20'), '20 Nov 2026');
    assert.strictEqual(formatDeadlineDisplay(new Date(2026, 10, 20)), '20 Nov 2026');
    const serialRes = formatDeadlineDisplay(45615);
    assert.ok(/Nov 2024/.test(serialRes), `Serial 45615 should format to Nov 2024, got ${serialRes}`);

    // 2. Verify SPK Import Preview renders Invoice and Dateline and commits them to SPK Management
    setSPKPreviewData([
        {
            spkId: 'SPK-TEST-INV-1',
            spkNumber: 'SPK-1126-03344',
            invoice: 'INV/XI/2026/088',
            clientName: 'PT Jaya Abadi',
            namaBarang: 'Brosur A4 Full Color',
            ukuran: 'A4',
            qty: '500 Pcs',
            machine: 'HP Indigo',
            finishing: 'Laminating',
            deadline: '2026-11-20',
            branch: 'DM 2'
        }
    ]);
    renderSPKPreviewTable();

    const previewBody = elements['spk-import-preview-tbody'];
    assert.ok(previewBody.innerHTML.includes('INV/XI/2026/088'), 'Preview must display Invoice');
    assert.ok(previewBody.innerHTML.includes('20 Nov 2026'), 'Preview must display formatted Dateline');

    commitSPKImportPreview();
    renderSPKView();

    const viewSpk = elements['view-spk'];
    const tbody = elements['spk-table-body'];
    assert.ok(viewSpk.innerHTML.includes('<th style="width: 145px;">Invoice</th>'), 'Must render Invoice header');
    assert.ok(viewSpk.innerHTML.includes('<th style="width: 135px;">Dateline</th>'), 'Must render Dateline header');
    assert.ok(viewSpk.innerHTML.includes('colspan="12"'), 'Must have colspan="12" for 12-column table structure');
    assert.ok(tbody.innerHTML.includes('INV/XI/2026/088'), 'Must display Invoice value in SPK Management');
    assert.ok(tbody.innerHTML.includes('bi-calendar-event'), 'Must render calendar icon');
    assert.ok(tbody.innerHTML.includes('20 Nov 2026'), 'Must display formatted deadline date in Dateline column');
});
