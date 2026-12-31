const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('Danang JPEG photo exists in root, public, and Android assets', () => {
    for (const dir of ['assets/couriers', 'public/assets/couriers', 'app/src/main/assets/assets/couriers']) {
        const fullPath = path.join(dir, 'Danang.jpeg');
        assert.ok(fs.existsSync(fullPath), `${fullPath} must exist`);
        const buf = fs.readFileSync(fullPath);
        assert.ok(buf.length > 1000, `${fullPath} must be non-empty`);
        assert.equal(buf[0], 0xff);
        assert.equal(buf[1], 0xd8);
    }
});

test('Dashboard getCourierPhoto resolves Danang static photo and prioritizes uploaded Firestore photoUrl', () => {
    for (const appPath of ['js/app.js', 'public/js/app.js', 'app/src/main/assets/js/app.js']) {
        const src = fs.readFileSync(appPath, 'utf8');
        const masterStart = src.indexOf('const MASTER_COURIERS = [');
        const masterEnd = src.indexOf('function isPasarMingguAdmin(', masterStart);
        const fleetStart = src.indexOf('const COURIER_FLEET_MAPPING = {');
        const fnEnd = src.indexOf('function isRecognizedCourier(', fleetStart);
        assert.ok(masterStart >= 0 && masterEnd > masterStart && fleetStart >= 0 && fnEnd > fleetStart, `Could not locate courier blocks in ${appPath}`);

        const registeredUsersObjects = {};
        const ctx = vm.createContext({
            window: {},
            registeredUsersObjects,
            currentUserRole: 'super_admin',
            currentUserBranchId: 'pusat',
            currentUserUid: 'pusat-superadmin',
            getCurrentUserEmail: () => 'hendri@wellenprint.com'
        });
        vm.runInContext(src.slice(masterStart, masterEnd), ctx);
        vm.runInContext(src.slice(fleetStart, fnEnd), ctx);

        assert.equal(ctx.getCourierPhoto('7RMaTApPjWTPVKpSToYtWARQeor2', 'Danang'), '/assets/couriers/Danang.jpeg');
        assert.equal(ctx.getCourierPhoto('danang', 'Danang'), '/assets/couriers/Danang.jpeg');

        const uploadedDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
        registeredUsersObjects['7RMaTApPjWTPVKpSToYtWARQeor2'] = {
            userId: '7RMaTApPjWTPVKpSToYtWARQeor2',
            name: 'Danang',
            photoUrl: uploadedDataUrl
        };
        assert.equal(ctx.getCourierPhoto('7RMaTApPjWTPVKpSToYtWARQeor2', 'Danang'), uploadedDataUrl);
        assert.equal(ctx.getCourierPhoto('danang', 'Danang'), uploadedDataUrl);

        delete registeredUsersObjects['7RMaTApPjWTPVKpSToYtWARQeor2'].photoUrl;
        assert.equal(ctx.getCourierPhoto('7RMaTApPjWTPVKpSToYtWARQeor2', 'Danang'), '/assets/couriers/Danang.jpeg');
    }
});

test('canManageCourierPhotos restricts photo upload strictly to Pusat super_admin', () => {
    const src = fs.readFileSync('js/app.js', 'utf8');
    const start = src.indexOf('function canManageCourierPhotos(');
    const end = src.indexOf('function getCourierPhoto(', start);
    assert.ok(start >= 0 && end > start, 'canManageCourierPhotos missing');

    const ctx = vm.createContext({
        window: {},
        isPasarMingguAdmin: (r, b) => String(r).includes('pasar_minggu') || r === 'purchasing' || (r === 'branch_admin' && b === 'pasar_minggu'),
        isCikokolAdmin: (r, b, u, e) => String(r).includes('cikokol') || (r === 'branch_admin' && b === 'cikokol') || e === 'admincikokol@gmail.com',
        isKawanLamaUser: (r) => String(r).includes('kawan_lama'),
        isPurchasingUser: (r) => r === 'purchasing'
    });
    vm.runInContext(src.slice(start, end), ctx);

    assert.equal(ctx.canManageCourierPhotos('super_admin', 'pusat', 'uid1', 'hendri@wellenprint.com'), true);
    assert.equal(ctx.canManageCourierPhotos('superadmin', 'all', 'uid1', 'admin@wellenprint.com'), true);
    assert.equal(ctx.canManageCourierPhotos('admin_pasar_minggu', 'pasar_minggu', 'uid2', 'adminpasming@gmail.com'), false);
    assert.equal(ctx.canManageCourierPhotos('admin_pasar_minggu_barang', 'pasar_minggu', 'uid3', 'adminlogistic@gmail.com'), false);
    assert.equal(ctx.canManageCourierPhotos('admin_pasar_minggu_faktur', 'pasar_minggu', 'uid4', 'adminfinance@gmail.com'), false);
    assert.equal(ctx.canManageCourierPhotos('purchasing', 'pasar_minggu', 'pHWTAEX1SpXx879UQITljiho35x1', 'adminpurchasing@gmail.com'), false);
    assert.equal(ctx.canManageCourierPhotos('admin_cikokol', 'cikokol', 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92', 'admincikokol@gmail.com'), false);
    assert.equal(ctx.canManageCourierPhotos('kawan_lama', 'pusat', 'uid5', 'kl@kawanlama.com'), false);
    assert.equal(ctx.canManageCourierPhotos('admin_logistik', 'pusat', 'uid6', 'logistik@wellenprint.com'), false);
});

test('Courier app resolves Danang static photo and prioritizes customPhotoUrl in resolveOfficialAvatar', () => {
    for (const kurirPath of ['kurir.html', 'public/kurir.html', 'app/src/main/assets/kurir.html']) {
        const src = fs.readFileSync(kurirPath, 'utf8');
        const listStart = src.indexOf('    const MASTER_COURIERS_LIST = [');
        const listEnd = src.indexOf('    const COMPANY_FLEET_VEHICLES', listStart);
        const fnStart = src.indexOf('    function resolveCourierProfile(', listEnd);
        const fnEnd = src.indexOf('    function findLoginCourierMatch(', fnStart);
        assert.ok(listStart >= 0 && listEnd > listStart && fnStart >= 0 && fnEnd > fnStart, `Markers missing in ${kurirPath}`);

        const ctx = vm.createContext({ window: undefined });
        vm.runInContext(src.slice(listStart, listEnd), ctx);
        vm.runInContext(src.slice(fnStart, fnEnd), ctx);

        const danang = ctx.resolveCourierProfile('danang@gmail.com', '7RMaTApPjWTPVKpSToYtWARQeor2');
        assert.equal(danang.avatar, 'assets/couriers/Danang.jpeg');
        assert.equal(ctx.resolveOfficialAvatar(danang), 'assets/couriers/Danang.jpeg');

        const uploadedDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
        danang.customPhotoUrl = uploadedDataUrl;
        assert.equal(ctx.resolveOfficialAvatar(danang), uploadedDataUrl);
    }
});

test('Dashboard settings HTML mirrors contain superadmin photo upload input and courier search input', () => {
    for (const htmlPath of ['index.html', 'public/index.html', 'app/src/main/assets/index.html']) {
        const html = fs.readFileSync(htmlPath, 'utf8');
        assert.match(html, /id="superadmin-courier-photo-input"/, htmlPath);
        assert.match(html, /id="manage-couriers-search"/, htmlPath);
    }
});
