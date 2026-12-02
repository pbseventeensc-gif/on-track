/**
 * WTRACK LOGISTICS - SURAT JALAN (SJ) IMPORT & AUTO-REGION ENGINE
 * Mendukung pembacaan Excel harian, auto-klasifikasi Region Jabodetabek,
 * pemilihan lokasi print (Pusat vs Cikokol), dan penugasan per Region.
 */

(function(window) {
    'use strict';

    const JABODETABEK_REGIONS = [
        "Jakarta Pusat",
        "Jakarta Barat",
        "Jakarta Selatan",
        "Jakarta Timur",
        "Jakarta Utara",
        "Tangerang",
        "Bekasi",
        "Cikarang",
        "Depok",
        "Bogor",
        "Karawang",
        "Serang"
    ];

    // Kamus kata kunci wilayah Jabodetabek & sekitarnya
    const REGION_KEYWORDS = {
        "Jakarta Pusat": ["pusat", "kemayoran", "cempaka putih", "senen", "menteng", "gambir", "tanah abang", "sentiong", "salemba", "johar baru", "sawah besar", "gondangdia", "thamrin", "sudirman", "petojo", "cideng", "kwitang", "mangga dua", "harmoni", "monas", "roxy"],
        "Jakarta Selatan": ["selatan", "kebayoran", "cilandak", "pasar minggu", "pasarminggu", "pancoran", "mampang", "tebet", "setiabudi", "jagakarsa", "pesanggrahan", "lebak bulus", "fatmawati", "blok m", "ampera", "kemang", "gandaria", "cipete", "pejaten", "ragunan", "kalibata", "kuningan", "buncit", "radio dalam", "pondok indah"],
        "Jakarta Barat": ["barat", "cengkareng", "grogol", "petamburan", "taman sari", "tambora", "kebon jeruk", "kalideres", "palmerah", "kembangan", "puri", "meruya", "joglo", "duri kepa", "jelambar", "tomang", "slipi", "kemanggisan", "glodok", "kapuk", "kedoya", "tanjung duren"],
        "Jakarta Timur": ["timur", "matraman", "pulo gadung", "pulogadung", "jatinegara", "duren sawit", "kramat jati", "makasar", "pasar rebo", "ciracas", "cipayung", "cakung", "rawamangun", "pondok kopi", "klender", "halim", "condet", "kampung melayu", "cililitan", "cawang", "pisangan", "buaran"],
        "Jakarta Utara": ["utara", "koja", "kelapa gading", "tanjung priok", "priok", "pademangan", "penjaringan", "cilincing", "pluit", "ancol", "sunter", "marunda", "muara baru", "kamal muara", "pantai indah kapuk", "pik"],
        "Tangerang": ["tangerang", "tangsel", "ciputat", "pamulang", "bsd", "serpong", "bintaro", "karawaci", "cikokol", "ciledug", "karang tengah", "cipondoh", "batuceper", "benda", "larangan", "pinang", "tigaraksa", "curug", "cikupa", "balaraja", "cisauk", "pagedangan", "kelapa dua", "gading serpong", "alamsutera", "alam sutera", "pasar kemis", "sepantan"],
        "Bekasi": ["bekasi", "tambun", "cibitung", "galaxy", "jatiasih", "pondok gede", "medan satria", "bantar gebang", "rawalumbu", "mustika jaya", "jakasampurna", "pekayon", "kranji", "harapan indah", "jatiwaringin", "narogong"],
        "Cikarang": ["cikarang", "jababeka", "lippo cikarang", "ejip", "mm2100", "hyundai", "deltamas", "giic"],
        "Depok": ["depok", "margonda", "cinere", "beji", "pancoran mas", "sukmajaya", "cimanggis", "sawangan", "limo", "bojongsari", "cilodong", "tapos", "citayam", "kelapa dua depok"],
        "Bogor": ["bogor", "cibinong", "sentul", "ciawi", "cileungsi", "gunung putri", "parung", "dramaga", "citeureup", "tajur", "bogor kota", "bojonggede"],
        "Karawang": ["karawang", "kiic", "suryacipta", "klari", "cikampek", "telukjambe", "rondas"],
        "Serang": ["serang", "cilegon", "pandeglang", "lebak", "banten", "ciruas", "kragilan", "anyer", "merak"]
    };

    // Tambahkan kata kunci spesifik Bogor & wilayah lain (termasuk Pusat Perbelanjaan / Mall Retail)
    REGION_KEYWORDS["Bogor"].push("baranangsiang", "pajajaran", "tajur", "sentul", "ciawi", "gadog", "gunung putri", "citeureup", "dramaga", "bojonggede", "cibinong", "botani square", "cibinong city mall");
    REGION_KEYWORDS["Jakarta Utara"].push("kelapa gading", "boulevard kelapa gading", "boulevard barat", "boulevard timur", "mall of indonesia", "moi", "pik avenue", "pluit village");
    REGION_KEYWORDS["Bekasi"].push("cikarang barat", "cikarang timur", "cikarang selatan", "cikarang pusat", "cikarang utara", "summarecon mall bekasi", "smb", "grand metropolitan");
    REGION_KEYWORDS["Depok"].push("margo city", "margocity", "depok town square", "detos", "pesona square", "d'mall", "dmall");
    REGION_KEYWORDS["Tangerang"].push("supermal karawaci", "summarecon mall serpong", "sms", "living world", "tangcity", "aeon bsd", "bintaro xchange");
    REGION_KEYWORDS["Jakarta Selatan"].push("pondok indah mall", "pim", "kota kasablanka", "kokas", "pacific place", "senayan city", "plaza senayan", "gandaria city");
    REGION_KEYWORDS["Jakarta Barat"].push("central park", "neo soho", "taman anggrek", "puri indah mall", "lippo mall puri");

    // Generator Kode Unik Cukup Angka Saja (6 Digit Angka, misal: 849201)
    function generateUniqueCode() {
        return Math.floor(100000 + Math.random() * 900000).toString();
    }

    // Trip IDs must be unique even when thousands of SJ are created in the same
    // millisecond. A 4-character random suffix occasionally collided on large
    // batches, which silently dropped one SJ when the browser cache was merged.
    let importTripSequence = 0;
    function generateTripId() {
        importTripSequence = (importTripSequence + 1) % 1679616;
        const random = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
            ? crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()
            : Math.random().toString(36).substring(2, 10).toUpperCase();
        return `TRIP_${Date.now()}_${importTripSequence.toString(36).toUpperCase()}_${random}`;
    }

    // Deteksi Region berdasarkan Master Database & Pencocokan Alamat
    function detectRegion(address, clientName = '') {
        const addrLower = (address || '').toLowerCase();
        const clientLower = (clientName || '').toLowerCase();
        const combined = `${clientLower} ${addrLower}`;

        // 1. Cek dari master clients yang sudah terdaftar di window.allClients atau cachedAllClients
        const clientMasterList = (window.allClients && window.allClients.length > 0) ? window.allClients : (window.cachedAllClients || []);
        if (clientMasterList && clientMasterList.length > 0 && clientName) {
            const found = clientMasterList.find(c => {
                const cName = (c.name || '').toLowerCase();
                return cName && (cName === clientLower || cName.includes(clientLower) || clientLower.includes(cName));
            });
            if (found && found.region && found.region !== 'Auto-detected' && found.region !== 'General') {
                return found.region;
            }
        }

        // 2. Kumpulkan semua keyword dan urutkan berdasarkan prioritas:
        //    Keyword yang lebih panjang atau spesifik (>= 4 karakter & bukan kata generic mata angin) didahulukan!
        const genericWords = new Set(["pusat", "barat", "selatan", "timur", "utara", "kota", "kabupaten", "daerah"]);
        const prioritizedKeywords = [];

        for (const [region, keywords] of Object.entries(REGION_KEYWORDS)) {
            for (const kw of keywords) {
                const kwClean = kw.toLowerCase().trim();
                const isGeneric = genericWords.has(kwClean);
                prioritizedKeywords.push({
                    region,
                    keyword: kwClean,
                    score: (isGeneric ? 0 : 100) + kwClean.length
                });
            }
        }

        // Urutkan score tertinggi ke terendah
        prioritizedKeywords.sort((a, b) => b.score - a.score);

        // Cocokkan terhadap alamat
        for (const item of prioritizedKeywords) {
            const regex = new RegExp(`\\b${item.keyword}\\b`, 'i');
            if (regex.test(combined)) {
                return item.region;
            }
        }

        // 3. Fallback default
        if (combined.includes('jakarta')) return 'Jakarta Pusat';
        return 'Jakarta Pusat';
    }

    // Normalisasi Header Kolom Excel Lengkap (Mendukung Dokumen Fisik Surat Jalan & Format PoD)
    function normalizeHeaderKey(key) {
        const cleaned = String(key || '').toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();

        if (cleaned === 'admin' || (cleaned.includes('admin') && (cleaned.includes('sj') || cleaned.includes('surat jalan')))) return 'adminSJ';

        // 1. No Surat Jalan / No Faktur
        if (cleaned.includes('no sj') || cleaned.includes('nomor sj') || cleaned.includes('surat jalan') || cleaned.includes('no invoice') || cleaned.includes('nosj') || cleaned.includes('no faktur') || cleaned.includes('faktur')) return 'sjNumber';

        // 2. Tanggal
        if (cleaned.includes('tanggal') || cleaned.includes('tgl') || cleaned.includes('date')) return 'dateStr';

        // 3. NAMA BARANG / ITEM / PRODUK (HARUS LEBIH DULU daripada customer agar 'nama barang' tidak pernah masuk ke customer!)
        if (cleaned.includes('nama barang') || cleaned.includes('uraian barang') || cleaned.includes('nama produk') || cleaned.includes('nama item') || cleaned.includes('deskripsi barang') || cleaned.includes('deskripsi') || cleaned.includes('uraian') || cleaned.includes('barang') || cleaned.includes('item') || cleaned.includes('produk') || cleaned.includes('pekerjaan')) return 'itemsSummary';

        // Store is the delivery destination, separate from the billing customer.
        if (['store', 'nama store', 'store tujuan', 'nama toko', 'toko tujuan'].includes(cleaned)) return 'storeDestination';

        // 4. Admin penanggung jawab Surat Jalan.
        if (cleaned === 'admin' || (cleaned.includes('admin') && (cleaned.includes('sj') || cleaned.includes('surat jalan')))) return 'adminSJ';

        // 4. CUSTOMER / KLIEN (Hanya dicocokkan jika ada kata customer, klien, client, toko, pemesan, penerima, kepada, pemberi kerja, atau 'nama customer')
        if (cleaned.includes('customer') || cleaned.includes('klien') || cleaned.includes('client') || cleaned.includes('nama customer') || cleaned.includes('nama klien') || cleaned.includes('nama toko') || cleaned.includes('penerima') || cleaned.includes('kepada') || cleaned.includes('toko') || cleaned.includes('perusahaan') || cleaned.includes('pemesan') || cleaned.includes('pemberi kerja') || cleaned === 'nama' || cleaned === 'cust') return 'clientName';

        // 5. Ukuran & Dimensi
        if (cleaned.includes('ukuran') || cleaned.includes('size') || cleaned.includes('dimensi') || cleaned.includes('panjang') || cleaned.includes('lebar')) return 'ukuran';

        // 6. Qty / Jumlah / Koli
        if (cleaned.includes('qty') || cleaned.includes('quantity') || cleaned.includes('jumlah') || cleaned.includes('banyaknya') || cleaned.includes('koli') || cleaned.includes('pcs') || cleaned.includes('vol')) return 'qty';

        // 7. Satuan
        if (cleaned.includes('satuan') || cleaned.includes('unit') || cleaned.includes('uom')) return 'satuan';

        // 8. Finishing
        if (cleaned.includes('finishing') || cleaned.includes('finisihing') || cleaned.includes('proses')) return 'finishing';

        // 9. Mesin
        if (cleaned.includes('mesin') || cleaned.includes('machine')) return 'machine';

        // 10. Alamat Pengiriman
        if (cleaned.includes('alamat') || cleaned.includes('address') || cleaned.includes('tujuan') || cleaned.includes('lokasi') || cleaned.includes('alamat kirim')) return 'address';

        // 11. Region / Wilayah
        if (cleaned.includes('region') || cleaned.includes('wilayah') || cleaned.includes('area') || cleaned.includes('kota')) return 'region';

        // 12. PIC / No Telp
        if (cleaned.includes('pic') || cleaned.includes('kontak') || cleaned.includes('up') || cleaned.includes('telp') || cleaned.includes('telepon') || cleaned.includes('hp') || cleaned.includes('phone')) return 'picPhone';

        // 13. Lokasi Cabang Cetak
        if (cleaned.includes('cabang') || cleaned.includes('print di') || cleaned.includes('print') || cleaned.includes('cetak') || cleaned.includes('branch')) return 'originBranch';

        // 14. Deadline
        if (cleaned.includes('deadline') || cleaned.includes('dateline') || cleaned.includes('target') || cleaned.includes('tempo')) return 'deadline';

        // 15. SPK / PO
        if (cleaned.includes('spk') || cleaned.includes('no spk') || cleaned.includes('po') || cleaned.includes('no po') || cleaned.includes('order')) return 'spkNumber';

        // 16. Catatan
        if (cleaned.includes('catatan') || cleaned.includes('keterangan') || cleaned.includes('note')) return 'catatan';

        return cleaned;
    }

    let parsedPreviewList = [];
    let currentImportFileName = '';

    function isWellenSuratJalanLayout(rows2D) {
        if (!rows2D || rows2D.length === 0) return false;
        // A list of deliveries contains SJ numbers too. Prefer its column headers
        // before detecting the free-form printed layout from document text.
        const hasTableHeader = rows2D.slice(0, 15).some(row => {
            const columns = row.map(cell => normalizeHeaderKey(String(cell || '').trim()));
            return (columns.includes('clientName') || columns.includes('storeDestination')) && columns.includes('sjNumber') &&
                (columns.includes('itemsSummary') || columns.includes('address'));
        });
        if (hasTableHeader) return false;
        let foundSJHeader = false;
        let foundKepadaYth = false;
        for (let r = 0; r < Math.min(rows2D.length, 15); r++) {
            const rowStr = rows2D[r].map(c => String(c || '').trim()).join(' ');
            if (/SURAT\s*JALAN/i.test(rowStr) || /SJ[-_0-9A-Za-z]{4,}/i.test(rowStr)) {
                foundSJHeader = true;
            }
            if (/Kepada\s*Yth/i.test(rowStr)) {
                foundKepadaYth = true;
            }
        }
        return foundSJHeader || foundKepadaYth;
    }

    function parseWellenSuratJalanSheet(rows2D, sheetName = '', fileName = '', adminSJLookup = null) {
        let sjNumber = '';
        let customer = '';
        let customerRowIdx = -1;
        let customerColIdx = -1;
        let storeDestination = '';
        let customerAddress = '';
        let dateStr = '';
        let inputSJDate = '';
        let dibuatOleh = '';
        let invNumber = '';
        let docFileName = '';
        let poNumber = '';
        let totalQty = '';
        const items = [];

        let isItemSection = false;
        let itemColNama = -1;
        let itemColUkuran = -1;
        let itemColQty = -1;

        for (let r = 0; r < rows2D.length; r++) {
            const row = rows2D[r];
            const fullRowText = row.join(' ');

            // 1. Detect SJ Number
            for (let c = 0; c < row.length; c++) {
                const cell = String(row[c] || '');
                if (!cell) continue;
                const sjMatch = cell.match(/SJ[-_0-9A-Za-z/]+/i);
                if (sjMatch && (cell.toUpperCase().includes('SURAT JALAN') || sjMatch[0].length >= 8)) {
                    if (!sjNumber) sjNumber = sjMatch[0].trim();
                }
                if (!sjNumber && /SJ\s*[-:\.]\s*([0-9A-Za-z\-_]+)/i.test(cell)) {
                    sjNumber = cell.match(/SJ\s*[-:\.]\s*([0-9A-Za-z\-_]+)/i)[1];
                }
            }

            // 2. Detect "Kepada Yth" and Customer Name (+ address on the next row)
            if (/Kepada\s*Yth/i.test(fullRowText)) {
                for (let nextR = r; nextR <= Math.min(r + 3, rows2D.length - 1); nextR++) {
                    const nextRow = rows2D[nextR];
                    for (let c = 0; c < nextRow.length; c++) {
                        const cell = String(nextRow[c] || '').trim();
                        if (cell && !/Kepada\s*Yth/i.test(cell) && cell.length > 2) {
                            if (/PT|CV|TOKO|STORE|WARUNG|AGEN|IBU|BAPAK/i.test(cell) || (nextR > r && !customer)) {
                                if (!customer) {
                                    customer = cell;
                                    customerRowIdx = nextR;
                                    customerColIdx = c;
                                }
                            }
                        }
                    }
                }
                if (customerRowIdx >= 0 && customerRowIdx + 1 < rows2D.length && !customerAddress) {
                    const addrRow = rows2D[customerRowIdx + 1];
                    const candidates = [];
                    for (let c = 0; c < addrRow.length; c++) {
                        const cell = String(addrRow[c] || '').trim();
                        if (!cell || cell.length < 10) continue;
                        if (/pasar\s*minggu|duren\s*tiga|wellen/i.test(cell)) continue;
                        candidates.push({ c, cell, dist: Math.abs(c - customerColIdx) });
                    }
                    candidates.sort((a, b) => a.dist - b.dist);
                    if (candidates[0]) customerAddress = candidates[0].cell;
                }
            }

            // 3. Detect Store Destination
            for (let c = 0; c < row.length; c++) {
                const cell = String(row[c] || '').trim();
                if (!cell) continue;
                if (/STORE\s+[A-Z0-9\s]+/i.test(cell) || (/TOKO|CABANG|MALL|GRAND|INDAH/i.test(cell) && cell.length > 8 && !cell.includes('Wellen') && !cell.includes('Pasar Minggu'))) {
                    if (!storeDestination || (/^STORE\b/i.test(cell) && !/^STORE\b/i.test(storeDestination))) storeDestination = cell;
                }
            }

            // 4. Detect Table Header: No., Nama Barang, Ukuran, Qty
            const lowerRow = row.map(x => String(x || '').toLowerCase().trim());
            const namaIdx = lowerRow.findIndex(x => x.includes('nama barang') || x.includes('nama produk') || x.includes('item'));
            const qtyIdx = lowerRow.findIndex(x => x === 'qty' || x.includes('qty') || x.includes('jumlah'));
            const ukuranIdx = lowerRow.findIndex(x => x === 'ukuran' || x.includes('dimensi') || x.includes('size'));

            if (namaIdx !== -1 && (qtyIdx !== -1 || ukuranIdx !== -1)) {
                isItemSection = true;
                itemColNama = namaIdx;
                itemColUkuran = ukuranIdx;
                itemColQty = qtyIdx;
                continue;
            }

            if (isItemSection) {
                if (lowerRow.some(x => x.includes('total') || x.includes('tgl') || x.includes('dibuat oleh'))) {
                    const totalCellIdx = lowerRow.findIndex(x => x.includes('total'));
                    if (totalCellIdx !== -1) {
                        for (let c = totalCellIdx + 1; c < row.length; c++) {
                            const val = String(row[c] || '').trim();
                            if (val && !val.toLowerCase().includes('total')) {
                                totalQty = val;
                                break;
                            }
                        }
                    }
                    isItemSection = false;
                } else {
                    const namaVal = itemColNama >= 0 ? String(row[itemColNama] || '').trim() : '';
                    const ukVal = itemColUkuran >= 0 ? String(row[itemColUkuran] || '').trim() : '';
                    const qVal = itemColQty >= 0 ? String(row[itemColQty] || '').trim() : '';

                    if (namaVal && namaVal.length > 2 && !namaVal.toLowerCase().includes('total')) {
                        items.push({
                            no: items.length + 1,
                            nama: namaVal,
                            ukuran: ukVal || '-',
                            qty: qVal || '1.0'
                        });
                    }
                }
            }

            // 5. Detect Date & Input SJ Date
            if (/Tgl\s*[,:]/i.test(fullRowText) || /Tanggal/i.test(fullRowText) || /Tgl\b/i.test(fullRowText)) {
                for (let c = 0; c < row.length; c++) {
                    const cell = String(row[c] || '').trim();
                    if (!cell || cell.includes('___')) continue;
                    const cellMatch = cell.match(/(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)/i)
                        || cell.match(/(\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)/)
                        || cell.match(/(\d{1,2}[-/]\d{1,2}[-/]\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)/);
                    if (cellMatch && !cell.toUpperCase().includes('DITERIMA')) {
                        if (!inputSJDate || cellMatch[1].length > inputSJDate.length) {
                            inputSJDate = cellMatch[1].trim();
                        }
                    }
                }

                const cleanRowText = fullRowText.replace(/DITERIMA\s+TGL[^,]*/i, '');
                const dtMatch = cleanRowText.match(/(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)/i)
                    || cleanRowText.match(/(\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)/)
                    || cleanRowText.match(/(\d{1,2}[-/]\d{1,2}[-/]\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)/);
                if (dtMatch && (!inputSJDate || dtMatch[1].length > inputSJDate.length)) {
                    inputSJDate = dtMatch[1].trim();
                }

                const dateMatch = cleanRowText.match(/(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i) || cleanRowText.match(/(\d{4}[-/]\d{1,2}[-/]\d{1,2})/);
                if (dateMatch) {
                    dateStr = dateMatch[1].trim();
                }
            }

            // 6. Detect Inv / WPP, Nama File, PO in footer
            if (!invNumber) {
                const wppMatch = fullRowText.match(/\b(WPP\s*[-_0-9]+)\b/i);
                if (wppMatch) invNumber = wppMatch[1].replace(/\s+/g, ' ').trim();
            }
            if (!invNumber && /\b(?:inv|invoice)\b/i.test(fullRowText)) {
                const nonEmpty = row.map(x => String(x || '').trim()).filter(Boolean);
                const idx = nonEmpty.findIndex(x => /^(?:inv|invoice)\b/i.test(x));
                if (idx >= 0) {
                    const val = nonEmpty.slice(idx + 1).find(x => !/^[:：\-]+$/.test(x));
                    if (val) invNumber = val;
                }
            }
            if (!docFileName && /nama\s*file/i.test(fullRowText)) {
                const nonEmpty = row.map(x => String(x || '').trim()).filter(Boolean);
                const idx = nonEmpty.findIndex(x => /nama\s*file/i.test(x));
                if (idx >= 0) {
                    const val = nonEmpty.slice(idx + 1).find(x => !/^[:：\-]+$/.test(x));
                    if (val) docFileName = val;
                }
            }
            if (!poNumber && /\bPO\b/.test(fullRowText)) {
                const nonEmpty = row.map(x => String(x || '').trim()).filter(Boolean);
                const idx = nonEmpty.findIndex(x => /^PO\b/i.test(x));
                if (idx >= 0) {
                    const val = nonEmpty.slice(idx + 1).find(x => !/^[:：\-_(\)]+$/.test(x));
                    if (val) poNumber = val;
                }
            }

            // 7. Detect Dibuat Oleh
            if (fullRowText.toUpperCase().includes('NINING') || fullRowText.toUpperCase().includes('DIBUAT OLEH')) {
                for (let c = 0; c < row.length; c++) {
                    const cell = String(row[c] || '').trim();
                    if (cell && /^[A-Z\s]{4,30}$/.test(cell) && !cell.includes('DIBUAT') && !cell.includes('DIKIRIM') && !cell.includes('DITERIMA') && !cell.includes('NAMA')) {
                        dibuatOleh = cell;
                    }
                }
            }
        }

        let dateFolder = new Date().toISOString().slice(0, 10);
        if (dateStr) {
            try {
                const months = { jan:1, feb:2, mar:3, apr:4, mei:5, may:5, jun:6, jul:7, agu:8, aug:8, sep:9, okt:10, oct:10, nov:11, des:12, dec:12 };
                const m = dateStr.match(/(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/i);
                if (m) {
                    const d = m[1].padStart(2, '0');
                    const mon = months[m[2].toLowerCase().substring(0, 3)] || 1;
                    const y = m[3];
                    dateFolder = `${y}-${String(mon).padStart(2, '0')}-${d}`;
                }
            } catch(e) {}
        }

        const clientNameFinal = customer || 'Customer / Klien';
        const addressFinal = storeDestination || customerAddress || '';
        const wppKeyNorm = (invNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const wppKeyFinal = wppKeyNorm.startsWith('WPP') && wppKeyNorm.length >= 6 ? wppKeyNorm : '';
        const reg = detectRegion(addressFinal, clientNameFinal);
        const itemQuantities = items.map(it => parseFloat(it.qty));
        const itemQuantityTotal = itemQuantities.length && itemQuantities.every(Number.isFinite)
            ? itemQuantities.reduce((sum, qty) => sum + qty, 0) : null;
        const sourceQuantityTotal = totalQty === '' ? null : parseFloat(totalQty);
        const quantityWarning = Number.isFinite(sourceQuantityTotal) && itemQuantityTotal !== null && Math.abs(sourceQuantityTotal - itemQuantityTotal) > 0.000001
            ? `TOTAL dokumen ${sourceQuantityTotal}, tetapi jumlah Qty barang ${itemQuantityTotal}. Periksa file sumber.` : '';
        const totalQtyNum = totalQty || (items.length > 0 ? items.reduce((s, it) => s + (parseFloat(it.qty) || 1), 0) + ' Pcs' : '1 Pcs');
        const itemsSummary = items.length > 0 ? `${items.length} Item Cetakan (${totalQtyNum})` : 'Barang Cetakan';

        const adminKey = customer.toLowerCase().replace(/[^a-z0-9]/g, '');
        const adminSJ = adminSJLookup && typeof adminSJLookup.get === 'function' ? (adminSJLookup.get(adminKey) || '') : '';

        return {
            sjNumber: sjNumber || `SJ/${dateFolder.replace(/-/g, '')}/${Math.floor(1000 + Math.random()*9000)}`,
            shortCode: generateUniqueCode(),
            clientName: clientNameFinal,
            customer: clientNameFinal,
            address: addressFinal,
            storeDestination: storeDestination || '',
            region: reg,
            originBranch: reg === 'Tangerang' ? 'cikokol' : 'pusat',
            namaBarang: items[0]?.nama || 'Barang Cetakan',
            ukuran: items[0]?.ukuran || '-',
            qty: String(totalQtyNum).includes('Pcs') ? totalQtyNum : `${totalQtyNum} Pcs`,
            itemsSummary: itemsSummary,
            items: items.length > 0 ? items : [{ nama: 'Barang Cetakan', qty: '1 Pcs' }],
            invoice: invNumber || '',
            wppKey: wppKeyFinal,
            spkNumber: invNumber || '',
            fileName: docFileName || '',
            poNumber: poNumber || '',
            sourceQuantityTotal: Number.isFinite(sourceQuantityTotal) ? sourceQuantityTotal : null,
            itemQuantityTotal,
            quantityWarning,
            dateFolder: dateFolder,
            sourceDocumentDate: normalizeSJDocumentDate(dateStr || inputSJDate),
            sourceDocumentDateTime: inputSJDate || dateStr || '',
            inputSJDate: inputSJDate || dateStr || '',
            dibuatOleh: dibuatOleh || '',
            adminSJ,
            readyStatus: 'ready'
        };
    }

    function getAdminSJForCustomer(customerName, lookup) {
        const key = String(customerName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        return lookup && typeof lookup.get === 'function' ? (lookup.get(key) || '') : '';
    }

    function normalizeSJDocumentDate(value) {
        const raw=String(value || '').trim();
        const months={jan:1,feb:2,mar:3,apr:4,mei:5,may:5,jun:6,jul:7,agu:8,aug:8,sep:9,okt:10,oct:10,nov:11,des:12,dec:12};
        let y,m,d,match;
        if((match=raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:\D|$)/))) [,y,m,d]=match;
        else if((match=raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\D|$)/))) [,d,m,y]=match;
        else if((match=raw.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})(?:\D|$)/))) {d=match[1];m=months[match[2].slice(0,3).toLowerCase()];y=match[3];}
        else if(/^\d{5}(?:\.\d+)?$/.test(raw)) {
            const date=new Date(Date.UTC(1899,11,30)+Math.floor(Number(raw))*86400000);
            y=date.getUTCFullYear();m=date.getUTCMonth()+1;d=date.getUTCDate();
        } else return '';
        const date=new Date(Date.UTC(Number(y),Number(m)-1,Number(d)));
        if(date.getUTCFullYear()!==Number(y)||date.getUTCMonth()+1!==Number(m)||date.getUTCDate()!==Number(d)) return '';
        return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    }
    function extractDocumentDate(text) {
        const match=String(text || '').match(/\b(?:TGL\.?|TANGGAL)\s*[:,-]?\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4}|\d{1,2}\s+[A-Za-z]+\s+\d{4})/i);
        return match?normalizeSJDocumentDate(match[1]):'';
    }
    function extractDocumentDateTime(text) {
        const cleaned = String(text || '').replace(/DITERIMA\s+TGL[^,]*/i, '');
        const match = cleaned.match(/\b(?:TGL\.?|TANGGAL)\s*[:,-]?\s*(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?|\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?|\d{1,2}[-/]\d{1,2}[-/]\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)/i);
        return match ? match[1].trim() : '';
    }

    // Baca dan parse file Excel (Mendukung format standar SJ dan Format SPK Wellen Print Gambar 1)
    // Admin lookup is fetched once per upload batch. Fetching the full customer
    // master for every file was the main reason 100-file imports froze Windows PCs.
    async function parseExcelFile(file, adminSJLookupOverride) {
        if (!file) throw new Error("File tidak ditemukan.");
        if (typeof XLSX === 'undefined') throw new Error("Pustaka SheetJS (XLSX) belum dimuat.");

        currentImportFileName = file.name || 'Import_Surat_Jalan.xlsx';

        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = async function(e) {
                try {
                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const adminSJLookup = adminSJLookupOverride !== undefined
                        ? adminSJLookupOverride
                        : (typeof window.getCustomerAdminSJLookup === 'function'
                            ? await window.getCustomerAdminSJLookup()
                            : null);

                    // A. Periksa apakah ada sheet yang menggunakan Format Layout Resmi Surat Jalan Wellen
                    const wellenSjRows = [];
                    for (const sName of workbook.SheetNames) {
                        const sObj = workbook.Sheets[sName];
                        if (!sObj) continue;
                        const s2D = XLSX.utils.sheet_to_json(sObj, { header: 1, defval: '' });
                        if (isWellenSuratJalanLayout(s2D)) {
                            const parsed = parseWellenSuratJalanSheet(s2D, sName, currentImportFileName, adminSJLookup);
                            parsed.rowIndex = wellenSjRows.length + 1;
                            wellenSjRows.push(parsed);
                        }
                    }

                    if (wellenSjRows.length > 0) {
                        parsedPreviewList = wellenSjRows;
                        return resolve(wellenSjRows);
                    }

                    // B. Jika bukan format Surat Jalan Wellen tunggal, gunakan parser tabel SPK standar
                    const sheetName = workbook.SheetNames[0];
                    const sheet = workbook.Sheets[sheetName];

                    // 1. Baca sebagai 2D Array untuk mendeteksi header dinamis dan teks pemberi kerja di atas tabel
                    const rows2D = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
                    if (!rows2D || rows2D.length === 0) {
                        return reject(new Error("File Excel kosong atau tidak dapat dibaca!"));
                    }

                    // Cari teks "Nama Pemberi Kerja" di 12 baris pertama (jika format Wellen SPK)
                    let detectedClientName = '';
                    let headerRowIndex = -1;

                    for (let r = 0; r < Math.min(rows2D.length, 12); r++) {
                        const rowStr = rows2D[r].map(c => String(c || '').trim()).join(' ');
                        const matchClient = rowStr.match(/nama pemberi kerja\s*[:\-]?\s*([a-zA-Z0-9\s_\-\.]+)/i);
                        if (matchClient && matchClient[1]) {
                            detectedClientName = matchClient[1].trim();
                        }

                        // Cek apakah baris ini adalah header kolom (mengandung Mesin, Nama Barang, Ukuran, Qty, Customer, dll)
                        const lowerCells = rows2D[r].map(c => String(c || '').toLowerCase().trim());
                        const hasMesin = lowerCells.some(c => c.includes('mesin') || c === 'n' || c === 'no');
                        const hasBarang = lowerCells.some(c => c.includes('nama barang') || c.includes('barang') || c.includes('produk') || c.includes('item'));
                        const hasQty = lowerCells.some(c => c.includes('qty') || c.includes('jumlah'));
                        const hasSJ = lowerCells.some(c => c.includes('surat jalan') || c.includes('no sj') || c.includes('customer') || c.includes('klien'));

                        if ((hasBarang && (hasMesin || hasQty)) || hasSJ) {
                            headerRowIndex = r;
                            break;
                        }
                    }

                    // Jika tidak ditemukan baris header spesifik, gunakan baris 0
                    if (headerRowIndex === -1) headerRowIndex = 0;

                    const headerCells = rows2D[headerRowIndex].map(c => String(c || '').trim());
                    const colMap = {};
                    headerCells.forEach((h, colIdx) => {
                        const norm = normalizeHeaderKey(h);
                        colMap[norm] = colIdx;
                    });

                    const normalizedRows = [];
                    const todayDate = new Date();
                    const defaultDateFolder = todayDate.toISOString().slice(0, 10);

                    // Cek apakah format file adalah template Wellen Gb 1 (kolom 1 Mesin, kolom 2 Barang)
                    const isWellenGb1 = (colMap['machine'] !== undefined && colMap['itemsSummary'] !== undefined) ||
                                        (headerCells[1] && headerCells[1].toLowerCase().includes('mesin'));

                    // Loop baris data setelah header
                    for (let r = headerRowIndex + 1; r < rows2D.length; r++) {
                        const rowData = rows2D[r];
                        if (!rowData || rowData.every(c => String(c || '').trim() === '')) continue;

                        const getVal = (normKey, fallbackColIdx = -1) => {
                            if (colMap[normKey] !== undefined && rowData[colMap[normKey]] !== undefined) {
                                return String(rowData[colMap[normKey]] || '').trim();
                            }
                            if (fallbackColIdx >= 0 && rowData[fallbackColIdx] !== undefined) {
                                return String(rowData[fallbackColIdx] || '').trim();
                            }
                            return '';
                        };

                        let mesinVal = getVal('machine');
                        let barangVal = getVal('itemsSummary');
                        let ukuranVal = getVal('ukuran');
                        let qtyVal = getVal('qty');
                        let finishingVal = getVal('finishing');

                        // Fallback indeks HANYA berlaku jika format tabel SPK Wellen Gb 1 (N, Mesin, Nama Barang, Ukuran, Qty, Finishing)
                        if (isWellenGb1) {
                            if (!mesinVal && rowData[1]) mesinVal = String(rowData[1]).trim();
                            if (!barangVal && rowData[2]) barangVal = String(rowData[2]).trim();
                            if (!ukuranVal && rowData[3]) ukuranVal = String(rowData[3]).trim();
                            if (!qtyVal && rowData[4]) qtyVal = String(rowData[4]).trim();
                            if (!finishingVal && rowData[5]) finishingVal = String(rowData[5]).trim();
                        }

                        if (!barangVal && !mesinVal && !rowData[0]) continue;

                        // 1. Ambil Customer / Klien (TIDAK AKAN TERTUKAR dengan nama barang)
                        let client = getVal('clientName');
                        if (!client && isWellenGb1) {
                            client = detectedClientName || 'WELLEN DM';
                        }
                        if (!client) {
                            client = 'Customer / Klien';
                        }

                        // 2. Gabungkan Nama Barang, Ukuran, dan Qty (Tanpa Finishing untuk Surat Jalan)
                        const qtyFormatted = qtyVal ? (qtyVal.toLowerCase().includes('pcs') || qtyVal.toLowerCase().includes('lembar') || qtyVal.toLowerCase().includes('set') ? qtyVal : `${qtyVal} Pcs`) : '1 Pcs';
                        
                        const descParts = [];
                        if (barangVal) descParts.push(barangVal);
                        if (ukuranVal && ukuranVal !== '-') descParts.push(`Size: ${ukuranVal}`);
                        descParts.push(`Qty: ${qtyFormatted}`);
                        const fullDescription = descParts.join(' | ');

                        const address = getVal('address') || '';
                        const storeDestination = getVal('storeDestination');
                        const reg = getVal('region') || detectRegion(address, client);
                        const adminSJ = getVal('adminSJ') || getAdminSJForCustomer(client, adminSJLookup);
                        const shortCode = generateUniqueCode();
                        const sjNumber = getVal('sjNumber') || `SJ/${todayDate.getFullYear()}/${String(todayDate.getMonth()+1).padStart(2,'0')}/${String(normalizedRows.length + 1).padStart(4, '0')}`;

                        // Default lokasi print: Cikokol jika Tangerang / mesin tertentu, selebihnya Pusat
                        const isCikokol = reg === 'Tangerang' || (mesinVal && (mesinVal.toUpperCase().includes('SWISSQ') || mesinVal.toUpperCase().includes('OUTDOOR')));

                        normalizedRows.push({
                            rowIndex: normalizedRows.length + 1,
                            sjNumber: sjNumber,
                            shortCode: shortCode,
                            clientName: client,
                            customer: client,
                            adminSJ,
                            address: address,
                            storeDestination: storeDestination,
                            region: reg,
                            namaBarang: barangVal || 'Barang Cetakan',
                            ukuran: ukuranVal || '-',
                            qty: qtyFormatted,
                            finishing: finishingVal || '-',
                            itemsSummary: fullDescription,
                            picPhone: getVal('picPhone') || '0812-9876-5432',
                            originBranch: isCikokol ? 'cikokol' : 'pusat',
                            deadline: getVal('deadline') || '17:00 WIB',
                            spkNumber: getVal('spkNumber') || `SPK-${mesinVal || 'WL'}-${normalizedRows.length + 1}`,
                            sourceDocumentDate: normalizeSJDocumentDate(getVal('dateStr')),
                            sourceDocumentDateTime: getVal('dateStr') || '',
                            inputSJDate: getVal('dateStr') || '',
                            dateFolder: defaultDateFolder,
                            machine: mesinVal || 'Digital Print'
                        });
                    }

                    if (normalizedRows.length === 0) {
                        return reject(new Error("Tidak ada baris barang/pekerjaan yang valid dalam file!"));
                    }

                    parsedPreviewList = normalizedRows;
                    resolve(normalizedRows);
                } catch (err) {
                    reject(err);
                }
            };
            reader.onerror = reject;
            reader.readAsArrayBuffer(file);
        });
    }

    /**
     * Ekstraksi word/document.xml dari file Word (.docx / PKZIP)
     * Menggunakan native Central Directory parser + browser standard DecompressionStream.
     * 100% Client-Side dan Offline di localhost tanpa ketergantungan library luar.
     */
    async function extractDocxXml(arrayBuffer) {
        const uint8 = new Uint8Array(arrayBuffer);
        const view = new DataView(uint8.buffer, uint8.byteOffset, uint8.byteLength);

        // Helper dekompresi deflate raw dengan DecompressionStream
        async function decompressDeflate(compressedData) {
            if (typeof DecompressionStream !== 'undefined') {
                const ds = new DecompressionStream('deflate-raw');
                const writer = ds.writable.getWriter();
                writer.write(compressedData);
                writer.close();
                const reader = ds.readable.getReader();
                const chunks = [];
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    chunks.push(value);
                }
                const totalLen = chunks.reduce((a, c) => a + c.length, 0);
                const merged = new Uint8Array(totalLen);
                let p = 0;
                for (const c of chunks) {
                    merged.set(c, p);
                    p += c.length;
                }
                return new TextDecoder('utf-8').decode(merged);
            }
            throw new Error("Browser Anda belum mendukung DecompressionStream untuk membaca file Word (.docx).");
        }

        // 1. Cari End of Central Directory (EOCD signature: 0x06054b50)
        let eocdOffset = -1;
        for (let i = uint8.length - 22; i >= Math.max(0, uint8.length - 65557); i--) {
            if (view.getUint32(i, true) === 0x06054b50) {
                eocdOffset = i;
                break;
            }
        }

        if (eocdOffset !== -1) {
            const cdStart = view.getUint32(eocdOffset + 16, true);
            const cdSize = view.getUint32(eocdOffset + 12, true);
            let offset = cdStart;
            const cdEnd = cdStart + cdSize;

            while (offset + 46 <= cdEnd) {
                if (view.getUint32(offset, true) !== 0x02014b50) break;

                const method = view.getUint16(offset + 10, true);
                const compSize = view.getUint32(offset + 20, true);
                const nameLen = view.getUint16(offset + 28, true);
                const extraLen = view.getUint16(offset + 30, true);
                const commentLen = view.getUint16(offset + 32, true);
                const localOffset = view.getUint32(offset + 42, true);

                const nameBytes = uint8.subarray(offset + 46, offset + 46 + nameLen);
                const filename = new TextDecoder('utf-8').decode(nameBytes);

                if (filename === 'word/document.xml') {
                    const localNameLen = view.getUint16(localOffset + 26, true);
                    const localExtraLen = view.getUint16(localOffset + 28, true);
                    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
                    const compressedData = uint8.subarray(dataStart, dataStart + compSize);

                    if (method === 0) {
                        return new TextDecoder('utf-8').decode(compressedData);
                    } else if (method === 8) {
                        return await decompressDeflate(compressedData);
                    } else {
                        throw new Error('Kompresi DOCX tidak didukung (method ' + method + ')');
                    }
                }
                offset += 46 + nameLen + extraLen + commentLen;
            }
        }

        // 2. Fallback scan Local File Headers (0x04034b50)
        let localOffset = 0;
        while (localOffset + 30 <= uint8.length) {
            const sig = view.getUint32(localOffset, true);
            if (sig !== 0x04034b50) break;

            const method = view.getUint16(localOffset + 8, true);
            const compSize = view.getUint32(localOffset + 18, true);
            const nameLen = view.getUint16(localOffset + 26, true);
            const extraLen = view.getUint16(localOffset + 28, true);

            const nameBytes = uint8.subarray(localOffset + 30, localOffset + 30 + nameLen);
            const filename = new TextDecoder('utf-8').decode(nameBytes);
            const dataStart = localOffset + 30 + nameLen + extraLen;

            if (filename === 'word/document.xml') {
                const compressedData = uint8.subarray(dataStart, dataStart + compSize);
                if (method === 0) {
                    return new TextDecoder('utf-8').decode(compressedData);
                } else if (method === 8) {
                    return await decompressDeflate(compressedData);
                }
            }
            if (compSize === 0) break;
            localOffset = dataStart + compSize;
        }

        throw new Error("Struktur file Word (.docx) tidak valid atau file rusak.");
    }

    /**
     * Parse File Surat Jalan Microsoft Word (.docx)
     * Mengidentifikasi struktur Surat Jalan Wellen Print:
     * - Header: No SJ (misal: SJ-1126-00248), Customer (PT ASPIRASI HIDUP INDONESIA TBK), Alamat Tujuan (AZKO MARGO CITY MALL DEPOK)
     * - Tabel: Kolom No, Nama Barang, Ukuran, Qty, dan baris TOTAL
     * - Footer: Tgl, Nama File, Inv (WPP 1126-300252), PO, Dibuat Oleh (DEWI)
     */
    async function parseWordFile(file) {
        if (!file) throw new Error("File Word tidak ditemukan.");
        currentImportFileName = file.name || 'Surat_Jalan.docx';

        const arrayBuffer = await file.arrayBuffer();
        const normalizedRows = [];
        const todayDate = new Date();
        const defaultDateFolder = todayDate.toISOString().slice(0, 10);

        function isReservedHeaderWord(str) {
            const s = (str || '').toLowerCase().replace(/\s+/g, ' ').trim();
            if (!s || (s.length < 2 && s !== 'n')) return true;
            if (/^(?:no\s*\.?|nomor|n|no\s*urut)$/i.test(s)) return true;
            if (/^(?:nama barang|barang|item|produk|deskripsi|uraian|nama item)$/i.test(s)) return true;
            if (/^(?:ukuran|dimensi|size)$/i.test(s)) return true;
            if (/^(?:qty|jumlah|banyak|koli|pcs|satuan|total|total qty|grand total)$/i.test(s)) return true;
            if (/^(?:surat jalan|sj|delivery order|do)$/i.test(s)) return true;
            if (/^(?:tgl\s*\.?|tanggal|inv\s*\.?|invoice|po\s*\.?|no\s*po)\s*[:\-]?$/i.test(s)) return true;
            if (/^(?:dibuat oleh|dikirim oleh|diterima oleh|pemberi kerja|mengetahui)\b/i.test(s)) return true;
            if (/^(?:telp\s*\.?|fax\s*\.?|phone|telepon)\b/i.test(s) || /^\d{3,4}\s*-\s*\d+$/.test(s) || s === '-') return true;
            if (/^kepada\s*(?:yth)?\s*[,:\-]*$/i.test(s)) return true;
            if (s.includes('pasar minggu') || s.includes('duren tiga') || s.includes('021-') || s.includes('021 -')) return true;
            if (s.includes('crystal reports') || s.includes('crystal decisions') || s.startsWith('tahoma;') || s.includes('powered by')) return true;
            return false;
        }

        function cleanRtfText(str) {
            if (!str) return "";
            let s = str.replace(/\\u(-?\d+)\??/g, (m, code) => {
                const c = parseInt(code, 10);
                return String.fromCharCode(c < 0 ? c + 65536 : c);
            });
            s = s.replace(/\\'([0-9a-fA-F]{2})/g, (m, hex) => {
                return String.fromCharCode(parseInt(hex, 16));
            });
            s = s.replace(/\\(?:par|line|cell|row)\b/gi, "\n");
            s = s.replace(/\\[a-zA-Z*]+-?\d*\s?/g, " ");
            s = s.replace(/\\[~_\-]/g, " ");
            s = s.replace(/[{}]/g, "");
            return s.replace(/[ \t]+/g, " ").trim();
        }

        function isItemsTable(tbl) {
            if (!tbl || tbl.length < 2) return false;
            let hasHeader = false;
            for (let r = 0; r < Math.min(tbl.length, 4); r++) {
                const rowStr = tbl[r].map(c => (c || '').toLowerCase().trim()).join(' ');
                const hasBarang = rowStr.includes('nama barang') || rowStr.includes('barang') || rowStr.includes('produk') || rowStr.includes('item') || rowStr.includes('deskripsi');
                const hasQtyOrUk = rowStr.includes('qty') || rowStr.includes('jumlah') || rowStr.includes('ukuran') || rowStr.includes('dimensi') || rowStr.includes('pcs');
                if (hasBarang && hasQtyOrUk) {
                    hasHeader = true;
                    break;
                }
            }
            const fullText = tbl.map(r => r.join(' ')).join(' ').toLowerCase();
            const isHeaderTable = fullText.includes('kepada yth') || fullText.includes('jalan raya pasar minggu') || fullText.includes('duren tiga');
            return hasHeader && !isHeaderTable;
        }

        function extractItemsFromTable(tbl) {
            const items = [];
            let detectedTotal = 0;
            if (!tbl || tbl.length < 2) return { items, detectedTotal };

            let headerIdx = -1;
            let colMap = { no: -1, barang: -1, ukuran: -1, qty: -1 };

            for (let r = 0; r < Math.min(tbl.length, 5); r++) {
                const lower = tbl[r].map(c => (c || '').toLowerCase().trim());
                const hasBarang = lower.some(c => c.includes('nama barang') || c.includes('barang') || c.includes('produk') || c.includes('item') || c.includes('deskripsi'));
                const hasQty = lower.some(c => c.includes('qty') || c.includes('jumlah') || c.includes('banyak') || c.includes('koli') || c.includes('pcs'));
                if (hasBarang || hasQty) {
                    headerIdx = r;
                    lower.forEach((c, idx) => {
                        if (c === 'no' || c === 'no.' || c.includes('nomor')) colMap.no = idx;
                        else if (c.includes('nama barang') || c.includes('barang') || c.includes('produk') || c.includes('item') || c.includes('deskripsi')) colMap.barang = idx;
                        else if (c.includes('ukuran') || c.includes('dimensi') || c.includes('size')) colMap.ukuran = idx;
                        else if (c.includes('qty') || c.includes('jumlah') || c.includes('banyak') || c.includes('koli') || c.includes('pcs')) colMap.qty = idx;
                    });
                    break;
                }
            }

            if (colMap.barang === -1) colMap.barang = 1;
            if (colMap.ukuran === -1) colMap.ukuran = 2;
            if (colMap.qty === -1) colMap.qty = tbl[0] && tbl[0].length >= 4 ? 3 : tbl[0].length - 1;

            const startRow = headerIdx >= 0 ? headerIdx + 1 : 0;
            for (let r = startRow; r < tbl.length; r++) {
                const row = tbl[r];
                if (!row || row.every(c => !c || !c.trim())) continue;

                const rowStr = row.join(' ').toLowerCase();
                if (rowStr.includes('total') || rowStr.includes('jumlah')) {
                    for (const c of row) {
                        const n = parseInt((c || '').replace(/[^0-9]/g, ''), 10);
                        if (!isNaN(n) && n > 0) detectedTotal = n;
                    }
                    continue;
                }

                const barang = (row[colMap.barang] || '').trim();
                const ukuran = (row[colMap.ukuran] || '-').trim();
                const qtyRaw = (row[colMap.qty] || '1').trim();

                if (isReservedHeaderWord(barang)) continue;
                if (!barang && !ukuran && (!qtyRaw || qtyRaw === '1')) continue;

                const qtyNum = parseInt(qtyRaw.replace(/[^0-9]/g, ''), 10) || 1;
                const qtyFormatted = qtyRaw.toLowerCase().includes('pcs') || qtyRaw.toLowerCase().includes('lembar') || qtyRaw.toLowerCase().includes('set') ? qtyRaw : `${qtyNum} Pcs`;

                items.push({
                    no: colMap.no >= 0 ? (row[colMap.no] || '').trim() : String(items.length + 1),
                    nama: barang || 'Item Cetakan',
                    ukuran: ukuran || '-',
                    qty: qtyFormatted,
                    qtyNum: qtyNum
                });
            }

            if (!detectedTotal) {
                detectedTotal = items.reduce((sum, it) => sum + (it.qtyNum || 1), 0);
            }

            return { items, detectedTotal };
        }

        function extractCustomerAndAddress(lines) {
            let clientName = '';
            let addressLines = [];

            // 1. Cari baris No. Surat Jalan (misal: "SJ - 1126 - 00248" atau "SJ-1126-00222")
            let sjIdx = -1;
            for (let i = 0; i < lines.length; i++) {
                if (/\b(?:SJ\s*[-_/\s]*\d{3,}[-_/\s]*\d+)\b/i.test(lines[i])) {
                    sjIdx = i;
                    break;
                }
            }

            if (sjIdx !== -1) {
                let cur = sjIdx + 1;
                while (cur < lines.length && (!lines[cur] || isReservedHeaderWord(lines[cur]))) {
                    cur++;
                }
                if (cur < lines.length && !isReservedHeaderWord(lines[cur])) {
                    clientName = lines[cur];
                    for (let j = cur + 1; j < Math.min(cur + 8, lines.length); j++) {
                        const al = lines[j];
                        if (isReservedHeaderWord(al)) break;
                        if (/^(?:nama barang|no\b|ukuran|qty|total|tgl)/i.test(al)) break;
                        addressLines.push(al);
                    }
                }
            }

            // 2. Jika belum ketemu dari SJ, cari dari pola "Kepada Yth"
            if (!clientName) {
                for (let i = 0; i < lines.length; i++) {
                    const line = lines[i];
                    if (/kepada\s*(?:yth)?/i.test(line)) {
                        const inline = line.replace(/^.*?kepada\s*(?:yth)?\s*[:\-,]?\s*/i, '').trim();
                        let startIdx = i + 1;
                        if (inline.length > 2 && !isReservedHeaderWord(inline)) {
                            clientName = inline;
                        } else {
                            while (startIdx < lines.length && (!lines[startIdx] || isReservedHeaderWord(lines[startIdx]))) {
                                startIdx++;
                            }
                            if (startIdx < lines.length && !isReservedHeaderWord(lines[startIdx])) {
                                clientName = lines[startIdx];
                                startIdx++;
                            }
                        }
                        for (let j = startIdx; j < Math.min(startIdx + 8, lines.length); j++) {
                            const al = lines[j];
                            if (isReservedHeaderWord(al)) break;
                            if (/^(?:nama barang|no\b|ukuran|qty|total|tgl)/i.test(al)) break;
                            addressLines.push(al);
                        }
                        break;
                    }
                }
            }

            // 3. Fallback: baris dengan nama PT/CV/PAK/IBU/BAPAK/(...)
            if (!clientName) {
                for (let i = 0; i < lines.length; i++) {
                    const l = lines[i];
                    if (isReservedHeaderWord(l)) continue;
                    if (/\b(?:PT|CV|UD|TBK)\b/i.test(l) || /^(?:PAK|IBU|BAPAK)\b/i.test(l) || /\([^)]+\)/.test(l)) {
                        clientName = l;
                        for (let j = i + 1; j < Math.min(i + 8, lines.length); j++) {
                            const al = lines[j];
                            if (isReservedHeaderWord(al)) break;
                            if (/^(?:nama barang|no\b|ukuran|qty|total|tgl)/i.test(al)) break;
                            addressLines.push(al);
                        }
                        break;
                    }
                }
            }

            const address = addressLines.join(', ').replace(/\s+,/g, ',').replace(/\s+/g, ' ').trim();
            return { clientName, address };
        }

        // 0. Deteksi apakah file berformat RTF (Rich Text Format - format ekspor Crystal Reports / .doc)
        const headerBytes = new Uint8Array(arrayBuffer.slice(0, 500));
        let headerSnippet = '';
        try {
            headerSnippet = new TextDecoder('utf-8').decode(headerBytes);
        } catch(e) {
            headerSnippet = '';
        }
        const isRtf = headerSnippet.includes('{\\rtf') || headerSnippet.startsWith('{\\rtf');

        if (isRtf) {
            try {
                let fullRtf = '';
                try {
                    fullRtf = new TextDecoder('utf-8').decode(new Uint8Array(arrayBuffer));
                } catch(e) {
                    fullRtf = new TextDecoder('windows-1252').decode(new Uint8Array(arrayBuffer));
                }

                let docTitle = "";
                const titleM = fullRtf.match(/\\title\s+([^}]+)/i);
                if (titleM) docTitle = titleM[1].trim();

                let cleanText = fullRtf.replace(/\{\\\*(?:fonttbl|colortbl|stylesheet|info|generator|latentstyles)[^}]*\}/gi, "");
                cleanText = cleanText.replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|generator|latentstyles)[^}]*\}/gi, "");
                cleanText = cleanText.replace(/\{\\pict[\s\S]*?\}/gi, "");
                cleanText = cleanRtfText(cleanText);

                const lines = cleanText.split("\n")
                    .map(l => l.replace(/\s+/g, " ").trim())
                    .filter(l => l && !l.startsWith("shapeType") && !l.startsWith("txflTextFlow"));

                let sjNumber = "";
                let clientName = "";
                let address = "";
                let invNumber = "";
                let poNumber = "";
                let picName = "";
                let dateStr = "";
                let totalQty = 0;
                const items = [];
                const itemMap = new Map();

                const wppM = cleanText.match(/\b(WPP\s*[-_0-9]+)\b/i);
                if (wppM) invNumber = wppM[1].replace(/\s+/g, ' ');

                const smartCustomer = extractCustomerAndAddress(lines);
                if (smartCustomer.clientName) clientName = smartCustomer.clientName;
                if (smartCustomer.address) address = smartCustomer.address;

                for (let i = 0; i < lines.length; i++) {
                    const line = lines[i];

                    if (!sjNumber) {
                        const sjM = line.match(/\b(SJ\s*[-_/\s]*\d{3,}[-_/\s]*\d+)\b/i) || line.match(/\b(SJ[-_/\s0-9A-Za-z]+)\b/i);
                        if (sjM && sjM[1].length >= 5) {
                            sjNumber = sjM[1].replace(/\s+/g, '');
                            if (!sjNumber.startsWith('SJ-') && sjNumber.startsWith('SJ')) {
                                sjNumber = sjNumber.replace(/^SJ/, 'SJ-');
                            }
                        }
                    }

                    if (!clientName && /\b(?:PT|CV|UD|TBK)\b/i.test(line) && !isReservedHeaderWord(line)) {
                        clientName = line;
                        if (lines[i + 1] && !isReservedHeaderWord(lines[i + 1])) {
                            address = lines[i + 1];
                        }
                    }

                    if (!clientName && /kepada\s*(?:yth)?/i.test(line)) {
                        const inline = line.replace(/^.*?kepada\s*(?:yth)?\s*[:\-]?\s*/i, '').trim();
                        if (inline && !isReservedHeaderWord(inline)) {
                            clientName = inline;
                            if (lines[i + 1] && !isReservedHeaderWord(lines[i + 1])) address = lines[i + 1];
                        }
                    }

                    if (line.toLowerCase() === 'total' || line.toLowerCase().startsWith('total')) {
                        const numM = (lines[i + 1] || '').match(/(\d+)/);
                        if (numM) totalQty = parseInt(numM[1], 10);
                    }

                    if (line.toLowerCase() === 'dibuat oleh') {
                        if (lines[i + 2] && !lines[i + 2].includes('(') && lines[i + 2].length < 30) {
                            picName = lines[i + 2];
                        }
                    }

                    if (line.toLowerCase() === 'tgl') {
                        if (lines[i + 1] && /\d{1,2}\s+[A-Za-z]{3}\s+\d{4}/.test(lines[i + 1])) {
                            dateStr = lines[i + 1];
                        }
                    }

                    // Deteksi item: Baris nomor (1..99) diawali nama barang, diikuti ukuran, lalu qty (~1~)
                    const numMatch = line.match(/^(\d{1,3})$/);
                    if (numMatch && i > 0 && i + 2 < lines.length) {
                        const noVal = parseInt(numMatch[1], 10);
                        const namaBarangCandidate = lines[i - 1];
                        const ukuranCandidate = lines[i + 1];
                        const qtyCandidate = lines[i + 2];

                        const isUkuran = /[\d.,]+\s*[xX*]\s*[\d.,]+/.test(ukuranCandidate) || ukuranCandidate === "-";
                        const qtyMatch = qtyCandidate.match(/~?\s*(\d+)\s*~?/);

                        if (isUkuran && qtyMatch && !isReservedHeaderWord(namaBarangCandidate)) {
                            const qtyVal = parseInt(qtyMatch[1], 10);
                            const itemKey = `${noVal}_${namaBarangCandidate}`;
                            if (!itemMap.has(itemKey)) {
                                itemMap.set(itemKey, true);
                                items.push({
                                    no: String(noVal),
                                    nama: namaBarangCandidate,
                                    ukuran: ukuranCandidate.replace(/\s+/g, " "),
                                    qty: `${qtyVal} Pcs`,
                                    qtyNum: qtyVal
                                });
                            }
                        }
                    }
                }

                if (!totalQty && items.length > 0) {
                    totalQty = items.reduce((acc, it) => acc + (it.qtyNum || 1), 0);
                }

                const finalClient = clientName || 'Customer / Klien';
                const finalAddress = address || (docTitle ? docTitle.split('_')[0].trim() : `Alamat Kirim ${finalClient}`);
                const reg = detectRegion(finalAddress, finalClient);
                const shortCode = generateUniqueCode();
                const finalSjNumber = sjNumber || `SJ/${todayDate.getFullYear()}/0001`;
                const isCikokol = reg === 'Tangerang';

                const formattedQty = `${totalQty || (items.length || 1)} Pcs`;
                const mainBarang = items.length === 1 ? items[0].nama : `${items.length} Items Cetakan (Total ${formattedQty})`;
                const mainUkuran = items.length === 1 ? items[0].ukuran : (items.length > 0 ? 'Multi Size' : '-');

                const itemsSummary = items.length > 0 ? 
                    items.map(it => `${it.no ? it.no + '. ' : ''}${it.nama} (Size: ${it.ukuran} | Qty: ${it.qty})`).join(' | ') :
                    mainBarang;

                normalizedRows.push({
                    rowIndex: 1,
                    sjNumber: finalSjNumber,
                    shortCode: shortCode,
                    clientName: finalClient,
                    customer: finalClient,
                    address: finalAddress,
                    region: reg,
                    namaBarang: mainBarang,
                    ukuran: mainUkuran,
                    qty: formattedQty,
                    finishing: '-',
                    itemsSummary: itemsSummary,
                    picPhone: picName || '0812-9876-5432',
                    originBranch: isCikokol ? 'cikokol' : 'pusat',
                    deadline: '17:00 WIB',
                    spkNumber: invNumber || `SPK-${shortCode}`,
                    invoice: invNumber || '',
                    wppKey: (invNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '').startsWith('WPP') ? (invNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '') : '',
                    dateFolder: defaultDateFolder,
                    machine: 'Digital Print',
                    items: items,
                    sourceFile: file.name,
                    sourceType: 'word_rtf',
                    sourceDocumentDate: extractDocumentDate(cleanText),
                    sourceDocumentDateTime: extractDocumentDateTime(cleanText),
                    inputSJDate: extractDocumentDateTime(cleanText) || extractDocumentDate(cleanText)
                });

                return normalizedRows;
            } catch (rtfErr) {
                console.warn("Gagal parsing RTF:", rtfErr);
            }
        }

        // 1. Coba ekstraksi raw XML menggunakan engine native (.docx)
        let xmlText = '';
        try {
            xmlText = await extractDocxXml(arrayBuffer);
        } catch (extractErr) {
            console.warn("Ekstraksi XML native gagal, memeriksa alternatif:", extractErr);
        }

        if (xmlText) {
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(xmlText, 'text/xml');

            const getXmlNodeText = (node) => {
                if (!node) return '';
                const tElements = node.getElementsByTagNameNS ? 
                    (node.getElementsByTagNameNS('*', 't') || node.getElementsByTagName('w:t')) : 
                    node.getElementsByTagName('w:t');
                let result = '';
                for (let i = 0; i < tElements.length; i++) {
                    result += tElements[i].textContent || '';
                }
                return result.replace(/[\s\r\t]+/g, ' ').trim();
            };

            const bodyNode = xmlDoc.getElementsByTagName('w:body')[0] || 
                             xmlDoc.getElementsByTagNameNS('*', 'body')[0] || 
                             xmlDoc.documentElement;

            const childNodes = Array.from(bodyNode.children || []);
            const docElements = [];

            childNodes.forEach(child => {
                const nodeName = (child.nodeName || '').toLowerCase();
                if (nodeName.endsWith('p')) {
                    const txt = getXmlNodeText(child);
                    if (txt) docElements.push({ type: 'p', text: txt });
                } else if (nodeName.endsWith('tbl')) {
                    const trElements = Array.from(child.children || []).filter(c => (c.nodeName || '').toLowerCase().endsWith('tr'));
                    const tableRows = [];
                    trElements.forEach(tr => {
                        const tcElements = Array.from(tr.children || []).filter(c => (c.nodeName || '').toLowerCase().endsWith('tc'));
                        const cellLines = tcElements.map(tc => {
                            const pInCell = Array.from(tc.children || []).filter(c => (c.nodeName || '').toLowerCase().endsWith('p'));
                            if (pInCell.length > 1) {
                                return pInCell.map(p => getXmlNodeText(p)).filter(Boolean).join('\n');
                            }
                            return getXmlNodeText(tc);
                        });
                        if (cellLines.some(c => c)) {
                            tableRows.push(cellLines);
                        }
                    });
                    if (tableRows.length > 0) {
                        docElements.push({ type: 'tbl', rows: tableRows });
                    }
                }
            });

            const allItemTables = docElements.filter(el => el.type === 'tbl' && isItemsTable(el.rows));

            if (allItemTables.length <= 1) {
                const allLines = [];
                let itemsTable = allItemTables[0] ? allItemTables[0].rows : null;

                docElements.forEach(el => {
                    if (el.type === 'p') {
                        allLines.push(el.text);
                    } else if (el.type === 'tbl') {
                        if (!itemsTable && isItemsTable(el.rows)) {
                            itemsTable = el.rows;
                        } else if (el.rows !== itemsTable) {
                            el.rows.forEach(r => r.forEach(c => c.split('\n').forEach(l => {
                                const cl = l.trim();
                                if (cl) allLines.push(cl);
                            })));
                        }
                    }
                });

                let sjNumber = '';
                let invNumber = '';
                let poNumber = '';
                let dateStr = '';
                let picName = '';

                for (let i = 0; i < allLines.length; i++) {
                    const l = allLines[i];
                    if (!sjNumber) {
                        const sjM = l.match(/\b(SJ[-_/\s]*\d{3,}[-_/\s]*\d+)\b/i) || l.match(/\b(SJ[-_/\s0-9A-Za-z]+)\b/i);
                        if (sjM && sjM[1].length >= 5) sjNumber = sjM[1].replace(/\s+/g, '-');
                    }
                    const tglM = l.match(/tgl\s*[:\-]\s*(.+)/i);
                    if (tglM) dateStr = tglM[1].trim();
                    const invM = l.match(/inv\s*[:\-]\s*(.+)/i);
                    if (invM) invNumber = invM[1].trim();
                    const poM = l.match(/po\s*[:\-]\s*(.+)/i);
                    if (poM) poNumber = poM[1].trim();
                    const picM = l.match(/dibuat\s*oleh\s*\(?\s*([A-Za-z0-9\s]+?)\s*\)?$/i);
                    if (picM) picName = picM[1].trim();
                }

                const custAddr = extractCustomerAndAddress(allLines);
                const tableRes = extractItemsFromTable(itemsTable);
                const items = tableRes.items;
                const detectedTotal = tableRes.detectedTotal;

                const finalClient = custAddr.clientName || 'Customer / Klien';
                const finalAddress = custAddr.address || `Alamat Kirim ${finalClient}`;
                const reg = detectRegion(finalAddress, finalClient);
                const shortCode = generateUniqueCode();
                const finalSjNumber = sjNumber || `SJ/${todayDate.getFullYear()}/0001`;
                const isCikokol = reg === 'Tangerang';

                const formattedQty = `${detectedTotal || (items.length || 1)} Pcs`;
                const mainBarang = items.length === 1 ? items[0].nama : `${items.length} Items Cetakan (Total ${formattedQty})`;
                const mainUkuran = items.length === 1 ? items[0].ukuran : (items.length > 0 ? 'Multi Size' : '-');

                const itemsSummary = items.length > 0 ? 
                    items.map(it => `${it.no ? it.no + '. ' : ''}${it.nama} (Size: ${it.ukuran} | Qty: ${it.qty})`).join(' | ') :
                    mainBarang;

                normalizedRows.push({
                    rowIndex: 1,
                    sjNumber: finalSjNumber,
                    shortCode: shortCode,
                    clientName: finalClient,
                    customer: finalClient,
                    address: finalAddress,
                    region: reg,
                    namaBarang: mainBarang,
                    ukuran: mainUkuran,
                    qty: formattedQty,
                    finishing: '-',
                    itemsSummary: itemsSummary,
                    picPhone: picName || '0812-9876-5432',
                    originBranch: isCikokol ? 'cikokol' : 'pusat',
                    deadline: '17:00 WIB',
                    spkNumber: invNumber || `SPK-${shortCode}`,
                    invoice: invNumber || '',
                    wppKey: (invNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '').startsWith('WPP') ? (invNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '') : '',
                    dateFolder: defaultDateFolder,
                    machine: 'Digital Print',
                    items: items,
                    sourceFile: file.name,
                    sourceType: 'word_docx',
                    sourceDocumentDate: extractDocumentDate(allLines.join(' ')),
                    sourceDocumentDateTime: extractDocumentDateTime(allLines.join(' ')),
                    inputSJDate: extractDocumentDateTime(allLines.join(' ')) || extractDocumentDate(allLines.join(' '))
                });

                return normalizedRows;
            } else {
                // Multi SJ dalam 1 file .docx
                let currentLines = [];
                let currentItemTable = null;

                docElements.forEach(elem => {
                    if (elem.type === 'tbl' && isItemsTable(elem.rows)) {
                        if (currentItemTable) {
                            // Selesaikan section sebelumnya
                            buildSectionRow(currentLines, currentItemTable);
                            currentLines = [];
                        }
                        currentItemTable = elem.rows;
                    } else if (elem.type === 'p') {
                        currentLines.push(elem.text);
                    } else if (elem.type === 'tbl') {
                        elem.rows.forEach(r => r.forEach(c => c.split('\n').forEach(l => {
                            const cl = l.trim();
                            if (cl) currentLines.push(cl);
                        })));
                    }
                });

                if (currentItemTable) {
                    buildSectionRow(currentLines, currentItemTable);
                }

                function buildSectionRow(lines, tbl) {
                    let sjNumber = '';
                    let invNumber = '';
                    let picName = '';

                    for (const l of lines) {
                        if (!sjNumber) {
                            const sjM = l.match(/\b(SJ[-_/\s]*\d{3,}[-_/\s]*\d+)\b/i) || l.match(/\b(SJ[-_/\s0-9A-Za-z]+)\b/i);
                            if (sjM && sjM[1].length >= 5) sjNumber = sjM[1].replace(/\s+/g, '-');
                        }
                        const invM = l.match(/inv\s*[:\-]\s*(.+)/i);
                        if (invM) invNumber = invM[1].trim();
                        const picM = l.match(/dibuat\s*oleh\s*\(?\s*([A-Za-z0-9\s]+?)\s*\)?$/i);
                        if (picM) picName = picM[1].trim();
                    }

                    const custAddr = extractCustomerAndAddress(lines);
                    const tableRes = extractItemsFromTable(tbl);
                    const items = tableRes.items;
                    const detectedTotal = tableRes.detectedTotal;

                    const finalClient = custAddr.clientName || 'Customer / Klien';
                    const finalAddress = custAddr.address || `Alamat Kirim ${finalClient}`;
                    const reg = detectRegion(finalAddress, finalClient);
                    const shortCode = generateUniqueCode();
                    const finalSjNumber = sjNumber || `SJ/${todayDate.getFullYear()}/${String(normalizedRows.length + 1).padStart(4, '0')}`;
                    const isCikokol = reg === 'Tangerang';

                    const formattedQty = `${detectedTotal || (items.length || 1)} Pcs`;
                    const mainBarang = items.length === 1 ? items[0].nama : `${items.length} Items Cetakan (Total ${formattedQty})`;
                    const mainUkuran = items.length === 1 ? items[0].ukuran : (items.length > 0 ? 'Multi Size' : '-');

                    normalizedRows.push({
                        rowIndex: normalizedRows.length + 1,
                        sjNumber: finalSjNumber,
                        shortCode: shortCode,
                        clientName: finalClient,
                        customer: finalClient,
                        address: finalAddress,
                        region: reg,
                        namaBarang: mainBarang,
                        ukuran: mainUkuran,
                        qty: formattedQty,
                        finishing: '-',
                        itemsSummary: items.length > 0 ? items.map(it => `${it.no ? it.no + '. ' : ''}${it.nama} (Size: ${it.ukuran} | Qty: ${it.qty})`).join(' | ') : mainBarang,
                        picPhone: picName || '0812-9876-5432',
                        originBranch: isCikokol ? 'cikokol' : 'pusat',
                        deadline: '17:00 WIB',
                        spkNumber: invNumber || `SPK-${shortCode}`,
                    invoice: invNumber || '',
                    wppKey: (invNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '').startsWith('WPP') ? (invNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '') : '',
                        dateFolder: defaultDateFolder,
                        machine: 'Digital Print',
                        items: items,
                        sourceFile: file.name,
                        sourceType: 'word_docx',
                        sourceDocumentDate: extractDocumentDate(lines.join(' ')),
                        sourceDocumentDateTime: extractDocumentDateTime(lines.join(' ')),
                        inputSJDate: extractDocumentDateTime(lines.join(' ')) || extractDocumentDate(lines.join(' '))
                    });
                }

                if (normalizedRows.length > 0) return normalizedRows;
            }
        }

        // 3. Fallback jika file Word adalah format HTML yang dinamai .doc / .docx
        if (normalizedRows.length === 0) {
            try {
                const sampleSnippet = new TextDecoder('utf-8').decode(new Uint8Array(arrayBuffer.slice(0, 10000)));
                if (sampleSnippet.includes('<table') || sampleSnippet.includes('<html') || sampleSnippet.includes('<body') || sampleSnippet.trim().startsWith('<')) {
                    const fullHtml = new TextDecoder('utf-8').decode(new Uint8Array(arrayBuffer));
                    const htmlDoc = new DOMParser().parseFromString(fullHtml, 'text/html');
                    const allLines = Array.from(htmlDoc.querySelectorAll('p, div, h1, h2, h3, h4, span, b, strong, td, th'))
                                         .map(el => (el.textContent || '').trim()).filter(Boolean);

                    let sjNumber = '';
                    let invNumber = '';
                    let picName = '';

                    for (let i = 0; i < allLines.length; i++) {
                        const l = allLines[i];
                        if (!sjNumber) {
                            const sjM = l.match(/\b(SJ[-_/\s]*\d{3,}[-_/\s]*\d+)\b/i) || l.match(/\b(SJ[-_/\s0-9A-Za-z]+)\b/i);
                            if (sjM && sjM[1].length >= 5) sjNumber = sjM[1].replace(/\s+/g, '-');
                        }
                        const invM = l.match(/inv\s*[:\-]\s*(.+)/i);
                        if (invM) invNumber = invM[1].trim();
                        const picM = l.match(/dibuat\s*oleh\s*\(?\s*([A-Za-z0-9\s]+?)\s*\)?$/i);
                        if (picM) picName = picM[1].trim();
                    }

                    const custAddr = extractCustomerAndAddress(allLines);
                    const htmlTables = Array.from(htmlDoc.querySelectorAll('table'));
                    const tableRows = [];
                    if (htmlTables.length > 0) {
                        const tbl = htmlTables[0];
                        Array.from(tbl.querySelectorAll('tr')).forEach(tr => {
                            tableRows.push(Array.from(tr.querySelectorAll('td, th')).map(c => (c.textContent || '').trim()));
                        });
                    }

                    const tableRes = extractItemsFromTable(tableRows);
                    const items = tableRes.items;
                    const detectedTotal = tableRes.detectedTotal;

                    const finalClient = custAddr.clientName || 'Customer / Klien';
                    const finalAddress = custAddr.address || `Alamat Kirim ${finalClient}`;
                    const reg = detectRegion(finalAddress, finalClient);
                    const shortCode = generateUniqueCode();
                    const finalSj = sjNumber || `SJ/${todayDate.getFullYear()}/0001`;
                    const isCikokol = reg === 'Tangerang';

                    normalizedRows.push({
                        rowIndex: 1,
                        sjNumber: finalSj,
                        shortCode: shortCode,
                        clientName: finalClient,
                        customer: finalClient,
                        address: finalAddress,
                        region: reg,
                        namaBarang: items.length === 1 ? items[0].nama : `${items.length} Items Cetakan (Total ${detectedTotal} Pcs)`,
                        ukuran: items.length === 1 ? items[0].ukuran : (items.length > 0 ? 'Multi Size' : '-'),
                        qty: `${detectedTotal || 1} Pcs`,
                        finishing: '-',
                        itemsSummary: items.length > 0 ? items.map(it => `${it.no ? it.no + '. ' : ''}${it.nama} (Size: ${it.ukuran} | Qty: ${it.qty})`).join(' | ') : 'Barang Cetakan',
                        picPhone: picName || '0812-9876-5432',
                        originBranch: isCikokol ? 'cikokol' : 'pusat',
                        deadline: '17:00 WIB',
                        spkNumber: invNumber || `SPK-${shortCode}`,
                    invoice: invNumber || '',
                    wppKey: (invNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '').startsWith('WPP') ? (invNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '') : '',
                        dateFolder: defaultDateFolder,
                        machine: 'Digital Print',
                        items: items,
                        sourceFile: file.name,
                        sourceType: 'word_html',
                        sourceDocumentDate: extractDocumentDate(allLines.join(' ')),
                        sourceDocumentDateTime: extractDocumentDateTime(allLines.join(' ')),
                        inputSJDate: extractDocumentDateTime(allLines.join(' ')) || extractDocumentDate(allLines.join(' '))
                    });

                    return normalizedRows;
                }
            } catch (htmlErr) {
                console.warn("HTML word parsing error:", htmlErr);
            }
        }

        // 4. Fallback Binary OLE2 (.doc format lama Word 97-2003)
        if (normalizedRows.length === 0) {
            try {
                const uint8 = new Uint8Array(arrayBuffer);
                const rawStrings = [];
                let curUtf16 = '';
                for (let i = 0; i < uint8.length - 1; i += 2) {
                    const code = uint8[i] | (uint8[i + 1] << 8);
                    if (code === 10 || code === 13) {
                        if (curUtf16.trim().length >= 3) rawStrings.push(curUtf16.trim());
                        curUtf16 = '';
                    } else if (code >= 32 && code <= 126) {
                        curUtf16 += String.fromCharCode(code);
                    } else {
                        if (curUtf16.trim().length >= 3) rawStrings.push(curUtf16.trim());
                        curUtf16 = '';
                    }
                }
                if (curUtf16.trim().length >= 3) rawStrings.push(curUtf16.trim());

                let curAscii = '';
                for (let i = 0; i < uint8.length; i++) {
                    const c = uint8[i];
                    if (c === 10 || c === 13) {
                        if (curAscii.trim().length >= 3) rawStrings.push(curAscii.trim());
                        curAscii = '';
                    } else if (c >= 32 && c <= 126) {
                        curAscii += String.fromCharCode(c);
                    } else {
                        if (curAscii.trim().length >= 3) rawStrings.push(curAscii.trim());
                        curAscii = '';
                    }
                }
                if (curAscii.trim().length >= 3) rawStrings.push(curAscii.trim());

                if (rawStrings.length > 0) {
                    let sjNumber = '';
                    let invNumber = '';
                    let picName = '';
                    let totalQty = '';

                    for (let i = 0; i < rawStrings.length; i++) {
                        const s = rawStrings[i];
                        if (!sjNumber) {
                            const sjM = s.match(/\b(SJ[-_/\s]*\d{3,}[-_/\s]*\d+)\b/i) || s.match(/\b(SJ[-_/\s0-9A-Za-z]+)\b/i);
                            if (sjM && sjM[1].length >= 5) sjNumber = sjM[1].replace(/\s+/g, '-');
                        }
                        if (s.toLowerCase().includes('total')) {
                            const n = parseInt(s.replace(/[^0-9]/g, ''), 10);
                            if (!isNaN(n) && n > 0) totalQty = `${n} Pcs`;
                        }
                        const invM = s.match(/inv\s*[:\-]\s*(.+)/i);
                        if (invM) invNumber = invM[1].trim();
                        const picM = s.match(/dibuat\s*oleh\s*\(?\s*([A-Za-z0-9\s]+?)\s*\)?$/i);
                        if (picM) picName = picM[1].trim();
                    }

                    const custAddr = extractCustomerAndAddress(rawStrings);
                    if (sjNumber || custAddr.clientName) {
                        const finalClient = custAddr.clientName || 'Customer Word .DOC';
                        const finalAddress = custAddr.address || `Alamat Kirim ${finalClient}`;
                        const reg = detectRegion(finalAddress, finalClient);
                        const shortCode = generateUniqueCode();
                        const isCikokol = reg === 'Tangerang';

                        normalizedRows.push({
                            rowIndex: 1,
                            sjNumber: sjNumber || `SJ/${todayDate.getFullYear()}/0001`,
                            shortCode: shortCode,
                            clientName: finalClient,
                            customer: finalClient,
                            address: finalAddress,
                            region: reg,
                            namaBarang: 'Dokumen Surat Jalan Cetakan',
                            ukuran: '-',
                            qty: totalQty || '1 Pcs',
                            finishing: '-',
                            itemsSummary: `Dokumen Surat Jalan: ${sjNumber || '-'} | Alamat: ${finalAddress}`,
                            picPhone: picName || '0812-9876-5432',
                            originBranch: isCikokol ? 'cikokol' : 'pusat',
                            deadline: '17:00 WIB',
                            spkNumber: invNumber || `SPK-${shortCode}`,
                    invoice: invNumber || '',
                    wppKey: (invNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '').startsWith('WPP') ? (invNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '') : '',
                            dateFolder: defaultDateFolder,
                            machine: 'Digital Print',
                            sourceFile: file.name,
                            sourceType: 'word_binary_doc',
                            sourceDocumentDate: extractDocumentDate(rawStrings.join(' ')),
                            sourceDocumentDateTime: extractDocumentDateTime(rawStrings.join(' ')),
                            inputSJDate: extractDocumentDateTime(rawStrings.join(' ')) || extractDocumentDate(rawStrings.join(' '))
                        });

                        return normalizedRows;
                    }
                }
            } catch (oleErr) {
                console.warn("OLE2 binary doc parsing error:", oleErr);
            }
        }

        // 5. Fallback Mammoth jika XML parsing belum menghasilkan baris
        if (normalizedRows.length === 0 && typeof mammoth !== 'undefined' && mammoth.convertToHtml) {
            try {
                const res = await mammoth.convertToHtml({ arrayBuffer });
                if (res && res.value) {
                    const htmlDoc = new DOMParser().parseFromString(res.value, 'text/html');
                    const text = htmlDoc.body.textContent || '';
                    const sjM = text.match(/\b(SJ[-_/\s0-9A-Za-z]+)\b/i);
                    const sjNumber = sjM ? sjM[1] : `SJ/${todayDate.getFullYear()}/0001`;
                    const shortCode = generateUniqueCode();

                    normalizedRows.push({
                        rowIndex: 1,
                        sjNumber: sjNumber,
                        shortCode: shortCode,
                        clientName: 'Customer Word',
                        customer: 'Customer Word',
                        address: 'Alamat Tujuan Jabodetabek',
                        region: 'Jakarta Pusat',
                        namaBarang: 'Dokumen Surat Jalan Word',
                        ukuran: '-',
                        qty: '1 Pcs',
                        finishing: '-',
                        itemsSummary: 'Dokumen Cetakan Word',
                        picPhone: '0812-9876-5432',
                        originBranch: 'pusat',
                        deadline: '17:00 WIB',
                        spkNumber: `SPK-${shortCode}`,
                        dateFolder: defaultDateFolder,
                        machine: 'Digital Print',
                        sourceFile: file.name,
                        sourceType: 'word_mammoth',
                        sourceDocumentDate: extractDocumentDate(text),
                        sourceDocumentDateTime: extractDocumentDateTime(text),
                        inputSJDate: extractDocumentDateTime(text) || extractDocumentDate(text)
                    });

                    return normalizedRows;
                }
            } catch (mErr) {
                console.warn("Mammoth fallback error:", mErr);
            }
        }

        if (normalizedRows.length === 0) {
            throw new Error(`File Word "${file.name}" tidak dapat diparse atau tidak berisi data Surat Jalan yang valid!`);
        }

        return normalizedRows;
    }

    let currentPreviewRows = [];
    // Preview is paged. Rendering thousands of rows (each with two <select>
    // controls) in one innerHTML call exhausted memory on Windows Chrome.
    let previewVisibleRows = [];
    let previewPage = 1;
    let previewPageSize = 100;
    let previewSearchQuery = '';

    // Only the local sandbox skips duplicate SJ numbers. Keep the first new SJ in each upload.
    function classifyLocalImportRows(rows, existing) {
        const numberKey = row => String(row.noSJ || row.sjNumber || '').trim().toUpperCase();
        const storedByNum = new Map();
        for (const ex of existing || []) {
            const k = numberKey(ex);
            if (k && !storedByNum.has(k)) storedByNum.set(k, ex);
        }
        const seen = new Set();
        return rows.map(row => {
            const key = numberKey(row);
            const prev = storedByNum.get(key);
            // In local sandbox, allow re-importing an SJ if the old stored copy lacked wppKey/invoice and the new file has it
            const canEnrichLocal = Boolean(
                window.WTRACK_LOCAL_SANDBOX &&
                prev &&
                !prev.wppKey &&
                (row.wppKey || row.invoice)
            );
            const localDuplicateReason = (prev && !canEnrichLocal) ? 'Sudah pernah diimpor' :
                (key && seen.has(key) ? 'Duplikat dalam unggahan ini' : '');
            if (key) seen.add(key);
            return {...row, localDuplicateReason, _replaceLocalNoSJ: canEnrichLocal ? key : ''};
        });
    }

    const escapePreviewText = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const previewFormatText = (value) => {
        const text = String(value || '').trim();
        if (!text) return '';
        return text.toLocaleLowerCase('id-ID').replace(/\p{L}[\p{L}\p{N}]*/gu, word => {
            if (/^(pt|cv|ud|pd|tb|rt|rw|dki|bsd|pik|pvc|mdf|wpb|hpl|acp|uv|do|sj|po|[ab]\d+)$/i.test(word)) return word.toUpperCase();
            if (/^(cm|mm|m|kg|gsm|pcs|m2)$/.test(word)) return word;
            return word.charAt(0).toLocaleUpperCase('id-ID') + word.slice(1);
        });
    };
    function updatePreviewRow(index, field, value) {
        if(!['adminSJ','region','originBranch','previewSelected'].includes(field)) return;
        const parsed=parsedPreviewList[index],preview=currentPreviewRows[index] || currentPreviewRows.find(row=>row.originalIndex===index);
        if(parsed)parsed[field]=value;if(preview)preview[field]=value;
    }
    function rememberPreviewEdits() {
        if(!document.querySelectorAll)return;
        for(const [selector,field] of [['.preview-admin-input','adminSJ'],['.preview-region-select','region'],['.preview-branch-select','originBranch']]) {
            document.querySelectorAll(selector).forEach(input=>{
                const raw=input.getAttribute('data-index');
                if(raw!==null&&input.value!==undefined) updatePreviewRow(Number(raw),field,input.value);
            });
        }
        // Checkbox state must survive pagination and filtering too.
        document.querySelectorAll('.preview-row-checkbox').forEach(input=>{
            if(typeof input.checked !== 'boolean')return;
            const raw=input.getAttribute('data-index');
            if(raw!==null) updatePreviewRow(Number(raw),'previewSelected',input.checked);
        });
    }

    function previewPageCount(total = previewVisibleRows.length) {
        return Math.max(1, Math.ceil(total / previewPageSize));
    }

    function updatePreviewPagination() {
        const total = previewVisibleRows.length;
        const pages = previewPageCount(total);
        if (previewPage > pages) previewPage = pages;
        if (previewPage < 1) previewPage = 1;
        const start = total ? (previewPage - 1) * previewPageSize + 1 : 0;
        const end = Math.min(total, previewPage * previewPageSize);
        const info = document.getElementById('sj-import-page-info');
        if (info) info.textContent = total ? `Menampilkan ${start}–${end} dari ${total} SJ` : 'Tidak ada SJ untuk ditampilkan';
        const label = document.getElementById('sj-import-page-label');
        if (label) label.textContent = `Halaman ${previewPage} / ${pages}`;
        const prev = document.getElementById('sj-import-prev-page');
        const next = document.getElementById('sj-import-next-page');
        if (prev) prev.disabled = previewPage <= 1;
        if (next) next.disabled = previewPage >= pages;
        const size = document.getElementById('sj-import-page-size');
        if (size) size.value = String(previewPageSize);
        updatePreviewSelectionIndicators();
    }

    function updatePreviewSelectionIndicators() {
        const all = document.getElementById('check-all-preview-sj');
        if (!all) return;
        const rows = previewVisibleRows.filter(row => !row.localDuplicateReason);
        const selected = rows.filter(row => row.previewSelected !== false).length;
        all.disabled = rows.length === 0;
        all.checked = rows.length > 0 && selected === rows.length;
        all.indeterminate = selected > 0 && selected < rows.length;
    }

    function paintPreviewPage() {
        const tbody = document.getElementById('sj-import-preview-tbody');
        if (!tbody) return;
        const total = previewVisibleRows.length;

        if (total === 0) {
            const allDuplicates = window.WTRACK_LOCAL_SANDBOX && currentPreviewRows.length > 0 && currentPreviewRows.every(row => row.localDuplicateReason);
            const message = allDuplicates ? 'Semua SJ sudah pernah diimpor / duplikat. Tidak ada SJ baru untuk ditampilkan.' : 'Tidak ada Surat Jalan yang sesuai dengan filter pencarian.';
            tbody.innerHTML = `<tr><td colspan="10" class="text-center py-5 text-muted" style="font-size: 0.85rem;">${message}</td></tr>`;
            updatePreviewPagination();
            return;
        }

        const pages = previewPageCount(total);
        if (previewPage > pages) previewPage = pages;
        if (previewPage < 1) previewPage = 1;
        const start = (previewPage - 1) * previewPageSize;
        const pageRows = previewVisibleRows.slice(start, start + previewPageSize);

        tbody.innerHTML = pageRows.map((r, i) => {
            const dataIdx = r.originalIndex !== undefined ? r.originalIndex : (start + i);
            const displayClient = escapePreviewText(previewFormatText(r.clientName) || '-');
            const displayAddr = escapePreviewText(previewFormatText(r.address) || '-');
            const displayItem = escapePreviewText(previewFormatText(r.namaBarang || r.itemsSummary) || '-');
            return `
                <tr>
                    <td class="text-center" style="width: 38px;">
                        <input type="checkbox" class="form-check-input preview-row-checkbox" data-index="${dataIdx}" ${r.localDuplicateReason ? 'disabled' : r.previewSelected===false ? '' : 'checked'} onchange="SJImportEngine.updatePreviewRow(${dataIdx},'previewSelected',this.checked);SJImportEngine.updatePreviewSelectionIndicators()">
                    </td>
                    <td style="width: 140px;">
                        <a class="aerotrack-id-link font-monospace">${r.sjNumber}</a>
                        ${r.localDuplicateReason ? `<small class="d-block text-warning">${r.localDuplicateReason} — dilewati</small>` : ''}
                    </td>
                    <td style="width: 110px;">
                        <input type="text" class="form-control form-control-sm preview-admin-input py-0 px-2" data-index="${dataIdx}" placeholder="-" value="${escapePreviewText(previewFormatText(r.adminSJ || ''))}" oninput="SJImportEngine.updatePreviewRow(${dataIdx},'adminSJ',this.value)" style="width: 100px; font-size: 0.78rem; height: 32px;" title="Admin SJ dari Excel/database customer; dapat diedit">
                    </td>
                    <td style="min-width: 180px;">
                        <span class="fw-medium text-dark text-truncate d-inline-block" style="max-width: 200px; text-transform: none;" title="${displayClient}">${displayClient}</span>
                    </td>
                    <td style="min-width: 220px;">
                        <span class="text-muted text-truncate d-inline-block" style="max-width: 240px; text-transform: none;" title="${displayAddr}">${displayAddr}</span>
                    </td>
                    <td style="width: 130px;">
                        <select class="aerotrack-select preview-region-select py-0 px-2" data-index="${dataIdx}" onchange="SJImportEngine.updatePreviewRow(${dataIdx},'region',this.value)" style="width: 125px; font-size: 0.78rem; height: 32px;">
                            ${JABODETABEK_REGIONS.map(reg => `<option value="${reg}" ${reg === r.region ? 'selected' : ''}>${reg}</option>`).join('')}
                        </select>
                    </td>
                    <td class="sj-import-col-detail" style="width: 140px;">
                        <select class="aerotrack-select preview-branch-select py-0 px-2" data-index="${dataIdx}" onchange="SJImportEngine.updatePreviewRow(${dataIdx},'originBranch',this.value)" style="width: 135px; font-size: 0.78rem; height: 32px;">
                            <option value="pusat" ${r.originBranch === 'pusat' ? 'selected' : ''}>Pusat</option>
                            <option value="cikokol" ${r.originBranch === 'cikokol' ? 'selected' : ''}>Cikokol</option>
                        </select>
                    </td>
                    <td class="sj-import-col-detail" style="min-width: 200px;">
                        <span class="text-dark text-truncate d-inline-block" style="max-width: 220px; font-size: 0.8rem; text-transform: none;" title="${displayItem}">
                            ${displayItem}
                        </span>
                    </td>
                    <td class="sj-import-col-detail" style="width: 110px;">
                        <span class="text-muted font-monospace" style="font-size: 0.78rem;">${r.ukuran || '-'}</span>
                    </td>
                    <td class="sj-import-col-detail text-end" style="width: 80px;">
                        <span class="aerotrack-num">${r.qty || '1 Pcs'}</span>
                    </td>
                </tr>
            `;
        }).join('');
        updatePreviewPagination();
    }

    function renderPreviewRows(rowsToRender) {
        previewPage = 1;
        previewVisibleRows = window.WTRACK_LOCAL_SANDBOX
            ? (rowsToRender || []).filter(row => !row.localDuplicateReason)
            : (rowsToRender || []).slice();
        paintPreviewPage();
    }

    // Filter baris preview secara real-time
    function filterPreviewTable(query) {
        rememberPreviewEdits();
        previewSearchQuery = query || '';
        const q = previewSearchQuery.toLowerCase().trim();
        const tbody = document.getElementById('sj-import-preview-tbody');
        if (!tbody) return;

        const filtered = q ? currentPreviewRows.filter(r =>
            (r.sjNumber || '').toLowerCase().includes(q) ||
            (r.clientName || '').toLowerCase().includes(q) ||
            (r.customer || '').toLowerCase().includes(q) ||
            (r.address || '').toLowerCase().includes(q) ||
            (r.region || '').toLowerCase().includes(q)
        ) : currentPreviewRows;

        renderPreviewRows(filtered);
    }

    // Debounced search keeps typing smooth even with thousands of SJ.
    let previewSearchTimer = null;
    function schedulePreviewSearch(query) {
        if (typeof setTimeout !== 'function') { filterPreviewTable(query); return; }
        if (previewSearchTimer) clearTimeout(previewSearchTimer);
        previewSearchTimer = setTimeout(() => { previewSearchTimer = null; filterPreviewTable(query); }, 250);
    }

    function setPreviewPage(page) {
        previewPage = Math.max(1, Math.min(previewPageCount(), Number(page) || 1));
        paintPreviewPage();
    }
    function prevPreviewPage() { setPreviewPage(previewPage - 1); }
    function nextPreviewPage() { setPreviewPage(previewPage + 1); }
    function setPreviewPageSize(size) {
        previewPageSize = Math.max(25, Math.min(500, Number(size) || 100));
        previewPage = 1;
        paintPreviewPage();
    }


    // Render Preview Modal (AeroTrack ERP UI Style)
    function openImportPreviewModal(rows) {
        if (previewSearchTimer) { clearTimeout(previewSearchTimer); previewSearchTimer = null; }
        if (window.WTRACK_LOCAL_SANDBOX) {
            rows = classifyLocalImportRows(rows, JSON.parse(localStorage.getItem('wtrack_local_trips') || '[]'));
        }
        const modalEl = document.getElementById('modal-sj-import-preview');
        if (!modalEl) {
            console.error("Modal preview import tidak ditemukan di DOM!");
            return;
        }

        const countBadge = document.getElementById('sj-import-count-badge');
        const regionBreakdownEl = document.getElementById('sj-import-region-breakdown');

        if (countBadge) {
            const skipped = rows.filter(row => row.localDuplicateReason).length;
            countBadge.innerText = window.WTRACK_LOCAL_SANDBOX ?
                `${rows.length} SJ terbaca · ${skipped} duplikat dilewati · ${rows.length - skipped} siap disimpan` : `${rows.length} Surat Jalan`;
        }

        if (window.WTRACK_LOCAL_SANDBOX) {
            document.getElementById('sj-local-quantity-warning')?.remove();
            const warnings = rows.filter(row => row.quantityWarning && !row.localDuplicateReason);
            const body = modalEl.querySelector('.modal-body');
            if (warnings.length && body) {
                const note = document.createElement('div');
                note.id = 'sj-local-quantity-warning';
                note.className = 'alert alert-warning';
                note.style.whiteSpace = 'pre-line';
                note.textContent = `${warnings.length} SJ memiliki selisih Qty:\n` + warnings.slice(0, 10).map(row => `${row.sjNumber}: ${row.quantityWarning}`).join('\n');
                body.prepend(note);
            }
        }

        currentPreviewRows = rows.map((r, i) => ({ ...r, originalIndex: i }));
        previewSearchQuery = '';
        previewPage = 1;
        const searchInput = document.getElementById('preview-search-sj');
        if (searchInput) searchInput.value = '';

        // Hitung rekapitulasi Region
        const regCounts = {};
        rows.forEach(r => {
            if (window.WTRACK_LOCAL_SANDBOX && r.localDuplicateReason) return;
            regCounts[r.region] = (regCounts[r.region] || 0) + 1;
        });

        if (regionBreakdownEl) {
            regionBreakdownEl.innerHTML = `
                <span class="text-muted extra-small me-1"><i class="bi bi-geo-alt me-1"></i>Distribusi Wilayah:</span>
                ${Object.entries(regCounts).map(([reg, count]) => `
                    <span class="aerotrack-badge badge-primary me-1">
                        <b>${reg}:</b> ${count}
                    </span>
                `).join('')}
            `;
        }

        renderPreviewRows(currentPreviewRows);

        if (typeof bootstrap !== 'undefined') {
            const bsModal = bootstrap.Modal.getOrCreateInstance(modalEl);
            bsModal.show();
        }
    }

    // Set Lokasi Print Massal di Preview
    function setBulkPrintBranch(targetBranch) {
        rememberPreviewEdits();
        const selected = parsedPreviewList.map((row, idx) => ({row, idx}))
            .filter(({row}) => row && row.previewSelected !== false && !row.localDuplicateReason);
        if (selected.length === 0) {
            alert("Pilih minimal satu Surat Jalan terlebih dahulu!");
            return;
        }
        selected.forEach(({idx}) => {
            if (parsedPreviewList[idx]) parsedPreviewList[idx].originBranch = targetBranch;
            if (currentPreviewRows[idx]) currentPreviewRows[idx].originBranch = targetBranch;
            const branchSelect = document.querySelector(`.preview-branch-select[data-index="${idx}"]`);
            if (branchSelect) branchSelect.value = targetBranch;
        });
        if (typeof window.showToast === 'function') {
            window.showToast(`${selected.length} Surat Jalan diatur Print di ${targetBranch === 'cikokol' ? 'Cikokol' : 'Pusat'}.`);
        }
    }

    // Toggle Checkbox All di Preview. Selection applies to every filtered SJ,
    // including rows on other preview pages.
    function toggleAllPreview(checked) {
        rememberPreviewEdits();
        previewVisibleRows.forEach(row => {
            if (row.localDuplicateReason) return;
            row.previewSelected = checked;
            const idx = row.originalIndex;
            if (idx !== undefined && parsedPreviewList[idx]) parsedPreviewList[idx].previewSelected = checked;
        });
        document.querySelectorAll('.preview-row-checkbox').forEach(cb => cb.checked = checked && !cb.disabled);
        updatePreviewSelectionIndicators();
    }

    // Simpan Data Batch Hasil Import ke Firestore / Memory
    async function commitImportBatch(alsoPrint = false) {
        const commitBtn = document.getElementById('btn-commit-import-sj');
        const printBtn = document.getElementById('btn-commit-import-and-print');
        if (commitBtn) commitBtn.disabled = true;
        if (printBtn) printBtn.disabled = true;
        setImportProgress(true, 'Menyiapkan penyimpanan…', 3);

        // Read selections and edits from the model, not from the visible DOM page.
        rememberPreviewEdits();
        const selectedRows = parsedPreviewList.filter(row => row && row.previewSelected !== false);
        if (selectedRows.length === 0) {
            const allDuplicates = window.WTRACK_LOCAL_SANDBOX && currentPreviewRows.length > 0 && currentPreviewRows.every(row => row.localDuplicateReason);
            setImportProgress(false);
            alert(allDuplicates ? 'Semua SJ duplikat / sudah pernah diimpor. Tidak ada SJ baru yang disimpan.' : 'Tidak ada Surat Jalan yang dicentang untuk di-import!');
            if (commitBtn) commitBtn.disabled = false;
            if (printBtn) printBtn.disabled = false;
            return;
        }

        const activeDb = (typeof window.getDb === 'function') ? window.getDb() : null;
        const todayDate = new Date();
        const dateFolder = todayDate.toISOString().slice(0, 10);
        const batchId = `BATCH_SJ_${dateFolder.replace(/-/g, '')}_${Date.now().toString().slice(-4)}`;

        let tripsToSave = [];
        const savedTripIds = [];

        selectedRows.forEach(item => {
            const finalRegion = item.region;
            const finalBranch = item.originBranch;
            const finalAdminSJ = String(item.adminSJ || '').trim();

            const tripId = generateTripId();
            savedTripIds.push(tripId);

            const qrPayload = `WTRACK|SJ|${tripId}|${item.sjNumber}|${item.shortCode}`;

            const rawWppSource = item.wppKey || item.invoice || item.spkNumber || '';
            const normWpp = String(rawWppSource).toUpperCase().replace(/[^A-Z0-9]/g, '');
            const finalWppKey = normWpp.startsWith('WPP') && normWpp.length >= 6 ? normWpp : '';
            const finalInvoice = item.invoice || (finalWppKey ? rawWppSource : '');

            const tripDoc = {
                id: tripId,
                tripId: tripId,
                noSJ: item.sjNumber,
                sjNumber: item.sjNumber,
                invoice: finalInvoice,
                wppKey: finalWppKey,
                spkNumber: item.spkNumber || finalInvoice || '',
                fileName: item.fileName || '',
                poNumber: item.poNumber || '',
                adminSJ: finalAdminSJ,
                readyStatus: item.readyStatus || 'ready',
                uniqueCode: item.shortCode,
                shortCode: item.shortCode,
                customer: item.clientName,
                clientName: item.clientName,
                clientId: String(item.clientName || '').trim(),
                storeId: (window.SJReconcileCore?.storeCore(item.storeDestination || item.address || '') || ''),
                address: item.address || '',
                storeDestination: item.storeDestination || '',
                qrPayload: qrPayload,
                batchId: batchId,
                sourceFile: item.sourceFile || currentImportFileName,
                sourceDocumentDate: item.sourceDocumentDate || '',
                sourceDocumentDateTime: item.sourceDocumentDateTime || item.inputSJDate || item.sourceDocumentDate || '',
                inputSJDate: item.inputSJDate || item.sourceDocumentDateTime || item.sourceDocumentDate || '',
                importedAt: todayDate.toISOString(),
                sourceQuantityTotal: item.sourceQuantityTotal ?? null,
                itemQuantityTotal: item.itemQuantityTotal ?? null,
                quantityWarning: item.quantityWarning || '',
                dateFolder: dateFolder,
                date: dateFolder,
                status: 'pool', // Tetap di pool sampai di-assign admin atau di-scan kurir
                region: finalRegion,
                originBranch: finalBranch,
                branchId: finalBranch,
                printLocation: finalBranch,
                branchWorkflowStatus: (finalBranch === 'cikokol') ? 'received' : 'ready',
                jobReceivedAt: new Date().toISOString(),
                deadlineAt: item.deadline || '',
                courierId: '',
                vehicleType: 'motor',
                items: (item.items && item.items.length > 0) ? item.items : [{ nama: item.namaBarang || item.itemsSummary || 'Item Cetakan', ukuran:item.ukuran || '-', qty: item.qty || '1 Koli', finishing:item.finishing || '' }],
                destinations: [{
                    stopIndex: 1,
                    deliveryId: `DELIVERY_${tripId}_1`,
                    sjNumber: item.sjNumber,
                    noSJ: item.sjNumber,
                    invoice: finalInvoice,
                    wppKey: finalWppKey,
                    spkNumber: item.spkNumber || finalInvoice || '',
                    fileName: item.fileName || '',
                    adminSJ: finalAdminSJ,
                    sourceDocumentDate: item.sourceDocumentDate || '',
                    sourceDocumentDateTime: item.sourceDocumentDateTime || item.inputSJDate || item.sourceDocumentDate || '',
                    inputSJDate: item.inputSJDate || item.sourceDocumentDateTime || item.sourceDocumentDate || '',
                    shortCode: item.shortCode,
                    uniqueCode: item.shortCode,
                    locationName: item.storeDestination || item.clientName || item.customer || item.address || 'Tujuan Pengantaran',
                    storeDestination: item.storeDestination || '',
                    customer: item.clientName,
                    clientId: String(item.clientName || '').trim(),
                    storeId: (window.SJReconcileCore?.storeCore(item.storeDestination || item.address || '') || ''),
                    address: item.address,
                    itemsSummary: item.itemsSummary || 'Item Cetakan',
                    items: item.items || [],
                    qty: item.qty || '1 Koli',
                    latitude: null,
                    longitude: null,
                    status: 'pending',
                    proofPhotoUrl: ''
                }]
            };

            tripsToSave.push(tripDoc);
        });

        try {
            let savedToCloud = false;
            let skippedDuplicateCount = 0;

            if (window.WTRACK_LOCAL_SANDBOX) {
                // Recheck at save time: another tab/PC may have imported an SJ after preview opened.
                const existing = JSON.parse(localStorage.getItem('wtrack_local_trips') || '[]');
                const classified = classifyLocalImportRows(tripsToSave, existing);
                const previewDuplicates = classifyLocalImportRows(parsedPreviewList, existing).filter(t => t.localDuplicateReason).length;
                skippedDuplicateCount = Math.max(previewDuplicates, classified.filter(t => t.localDuplicateReason).length);
                tripsToSave = classified.filter(t => !t.localDuplicateReason).map(({localDuplicateReason, ...trip}) => trip);
                savedTripIds.splice(0, savedTripIds.length, ...tripsToSave.map(t => t.id));
                if (!tripsToSave.length) {
                    alert('Semua SJ terpilih duplikat / sudah pernah diimpor. Tidak ada SJ baru yang disimpan.');
                    openImportPreviewModal(parsedPreviewList);
                    return;
                }
                const warnings = tripsToSave.filter(t => t.quantityWarning);
                if (warnings.length && !confirm(`${warnings.length} SJ memiliki selisih Qty:\n${warnings.slice(0, 10).map(t => `${t.noSJ}: ${t.quantityWarning}`).join('\n')}\n\nLanjutkan uji lokal dengan angka asli dari file? File sumber tidak diubah.`)) return;


            }

            if (!window.WTRACK_LOCAL_SANDBOX) {
                if(!activeDb) throw Error('Firebase belum terhubung. SJ belum disimpan.');
                // Duplicate check only needs the SJ numbers. Reading all trips
                // (including items/destinations) grows every month and caused
                // memory spikes on large imports, so query only candidate SJs.
                let existing;
                try {
                    const numbers = [...new Set(tripsToSave.map(t => String(t.noSJ || '').trim().toUpperCase()).filter(Boolean))];
                    const found = new Set();
                    const chunkSize = 30; // Firestore "in" query limit
                    for (let index = 0; index < numbers.length; index += chunkSize) {
                        const chunk = numbers.slice(index, index + chunkSize);
                        const snapshot = await activeDb.collection('trips')
                            .where('noSJ', 'in', chunk)
                            .get({source: 'server'});
                        snapshot.forEach(doc => {
                            const data = doc.data() || {};
                            const key = String(data.noSJ || data.sjNumber || '').trim().toUpperCase();
                            if (key) found.add(key);
                        });
                        if (index % 300 === 0) {
                            setImportProgress(true, `Memeriksa duplikat ${Math.min(index + chunkSize, numbers.length)}/${numbers.length} SJ…`, 10 + (index / Math.max(1, numbers.length)) * 20);
                            await yieldToUI();
                        }
                    }
                    existing = [...found].map(noSJ => ({noSJ}));
                } catch (duplicateCheckError) {
                    console.warn('Pemeriksaan nomor SJ bertahap gagal, memakai pembacaan penuh:', duplicateCheckError);
                    const snapshot = await activeDb.collection('trips').get({source:'server'});
                    existing = snapshot.docs.map(doc => doc.data());
                }
                const classified=classifyLocalImportRows(tripsToSave,existing);
                skippedDuplicateCount=classified.filter(t=>t.localDuplicateReason).length;
                const candidates=classified.filter(t=>!t.localDuplicateReason).map(({localDuplicateReason,...trip})=>trip);
                const accepted=[];
                // Registry prevents two PCs importing the same SJ concurrently.
                for(let start=0;start<candidates.length;start+=120) {
                    const group=candidates.slice(start,start+120);
                    setImportProgress(true, `Menyimpan ${Math.min(start + group.length, candidates.length)}/${candidates.length} SJ…`, 45 + (start / Math.max(1, candidates.length)) * 50);
                    await yieldToUI();
                    const saved=await activeDb.runTransaction(async tx=>{
                        const refs=group.map(trip=>activeDb.collection('sj_import_keys').doc(encodeURIComponent(String(trip.noSJ).trim().toUpperCase())));
                        const checks=await Promise.all(refs.map(ref=>tx.get(ref)));
                        // A registry key can outlive its trip (old local-only deletes,
                        // manual cleanup). Verify the referenced trip before treating
                        // the SJ as a duplicate; otherwise re-import is blocked forever.
                        const registeredTrips=await Promise.all(checks.map(check=>{
                            if(!check.exists)return null;
                            const tripId=String(check.data()?.tripId||'').trim();
                            return tripId ? tx.get(activeDb.collection('trips').doc(tripId)) : null;
                        }));
                        const inserted=[];
                        group.forEach((trip,index)=>{
                            if(checks[index].exists) {
                                const registered=registeredTrips[index];
                                if(!registered || registered.exists) return;
                            }
                            tx.set(activeDb.collection('trips').doc(trip.id),trip);
                            tx.set(refs[index],{noSJ:trip.noSJ,tripId:trip.id,importedAt:trip.importedAt});
                            if(window.MaterialCloud) {
                                const archive=window.MaterialCloud.usageRecord(trip);
                                tx.set(activeDb.collection('material_usage_sources').doc(window.MaterialCloud.sourceId(trip.noSJ)),archive);
                            }
                            inserted.push(trip);
                        });return inserted;
                    });
                    accepted.push(...saved);
                }
                skippedDuplicateCount+=candidates.length-accepted.length;
                tripsToSave=accepted;
                savedTripIds.splice(0,savedTripIds.length,...accepted.map(trip=>trip.id));
                if(!accepted.length) {alert('Semua SJ sudah pernah diimpor. Tidak ada SJ baru disimpan.');return;}
                savedToCloud=true;
                if(window.MaterialCloud)window.MaterialCloud.acceptUsage(accepted.map(trip=>window.MaterialCloud.usageRecord(trip)));
            }

            // Simpan selalu ke LocalStorage agar persist antar refresh di browser
            try {
                const rawStored = localStorage.getItem('wtrack_local_trips');
                let storedTrips = rawStored ? JSON.parse(rawStored) : [];
                const replaceNoSJs = new Set(
                    tripsToSave.map(t => String(t._replaceLocalNoSJ || '').trim().toUpperCase()).filter(Boolean)
                );
                if (replaceNoSJs.size > 0) {
                    storedTrips = storedTrips.filter(t => !replaceNoSJs.has(String(t.noSJ || t.sjNumber || '').trim().toUpperCase()));
                }
                const storedIds = new Set(storedTrips.map(t => t.id));
                for (const trip of tripsToSave) {
                    delete trip._replaceLocalNoSJ;
                    if (!storedIds.has(trip.id)) {
                        storedTrips.unshift(trip);
                        storedIds.add(trip.id);
                    }
                }
                if (window.WTRACK_LOCAL_SANDBOX && typeof window.persistLocalSandboxTrips === 'function') {
                    await window.persistLocalSandboxTrips(storedTrips);
                } else {
                    localStorage.setItem('wtrack_local_trips', JSON.stringify(window.WTRACK_LOCAL_SANDBOX ? storedTrips : storedTrips.slice(0, 500)));
                }
            } catch (storageErr) {
                if (window.WTRACK_LOCAL_LAN) throw storageErr;
                if (window.WTRACK_LOCAL_SANDBOX) throw new Error('Penyimpanan browser penuh/tidak tersedia. Batch belum disimpan. Unduh backup dan kosongkan data uji lama sebelum mencoba lagi.');
                console.warn("Gagal menyimpan ke LocalStorage:", storageErr);
            }

            if (window.WTRACK_LOCAL_SANDBOX) {
                window.MaterialUsage?.capture(tripsToSave);
                window.syncAllCurrentTrips?.(JSON.parse(localStorage.getItem('wtrack_local_trips') || '[]').filter(t => t.courierId || t.pickupStatus === 'collected'));
            }
            window.WtrackProduction?.syncSjLinks?.(tripsToSave);

            // Gabungkan ke window.allCurrentTrips / allPoolTrips / mockDatabase
            // memakai Set agar impor ribuan SJ tidak menjadi O(n x m).
            const mergeNewest = (target, shouldInclude = () => true) => {
                if (!Array.isArray(target)) return [];
                const known = new Set(target.map(t => t.id));
                for (const trip of tripsToSave) {
                    if (!known.has(trip.id) && shouldInclude(trip)) {
                        target.unshift(trip);
                        known.add(trip.id);
                    }
                }
                return target;
            };
            window.allCurrentTrips = mergeNewest(window.allCurrentTrips || []);
            window.allPoolTrips = mergeNewest(window.allPoolTrips || [], t => !t.courierId);
            if (!window.mockDatabase) window.mockDatabase = {};
            if (!window.mockDatabase.suratJalanList) window.mockDatabase.suratJalanList = [];
            window.mockDatabase.suratJalanList = mergeNewest(window.mockDatabase.suratJalanList);

            window.lastSJImportReport = {
                ...(window.lastSJImportReport || {}),
                selectedCount: selectedRows.length,
                duplicateSkipped: skippedDuplicateCount,
                savedCount: tripsToSave.length
            };
            if (typeof window.showToast === 'function') {
                const assigned = tripsToSave.filter(t => t.courierId).length;
                window.showToast(`Berhasil mengimpor ${tripsToSave.length} Surat Jalan!${assigned ? ` ${assigned} otomatis ditugaskan ke ${tripsToSave.find(t=>t.courierId).courierName}.` : ' Tersimpan di SJ Pool.'}${skippedDuplicateCount ? ` ${skippedDuplicateCount} SJ duplikat dilewati.` : ''}`);
            }

            // Kosongkan data preview import setelah berhasil disimpan ke pool
            parsedPreviewList = [];
            currentPreviewRows = [];
            previewVisibleRows = [];
            previewPage = 1;
            previewSearchQuery = '';
            if (previewSearchTimer) { clearTimeout(previewSearchTimer); previewSearchTimer = null; }

            // Reset input file dan tampilan tabel import
            try {
                const excelInput = document.getElementById('sj-excel-native-input');
                if (excelInput) excelInput.value = '';
                const folderInput = document.getElementById('sj-folder-native-input');
                if (folderInput) folderInput.value = '';
                const searchInput = document.getElementById('preview-search-sj');
                if (searchInput) searchInput.value = '';
                const countBadge = document.getElementById('sj-import-count-badge');
                if (countBadge) countBadge.innerText = '0 Delivery Order';
                const regionBreakdown = document.getElementById('sj-import-region-breakdown');
                if (regionBreakdown) regionBreakdown.innerHTML = '';
                const tbody = document.getElementById('sj-import-preview-tbody');
                if (tbody) {
                    tbody.innerHTML = `<tr><td colspan="10" class="text-center py-5 text-muted" style="font-size: 0.85rem;">Belum ada file dipilih. Silakan pilih file Excel (.xlsx / .xls) atau Word (.docx / .doc) di atas.</td></tr>`;
                }
                const poolUploadInput = document.getElementById('pool-file-upload-input');
                if (poolUploadInput) poolUploadInput.value = '';
            } catch (clearErr) {
                console.warn("Error clearing import modal:", clearErr);
            }

            // Tutup modal preview
            const modalEl = document.getElementById('modal-sj-import-preview');
            if (modalEl && typeof bootstrap !== 'undefined') {
                const bsModal = bootstrap.Modal.getInstance(modalEl);
                if (bsModal) bsModal.hide();
            }

            // Otomatis arahkan user ke SJ Pool & Hub untuk melihat hasilnya langsung
            try {
                if (typeof window.switchTab === 'function') {
                    window.switchTab(window.WTRACK_LOCAL_SANDBOX && tripsToSave.some(t=>t.courierId) ? 'dashboard' : 'pool');
                }
                if (typeof window.renderUnifiedPoolView === 'function') {
                    window.renderUnifiedPoolView();
                } else if (typeof window.loadPoolTrips === 'function') {
                    window.loadPoolTrips().catch(err => console.warn("loadPoolTrips sync:", err));
                }
                if (typeof window.renderRecentShipments === 'function') window.renderRecentShipments();
                if (typeof window.updateGlobalStats === 'function') window.updateGlobalStats();
            } catch (viewErr) {
                console.warn("View refresh warning:", viewErr);
            }

            // Jika tombol simpan & buka SJ ditekan (Pusat = Preview, Cikokol = Cetak)
            if (alsoPrint && typeof window.qrPrintDispatch !== 'undefined' && window.qrPrintDispatch.printBatchSJ) {
                const hasCikokol = tripsToSave.some(t => t.originBranch === 'cikokol' || t.printLocation === 'cikokol');
                setTimeout(() => {
                    window.qrPrintDispatch.printBatchSJ(savedTripIds, hasCikokol ? 'cikokol' : 'pusat');
                }, 400);
            }

        } catch (e) {
            console.error("Gagal memproses import batch SJ:", e);
            if (window.WTRACK_LOCAL_SANDBOX) {
                alert(e.message);
            } else {
                alert('Import belum selesai: ' + e.message + '. SJ yang sudah masuk Firebase tetap tersimpan. Ulangi file yang sama; nomor SJ yang sudah ada akan dilewati.');
            }
        } finally {
            setImportProgress(false);
            if (commitBtn) commitBtn.disabled = false;
            if (printBtn) printBtn.disabled = false;
        }
    }

    // Trigger Upload File Dialog
    function triggerExcelFileInput() {
        const fileInput = document.getElementById('sj-excel-native-input') || document.getElementById('sj-excel-file-input');
        if (fileInput) fileInput.click();
    }

    // ---------------------------------------------------------------------
    // Import progress utilities. Reading 100+ Excel files is CPU-heavy, so we
    // yield to the browser between files and show progress instead of freezing.
    // ---------------------------------------------------------------------
    let importCancelled = false;
    let importRunning = false;

    function setImportProgress(visible, text, percent) {
        const box = document.getElementById('sj-import-progress');
        if (!box) return;
        box.classList.toggle('d-none', !visible);
        const label = document.getElementById('sj-import-progress-text');
        if (label && text !== undefined) label.textContent = text;
        const bar = document.getElementById('sj-import-progress-bar');
        if (bar && percent !== undefined) {
            const value = Math.max(0, Math.min(100, Math.round(percent)));
            bar.style.width = value + '%';
            bar.setAttribute('aria-valuenow', String(value));
        }
    }

    function yieldToUI() {
        return new Promise(resolve => {
            if (typeof requestAnimationFrame === 'function' && typeof setTimeout === 'function') {
                requestAnimationFrame(() => setTimeout(resolve, 0));
                return;
            }
            if (typeof setTimeout === 'function') { setTimeout(resolve, 0); return; }
            resolve();
        });
    }

    function cancelImport() {
        if (!importRunning) return;
        importCancelled = true;
        setImportProgress(true, 'Membatalkan setelah file yang sedang dibaca…', 100);
    }

    // Proses Banyak File Excel & Word (Mendukung Multi-file & Folder Upload hingga 100+ File)
    async function processMultipleExcelFiles(fileList) {
        const rawFiles = Array.from(fileList || []);
        const files = rawFiles.filter(f => {
            const name = (f.name || '').toLowerCase().trim();
            if (name.startsWith('~$') || name.startsWith('.')) return false;
            return name.endsWith('.xlsx') || 
                   name.endsWith('.xls') || 
                   name.endsWith('.csv') || 
                   name.endsWith('.docx') || 
                   name.endsWith('.doc') || 
                   name.endsWith('.docm') ||
                   name.endsWith('.dotx') ||
                   name.endsWith('.dot') ||
                   name.endsWith('.rtf');
        });

        if (files.length === 0) {
            alert("Tidak ada file Excel (.xlsx / .xls), .csv, atau Word (.docx / .doc) yang valid ditemukan di dalam folder / pilihan!");
            return;
        }

        importCancelled = false;
        importRunning = true;
        setImportProgress(true, `Menyiapkan ${files.length} file…`, 0);
        if (typeof window.showToast === 'function') {
            window.showToast(`Membaca ${files.length} file Surat Jalan...`, "info");
        }

        const allRows = [];
        let successCount = 0;
        let failCount = 0;
        const failedFiles = [];
        const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

        // Fetch the customer master once for the whole batch. Previously every
        // single file triggered another full customer database read.
        let sharedAdminLookup;
        try {
            if (typeof window.getCustomerAdminSJLookup === 'function') {
                sharedAdminLookup = await window.getCustomerAdminSJLookup();
            }
        } catch (lookupError) {
            console.warn('Master Admin SJ tidak dapat dimuat; import tetap berjalan tanpa lookup:', lookupError);
            sharedAdminLookup = null;
        }
        if (sharedAdminLookup === undefined) sharedAdminLookup = null;
        if (importCancelled) {
            importRunning = false;
            setImportProgress(false);
            if (typeof window.showToast === 'function') window.showToast('Import dibatalkan.', 'info');
            return;
        }

        for (let i = 0; i < files.length; i++) {
            if (importCancelled) break;
            const f = files[i];
            setImportProgress(true, `Membaca file ${i + 1}/${files.length}: ${f.name} · ${allRows.length} SJ terbaca`, (i / files.length) * 100);
            try {
                const name = (f.name || '').toLowerCase().trim();
                let rows = [];
                if (name.endsWith('.docx') || name.endsWith('.doc') || name.endsWith('.docm') || name.endsWith('.rtf') || name.endsWith('.dotx') || name.endsWith('.dot')) {
                    rows = await parseWordFile(f);
                } else {
                    rows = await parseExcelFile(f, sharedAdminLookup);
                }
                if (Array.isArray(rows) && rows.length > 0) {
                    for (const row of rows) {
                        row.sourceFile = f.name;
                        row.rowIndex = allRows.length + 1;
                        allRows.push(row);
                    }
                    successCount++;
                }
            } catch (err) {
                console.warn(`Gagal membaca file "${f.name}":`, err);
                failCount++;
                failedFiles.push(`${f.name} (${err?.message || 'error'})`);
            }
            await yieldToUI();
        }

        const elapsedMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);
        importRunning = false;
        setImportProgress(false);
        window.lastSJImportReport = {fileCount:files.length, successCount, failCount, rowCount:allRows.length, failedFiles, elapsedMs, cancelled:importCancelled};

        if (importCancelled) {
            if (typeof window.showToast === 'function') {
                window.showToast(`Import dibatalkan setelah ${allRows.length} SJ dari ${successCount} file.`, 'info');
            }
            return;
        }
        if (window.WTRACK_LOCAL_SANDBOX && failCount) {
            alert(`${failCount} dari ${files.length} file gagal dibaca: ${failedFiles.slice(0, 10).join(', ')}. Periksa jumlah SJ di preview sebelum menyimpan.`);
        }
        if (allRows.length === 0) {
            alert("Tidak ada data Surat Jalan yang dapat dibaca dari file-file tersebut!");
            return;
        }

        parsedPreviewList = allRows;
        openImportPreviewModal(allRows);

        if (typeof window.showToast === 'function') {
            window.showToast(`✅ Berhasil memuat total ${allRows.length} Surat Jalan dari ${successCount} file dalam ${(elapsedMs / 1000).toFixed(1)} detik!`, "success");
        }
    }

    // Listener change pada input file biasa (bisa 1 atau banyak file)
    function handleExcelFileSelected(event) {
        const files = event.target.files;
        if (!files || files.length === 0) return;

        processMultipleExcelFiles(files).finally(() => {
            event.target.value = '';
        });
    }

    // Listener change pada input folder (webkitdirectory)
    function handleExcelFolderSelected(event) {
        const files = event.target.files;
        if (!files || files.length === 0) return;

        processMultipleExcelFiles(files).finally(() => {
            event.target.value = '';
        });
    }

    // Fungsi Generator Uji Coba Langsung Format Wellen Print (Gambar 1 dari User)
    function generateWellenSampleData() {
        const todayDate = new Date();
        const defaultDateFolder = todayDate.toISOString().slice(0, 10);
        return [
            {
                rowIndex: 1,
                sjNumber: `SJ/${todayDate.getFullYear()}/${String(todayDate.getMonth()+1).padStart(2,'0')}/0101`,
                shortCode: generateUniqueCode(),
                clientName: 'WELLEN DM',
                customer: 'WELLEN DM',
                address: 'Jl. Palmerah Barat No. 29, Palmerah, Jakarta Barat',
                region: 'Jakarta Barat',
                namaBarang: 'SATIN SILKY _ FLAG BANNER _',
                itemsSummary: 'SATIN SILKY _ FLAG BANNER _ | Uk: 7.00 x 0.90 | Qty: 2 Pcs',
                qty: '2 Pcs',
                picPhone: '0812-9876-1111',
                originBranch: 'pusat',
                deadline: '17:00 WIB',
                spkNumber: 'SPK-SUBLIME-001',
                dateFolder: defaultDateFolder,
                machine: 'SUBLIME',
                ukuran: '7.00 x 0.90',
                finishing: 'ORBRAS KELILING'
            },
            {
                rowIndex: 2,
                sjNumber: `SJ/${todayDate.getFullYear()}/${String(todayDate.getMonth()+1).padStart(2,'0')}/0102`,
                shortCode: generateUniqueCode(),
                clientName: 'WELLEN DM',
                customer: 'WELLEN DM',
                address: 'Ruko Tangcity Mall Blok A-08, Cikokol, Tangerang',
                region: 'Tangerang',
                namaBarang: 'MIKA BENING 0.3 MM ( CETAK DEPAN ) - POSM - DST1040',
                itemsSummary: 'MIKA BENING 0.3 MM ( CETAK DEPAN ) - POSM - DST1040 | Uk: 0.13 x 0.20 | Qty: 2 Pcs',
                qty: '2 Pcs',
                picPhone: '0813-8877-2222',
                originBranch: 'cikokol', // Ditugaskan ke Cikokol
                deadline: '15:30 WIB',
                spkNumber: 'SPK-SWISSQ-002',
                dateFolder: defaultDateFolder,
                machine: 'SWISSQ',
                ukuran: '0.13 x 0.20',
                finishing: 'POTONG BENTUK + REL TEKUK'
            },
            {
                rowIndex: 3,
                sjNumber: `SJ/${todayDate.getFullYear()}/${String(todayDate.getMonth()+1).padStart(2,'0')}/0103`,
                shortCode: generateUniqueCode(),
                clientName: 'WELLEN DM',
                customer: 'WELLEN DM',
                address: 'Gedung Menara Batavia, Jl. KH Mas Mansyur, Jakarta Pusat',
                region: 'Jakarta Pusat',
                namaBarang: 'X BANNER ALB LAM DOFF _ BENDERA _',
                itemsSummary: 'X BANNER ALB LAM DOFF _ BENDERA _ | Uk: 1.00 x 1.00 | Qty: 2 Pcs',
                qty: '2 Pcs',
                picPhone: '0812-3344-5566',
                originBranch: 'pusat',
                deadline: '16:00 WIB',
                spkNumber: 'SPK-INDOOR-003',
                dateFolder: defaultDateFolder,
                machine: 'INDOOR',
                ukuran: '1.00 x 1.00',
                finishing: 'FINISHING X BANNER'
            },
            {
                rowIndex: 4,
                sjNumber: `SJ/${todayDate.getFullYear()}/${String(todayDate.getMonth()+1).padStart(2,'0')}/0104`,
                shortCode: generateUniqueCode(),
                clientName: 'WELLEN DM',
                customer: 'WELLEN DM',
                address: 'Gedung Cyber 2 Lt. 15, Jl. HR Rasuna Said, Kuningan, Jakarta Selatan',
                region: 'Jakarta Selatan',
                namaBarang: 'KARTU NAMA FANCY POTONG BENTUK 1 MUKA _ WELLEN _',
                itemsSummary: 'KARTU NAMA FANCY POTONG BENTUK 1 MUKA _ WELLEN _ | Uk: 1.00 x 1.00 | Qty: 1 Pcs',
                qty: '1 Pcs',
                picPhone: '0815-7788-9900',
                originBranch: 'pusat',
                deadline: '18:00 WIB',
                spkNumber: 'SPK-A3-004',
                dateFolder: defaultDateFolder,
                machine: 'A3',
                ukuran: '1.00 x 1.00',
                finishing: 'POTONG PAS GARIS/KRIS'
            },
            {
                rowIndex: 5,
                sjNumber: `SJ/${todayDate.getFullYear()}/${String(todayDate.getMonth()+1).padStart(2,'0')}/0105`,
                shortCode: generateUniqueCode(),
                clientName: 'WELLEN DM',
                customer: 'WELLEN DM',
                address: 'Kawasan Industri Jatake Blok C-10, Tangerang',
                region: 'Tangerang',
                namaBarang: 'FF CHINA 280 GR _ HARI KEMERDEKAAN _',
                itemsSummary: 'FF CHINA 280 GR _ HARI KEMERDEKAAN _ | Uk: 1.00 x 3.00 | Qty: 1 Pcs',
                qty: '1 Pcs',
                picPhone: '0811-2233-4455',
                originBranch: 'cikokol', // Ditugaskan ke Cikokol
                deadline: '14:00 WIB',
                spkNumber: 'SPK-OUTDOOR-005',
                dateFolder: defaultDateFolder,
                machine: 'OUTDOOR',
                ukuran: '1.00 x 3.00',
                finishing: 'SELONGSONG SPASI _ MA POJOK-POJOK'
            }
        ];
    }

    // Handler Test Import Format Wellen (Bisa untuk SJ atau SPK)
    function testWellenSampleImport(mode = 'sj') {
        const samples = generateWellenSampleData();
        if (mode === 'sj') {
            parsedPreviewList = samples;
            openImportPreviewModal(samples);
            if (typeof window.showToast === 'function') {
                window.showToast("🧪 Contoh format Wellen Print (Gambar 1) berhasil dimuat ke Preview Surat Jalan!", "success");
            }
        } else {
            // Render ke modal preview SPK via spkManager
            if (window.spkManager && typeof window.spkManager.setSPKPreviewData === 'function') {
                window.spkManager.setSPKPreviewData(samples);
            }
            openSPKImportModal();
            if (typeof window.showToast === 'function') {
                window.showToast("🧪 Contoh format SPK Wellen Print (Gambar 1) berhasil dimuat ke Antrian SPK!", "success");
            }
        }
    }

    // Fungsi Generator Uji Coba Langsung Format Surat Jalan Word Wellen Print (Gambar 2 User: SJ-1126-00248)
    function generateWellenWordSampleData() {
        const todayDate = new Date();
        const defaultDateFolder = todayDate.toISOString().slice(0, 10);
        const shortCode = generateUniqueCode();

        const items = [
            { no: '1', nama: 'STICKER RITRAMA VYNIL LAMINATING DOFF STICKER VOUCHER STANDING POSTER', ukuran: '0.15 x 0.04', qty: '1 Pcs', qtyNum: 1 },
            { no: '2', nama: 'STICKER RITRAMA VYNIL LAMINATING DOFF STICKER VOUCHER PONY', ukuran: '0.19 x 0.18', qty: '1 Pcs', qtyNum: 1 },
            { no: '3', nama: 'STICKER RITRAMA VYNIL LAMINATING DOFF STICKER VOUCHER ATTRACTOR', ukuran: '0.24 x 0.07', qty: '1 Pcs', qtyNum: 1 },
            { no: '4', nama: 'FF KOREA 440 GR L BANNER PWP_1 SET', ukuran: '0.34 x 0.60', qty: '2 Pcs', qtyNum: 2 },
            { no: '5', nama: 'IMPRABOARD 5 MM 1 SISI FLOOR PALET', ukuran: '1.80 x 0.30', qty: '1 Pcs', qtyNum: 1 },
            { no: '6', nama: 'IMPRABOARD 5 MM 1 SISI FLOOR PALET VER DEPAN', ukuran: '0.90 x 0.22', qty: '1 Pcs', qtyNum: 1 },
            { no: '7', nama: 'WHITE PAPER BOARD 5 MM 1 SISI CALLOUT TAS - LIPAT_2 FILE@1 PCS', ukuran: '0.25 x 0.30', qty: '2 Pcs', qtyNum: 2 },
            { no: '8', nama: 'IMPRABOARD 5 MM 1 SISI POLAROID KOPER', ukuran: '0.40 x 0.35', qty: '1 Pcs', qtyNum: 1 },
            { no: '9', nama: 'WHITE PAPER BOARD 5 MM 1 SISI FOTO TRAVEL', ukuran: '0.12 x 0.25', qty: '1 Pcs', qtyNum: 1 },
            { no: '10', nama: 'IMPRABOARD 5 MM 1 SISI POLAROID FANS', ukuran: '0.40 x 0.54', qty: '1 Pcs', qtyNum: 1 },
            { no: '11', nama: 'WHITE PAPER BOARD 5 MM 1 SISI FOTO FANS', ukuran: '0.18 x 0.32', qty: '1 Pcs', qtyNum: 1 },
            { no: '12', nama: 'WHITE PAPER BOARD 5 MM 1 SISI CAKUPAN AREA', ukuran: '0.30 x 0.30', qty: '1 Pcs', qtyNum: 1 },
            { no: '13', nama: 'IMPRABOARD 5 MM 1 SISI POLAROID CAMPING', ukuran: '0.55 x 0.48', qty: '1 Pcs', qtyNum: 1 }
        ];

        const totalQty = 16;
        const address = 'AZKO MARGO CITY MALL DEPOK';
        const clientName = 'PT ASPIRASI HIDUP INDONESIA TBK';
        const region = detectRegion(address, clientName);

        const itemsSummary = items.map(it => `${it.no}. ${it.nama} (Size: ${it.ukuran} | Qty: ${it.qty})`).join(' | ');

        return [{
            rowIndex: 1,
            sjNumber: 'SJ-1126-00248',
            shortCode: shortCode,
            clientName: clientName,
            customer: clientName,
            address: address,
            region: region, // Depok
            namaBarang: `13 Items Cetakan (Total ${totalQty} Pcs)`,
            ukuran: 'Multi Size',
            qty: `${totalQty} Pcs`,
            finishing: '-',
            itemsSummary: itemsSummary,
            picPhone: 'DEWI',
            originBranch: 'pusat',
            deadline: '17:00 WIB',
            spkNumber: 'WPP 1126-300252',
            dateFolder: defaultDateFolder,
            machine: 'Digital Print',
            items: items,
            sourceFile: 'SJ-1126-00248_AZKO_MARGO_CITY_DEPOK.docx',
            sourceType: 'word_docx'
        }];
    }

    // Handler Uji Coba Format Word Surat Jalan
    function testWellenWordSampleImport() {
        const samples = generateWellenWordSampleData();
        parsedPreviewList = samples;
        openImportPreviewModal(samples);
        if (typeof window.showToast === 'function') {
            window.showToast("📄 Contoh Surat Jalan Word Wellen Print (SJ-1126-00248) berhasil dimuat ke Preview!", "success");
        }
    }

    // Buka Modal Import SJ
    function openSJImportModal() {
        const modalEl = document.getElementById('modal-sj-import-preview');
        if (modalEl && typeof bootstrap !== 'undefined') {
            const bsModal = bootstrap.Modal.getOrCreateInstance(modalEl);
            bsModal.show();
        }
    }

    // Buka Modal Import SPK (Selalu mulai dengan tampilan clean saat buka baru)
    function openSPKImportModal() {
        if (window.spkManager && typeof window.spkManager.resetSPKImportPreview === 'function') {
            window.spkManager.resetSPKImportPreview();
        }
        const modalEl = document.getElementById('modal-spk-import-preview');
        if (modalEl && typeof bootstrap !== 'undefined') {
            const bsModal = bootstrap.Modal.getOrCreateInstance(modalEl);
            bsModal.show();
        }
    }

    // Commit SPK dari Preview ke Antrian SPK dan Sinkronkan ke SPK Manager
    function commitSPKImportPreview() {
        if (window.spkManager && typeof window.spkManager.commitSPKImportPreview === 'function') {
            return window.spkManager.commitSPKImportPreview();
        }
        const samples = generateWellenSampleData();
        const branchSelects = document.querySelectorAll('.spk-preview-branch-select');
        branchSelects.forEach((sel, idx) => {
            if (samples[idx]) samples[idx].originBranch = sel.value;
        });

        samples.forEach(s => {
            const spkItem = {
                spkId: s.spkNumber,
                id: s.spkNumber,
                spkNumber: s.spkNumber,
                clientName: s.clientName,
                customer: s.clientName,
                alamatKlien: s.address,
                address: s.address,
                jobTitle: s.itemsSummary.split('|')[0].trim(),
                namaProduk: s.itemsSummary.split('|')[0].trim(),
                specs: `Size: ${s.ukuran} | Fin: ${s.finishing}`,
                qty: s.qty,
                machineName: s.machine,
                productionBranch: s.originBranch,
                branch: s.originBranch,
                productionStatus: (s.originBranch === 'cikokol') ? 'printing' : 'received',
                jobReceivedAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + " WIB",
                deadlineAt: s.deadline,
                linkedSjId: ""
            };
            if (window.spkOrdersList) {
                window.spkOrdersList.unshift(spkItem);
            }
        });

        const modalEl = document.getElementById('modal-spk-import-preview');
        if (modalEl && typeof bootstrap !== 'undefined') {
            const bsModal = bootstrap.Modal.getInstance(modalEl);
            if (bsModal) bsModal.hide();
        }

        if (typeof window.showToast === 'function') {
            window.showToast(`✅ Berhasil menambahkan ${samples.length} pekerjaan SPK ke antrian produksi!`);
        }

        // Beralih ke view SPK agar user langsung melihat hasilnya
        if (typeof window.switchTab === 'function') {
            window.switchTab('spk');
        }
    }

    // Data Contoh Realistis dari Hasil Foto Uploadan / Arsip PoD Surat Jalan Wellen Print
    function generatePoDSampleData() {
        const todayDate = new Date();
        const dateFolder = todayDate.toISOString().slice(0, 10);
        return [
            {
                rowIndex: 1,
                sjNumber: `SJ/${todayDate.getFullYear()}/${String(todayDate.getMonth()+1).padStart(2,'0')}/0201`,
                shortCode: generateUniqueCode(),
                clientName: 'PT MAYORA INDAH TBK',
                customer: 'PT MAYORA INDAH TBK',
                address: 'Jl. Tomang Raya No. 21-23, Tomang, Grogol Petamburan, Jakarta Barat',
                region: 'Jakarta Barat',
                namaBarang: 'Brosur Torabika Creamy Latte A4 Art Paper 150gr',
                itemsSummary: 'Brosur Torabika Creamy Latte A4 Art Paper 150gr | Uk: 21 x 29.7 cm | Qty: 5000 Lembar',
                qty: '5000 Lembar',
                picPhone: '0812-1122-3344 (Bpk. Anton)',
                originBranch: 'pusat',
                deadline: '16:00 WIB',
                spkNumber: 'SPK-MYR-2026-001',
                dateFolder: dateFolder,
                machine: 'A3 Digital',
                ukuran: '21 x 29.7 cm',
                finishing: 'Laminasi Doff + Lipat 3'
            },
            {
                rowIndex: 2,
                sjNumber: `SJ/${todayDate.getFullYear()}/${String(todayDate.getMonth()+1).padStart(2,'0')}/0202`,
                shortCode: generateUniqueCode(),
                clientName: 'PT PARAGON TECHNOLOGY (WARDAH)',
                customer: 'PT PARAGON TECHNOLOGY (WARDAH)',
                address: 'Kawasan Industri Jatake Blok C-10, Tangerang',
                region: 'Tangerang',
                namaBarang: 'Floor Display Standee Acrylic Wardah Exclusive Matte',
                itemsSummary: 'Floor Display Standee Acrylic Wardah Exclusive Matte | Uk: 60 x 160 cm | Qty: 15 Set',
                qty: '15 Set',
                picPhone: '0813-9988-7766 (Ibu Rina)',
                originBranch: 'cikokol', // Dicetak & dikirim dari Cabang Cikokol
                deadline: '14:30 WIB',
                spkNumber: 'SPK-WRD-2026-002',
                dateFolder: dateFolder,
                machine: 'SWISSQ',
                ukuran: '60 x 160 cm',
                finishing: 'Cutting Die Cut + Rel Tekuk'
            },
            {
                rowIndex: 3,
                sjNumber: `SJ/${todayDate.getFullYear()}/${String(todayDate.getMonth()+1).padStart(2,'0')}/0203`,
                shortCode: generateUniqueCode(),
                clientName: 'SHOPEE INDONESIA',
                customer: 'SHOPEE INDONESIA',
                address: 'Pacific Century Place Lt. 26, SCBD Kav. 52-53, Jl. Jend. Sudirman, Jakarta Selatan',
                region: 'Jakarta Selatan',
                namaBarang: 'Backdrop Event 11.11 Promo Big Sale Flexi Korea 440gr',
                itemsSummary: 'Backdrop Event 11.11 Promo Big Sale Flexi Korea 440gr | Uk: 6.00 x 3.00 m | Qty: 2 Pcs',
                qty: '2 Pcs',
                picPhone: '0818-4455-6677 (Tim Event Shopee)',
                originBranch: 'pusat',
                deadline: '17:00 WIB',
                spkNumber: 'SPK-SHP-2026-003',
                dateFolder: dateFolder,
                machine: 'OUTDOOR',
                ukuran: '6.00 x 3.00 m',
                finishing: 'Selongsong + Mata Ayam'
            },
            {
                rowIndex: 4,
                sjNumber: `SJ/${todayDate.getFullYear()}/${String(todayDate.getMonth()+1).padStart(2,'0')}/0204`,
                shortCode: generateUniqueCode(),
                clientName: 'WELLEN DM (INTERNAL CIKOKOL)',
                customer: 'WELLEN DM (INTERNAL CIKOKOL)',
                address: 'Ruko Tangcity Mall Blok A-08, Jl. Jend. Sudirman, Cikokol, Tangerang',
                region: 'Tangerang',
                namaBarang: 'Satin Silky Flag Banner Event Wellen & X-Banner Albatros',
                itemsSummary: 'Satin Silky Flag Banner Event Wellen & X-Banner Albatros | Uk: 7.00 x 0.90 m | Qty: 4 Set',
                qty: '4 Set',
                picPhone: '0811-2233-4455 (Admin Cikokol)',
                originBranch: 'cikokol', // Dicetak di Cikokol
                deadline: '13:00 WIB',
                spkNumber: 'SPK-WDM-2026-004',
                dateFolder: dateFolder,
                machine: 'SUBLIME',
                ukuran: '7.00 x 0.90 m',
                finishing: 'Obras Keliling + Selongsong Tiang'
            },
            {
                rowIndex: 5,
                sjNumber: `SJ/${todayDate.getFullYear()}/${String(todayDate.getMonth()+1).padStart(2,'0')}/0205`,
                shortCode: generateUniqueCode(),
                clientName: 'PT BANK CENTRAL ASIA TBK (BCA)',
                customer: 'PT BANK CENTRAL ASIA TBK (BCA)',
                address: 'Menara BCA Lt. 32, Grand Indonesia, Jl. MH Thamrin No. 1, Jakarta Pusat',
                region: 'Jakarta Pusat',
                namaBarang: 'Tent Card Akrilik Meja Promosi Tabungan Tahapan',
                itemsSummary: 'Tent Card Akrilik Meja Promosi Tabungan Tahapan | Uk: 10 x 15 cm | Qty: 150 Pcs',
                qty: '150 Pcs',
                picPhone: '0812-7788-9911 (Bpk. Denny BCA)',
                originBranch: 'pusat',
                deadline: '18:00 WIB',
                spkNumber: 'SPK-BCA-2026-005',
                dateFolder: dateFolder,
                machine: 'INDOOR',
                ukuran: '10 x 15 cm',
                finishing: 'Cetak Mirror + Tempel Akrilik'
            }
        ];
    }

    // Unduh Template Excel Resmi Surat Jalan Wellen (.xlsx)
    function downloadSJExcelTemplate() {
        if (typeof XLSX === 'undefined') {
            return alert("Pustaka SheetJS belum siap di halaman!");
        }

        const templateData = [
            {
                "No Surat Jalan": "SJ/2026/11/0001",
                "Tanggal": new Date().toISOString().split('T')[0],
                "No SPK / PO": "SPK-WL-001",
                "Customer / Klien": "PT MAYORA INDAH TBK",
                "Alamat Pengiriman Lengkap": "Jl. Tomang Raya No. 21-23, Tomang, Grogol Petamburan, Jakarta Barat",
                "PIC & Telepon": "Bpk. Anton (0812-1122-3344)",
                "Wilayah": "Jakarta Barat",
                "Nama Barang / Pekerjaan": "Brosur Torabika Creamy Latte A4 Art Paper 150gr",
                "Ukuran": "21 x 29.7 cm",
                "Qty": 5000,
                "Satuan": "Lembar",
                "Finishing": "Laminasi Doff 2 Sisi + Lipat 3",
                "Mesin Cetak": "A3 Digital",
                "Lokasi Cetak (Pusat / Cikokol)": "Pusat",
                "Catatan / Koli": "10 Box (Packing Rapih)"
            },
            {
                "No Surat Jalan": "SJ/2026/11/0002",
                "Tanggal": new Date().toISOString().split('T')[0],
                "No SPK / PO": "SPK-WL-002",
                "Customer / Klien": "PT PARAGON TECHNOLOGY (WARDAH)",
                "Alamat Pengiriman Lengkap": "Kawasan Industri Jatake Blok C-10, Tangerang",
                "PIC & Telepon": "Ibu Rina (0813-9988-7766)",
                "Wilayah": "Tangerang",
                "Nama Barang / Pekerjaan": "Floor Display Standee Acrylic Wardah Exclusive Matte",
                "Ukuran": "60 x 160 cm",
                "Qty": 15,
                "Satuan": "Set",
                "Finishing": "Cutting Die Cut + Rel Tekuk",
                "Mesin Cetak": "SwissQ",
                "Lokasi Cetak (Pusat / Cikokol)": "Cikokol",
                "Catatan / Koli": "3 Koli Besar"
            },
            {
                "No Surat Jalan": "SJ/2026/11/0003",
                "Tanggal": new Date().toISOString().split('T')[0],
                "No SPK / PO": "SPK-WL-003",
                "Customer / Klien": "SHOPEE INDONESIA",
                "Alamat Pengiriman Lengkap": "Pacific Century Place Lt. 26, SCBD, Jl. Jend. Sudirman, Jakarta Selatan",
                "PIC & Telepon": "Tim Event (0818-4455-6677)",
                "Wilayah": "Jakarta Selatan",
                "Nama Barang / Pekerjaan": "Backdrop Event 11.11 Promo Big Sale Flexi Korea 440gr",
                "Ukuran": "6.00 x 3.00 m",
                "Qty": 2,
                "Satuan": "Pcs",
                "Finishing": "Selongsong Atas Bawah + Mata Ayam",
                "Mesin Cetak": "Outdoor",
                "Lokasi Cetak (Pusat / Cikokol)": "Pusat",
                "Catatan / Koli": "Gulungan Tabung"
            },
            {
                "No Surat Jalan": "SJ/2026/11/0004",
                "Tanggal": new Date().toISOString().split('T')[0],
                "No SPK / PO": "SPK-WL-004",
                "Customer / Klien": "WELLEN DM",
                "Alamat Pengiriman Lengkap": "Ruko Tangcity Mall Blok A-08, Cikokol, Tangerang",
                "PIC & Telepon": "Admin Cikokol (0811-2233-4455)",
                "Wilayah": "Tangerang",
                "Nama Barang / Pekerjaan": "Satin Silky Flag Banner Event Wellen",
                "Ukuran": "7.00 x 0.90 m",
                "Qty": 2,
                "Satuan": "Set",
                "Finishing": "Obras Keliling + Selongsong Tiang",
                "Mesin Cetak": "Sublime",
                "Lokasi Cetak (Pusat / Cikokol)": "Cikokol",
                "Catatan / Koli": "1 Koli"
            },
            {
                "No Surat Jalan": "SJ/2026/11/0005",
                "Tanggal": new Date().toISOString().split('T')[0],
                "No SPK / PO": "SPK-WL-005",
                "Customer / Klien": "PT BANK CENTRAL ASIA TBK",
                "Alamat Pengiriman Lengkap": "Menara BCA Lt. 32, Grand Indonesia, Jl. MH Thamrin No. 1, Jakarta Pusat",
                "PIC & Telepon": "Bpk. Denny (0812-7788-9911)",
                "Wilayah": "Jakarta Pusat",
                "Nama Barang / Pekerjaan": "Tent Card Akrilik Meja Promosi Tabungan Tahapan",
                "Ukuran": "10 x 15 cm",
                "Qty": 150,
                "Satuan": "Pcs",
                "Finishing": "Cetak Mirror + Tempel Akrilik Bening 2mm",
                "Mesin Cetak": "Indoor",
                "Lokasi Cetak (Pusat / Cikokol)": "Pusat",
                "Catatan / Koli": "2 Dus"
            }
        ];

        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(templateData);

        // Atur lebar kolom agar cantik dan mudah dibaca
        ws['!cols'] = [
            { wch: 18 }, // No SJ
            { wch: 12 }, // Tanggal
            { wch: 15 }, // No SPK / PO
            { wch: 30 }, // Customer
            { wch: 45 }, // Alamat
            { wch: 25 }, // PIC
            { wch: 16 }, // Wilayah
            { wch: 35 }, // Nama Barang
            { wch: 15 }, // Ukuran
            { wch: 8 },  // Qty
            { wch: 10 }, // Satuan
            { wch: 25 }, // Finishing
            { wch: 15 }, // Mesin Cetak
            { wch: 20 }, // Lokasi Cetak
            { wch: 20 }  // Catatan
        ];

        XLSX.utils.book_append_sheet(wb, ws, "Template_Surat_Jalan");
        XLSX.writeFile(wb, "Template_Import_Surat_Jalan_Wellen_Print.xlsx");

        if (typeof window.showToast === 'function') {
            window.showToast("📥 Template Excel Surat Jalan Wellen Print berhasil diunduh!", "success");
        }
    }

    // Muat Contoh PoD Surat Jalan ke Layar Preview
    function loadPoDSampleToPreview() {
        const podData = generatePoDSampleData();
        parsedPreviewList = podData;
        openImportPreviewModal(podData);
        if (typeof window.showToast === 'function') {
            window.showToast("📄 Contoh Format Fisik Surat Jalan (PoD Wellen) berhasil dimuat!", "success");
        }
    }

    // Pasang helper ke window global
    window.openSJImportModal = openSJImportModal;
    window.openSPKImportModal = openSPKImportModal;
    window.testWellenSampleImport = testWellenSampleImport;
    window.testWellenWordSampleImport = testWellenWordSampleImport;
    window.generateWellenWordSampleData = generateWellenWordSampleData;
    window.parseWordFile = parseWordFile;
    window.commitSPKImportPreview = commitSPKImportPreview;
    window.downloadSJExcelTemplate = downloadSJExcelTemplate;
    window.loadPoDSampleToPreview = loadPoDSampleToPreview;

    // Export API ke global window
    const engineAPI = {
        JABODETABEK_REGIONS,
        detectRegion,
        detectRegionFromAddress: detectRegion,
        generateUniqueCode,
        parseExcelFile,
        parseWordFile,
        openImportPreviewModal,
        filterPreviewTable,
        schedulePreviewSearch,
        setPreviewPage,
        setPreviewPageSize,
        prevPreviewPage,
        nextPreviewPage,
        updatePreviewSelectionIndicators,
        updatePreviewRow,
        cancelImport,
        openSJImportModal,
        openSPKImportModal,
        testWellenSampleImport,
        testWellenWordSampleImport,
        generateWellenSampleData,
        generateWellenWordSampleData,
        generatePoDSampleData,
        downloadSJExcelTemplate,
        loadPoDSampleToPreview,
        commitSPKImportPreview,
        setBulkPrintBranch,
        toggleAllPreview,
        commitImportBatch,
        triggerExcelFileInput,
        handleExcelFileSelected,
        handleExcelFolderSelected,
        processMultipleExcelFiles,
        handleFileUpload: handleExcelFileSelected
    };

    window.sjImportEngine = engineAPI;
    window.SJImportEngine = engineAPI;

})(typeof window !== 'undefined' ? window : global);
