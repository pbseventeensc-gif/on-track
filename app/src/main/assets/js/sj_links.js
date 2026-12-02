/* Several Surat Jalan may belong to one physical delivery stop. */
(function (root) {
    'use strict';
    const clean = value => String(value || '').replace(/^#/, '').trim();
    function numbers(row) {
        const values = [row?.noSJ, row?.sjNumber, ...(row?.sjLinks || []).map(link => link.noSJ)];
        return [...new Map(values.map(clean).filter(value => value && value !== '-').map(value => [value.toUpperCase(), value])).values()];
    }
    function label(row, fallback) {
        return (numbers(row).length ? numbers(row) : numbers(fallback)).join(', ');
    }
    function append(destination, link) {
        const noSJ = clean(link.noSJ);
        if (!noSJ) throw new Error('Nomor SJ kosong.');
        if (numbers(destination).some(value => value.toUpperCase() === noSJ.toUpperCase())) throw new Error('SJ sudah tertaut ke tujuan ini.');
        const links = (destination.sjLinks || []).map(row => ({...row}));
        const primary = clean(destination.noSJ || destination.sjNumber);
        if (primary && !links.some(row => clean(row.noSJ).toUpperCase() === primary.toUpperCase())) {
            const previous = {noSJ: primary};
            for (const key of ['sjTripId', 'sjMatchedAt', 'sjMatchRule', 'storeId', 'clientId', 'adminSJ']) {
                if (destination[key] != null) previous[key] = destination[key];
            }
            links.unshift(previous);
        }
        links.push({...link, noSJ});
        destination.sjLinks = links;
        if (!primary) {
            destination.noSJ = noSJ;
            destination.sjNumber = noSJ;
            for (const key of ['sjTripId', 'sjMatchedAt', 'sjMatchRule']) {
                if (link[key] != null) destination[key] = link[key];
            }
        }
        if (!destination.adminSJ && link.adminSJ) destination.adminSJ = link.adminSJ;
        if (!destination.customer && link.source?.customer) destination.customer = link.source.customer;
        return destination;
    }
    function remove(destination, removeNumbers) {
        const removeSet = new Set(removeNumbers.map(value => clean(value).toUpperCase()));
        const removed = numbers(destination).filter(value => removeSet.has(value.toUpperCase()));
        if (!removed.length) return removed;
        const entries = (destination.sjLinks || []).map(link => ({...link}));
        for (const value of numbers(destination)) {
            if (!entries.some(link => clean(link.noSJ).toUpperCase() === value.toUpperCase())) {
                const legacy = {noSJ: value};
                for (const key of ['sjTripId', 'sjMatchedAt', 'sjMatchRule', 'storeId', 'clientId', 'adminSJ']) {
                    if (destination[key] != null) legacy[key] = destination[key];
                }
                entries.unshift(legacy);
            }
        }
        const remaining = entries.filter(link => !removeSet.has(clean(link.noSJ).toUpperCase()));
        const primary = remaining.find(link => clean(link.noSJ).toUpperCase() === clean(destination.noSJ || destination.sjNumber).toUpperCase()) || remaining[0];
        for (const key of ['noSJ', 'sjNumber', 'sjTripId', 'sjMatchedAt', 'sjMatchRule', 'sjLinks', 'sjIdentityStatus']) delete destination[key];
        if (primary) {
            destination.sjLinks = remaining;
            destination.noSJ = clean(primary.noSJ);
            destination.sjNumber = clean(primary.noSJ);
            for (const key of ['sjTripId', 'sjMatchedAt', 'sjMatchRule']) if (primary[key] != null) destination[key] = primary[key];
            if (remaining.some(link => link.identityStatus === 'needs-review')) destination.sjIdentityStatus = 'needs-review';
        }
        return removed;
    }
    const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    function sourceOf(pool) {
        const d = pool?.destinations?.[0] || {};
        return {customer: pool.customer || pool.clientName || d.customer || d.clientName || '',
            store: pool.storeDestination || d.storeDestination || d.locationName || pool.storeName || '',
            address: pool.address || d.address || ''};
    }
    function itemsText(pool) {
        const d = pool?.destinations?.[0] || {};
        const list = (Array.isArray(pool?.items) && pool.items.length ? pool.items : (Array.isArray(d.items) ? d.items : []))
            .map(item => String(item?.nama || item?.name || '').trim()).filter(Boolean);
        if (list.length) return list.join(' · ');
        return String(pool?.namaBarang || pool?.itemsSummary || d.itemsSummary || '').trim();
    }
    function expandAliases(value) {
        return String(value || '').normalize('NFKC').toLowerCase()
            .replace(/\bgyu[\s-]*kaku\b/g, 'gyukaku')
            .replace(/\bst\.?\s*moritz\b/g, 'stmoritz')
            .replace(/\beye\s*soul\b/g, 'eyesoul')
            .replace(/\bgrand\s*wisata\b/g, 'grandwisata')
            .replace(/\bgrand\s*lucky\b/g, 'grandlucky')
            .replace(/\btoys\s*kingdom\b/g, 'toyskingdom')
            .replace(/\bmolly\s*tea\b/g, 'mollytea')
            .replace(/\bpepper\s*lunch\b/g, 'pepperlunch')
            .replace(/\biron\s*sushi\b/g, 'ironsushi')
            .replace(/\bkappa\s*sushi\b/g, 'kappasushi')
            .replace(/\bkopi\s*nako\b/g, 'kopinako')
            .replace(/\blw\b/g, 'living world')
            .replace(/\blp\b/g, 'living plaza')
            .replace(/\bgancit\b/g, 'gandaria city')
            .replace(/\bpim\b/g, 'pondok indah mall')
            .replace(/\bcitos\b/g, 'cilandak town square')
            .replace(/\bkokas\b/g, 'kota kasablanka')
            .replace(/\bsmb\b/g, 'summarecon mall bekasi')
            .replace(/\bsms\b/g, 'summarecon mall serpong')
            .replace(/\bmoi\b/g, 'mall of indonesia')
            .replace(/\bmkg\b/g, 'mall kelapa gading')
            .replace(/\bjgc\b/g, 'jakarta garden city')
            .replace(/\bgt\s+tamini\b/g, 'green terrace tmii')
            .replace(/\btamini\b/g, 'tmii')
            .replace(/\bterace\b/g, 'terrace')
            .replace(/\bsurken\b/g, 'suryakencana')
            .replace(/\bsurya\s*kencana\b/g, 'suryakencana')
            .replace(/\bwr\.?\s+jambu\b/g, 'warung jambu')
            .replace(/\binf\b/g, 'informa')
            .replace(/\bie\b/g, 'informa electronics')
            .replace(/\belektronik\b/g, 'electronics')
            .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
    }
    function storeKey(value) {
        return normalize(String(value || '').split(',')[0].replace(/\bUP\s*:.*$/i, '').replace(/^\s*(?:STORE|TOKO)\s+/i, ''))
            .replace(/\bgyu kaku\b/g, 'gyukaku')
            .replace(/\blw\b/g, 'living world').replace(/\blp\b/g, 'living plaza');
    }
    function streetOf(address) {
        const match = String(address || '').match(/\b(?:jl\.?|jalan)\s+([^,]+)/i);
        if (!match) return null;
        const line = normalize(match[1]);
        const road = line.split(/\b(?:no|nomor|kav|km|blok|rt|rw|kec|kel)\b/)[0].trim();
        const number = line.match(/\b(?:no|nomor)\s*(\d+[a-z]?)/)?.[1] || '';
        return road ? {road, number} : null;
    }
    function matches(pool, target) {
        const source = sourceOf(pool);
        const sourceStore = storeKey(source.store), targetStore = storeKey(target.store || target.locationName);
        const sourceCustomer = normalize(source.customer), targetCustomer = normalize(target.customer || target.clientName);
        if (!sourceStore || sourceStore !== targetStore) return false;
        if (sourceCustomer && targetCustomer && sourceCustomer !== targetCustomer) return false;
        const from = streetOf(source.address), to = streetOf(target.address);
        if (from && to && (from.road !== to.road || (from.number && to.number && from.number !== to.number))) return false;
        if (sourceStore === storeKey(source.customer) && !(from && to)) return false;
        return true;
    }
    const BRANDS = new Set([
        'azko', 'neka', 'informa', 'selma', 'ataru', 'pendopo', 'eyesoul', 'toyskingdom',
        'chatime', 'gindaco', 'gyukaku', 'mollytea', 'erha', 'casebang', 'grandlucky',
        'miniso', 'kopinako', 'pepperlunch', 'ironsushi', 'kappasushi'
    ]);
    const STOP_WORDS = new Set([
        'store', 'toko', 'mall', 'plaza', 'living', 'world', 'city', 'square', 'park', 'garden',
        'indah', 'grand', 'raya', 'utara', 'selatan', 'barat', 'timur', 'pusat', 'baru', 'lama',
        'electronics', 'furniture', 'japanese', 'bbq', 'beauty', 'center', 'office', 'tower',
        'ruko', 'komp', 'gedung', 'graha', 'wisma', 'pt', 'cv', 'ud', 'tbk', 'indonesia',
        'internasional', 'international', 'retail', 'group', 'persada', 'mandiri', 'utama',
        'jaya', 'makmur', 'abadi', 'sejahtera', 'solusi', 'dinamika', 'kreasi', 'bangsa',
        'aspirasi', 'hidup', 'home', 'foods', 'beverages', 'toys', 'games', 'pixel', 'sumber',
        'prima', 'anugrah', 'aroma', 'tobacco', 'inovasi', 'pelengkap', 'seluler', 'jasmine',
        'journey', 'social', 'bella', 'amerta', 'otsuka', 'sayap', 'mas', 'visinema', 'pictures',
        'yili', 'dairy', 'nikki', 'super', 'bumi', 'berkah', 'boga', 'sadhana', 'ekapraya', 'amitra',
        'jakarta', 'bekasi', 'depok', 'bogor', 'tangerang', 'kota', 'kabupaten', 'kab', 'bks',
        'jawa', 'banten', 'daerah', 'khusus', 'ibukota', 'dki', 'jalan', 'jl', 'rt', 'rw', 'kec',
        'kecamatan', 'kel', 'kelurahan', 'no', 'nomor', 'blok', 'blk', 'kav', 'km', 'unit',
        'lantai', 'lt', 'floor', 'ug', 'gf', 'lg', 'ff', '1st', '2nd', '3rd', 'up', 'pak', 'bu',
        'bapak', 'ibu', 'karyawan', 'loading', 'dock', 'seberang', 'samping', 'dekat', 'lift',
        'di', 'ke', 'dan', 'atau', 'by', 'the', 'of', 'impraboard', 'sticker', 'stiker', 'vynil',
        'vinyl', 'ritrama', 'laminating', 'lam', 'doff', 'glossy', 'albatros', 'art', 'paper',
        'carton', 'pvc', 'board', 'foamboard', 'foam', 'korea', 'china', 'print', 'uv', 'muka',
        'sisi', 'pcs', 'pc', 'file', 'jadi', 'set', 'size', 'ukuran', 'qty', 'item', 'items',
        'cetakan', 'barang', 'polosan', 'polos', 'white', 'ink', 'mirror', 'backlite', 'jerman',
        'duratrans', 'canvas', 'dyma', 'banner', 'spanduk', 'poster', 'header', 'tripod',
        'bunting', 'tentcard', 'tencard', 'wobbler', 'signage', 'sign', 'frame', 'backdrop',
        'standing', 'hanging', 'pop', 'dudukan', 'alas', 'background', 'bg', 'shelving',
        'shelfinsert', 'kulit', 'jeruk', 'grey', 'greyout', 'blockout', 'transparan', 'clear',
        'ultra', 'photo', 'ivory', 'hvs', 'mika', 'bening', 'akrilik', 'corrugated', 'spanram',
        'lanyard', 'id', 'card', 'kartu', 'nama', 'brosur', 'flyer', 'voucher', 'menu', 'buku',
        'potong', 'bentuk', 'die', 'cut', 'lipat', 'rel', 'jilid', 'spiral', 'ongkos', 'cetak',
        'biaya', 'pemasangan', 'kirim', 'a3', 'a4', 'a5', '1a3', '2mk', '1muka', '2muka', 'cm',
        'mm', 'gr', 'gsm', 'penawaran', 'spesial', 'promo', 'kini', 'hadir'
    ]);
    const COMPANY_HINTS = [
        {match: /selera kreasi bangsa|tsuka|pastaria|legit/i, hints: ['tsuka', 'pastaria', 'legit', 'abdul', 'majid', 'cipete', 'tebet']},
        {match: /quadra dinamika/i, hints: ['quadra', 'aries']},
        {match: /prisma dinamika/i, hints: ['prisma', 'kedoya']},
        {match: /astro technologies/i, hints: ['astro', 'cibitung']},
        {match: /jasmine journey/i, hints: ['mollytea']},
        {match: /inovasi pelengkap seluler/i, hints: ['casebang']},
        {match: /foods beverages/i, hints: ['chatime', 'gindaco']},
        {match: /toys games/i, hints: ['toyskingdom']},
        {match: /erha clinic/i, hints: ['erha']}
    ];
    function matchTargets(pool, targets) {
        if (!pool || !Array.isArray(targets) || !targets.length) return [];
        const exact = targets.filter(target => matches(pool, target));
        if (exact.length) return exact;
        const source = sourceOf(pool);
        const store = source.store !== source.customer ? source.store : '';
        const items = itemsText(pool);
        const fullPool = expandAliases([store, source.address, source.customer, items].join(' '));
        const poolWords = fullPool.split(' ').filter(w => w.length >= 3 && !/^\d/.test(w));
        const poolBrands = [...new Set(poolWords.filter(w => BRANDS.has(w)))];
        const specificTokens = [...new Set(poolWords.filter(w => !STOP_WORDS.has(w) && !BRANDS.has(w)))];
        for (const rule of COMPANY_HINTS) {
            if (rule.match.test([source.customer, items, store].join(' '))) {
                for (const hint of rule.hints) {
                    if (BRANDS.has(hint)) { if (!poolBrands.includes(hint)) poolBrands.push(hint); }
                    else if (!specificTokens.includes(hint)) specificTokens.push(hint);
                }
            }
        }
        const sourceCustomer = normalize(source.customer);
        const fromStreet = streetOf(source.address);
        const hasElectronics = /\binforma electronics\b/.test(fullPool);
        const scored = [];
        for (const target of targets) {
            const targetStoreRaw = target.store || target.locationName || '';
            const targetCustomer = normalize(target.customer || target.clientName);
            if (sourceCustomer && targetCustomer && sourceCustomer !== targetCustomer) continue;
            const toStreet = streetOf(target.address);
            if (fromStreet && toStreet && (fromStreet.road !== toStreet.road || (fromStreet.number && toStreet.number && fromStreet.number !== toStreet.number))) continue;
            const tStore = expandAliases(targetStoreRaw);
            const tFull = expandAliases([targetStoreRaw, target.address, target.customer].join(' '));
            const tWords = new Set(tFull.split(' '));
            const tStoreWords = new Set(tStore.split(' '));
            const targetBrands = [...tStoreWords].filter(w => BRANDS.has(w));
            if (poolBrands.length && targetBrands.length && !targetBrands.some(b => poolBrands.includes(b))) continue;
            const brandHits = poolBrands.filter(b => tWords.has(b)).length;
            const specStoreHits = specificTokens.filter(tok => tStoreWords.has(tok)).length;
            const specAddrHits = specificTokens.filter(tok => !tStoreWords.has(tok) && tWords.has(tok)).length;
            if (!poolBrands.length && targetBrands.length && specStoreHits === 0) continue;
            const totalSpec = specStoreHits + specAddrHits;
            if (brandHits === 0 && totalSpec === 0) continue;
            if (poolBrands.length && specificTokens.length && brandHits > 0 && totalSpec === 0) continue;
            let score = brandHits * 20 + specStoreHits * 25 + specAddrHits * 10;
            if (poolBrands.includes('informa') && hasElectronics === /\binforma electronics\b/.test(tStore + ' ' + tFull)) score += 10;
            scored.push({target, score});
        }
        scored.sort((a, b) => b.score - a.score);
        if (!scored.length) return [];
        const topScore = scored[0].score;
        return scored.filter(entry => entry.score >= Math.max(20, topScore * 0.75)).map(entry => entry.target);
    }
    function autoPairs(pools, targets) {
        const result = [];
        for (const pool of pools) {
            const candidates = targets.filter(target => matches(pool, target));
            if (candidates.length === 1) result.push({pool, target: candidates[0]});
        }
        return result;
    }
    const api = {numbers, label, append, remove, sourceOf, itemsText, matches, matchTargets, autoPairs};
    root.SJLinks = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
