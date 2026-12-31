const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('Ari Hermansyah and Reizky JPEG photos exist in root, public, and Android assets', () => {
    const dirs = [
        'assets/couriers',
        'public/assets/couriers',
        'app/src/main/assets/assets/couriers'
    ];
    for (const dir of dirs) {
        for (const filename of ['AriHermansyah.jpeg', 'Reizky.jpeg']) {
            const fullPath = path.join(dir, filename);
            assert.ok(fs.existsSync(fullPath), `${fullPath} must exist`);
            const buf = fs.readFileSync(fullPath);
            assert.ok(buf.length > 1000, `${fullPath} must be non-empty`);
            assert.equal(buf[0], 0xff);
            assert.equal(buf[1], 0xd8);
        }
    }
});

test('Dashboard getCourierPhoto resolves Ari Hermansyah and Reizky without short-key collisions', () => {
    for (const appPath of ['js/app.js', 'public/js/app.js', 'app/src/main/assets/js/app.js']) {
        const src = fs.readFileSync(appPath, 'utf8');
        const mapStart = src.indexOf('const COURIER_PHOTO_MAP = {');
        const fnEnd = src.indexOf('function normalizeCourierIdentity(', mapStart);
        assert.ok(mapStart >= 0 && fnEnd > mapStart, `Could not locate COURIER_PHOTO_MAP in ${appPath}`);

        const ctx = vm.createContext({ window: {} });
        vm.runInContext(src.slice(mapStart, fnEnd), ctx);

        assert.equal(ctx.getCourierPhoto('VcYmCn9W98c16hFYGzoWtLJAdtj1', 'Ari'), '/assets/couriers/AriHermansyah.jpeg');
        assert.equal(ctx.getCourierPhoto('arihermansyah@gmail.com', 'Ari Hermansyah'), '/assets/couriers/AriHermansyah.jpeg');
        assert.equal(ctx.getCourierPhoto('ari_hermansyah', 'Ari'), '/assets/couriers/AriHermansyah.jpeg');

        assert.equal(ctx.getCourierPhoto('wDg4SHuLaXSMzJ21rr9OdH5JnVs2', 'Reizky'), '/assets/couriers/Reizky.jpeg');
        assert.equal(ctx.getCourierPhoto('reizky@gmail.com', 'Reizky'), '/assets/couriers/Reizky.jpeg');
        assert.equal(ctx.getCourierPhoto('reizky', 'Reizky'), '/assets/couriers/Reizky.jpeg');

        // Non-regression: short-key regex must prevent 'ari' colliding with 'Haris', and 'reizky' with 'Rizki'
        assert.equal(ctx.getCourierPhoto('uWA0dLFxj0MsGe3YXHuvHjg1GZs1', 'Haris'), '/assets/couriers/Haris.jpeg');
        assert.equal(ctx.getCourierPhoto('', 'Haris'), '/assets/couriers/Haris.jpeg');
        assert.equal(ctx.getCourierPhoto('gz9F6MqupoXEFTpOTJJ1aFjtSD52', 'Rizki'), '/assets/couriers/Rizki.jpeg');
    }
});

test('Courier app resolveCourierProfile and resolveOfficialAvatar resolve Ari Hermansyah and Reizky photos', () => {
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

        const ariByUid = ctx.resolveCourierProfile('arihermansyah@gmail.com', 'VcYmCn9W98c16hFYGzoWtLJAdtj1');
        assert.equal(ariByUid.avatar, 'assets/couriers/AriHermansyah.jpeg');
        assert.equal(ctx.resolveOfficialAvatar(ariByUid), 'assets/couriers/AriHermansyah.jpeg');

        const ariFallback = ctx.resolveCourierProfile('arihermansyah@gmail.com', '');
        assert.equal(ariFallback.avatar, 'assets/couriers/AriHermansyah.jpeg');

        const reizky = ctx.resolveCourierProfile('reizky@gmail.com', 'wDg4SHuLaXSMzJ21rr9OdH5JnVs2');
        assert.equal(reizky.avatar, 'assets/couriers/Reizky.jpeg');
        assert.equal(ctx.resolveOfficialAvatar(reizky), 'assets/couriers/Reizky.jpeg');
    }
});
