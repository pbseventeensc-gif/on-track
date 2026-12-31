const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('getPersonilCategory classifies Heri Alviano, Yusuf, and Ari Hermansyah as driver and Eri as kurir', () => {
    for (const appPath of ['js/app.js', 'public/js/app.js', 'app/src/main/assets/js/app.js']) {
        const src = fs.readFileSync(appPath, 'utf8');
        const masterStart = src.indexOf('const MASTER_COURIERS = [');
        const masterEnd = src.indexOf('function isPasarMingguAdmin(', masterStart);
        const normStart = src.indexOf('const COURIER_FLEET_MAPPING = {');
        const normEnd = src.indexOf('function isRecognizedCourier(', normStart);
        const catStart = src.indexOf('function getPersonilCategory(');
        const catEnd = src.indexOf('function monitorDayKey(', catStart);
        assert.ok(masterStart >= 0 && masterEnd > masterStart, `MASTER_COURIERS missing in ${appPath}`);
        assert.ok(normStart >= 0 && normEnd > normStart, `normalizeCourierIdentity missing in ${appPath}`);
        assert.ok(catStart >= 0 && catEnd > catStart, `getPersonilCategory missing in ${appPath}`);

        const ctx = vm.createContext({ window: {} });
        vm.runInContext(src.slice(masterStart, masterEnd), ctx);
        vm.runInContext(src.slice(normStart, normEnd), ctx);
        vm.runInContext(src.slice(catStart, catEnd), ctx);

        assert.equal(ctx.getPersonilCategory('heri', 'Heri Alviano'), 'driver');
        assert.equal(ctx.getPersonilCategory('BbPxNtrIVzfoPkguXYMYWmuOz8g2', 'Heri Alviano'), 'driver');
        assert.equal(ctx.getPersonilCategory('herialviano832@gmail.com', 'Heri'), 'driver');
        assert.equal(ctx.getPersonilCategory('yusuf', 'Yusuf'), 'driver');
        assert.equal(ctx.getPersonilCategory('ari_hermansyah', 'Ari'), 'driver');
        assert.equal(ctx.getPersonilCategory('eri', 'Eri'), 'kurir');
        assert.equal(ctx.getPersonilCategory('CkRWbGxehCfVOi4iMWvnm66W9NM2', 'Eri'), 'kurir');
    }
});

test('getCourierColor gives Heri Alviano #1D4ED8 without colliding with Eri #16A34A', () => {
    for (const appPath of ['js/app.js', 'public/js/app.js', 'app/src/main/assets/js/app.js']) {
        const src = fs.readFileSync(appPath, 'utf8');
        const start = src.indexOf('function getCourierColor(');
        const end = src.indexOf('function getCourierDisplayName(', start);
        assert.ok(start >= 0 && end > start, `getCourierColor missing in ${appPath}`);
        const ctx = vm.createContext({ window: {} });
        vm.runInContext(src.slice(start, end), ctx);
        assert.equal(ctx.getCourierColor('heri', 'Heri Alviano'), '#1D4ED8');
        assert.equal(ctx.getCourierColor('eri', 'Eri'), '#16A34A');
    }

    for (const mapsPath of ['js/maps.js', 'public/js/maps.js', 'app/src/main/assets/js/maps.js']) {
        const src = fs.readFileSync(mapsPath, 'utf8');
        const start = src.indexOf('window.getCourierColor = function(');
        const end = src.indexOf('};', start) + 2;
        assert.ok(start >= 0 && end > start, `window.getCourierColor missing in ${mapsPath}`);
        const ctx = vm.createContext({ window: {} });
        vm.runInContext(src.slice(start, end), ctx);
        assert.equal(ctx.window.getCourierColor('heri', 'Heri Alviano'), '#1D4ED8');
        assert.equal(ctx.window.getCourierColor('eri', 'Eri'), '#16A34A');
    }
});
