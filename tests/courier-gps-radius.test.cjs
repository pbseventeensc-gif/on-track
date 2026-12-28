'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadValidator(mockPos, mockDist) {
  const html = fs.readFileSync(path.join(__dirname, '..', 'kurir.html'), 'utf8');
  const start = html.indexOf('    function recordGoodCourierFix(pos) {');
  const end = html.indexOf('    function formatRadiusLabel(r) {');
  assert.ok(start !== -1 && end !== -1, 'GPS block must exist in kurir.html');
  const snippet = html.slice(start, end);

  const context = {
    gpsConfig: { radius: 200, coords: null, lastGoodFix: null },
    masterShipments: [{ id: 'trip-1', latitude: -6.224, longitude: 106.842 }],
    getActiveGeofenceRadiusMeters: async () => 200,
    calcHaversineMeters: () => mockDist,
    navigator: {
      geolocation: {
        getCurrentPosition: (ok) => ok(mockPos),
      },
    },
    setTimeout,
    clearTimeout,
    Date,
    Number,
    Math,
    Promise,
    Error,
  };
  vm.createContext(context);
  vm.runInContext(snippet, context);
  return context.validateCourierPhotoRadius;
}

test('accurate outdoor GPS inside radius is allowed', async () => {
  const validate = loadValidator({ coords: { latitude: -6.224, longitude: 106.842, accuracy: 15 } }, 80);
  const res = await validate('trip-1');
  assert.equal(res.ok, true);
  assert.equal(res.weakGpsFallback, undefined);
});

test('accurate outdoor GPS outside radius is rejected', async () => {
  const validate = loadValidator({ coords: { latitude: -6.229, longitude: 106.848, accuracy: 15 } }, 500);
  const res = await validate('trip-1');
  assert.equal(res.ok, false);
  assert.match(res.error, /Terlalu jauh/);
});

test('indoor approximate 2000m GPS at mall is allowed within uncertainty radius', async () => {
  const validate = loadValidator({ coords: { latitude: -6.224, longitude: 106.842, accuracy: 2000 } }, 850);
  const res = await validate('trip-1');
  assert.equal(res.ok, true);
  assert.equal(res.weakGpsFallback, true);
});

test('indoor approximate 2000m GPS far away is still rejected', async () => {
  const validate = loadValidator({ coords: { latitude: -6.26, longitude: 106.89, accuracy: 2000 } }, 5000);
  const res = await validate('trip-1');
  assert.equal(res.ok, false);
  assert.match(res.error, /Lokasi Akurat \(Precise\)/);
});
