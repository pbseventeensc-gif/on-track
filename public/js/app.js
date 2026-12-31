// ==========================================
// WTRACK LOGISTICS - CORE DASHBOARD & FIREBASE
// ==========================================

var firebaseConfig = window.firebaseConfig || {
    apiKey: "AIzaSyCAR9bhj6u72OpTqYLEuBvBGvCaaFSPUGQ",
    authDomain: "ontrack-fccb8.firebaseapp.com",
    databaseURL: "https://ontrack-fccb8-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "ontrack-fccb8",
    storageBucket: "ontrack-fccb8.firebasestorage.app",
    messagingSenderId: "180144218738",
    appId: "1:180144218738:web:f6751f383bf7f65b3ed8eb"
};

function ensureFirebaseApp() {
    if (typeof firebase !== 'undefined') {
        if (!firebase.apps || firebase.apps.length === 0) {
            firebase.initializeApp(firebaseConfig);
        }
        return firebase;
    }
    return null;
}

ensureFirebaseApp();

function getAuth() {
    if (typeof window.auth !== 'undefined' && window.auth) return window.auth;
    if (typeof firebase !== 'undefined' && firebase.auth) {
        window.auth = firebase.auth();
        return window.auth;
    }
    return null;
}
function getDb() {
    if (typeof window.db !== 'undefined' && window.db) return window.db;
    if (typeof firebase !== 'undefined' && firebase.firestore) {
        window.db = firebase.firestore();
        return window.db;
    }
    return null;
}
function getRtdb() {
    if (typeof window.rtdb !== 'undefined' && window.rtdb) return window.rtdb;
    if (typeof firebase !== 'undefined' && firebase.database) {
        window.rtdb = firebase.database();
        return window.rtdb;
    }
    return null;
}
function getStorage() {
    if (typeof window.storage !== 'undefined' && window.storage) return window.storage;
    if (typeof firebase !== 'undefined' && firebase.storage) {
        window.storage = firebase.storage();
        return window.storage;
    }
    return null;
}

function calculateDistance(lat1, lon1, lat2, lon2) {
    if (!lat1 || !lon1 || !lat2 || !lon2) return 0;
    const R = 6371; // Radius bumi dalam KM
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function calculateAccurateTripKM(trip) {
    if (!trip || !trip.destinations || trip.destinations.length === 0) return 0;

    const BASE_LAT = -6.1932;
    const BASE_LNG = 106.6383;

    // Titik awal: GPS aktual saat kurir terima tugas, atau Pangkalan Logistik Wellen Print
    const originLat = parseFloat(trip.acceptLatitude) || BASE_LAT;
    const originLng = parseFloat(trip.acceptLongitude) || BASE_LNG;

    const vType = trip.vehicleType || (typeof getCourierVehicleType === 'function' ? getCourierVehicleType(trip.courierId, (typeof registeredUsers !== 'undefined' ? (registeredUsers[trip.courierId] || '') : '')) : 'motor');
    // Koefisien rute jalan raya Jabodetabek (motor: 1.30, mobil/truk: 1.35)
    const roadFactor = (vType === 'mobil') ? 1.35 : 1.30;

    let totalKM = 0;
    let prevPoint = { lat: originLat, lng: originLng };
    let hasValidDests = false;

    for (let i = 0; i < trip.destinations.length; i++) {
        const d = trip.destinations[i];
        const dLat = parseFloat(d.latitude || 0);
        const dLng = parseFloat(d.longitude || 0);
        if (dLat !== 0 && dLng !== 0) {
            const legDist = calculateDistance(prevPoint.lat, prevPoint.lng, dLat, dLng) * roadFactor;
            totalKM += Math.max(0.1, legDist);
            prevPoint = { lat: dLat, lng: dLng };
            hasValidDests = true;
        }
    }

    // Perjalanan kembali ke pangkalan (round trip armada operasional)
    if (hasValidDests) {
        const returnLeg = calculateDistance(prevPoint.lat, prevPoint.lng, BASE_LAT, BASE_LNG) * roadFactor;
        totalKM += returnLeg;
    }

    return parseFloat(totalKM.toFixed(1));
}
window.calculateAccurateTripKM = calculateAccurateTripKM;

// Immediate window exports (hoisted functions)
window.switchTab = switchTab;
window.toggleSidebar = toggleSidebar;
window.toggleCollapse = toggleCollapse;
window.toggleDarkMode = toggleDarkMode;
window.focusOnCourier = focusOnCourier;
window.filterMonitorAll = filterMonitorAll;
window.loadClientsByRegion = loadClientsByRegion;
window.filterClients = filterClients;
window.deleteClient = deleteClient;
window.clearAllClients = clearAllClients;
window.addSelectedClients = addSelectedClients;
window.submitTrip = submitTrip;
window.toggleAllClients = toggleAllClients;
window.promptEditCourierName = promptEditCourierName;
window.handleLogin = handleLogin;
window.handleLogout = handleLogout;
window.logout = logout;
window.deleteDestinationStop = deleteDestinationStop;
window.openSwitchCourierModal = openSwitchCourierModal;
window.openSwitchAllTripsCourierModal = openSwitchAllTripsCourierModal;
window.onSwitchTargetCourierChange = onSwitchTargetCourierChange;
window.confirmSwitchCourier = confirmSwitchCourier;
window.openPoDModal = openPoDModal;
window.toggleNotifDropdown = toggleNotifDropdown;
window.handleNotificationClick = handleNotificationClick;
window.focusOnTrip = focusOnTrip;
window.renderRecentShipments = renderRecentShipments;
window.resetRecentFilters = resetRecentFilters;
window.calculateDistance = calculateDistance;

let rtdb = getRtdb();
let db = getDb();
let storage = getStorage();
let auth = getAuth();

if (db && !window.__firestoreSettingsApplied) {
    try {
        db.settings({ experimentalAutoDetectLongPolling: true, merge: true });
        window.__firestoreSettingsApplied = true;
    } catch (e) {
        console.log("Firestore long polling settings info:", e);
    }
}

var registeredUsers = window.registeredUsers || {};
try {
    const cached = localStorage.getItem('cached_couriers');
    if (cached) registeredUsers = JSON.parse(cached);
} catch(e) {}
window.registeredUsers = registeredUsers;
var registeredUsersObjects = window.registeredUsersObjects || {};
var userRoles = window.userRoles || {};

let tripQueue = window.tripQueue || [];
window.tripQueue = tripQueue;
try {
    Object.defineProperty(window, 'tripQueue', {
        get() { return tripQueue; },
        set(v) { tripQueue = v; },
        configurable: true
    });
} catch(e) {}
let currentChatId = null;
let chatUnsub = null;
let lastLoadedHistory = [];
var allCurrentTrips = window.allCurrentTrips || [];
window.allCurrentTrips = allCurrentTrips;
let currentOnlineCouriers = {};
let activeFilter = "";
let isDarkMode = false;
let allClients = [];
let notificationItems = [];
var currentUserRole = window.currentUserRole || "super_admin";
window.currentUserRole = currentUserRole;
let currentUserBranchId = "pusat";
var currentUserEmail = window.currentUserEmail || '';
window.currentUserEmail = currentUserEmail;
var currentUserUid = window.currentUserUid || '';
window.currentUserUid = currentUserUid;

// Hydrate cached admin role/branch before initTripsSnapshot so page reloads never flash Pusat data
if (typeof localStorage !== 'undefined' && !(typeof window !== 'undefined' && window.WTRACK_LOCAL_SANDBOX)) {
    try {
        const pathname = (typeof window !== 'undefined' && window.location && window.location.pathname) ? String(window.location.pathname).toLowerCase() : '';
        if (!/^\/kawan[-_]?lama\/?$/i.test(pathname)) {
            const rawEarlyCached = localStorage.getItem('wtrack_cached_user_profile');
            if (rawEarlyCached) {
                const earlyCached = JSON.parse(rawEarlyCached);
                if (earlyCached && earlyCached.uid) {
                    if (earlyCached.role) {
                        currentUserRole = earlyCached.role;
                        window.currentUserRole = currentUserRole;
                    }
                    if (earlyCached.branchId) {
                        currentUserBranchId = earlyCached.branchId;
                    }
                    if (earlyCached.email) {
                        currentUserEmail = String(earlyCached.email).toLowerCase().trim();
                        window.currentUserEmail = currentUserEmail;
                    }
                    currentUserUid = String(earlyCached.uid).trim();
                    window.currentUserUid = currentUserUid;
                }
            }
        }
    } catch (e) {}
}

function isPurchasingUser(role, uid) {
    const r = String(role !== undefined ? role : currentUserRole || '').toLowerCase().trim();
    const u = String(uid !== undefined ? uid : (window.currentUserUid || currentUserUid || '')).trim();
    if (window.PasarMingguScope && typeof window.PasarMingguScope.isPurchasingRole === 'function') {
        return window.PasarMingguScope.isPurchasingRole(r, u);
    }
    return r === 'purchasing' || r.includes('purchasing') || u === 'pHWTAEX1SpXx879UQITljiho35x1';
}
window.isPurchasingUser = isPurchasingUser;

function isAthoriIdentity(courierUidOrName, courierObj = null) {
    if (window.PasarMingguScope && typeof window.PasarMingguScope.isAthoriCourier === 'function') {
        return window.PasarMingguScope.isAthoriCourier(courierUidOrName, courierObj);
    }
    const raw = String(courierUidOrName || '').trim();
    if (raw === 'orS9eYipFvhkcaSSaPlEVSljHEP2') return true;
    const str = [raw, courierObj?.uid, courierObj?.userId, courierObj?.defaultUid, courierObj?.name, courierObj?.displayName, courierObj?.email, courierObj?.canonicalId].filter(Boolean).join(' ');
    return /athori|orS9eYipFvhkcaSSaPlEVSljHEP2/i.test(str);
}
window.isAthoriIdentity = isAthoriIdentity;

function getCurrentUserEmail() {
    const authEmail = (typeof firebaseAuth !== 'undefined' && firebaseAuth?.currentUser?.email) ? firebaseAuth.currentUser.email : '';
    return String(window.currentUserEmail || currentUserEmail || authEmail || '').toLowerCase().trim();
}
window.getCurrentUserEmail = getCurrentUserEmail;

function canAccessFleetInventory(role, email) {
    const r = String(role !== undefined ? role : currentUserRole || '').toLowerCase().trim();
    const em = String(email !== undefined ? email : getCurrentUserEmail() || '').toLowerCase().trim();
    if (typeof isCikokolAdmin === 'function' && isCikokolAdmin(r, typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '', typeof currentUserUid !== 'undefined' ? currentUserUid : '', em)) {
        return false;
    }
    if (r === 'super_admin' || r === 'superadmin' || r === 'admin') return true;
    if (window.PasarMingguScope && typeof window.PasarMingguScope.canAccessPasarMingguFleetInventory === 'function') {
        return window.PasarMingguScope.canAccessPasarMingguFleetInventory(em);
    }
    return em === 'adminpasming@gmail.com';
}
window.canAccessFleetInventory = canAccessFleetInventory;

window.setCurrentUserRole = function(role) {
    currentUserRole = role;
    window.currentUserRole = role;
    if (typeof applyRoleAccessControl === 'function') applyRoleAccessControl();
};

function isKawanLamaUser(role) {
    const r = role !== undefined ? role : currentUserRole;
    if (typeof window !== 'undefined' && window.KawanLamaScope && typeof window.KawanLamaScope.isKawanLamaRole === 'function') {
        return window.KawanLamaScope.isKawanLamaRole(r);
    }
    const normalized = String(r || '').toLowerCase().trim();
    return normalized === 'kawan_lama' || normalized === 'kawanlama' || normalized === 'kawan_lama_group' || normalized === 'kawan_lama_grup' || normalized === 'klg' || normalized.includes('kawan_lama') || normalized.includes('kawanlama');
}
window.isKawanLamaUser = isKawanLamaUser;

function isKawanLamaPresentationMode() {
    if (typeof window === 'undefined' || !window.location) return false;
    if (window.KawanLamaScope && typeof window.KawanLamaScope.isKawanLamaPresentationUrl === 'function') {
        return window.KawanLamaScope.isKawanLamaPresentationUrl(window.location);
    }
    const pathname = String(window.location.pathname || '').toLowerCase();
    return /^\/kawan[-_]?lama\/?$/i.test(pathname);
}
window.isKawanLamaPresentationMode = isKawanLamaPresentationMode;

function getScopedTrips(trips) {
    const list = Array.isArray(trips) ? trips : (allCurrentTrips || []);
    let scoped = list;
    if (typeof window !== 'undefined' && window.KawanLamaScope && typeof window.KawanLamaScope.filterTripsForRole === 'function') {
        scoped = window.KawanLamaScope.filterTripsForRole(scoped, currentUserRole);
    }
    if (isPurchasingUser()) {
        return scoped.filter(t => t && (isAthoriIdentity(t.courierId) || isAthoriIdentity(t.courierName)));
    }
    return scoped;
}
window.getScopedTrips = getScopedTrips;

// ==========================================
// MASTER COURIER FLEET & IDENTITY MAPPING (21 Personil Master)
// ==========================================
const MASTER_COURIERS = [
    // Kurir (12 Personil)
    { canonicalId: 'ahmad', displayName: 'Ahmad', role: 'kurir', vehicleType: 'motor', defaultUid: '9dhFtf5QTQW8zmb8cZW5YFgZfmH3', matchTokens: ['ahmad', 'ahmadmotor03'] },
    { canonicalId: 'beto', displayName: 'Beto', role: 'kurir', vehicleType: 'motor', defaultUid: 'l6fLsN7ijQdq5m2tcUs2xpmMFv63', matchTokens: ['beto', 'betomotor99', 'choirulbebetoramadhan', 'xbdpz', 'xbdpzqe1ossci2yznhdwjfwmsuc3'] },
    { canonicalId: 'eri', displayName: 'Eri', role: 'kurir', vehicleType: 'motor', defaultUid: 'CkRWbGxehCfVOi4iMWvnm66W9NM2', matchTokens: ['eri', 'erimotor04', 'ckrwb'] },
    { canonicalId: 'irfan', displayName: 'Irfan', role: 'kurir', vehicleType: 'motor', defaultUid: 'gQyw0Ot9pWY9DuWugNK7IpwaM352', matchTokens: ['irfan', 'irfanmotor05', 'gqyw0'] },
    { canonicalId: 'baihaqi', displayName: 'Baihaqi', role: 'kurir', vehicleType: 'motor', defaultUid: 'xONhqVSNSYcEcGCZyW2cLGJWQt92', matchTokens: ['baihaqi', 'baikaqi', 'bayhaqi', 'baykaqi', 'muhamadbayhaqi0', 'xonh'] },
    { canonicalId: 'haris', displayName: 'Haris', role: 'kurir', vehicleType: 'motor', defaultUid: 'uWA0dLFxj0MsGe3YXHuvHjg1GZs1', matchTokens: ['haris', 'harismotor02', 'uwa0d'] },
    { canonicalId: 'umar', displayName: 'Umar', role: 'kurir', vehicleType: 'motor', defaultUid: 'eRg9WzDaEgPPl6jcEzo0ERYNyI82', matchTokens: ['umar', 'umarmotor01', 'erg9w'] },
    { canonicalId: 'noval', displayName: 'Noval', role: 'kurir', vehicleType: 'motor', defaultUid: 'D9hmxHZ2SJa2BgZN8DO2cT6lgGh1', matchTokens: ['noval', 'novalempah2', 'novalganteng1', 'd9hmx', 'ek74'] },
    { canonicalId: 'jay', displayName: 'Jay', role: 'kurir', vehicleType: 'motor', defaultUid: 'XFAoplNpgjc0QzqE6gcTIa5OA0r2', matchTokens: ['jay', 'andiwijaya', 'andiwijaya27', 'xfaop', '38smk'] },
    { canonicalId: 'ferdi', displayName: 'Ferdi', role: 'kurir', vehicleType: 'motor', defaultUid: 'BOMM2Wmk9LXs90qO3RWskGyIOk72', matchTokens: ['ferdi', 'fredisambo1', 'fredisambo', 'bomm2'] },
    { canonicalId: 'jagat', displayName: 'Jagatbaru', role: 'kurir', vehicleType: 'motor', defaultUid: 'kwpGbShXoog9kFiRmevZpwTgVxv2', matchTokens: ['jagat', 'jagad', 'jagatbaru', 'jagatbaru1', 'jagadbaru', 'jagadbaru1', '3lhr', 'kwpgb'] },
    { canonicalId: 'pbseventeensc', displayName: 'pbseventeensc', role: 'kurir', vehicleType: 'motor', defaultUid: 'uP70R51x7CbR5ggHEyeXfsjSTfO2', matchTokens: ['pbseventeensc', 'pbseventensc', 'up70', 'pbseventeensc@gmail.com'] },

    // Driver (9 Personil)
    { canonicalId: 'soleh', displayName: 'Soleh', role: 'driver', vehicleType: 'mobil', defaultUid: 'G1g9fwjcLSclVmg77ZfrVfT9dzY2', matchTokens: ['soleh', 'muhammadsoleh1', 'muhammadsoleh', 'g1g9f'] },
    { canonicalId: 'romi', displayName: 'Romi', role: 'driver', vehicleType: 'mobil', defaultUid: 'oC2EvdhruFMaKC10jmMUyYbmdtp1', matchTokens: ['romi', 'rommy', 'rommydriver19', 'oc2ev'] },
    { canonicalId: 'firdaus', displayName: 'Firdaus', role: 'driver', vehicleType: 'mobil', defaultUid: 'KgKbQdpUHmcQzu2o8N6czx0N7EP2', matchTokens: ['firdaus', 'kgkbq'] },
    { canonicalId: 'alan', displayName: 'Alan', role: 'driver', vehicleType: 'mobil', defaultUid: 'unNGSiqnOifJSXyQDRiiqlWd83q2', matchTokens: ['alan', 'alanpasming', 'alanpasming1', 'unngs', 'limd'] },
    { canonicalId: 'yakub', displayName: 'Yakub', role: 'driver', vehicleType: 'mobil', defaultUid: '17zXKPw8SFXDhW6Z6lc547R4TEE2', matchTokens: ['yakub', 'yakubdriver08', '17zxk'] },
    { canonicalId: 'iwan', displayName: 'Iwan', role: 'driver', vehicleType: 'mobil', defaultUid: 'J3wejohLG5dXbX0im5ozeGzpjzt2', matchTokens: ['iwan', 'iwandriver04', 'j3wej'] },
    { canonicalId: 'agung', displayName: 'Agung', role: 'driver', vehicleType: 'mobil', defaultUid: 'RLLeIifIbmVj1HHKALY40n1lKRr1', matchTokens: ['agung', 'agungdriver10', 'rllei'] },
    { canonicalId: 'husen', displayName: 'Husen', role: 'driver', vehicleType: 'mobil', defaultUid: 'juHUuOWS4FOVpHxE59t4xf0ld1z1', matchTokens: ['husen', 'husensuka3', 'husensuka', 'juhu'] },
    { canonicalId: 'yusuf', displayName: 'Yusuf', role: 'driver', vehicleType: 'mobil', defaultUid: 'Dqvjz8QL0nf6rnUMaJlgP88xrVT2', matchTokens: ['yusuf', 'dqvjz', 'dqvjz8ql0nf6rnumajlgp88xrvt2'] },
    { canonicalId: 'heri', displayName: 'Heri Alviano', role: 'driver', vehicleType: 'mobil', defaultUid: 'BbPxNtrIVzfoPkguXYMYWmuOz8g2', matchTokens: ['heri', 'heri alviano', 'herialviano', 'herialviano832', 'bbpxn', 'bbpxntrivzfopkguxymywmuoz8g2'] },

    // Kurir Barang Cabang Cikokol (3 Personil)
    { canonicalId: 'faturahman', displayName: 'Faturahman', role: 'kurir', vehicleType: 'motor', branchId: 'cikokol', courierType: 'barang', defaultUid: 'VMYFPqygNbQr59w0C6oTjn1m62M2', matchTokens: ['faturahman', 'vmyfp', 'vmyfpqygnbqr59w0c6otjn1m62m2'] },
    { canonicalId: 'adit_prasetyo', displayName: 'Adit Prasetyo', role: 'kurir', vehicleType: 'motor', branchId: 'cikokol', courierType: 'barang', defaultUid: 'nPgv1SG689exJHC9EHxhmzzmtIx2', matchTokens: ['aditprasetyo', 'adit prasetyo', 'npgv1', 'npgv1sg689exjhc9ehxhmzzmtix2'] },
    { canonicalId: 'danang', displayName: 'Danang', role: 'kurir', vehicleType: 'motor', branchId: 'cikokol', courierType: 'barang', defaultUid: '7RMaTApPjWTPVKpSToYtWARQeor2', matchTokens: ['danang', '7rmat', '7rmatappjwtpvkpstoytwarqeor2'] }
];
window.MASTER_COURIERS = MASTER_COURIERS;
MASTER_COURIERS.forEach(courier => {
    courier.accountName = courier.displayName;
    if (!courier.branchId) courier.branchId = 'pusat';
    if (!courier.courierType) courier.courierType = 'barang';
});

function isPasarMingguAdmin(role, branchId) {
    const uid = typeof currentUserUid !== 'undefined' ? currentUserUid : (window.currentUserUid || '');
    if (window.PasarMingguScope && typeof window.PasarMingguScope.isPasarMingguAdminRole === 'function') {
        return window.PasarMingguScope.isPasarMingguAdminRole(role, branchId, uid);
    }
    const r = String(role || '').toLowerCase().trim();
    const b = String(branchId || '').toLowerCase().trim();
    return r === 'admin_pasar_minggu' || isPurchasingUser(r, uid) || ((r === 'branch_admin' || r === 'branch') && (b === 'pasar_minggu' || b === 'pasarminggu'));
}
window.isPasarMingguAdmin = isPasarMingguAdmin;

function isCikokolAdmin(role, branchId, uidArg, emailArg) {
    const r = role !== undefined ? role : (typeof currentUserRole !== 'undefined' ? currentUserRole : '');
    const b = branchId !== undefined ? branchId : (typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '');
    const uid = uidArg !== undefined ? uidArg : (typeof currentUserUid !== 'undefined' ? currentUserUid : (typeof window !== 'undefined' && window.currentUserUid ? window.currentUserUid : ''));
    const em = emailArg !== undefined ? emailArg : (typeof getCurrentUserEmail === 'function' ? getCurrentUserEmail() : '');
    if (typeof window !== 'undefined' && window.PasarMingguScope && typeof window.PasarMingguScope.isCikokolAdminRole === 'function') {
        return window.PasarMingguScope.isCikokolAdminRole(r, b, uid, em);
    }
    const rl = String(r || '').toLowerCase().trim();
    const bl = String(b || '').toLowerCase().trim();
    const ul = String(uid || '').trim();
    const el = String(em || '').toLowerCase().trim();
    if (rl === 'admin_cikokol' || rl === 'cikokol_admin' || rl === 'admin_kurir_cikokol' || rl === 'kurir_admin_cikokol' || rl === 'admin_barang_cikokol') return true;
    if ((rl === 'branch_admin' || rl === 'branch') && bl === 'cikokol') return true;
    if ((!rl || rl === 'admin' || rl === 'branch_admin' || rl === 'branch' || rl === 'kurir' || rl === 'courier') && (ul === 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92' || el === 'admincikokol@gmail.com')) return true;
    return false;
}
window.isCikokolAdmin = isCikokolAdmin;

function escapeCourierText(value) {
    return String(value).replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]));
}

const RETIRED_COURIER_UIDS = new Set([
    'gz9F6MqupoXEFTpOTJJ1aFjtSD52',
    'VDyQRzlGiAcIfIetZeiGOtPP6fJ2',
    'oVRUVr4gYrXAKCeUmaclOAS1b5f2',
    'sURu5ZARkmeZz5o6ahOr0g1fx073'
]);
function isRetiredCourierDoc(uid, u = {}) {
    const cleanUid = String(uid || '').trim();
    if (RETIRED_COURIER_UIDS.has(cleanUid)) return true;
    const emailStr = String(u.email || '').trim().toLowerCase();
    const emailPrefix = emailStr.includes('@') ? emailStr.split('@')[0] : '';
    const nameStr = String(u.name || u.displayName || '').trim().toLowerCase();
    const courierIdStr = String(u.courierId || '').trim().toLowerCase();
    return (
        courierIdStr === 'ridwan' ||
        nameStr === 'ridwan' ||
        emailPrefix === 'ridwan' ||
        emailStr === 'ridwan@gmail.com'
    );
}

function syncDynamicFirebaseCouriers(snap) {
    if (!snap || typeof snap.forEach !== 'function') return;
    const seenFirebaseUids = new Set();
    const adminRoles = new Set([
        'admin', 'superadmin', 'super_admin', 'staff', 'ppic', 'qc', 'checker', 'operator', 'manager', 'owner',
        'admin_cikokol', 'cikokol_admin', 'admin_kurir_cikokol', 'kurir_admin_cikokol', 'admin_barang_cikokol',
        'branch_admin', 'branch', 'admin_pasar_minggu', 'admin_pasar_minggu_faktur', 'admin_pasar_minggu_barang',
        'purchasing', 'sales_admin', 'kawan_lama', 'admin_dm2'
    ]);

    snap.forEach(doc => {
        const uid = doc.id;
        if (!uid || deletedCourierUids.has(uid)) return;
        const u = doc.data() || {};
        if (typeof isRetiredCourierDoc === 'function') {
            if (isRetiredCourierDoc(uid, u)) return;
        } else {
            const retiredIds = ['gz9F6MqupoXEFTpOTJJ1aFjtSD52', 'VDyQRzlGiAcIfIetZeiGOtPP6fJ2', 'oVRUVr4gYrXAKCeUmaclOAS1b5f2', 'sURu5ZARkmeZz5o6ahOr0g1fx073'];
            const em = String(u.email || '').trim().toLowerCase();
            const nm = String(u.name || u.displayName || '').trim().toLowerCase();
            const cid = String(u.courierId || '').trim().toLowerCase();
            if (retiredIds.includes(String(uid).trim()) || cid === 'ridwan' || nm === 'ridwan' || em.split('@')[0] === 'ridwan' || em === 'ridwan@gmail.com') return;
        }
        const roleRaw = String(u.role || '').toLowerCase().trim();
        const emailLower = String(u.email || '').toLowerCase().trim();
        const vTypeRaw = String(u.vehicleType || u.vehicle || '').toLowerCase().trim();
        if (u.isAdmin === true || adminRoles.has(roleRaw) || uid === 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92' || emailLower === 'admincikokol@gmail.com') return;

        const ariIdentityStr = `${u.email || ''} ${u.name || ''} ${u.displayName || ''} ${u.courierId || ''}`;
        const isDriver =
            roleRaw === 'driver' ||
            roleRaw === 'sopir' ||
            roleRaw === 'supir' ||
            vTypeRaw.includes('mobil') ||
            vTypeRaw.includes('truk') ||
            vTypeRaw.includes('car') ||
            /ari[\s._-]*hermansyah/i.test(ariIdentityStr);
        const isKurir =
            roleRaw === 'kurir' ||
            roleRaw === 'courier' ||
            roleRaw === 'kurir_faktur' ||
            roleRaw === 'tukar_faktur' ||
            roleRaw === 'kurir_tukar_faktur' ||
            vTypeRaw.includes('motor');

        // Include any non-admin Firebase user with courier/driver role (or explicit driver UID)
        if (!isDriver && !isKurir) return;

        seenFirebaseUids.add(uid);
        const emailStr = String(u.email || '').trim();
        const emailPrefix = emailStr.includes('@') ? emailStr.split('@')[0].toLowerCase() : '';
        const nameStr = String(u.name || u.displayName || '').trim() || emailPrefix || uid.substring(0, 8);
        const canonicalCandidate = String(u.courierId || emailPrefix || nameStr || uid)
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '') || uid.toLowerCase();

        const existing = MASTER_COURIERS.find(c =>
            c.defaultUid === uid ||
            (Array.isArray(c.matchTokens) && c.matchTokens.includes(uid.toLowerCase())) ||
            (u.courierId && c.canonicalId === String(u.courierId).toLowerCase()) ||
            (emailPrefix && Array.isArray(c.matchTokens) && c.matchTokens.includes(emailPrefix))
        );

        const nextRole = isDriver ? 'driver' : 'kurir';
        const nextVehicle = isDriver ? 'mobil' : 'motor';
        const fallbackBranch = (existing && existing.branchId) ? existing.branchId : 'pusat';
        const nextBranchId = (window.PasarMingguScope && typeof window.PasarMingguScope.normalizeBranchId === 'function')
            ? window.PasarMingguScope.normalizeBranchId(u.branchId, fallbackBranch)
            : (String(u.branchId || fallbackBranch).toLowerCase().trim() || fallbackBranch);
        const nextCourierType = (window.PasarMingguScope && typeof window.PasarMingguScope.normalizeCourierType === 'function')
            ? window.PasarMingguScope.normalizeCourierType(u)
            : ((roleRaw.includes('faktur') || String(u.courierType || '').toLowerCase().includes('faktur')) ? 'tukar_faktur' : 'barang');

        if (existing) {
            existing.branchId = nextBranchId;
            existing.courierType = nextCourierType;
            if (existing.fromFirebase) {
                existing.displayName = nameStr;
                existing.role = nextRole;
                existing.vehicleType = nextVehicle;
            }
            return;
        }

        const tokens = Array.from(new Set([
            uid.toLowerCase(),
            uid.substring(0, 5).toLowerCase(),
            canonicalCandidate,
            nameStr.toLowerCase(),
            emailPrefix,
            emailStr.toLowerCase()
        ].filter(Boolean)));

        MASTER_COURIERS.push({
            canonicalId: canonicalCandidate,
            displayName: nameStr,
            role: nextRole,
            vehicleType: nextVehicle,
            branchId: nextBranchId,
            courierType: nextCourierType,
            defaultUid: uid,
            matchTokens: tokens,
            accountName: emailStr || nameStr,
            fromFirebase: true
        });
    });

    // Remove dynamic entries whose Firebase users doc was deleted
    for (let i = MASTER_COURIERS.length - 1; i >= 0; i--) {
        const c = MASTER_COURIERS[i];
        if (c.fromFirebase && (!seenFirebaseUids.has(c.defaultUid) || deletedCourierUids.has(c.defaultUid))) {
            MASTER_COURIERS.splice(i, 1);
        }
    }
}

function syncCourierNames() {
    for (const courier of MASTER_COURIERS) {
        const profile = registeredUsersObjects[courier.defaultUid] || registeredUsersObjects[courier.canonicalId];
        const name = profile?.name?.trim() || registeredUsers[courier.defaultUid];
        if (!name) continue;
        courier.displayName = name;
        registeredUsers[courier.defaultUid] = name;
        registeredUsers[courier.canonicalId] = name;
    }
}
const deletedCourierUids = new Set();
window.isCourierAccountDeleted = uid => deletedCourierUids.has(uid);
let accountDeletionAllowed = false;
let accountDeletionCheckedFor = null;

async function checkAccountDeletionPermission() {
    const user = getAuth()?.currentUser;
    if (!user || accountDeletionCheckedFor === user.uid) return;
    accountDeletionCheckedFor = user.uid;
    accountDeletionAllowed = false;
    try {
        const response = await fetch('/api/delete-courier', {headers: {Authorization: `Bearer ${await user.getIdToken()}`}});
        accountDeletionAllowed = getAuth()?.currentUser?.uid === user.uid && response.ok && (await response.json()).canDelete === true;
    } catch (_) {}
    renderManageCouriersList();
}

async function deleteCourierAccount(button) {
    const id = button.dataset.id;
    const name = button.dataset.name;
    const confirmedName = prompt(`Hapus akun ${name} dari aplikasi dan Firebase? Akun tidak bisa login lagi. Riwayat pengiriman tetap disimpan.\n\nKetik nama "${name}" untuk mengonfirmasi:`);
    if (confirmedName !== name) return;
    button.disabled = true;
    button.innerHTML = '<span class="spinner-border spinner-border-sm" aria-hidden="true"></span>';
    button.setAttribute('aria-label', 'Menghapus akun');
    try {
        const user = getAuth()?.currentUser;
        if (!user) throw new Error('Silakan login kembali.');
        const response = await fetch('/api/delete-courier', {
            method: 'POST',
            headers: {'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken(true)}`},
            body: JSON.stringify({uid: id, confirmName: button.dataset.accountName || confirmedName})
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.deleted) throw new Error(result.error || 'Penghapusan belum berhasil. Silakan coba lagi.');
        showToast(`Akun ${name} berhasil dihapus dari aplikasi dan Firebase.`);
    } catch (error) {
        alert(error.message);
    } finally {
        renderManageCouriersList();
    }
}
window.deleteCourierAccount = deleteCourierAccount;

const COURIER_FLEET_MAPPING = {
    mobil: MASTER_COURIERS.filter(m => m.vehicleType === 'mobil').map(m => m.canonicalId),
    motor: MASTER_COURIERS.filter(m => m.vehicleType === 'motor').map(m => m.canonicalId)
};
window.COURIER_FLEET_MAPPING = COURIER_FLEET_MAPPING;

// 12 Dedicated Company Operational Fleet Vehicles
const COMPANY_FLEET_VEHICLES = [
    { plate: "B 9227 SCH", name: "Granmax B 9227 SCH (Agung)", category: "Granmax", driverCanonical: "agung" },
    { plate: "B 9939 SCH", name: "Granmax B 9939 SCH (Soleh)", category: "Granmax", driverCanonical: "soleh" },
    { plate: "B 9158 SCE", name: "Granmax B 9158 SCE (Romi)", category: "Granmax", driverCanonical: "romi" },
    { plate: "B 9278 SCD", name: "Granmax B 9278 SCD (Alan)", category: "Granmax", driverCanonical: "alan" },
    { plate: "B 9107 SCE", name: "Granmax B 9107 SCE (Yakub)", category: "Granmax", driverCanonical: "yakub" },
    { plate: "B 1004 BKP", name: "Granmax B 1004 BKP (Cadangan Gudang)", category: "Granmax", driverCanonical: "" },
    { plate: "B 9032 SCG", name: "Truk Box B 9032 SCG (Iwan)", category: "Truk Box", driverCanonical: "iwan" },
    { plate: "B 9177 SCH", name: "Truk Box B 9177 SCH (Husen)", category: "Truk Box", driverCanonical: "husen" },
    { plate: "B 9842 NCC", name: "Truk Box B 9842 NCC (Cadangan Gudang)", category: "Truk Box", driverCanonical: "" },
    { plate: "B 9084 SCH", name: "Truk Box B 9084 SCH", category: "Truk Box", driverCanonical: "" },
    { plate: "B 9463 SAJ", name: "Pick Up B 9463 SAJ (Pick Up Gudang)", category: "Pick Up", driverCanonical: "" },
    { plate: "B 9243 PCJ", name: "L300 B 9243 PCJ (L300 Gudang)", category: "L300", driverCanonical: "" }
];
window.COMPANY_FLEET_VEHICLES = COMPANY_FLEET_VEHICLES;

const COURIER_PHOTO_MAP = {
    'agung': '/assets/couriers/Agung.jpeg',
    'ahmad': '/assets/couriers/Ahmad.jpeg',
    'baihaqi': '/assets/couriers/Baykaqi.jpeg',
    'baikaqi': '/assets/couriers/Baykaqi.jpeg',
    'bayhaqi': '/assets/couriers/Baykaqi.jpeg',
    'baykaqi': '/assets/couriers/Baykaqi.jpeg',
    'beto': '/assets/couriers/Beto.jpeg',
    'eri': '/assets/couriers/Eri.jpeg',
    'firdaus': '/assets/couriers/Firdaus.jpeg',
    'haris': '/assets/couriers/Haris.jpeg',
    'husen': '/assets/couriers/Husen.jpeg',
    'irfan': '/assets/couriers/Irfan.jpeg',
    'jagat': '/assets/couriers/Jagat.jpeg',
    'jagad': '/assets/couriers/Jagat.jpeg',
    'jagatbaru1': '/assets/couriers/Jagat.jpeg',
    'jay': '/assets/couriers/Jaya.jpeg',
    'jaya': '/assets/couriers/Jaya.jpeg',
    'noval': '/assets/couriers/Noval.jpeg',
    'novalempah2': '/assets/couriers/Noval.jpeg',
    'rizki': '/assets/couriers/Rizki.jpeg',
    'romi': '/assets/couriers/Romi.jpeg',
    'rommy': '/assets/couriers/Romi.jpeg',
    'umar': '/assets/couriers/Umar.jpeg',
    'pbseventeen': '/assets/couriers/Pbseventeen.jpeg',
    'pbseventeensc': '/assets/couriers/Pbseventeen.jpeg',
    'pbseventensc': '/assets/couriers/Pbseventeen.jpeg',
    'ferdi': '/assets/couriers/Ferdi.jpeg',
    'fredisambo': '/assets/couriers/Ferdi.jpeg',
    'soleh': '/assets/couriers/Soleh.jpeg',
    'muhammadsoleh': '/assets/couriers/Soleh.jpeg',
    'alan': '/assets/couriers/Alan.jpeg',
    'yakub': '/assets/couriers/Yakub.jpeg',
    'iwan': 'https://ui-avatars.com/api/?name=Iwan&background=65A30D&color=fff&bold=true',
    'heri': 'https://ui-avatars.com/api/?name=Heri+Alviano&background=2563EB&color=fff&bold=true',
    'ari_hermansyah': '/assets/couriers/AriHermansyah.jpeg',
    'arihermansyah': '/assets/couriers/AriHermansyah.jpeg',
    'ari hermansyah': '/assets/couriers/AriHermansyah.jpeg',
    'ari': '/assets/couriers/AriHermansyah.jpeg',
    'vcymcn9w98c16hfygzowtljadtj1': '/assets/couriers/AriHermansyah.jpeg',
    'reizky': '/assets/couriers/Reizky.jpeg',
    'wdg4shulaxsmzj21rr9odh5jnvs2': '/assets/couriers/Reizky.jpeg',
    'danang': '/assets/couriers/Danang.jpeg',
    '7rmatappjwtpvkpstoytwarqeor2': '/assets/couriers/Danang.jpeg',
};

function isEvenPlate(plate) {
    if (!plate || typeof plate !== 'string') return false;
    const match = plate.match(/\d+/);
    if (!match) return false;
    const lastDigit = parseInt(match[0].slice(-1), 10);
    return !isNaN(lastDigit) && lastDigit % 2 === 0;
}
window.isEvenPlate = isEvenPlate;
window.COURIER_PHOTO_MAP = COURIER_PHOTO_MAP;

function isValidCourierPhotoUrl(url) {
    if (typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (!trimmed || trimmed.includes('ui-avatars.com')) return false;
    return /^(?:data:image\/|https?:\/\/|\/?assets\/)/i.test(trimmed);
}
window.isValidCourierPhotoUrl = isValidCourierPhotoUrl;

function getCustomCourierPhoto(cId, cName, norm) {
    if (typeof registeredUsersObjects === 'undefined' || !registeredUsersObjects) return null;
    const candidates = [
        norm?.uid,
        cId,
        String(cId || '').toLowerCase(),
        norm?.canonicalId,
        String(cName || '').toLowerCase(),
        String(norm?.displayName || '').toLowerCase()
    ].filter(Boolean);

    for (const key of candidates) {
        const u = registeredUsersObjects[key];
        if (!u) continue;
        if (isValidCourierPhotoUrl(u.photoUrl)) return u.photoUrl.trim();
        if (typeof u.avatar === 'string' && u.avatar.trim().startsWith('data:image/')) return u.avatar.trim();
    }

    const targetUid = String(norm?.uid || cId || '').trim();
    if (targetUid) {
        const values = Object.values(registeredUsersObjects);
        for (let i = 0; i < values.length; i++) {
            const u = values[i];
            if (!u || u.userId !== targetUid) continue;
            if (isValidCourierPhotoUrl(u.photoUrl)) return u.photoUrl.trim();
            if (typeof u.avatar === 'string' && u.avatar.trim().startsWith('data:image/')) return u.avatar.trim();
        }
    }
    return null;
}
window.getCustomCourierPhoto = getCustomCourierPhoto;

function canManageCourierPhotos(roleArg, branchArg, uidArg, emailArg) {
    const r = String(roleArg !== undefined ? roleArg : (typeof currentUserRole !== 'undefined' ? currentUserRole : (window.currentUserRole || ''))).toLowerCase().trim();
    const b = branchArg !== undefined ? branchArg : (typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : (window.currentUserBranchId || ''));
    const uid = uidArg !== undefined ? uidArg : (typeof currentUserUid !== 'undefined' ? currentUserUid : (window.currentUserUid || ''));
    const em = emailArg !== undefined ? emailArg : (typeof getCurrentUserEmail === 'function' ? getCurrentUserEmail() : '');
    if (typeof isPasarMingguAdmin === 'function' && isPasarMingguAdmin(r, b)) return false;
    if (typeof isCikokolAdmin === 'function' && isCikokolAdmin(r, b, uid, em)) return false;
    if (typeof isKawanLamaUser === 'function' && isKawanLamaUser(r)) return false;
    if (typeof isPurchasingUser === 'function' && isPurchasingUser(r, uid)) return false;
    return r === 'super_admin' || r === 'superadmin';
}
window.canManageCourierPhotos = canManageCourierPhotos;

function getCourierPhoto(cId, cName) {
    if (!cId && !cName) return null;
    const norm = (typeof normalizeCourierIdentity === 'function') 
        ? normalizeCourierIdentity(cId, cName) 
        : { canonicalId: (cId || '').toLowerCase(), displayName: cName || cId };

    const customPhoto = getCustomCourierPhoto(cId, cName, norm);
    if (customPhoto) return customPhoto;

    const canon = norm.canonicalId || (cId || '').toLowerCase();
    if (COURIER_PHOTO_MAP[canon]) return COURIER_PHOTO_MAP[canon];

    const str = `${cId || ''} ${cName || ''}`.toLowerCase();
    for (const k in COURIER_PHOTO_MAP) {
        if (k.length <= 4) {
            const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            if (new RegExp('(?:^|[^a-z0-9])' + escaped + '(?:$|[^a-z0-9]|motor|driver|@)', 'i').test(str)) {
                return COURIER_PHOTO_MAP[k];
            }
        } else if (str.includes(k)) {
            return COURIER_PHOTO_MAP[k];
        }
    }
    const label = norm.displayName || cName || cId || 'K';
    return `https://ui-avatars.com/api/?name=${encodeURIComponent(label)}&background=0f172a&color=fff&bold=true`;
}
window.getCourierPhoto = getCourierPhoto;

function normalizeCourierIdentity(cId, cName) {
    const id = (cId || '').trim();
    let name = (cName || '').trim();

    // 1. Direct match on defaultUid
    const matchByUid = MASTER_COURIERS.find(m => m.defaultUid === id);
    if (matchByUid) {
        return {
            canonicalId: matchByUid.canonicalId,
            displayName: matchByUid.displayName,
            vehicleType: matchByUid.vehicleType,
            role: matchByUid.role,
            uid: matchByUid.defaultUid,
            isMaster: true
        };
    }

    // 2. Direct match on canonicalId or exact displayName
    const matchByCanon = MASTER_COURIERS.find(m =>
        m.canonicalId.toLowerCase() === id.toLowerCase() ||
        m.displayName.toLowerCase() === id.toLowerCase() ||
        (name && m.displayName.toLowerCase() === name.toLowerCase())
    );
    if (matchByCanon) {
        return {
            canonicalId: matchByCanon.canonicalId,
            displayName: matchByCanon.displayName,
            vehicleType: matchByCanon.vehicleType,
            role: matchByCanon.role,
            uid: matchByCanon.defaultUid,
            isMaster: true
        };
    }

    // 3. Resolve user object from registeredUsersObjects (if available)
    let userObj = null;
    if (typeof registeredUsersObjects !== 'undefined' && registeredUsersObjects) {
        userObj = registeredUsersObjects[id] || registeredUsersObjects[id.toLowerCase()];
        if (!userObj) {
            const keys = Object.keys(registeredUsersObjects);
            for (let i = 0; i < keys.length; i++) {
                const u = registeredUsersObjects[keys[i]];
                if (!u) continue;
                if (u.userId === id ||
                    (u.email && (u.email === id || u.email.toLowerCase() === id.toLowerCase())) ||
                    (u.name && u.name.toLowerCase() === id.toLowerCase())) {
                    userObj = u;
                    break;
                }
            }
        }
    }

    if (userObj) {
        if (!name) name = userObj.name || userObj.email || id;
        if (userObj.userId) {
            const matchUserObjUid = MASTER_COURIERS.find(m => m.defaultUid === userObj.userId);
            if (matchUserObjUid) {
                return {
                    canonicalId: matchUserObjUid.canonicalId,
                    displayName: matchUserObjUid.displayName,
                    vehicleType: matchUserObjUid.vehicleType,
                    role: matchUserObjUid.role,
                    uid: matchUserObjUid.defaultUid,
                    isMaster: true
                };
            }
        }
    } else if (!name && typeof registeredUsers !== 'undefined' && registeredUsers[id]) {
        name = registeredUsers[id];
    }

    // 4. Token & string matching
    const emailStr = (userObj?.email || '').toLowerCase();
    const nameStr = (name || '').toLowerCase();
    const idStr = id.toLowerCase();
    const fullSearchStr = `${idStr} ${nameStr} ${emailStr}`;

    for (const m of MASTER_COURIERS) {
        for (const token of m.matchTokens) {
            if (token.length <= 4) {
                const regex = new RegExp('(?:^|[^a-z0-9])' + token + '(?:$|[^a-z0-9]|motor|driver|@)', 'i');
                if (regex.test(fullSearchStr)) {
                    return {
                        canonicalId: m.canonicalId,
                        displayName: m.displayName,
                        vehicleType: m.vehicleType,
                        role: m.role,
                        uid: m.defaultUid,
                        isMaster: true
                    };
                }
            } else {
                if (fullSearchStr.includes(token)) {
                    return {
                        canonicalId: m.canonicalId,
                        displayName: m.displayName,
                        vehicleType: m.vehicleType,
                        role: m.role,
                        uid: m.defaultUid,
                        isMaster: true
                    };
                }
            }
        }
    }

    // Fallback if not one of 22 master
    let vType = 'motor';
    if (
        COURIER_FLEET_MAPPING.mobil.some(m => fullSearchStr.includes(m)) ||
        /ari[\s._-]*hermansyah/i.test(fullSearchStr) ||
        (userObj && (String(userObj.vehicleType || '').toLowerCase().includes('mobil') || String(userObj.role || '').toLowerCase() === 'driver'))
    ) {
        vType = 'mobil';
    }
    return {
        canonicalId: id || 'unknown',
        displayName: name || id || 'Unknown',
        vehicleType: vType,
        role: vType === 'mobil' ? 'driver' : 'kurir',
        uid: id,
        isMaster: false
    };
}
window.normalizeCourierIdentity = normalizeCourierIdentity;

function isRecognizedCourier(cId, cName) {
    if (!cId && !cName) return false;
    const nameStr = String(cName || '').trim();
    if (nameStr.startsWith('Carrier') || nameStr.startsWith('Carrier (') || nameStr.toLowerCase().includes('carrier')) return false;

    const norm = normalizeCourierIdentity(cId, cName);
    if (!norm) return false;
    return !!norm.isMaster;
}
window.isRecognizedCourier = isRecognizedCourier;

function getCourierVehicleType(cId, cName) {
    const info = normalizeCourierIdentity(cId, cName);
    return info.vehicleType;
}
window.getCourierVehicleType = getCourierVehicleType;

function getSelectedDispatchTaskType() {
    const checked = document.querySelector('input[name="dispatch-task-type"]:checked');
    const raw = checked ? checked.value : 'barang';
    return (window.PasarMingguScope && typeof window.PasarMingguScope.normalizeTaskType === 'function')
        ? window.PasarMingguScope.normalizeTaskType(raw)
        : (raw === 'tukar_faktur' ? 'tukar_faktur' : 'barang');
}
window.getSelectedDispatchTaskType = getSelectedDispatchTaskType;

function onDispatchTaskTypeChange() {
    const taskType = getSelectedDispatchTaskType();
    const noteWrap = document.getElementById('dispatch-faktur-note-container');
    if (noteWrap) {
        noteWrap.style.display = taskType === 'tukar_faktur' ? 'block' : 'none';
    }
    onDispatchCourierChange();
}
window.onDispatchTaskTypeChange = onDispatchTaskTypeChange;

function onDispatchCourierChange() {
    const sel = document.getElementById('sel-courier');
    const infoDiv = document.getElementById('dispatch-courier-auto-info');
    const badge = document.getElementById('dispatch-courier-vehicle-badge');
    const crossBadge = document.getElementById('dispatch-cross-assignment-badge');
    const radMotor = document.getElementById('veh-motor');
    const radMobil = document.getElementById('veh-mobil');
    const fleetContainer = document.getElementById('dispatch-fleet-vehicle-container');
    const fleetSelect = document.getElementById('dispatch-fleet-vehicle-select');

    if (!sel || !sel.value) {
        if (infoDiv) infoDiv.style.display = 'none';
        if (crossBadge) crossBadge.style.display = 'none';
        if (fleetContainer) fleetContainer.style.display = 'none';
        return;
    }

    const cid = sel.value;
    const cName = (typeof registeredUsers !== 'undefined') ? (registeredUsers[cid] || '') : '';
    const courierInfo = normalizeCourierIdentity(cid, cName);
    const masterMatch = MASTER_COURIERS.find(c =>
        c.defaultUid === cid || c.canonicalId === courierInfo.canonicalId || c.displayName === courierInfo.displayName
    );
    const userDoc = (typeof registeredUsersObjects !== 'undefined' && registeredUsersObjects) ? registeredUsersObjects[cid] : null;
    const courierType = (window.PasarMingguScope && typeof window.PasarMingguScope.normalizeCourierType === 'function')
        ? window.PasarMingguScope.normalizeCourierType(userDoc || masterMatch || {})
        : ((masterMatch && masterMatch.courierType) || 'barang');
    const taskType = getSelectedDispatchTaskType();

    if (courierInfo.vehicleType === 'mobil') {
        if (radMobil) radMobil.checked = true;
        if (radMotor) radMotor.checked = false;
        if (badge) {
            badge.className = 'badge bg-primary-subtle text-primary border border-primary-subtle px-2.5 py-1 fw-semibold';
            badge.innerText = courierType === 'tukar_faktur' ? 'Driver Mobil • Tukar Faktur' : 'Driver Mobil';
        }
        if (fleetContainer) {
            fleetContainer.style.display = 'block';
            if (fleetSelect) {
                const autoMatch = COMPANY_FLEET_VEHICLES.find(v => v.driverCanonical === courierInfo.canonicalId);
                if (autoMatch) {
                    fleetSelect.value = autoMatch.plate;
                } else {
                    fleetSelect.value = '';
                }
            }
        }
    } else {
        if (radMotor) radMotor.checked = true;
        if (radMobil) radMobil.checked = false;
        if (badge) {
            if (courierType === 'tukar_faktur') {
                badge.className = 'badge px-2.5 py-1 fw-semibold';
                badge.style.background = '#F3E8FF';
                badge.style.color = '#6B21A8';
                badge.style.border = '1px solid #D8B4FE';
                badge.innerText = 'Kurir Tukar Faktur';
            } else {
                badge.className = 'badge bg-secondary-subtle text-dark border px-2.5 py-1 fw-semibold';
                badge.style.background = '';
                badge.style.color = '';
                badge.style.border = '';
                badge.innerText = 'Kurir Motor';
            }
        }
        if (fleetContainer) {
            fleetContainer.style.display = 'none';
            if (fleetSelect) fleetSelect.value = '';
        }
    }
    if (crossBadge) {
        const isCross = (window.PasarMingguScope && typeof window.PasarMingguScope.isCrossAssignment === 'function')
            ? window.PasarMingguScope.isCrossAssignment({ courierType }, taskType)
            : (courierType !== taskType);
        crossBadge.style.display = isCross ? 'inline-flex' : 'none';
    }
    if (infoDiv) infoDiv.style.display = 'flex';
}
window.onDispatchCourierChange = onDispatchCourierChange;

function getLocalTodayDateString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}
window.getLocalTodayDateString = getLocalTodayDateString;

function parseDateBoundary(dateVal, isEnd = false) {
    if (!dateVal || typeof dateVal !== 'string') return null;
    const trimmed = dateVal.trim();
    if (!trimmed) return null;

    let y, m, d;
    if (trimmed.includes('-')) {
        const parts = trimmed.split('-');
        if (parts[0].length === 4) {
            y = parseInt(parts[0], 10);
            m = parseInt(parts[1], 10) - 1;
            d = parseInt(parts[2], 10);
        } else {
            d = parseInt(parts[0], 10);
            m = parseInt(parts[1], 10) - 1;
            y = parseInt(parts[2], 10);
        }
    } else if (trimmed.includes('/')) {
        const parts = trimmed.split('/');
        if (parts[0].length === 4) {
            y = parseInt(parts[0], 10);
            m = parseInt(parts[1], 10) - 1;
            d = parseInt(parts[2], 10);
        } else {
            d = parseInt(parts[0], 10);
            m = parseInt(parts[1], 10) - 1;
            y = parseInt(parts[2], 10);
        }
    } else {
        const parsed = new Date(trimmed);
        if (!isNaN(parsed.getTime())) {
            y = parsed.getFullYear();
            m = parsed.getMonth();
            d = parsed.getDate();
        }
    }

    if (isNaN(y) || isNaN(m) || isNaN(d)) return null;

    if (isEnd) {
        return new Date(y, m, d, 23, 59, 59, 999).getTime();
    } else {
        return new Date(y, m, d, 0, 0, 0, 0).getTime();
    }
}
window.parseDateBoundary = parseDateBoundary;

function getLatestOperationalDateString(todayStr) {
    const scopedTrips = getScopedTrips(allCurrentTrips);
    if (!Array.isArray(scopedTrips) || scopedTrips.length === 0) return todayStr;
    const todayStart = typeof parseDateBoundary === 'function' ? parseDateBoundary(todayStr, false) : 0;
    const todayEnd = typeof parseDateBoundary === 'function' ? parseDateBoundary(todayStr, true) : 0;
    const hasTodayTrip = todayStart > 0 && scopedTrips.some(t => t && t.status !== 'pool' && typeof isTripInDateRange === 'function' && isTripInDateRange(t, todayStart, todayEnd));
    if (hasTodayTrip) return todayStr;

    let latestMs = 0;
    for (let i = 0; i < scopedTrips.length; i++) {
        const t = scopedTrips[i];
        if (!t || t.status === 'pool') continue;
        const ms = typeof getTripTimestamp === 'function' ? getTripTimestamp(t) : 0;
        let candidateMs = ms;
        if (!candidateMs && t.dateFolder && typeof parseDateBoundary === 'function') {
            candidateMs = parseDateBoundary(String(t.dateFolder), false) || 0;
        }
        if (candidateMs > latestMs && candidateMs <= (todayEnd || Infinity)) {
            latestMs = candidateMs;
        }
    }
    if (latestMs > 0) {
        const d = new Date(latestMs);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }
    return todayStr;
}

function initDefaultDateFilters() {
    const todayStr = getLocalTodayDateString();
    const targetDateStr = getLatestOperationalDateString(todayStr);
    const sStart = document.getElementById('recent-start-date');
    const sEnd = document.getElementById('recent-end-date');
    if (sStart && (!sStart.value || sStart.dataset?.autoDate === '1')) {
        sStart.value = targetDateStr;
        if (sStart.dataset) sStart.dataset.autoDate = '1';
    }
    if (sEnd && (!sEnd.value || sEnd.dataset?.autoDate === '1')) {
        sEnd.value = targetDateStr;
        if (sEnd.dataset) sEnd.dataset.autoDate = '1';
    }

    const aStart = document.getElementById('archive-start-date');
    const aEnd = document.getElementById('archive-end-date');
    if (aStart && !aStart.value) aStart.value = todayStr;
    if (aEnd && !aEnd.value) aEnd.value = todayStr;
}
window.initDefaultDateFilters = initDefaultDateFilters;

function setRecentDateAllTime() {
    const sStart = document.getElementById('recent-start-date');
    const sEnd = document.getElementById('recent-end-date');
    const sDate = document.getElementById('recent-date-filter');
    if (sStart) sStart.value = "";
    if (sEnd) sEnd.value = "";
    if (sDate) sDate.value = "all";
    renderRecentShipments();
    showToast("Menampilkan data pengiriman Semua Tanggal.");
}
window.setRecentDateAllTime = setRecentDateAllTime;

function setRecentDateThisMonth() {
    const now = new Date();
    const startStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const endStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const sStart = document.getElementById('recent-start-date');
    const sEnd = document.getElementById('recent-end-date');
    const sDate = document.getElementById('recent-date-filter');
    if (sStart) sStart.value = startStr;
    if (sEnd) sEnd.value = endStr;
    if (sDate) sDate.value = "custom";
    renderRecentShipments();
    showToast(`Menampilkan data pengiriman Bulan Ini (${startStr} s/d ${endStr}).`);
}
window.setRecentDateThisMonth = setRecentDateThisMonth;

function setArchiveDateToday() {
    const todayStr = getLocalTodayDateString();
    const aStart = document.getElementById('archive-start-date');
    const aEnd = document.getElementById('archive-end-date');
    if (aStart) aStart.value = todayStr;
    if (aEnd) aEnd.value = todayStr;
    renderPoDArchiveView();
    showToast("Menampilkan arsip foto PoD Hari Ini.");
}
window.setArchiveDateToday = setArchiveDateToday;

function setArchiveDateThisMonth() {
    const now = new Date();
    const startStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const endStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const aStart = document.getElementById('archive-start-date');
    const aEnd = document.getElementById('archive-end-date');
    if (aStart) aStart.value = startStr;
    if (aEnd) aEnd.value = endStr;
    renderPoDArchiveView();
    showToast(`Menampilkan arsip foto PoD Bulan Ini (${startStr} s/d ${endStr}).`);
}
window.setArchiveDateThisMonth = setArchiveDateThisMonth;

function setArchiveDateAllTime() {
    const aStart = document.getElementById('archive-start-date');
    const aEnd = document.getElementById('archive-end-date');
    if (aStart) aStart.value = "";
    if (aEnd) aEnd.value = "";
    renderPoDArchiveView();
    showToast("Menampilkan seluruh arsip foto PoD (Semua Tanggal).");
}
window.setArchiveDateAllTime = setArchiveDateAllTime;

function canManageShipments(role) {
    const r = (role || currentUserRole || '').toLowerCase();
    if (isKawanLamaUser(r) || r === 'sales_admin' || r === 'sales' || r === 'courier' || r === 'kurir') {
        return false;
    }
    return true; // super_admin, admin_logistik, admin_dm2, dm2, admintrafficdm2, branch_admin, branch, admin_pasar_minggu
}
window.canManageShipments = canManageShipments;

function normalizeAppBranchId(value, fallback = 'pusat') {
    if (window.PasarMingguScope && typeof window.PasarMingguScope.normalizeBranchId === 'function') {
        return window.PasarMingguScope.normalizeBranchId(value, fallback);
    }
    const raw = String(value || '').toLowerCase().trim();
    if (!raw) return fallback;
    if (raw === 'pasarminggu' || raw === 'pasar minggu' || raw === 'pasar_minggu' || raw === 'pasming') return 'pasar_minggu';
    return raw;
}

function getActiveBranchId() {
    const r = (currentUserRole || '').toLowerCase();
    if (isPasarMingguAdmin(r, typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '')) {
        return 'pasar_minggu';
    }
    if (typeof isCikokolAdmin === 'function' && isCikokolAdmin(r, typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '')) {
        return 'cikokol';
    }
    if (r === 'branch_admin' || r === 'branch') {
        return normalizeAppBranchId(typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '', 'cikokol');
    }
    const selectEl = document.getElementById('header-branch-filter');
    if (selectEl) {
        return normalizeAppBranchId(selectEl.value, 'all');
    }
    return 'all';
}
window.getActiveBranchId = getActiveBranchId;

function getTripBranch(t) {
    if (!t) return 'pusat';

    // Prioritaskan branchId eksplisit pada trip jika ada dan bukan 'all'
    if (t.branchId && String(t.branchId).toLowerCase() !== 'all') {
        return normalizeAppBranchId(t.branchId, 'pusat');
    }

    if (t.courierId) {
        let courierUid = t.courierId;
        if (typeof registeredUsers !== 'undefined' && registeredUsers) {
            if (!registeredUsersObjects || !registeredUsersObjects[courierUid]) {
                const foundUid = Object.keys(registeredUsers).find(k => registeredUsers[k] === courierUid);
                if (foundUid) courierUid = foundUid;
            }
        }
        const courierObj = (typeof registeredUsersObjects !== 'undefined' && registeredUsersObjects) ? registeredUsersObjects[courierUid] : null;
        if (courierObj && courierObj.branchId) {
            return normalizeAppBranchId(courierObj.branchId, 'pusat');
        }
        const masterCourier = MASTER_COURIERS.find(c =>
            c.defaultUid === courierUid ||
            c.canonicalId === String(courierUid).toLowerCase() ||
            (Array.isArray(c.matchTokens) && c.matchTokens.includes(String(courierUid).toLowerCase()))
        );
        if (masterCourier && masterCourier.branchId) {
            return normalizeAppBranchId(masterCourier.branchId, 'pusat');
        }
        return 'pusat';
    }

    if (t.branchId) return normalizeAppBranchId(t.branchId, 'pusat');

    return 'pusat';
}
window.getTripBranch = getTripBranch;

function getActiveTaskTypeScope() {
    if (typeof isCikokolAdmin === 'function' && isCikokolAdmin()) {
        return 'barang';
    }
    if (window.PasarMingguScope && typeof window.PasarMingguScope.getPasarMingguTaskScope === 'function') {
        return window.PasarMingguScope.getPasarMingguTaskScope(typeof currentUserRole !== 'undefined' ? currentUserRole : '');
    }
    return 'all';
}
window.getActiveTaskTypeScope = getActiveTaskTypeScope;

function normalizeTripTaskType(tripLike) {
    if (window.PasarMingguScope && typeof window.PasarMingguScope.normalizeTaskType === 'function') {
        return window.PasarMingguScope.normalizeTaskType(tripLike);
    }
    const raw = String(tripLike?.taskType || tripLike?.deliveryType || tripLike?.serviceType || tripLike?.tripType || '').toLowerCase();
    return (raw.includes('faktur') || raw.includes('invoice')) ? 'tukar_faktur' : 'barang';
}
window.normalizeTripTaskType = normalizeTripTaskType;

function isTripInActiveBranch(t) {
    if (isPurchasingUser()) {
        return !!(t && (isAthoriIdentity(t.courierId) || isAthoriIdentity(t.courierName)));
    }
    const activeBranch = getActiveBranchId();
    if (!activeBranch || activeBranch === 'all') return true;
    if (!t) return false;
    if (activeBranch !== 'pasar_minggu' && activeBranch !== 'cikokol' && String(t.branchId || '').toLowerCase() === 'all') return true;
    const tripBranch = getTripBranch(t);
    if (tripBranch !== activeBranch) return false;

    if (activeBranch === 'pasar_minggu') {
        const taskScope = getActiveTaskTypeScope();
        if (taskScope !== 'all') {
            const hasExplicitType = !!(t.taskType || t.deliveryType || t.serviceType || t.tripType);
            if (hasExplicitType) {
                return normalizeTripTaskType(t) === taskScope;
            }
            if (t.courierId) {
                return isCourierInActiveBranch(t.courierId);
            }
            return normalizeTripTaskType(t) === taskScope;
        }
    } else if (activeBranch === 'cikokol') {
        const taskScope = getActiveTaskTypeScope();
        if (taskScope !== 'all') {
            const hasExplicitType = !!(t.taskType || t.deliveryType || t.serviceType || t.tripType);
            if (hasExplicitType) {
                return normalizeTripTaskType(t) === taskScope;
            }
            if (t.courierId) {
                return isCourierInActiveBranch(t.courierId);
            }
            return normalizeTripTaskType(t) === taskScope;
        }
    }
    return true;
}
window.isTripInActiveBranch = isTripInActiveBranch;

function isCourierInActiveBranch(courierUidOrName) {
    const purchasingMode = isPurchasingUser();
    const activeBranch = getActiveBranchId();
    if (!purchasingMode && (!activeBranch || activeBranch === 'all')) return true;
    if (!courierUidOrName) return false;

    const key = String(courierUidOrName).trim();
    const keyLower = key.toLowerCase();

    let courierObj = (typeof registeredUsersObjects !== 'undefined' && registeredUsersObjects) ? registeredUsersObjects[key] : null;
    if (!courierObj && typeof registeredUsers !== 'undefined' && registeredUsers) {
        const foundUid = Object.keys(registeredUsers).find(k => String(registeredUsers[k] || '').toLowerCase() === keyLower);
        if (foundUid && registeredUsersObjects) courierObj = registeredUsersObjects[foundUid];
    }

    const masterMatch = MASTER_COURIERS.find(c =>
        c.defaultUid === key ||
        c.canonicalId === keyLower ||
        String(c.displayName || '').toLowerCase() === keyLower ||
        (Array.isArray(c.matchTokens) && c.matchTokens.includes(keyLower))
    );

    if (purchasingMode) {
        return isAthoriIdentity(courierUidOrName, courierObj || masterMatch);
    }

    const courierBranch = normalizeAppBranchId(
        (courierObj && courierObj.branchId) || (masterMatch && masterMatch.branchId) || 'pusat',
        'pusat'
    );
    if (activeBranch === 'pasar_minggu' || activeBranch === 'cikokol') {
        if (courierBranch !== activeBranch) return false;
        const taskScope = getActiveTaskTypeScope();
        if (taskScope !== 'all') {
            const cType = (window.PasarMingguScope && typeof window.PasarMingguScope.normalizeCourierType === 'function')
                ? window.PasarMingguScope.normalizeCourierType(courierObj || masterMatch || {})
                : 'barang';
            return cType === taskScope;
        }
        return true;
    }
    return courierBranch === activeBranch || courierBranch === 'all';
}
window.isCourierInActiveBranch = isCourierInActiveBranch;

function switchBranchFilter(branchVal) {
    if (typeof renderCourierOptions === 'function') renderCourierOptions();
    if (typeof updateGlobalStats === 'function') updateGlobalStats();
    if (typeof renderRecentShipments === 'function') renderRecentShipments();
    if (typeof renderMonitorUI === 'function') renderMonitorUI();
    if (typeof updateMapMarkers === 'function') updateMapMarkers();
    if (!window.focusedDriverId && typeof window.focusMapOnBranch === 'function') window.focusMapOnBranch(branchVal);
    if (typeof loadChatList === 'function') loadChatList();
    if (typeof renderKPIView === 'function') renderKPIView();
    if (typeof renderManageCouriersList === 'function') renderManageCouriersList();
    if (typeof renderPoDArchiveView === 'function') renderPoDArchiveView();
    if (typeof renderCourierAuditView === 'function') renderCourierAuditView();
    if (window.VolumeComparison && typeof window.VolumeComparison.render === 'function') window.VolumeComparison.render();
    if (typeof updateDynamicAlerts === 'function') updateDynamicAlerts();
    if (typeof window !== 'undefined' && window.fleetModule && typeof window.fleetModule.renderFleetInventoryView === 'function' && typeof canAccessFleetInventory === 'function' && canAccessFleetInventory()) {
        window.fleetModule.renderFleetInventoryView();
    }
    if (typeof syncMasterDataSidebarVisibility === 'function') syncMasterDataSidebarVisibility(branchVal);
    if (typeof applyTrackingConfigToForm === 'function') applyTrackingConfigToForm(window._lastTrackingConfigDoc || {});
}
window.switchBranchFilter = switchBranchFilter;

const HIDDEN_MASTER_DATA_NAV_IDS = [
    'nav-material-master',
    'nav-machine-master',
    'nav-operator-master',
    'nav-branch-master',
    'nav-warehouse-master'
];

const HIDDEN_MASTER_DATA_VIEW_IDS = new Set([
    'view-material-master',
    'view-machine-master',
    'view-operator-master',
    'view-branch-master',
    'view-warehouse-master'
]);

function setSidebarAccessHidden(el, hidden) {
    if (!el) return;
    if (hidden) {
        if (typeof el.setAttribute === 'function') el.setAttribute('data-access-hidden', '1');
        if (el.style && typeof el.style.setProperty === 'function') {
            el.style.setProperty('display', 'none', 'important');
        } else if (el.style) {
            el.style.display = 'none';
        }
    } else {
        if (typeof el.removeAttribute === 'function') el.removeAttribute('data-access-hidden');
        if (el.style && typeof el.style.removeProperty === 'function') {
            el.style.removeProperty('display');
        } else if (el.style) {
            el.style.display = '';
        }
    }
}

function syncMasterDataSidebarVisibility(branchOverride) {
    if (typeof document === 'undefined') return;
    const r = (typeof currentUserRole !== 'undefined' ? String(currentUserRole || '') : '').toLowerCase();
    const branchId = typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '';
    const isKL = typeof isKawanLamaUser === 'function' && isKawanLamaUser(r);
    const isPM = typeof isPasarMingguAdmin === 'function' && isPasarMingguAdmin(r, branchId);
    const isCK = !isPM && typeof isCikokolAdmin === 'function' && isCikokolAdmin(r, branchId);

    let effectiveBranch = 'all';
    if (isPM) {
        effectiveBranch = 'pasar_minggu';
    } else if (isCK) {
        effectiveBranch = 'cikokol';
    } else if (branchOverride !== undefined && branchOverride !== null && String(branchOverride).trim() !== '') {
        effectiveBranch = normalizeAppBranchId(branchOverride, 'all');
    } else if (typeof getActiveBranchId === 'function') {
        effectiveBranch = getActiveBranchId();
    }

    const masterGroup = typeof document.querySelector === 'function'
        ? document.querySelector('.sidebar-accordion-group[data-group="master-data"]')
        : null;
    const navCustomers = typeof document.getElementById === 'function'
        ? document.getElementById('nav-customers')
        : null;

    // Always hide non-customer Master Data items (Materials & SKU, Production Machines, Machine Operators, Branches, Warehouse)
    HIDDEN_MASTER_DATA_NAV_IDS.forEach(id => {
        const item = typeof document.getElementById === 'function' ? document.getElementById(id) : null;
        setSidebarAccessHidden(item, true);
    });

    const hideEntireMasterData = isKL || isPM || isCK || effectiveBranch === 'pasar_minggu';
    const canSeeCustomers = !hideEntireMasterData && (
        typeof isTabAllowedForRole === 'function'
            ? isTabAllowedForRole(typeof currentUserRole !== 'undefined' ? currentUserRole : '', 'customers')
            : true
    );

    setSidebarAccessHidden(navCustomers, !canSeeCustomers);
    setSidebarAccessHidden(masterGroup, !canSeeCustomers);

    // Redirect away if the user is currently on a hidden Master Data view
    const activeSection = typeof document.querySelector === 'function'
        ? document.querySelector('.view-section.active')
        : null;
    if (activeSection && typeof switchTab === 'function') {
        const activeId = activeSection.id || '';
        const isHiddenMasterView = HIDDEN_MASTER_DATA_VIEW_IDS.has(activeId) || (!canSeeCustomers && activeId === 'view-customers');
        if (isHiddenMasterView) {
            switchTab('dashboard');
        }
    }
}
window.syncMasterDataSidebarVisibility = syncMasterDataSidebarVisibility;

function getCourierColor(id, optName = '') {
    if (typeof window.getCourierColor === 'function' && window.getCourierColor !== getCourierColor) {
        return window.getCourierColor(id, optName);
    }
    const checkStr = (String(optName || '') + ' ' + String(id || '')).toLowerCase();
    if (checkStr.includes('ahmad')) return '#2563EB';
    if (checkStr.includes('beto')) return '#0D9488';
    if (/(?:^|[^a-z0-9])eri(?:$|[^a-z0-9]|motor|driver|@)/i.test(checkStr)) return '#16A34A';
    if (checkStr.includes('irfan')) return '#D97706';
    if (checkStr.includes('baihaqi') || checkStr.includes('baikaqi') || checkStr.includes('bayhaqi')) return '#9333EA';
    if (checkStr.includes('haris')) return '#DB2777';
    if (checkStr.includes('umar')) return '#0284C7';
    if (checkStr.includes('noval')) return '#EA580C';
    if (checkStr.includes('jay')) return '#4F46E5';
    if (checkStr.includes('ferdi')) return '#059669';
    if (checkStr.includes('jagat') || checkStr.includes('jagad')) return '#C026D3';
    if (checkStr.includes('rizki')) return '#7C3AED';
    if (checkStr.includes('soleh')) return '#0891B2';
    if (checkStr.includes('romi')) return '#D946EF';
    if (checkStr.includes('firdaus')) return '#CA8A04';
    if (checkStr.includes('alan')) return '#475569';
    if (checkStr.includes('yakub')) return '#DC2626';
    if (checkStr.includes('iwan')) return '#65A30D';
    if (checkStr.includes('agung')) return '#0369A1';
    if (checkStr.includes('husen')) return '#B45309';
    if (checkStr.includes('heri') || checkStr.includes('bbpxn')) return '#1D4ED8';

    const colors = ['#2563EB', '#0D9488', '#16A34A', '#D97706', '#9333EA', '#DB2777', '#0284C7', '#EA580C', '#4F46E5', '#059669', '#C026D3', '#E11D48', '#7C3AED', '#0891B2', '#D946EF', '#CA8A04', '#475569', '#DC2626', '#65A30D', '#0369A1', '#B45309'];
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = id.charCodeAt(i) + ((hash << 5) - hash);
    return colors[Math.abs(hash) % colors.length];
}

function getCourierDisplayName(courierId) {
    if (!courierId) return "";

    // Historical trips retain a readable name without recreating an active account.
    if (['rizki', 'gz9F6MqupoXEFTpOTJJ1aFjtSD52', 'VDyQRzlGiAcIfIetZeiGOtPP6fJ2'].includes(courierId)) {
        return 'Rizki (Nonaktif)';
    }
    if (['ridwan', 'ovruvr4gyrxakceumacloas1b5f2', 'suru5zarkmezz5o6ahor0g1fx073'].includes(String(courierId).trim().toLowerCase())) {
        return 'Ridwan (Nonaktif)';
    }

    const norm = normalizeCourierIdentity(courierId, "");
    if (norm && norm.isMaster) {
        return norm.displayName;
    }

    if (typeof registeredUsers !== 'undefined' && registeredUsers) {
        const uName = registeredUsers[courierId] || registeredUsers[courierId.toLowerCase()];
        if (uName && !uName.toLowerCase().startsWith('carrier')) return uName;
    }

    if (typeof registeredUsersObjects !== 'undefined' && registeredUsersObjects) {
        const u = registeredUsersObjects[courierId] || registeredUsersObjects[courierId.toLowerCase()];
        if (u) {
            if (u.name && !u.name.toLowerCase().startsWith('carrier')) return u.name;
            if (u.email && !u.email.toLowerCase().startsWith('carrier')) return u.email.split('@')[0];
        }
        for (let k in registeredUsersObjects) {
            const user = registeredUsersObjects[k];
            if (user && (user.userId === courierId || user.courierId === courierId)) {
                const targetName = user.name || user.email || '';
                if (targetName && !targetName.toLowerCase().startsWith('carrier')) return targetName;
            }
        }
    }

    return "";
}

function isCourierUser(uid) {
    if (!uid) return false;
    const name = (registeredUsers[uid] || '').toLowerCase();
    const role = (userRoles[uid] || '').toLowerCase();

    if (role === 'trafik' || role === 'traffic' || role === 'admin' || role === 'staff') return false;
    if (name.includes('trafik') || name.includes('traffic') || name.includes('admin') || name.includes('staff')) return false;
    return true;
}

function toggleDarkMode() {
    const el = document.getElementById('dark-mode-toggle');
    if (el) {
        isDarkMode = el.checked;
        document.body.classList.toggle('dark-theme', isDarkMode);
        document.documentElement.classList.toggle('dark-theme', isDarkMode);
        try {
            localStorage.setItem('wtrack_dark_mode', isDarkMode ? '1' : '0');
        } catch (_) {}
    }
}

function initDarkModePreference() {
    let saved = false;
    try {
        saved = localStorage.getItem('wtrack_dark_mode') === '1';
    } catch (_) {}
    isDarkMode = saved;
    if (document.body) document.body.classList.toggle('dark-theme', saved);
    document.documentElement.classList.toggle('dark-theme', saved);
    const el = document.getElementById('dark-mode-toggle');
    if (el) el.checked = saved;
}
if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDarkModePreference);
    } else {
        initDarkModePreference();
    }
}

function getCourierBranchId(courierUidOrName) {
    if (!courierUidOrName) return 'pusat';
    const key = String(courierUidOrName).trim();
    const keyLower = key.toLowerCase();

    let courierObj = (typeof registeredUsersObjects !== 'undefined' && registeredUsersObjects) ? registeredUsersObjects[key] : null;
    if (!courierObj && typeof registeredUsers !== 'undefined' && registeredUsers) {
        const foundUid = Object.keys(registeredUsers).find(k => String(registeredUsers[k] || '').toLowerCase() === keyLower);
        if (foundUid && registeredUsersObjects) courierObj = registeredUsersObjects[foundUid];
    }

    const masterMatch = (typeof MASTER_COURIERS !== 'undefined' && Array.isArray(MASTER_COURIERS))
        ? MASTER_COURIERS.find(c =>
            c.defaultUid === key ||
            c.canonicalId === keyLower ||
            String(c.displayName || '').toLowerCase() === keyLower ||
            (Array.isArray(c.matchTokens) && c.matchTokens.includes(keyLower))
        )
        : null;

    const rawBranch = (courierObj && courierObj.branchId) || (masterMatch && masterMatch.branchId) || 'pusat';
    return (typeof normalizeAppBranchId === 'function')
        ? normalizeAppBranchId(rawBranch, 'pusat')
        : (String(rawBranch || 'pusat').toLowerCase().trim() || 'pusat');
}
window.getCourierBranchId = getCourierBranchId;

function getCourierGpsOnlineWindowMs(courierUidOrName) {
    const DEFAULT_WINDOW_MS = 5 * 60 * 1000;
    const branchKey = getCourierBranchId(courierUidOrName);
    const doc = (typeof window !== 'undefined' && window._lastTrackingConfigDoc) ? window._lastTrackingConfigDoc : {};
    const branchCfg = (typeof resolveBranchTrackingConfig === 'function') ? resolveBranchTrackingConfig(doc, branchKey) : {};
    const intervalMs = Number(branchCfg?.intervalMs);
    if (Number.isFinite(intervalMs) && intervalMs > 0) {
        return Math.max(DEFAULT_WINDOW_MS, intervalMs + 2 * 60 * 1000);
    }
    return DEFAULT_WINDOW_MS;
}
window.getCourierGpsOnlineWindowMs = getCourierGpsOnlineWindowMs;

function isCourierOnline(id) {
    const data = currentOnlineCouriers[id];
    if (!data || typeof data.lat === 'undefined' || typeof data.lng === 'undefined') return false;

    const raw = data.lastUpdated ?? data.timestamp ?? data.updatedAt ?? data.lastUpdate;
    let lastMs = 0;
    if (typeof raw === 'number') {
        if (Number.isFinite(raw) && raw > 0) {
            lastMs = raw < 1e12 ? raw * 1000 : raw;
        }
    } else if (raw && typeof raw === 'object') {
        const secs = Number(raw.seconds ?? raw._seconds);
        if (Number.isFinite(secs) && secs > 0) {
            const nanos = Number(raw.nanoseconds ?? raw._nanoseconds ?? 0);
            lastMs = secs * 1000 + (Number.isFinite(nanos) ? Math.floor(nanos / 1e6) : 0);
        } else if (typeof raw.toMillis === 'function') {
            const ms = Number(raw.toMillis());
            if (Number.isFinite(ms) && ms > 0) lastMs = ms;
        }
    } else if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (/^\d+$/.test(trimmed)) {
            const num = Number(trimmed);
            if (Number.isFinite(num) && num > 0) lastMs = num < 1e12 ? num * 1000 : num;
        } else if (trimmed) {
            const parsed = new Date(trimmed).getTime();
            if (Number.isFinite(parsed) && parsed > 0) lastMs = parsed;
        }
    }

    if (!lastMs) return true;
    const onlineWindowMs = (typeof getCourierGpsOnlineWindowMs === 'function')
        ? getCourierGpsOnlineWindowMs(id)
        : (5 * 60 * 1000);
    return (Date.now() - lastMs) < onlineWindowMs;
}

function showToast(msg) {
    const toast = document.createElement('div');
    toast.className = 'position-fixed bottom-0 end-0 p-3';
    toast.style.zIndex = '9999';
    toast.innerHTML = `
        <div class="toast show bg-dark text-white rounded-3 shadow-lg p-3 extra-small">
            <i class="bi bi-info-circle me-2 text-warning"></i>${msg}
        </div>
    `;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

function safeSplitPhotoUrls(val) {
    if (!val) return [];
    if (Array.isArray(val)) {
        const res = [];
        val.forEach(u => {
            safeSplitPhotoUrls(u).forEach(x => {
                if (x && !res.includes(x)) res.push(x);
            });
        });
        return res;
    }
    if (typeof val !== 'string') return [];
    const trimmed = val.trim();
    if (!trimmed) return [];
    
    // Split on comma ONLY if followed by http://, https://, or data: to avoid breaking base64 data URLs
    return trimmed.split(/,(?=\s*(?:https?:\/\/|data:))/).map(s => s.trim()).filter(Boolean);
}
window.safeSplitPhotoUrls = safeSplitPhotoUrls;

function extractDestinationPhotos(d, t = null) {
    if (!d) d = {};

    const explicitSjList = [];
    const addExplicitSj = (val) => {
        safeSplitPhotoUrls(val).forEach(u => {
            if (u && !explicitSjList.includes(u)) explicitSjList.push(u);
        });
    };
    if (d.proofPhotoSjItems) addExplicitSj(d.proofPhotoSjItems);
    if (d.proofPhotoSj) addExplicitSj(d.proofPhotoSj);
    if (d.proofSJUrl) addExplicitSj(d.proofSJUrl);

    let explicitItems = [];
    if (d.proofPhotoItems) {
        explicitItems = safeSplitPhotoUrls(d.proofPhotoItems);
    }

    const allUrls = [];
    const addUrl = (val) => {
        const list = safeSplitPhotoUrls(val);
        list.forEach(u => {
            if (u && !allUrls.includes(u)) allUrls.push(u);
        });
    };

    if (explicitSjList.length > 0) addUrl(explicitSjList);
    if (explicitItems.length > 0) addUrl(explicitItems);
    if (d.proofPhotoUrl) addUrl(d.proofPhotoUrl);
    if (d.pendingProofPhotoUrl) addUrl(d.pendingProofPhotoUrl);
    if (d.proofUrl) addUrl(d.proofUrl);
    if (d.photoUrl) addUrl(d.photoUrl);
    if (d.photo) addUrl(d.photo);
    if (d.proofPhoto) addUrl(d.proofPhoto);
    if (d.proof) addUrl(d.proof);
    if (d.imgUrl) addUrl(d.imgUrl);
    if (d.image) addUrl(d.image);

    // Pastikan foto yang diekstrak HANYA milik destinasi (d),
    // JANGAN mengambil foto adminBulkSjUrl / adminBulkSjUrls dari trip (t)
    // agar surat jalan bulk kantor tidak tercampur sebagai bukti pengiriman (PoD) per-toko.

    if (allUrls.length === 0) {
        return { sjUrl: '', sjUrls: [], itemUrl: '', itemUrls: [], pendingUrl: '', allUrls: [] };
    }

    const sjUrls = explicitSjList.length > 0 ? explicitSjList : (allUrls[0] ? [allUrls[0]] : []);
    const sjUrl = sjUrls.join(',');
    let itemUrls = explicitItems.length > 0
        ? explicitItems
        : allUrls.filter(u => !sjUrls.includes(u));

    if (itemUrls.length === 0 && explicitItems.length > 0) {
        itemUrls = explicitItems;
    } else if (itemUrls.length === 0 && explicitSjList.length === 0 && explicitItems.length === 0 && sjUrls.length > 0) {
        itemUrls = [sjUrls[0]];
    }

    return {
        sjUrl: sjUrl,
        sjUrls: sjUrls,
        itemUrl: itemUrls.join(','),
        itemUrls: itemUrls,
        pendingUrl: d.pendingProofPhotoUrl || '',
        allUrls: allUrls
    };
}

function hasRealProofPhoto(d) {
    if (!d) return false;
    const url = d.proofPhotoUrl || d.proofPhotoSj || (d.proofPhotoItems && d.proofPhotoItems[0]) || d.proofUrl || d.photoUrl || '';
    if (typeof url !== 'string') return false;
    const clean = url.trim();
    if (clean.length < 10) return false;
    if (clean === '-' || clean === 'none' || clean === 'undefined' || clean === 'null' || clean === 'false') return false;
    if (clean.startsWith('data:image/svg+xml')) return false; // Ignore placeholder dummy SVG
    return clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:image/');
}
window.hasRealProofPhoto = hasRealProofPhoto;

function parseCompletionTimestamp(value) {
    if (value == null || value === '') return 0;
    let ms;
    try {
        if (typeof value.toMillis === 'function') ms = value.toMillis();
        else if (typeof value.toDate === 'function') ms = value.toDate().getTime();
        else if (value.seconds !== undefined || value._seconds !== undefined) ms = Number(value.seconds ?? value._seconds) * 1000;
        else if (typeof value === 'number') ms = value;
        else if (value instanceof Date || typeof value === 'string') ms = new Date(value).getTime();
    } catch { return 0; }
    return Number.isFinite(ms) && ms > 0 ? ms : 0;
}

function destinationCompletionMs(destination, trip = {}) {
    const ownTime = parseCompletionTimestamp(destination.completedTime) || parseCompletionTimestamp(destination.completedAt);
    if (ownTime) return ownTime;
    // A route's finish time must not become the finish time of every earlier stop.
    if ((trip.destinations || []).length > 1) return 0;
    return parseCompletionTimestamp(trip.completedTime) || parseCompletionTimestamp(trip.completedAt);
}

function formatCompletionWIB(ms, includeDate = false) {
    if (!ms) return '-';
    const options = {timeZone:'Asia/Jakarta', hour:'2-digit', minute:'2-digit', hourCycle:'h23'};
    if (includeDate) Object.assign(options, {day:'2-digit', month:'2-digit', year:'numeric'});
    return new Intl.DateTimeFormat('id-ID', options).format(new Date(ms)) + ' WIB';
}

function shipmentStatusTime(destination, trip, status) {
    if (status === 'completed') {
        const ms = destinationCompletionMs(destination, trip);
        return ms ? formatCompletionWIB(ms) : 'Waktu selesai tidak tersedia';
    }
    const ms = parseCompletionTimestamp(destination.arrivalTime);
    return ms ? formatCompletionWIB(ms) : 'On Delivery';
}

function isTripInDateRange(t, startMs, endMs) {
    if (!t) return false;
    if ((!startMs || startMs <= 0) && (!endMs || endMs === Infinity)) return true;

    const parseMs = function(obj) {
        if (!obj) return 0;
        if (typeof obj === 'number') return obj;
        if (obj.seconds !== undefined) return obj.seconds * 1000;
        if (obj._seconds !== undefined) return obj._seconds * 1000;
        if (typeof obj.toDate === 'function') return obj.toDate().getTime();
        if (typeof obj === 'string') {
            const d = new Date(obj);
            if (!isNaN(d.getTime())) return d.getTime();
            const parts = obj.split(/[\/\-]/);
            if (parts.length === 3) {
                const day = parseInt(parts[0], 10);
                const mon = parseInt(parts[1], 10) - 1;
                const year = parseInt(parts[2], 10);
                if (day > 0 && mon >= 0 && year > 2000) {
                    return new Date(year, mon, day).getTime();
                }
            }
            return 0;
        }
        if (obj instanceof Date) return obj.getTime();
        return 0;
    };

    let tripMs = parseMs(t.dateFolder) || parseMs(t.date) || parseMs(t.assignedAt) || parseMs(t.assignedTime) || parseMs(t.acceptedTime);
    if (!tripMs && t.id && t.id.startsWith('TRIP_')) {
        tripMs = parseInt(t.id.replace('TRIP_', '')) || 0;
    }
    if (!tripMs && t.destinations && t.destinations.length > 0) {
        for (let i = 0; i < t.destinations.length; i++) {
            const d = t.destinations[i];
            const dMs = parseMs(d?.assignedAt) || parseMs(d?.date);
            if (dMs > 0) { tripMs = dMs; break; }
        }
    }

    const minMs = startMs || 0;
    const maxMs = endMs || Infinity;

    return tripMs > 0 && tripMs >= minMs && tripMs <= maxMs;
}
window.isTripInDateRange = isTripInDateRange;

function openPoDModal(url) {
    if (!url) return;
    const urls = safeSplitPhotoUrls(url);
    if (urls.length === 0) return;

    const img = document.getElementById('modalImg');
    const btn = document.getElementById('downloadBtn');
    const thumbContainer = document.getElementById('modalThumbnails');
    const counterEl = document.getElementById('modalPhotoCounter');

    function setActiveImage(idx) {
        const targetUrl = urls[idx];
        if (img) img.src = targetUrl;
        if (btn) btn.href = targetUrl;
        if (counterEl) {
            if (urls.length > 1) {
                counterEl.textContent = `Foto ${idx + 1} / ${urls.length}`;
                counterEl.classList.remove('d-none');
            } else {
                counterEl.textContent = '';
                counterEl.classList.add('d-none');
            }
        }

        if (thumbContainer && urls.length > 1) {
            const thumbs = thumbContainer.querySelectorAll('img');
            thumbs.forEach((t, i) => {
                if (i === idx) {
                    t.style.border = '2px solid #3B82F6';
                    t.style.opacity = '1';
                } else {
                    t.style.border = '2px solid transparent';
                    t.style.opacity = '0.5';
                }
            });
        }
    }

    if (thumbContainer) {
        if (urls.length > 1) {
            thumbContainer.style.setProperty('display', 'flex', 'important');
            thumbContainer.innerHTML = urls.map((u, i) => `
                <img src="${u}" class="rounded cursor-pointer" style="width: 44px; height: 44px; object-fit: cover; transition: all 0.2s;" onclick="window._setActivePoDImage(${i})" title="Foto #${i + 1}">
            `).join('');
            window._setActivePoDImage = setActiveImage;
        } else {
            thumbContainer.style.setProperty('display', 'none', 'important');
            thumbContainer.innerHTML = '';
        }
    }

    setActiveImage(0);

    const modalEl = document.getElementById('imageModal');
    if (modalEl) {
        if (typeof bootstrap !== 'undefined' && bootstrap.Modal) {
            try {
                const instance = bootstrap.Modal.getOrCreateInstance(modalEl);
                instance.show();
                return;
            } catch(e) {
                console.warn("Bootstrap modal show fallback:", e);
            }
        }
        modalEl.classList.add('show');
        modalEl.style.display = 'block';
        document.body.classList.add('modal-open');
    }
}

let isNotificationRead = false;
let lastNotifCount = 0;

function toggleNotifDropdown(e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }
    const dropdown = document.getElementById('notif-dropdown');
    if (!dropdown) return;

    const isHidden = dropdown.style.display === 'none' || dropdown.classList.contains('d-none');
    if (isHidden) {
        dropdown.classList.remove('d-none');
        dropdown.style.display = 'block';

        // Mark as read and hide alert red badge immediately when opened
        isNotificationRead = true;
        const badgeEl = document.getElementById('notif-badge');
        if (badgeEl) badgeEl.classList.add('d-none');

        updateNotificationBell();
    } else {
        dropdown.classList.add('d-none');
        dropdown.style.display = 'none';
    }
}

function handleNotificationClick(index, e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }

    // Mark as read and hide alert red badge
    isNotificationRead = true;
    const badgeEl = document.getElementById('notif-badge');
    if (badgeEl) badgeEl.classList.add('d-none');

    // Close dropdown
    const dropdown = document.getElementById('notif-dropdown');
    if (dropdown) {
        dropdown.classList.add('d-none');
        dropdown.style.display = 'none';
    }

    const item = notificationItems[index];
    if (!item) return;

    if (item.tripId) {
        focusOnTrip(item.tripId);
    } else if (item.fleetVehicleId && typeof openFleetVehicleForRenewal === 'function') {
        openFleetVehicleForRenewal(item.fleetVehicleId);
    } else if (item.courierId) {
        focusOnCourier(item.courierId, true);
    } else if (item.tab) {
        switchTab(item.tab, document.querySelector(`[onclick*="${item.tab}"]`));
    }
}

function focusOnTrip(tripId) {
    switchTab('monitor', document.querySelector('[onclick*="monitor"]'));

    const trip = allCurrentTrips.find(t => t.id === tripId || t.id.substring(0, 8) === tripId || (t.id && tripId.includes(t.id)));
    if (!trip) {
        showToast("Data pengiriman tidak ditemukan.");
        return;
    }

    if (trip.courierId && currentOnlineCouriers[trip.courierId]) {
        focusOnCourier(trip.courierId, true);
        return;
    }

    let targetPos = null;
    if (trip.acceptLatitude && trip.acceptLongitude) {
        targetPos = [parseFloat(trip.acceptLatitude), parseFloat(trip.acceptLongitude)];
    } else if (trip.destinations && trip.destinations.length > 0) {
        const d = trip.destinations.find(x => x.status === 'in_progress' || x.status === 'arrived') || trip.destinations[0];
        if (d && (d.latitude || d.lat) && (d.longitude || d.lng)) {
            targetPos = [parseFloat(d.latitude || d.lat), parseFloat(d.longitude || d.lng)];
        }
    }

    const targetMap = (typeof mapMonitor !== 'undefined' && mapMonitor) ? mapMonitor : (typeof map !== 'undefined' ? map : null);
    if (targetPos && !isNaN(targetPos[0]) && !isNaN(targetPos[1]) && targetMap) {
        setTimeout(() => {
            if (typeof targetMap.invalidateSize === 'function') targetMap.invalidateSize();
            targetMap.flyTo(targetPos, 16, { duration: 1.5 });

            if (typeof monitorMarkersLayer !== 'undefined' && monitorMarkersLayer) {
                monitorMarkersLayer.eachLayer(marker => {
                    if (marker.tripId === trip.id && typeof marker.openPopup === 'function') {
                        marker.openPopup();
                    }
                });
            }
        }, 350);
    }

    const searchInput = document.getElementById('recent-shipment-search');
    if (searchInput) {
        searchInput.value = trip.id.substring(0, 8);
        if (typeof renderRecentShipments === 'function') {
            renderRecentShipments(trip.id.substring(0, 8));
        }
    }

    showToast("Membuka lokasi pengiriman #" + trip.id.substring(Math.max(0, trip.id.length - 6)));
}

function updateHeaderDate() {
    const el = document.getElementById('current-date-text');
    if (el) {
        const now = new Date();
        const options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
        el.innerText = now.toLocaleDateString('id-ID', options);
    }
}
document.addEventListener('DOMContentLoaded', updateHeaderDate);
setTimeout(updateHeaderDate, 100);

document.addEventListener('click', (e) => {
    const dropdown = document.getElementById('notif-dropdown');
    const btn = document.getElementById('notif-bell-btn');
    if (dropdown && (dropdown.style.display === 'block' || !dropdown.classList.contains('d-none'))) {
        if (!dropdown.contains(e.target) && (!btn || !btn.contains(e.target))) {
            dropdown.classList.add('d-none');
            dropdown.style.display = 'none';
        }
    }
});

// --- Helper Deteksi Waktu & Peringatan Khusus Hari Ini (By Today Only) ---
let currentActiveAlertDay = getLocalTodayDateString();

function isTripToday(t) {
    if (!t) return false;
    const now = new Date();
    const todayY = now.getFullYear();
    const todayM = now.getMonth();
    const todayD = now.getDate();
    const todayDateStr = `${todayY}-${String(todayM + 1).padStart(2, '0')}-${String(todayD).padStart(2, '0')}`;

    if (t.date) {
        if (typeof t.date.toDate === 'function') {
            const d = t.date.toDate();
            return d.getFullYear() === todayY && d.getMonth() === todayM && d.getDate() === todayD;
        }
        if (typeof t.date.seconds === 'number') {
            const d = new Date(t.date.seconds * 1000);
            return d.getFullYear() === todayY && d.getMonth() === todayM && d.getDate() === todayD;
        }
        if (typeof t.date === 'string') {
            const s = t.date.trim();
            if (s.startsWith(todayDateStr)) return true;
            const parsed = new Date(s);
            if (!isNaN(parsed.getTime())) {
                return parsed.getFullYear() === todayY && parsed.getMonth() === todayM && parsed.getDate() === todayD;
            }
        }
    }

    if (t.dateFolder && typeof t.dateFolder === 'string') {
        if (t.dateFolder.trim() === todayDateStr) return true;
    }

    if (t.createdAt) {
        if (typeof t.createdAt.toDate === 'function') {
            const d = t.createdAt.toDate();
            return d.getFullYear() === todayY && d.getMonth() === todayM && d.getDate() === todayD;
        }
        if (typeof t.createdAt.seconds === 'number') {
            const d = new Date(t.createdAt.seconds * 1000);
            return d.getFullYear() === todayY && d.getMonth() === todayM && d.getDate() === todayD;
        }
        if (typeof t.createdAt === 'string') {
            const s = t.createdAt.trim();
            if (s.startsWith(todayDateStr)) return true;
            const parsed = new Date(s);
            if (!isNaN(parsed.getTime())) {
                return parsed.getFullYear() === todayY && parsed.getMonth() === todayM && parsed.getDate() === todayD;
            }
        }
    }

    if (t.id && typeof t.id === 'string' && t.id.startsWith('TRIP_')) {
        const clean = t.id.replace('TRIP_', '').split('_')[0];
        const ts = parseInt(clean, 10);
        if (!isNaN(ts)) {
            const d = ts > 1e11 ? new Date(ts) : new Date(ts * 1000);
            return d.getFullYear() === todayY && d.getMonth() === todayM && d.getDate() === todayD;
        }
    }

    return false;
}
window.isTripToday = isTripToday;

function isDestinationPendingToday(d, trip) {
    if (!d || d.status !== 'pending_approval') return false;
    const now = new Date();
    const todayY = now.getFullYear();
    const todayM = now.getMonth();
    const todayD = now.getDate();
    const todayDateStr = `${todayY}-${String(todayM + 1).padStart(2, '0')}-${String(todayD).padStart(2, '0')}`;

    const destTime = d.pendingAt || d.reportedAt || d.updatedAt || d.timestamp || d.arrivedAt;
    if (destTime) {
        if (typeof destTime.toDate === 'function') {
            const dt = destTime.toDate();
            return dt.getFullYear() === todayY && dt.getMonth() === todayM && dt.getDate() === todayD;
        }
        if (typeof destTime.seconds === 'number') {
            const dt = new Date(destTime.seconds * 1000);
            return dt.getFullYear() === todayY && dt.getMonth() === todayM && dt.getDate() === todayD;
        }
        if (typeof destTime === 'string') {
            const s = destTime.trim();
            if (s.startsWith(todayDateStr)) return true;
            const parsed = new Date(s);
            if (!isNaN(parsed.getTime())) {
                return parsed.getFullYear() === todayY && parsed.getMonth() === todayM && parsed.getDate() === todayD;
            }
        }
        if (typeof destTime === 'number') {
            const dt = destTime > 1e11 ? new Date(destTime) : new Date(destTime * 1000);
            return dt.getFullYear() === todayY && dt.getMonth() === todayM && dt.getDate() === todayD;
        }
    }

    return isTripToday(trip);
}
window.isDestinationPendingToday = isDestinationPendingToday;

function checkDayRollover() {
    const today = getLocalTodayDateString();
    if (today !== currentActiveAlertDay) {
        console.log(`[Wtrack Alert System] Pergantian hari (${currentActiveAlertDay} -> ${today}). Mereset alert hari baru.`);
        currentActiveAlertDay = today;
        dismissedAlertIds.clear();
        alertsClearedAt = 0;
        isNotificationRead = false;
        pmStationaryTrackerState = null;
        lastPmStationaryAlertSignature = '';
        try { if (typeof localStorage !== 'undefined') localStorage.removeItem(PM_STATIONARY_STORAGE_KEY); } catch (_) {}
        if (typeof updateHeaderDate === 'function') {
            updateHeaderDate();
        }
        updateDynamicAlerts();
    }
}
window.checkDayRollover = checkDayRollover;

// Interval cek pergantian hari setiap 30 menit (1.800.000 ms) untuk memastikan alert otomatis bersih saat berganti hari
if (typeof window !== 'undefined' && !window._dayRolloverInterval) {
    window._dayRolloverInterval = setInterval(checkDayRollover, 30 * 60 * 1000);
}
if (typeof window !== 'undefined' && typeof setInterval === 'function' && !window._pmStationaryAlertInterval) {
    window._pmStationaryAlertInterval = setInterval(() => {
        if (typeof syncPasarMingguStationaryAlerts === 'function') {
            syncPasarMingguStationaryAlerts(false);
        }
    }, 60 * 1000);
}

const PM_STATIONARY_STORAGE_KEY = 'wtrack_pm_stationary_tracker_v1';
const CIKOKOL_STATIONARY_STORAGE_KEY = 'wtrack_cikokol_stationary_tracker_v1';
let pmStationaryTrackerState = null;
let cikokolStationaryTrackerState = null;
let lastPmStationaryAlertSignature = '';

function loadStationaryTrackerState(storageKey, todayStr) {
    try {
        if (typeof localStorage === 'undefined') return null;
        const raw = localStorage.getItem(storageKey);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || parsed.day !== todayStr || typeof parsed.couriers !== 'object') {
            localStorage.removeItem(storageKey);
            return null;
        }
        return parsed;
    } catch (_) {
        return null;
    }
}

function saveStationaryTrackerState(storageKey, state) {
    try {
        if (typeof localStorage === 'undefined' || !state) return;
        localStorage.setItem(storageKey, JSON.stringify(state));
    } catch (_) {}
}

function isCurrentUserPasarMingguRole() {
    const role = typeof currentUserRole !== 'undefined' ? currentUserRole : '';
    const branchId = typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '';
    return typeof isPasarMingguAdmin === 'function' && isPasarMingguAdmin(role, branchId);
}

function isCurrentUserCikokolRole() {
    const role = typeof currentUserRole !== 'undefined' ? currentUserRole : '';
    const branchId = typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '';
    return typeof isCikokolAdmin === 'function' && isCikokolAdmin(role, branchId);
}

function getPasarMingguStationaryAlerts(nowMs = Date.now()) {
    const isPM = isCurrentUserPasarMingguRole();
    const isCK = !isPM && isCurrentUserCikokolRole();
    if (!isPM && !isCK) return [];
    const scopeApi = (typeof window !== 'undefined' && window.PasarMingguScope)
        ? window.PasarMingguScope
        : (typeof PasarMingguScope !== 'undefined' ? PasarMingguScope : null);
    if (!scopeApi || typeof scopeApi.evaluateStationaryCouriers !== 'function') return [];

    const todayStr = getLocalTodayDateString();
    const tripsList = typeof getScopedTrips === 'function'
        ? getScopedTrips(typeof allCurrentTrips !== 'undefined' ? allCurrentTrips : [])
        : (typeof allCurrentTrips !== 'undefined' ? allCurrentTrips : []);

    const activeTripCourierIds = new Set();
    const activeTripByCourier = {};
    (tripsList || []).forEach(t => {
        if (!t || t.status === 'pool') return;
        if (t.status !== 'in_progress' && t.status !== 'assigned') return;
        if (typeof isTripToday === 'function' && !isTripToday(t)) return;
        if (typeof isTripInActiveBranch === 'function' && !isTripInActiveBranch(t)) return;
        if (!t.courierId) return;
        activeTripCourierIds.add(t.courierId);
        if (!activeTripByCourier[t.courierId]) {
            activeTripByCourier[t.courierId] = t;
        }
    });

    const onlineMap = (typeof currentOnlineCouriers !== 'undefined' && currentOnlineCouriers && typeof currentOnlineCouriers === 'object')
        ? currentOnlineCouriers
        : {};
    const storageKey = isCK ? CIKOKOL_STATIONARY_STORAGE_KEY : PM_STATIONARY_STORAGE_KEY;
    const memState = isCK ? cikokolStationaryTrackerState : pmStationaryTrackerState;
    const existingState = (memState && memState.day === todayStr)
        ? memState
        : loadStationaryTrackerState(storageKey, todayStr);

    const result = scopeApi.evaluateStationaryCouriers({
        onlineCouriers: onlineMap,
        activeTripCourierIds,
        trackerState: existingState,
        nowMs,
        todayStr,
        isCourierAllowed: cid => (typeof isCourierInActiveBranch === 'function' ? isCourierInActiveBranch(cid) : true)
    });

    if (isCK) {
        cikokolStationaryTrackerState = result.state;
    } else {
        pmStationaryTrackerState = result.state;
    }
    saveStationaryTrackerState(storageKey, result.state);

    const usersMap = typeof registeredUsers !== 'undefined' && registeredUsers ? registeredUsers : {};
    const usersObjMap = typeof registeredUsersObjects !== 'undefined' && registeredUsersObjects ? registeredUsersObjects : {};

    return (result.alerts || [])
        .filter(a => !dismissedAlertIds.has(a.alertId))
        .map(a => {
            const courierName = (typeof getCourierDisplayName === 'function' ? getCourierDisplayName(a.courierId) : '')
                || usersMap[a.courierId]
                || a.courierId.substring(0, 8);
            const uObj = usersObjMap[a.courierId] || null;
            const vType = typeof getCourierVehicleType === 'function'
                ? getCourierVehicleType(a.courierId, courierName)
                : String(uObj?.vehicleType || uObj?.vehicle || '').toLowerCase();
            const roleRaw = String(uObj?.role || '').toLowerCase();
            const isDriver = vType === 'mobil' || vType.includes('mobil') || roleRaw === 'driver' || roleRaw === 'sopir' || roleRaw === 'supir';
            const roleLabel = isDriver ? 'Driver' : 'Kurir';

            const activeTrip = activeTripByCourier[a.courierId] || null;
            let activeDestName = '';
            if (activeTrip && Array.isArray(activeTrip.destinations) && activeTrip.destinations.length > 0) {
                const targetDest = activeTrip.destinations.find(d => d && (d.status === 'arrived' || d.status === 'in_progress'))
                    || activeTrip.destinations.find(d => d && d.status !== 'done' && d.status !== 'completed' && d.status !== 'delivered')
                    || activeTrip.destinations[0];
                activeDestName = String(targetDest?.locationName || targetDest?.customer || targetDest?.clientName || '').trim();
            }

            return {
                ...a,
                courierName,
                roleLabel,
                activeTrip,
                activeDestName
            };
        });
}

function syncPasarMingguStationaryAlerts(forceRender = false) {
    if (!isCurrentUserPasarMingguRole() && !isCurrentUserCikokolRole()) return;
    const alerts = getPasarMingguStationaryAlerts();
    const sig = alerts.map(a => `${a.alertId}:${a.durationMinutes}`).join('|');
    if (forceRender || sig !== lastPmStationaryAlertSignature) {
        lastPmStationaryAlertSignature = sig;
        if (typeof updateDynamicAlerts === 'function') {
            updateDynamicAlerts();
        }
    }
}
if (typeof window !== 'undefined') {
    window.getPasarMingguStationaryAlerts = getPasarMingguStationaryAlerts;
    window.syncPasarMingguStationaryAlerts = syncPasarMingguStationaryAlerts;
}

function getFleetTaxKirAlerts(nowOverride = null) {
    const role = typeof currentUserRole !== 'undefined' ? currentUserRole : '';
    const email = typeof getCurrentUserEmail === 'function'
        ? getCurrentUserEmail()
        : (typeof currentUserEmail !== 'undefined' ? currentUserEmail : '');
    const hasAccess = typeof canAccessFleetInventory === 'function'
        ? canAccessFleetInventory(role, email)
        : (String(role || '').toLowerCase() === 'super_admin' || String(role || '').toLowerCase() === 'superadmin' || String(role || '').toLowerCase() === 'admin' || String(email || '').toLowerCase().trim() === 'adminpasming@gmail.com');
    if (!hasAccess) return [];
    const fleetApi = (typeof window !== 'undefined' && window.fleetModule) ? window.fleetModule : null;
    if (!fleetApi || typeof fleetApi.getDueTaxAndKirAlerts !== 'function') return [];
    return fleetApi.getDueTaxAndKirAlerts(nowOverride) || [];
}

function openFleetVehicleForRenewal(vehicleId) {
    if (typeof switchTab === 'function') {
        switchTab('fleet-inventory', typeof document !== 'undefined' ? document.getElementById('nav-fleet-inventory') : null);
    }
    if (typeof window !== 'undefined' && window.fleetModule && typeof window.fleetModule.renderFleetInventoryView === 'function') {
        window.fleetModule.renderFleetInventoryView();
    }
    if (vehicleId && typeof window !== 'undefined' && window.fleetModule && typeof window.fleetModule.openEditFleetModal === 'function') {
        setTimeout(() => {
            window.fleetModule.openEditFleetModal(vehicleId);
        }, 80);
    }
}
if (typeof window !== 'undefined') {
    window.getFleetTaxKirAlerts = getFleetTaxKirAlerts;
    window.openFleetVehicleForRenewal = openFleetVehicleForRenewal;
}

function updateNotificationBell() {
    checkDayRollover();
    const listEl = document.getElementById('notif-list-container');
    const badgeEl = document.getElementById('notif-badge');
    const countTextEl = document.getElementById('notif-count-text');

    notificationItems = [];

    // 0. Khusus Pasar Minggu & Cikokol: Alert kurir/driver diam > 30 menit di lokasi yang sama
    const stationaryAlerts = getPasarMingguStationaryAlerts();
    stationaryAlerts.forEach(sa => {
        notificationItems.push({
            id: sa.alertId,
            type: 'danger',
            icon: 'bi-geo-alt-fill',
            title: `Diam > 30 Menit: ${sa.courierName}`,
            desc: `${sa.roleLabel} di lokasi yang sama selama ${sa.durationLabel}${sa.activeDestName ? ` (${sa.activeDestName})` : ''}`,
            tab: 'monitor',
            courierId: sa.courierId
        });
    });

    // 0b. Alert Pajak Tahunan & Uji KIR Armada (H-7 hingga lewat jatuh tempo, muncul tiap hari sampai diperbarui di Fleet Inventory)
    const fleetTaxKirAlerts = getFleetTaxKirAlerts();
    fleetTaxKirAlerts.forEach(fa => {
        if (dismissedAlertIds.has(fa.alertId)) return;
        notificationItems.push({
            id: fa.alertId,
            type: fa.isOverdue ? 'danger' : 'warning',
            icon: 'bi-truck-front-fill',
            title: fa.title,
            desc: `${fa.summaryText} • Perbarui di Fleet Inventory`,
            tab: 'fleet-inventory',
            fleetVehicleId: fa.vehicleId
        });
    });

    // 1. Peringatan Lapor Klien Tutup / Pending Approval HANYA UNTUK HARI INI
    const scopedTrips = getScopedTrips(allCurrentTrips);
    scopedTrips.forEach(t => {
        if (!t || t.status === 'pool') return;
        if (typeof isTripInActiveBranch === 'function' && !isTripInActiveBranch(t)) return;
        if (t.destinations) {
            t.destinations.forEach((d, idx) => {
                if (d.status === 'pending_approval' && isDestinationPendingToday(d, t)) {
                    const stopIdx = d.stopIndex ?? (idx + 1);
                    const alertId = `pending_app_${t.id}_${stopIdx}`;
                    if (!dismissedAlertIds.has(alertId)) {
                        const effCid = t.courierId || t.previousCourierId || '';
                        const cName = (typeof getCourierDisplayName === 'function' && effCid ? getCourierDisplayName(effCid) : '') || registeredUsers[effCid] || t.courierName || t.previousCourierName || (effCid ? effCid.substring(0,8) : 'Kurir');
                        notificationItems.push({
                            id: alertId,
                            type: 'warning',
                            icon: 'bi-exclamation-triangle',
                            title: `Lapor Klien Tutup: ${d.locationName || 'Destination'}`,
                            desc: `Kurir ${cName} mengajukan pending (${d.pendingReason || 'Klien Tutup'})`,
                            tab: 'dashboard',
                            tripId: t.id,
                            courierId: effCid
                        });
                    }
                }
            });
        }
    });

    // 2. Info Pengiriman Aktif HARI INI SAJA (bukan akumulasi trip lama)
    const activeTodayCount = scopedTrips.filter(t => t && t.status !== 'pool' && (typeof isTripInActiveBranch !== 'function' || isTripInActiveBranch(t)) && (t.status === 'in_progress' || t.status === 'assigned') && isTripToday(t)).length;
    if (activeTodayCount > 0) {
        notificationItems.push({
            type: 'info',
            icon: 'bi-truck',
            title: `${activeTodayCount} Pengiriman Aktif Hari Ini`,
            desc: `Ada ${activeTodayCount} tugas pengiriman berjalan hari ini`,
            tab: isKawanLamaUser(currentUserRole) ? 'dashboard' : 'dispatch'
        });
    }

    const totalCount = notificationItems.length;

    // Reset read state if new notification items arrive
    if (totalCount > lastNotifCount) {
        isNotificationRead = false;
    }
    lastNotifCount = totalCount;

    if (badgeEl) {
        if (totalCount > 0 && !isNotificationRead) {
            badgeEl.innerText = totalCount;
            badgeEl.classList.remove('d-none');
        } else {
            badgeEl.classList.add('d-none');
        }
    }

    if (countTextEl) {
        countTextEl.innerText = `${totalCount} Peringatan`;
    }

    if (!listEl) return;
    if (totalCount === 0) {
        listEl.innerHTML = '<div class="text-center py-4 text-muted extra-small"><i class="bi bi-check-circle fs-4 d-block mb-1 text-success"></i>Tidak ada peringatan baru hari ini. Semua lancar!</div>';
    } else {
        listEl.innerHTML = notificationItems.map((item, idx) => {
            const bgClass = item.type === 'danger' ? '#FEF2F2' : item.type === 'warning' ? '#FFFBEB' : '#F0F9FF';
            const iconColor = item.type === 'danger' ? 'text-danger' : item.type === 'warning' ? 'text-warning' : 'text-primary';
            return `
                <div class="p-3 border-bottom d-flex align-items-start gap-3 cursor-pointer" style="background: ${bgClass}; transition: 0.2s;" onclick="handleNotificationClick(${idx}, event)">
                    <div class="${iconColor} fs-5 mt-1"><i class="bi ${item.icon}"></i></div>
                    <div class="flex-grow-1">
                        <div class="fw-bold extra-small text-dark">${item.title}</div>
                        <div class="extra-small text-muted" style="font-size: 0.7rem;">${item.desc}</div>
                    </div>
                    <div class="text-muted extra-small" style="font-size: 0.65rem;">
                        <i class="bi bi-chevron-right"></i>
                    </div>
                </div>
            `;
        }).join('');
    }
}

let alertsClearedAt = 0;
const dismissedAlertIds = new Set();

function clearAllPriorityAlerts() {
    alertsClearedAt = Date.now();
    (allCurrentTrips || []).forEach(t => {
        if (t.destinations) {
            t.destinations.forEach(d => {
                if (d.status === 'pending_approval') {
                    dismissedAlertIds.add(`pending_app_${t.id}_${d.stopIndex}`);
                }
            });
        }
    });
    if (typeof getPasarMingguStationaryAlerts === 'function') {
        getPasarMingguStationaryAlerts().forEach(sa => {
            if (sa && sa.alertId) dismissedAlertIds.add(sa.alertId);
        });
    }
    if (typeof getFleetTaxKirAlerts === 'function') {
        getFleetTaxKirAlerts().forEach(fa => {
            if (fa && fa.alertId) dismissedAlertIds.add(fa.alertId);
        });
    }
    if (typeof showToast === 'function') showToast("Semua peringatan prioritas dibersihkan.");
    updateDynamicAlerts();
}
window.clearAllPriorityAlerts = clearAllPriorityAlerts;

function dismissSingleAlert(alertId, event) {
    if (event) event.stopPropagation();
    dismissedAlertIds.add(alertId);
    if (typeof showToast === 'function') showToast("Peringatan dibersihkan.");
    updateDynamicAlerts();
}
window.dismissSingleAlert = dismissSingleAlert;

function updateDynamicAlerts() {
    checkDayRollover();
    const container = document.getElementById('priority-alerts');
    updateNotificationBell();
    if(!container) return;
    container.innerHTML = '';

    const canManage = canManageShipments(currentUserRole);
    const escAlert = v => (typeof escapeCourierText === 'function' ? escapeCourierText(v) : String(v || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])));
    const stationaryAlerts = getPasarMingguStationaryAlerts();
    stationaryAlerts.forEach(sa => {
        const sinceDate = new Date(sa.sinceMs);
        const sinceTimeStr = `${String(sinceDate.getHours()).padStart(2, '0')}:${String(sinceDate.getMinutes()).padStart(2, '0')}`;
        const destInfo = sa.activeDestName ? ` &bull; ${escAlert(sa.activeDestName)}` : '';
        const coordStr = `${sa.lat.toFixed(5)}, ${sa.lng.toFixed(5)}`;
        const dismissButton = canManage
            ? `<button class="btn-close ms-2 align-self-start" style="font-size: 0.65rem;" onclick="dismissSingleAlert('${escAlert(sa.alertId)}', event)" title="Hapus Peringatan Ini"></button>`
            : '';
        container.innerHTML += `
            <div class="d-flex align-items-center justify-content-between p-2.5 px-3 rounded-3 mb-1" style="background: #FEF2F2; border-left: 4px solid #DC2626;">
                <div class="d-flex align-items-center gap-2 flex-grow-1">
                    <div class="text-danger fs-5 d-flex align-items-center me-1"><i class="bi bi-geo-alt-fill"></i></div>
                    <div class="flex-grow-1">
                        <div class="fw-bold text-dark" style="font-size: 0.8125rem; line-height: 1.25;">Diam &gt; 30 Menit: ${escAlert(sa.courierName)} <span class="badge bg-danger-subtle text-danger border border-danger-subtle ms-1" style="font-size: 0.65rem;">${escAlert(sa.roleLabel)}</span></div>
                        <div class="text-danger fw-semibold" style="font-size: 0.725rem; margin-top: 2px;">Di lokasi yang sama selama ${escAlert(sa.durationLabel)} (sejak ${sinceTimeStr})${destInfo}</div>
                        <div class="text-muted" style="font-size: 0.68rem;">Koordinat: ${coordStr}</div>
                        <div class="d-flex gap-1 mt-1.5">
                            <button class="btn btn-xs btn-outline-danger py-0.5 px-2.5 fw-bold" style="font-size: 0.7rem;" onclick="focusOnCourier('${escAlert(sa.courierId)}', true)"><i class="bi bi-crosshair me-1"></i>Lihat di Peta</button>
                        </div>
                    </div>
                </div>
                ${dismissButton}
            </div>`;
    });

    const fleetTaxKirAlerts = getFleetTaxKirAlerts();
    fleetTaxKirAlerts.forEach(fa => {
        if (dismissedAlertIds.has(fa.alertId)) return;
        const cardBg = fa.isOverdue ? '#FEF2F2' : '#FFFBEB';
        const borderColor = fa.isOverdue ? '#DC2626' : '#D97706';
        const iconCls = fa.isOverdue ? 'text-danger' : 'text-warning';
        const badgeCls = fa.isOverdue
            ? 'bg-danger-subtle text-danger border border-danger-subtle'
            : 'bg-warning-subtle text-warning-emphasis border border-warning-subtle';
        const btnCls = fa.isOverdue ? 'btn-danger' : 'btn-warning text-dark';
        const dismissButton = canManage
            ? `<button class="btn-close ms-2 align-self-start" style="font-size: 0.65rem;" onclick="dismissSingleAlert('${escAlert(fa.alertId)}', event)" title="Tutup untuk hari ini (muncul lagi besok sampai diperbarui)"></button>`
            : '';
        container.innerHTML += `
            <div class="d-flex align-items-center justify-content-between p-2.5 px-3 rounded-3 mb-1" style="background: ${cardBg}; border-left: 4px solid ${borderColor};">
                <div class="d-flex align-items-center gap-2 flex-grow-1">
                    <div class="${iconCls} fs-5 d-flex align-items-center me-1"><i class="bi bi-truck-front-fill"></i></div>
                    <div class="flex-grow-1">
                        <div class="fw-bold text-dark" style="font-size: 0.8125rem; line-height: 1.25;">${escAlert(fa.title)} <span class="badge ${badgeCls} ms-1" style="font-size: 0.65rem;">${escAlert(fa.driverName)}</span></div>
                        <div class="${fa.isOverdue ? 'text-danger' : 'text-warning-emphasis'} fw-semibold" style="font-size: 0.725rem; margin-top: 2px;">${escAlert(fa.summaryText)}</div>
                        <div class="d-flex gap-1 mt-1.5">
                            <button class="btn btn-xs ${btnCls} py-0.5 px-2.5 fw-bold" style="font-size: 0.7rem;" onclick="openFleetVehicleForRenewal('${escAlert(fa.vehicleId)}')"><i class="bi bi-pencil-square me-1"></i>Perbarui di Fleet Inventory</button>
                        </div>
                    </div>
                </div>
                ${dismissButton}
            </div>`;
    });
    const scopedTripsForTable = typeof getScopedTrips === 'function' ? getScopedTrips(allCurrentTrips) : (allCurrentTrips || []);
    scopedTripsForTable.forEach(t => {
        if (!t || t.status === 'pool') return;
        if (typeof isTripInActiveBranch === 'function' && !isTripInActiveBranch(t)) return;

        const effCid = t.courierId || t.previousCourierId || '';
        const cName = (typeof getCourierDisplayName === 'function' && effCid ? getCourierDisplayName(effCid) : '') || registeredUsers[effCid] || t.courierName || t.previousCourierName || (effCid ? effCid.substring(0,8) : 'Kurir');

        // Auto-expire alerts on H+1: HANYA generate Priority Alerts untuk pengantaran HARI INI (by today)
        // Jika ganti hari, alert otomatis bersih / reset
        if (!isTripToday(t)) {
            return;
        }

        // Pending Approval Alerts (Klien Tutup)
        if (t.destinations) {
            t.destinations.forEach((d, idx) => {
                if (d.status === 'pending_approval' && isDestinationPendingToday(d, t)) {
                    const stopIdx = d.stopIndex ?? (idx + 1);
                    const alertId = `pending_app_${t.id}_${stopIdx}`;
                    if (!dismissedAlertIds.has(alertId)) {
                        const podBtn = d.pendingProofPhotoUrl ? `<button class="btn btn-xs btn-light border py-0.5 px-2 ms-1 extra-small rounded-pill text-danger fw-bold" onclick="openPoDModal('${d.pendingProofPhotoUrl}')"><i class="bi bi-camera me-1"></i>Foto Lokasi Tutup</button>` : '';
                        const actionButtons = canManage ? `
                                        <div class="d-flex gap-1 mt-1.5">
                                            <button class="btn btn-xs btn-success py-0.5 px-2.5 fw-bold" style="font-size: 0.7rem;" onclick="approveDestinationPending('${t.id}', ${stopIdx})"><i class="bi bi-check-circle me-1"></i>Setujui Pending</button>
                                            <button class="btn btn-xs btn-outline-danger py-0.5 px-2.5 fw-bold" style="font-size: 0.7rem;" onclick="rejectDestinationPending('${t.id}', ${stopIdx})"><i class="bi bi-x-circle me-1"></i>Tolak</button>
                                        </div>` : '';
                        const dismissButton = canManage ? `<button class="btn-close ms-2 align-self-start" style="font-size: 0.65rem;" onclick="dismissSingleAlert('${alertId}', event)" title="Hapus Peringatan Ini"></button>` : '';
                        container.innerHTML += `
                            <div class="d-flex align-items-center justify-content-between p-2.5 px-3 rounded-3 mb-1" style="background: #FFF7ED; border-left: 4px solid #EA580C;">
                                <div class="d-flex align-items-center gap-2 flex-grow-1">
                                    <div class="text-warning fs-5 d-flex align-items-center me-1"><i class="bi bi-exclamation-triangle-fill"></i></div>
                                    <div class="flex-grow-1">
                                        <div class="fw-bold text-dark" style="font-size: 0.8125rem; line-height: 1.25;">Lapor Klien Tutup: ${d.locationName || 'Destination'} ${podBtn}</div>
                                        <div class="text-danger fw-semibold" style="font-size: 0.725rem; margin-top: 1px;">Alasan: ${d.pendingReason || 'Klien Tutup'} (${cName})</div>
                                        ${actionButtons}
                                    </div>
                                </div>
                                ${dismissButton}
                            </div>`;
                    }
                }
            });
        }
    });

    if(container.innerHTML === '') {
        container.innerHTML = '<div class="text-center py-4 text-muted extra-small"><i class="bi bi-check-circle text-success me-1"></i> Tidak ada permohonan pending/klien tutup hari ini.</div>';
    }
}
if (typeof window !== 'undefined') {
    window.updateDynamicAlerts = updateDynamicAlerts;
}

async function approveDestinationPending(tripId, stopIndex) {
    try {
        const activeDb = getDb();
        if (!activeDb) return;
        const tripRef = activeDb.collection('trips').doc(tripId);
        const doc = await tripRef.get();
        if (doc.exists) {
            const trip = doc.data();
            const updatedDests = (trip.destinations || []).map((d, idx) => {
                if (Number(d.stopIndex ?? (idx + 1)) === Number(stopIndex)) {
                    return { ...d, status: 'pending' };
                }
                return d;
            });
            const payload = { destinations: updatedDests };
            if (trip.status === 'pending_approval') payload.status = 'in_progress';
            if (!trip.courierId && trip.previousCourierId) {
                payload.courierId = trip.previousCourierId;
                payload.courierName = trip.courierName || trip.previousCourierName || '';
            }
            await tripRef.update(payload);
            showToast("✅ Permohonan Pending (Klien Tutup) Disetujui!");
            if (typeof updateDynamicAlerts === 'function') updateDynamicAlerts();
            if (typeof renderRecentShipments === 'function') renderRecentShipments();
        }
    } catch(e) {
        alert("Gagal memproses approval: " + e.message);
    }
}
window.approveDestinationPending = approveDestinationPending;

async function rejectDestinationPending(tripId, stopIndex) {
    try {
        const activeDb = getDb();
        if (!activeDb) return;
        const tripRef = activeDb.collection('trips').doc(tripId);
        const doc = await tripRef.get();
        if (doc.exists) {
            const trip = doc.data();
            const updatedDests = (trip.destinations || []).map((d, idx) => {
                if (Number(d.stopIndex ?? (idx + 1)) === Number(stopIndex)) {
                    return {
                        ...d,
                        status: 'arrived',
                        pendingReason: '',
                        pendingNote: '',
                        pendingProofPhotoUrl: '',
                        pendingAt: null
                    };
                }
                return d;
            });
            const payload = { destinations: updatedDests };
            const hasRemainingPending = updatedDests.some(d => d && (d.status === 'pending_approval' || !!d.pendingReason));
            if (!hasRemainingPending) {
                payload.pendingReason = '';
                payload.pendingNote = '';
                payload.pendingProofPhotoUrl = '';
                payload.pendingAt = null;
                payload.isFailed = false;
                payload.isPendingRollover = false;
            }
            if (trip.status === 'pending_approval') payload.status = 'in_progress';
            if (!trip.courierId && trip.previousCourierId) {
                payload.courierId = trip.previousCourierId;
                payload.courierName = trip.courierName || trip.previousCourierName || '';
            }
            await tripRef.update(payload);
            showToast("❌ Permohonan Pending Ditolak. Status dikembalikan ke Arrived.");
            if (typeof updateDynamicAlerts === 'function') updateDynamicAlerts();
            if (typeof renderRecentShipments === 'function') renderRecentShipments();
        }
    } catch(e) {
        alert("Gagal menolak permohonan: " + e.message);
    }
}
window.rejectDestinationPending = rejectDestinationPending;

function toggleSidebar() {
    const sb = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (!sb) return;

    if (window.innerWidth <= 991) {
        sb.classList.toggle('open');
        if (backdrop) backdrop.classList.toggle('active');
    } else {
        toggleCollapse();
    }
}

function toggleCollapse() {
    const sb = document.getElementById('sidebar');
    const icon = document.getElementById('sidebar-collapse-icon');
    if (!sb) return;
    sb.classList.toggle('collapsed');

    if (icon) {
        if (sb.classList.contains('collapsed')) {
            icon.className = 'bi bi-chevron-double-right';
        } else {
            icon.className = 'bi bi-chevron-double-left';
        }
    }

    setTimeout(() => {
        if(typeof map !== 'undefined' && map && typeof map.invalidateSize === 'function') map.invalidateSize();
        if(typeof mapMonitor !== 'undefined' && mapMonitor && typeof mapMonitor.invalidateSize === 'function') mapMonitor.invalidateSize();
        if(typeof mapDispatch !== 'undefined' && mapDispatch && typeof mapDispatch.invalidateSize === 'function') mapDispatch.invalidateSize();
    }, 350);
}

function getRoleDisplayName(role) {
    const r = (role || '').toLowerCase();
    if (isKawanLamaUser(r)) return 'Kawan Lama Group';
    if (typeof isPasarMingguAdmin === 'function' && isPasarMingguAdmin(r, typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '')) {
        if (isPurchasingUser(r)) return 'Purchasing';
        const scope = getActiveTaskTypeScope();
        if (scope === 'tukar_faktur') return 'Admin Finance';
        if (scope === 'barang') return 'Admin Barang';
        return 'Super Admin';
    }
    if (typeof isCikokolAdmin === 'function' && isCikokolAdmin(r, typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '')) {
        return 'Admin Cikokol';
    }
    if (r === 'sales_admin' || r === 'sales') return 'Sales Admin';
    if (r === 'admin_logistik' || r === 'adminlogistik') return 'Admin Logistik';
    if (r === 'admin_dm2' || r === 'dm2' || r === 'admintrafficdm2' || r === 'traffic_dm2' || r.includes('dm2') || r.includes('traffic')) return 'Admin Traffic DM2';
    if (r === 'branch_admin' || r === 'branch') return 'Admin Cabang';
    if (r === 'trafik' || r === 'traffic') return 'Trafik';
    return 'Super Admin';
}

function getRoleAvatarUrl(role, name) {
    const r = (role || currentUserRole || '').toLowerCase();
    const isKawanLama = isKawanLamaUser(r);
    if (typeof document !== 'undefined') {
        if (document.body && document.body.classList) {
            document.body.classList.toggle('kawan-lama-light-sidebar', isKawanLama);
        }
        const sidebarEl = document.getElementById('sidebar');
        if (sidebarEl && sidebarEl.classList) {
            sidebarEl.classList.toggle('sidebar-kawan-lama-light', isKawanLama);
        }
    }

    if (isKawanLama) {
        return '/assets/avatars/admin_branch.svg';
    }
    if (typeof isPasarMingguAdmin === 'function' && isPasarMingguAdmin(r, typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '')) {
        return '/assets/avatars/admin_branch.svg';
    }
    if (typeof isCikokolAdmin === 'function' && isCikokolAdmin(r, typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '')) {
        return '/assets/avatars/admin_branch.svg';
    }
    if (r === 'admin_dm2' || r === 'dm2' || r === 'admintrafficdm2' || r === 'traffic_dm2' || r.includes('dm2') || r.includes('traffic')) {
        return '/assets/avatars/admin_dm2.svg';
    }
    if (r === 'branch_admin' || r === 'branch' || r.includes('cikokol') || r.includes('cabang')) {
        return '/assets/avatars/admin_branch.svg';
    }
    if (r === 'sales_admin' || r === 'sales') {
        return '/assets/avatars/admin_sales.svg';
    }
    return '/assets/avatars/admin_super.svg';
}
window.getRoleAvatarUrl = getRoleAvatarUrl;

function isTabAllowedForRole(role, viewId) {
    if (!role) return false;
    const r = String(role).toLowerCase();

    const isKawanLama = isKawanLamaUser(r);
    if (typeof document !== 'undefined') {
        if (document.body && document.body.classList) {
            document.body.classList.toggle('kawan-lama-light-sidebar', isKawanLama);
        }
        const sidebarEl = document.getElementById('sidebar');
        if (sidebarEl && sidebarEl.classList) {
            sidebarEl.classList.toggle('sidebar-kawan-lama-light', isKawanLama);
        }
    }

    if (isKawanLama) {
        return viewId === 'dashboard';
    }

    if (typeof isPasarMingguAdmin === 'function' && isPasarMingguAdmin(r, typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '')) {
        if (window.PasarMingguScope && typeof window.PasarMingguScope.isTabAllowedForPasarMinggu === 'function') {
            return window.PasarMingguScope.isTabAllowedForPasarMinggu(viewId, r, getCurrentUserEmail());
        }
        const allowedPM = ['dashboard', 'monitor', 'dispatch', 'courier-audit', 'pod-archive', 'settings'];
        if (canAccessFleetInventory(r, getCurrentUserEmail())) allowedPM.push('fleet-inventory');
        return allowedPM.includes(String(viewId || '').toLowerCase());
    }

    if (typeof isCikokolAdmin === 'function' && isCikokolAdmin(r, typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '')) {
        if (window.PasarMingguScope && typeof window.PasarMingguScope.isTabAllowedForCikokol === 'function') {
            return window.PasarMingguScope.isTabAllowedForCikokol(viewId);
        }
        return ['dashboard', 'monitor', 'dispatch', 'courier-audit', 'pod-archive', 'settings'].includes(String(viewId || '').toLowerCase());
    }

    if (viewId === 'customers' && (
        r === 'admin_dm2' || r === 'dm2' || r === 'admintrafficdm2' || r === 'traffic_dm2' ||
        r.includes('dm2') || r === 'branch_admin' || r === 'branch'
    )) {
        return true;
    }

    // Izinkan modul ERP baru & Import SJ/SPK
    if (viewId && (
        viewId === 'import-sj' ||
        viewId === 'import-spk' ||
        viewId === 'branch-master' ||
        viewId === 'machine-master' ||
        viewId === 'operator-master' ||
        viewId === 'material-master' ||
        viewId === 'warehouse-master' ||
        viewId.startsWith('job-') ||
        viewId.startsWith('deskprint-') ||
        viewId.startsWith('prod-') ||
        viewId.startsWith('inv-') ||
        viewId.startsWith('qc-') ||
        viewId.startsWith('analytics-')
    )) {
        return true;
    }

    const isCentralAdmin = (
        r === 'super_admin' ||
        r === 'superadmin' ||
        r === 'admin' ||
        r === 'admin_logistik' ||
        r === 'adminlogistik' ||
        r === 'courier' ||
        r === 'kurir'
    );

    // AUDIT KURIR HARIAN: HANYA ADA DI MENU SUPERADMIN / ADMIN PUSAT (TIDAK BOLEH DI LOGIN CABANG, SALES, KURIR)
    if (viewId === 'courier-audit') {
        return isCentralAdmin;
    }

    // INVENTARIS ARMADA KENDARAAN (fleet_vehicles): SUPER ADMIN PUSAT OR adminpasming@gmail.com
    if (viewId === 'fleet-inventory') {
        return canAccessFleetInventory(r, getCurrentUserEmail());
    }

    if (isCentralAdmin) {
        return true;
    }
    if (r === 'sales_admin' || r === 'sales') {
        return viewId === 'dashboard' || viewId === 'monitor' || viewId === 'pod-archive';
    }
    if (r === 'admin_dm2' || r === 'dm2' || r === 'admintrafficdm2' || r === 'traffic_dm2' || r.includes('dm2') || r === 'branch_admin' || r === 'branch') {
        return viewId === 'dashboard' || viewId === 'monitor' || viewId === 'dispatch' || viewId === 'pool' || viewId === 'branch-workstation' || viewId === 'spk' || viewId === 'pod-archive';
    }
    return false;
}

function applyRoleAccessControl() {
    const r = (currentUserRole || '').toLowerCase();
    const isCentralAdmin = (
        r === 'super_admin' ||
        r === 'superadmin' ||
        r === 'admin' ||
        r === 'admin_logistik' ||
        r === 'adminlogistik'
    ) && (
        r !== 'sales_admin' &&
        r !== 'sales' &&
        r !== 'admin_dm2' &&
        r !== 'dm2' &&
        r !== 'admintrafficdm2' &&
        r !== 'traffic_dm2' &&
        !r.includes('dm2') &&
        r !== 'branch_admin' &&
        r !== 'branch' &&
        r !== 'courier' &&
        r !== 'kurir' &&
        r !== 'traffic' &&
        r !== 'trafik'
    );

    const navDashboard = document.getElementById('nav-dashboard');
    const navMonitor = document.getElementById('nav-monitor');
    const navDispatch = document.getElementById('nav-dispatch');
    const navFleet = document.getElementById('nav-fleet');
    const navPool = document.getElementById('nav-pool');
    const navChat = document.getElementById('nav-chat');
    const navPodArchive = document.getElementById('nav-pod-archive');
    const navReports = document.getElementById('nav-reports');
    const navSettings = document.getElementById('nav-settings');
    const navCustomers = document.getElementById('nav-customers');
    const navCourierAudit = document.getElementById('nav-courier-audit');
    const navFleetInventory = document.getElementById('nav-fleet-inventory');

    // 1. AUDIT KURIR HARIAN: HANYA ADA DI MENU SUPERADMIN / ADMIN PUSAT, ADMIN KURIR PASAR MINGGU, ATAU ADMIN CIKOKOL
    const isPasarMinggu = (typeof isPasarMingguAdmin === 'function') && isPasarMingguAdmin(r, typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '');
    const isCikokol = !isPasarMinggu && (typeof isCikokolAdmin === 'function') && isCikokolAdmin(r, typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : '');
    const canSeeFleetInventory = !isCikokol && canAccessFleetInventory(r, getCurrentUserEmail());
    const canSeeCourierAudit = isCentralAdmin || isPasarMinggu || isCikokol;
    if (navCourierAudit) {
        navCourierAudit.style.display = canSeeCourierAudit ? 'flex' : 'none';
    }

    // 2. INVENTARIS ARMADA (fleet_vehicles): SUPER ADMIN PUSAT OR adminpasming@gmail.com
    if (navFleetInventory) {
        navFleetInventory.style.display = canSeeFleetInventory ? 'flex' : 'none';
    }

    // Jika user non-superadmin sedang berada di view courier-audit atau fleet-inventory, alihkan ke dashboard
    if (!canSeeCourierAudit) {
        const auditView = document.getElementById('view-courier-audit');
        if (auditView && (auditView.classList.contains('active') || auditView.style.display !== 'none')) {
            if (typeof switchTab === 'function') switchTab('dashboard');
        }
    }
    if (!canSeeFleetInventory) {
        const fleetInvView = document.getElementById('view-fleet-inventory');
        if (fleetInvView && (fleetInvView.classList.contains('active') || fleetInvView.style.display !== 'none')) {
            if (typeof switchTab === 'function') switchTab('dashboard');
        }
    }

    const navImportSpk = document.getElementById('nav-import-spk');
    const navImportSj = document.getElementById('nav-import-sj');
    const navBranchWorkstation = document.getElementById('nav-branch-workstation');
    const navSpk = document.getElementById('nav-spk');

    [navDashboard, navMonitor, navImportSpk, navImportSj, navBranchWorkstation, navSpk, navPool, navDispatch, navFleet, navChat, navPodArchive, navReports, navSettings, navCustomers].forEach(el => {
        if (el) el.style.removeProperty('display');
    });
    if (navCustomers) navCustomers.style.display = isTabAllowedForRole(currentUserRole, 'customers') ? '' : 'none';

    document.querySelectorAll('.sidebar-accordion-group').forEach(el => {
        el.style.removeProperty('display');
        if (typeof el.removeAttribute === 'function') el.removeAttribute('data-access-hidden');
    });
    document.querySelectorAll('.sidebar-accordion-group .sub-nav-item').forEach(el => {
        el.style.removeProperty('display');
        if (typeof el.removeAttribute === 'function') el.removeAttribute('data-access-hidden');
    });
    const sidebarSearchWrapper = document.querySelector('.sidebar-search-wrapper');
    const sidebarCollapsedSearchIcon = document.querySelector('.sidebar-collapsed-search-icon');
    if (sidebarSearchWrapper) sidebarSearchWrapper.style.display = '';
    if (sidebarCollapsedSearchIcon) sidebarCollapsedSearchIcon.style.display = '';

    const recentSwitchSelected = document.getElementById('recent-switch-selected');
    const recentSelectAll = document.getElementById('recent-select-all');
    const recentSelectAllTh = recentSelectAll ? recentSelectAll.closest('th') : null;
    const priorityAlertsClearBtn = document.querySelector('#view-dashboard .is-delete');
    if (recentSwitchSelected) recentSwitchSelected.style.display = '';
    if (recentSelectAll) recentSelectAll.style.display = '';
    if (recentSelectAllTh) recentSelectAllTh.style.display = '';
    if (priorityAlertsClearBtn) priorityAlertsClearBtn.style.display = '';

    ['recent-task-type-filter', 'audit-task-type-filter', 'task-type-barang', 'task-type-faktur'].forEach(elId => {
        const ctrl = document.getElementById(elId);
        if (ctrl) ctrl.disabled = false;
    });
    const recentTypeResetWrap = document.getElementById('recent-task-type-filter')?.closest('.mb-3');
    if (recentTypeResetWrap) recentTypeResetWrap.style.removeProperty('display');
    const auditTypeResetWrap = document.getElementById('audit-task-type-filter')?.parentElement;
    if (auditTypeResetWrap) auditTypeResetWrap.style.removeProperty('display');
    const dispatchTypeResetWrap = document.getElementById('dispatch-task-type-group')?.parentElement;
    if (dispatchTypeResetWrap) dispatchTypeResetWrap.style.removeProperty('display');

    const isKawanLama = isKawanLamaUser(r);
    if (typeof document !== 'undefined') {
        if (document.body && document.body.classList) {
            document.body.classList.toggle('kawan-lama-light-sidebar', isKawanLama);
        }
        const sidebarEl = document.getElementById('sidebar');
        if (sidebarEl && sidebarEl.classList) {
            sidebarEl.classList.toggle('sidebar-kawan-lama-light', isKawanLama);
        }
    }

    if (isKawanLama) {
        document.querySelectorAll('.sidebar-accordion-group').forEach(el => {
            if (typeof el.setAttribute === 'function') el.setAttribute('data-access-hidden', '1');
            el.style.display = 'none';
        });
        if (sidebarSearchWrapper) sidebarSearchWrapper.style.display = 'none';
        if (sidebarCollapsedSearchIcon) sidebarCollapsedSearchIcon.style.display = 'none';
        if (navDashboard) navDashboard.style.display = '';
        if (navSettings) navSettings.style.display = 'none';
        if (recentSwitchSelected) recentSwitchSelected.style.display = 'none';
        if (recentSelectAll) recentSelectAll.style.display = 'none';
        if (recentSelectAllTh) recentSelectAllTh.style.display = 'none';
        if (priorityAlertsClearBtn) priorityAlertsClearBtn.style.display = 'none';

        const activeSection = document.querySelector('.view-section.active');
        if (activeSection && activeSection.id !== 'view-dashboard' && typeof switchTab === 'function') {
            switchTab('dashboard');
        }
    } else if (isPasarMinggu || isCikokol) {
        const hideEl = el => {
            if (!el) return;
            if (typeof el.setAttribute === 'function') el.setAttribute('data-access-hidden', '1');
            el.style.setProperty('display', 'none', 'important');
        };
        const showEl = el => {
            if (!el) return;
            if (typeof el.removeAttribute === 'function') el.removeAttribute('data-access-hidden');
            el.style.setProperty('display', 'flex', 'important');
        };
        const taskScope = isCikokol ? 'barang' : getActiveTaskTypeScope();
        const isPurchasing = !isCikokol && isPurchasingUser(r, currentUserUid);
        const isScopedSubAdmin = !isCikokol && (isPurchasing || taskScope === 'tukar_faktur' || taskScope === 'barang');

        if (navDashboard) navDashboard.style.removeProperty('display');
        if (isScopedSubAdmin && (taskScope === 'tukar_faktur' || taskScope === 'barang')) {
            hideEl(navSettings);
        } else if (navSettings) {
            navSettings.style.removeProperty('display');
        }

        document.querySelectorAll('.sidebar-accordion-group').forEach(group => {
            const gName = group.getAttribute('data-group');
            if (gName === 'qc-shipping') {
                group.style.removeProperty('display');
                group.querySelectorAll('.sub-nav-item').forEach(item => {
                    if (item.id === 'nav-monitor' || item.id === 'nav-dispatch' || (item.id === 'nav-fleet-inventory' && canSeeFleetInventory)) {
                        showEl(item);
                    } else {
                        hideEl(item);
                    }
                });
            } else if (gName === 'analytics-report') {
                group.style.removeProperty('display');
                group.querySelectorAll('.sub-nav-item').forEach(item => {
                    if (item.id === 'nav-courier-audit' || item.id === 'nav-pod-archive') {
                        showEl(item);
                    } else {
                        hideEl(item);
                    }
                });
            } else {
                hideEl(group);
            }
        });

        if (isCikokol || (isScopedSubAdmin && (taskScope === 'tukar_faktur' || taskScope === 'barang'))) {
            const recentTypeSel = document.getElementById('recent-task-type-filter');
            if (recentTypeSel) {
                recentTypeSel.value = taskScope;
                recentTypeSel.disabled = true;
                if (isCikokol) hideEl(recentTypeSel.closest('.mb-3'));
            }
            const auditTypeSel = document.getElementById('audit-task-type-filter');
            if (auditTypeSel) {
                auditTypeSel.value = taskScope;
                auditTypeSel.disabled = true;
                if (isCikokol) hideEl(auditTypeSel.parentElement);
            }
            const radBarang = document.getElementById('task-type-barang');
            const radFaktur = document.getElementById('task-type-faktur');
            if (radBarang && radFaktur) {
                if (taskScope === 'tukar_faktur') {
                    radFaktur.checked = true;
                    radBarang.disabled = true;
                    radFaktur.disabled = false;
                } else {
                    radBarang.checked = true;
                    radFaktur.disabled = true;
                    radBarang.disabled = false;
                }
                if (isCikokol) {
                    hideEl(document.getElementById('dispatch-task-type-group')?.parentElement);
                    hideEl(document.getElementById('dispatch-faktur-note-container'));
                }
                if (typeof onDispatchTaskTypeChange === 'function') onDispatchTaskTypeChange();
            }
        }

        const activeSection = document.querySelector('.view-section.active');
        const allowedPMViews = isScopedSubAdmin
            ? new Set(['view-dashboard', 'view-monitor', 'view-dispatch', 'view-courier-audit', 'view-pod-archive'])
            : new Set(['view-dashboard', 'view-monitor', 'view-dispatch', 'view-courier-audit', 'view-pod-archive', 'view-settings']);
        if (canSeeFleetInventory) allowedPMViews.add('view-fleet-inventory');
        if (activeSection && !allowedPMViews.has(activeSection.id) && typeof switchTab === 'function') {
            switchTab('dashboard');
        }
    } else if (r === 'sales_admin' || r === 'sales') {
        if (navImportSpk) navImportSpk.style.display = 'none';
        if (navImportSj) navImportSj.style.display = 'none';
        if (navDispatch) navDispatch.style.display = 'none';
        if (navFleet) navFleet.style.display = 'none';
        if (navPool) navPool.style.display = 'none';
        if (navBranchWorkstation) navBranchWorkstation.style.display = 'none';
        if (navSpk) navSpk.style.display = 'none';
        if (navChat) navChat.style.display = 'none';
        if (navReports) navReports.style.display = 'none';
        if (navSettings) navSettings.style.display = 'none';
    } else if (r === 'admin_dm2' || r === 'dm2' || r === 'admintrafficdm2' || r === 'traffic_dm2' || r.includes('dm2') || r === 'branch_admin' || r === 'branch') {
        if (navFleet) navFleet.style.display = 'none';
        if (navChat) navChat.style.display = 'none';
        if (navReports) navReports.style.display = 'none';
        if (navSettings) navSettings.style.display = 'none';
    }
    syncMasterDataSidebarVisibility();
}

function switchTab(viewId, el) {
    if (!isTabAllowedForRole(currentUserRole, viewId)) {
        showToast("⚠️ Akses dibatasi untuk " + getRoleDisplayName(currentUserRole) + ".");
        if (viewId !== 'dashboard') {
            switchTab('dashboard');
        }
        return;
    }

    // Hide all view sections
    document.querySelectorAll('.view-section').forEach(v => {
        v.classList.remove('active');
        v.style.display = 'none';
    });

    // Show target section
    const target = document.getElementById('view-' + viewId);
    if (target) {
        target.classList.add('active');
        target.style.display = 'block';
    }

    // Deactivate all nav links & sub-items
    document.querySelectorAll('.nav-link-custom').forEach(l => l.classList.remove('active'));
    document.querySelectorAll('.sub-nav-item').forEach(l => l.classList.remove('active'));

    // Activate selected nav link
    const navItem = (el && typeof el.closest === 'function') ? (el.closest('.nav-link-custom') || el.closest('.sub-nav-item')) : document.getElementById('nav-' + viewId);
    if (navItem) {
        navItem.classList.add('active');
    } else {
        const fallbackNav = document.getElementById('nav-' + viewId) || document.querySelector(`[onclick*="${viewId}"]`);
        if (fallbackNav) fallbackNav.classList.add('active');
    }

    if (typeof openGroupForView === 'function') {
        openGroupForView(viewId);
    }

    if (typeof window.updatePageTitleHeader === 'function') {
        window.updatePageTitleHeader(viewId, navItem);
    }

    // Close mobile sidebar if open
    const sb = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (sb) sb.classList.remove('open');
    if (backdrop) backdrop.classList.remove('active');

    if (typeof refreshMapSizes === 'function') refreshMapSizes();

    // Trigger tab specific data renders
    if (viewId === 'dashboard') {
        if (typeof updateGlobalStats === 'function') updateGlobalStats();
        if (typeof renderRecentShipments === 'function') renderRecentShipments();
        if (typeof updateMapMarkers === 'function') updateMapMarkers(activeFilter);
    } else if (viewId === 'monitor') {
        if (typeof renderMonitorUI === 'function') renderMonitorUI();
        if (typeof updateMapMarkers === 'function') updateMapMarkers(activeFilter);
    } else if (viewId === 'dispatch') {
        if (typeof renderCourierOptions === 'function') renderCourierOptions();
        if (typeof loadClientsByRegion === 'function') loadClientsByRegion("");
    } else if (viewId === 'fleet') {
        if (typeof updateKPIChartsFromFilter === 'function') updateKPIChartsFromFilter();
        else if (typeof renderKPIView === 'function') renderKPIView();
    } else if (viewId === 'chat') {
        if (typeof loadChatList === 'function') loadChatList();
    } else if (viewId === 'pod-archive') {
        if (typeof renderPoDArchiveView === 'function') renderPoDArchiveView();
    } else if (viewId === 'reports') {
        if (typeof loadFullHistory === 'function') loadFullHistory();
    } else if (viewId === 'pool') {
        if (window.UnifiedPoolUI && typeof window.UnifiedPoolUI.renderUnifiedPoolView === 'function') {
            window.UnifiedPoolUI.renderUnifiedPoolView();
        } else if (typeof loadPoolTrips === 'function') {
            loadPoolTrips();
        }
    } else if (viewId === 'branch-workstation') {
        if (window.BranchWorkstation && typeof window.BranchWorkstation.renderBranchWorkstation === 'function') {
            window.BranchWorkstation.renderBranchWorkstation();
        }
    } else if (viewId === 'spk') {
        if (window.SPKManager && typeof window.SPKManager.renderSPKView === 'function') {
            window.SPKManager.renderSPKView();
        }
    } else if (viewId === 'courier-audit') {
        if (typeof renderCourierAuditView === 'function') renderCourierAuditView();
    } else if (viewId === 'customers') {
        if (window.CustomerMaster) { window.CustomerMaster.load(); return; }
        if (typeof loadClientsByRegion === 'function') {
            const region = document.getElementById('region-filter')?.value || '';
            loadClientsByRegion(region, true);
        }
    } else if (viewId === 'fleet-inventory') {
        if (window.fleetModule && typeof window.fleetModule.renderFleetInventoryView === 'function') {
            window.fleetModule.renderFleetInventoryView();
        }
    } else if (viewId === 'machine-master') {
        if (window.MachineMaster && typeof window.MachineMaster.render === 'function') {
            window.MachineMaster.render();
        }
    } else if (viewId === 'operator-master') {
        if (window.OperatorMaster && typeof window.OperatorMaster.render === 'function') {
            window.OperatorMaster.render();
        }
    } else if (viewId === 'branch-master') {
        if (window.BranchMaster && typeof window.BranchMaster.render === 'function') {
            window.BranchMaster.render();
        }
    } else if (viewId === 'warehouse-master') {
        if (window.WarehouseMaster && typeof window.WarehouseMaster.render === 'function') {
            window.WarehouseMaster.render();
        }
    }

    if ((window.currentAppLanguage || 'id') === 'en' && typeof window.translateSubtree === 'function') {
        window.translateSubtree(document.body, 'en');
    }
}
window.switchTab = switchTab;

let currentPoolRegion = 'ALL';
let allPoolTrips = [];

async function loadPoolTrips() {
    const activeDb = getDb();
    const tbody = document.getElementById('pool-table-body');
    if (!tbody) return;

    try {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">Memuat SJ Pool...</td></tr>';
        allPoolTrips = [];

        if (activeDb) {
            try {
                const snap = await activeDb.collection('trips').get();
                snap.forEach(doc => {
                    const t = doc.data();
                    t.id = doc.id;
                    const isAssignedActive = t.courierId && t.courierId.trim() !== "" && t.status === 'in_progress';
                    if (t.status !== 'completed' && !isAssignedActive) {
                        allPoolTrips.push(t);
                    }
                });
            } catch (fsErr) {
                console.warn("Firestore fetch pool ditolak / offline, menggunakan cache lokal:", fsErr);
            }
        }

        // Muat dari penyimpanan lokal (LocalStorage)
        try {
            const rawStored = window.WTRACK_LOCAL_SANDBOX ? localStorage.getItem('wtrack_local_trips') : null;
            if (rawStored) {
                const localTrips = JSON.parse(rawStored);
                if (Array.isArray(localTrips)) {
                    localTrips.forEach(lt => {
                        if (!allPoolTrips.some(existing => existing.id === lt.id)) {
                            allPoolTrips.unshift(lt);
                        }
                    });
                }
            }
        } catch (e) {}

        window.allPoolTrips = allPoolTrips;
        const bulkSelect = document.getElementById('bulk-courier-select');
        if (bulkSelect && typeof buildCourierOptgroupHtml === 'function') {
            bulkSelect.innerHTML = buildCourierOptgroupHtml('Pilih Kurir Tujuan...', 'defaultUid');
        }

        if (window.UnifiedPoolUI && typeof window.UnifiedPoolUI.renderUnifiedPoolView === 'function') {
            window.UnifiedPoolUI.renderUnifiedPoolView();
        } else {
            renderPoolTable();
        }
    } catch (e) {
        console.error("Error loading pool trips:", e);
        if (window.UnifiedPoolUI && typeof window.UnifiedPoolUI.renderUnifiedPoolView === 'function') {
            window.UnifiedPoolUI.renderUnifiedPoolView();
        } else {
            renderPoolTable();
        }
    }
}
window.loadPoolTrips = loadPoolTrips;

function filterPoolByRegion(region) {
    currentPoolRegion = region;
    const selectEl = document.getElementById('pool-region-select');
    if (selectEl) {
        selectEl.value = region;
    }
    renderPoolTable();
}
window.filterPoolByRegion = filterPoolByRegion;

function renderPoolTable() {
    const tbody = document.getElementById('pool-table-body');
    if (!tbody) return;

    let filtered = allPoolTrips;
    if (currentPoolRegion !== 'ALL') {
        const targetRegion = currentPoolRegion.toLowerCase();
        filtered = allPoolTrips.filter(t => {
            const region = (t.region || '').toLowerCase();
            const destsStr = (t.destinations || []).map(d => (d.address || '') + ' ' + (d.locationName || '')).join(' ').toLowerCase();

            if (region === targetRegion) return true;
            if (region.includes(targetRegion) && region !== 'jabodetabek') return true;
            if (region === 'jabodetabek' && destsStr.includes(targetRegion)) return true;
            return false;
        });
    }

    const searchId = (document.getElementById('pool-search-id')?.value || '').toLowerCase().trim();
    const searchCust = (document.getElementById('pool-search-customer')?.value || '').toLowerCase().trim();

    if (searchId) {
        filtered = filtered.filter(t => (t.sjNumber || t.tripId || t.id || '').toLowerCase().includes(searchId));
    }
    if (searchCust) {
        filtered = filtered.filter(t => {
            const cust = (t.customer || '').toLowerCase();
            const dests = (t.destinations || []).map(d => (d.address || '') + ' ' + (d.locationName || '')).join(' ').toLowerCase();
            return cust.includes(searchCust) || dests.includes(searchCust);
        });
    }

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="text-center py-5 text-muted" style="font-size: 0.85rem;">Tidak ada Surat Jalan di penampungan untuk kriteria ini.</td></tr>`;
        updatePoolSelectionCount();
        return;
    }

    const courierOptions = buildCourierOptgroupHtml('Pilih Kurir...', 'defaultUid');

    tbody.innerHTML = '';
    filtered.forEach(t => {
        const firstDest = t.destinations && t.destinations.length > 0 ? t.destinations[0].locationName : (t.customer || 'Tujuan');
        const firstAddress = t.destinations && t.destinations.length > 0 ? (t.destinations[0].address || '-') : (t.address || '-');
        const displayId = t.sjNumber || t.tripId || t.id;
        const regionName = t.region || 'Jabodetabek';
        const itemsCount = t.items && t.items.length ? t.items.length : 1;
        const qtyLabel = t.qty || '1 Pcs';

        tbody.innerHTML += `
            <tr>
                <td class="text-center" style="width: 38px;">
                    <input type="checkbox" class="form-check-input pool-checkbox" value="${t.id}" onchange="updatePoolSelectionCount()">
                </td>
                <td style="width: 140px;">
                    <a class="aerotrack-id-link font-monospace" onclick="showTripDetailsModal('${t.id}')" title="Klik untuk lihat detail SJ">${displayId}</a>
                </td>
                <td style="min-width: 170px;">
                    <div class="fw-semibold text-dark text-truncate" style="max-width: 220px;" title="${t.customer || firstDest}">${t.customer || firstDest}</div>
                </td>
                <td style="min-width: 240px;">
                    <span class="text-muted text-truncate d-inline-block" style="max-width: 280px;" title="${firstAddress}">${firstAddress}</span>
                </td>
                <td style="width: 120px;">
                    <span class="aerotrack-badge badge-primary">${regionName}</span>
                </td>
                <td style="width: 120px;">
                    <span class="aerotrack-num">${itemsCount} Items</span>
                    <span class="text-muted extra-small d-block">(${qtyLabel})</span>
                </td>
                <td style="width: 220px;">
                    <div class="d-flex align-items-center gap-1.5">
                        <select class="aerotrack-select py-0 px-2" id="select-courier-${t.id}" style="width: 140px; font-size: 0.78rem; height: 32px;">
                            ${courierOptions}
                        </select>
                        <button class="btn btn-sm btn-dark py-1 px-2.5 fw-semibold" style="border-radius: 6px; font-size: 0.78rem;" onclick="assignPoolTripToCourier('${t.id}')">
                            Assign
                        </button>
                        <button type="button" class="wtrack-action-icon is-delete" onclick="deleteSinglePoolTrip('${t.id}')" title="Hapus dari Pool" aria-label="Hapus dari Pool">
                            <i class="bi bi-trash"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    });
    updatePoolSelectionCount();
}

async function deleteTripWithImportKey(activeDb, tripId) {
    if (!activeDb || !tripId) return false;
    const ref = activeDb.collection('trips').doc(tripId);
    const snap = await ref.get();
    if (!snap.exists) return false;
    if (window.UnifiedPoolUI && typeof window.UnifiedPoolUI.deleteTripsFromCloud === 'function') {
        await window.UnifiedPoolUI.deleteTripsFromCloud([{...snap.data(), id: tripId}]);
    } else {
        await ref.delete();
    }
    return true;
}

async function deleteSinglePoolTrip(tripId) {
    if (!confirm("Hapus Surat Jalan ini dari Pool?")) return;
    try {
        const activeDb = getDb();
        if (activeDb) {
            await deleteTripWithImportKey(activeDb, tripId);
        }
        allPoolTrips = allPoolTrips.filter(t => t.id !== tripId);
        try {
            const localSaved = JSON.parse(localStorage.getItem('wellen_local_trips') || '[]');
            localStorage.setItem('wellen_local_trips', JSON.stringify(localSaved.filter(t => t.id !== tripId)));
        } catch(e) {}
        showToast("Surat Jalan berhasil dihapus dari Pool.");
        renderPoolTable();
    } catch(err) {
        alert("Gagal menghapus: " + err.message);
    }
}
window.deleteSinglePoolTrip = deleteSinglePoolTrip;

function toggleAllPool(source) {
    document.querySelectorAll('.pool-checkbox').forEach(cb => cb.checked = source.checked);
    updatePoolSelectionCount();
}
window.toggleAllPool = toggleAllPool;

function updatePoolSelectionCount() {
    const checkedCount = document.querySelectorAll('.pool-checkbox:checked').length;
    const countEl = document.getElementById('pool-selected-count');
    if (countEl) countEl.innerText = `${checkedCount} Surat Jalan dipilih`;
}
window.updatePoolSelectionCount = updatePoolSelectionCount;

async function bulkAssignPoolTrips() {
    const checked = document.querySelectorAll('.pool-checkbox:checked');
    if (checked.length === 0) {
        alert("Pilih minimal satu Surat Jalan (SJ) dengan mencentang checkbox terlebih dahulu!");
        return;
    }
    const selectEl = document.getElementById('bulk-courier-select');
    if (!selectEl) return;
    const courierUid = selectEl.value;
    if (!courierUid) {
        alert("Pilih kurir tujuan terlebih dahulu dari dropdown Bulk Assign di atas!");
        return;
    }

    if (!confirm(`Tugaskan ${checked.length} Surat Jalan terpilih ke kurir ini?`)) return;

    try {
        const activeDb = getDb();
        if (!activeDb) return;

        const batch = activeDb.batch();
        checked.forEach(cb => {
            const tripId = cb.value;
            const ref = activeDb.collection('trips').doc(tripId);
            batch.update(ref, {
                courierId: courierUid,
                status: 'in_progress',
                acceptedTime: firebase.firestore.Timestamp.now()
            });
        });

        await batch.commit();
        showToast(`Berhasil menugaskan ${checked.length} Surat Jalan ke kurir!`);
        loadPoolTrips();
    } catch (e) {
        alert("Gagal melakukan bulk assign: " + e.message);
    }
}
window.bulkAssignPoolTrips = bulkAssignPoolTrips;

async function assignPoolTripToCourier(tripId) {
    const selectEl = document.getElementById(`select-courier-${tripId}`);
    if (!selectEl) return;
    const courierUid = selectEl.value;
    if (!courierUid) {
        alert("Silakan pilih kurir terlebih dahulu!");
        return;
    }

    try {
        const activeDb = getDb();
        if (!activeDb) return;

        await activeDb.collection('trips').doc(tripId).update({
            courierId: courierUid,
            status: 'in_progress',
            acceptedTime: firebase.firestore.Timestamp.now()
        });

        showToast("Surat Jalan berhasil ditugaskan ke kurir!");
        loadPoolTrips();
    } catch (e) {
        alert("Gagal menugaskan SJ: " + e.message);
    }
}
window.assignPoolTripToCourier = assignPoolTripToCourier;

async function clearAllPoolTrips() {
    if (!allPoolTrips || allPoolTrips.length === 0) {
        alert("Tidak ada Surat Jalan di SJ Pool untuk dihapus.");
        return;
    }
    const poolTrips = allPoolTrips.filter(t => t.status === 'pool' || t.status === 'assigned' || !t.status);
    if (poolTrips.length === 0) {
        alert("Tidak ada Surat Jalan dalam status Pool yang bisa dihapus.");
        return;
    }

    if (!confirm(`PERHATIAN: Anda akan menghapus SELURUH (${poolTrips.length}) Surat Jalan yang ada di SJ Pool! Tindakan ini tidak dapat dibatalkan. Lanjutkan?`)) return;

    try {
        const activeDb = getDb();
        if (activeDb) {
            if (window.UnifiedPoolUI && typeof window.UnifiedPoolUI.deleteTripsFromCloud === 'function') {
                await window.UnifiedPoolUI.deleteTripsFromCloud(poolTrips);
            } else {
                for (let start = 0; start < poolTrips.length; start += 200) {
                    const batch = activeDb.batch();
                    poolTrips.slice(start, start + 200).forEach(t => {
                        batch.delete(activeDb.collection('trips').doc(t.id));
                        const noSJ = String(t.noSJ || t.sjNumber || '').trim();
                        if (noSJ) batch.delete(activeDb.collection('sj_import_keys').doc(encodeURIComponent(noSJ.toUpperCase())));
                    });
                    await batch.commit();
                }
            }
        }

        // Hapus juga dari LocalStorage agar bersih sempurna
        try {
            const poolIds = new Set(poolTrips.map(t => t.id));
            const rawStored = localStorage.getItem('wtrack_local_trips');
            if (rawStored) {
                const localTrips = JSON.parse(rawStored);
                if (Array.isArray(localTrips)) {
                    const remaining = localTrips.filter(lt => !poolIds.has(lt.id));
                    localStorage.setItem('wtrack_local_trips', JSON.stringify(remaining));
                }
            }
        } catch (lsErr) {
            console.warn("LocalStorage delete error:", lsErr);
        }

        showToast(`Berhasil menghapus ${poolTrips.length} Surat Jalan dari SJ Pool.`);
        loadPoolTrips();
    } catch (e) {
        alert("Gagal menghapus SJ Pool: " + e.message);
    }
}
window.clearAllPoolTrips = clearAllPoolTrips;

function toggleAllClients(checked) {
    document.querySelectorAll('.client-checkbox').forEach(cb => cb.checked = checked);
}

let isMasterClientsSeeded = false;
async function ensureMasterClientsSeeded() {
    if (isMasterClientsSeeded) return;
    const activeDb = getDb();
    if (!activeDb) return;
    isMasterClientsSeeded = true;
    try {
        const docRef = activeDb.collection('clients').doc('CLIENT_AZKO_SYAFEI_SERANG');
        const snap = await docRef.get();
        if (!snap.exists) {
            await docRef.set({
                name: "AZko Syafei Serang",
                address: "Jl. Mayor Syafei No.90 Desa Lontar Pos, Jl. Pantura, Kagungan, Kec. Serang, Kota Serang, Banten 42114",
                latitude: -6.1158,
                longitude: 106.1558,
                region: "Serang",
                updatedAt: firebase.firestore.Timestamp.now()
            });
        }
    } catch(e) {
        console.warn("Seeding client error:", e);
    }
}

let cachedAllClients = null;
function normalizeCustomerKey(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function escapeClientHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
}

function customerDocumentId(name) {
    const key = normalizeCustomerKey(name);
    return `CLIENT_${key.slice(0, 120) || 'UNKNOWN'}`;
}

window.setCustomerMasterCache = values => {
    cachedAllClients = values;
    window.VolumeComparison?.render();
};
window.getCustomerMasterRows = () => cachedAllClients || [];
window.getCustomerAdminSJLookup = async function() {
    if (window.CustomerMaster) return window.CustomerMaster.getLookup();
    if (!cachedAllClients) {
        if (window.WTRACK_LOCAL_SANDBOX) {
            try {
                const stored = JSON.parse(localStorage.getItem('wtrack_local_clients') || '[]');
                cachedAllClients = Array.isArray(stored) ? stored : [];
            } catch (error) {
                throw new Error('Database customer lokal tidak dapat dibaca: ' + error.message);
            }
        } else {
            const activeDb = getDb();
            if (!activeDb) return new Map();
            const snapshot = await activeDb.collection('clients').get();
            cachedAllClients = snapshot.docs.map(doc => ({...doc.data(), id: doc.id}));
        }
    }

    const lookup = new Map();
    cachedAllClients.forEach(client => {
        const key = normalizeCustomerKey(client.name);
        const adminSJ = String(client.adminSJ || '').trim();
        if (key && adminSJ) lookup.set(key, adminSJ);
    });
    return lookup;
};

window.getDestinationSearchCandidates = function() {
    return [
        ...(cachedAllClients || []),
        ...tripQueue,
        ...(allCurrentTrips || []).flatMap(trip => trip.destinations || [])
    ];
};

async function loadClientsByRegion(region, forceRefresh = false) {
    const container = document.getElementById('client-list-container');
    const localSandbox = !!window.WTRACK_LOCAL_SANDBOX;
    const activeDb = localSandbox ? null : getDb();
    if (!container || (!localSandbox && !activeDb)) return;
    const sa = document.getElementById('select-all-clients');
    if(sa) sa.checked = false;

    if (!cachedAllClients || forceRefresh) {
        container.innerHTML = '<p class="text-center py-3 text-muted extra-small">Fetching clients...</p>';
        try {
            if (localSandbox) {
                const stored = JSON.parse(localStorage.getItem('wtrack_local_clients') || '[]');
                cachedAllClients = Array.isArray(stored) ? stored : [];
            } else {
                const snap = await activeDb.collection('clients').get();
                cachedAllClients = [];
                snap.forEach(doc => {
                    cachedAllClients.push({...doc.data(), id: doc.id});
                });
            }
        } catch (e) {
            console.error("Error loading clients:", e);
            container.innerHTML = '<p class="text-center py-3 text-danger extra-small">Gagal memuat daftar toko.</p>';
            return;
        }
    }

    allClients = [];
    if (!cachedAllClients || cachedAllClients.length === 0) {
        const qtyEl = document.getElementById('client-qty');
        if(qtyEl) qtyEl.innerText = "0";
        container.innerHTML = '<p class="text-center py-3 text-muted extra-small">Belum ada database toko/client.</p>';
        return;
    }

    const selectedRegion = (region || '').toLowerCase().trim();
    let matchCount = 0;
    const htmlChunks = [];

    cachedAllClients.forEach(c => {
        const clientRegion = (c.region || '').toLowerCase().trim();
        const clientAddress = (c.address || '').toLowerCase();

        if (selectedRegion) {
            const isMatch = clientRegion === selectedRegion ||
                            clientRegion.includes(selectedRegion) ||
                            clientAddress.includes(selectedRegion);
            if (!isMatch) return;
        }

        matchCount++;
        allClients.push(c);

        const addressParts = (c.address || '').split(',');
        const storeName = addressParts[0].trim() || c.name || 'Customer';
        const remainingAddress = addressParts.slice(1).join(',').trim();

        const escName = escapeClientHtml(c.name || '');
        const escStore = escapeClientHtml(storeName);
        const escAddr = escapeClientHtml(c.address || '');
        const escRegion = escapeClientHtml(c.region || 'Belum diatur');
        const escAdminSJ = escapeClientHtml(c.adminSJ || '');
        const escAddress = escapeClientHtml(c.address || 'Alamat belum tersedia');
        const escId = escapeClientHtml(c.id || '');

        htmlChunks.push(`
            <div class="d-flex align-items-center gap-2 mb-2 p-2 bg-white rounded border shadow-sm position-relative group-hover">
                <input type="checkbox" class="client-checkbox"
                    data-client-id="${escId}"
                    data-name="${escStore}"
                    data-pt="${escName}"
                    data-admin-sj="${escAdminSJ}"
                    data-address="${escAddr}"
                    data-lat="${c.latitude}"
                    data-lng="${c.longitude}">
                <div class="overflow-hidden flex-grow-1">
                    <div class="fw-bold text-dark" style="font-size: 0.8rem; line-height: 1.2;">${escName}</div>
                    <div class="text-muted mt-1" style="font-size: 0.7rem;">${escRegion}</div>
                    <div class="text-muted text-truncate" style="font-size: 0.7rem;" title="${escAddress}">${escapeClientHtml(remainingAddress || c.address || 'Alamat belum tersedia')}</div>
                    <div class="text-primary mt-1 fw-semibold" style="font-size: 0.72rem;">${escAdminSJ ? `Admin SJ: ${escAdminSJ}` : 'Admin SJ belum diatur'}</div>
                </div>
                <button type="button" class="wtrack-action-icon is-delete" data-id="${escId}" data-store="${escStore}" onclick="deleteClient(this.dataset.id, this.dataset.store)" title="Hapus customer" aria-label="Hapus customer">
                    <i class="bi bi-trash"></i>
                </button>
            </div>
        `);
    });

    const qtyEl = document.getElementById('client-qty');
    if(qtyEl) qtyEl.innerText = matchCount;

    if(matchCount === 0) {
        container.innerHTML = '<p class="text-center py-3 text-muted extra-small">Tidak ada toko/client di area ini.</p>';
    } else {
        container.innerHTML = htmlChunks.join('');
    }
}

function filterClients(query) {
    const q = String(query || '').toLowerCase().trim();
    const items = document.querySelectorAll('#client-list-container > div');
    let visibleCount = 0;

    if (!q) {
        items.forEach(item => {
            item.classList.remove('d-none');
            visibleCount++;
        });
        const qtyEl = document.getElementById('client-qty');
        if (qtyEl) qtyEl.innerText = visibleCount;
        return;
    }

    const terms = q.split(/[\s,]+/).filter(t => t.length > 0);

    items.forEach(item => {
        const text = item.innerText.toLowerCase();
        const checkbox = item.querySelector('.client-checkbox');
        const nameAttr = checkbox ? (checkbox.getAttribute('data-name') || '').toLowerCase() : '';
        const ptAttr = checkbox ? (checkbox.getAttribute('data-pt') || '').toLowerCase() : '';
        const addressAttr = checkbox ? (checkbox.getAttribute('data-address') || '').toLowerCase() : '';

        const fullText = `${text} ${nameAttr} ${ptAttr} ${addressAttr}`;
        const isMatch = terms.every(term => fullText.includes(term));

        if (isMatch) {
            item.classList.remove('d-none');
            visibleCount++;
        } else {
            item.classList.add('d-none');
        }
    });
    const qtyEl = document.getElementById('client-qty');
    if (qtyEl) qtyEl.innerText = visibleCount;
}

async function deleteClient(id, name) {
    if(!confirm(`Hapus client "${name}" dari database?`)) return;
    try {
        if (window.WTRACK_LOCAL_SANDBOX) {
            const stored = JSON.parse(localStorage.getItem('wtrack_local_clients') || '[]');
            const updated = stored.filter(client => client.id !== id);
            localStorage.setItem('wtrack_local_clients', JSON.stringify(updated));
            cachedAllClients = updated;
        } else {
            const activeDb = getDb();
            if (!activeDb) throw new Error('Database tidak terhubung.');
            await activeDb.collection('clients').doc(id).delete();
            cachedAllClients = null;
        }
        showToast("Client berhasil dihapus.");
        const regEl = document.getElementById('region-filter');
        loadClientsByRegion(regEl ? regEl.value : "", true);
    } catch (e) {
        alert("Gagal menghapus client: " + e.message);
    }
}

async function clearAllClients() {
    if (!confirm("Hapus SELURUH database client? Semua data toko akan hilang.")) return;
    if (!confirm("APAKAH ANDA YAKIN? Tindakan ini tidak bisa dibatalkan.")) return;

    try {
        const activeDb = getDb();
        if (!activeDb) return;
        const snap = await activeDb.collection('clients').get();
        if (snap.empty) return showToast("Database client sudah kosong.");

        const batch = activeDb.batch();
        snap.forEach(doc => batch.delete(doc.ref));
        await batch.commit();

        cachedAllClients = null;
        showToast("Seluruh database client telah dikosongkan.");
        const regEl = document.getElementById('region-filter');
        loadClientsByRegion(regEl ? regEl.value : "", true);
    } catch (e) {
        alert("Gagal mengosongkan database client: " + e.message);
    }
}

function addSelectedClients() {
    const checked = document.querySelectorAll('.client-checkbox:checked');
    if(checked.length === 0) return alert("Please select at least one client!");

    let addedCount = 0;
    checked.forEach(cb => {
        const name = cb.getAttribute('data-name');
        const pt = cb.getAttribute('data-pt');
        const address = cb.getAttribute('data-address');
        const adminSJ = cb.getAttribute('data-admin-sj') || '';
        const clientId = cb.getAttribute('data-client-id') || '';
        const lat = parseFloat(cb.getAttribute('data-lat'));
        const lng = parseFloat(cb.getAttribute('data-lng'));

        if(name && address) {
            tripQueue.push({
                deliveryId: DeliveryIdentity.newId(),
                name: name + (pt ? " (" + pt + ")" : ""),
                adminSJ, customer: pt || name,
                clientId,
                storeId: window.SJReconcileCore?.storeCore(name) || name,
                address,
                lat,
                lng
            });
            addedCount++;
        }
        cb.checked = false;
    });

    const sa = document.getElementById('select-all-clients');
    if(sa) sa.checked = false;

    if(addedCount > 0) {
        renderQueue();
        showToast(addedCount + " destinations added to route!");
    }
}


function initUsersSnapshot() {
    // Provide instant default fallback list (8 drivers + 11 couriers) so dropdown loads instantly without 1-2 min network wait
    if (!registeredUsers || Object.keys(registeredUsers).length === 0) {
        registeredUsers = {
            "driver_1": "Driver 1 (Mobil)",
            "driver_2": "Driver 2 (Mobil)",
            "driver_3": "Driver 3 (Mobil)",
            "driver_4": "Driver 4 (Mobil)",
            "driver_5": "Driver 5 (Mobil)",
            "driver_6": "Driver 6 (Mobil)",
            "driver_7": "Driver 7 (Mobil)",
            "driver_8": "Driver 8 (Mobil)",
            "courier_1": "Kurir 1 (Motor)",
            "courier_2": "Kurir 2 (Motor)",
            "courier_3": "Kurir 3 (Motor)",
            "courier_4": "Kurir 4 (Motor)",
            "courier_5": "Kurir 5 (Motor)",
            "courier_6": "Kurir 6 (Motor)",
            "courier_7": "Kurir 7 (Motor)",
            "courier_8": "Kurir 8 (Motor)",
            "courier_9": "Kurir 9 (Motor)",
            "courier_10": "Kurir 10 (Motor)",
            "courier_11": "Kurir 11 (Motor)",
            "courier_alan": "alanpasming1",
            "courier_joyen": "joyen"
        };
        renderCourierOptions();
        renderManageCouriersList();
    }

    const activeDb = getDb();
    if (!activeDb) {
        setTimeout(initUsersSnapshot, 300);
        return;
    }

    if (!window.courierDeletionListenerStarted) {
        window.courierDeletionListenerStarted = true;
        activeDb.collection('account_deletions').onSnapshot(snapshot => {
            snapshot.forEach(doc => { if (doc.data().status === 'completed') deletedCourierUids.add(doc.id); });
            for (let i = MASTER_COURIERS.length - 1; i >= 0; i--) {
                if (deletedCourierUids.has(MASTER_COURIERS[i].defaultUid) || deletedCourierUids.has(MASTER_COURIERS[i].canonicalId)) MASTER_COURIERS.splice(i, 1);
            }
            for (const fleet of Object.values(COURIER_FLEET_MAPPING)) {
                if (Array.isArray(fleet)) {
                    for (let i = fleet.length - 1; i >= 0; i--) {
                        const entry = fleet[i];
                        if (deletedCourierUids.has(typeof entry === 'string' ? entry : entry.defaultUid)) fleet.splice(i, 1);
                    }
                }
            }
            for (const uid of deletedCourierUids) {
                delete registeredUsers[uid];
                delete registeredUsersObjects[uid];
            }
            renderCourierOptions();
            renderManageCouriersList();
            if (typeof refreshAllMonitorData === 'function') refreshAllMonitorData();
        }, error => console.error('Gagal memuat daftar akun dihapus', error));
    }

    // Load instantly from local cache if available
    try {
        const cached = localStorage.getItem('cached_couriers');
        if (cached) {
            registeredUsers = JSON.parse(cached);
            renderCourierOptions();
            renderManageCouriersList();
        }
    } catch(e) {}

    activeDb.collection('users').onSnapshot(snap => {
        registeredUsers = {};
        registeredUsersObjects = {};
        snap.forEach(doc => {
            if (deletedCourierUids.has(doc.id)) return;
            const u = doc.data() || {};
            if (isRetiredCourierDoc(doc.id, u)) return;
            const uid = doc.id;
            const displayName = u.name || u.email || uid.substring(0,8);

            registeredUsers[uid] = displayName;
            registeredUsersObjects[uid] = u;

            if (u.userId) {
                registeredUsers[u.userId] = displayName;
                registeredUsersObjects[u.userId] = u;
            }
            if (u.courierId && u.courierId !== 'pbseventeensc') {
                registeredUsers[u.courierId] = displayName;
                registeredUsersObjects[u.courierId] = u;
            }
            if (u.email) {
                registeredUsers[u.email] = displayName;
                registeredUsersObjects[u.email] = u;
                if (u.email.includes('@')) {
                    const prefix = u.email.split('@')[0];
                    registeredUsers[prefix] = displayName;
                    registeredUsersObjects[prefix] = u;
                }
            }
            if (u.name) {
                registeredUsers[u.name.toLowerCase()] = displayName;
                registeredUsersObjects[u.name.toLowerCase()] = u;
            }
        });

        syncDynamicFirebaseCouriers(snap);
        syncCourierNames();

        if (!deletedCourierUids.has('beto')) {
        const betoName = MASTER_COURIERS.find(c => c.canonicalId === 'beto')?.displayName || 'Beto';
        registeredUsers['l6fLsN7ijQdq5m2tcUs2xpmMFv63'] = betoName;
        registeredUsers['xbdPzQe1oSSCI2yZNHdwjfWMsUC3'] = betoName;
        registeredUsers['beto'] = betoName;
        registeredUsers['betomotor99'] = betoName;
        registeredUsers['betomotor99@gmail.com'] = betoName;
        registeredUsers['choirulbebetoramadhan'] = betoName;
        registeredUsers['choirulbebetoramadhan@gmail.com'] = betoName;
        if (!registeredUsersObjects['l6fLsN7ijQdq5m2tcUs2xpmMFv63']) {
            registeredUsersObjects['l6fLsN7ijQdq5m2tcUs2xpmMFv63'] = {
                name: betoName,
                email: 'betomotor99@gmail.com',
                role: 'kurir',
                userId: 'l6fLsN7ijQdq5m2tcUs2xpmMFv63',
                courierId: 'beto'
            };
        }

        }

        // Save to cache
        try {
            localStorage.setItem('cached_couriers', JSON.stringify(registeredUsers));
        } catch(e) {}

        renderCourierOptions();
        renderManageCouriersList();
        renderRecentShipments();
        if(document.getElementById('view-chat') && document.getElementById('view-chat').classList.contains('active')) loadChatList();
        refreshAllMonitorData();
        if (typeof updateMapMarkers === 'function') updateMapMarkers(activeFilter);
        if (typeof window.renderFleetVehicles === 'function') window.renderFleetVehicles();
    });
}
initUsersSnapshot();

function renderManageCouriersList() {
    const container = document.getElementById('manage-couriers-container');
    if (!container) return;
    container.innerHTML = '';
    checkAccountDeletionPermission();

    const allowPhotoUpload = canManageCourierPhotos();
    const subtitleEl = document.getElementById('manage-couriers-subtitle');
    if (subtitleEl) {
        subtitleEl.textContent = allowPhotoUpload
            ? 'Upload/ganti foto profil armada (khusus Superadmin Pusat), ubah nama, atau hapus akun kurir dan driver.'
            : 'Ubah nama atau hapus akun kurir dan driver. Riwayat pengiriman tetap disimpan.';
    }

    const searchQuery = String(document.getElementById('manage-couriers-search')?.value || '').trim().toLowerCase();
    const activeBranch = (typeof getActiveBranchId === 'function') ? getActiveBranchId() : 'all';
    const branchLabelOf = (b) => {
        const normB = normalizeAppBranchId(b, 'pusat');
        if (normB === 'pasar_minggu') return 'Pasar Minggu';
        if (normB === 'cikokol') return 'Cikokol';
        return 'Pusat';
    };

    const sortedCouriers = MASTER_COURIERS
        .filter(c => {
            if (!activeBranch || activeBranch === 'all') return true;
            if (typeof isCourierInActiveBranch === 'function') return isCourierInActiveBranch(c.defaultUid);
            return normalizeAppBranchId(c.branchId, 'pusat') === activeBranch;
        })
        .filter(c => {
            if (!searchQuery) return true;
            const hay = `${c.displayName} ${c.canonicalId} ${branchLabelOf(c.branchId)}`.toLowerCase();
            return hay.includes(searchQuery);
        })
        .sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' }));

    if (sortedCouriers.length === 0) {
        container.innerHTML = '<p class="text-center py-3 text-muted extra-small">Tidak ada kurir/driver yang cocok dengan pencarian.</p>';
        return;
    }

    sortedCouriers.forEach(c => {
        const id = c.defaultUid;
        const name = c.displayName;
        const cType = (window.PasarMingguScope && typeof window.PasarMingguScope.normalizeCourierType === 'function')
            ? window.PasarMingguScope.normalizeCourierType(c)
            : (c.courierType === 'tukar_faktur' ? 'tukar_faktur' : 'barang');
        const roleBadge = cType === 'tukar_faktur'
            ? '<span class="badge px-2 py-0.5" style="font-size:0.65rem;background:#F3E8FF;color:#6B21A8;border:1px solid #D8B4FE;">Tukar Faktur</span>'
            : (c.role === 'driver'
                ? '<span class="badge bg-primary-subtle text-primary border border-primary-subtle px-2 py-0.5" style="font-size:0.65rem;">Driver Mobil</span>'
                : '<span class="badge bg-warning-subtle text-warning border border-warning-subtle px-2 py-0.5" style="font-size:0.65rem;">Kurir Motor</span>');
        const branchBadge = (!activeBranch || activeBranch === 'all')
            ? `<span class="badge bg-white text-secondary border px-1.5 py-0.5" style="font-size:0.6rem;">${escapeCourierText(branchLabelOf(c.branchId))}</span>`
            : '';
        const hasCustomPhoto = allowPhotoUpload && !!getCustomCourierPhoto(id, name, { uid: id, canonicalId: c.canonicalId, displayName: name });
        const photoButtonsHtml = allowPhotoUpload
            ? `
                <button type="button" class="wtrack-action-icon is-edit" data-id="${id}" data-name="${escapeCourierText(name)}" onclick="triggerCourierPhotoUpload(this.dataset.id, this.dataset.name)" title="Upload / Ganti Foto Profil" aria-label="Upload Foto Profil">
                    <i class="bi bi-camera" aria-hidden="true"></i>
                </button>
                ${hasCustomPhoto ? `<button type="button" class="wtrack-action-icon is-restore" data-id="${id}" data-name="${escapeCourierText(name)}" onclick="resetCourierPhoto(this.dataset.id, this.dataset.name)" title="Reset ke Foto Default" aria-label="Reset Foto Default"><i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i></button>` : ''}`
            : '';

        container.innerHTML += `
            <div class="d-flex align-items-center justify-content-between p-3 border rounded-3 mb-2 bg-light">
                <div class="d-flex align-items-center gap-2">
                    <img src="${getCourierPhoto(id, name) || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}`}" style="width:32px; height:32px; object-fit:cover; border-radius:50%" alt="${escapeCourierText(name)}">
                    <div>
                        <div class="fw-bold extra-small text-dark d-flex align-items-center flex-wrap gap-1">${escapeCourierText(name)} ${roleBadge} ${branchBadge}</div>
                        <div class="extra-small text-muted" style="font-size:0.65rem;">ID: ${id.substring(0,8)}...</div>
                    </div>
                </div>
                <div class="d-flex gap-1">
                ${photoButtonsHtml}
                <button type="button" class="wtrack-action-icon is-edit" data-id="${id}" data-name="${escapeCourierText(name)}" onclick="promptEditCourierName(this.dataset.id, this.dataset.name)" title="Edit nama" aria-label="Edit nama">
                    <i class="bi bi-pencil" aria-hidden="true"></i>
                </button>
                <button type="button" class="wtrack-action-icon is-delete" data-id="${id}" data-name="${escapeCourierText(name)}" data-account-name="${escapeCourierText(c.accountName)}" onclick="deleteCourierAccount(this)" ${accountDeletionAllowed ? '' : 'disabled'} title="${accountDeletionAllowed ? 'Hapus akun dari aplikasi dan Firebase' : 'Penghapusan akun belum tersedia untuk sesi ini'}" aria-label="Hapus akun">
                    <i class="bi bi-trash" aria-hidden="true"></i>
                </button>
                </div>
            </div>
        `;
    });
}

async function compressCourierAvatarFile(file, targetSize = 320, quality = 0.82) {
    if (!file || !String(file.type || '').startsWith('image/')) {
        throw new Error('Pilih file gambar (JPG, PNG, atau WebP).');
    }
    if (file.size > 15 * 1024 * 1024) {
        throw new Error('Ukuran gambar maksimal 15 MB.');
    }

    let source = null;
    let width = 0;
    let height = 0;
    let shouldCloseBitmap = false;

    if (typeof createImageBitmap === 'function') {
        try {
            source = await createImageBitmap(file);
            width = source.width;
            height = source.height;
            shouldCloseBitmap = true;
        } catch (_) {
            source = null;
        }
    }

    if (!source) {
        const rawUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
            reader.readAsDataURL(file);
        });
        source = await new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('Format gambar tidak didukung browser.'));
            img.src = rawUrl;
        });
        width = source.naturalWidth || source.width;
        height = source.naturalHeight || source.height;
    }

    const side = Math.min(width, height);
    const sx = Math.max(0, Math.round((width - side) / 2));
    const sy = height > width ? Math.max(0, Math.round((height - side) * 0.25)) : Math.max(0, Math.round((height - side) / 2));

    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(source, sx, sy, side, side, 0, 0, targetSize, targetSize);

    if (shouldCloseBitmap && typeof source.close === 'function') {
        try { source.close(); } catch (_) {}
    }

    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length > 100000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.70);
    }
    canvas.width = 0;
    canvas.height = 0;

    if (dataUrl.length > 160000) {
        throw new Error('Hasil kompresi gambar terlalu besar. Gunakan foto lain.');
    }
    return dataUrl;
}

function triggerCourierPhotoUpload(uid, displayName) {
    if (!canManageCourierPhotos()) {
        showToast('Hanya Superadmin Pusat yang dapat mengubah foto profil armada.');
        return;
    }
    let input = document.getElementById('superadmin-courier-photo-input');
    if (!input) {
        input = document.createElement('input');
        input.type = 'file';
        input.id = 'superadmin-courier-photo-input';
        input.accept = 'image/*';
        input.className = 'd-none';
        input.onchange = handleCourierPhotoFileSelected;
        document.body.appendChild(input);
    }
    input.dataset.courierUid = uid || '';
    input.dataset.courierName = displayName || 'Kurir';
    input.value = '';
    input.click();
}
window.triggerCourierPhotoUpload = triggerCourierPhotoUpload;

async function handleCourierPhotoFileSelected(event) {
    const input = event?.target;
    const file = input?.files?.[0];
    const uid = String(input?.dataset?.courierUid || '').trim();
    const displayName = String(input?.dataset?.courierName || 'Kurir').trim();
    if (!file || !uid) return;
    if (!canManageCourierPhotos()) {
        showToast('Hanya Superadmin Pusat yang dapat mengubah foto profil armada.');
        return;
    }
    try {
        showToast(`Mengompres & mengunggah foto ${displayName}...`);
        const dataUrl = await compressCourierAvatarFile(file);
        const activeDb = getDb();
        if (!activeDb) throw new Error('Koneksi database belum siap.');
        await activeDb.collection('users').doc(uid).set({
            photoUrl: dataUrl,
            photoUpdatedAt: new Date().toISOString()
        }, { merge: true });

        if (!registeredUsersObjects[uid]) registeredUsersObjects[uid] = { userId: uid, name: displayName };
        registeredUsersObjects[uid] = { ...registeredUsersObjects[uid], photoUrl: dataUrl };
        Object.keys(registeredUsersObjects).forEach(k => {
            if (registeredUsersObjects[k] && registeredUsersObjects[k].userId === uid) {
                registeredUsersObjects[k] = { ...registeredUsersObjects[k], photoUrl: dataUrl };
            }
        });

        renderManageCouriersList();
        renderCourierOptions();
        renderRecentShipments();
        refreshAllMonitorData();
        if (typeof updateMapMarkers === 'function') updateMapMarkers(activeFilter);
        if (typeof window.renderFleetVehicles === 'function') window.renderFleetVehicles();
        showToast(`Foto profil ${displayName} berhasil diperbarui!`);
    } catch (e) {
        alert(`Gagal memperbarui foto ${displayName}: ${e.message}`);
    } finally {
        if (input) input.value = '';
    }
}
window.handleCourierPhotoFileSelected = handleCourierPhotoFileSelected;

async function resetCourierPhoto(uid, displayName) {
    if (!canManageCourierPhotos()) {
        showToast('Hanya Superadmin Pusat yang dapat mereset foto profil armada.');
        return;
    }
    if (!uid || !confirm(`Reset foto profil "${displayName}" ke foto default?`)) return;
    try {
        const activeDb = getDb();
        if (!activeDb) throw new Error('Koneksi database belum siap.');
        const deleteVal = (typeof firebase !== 'undefined' && firebase.firestore && firebase.firestore.FieldValue)
            ? firebase.firestore.FieldValue.delete()
            : '';
        await activeDb.collection('users').doc(uid).set({
            photoUrl: deleteVal,
            photoUpdatedAt: new Date().toISOString()
        }, { merge: true });

        Object.keys(registeredUsersObjects).forEach(k => {
            if (k === uid || (registeredUsersObjects[k] && registeredUsersObjects[k].userId === uid)) {
                const copy = { ...registeredUsersObjects[k] };
                delete copy.photoUrl;
                registeredUsersObjects[k] = copy;
            }
        });

        renderManageCouriersList();
        renderCourierOptions();
        renderRecentShipments();
        refreshAllMonitorData();
        if (typeof updateMapMarkers === 'function') updateMapMarkers(activeFilter);
        if (typeof window.renderFleetVehicles === 'function') window.renderFleetVehicles();
        showToast(`Foto profil ${displayName} dikembalikan ke default.`);
    } catch (e) {
        alert(`Gagal mereset foto ${displayName}: ${e.message}`);
    }
}
window.resetCourierPhoto = resetCourierPhoto;

async function promptEditCourierName(id, currentName) {
    const newName = prompt(`Masukkan nama baru untuk kurir "${currentName}":`, currentName);
    if (!newName || newName.trim() === "" || newName.trim() === currentName) return;

    try {
        const activeDb = getDb();
        if (!activeDb) return;
        await activeDb.collection('users').doc(id).update({ name: newName.trim() });
        registeredUsersObjects[id] = {...registeredUsersObjects[id], name: newName.trim()};
        registeredUsers[id] = newName.trim();
        syncCourierNames();
        renderCourierOptions();
        renderManageCouriersList();
        showToast("Nama kurir berhasil diperbarui!");
    } catch(e) {
        alert("Gagal memperbarui nama kurir: " + e.message);
    }
}

function buildCourierOptgroupHtml(placeholderText = '-- Pilih Kurir Pengantaran --', valueKey = 'defaultUid') {
    const activeBranch = (typeof getActiveBranchId === 'function') ? getActiveBranchId() : 'all';
    const scopedCouriers = MASTER_COURIERS.filter(c => {
        if (!activeBranch || activeBranch === 'all') return true;
        if (typeof isCourierInActiveBranch === 'function') {
            return isCourierInActiveBranch(c.defaultUid);
        }
        return normalizeAppBranchId(c.branchId, 'pusat') === activeBranch;
    });

    const getType = (c) => {
        if (window.PasarMingguScope && typeof window.PasarMingguScope.normalizeCourierType === 'function') {
            return window.PasarMingguScope.normalizeCourierType(c);
        }
        return c.courierType === 'tukar_faktur' ? 'tukar_faktur' : 'barang';
    };

    const sortByName = (a, b) => a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' });
    const tukarFakturs = scopedCouriers.filter(c => getType(c) === 'tukar_faktur').sort(sortByName);
    const kurirBarangMotor = scopedCouriers.filter(c => getType(c) !== 'tukar_faktur' && c.role === 'kurir').sort(sortByName);
    const kurirBarangMobil = scopedCouriers.filter(c => getType(c) !== 'tukar_faktur' && c.role === 'driver').sort(sortByName);

    const options = [];
    if (placeholderText) {
        options.push(`<option value="">${placeholderText}</option>`);
    }

    const pushGroup = (label, list) => {
        if (!list.length) return;
        options.push(`<optgroup label="${label} (${list.length} Personil)">`);
        list.forEach(c => {
            const val = valueKey === 'canonicalId' ? c.canonicalId : (valueKey === 'displayName' ? c.displayName : c.defaultUid);
            const avatar = getCourierPhoto(c.canonicalId, c.displayName) || '';
            options.push(`<option value="${escapeCourierText(val)}" data-avatar="${avatar}">${escapeCourierText(c.displayName)}</option>`);
        });
        options.push(`</optgroup>`);
    };

    pushGroup('Kurir Barang — Motor', kurirBarangMotor);
    pushGroup('Kurir Barang — Mobil', kurirBarangMobil);
    pushGroup('Kurir Tukar Faktur', tukarFakturs);

    return options.join('');
}
window.buildCourierOptgroupHtml = buildCourierOptgroupHtml;

function renderCourierOptions() {
    const recentCarrierSel = document.getElementById('recent-carrier-filter');
    if (recentCarrierSel) recentCarrierSel.dataset.branchKey = '';
    const archiveCourierSel = document.getElementById('archive-courier-filter');
    if (archiveCourierSel) archiveCourierSel.dataset.branchKey = '';
    const sel = document.getElementById('sel-courier'); if(!sel) return;
    const currentVal = sel.value;

    sel.innerHTML = buildCourierOptgroupHtml('-- Pilih Kurir Pengantaran --', 'defaultUid');

    if (currentVal) {
        const norm = normalizeCourierIdentity(currentVal, '');
        const matched = MASTER_COURIERS.find(s => s.defaultUid === currentVal || s.canonicalId === norm.canonicalId || s.defaultUid === norm.uid);
        if (matched) {
            sel.value = matched.defaultUid;
        } else {
            sel.value = currentVal;
        }
    }
    if (typeof onDispatchCourierChange === 'function') onDispatchCourierChange();
    if (window.wtrackDropdown && typeof window.wtrackDropdown.initAll === 'function') {
        setTimeout(() => window.wtrackDropdown.initAll(), 20);
    }
}

let rtdbLiveLocationRef = null;
let rtdbLiveLocationHandler = null;
let rtdbListenerUid = null;

function detachRtdbListener() {
    if (rtdbLiveLocationRef && rtdbLiveLocationHandler) {
        try { rtdbLiveLocationRef.off('value', rtdbLiveLocationHandler); } catch (e) {}
    }
    rtdbLiveLocationRef = null;
    rtdbLiveLocationHandler = null;
    rtdbListenerUid = null;
}

function initRtdbListener(targetUid) {
    const activeRtdb = getRtdb();
    const firebaseAuth = getAuth();
    if (!activeRtdb || !firebaseAuth) {
        setTimeout(() => initRtdbListener(targetUid), 300);
        return;
    }
    const authUser = firebaseAuth.currentUser;
    const uid = targetUid || (authUser && !authUser.isAnonymous ? authUser.uid : null);
    if (!uid) return;
    if (rtdbListenerUid === uid && rtdbLiveLocationRef) return;

    detachRtdbListener();
    rtdbListenerUid = uid;
    rtdbLiveLocationRef = activeRtdb.ref('courier_live_location');
    rtdbLiveLocationHandler = snap => {
        currentOnlineCouriers = snap.val() || {};
        if (typeof syncPasarMingguStationaryAlerts === 'function') {
            syncPasarMingguStationaryAlerts(false);
        }
        if (window.AdminRuntime) window.AdminRuntime.schedule('gps');
        else {
            updateGlobalStats({telemetryOnly: true});
            if (typeof updateMapMarkers === 'function') updateMapMarkers(activeFilter);
        }
    };
    rtdbLiveLocationRef.on('value', rtdbLiveLocationHandler, err => {
        console.warn('[RTDB] courier_live_location listener error:', err?.code || err?.message || err);
        detachRtdbListener();
    });
}
initRtdbListener();

function getTripTimestamp(t) {
    if (!t) return 0;
    if (t.date?.toDate) return t.date.toDate().getTime();
    if (t.date?.seconds) return t.date.seconds * 1000;
    if (typeof t.date === 'string') {
        const d = new Date(t.date);
        if (!isNaN(d.getTime())) return d.getTime();
    }
    if (t.id && t.id.startsWith('TRIP_')) {
        const num = parseInt(t.id.replace('TRIP_', ''));
        if (!isNaN(num)) return num;
    }
    return 0;
}

// AUTO-PURGE DINONAKTIFKAN PERMANEN AGAR DATA RIWAYAT LINTAS BULAN SELALU AMAN
try { localStorage.removeItem('wtrack_last_auto_purge'); } catch (e) {}
async function purgePastMonthsTripsFromDb(manual = false) {
    console.log("[WTrack] Auto-purge dinonaktifkan permanen. Seluruh riwayat pengiriman disimpan utuh di database.");
    if (manual) {
        showToast("ℹ️ Fitur hapus otomatis dinonaktifkan permanen agar riwayat pengiriman lintas bulan tidak pernah hilang.");
    }
}
window.purgePastMonthsTripsFromDb = purgePastMonthsTripsFromDb;

window.syncAllCurrentTrips = function(list) {
    if (Array.isArray(list)) {
        allCurrentTrips = list;
        window.allCurrentTrips = list;
    }
};

function initTripsSnapshot() {
    const TRIPS_DISPLAY_CACHE_KEY = 'wtrack_cached_dashboard_trips_v1';

    function compactTripForDisplayCache(t) {
        if (!t || typeof t !== 'object') return null;
        const shortPhoto = u => (typeof u === 'string' && u.length > 0 && !u.startsWith('data:image/')) ? u : (typeof u === 'string' && u.startsWith('data:image/') ? 'https://cached.local/pod.jpg' : '');
        const dests = Array.isArray(t.destinations) ? t.destinations.map(d => {
            if (!d || typeof d !== 'object') return d;
            return {
                deliveryId: d.deliveryId || '',
                stopIndex: d.stopIndex,
                locationName: d.locationName || '',
                customer: d.customer || '',
                clientName: d.clientName || '',
                address: d.address || '',
                region: d.region || '',
                adminSJ: d.adminSJ || '',
                status: d.status || 'pending',
                noSJ: d.noSJ || '',
                sjNumber: d.sjNumber || '',
                sjLinks: Array.isArray(d.sjLinks) ? d.sjLinks : undefined,
                completedTime: d.completedTime || null,
                completedAt: d.completedAt || null,
                arrivalTime: d.arrivalTime || null,
                pendingReason: d.pendingReason || '',
                latitude: d.latitude ?? d.lat ?? null,
                longitude: d.longitude ?? d.lng ?? null,
                proofPhotoUrl: shortPhoto(d.proofPhotoUrl),
                proofPhotoSj: shortPhoto(d.proofPhotoSj)
            };
        }) : [];
        return {
            id: t.id,
            tripId: t.tripId || t.id,
            noSJ: t.noSJ || '',
            sjNumber: t.sjNumber || '',
            status: t.status || '',
            courierId: t.courierId || '',
            courierName: t.courierName || '',
            courier: t.courier || '',
            driver: t.driver || '',
            customer: t.customer || '',
            clientName: t.clientName || '',
            address: t.address || '',
            region: t.region || '',
            originBranch: t.originBranch || '',
            branchId: t.branchId || '',
            vehiclePlate: t.vehiclePlate || '',
            vehicleName: t.vehicleName || '',
            pickupStatus: t.pickupStatus || '',
            date: t.date || null,
            dateFolder: t.dateFolder || '',
            assignedAt: t.assignedAt || null,
            completedAt: t.completedAt || null,
            completedTime: t.completedTime || null,
            destinations: dests
        };
    }

    function saveTripsDisplayCache(trips, pool) {
        if (typeof window !== 'undefined' && window.WTRACK_LOCAL_SANDBOX) return;
        if (typeof localStorage === 'undefined') return;
        try {
            const getTs = typeof getTripTimestamp === 'function' ? getTripTimestamp : (() => 0);
            const cutoffMs = Date.now() - (14 * 24 * 60 * 60 * 1000);
            const recentTrips = (trips || [])
                .filter(t => t && (t.status !== 'completed' || getTs(t) >= cutoffMs))
                .sort((a, b) => getTs(b) - getTs(a))
                .slice(0, 250)
                .map(compactTripForDisplayCache)
                .filter(Boolean);
            const recentPool = (pool || [])
                .slice(0, 120)
                .map(compactTripForDisplayCache)
                .filter(Boolean);
            localStorage.setItem(TRIPS_DISPLAY_CACHE_KEY, JSON.stringify({
                savedAt: Date.now(),
                trips: recentTrips,
                pool: recentPool
            }));
        } catch (e) {}
    }

    const tripsDocCache = new Map();
    let tripsInitialized = false;

    const rebuildTripsFromCache = (shouldSaveCache = false) => {
        const trips = [];
        const pool = [];
        tripsDocCache.forEach(t => {
            const normTripBranch = typeof normalizeAppBranchId === 'function'
                ? normalizeAppBranchId(t.branchId, '')
                : String(t.branchId || '').toLowerCase().trim();
            if (
                (normTripBranch === 'pasar_minggu' || normTripBranch === 'cikokol') &&
                !t.courierId &&
                t.previousCourierId &&
                (t.status === 'pending_approval' || (Array.isArray(t.destinations) && t.destinations.some(d => d && d.status === 'pending_approval')))
            ) {
                t.courierId = t.previousCourierId;
                if (!t.courierName && t.previousCourierName) t.courierName = t.previousCourierName;
                if (t.status === 'pending_approval') t.status = 'in_progress';
            }
            if (t.status === 'pool' || (!t.courierId && !['completed','done','delivered'].includes(t.status))) { pool.push(t); return; }
            if (t.status === 'assigned') {
                t.status = 'in_progress';
            }

            if (t.courierId) {
                const resolvedName = typeof getCourierDisplayName === 'function' ? getCourierDisplayName(t.courierId) : '';
                if (resolvedName) {
                    if (!t.courierName) t.courierName = resolvedName;
                    if (!t.courier) t.courier = resolvedName;
                }
            }

            // Seluruh trip (bulan berjalan maupun bulan-bulan lalu) dimuat utuh tanpa filter hapus/skip
            trips.push(t);
        });
        allPoolTrips = pool;
        window.allPoolTrips = pool;
        allCurrentTrips = trips;
        window.allCurrentTrips = trips;
        if (shouldSaveCache) saveTripsDisplayCache(trips, pool);
        if (typeof initDefaultDateFilters === 'function') initDefaultDateFilters();
        if (window.AdminRuntime) window.AdminRuntime.schedule('trips');
        else {
            if (window.UnifiedPoolUI?.scheduleRender) window.UnifiedPoolUI.scheduleRender();
            else window.UnifiedPoolUI?.renderUnifiedPoolView?.();
            updateGlobalStats(); renderRecentShipments();
            if (typeof renderMonitorUI === 'function') renderMonitorUI();
            if (typeof refreshMapSizes === 'function') refreshMapSizes();
        }
    };

    // Hydrate instantly from localStorage display cache so Dashboard tasks appear in <50ms on open
    if (typeof window !== 'undefined' && !window.WTRACK_LOCAL_SANDBOX && typeof localStorage !== 'undefined' && allCurrentTrips.length === 0) {
        try {
            const rawCached = localStorage.getItem(TRIPS_DISPLAY_CACHE_KEY);
            if (rawCached) {
                const parsed = JSON.parse(rawCached);
                if (parsed && Array.isArray(parsed.trips) && parsed.trips.length > 0) {
                    parsed.trips.forEach(t => { if (t && t.id) tripsDocCache.set(t.id, t); });
                    if (Array.isArray(parsed.pool)) {
                        parsed.pool.forEach(t => { if (t && t.id) tripsDocCache.set(t.id, t); });
                    }
                    rebuildTripsFromCache(false);
                }
            }
        } catch (e) {}
    }

    const activeDb = getDb();
    if (!activeDb) {
        setTimeout(initTripsSnapshot, 150);
        return;
    }

    // Fast priority query for active tasks on cold start while full historical snapshot downloads
    if (!tripsInitialized && typeof activeDb.collection('trips').where === 'function') {
        try {
            activeDb.collection('trips').where('status', 'in', ['in_progress', 'assigned', 'pending', 'pool']).get().then(fastSnap => {
                if (tripsInitialized || !fastSnap) return;
                let added = false;
                fastSnap.forEach(doc => {
                    const t = doc.data();
                    t.id = doc.id;
                    tripsDocCache.set(doc.id, t);
                    added = true;
                });
                if (added) rebuildTripsFromCache(false);
            }).catch(() => {});
        } catch (e) {}
    }

    activeDb.collection('trips').onSnapshot(snap => {
        if (snap?.metadata?.fromCache && snap.empty && tripsDocCache.size > 0) return;
        if (!tripsInitialized || typeof snap.docChanges !== 'function') {
            tripsDocCache.clear();
            snap.forEach(doc => {
                const t = doc.data();
                t.id = doc.id;
                tripsDocCache.set(doc.id, t);
            });
            tripsInitialized = true;
        } else {
            snap.docChanges().forEach(change => {
                if (change.type === 'removed') {
                    tripsDocCache.delete(change.doc.id);
                } else {
                    const t = change.doc.data();
                    t.id = change.doc.id;
                    tripsDocCache.set(change.doc.id, t);
                }
            });
        }

        rebuildTripsFromCache(true);

    }, err => {
        console.error("Firestore trips snapshot error:", err);
    });
}
initTripsSnapshot();


let isUpdatingStats = false;

function updateGlobalStats(options = {}) {
    if (isUpdatingStats) return;
    isUpdatingStats = true;

    try {
        if (Array.isArray(window.allCurrentTrips) && window.allCurrentTrips.length > allCurrentTrips.length) {
            allCurrentTrips = window.allCurrentTrips;
        }

        let activeTrips = 0;
        let doneToday = 0;
        let delayedCount = 0;
        let inTransitCouriers = 0;
        let totalCompletedTrips = 0;
        let onTimeTrips = 0;
        let grandTotalKM = 0;

        let totalStops = 0;
        let deliveredStops = 0;
        let inTransitStops = 0;
        let pendingStops = 0;
        let returnedStops = 0;

        const couriersWithActiveTrip = new Set();

        const selectedCarrier = document.getElementById('recent-carrier-filter')?.value || "all";
        const selectedTaskType = document.getElementById('recent-task-type-filter')?.value || "all";
        const startDateVal = document.getElementById('recent-start-date')?.value;
        const endDateVal = document.getElementById('recent-end-date')?.value;

        const now = new Date();
        const todayDayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const todayEndMs = todayDayMs + (24 * 60 * 60 * 1000) - 1;

        let filterStartMs = todayDayMs;
        let filterEndMs = todayEndMs;

        if (startDateVal) {
            const parsed = parseDateBoundary(startDateVal, false);
            if (parsed !== null) filterStartMs = parsed;
        }
        if (endDateVal) {
            const parsed = parseDateBoundary(endDateVal, true);
            if (parsed !== null) filterEndMs = parsed;
        }

        if (!startDateVal && !endDateVal) {
            const selectedDateMode = document.getElementById('recent-date-filter')?.value || "today";
            if (selectedDateMode === "today" || !selectedDateMode) {
                filterStartMs = todayDayMs;
                filterEndMs = todayEndMs;
            } else if (selectedDateMode === "3days") {
                filterStartMs = todayDayMs - (2 * 24 * 60 * 60 * 1000);
                filterEndMs = todayEndMs;
            } else if (selectedDateMode === "7days") {
                filterStartMs = todayDayMs - (6 * 24 * 60 * 60 * 1000);
                filterEndMs = todayEndMs;
            } else if (selectedDateMode === "month") {
                filterStartMs = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
                filterEndMs = todayEndMs;
            } else if (selectedDateMode === "all") {
                filterStartMs = 0;
                filterEndMs = Infinity;
            }
        }

        const filteredTrips = getScopedTrips(allCurrentTrips).filter(t => {
            if (!t || t.status === 'pool') return false;
            if (typeof isTripInActiveBranch === 'function' && !isTripInActiveBranch(t)) {
                return false;
            }

            const courierIdStr = t.courierId || '';
            const cName = getCourierDisplayName ? getCourierDisplayName(courierIdStr) : courierIdStr;

            if (selectedCarrier !== "all") {
                const courierInfo = normalizeCourierIdentity(courierIdStr, cName);
                const filterInfo = normalizeCourierIdentity(selectedCarrier, "");
                if (courierIdStr !== selectedCarrier &&
                    cName.toLowerCase() !== selectedCarrier.toLowerCase() &&
                    courierInfo.canonicalId !== filterInfo.canonicalId) {
                    return false;
                }
            }

            if (selectedTaskType !== "all" && window.PasarMingguScope && typeof window.PasarMingguScope.matchesTaskTypeFilter === 'function') {
                if (!window.PasarMingguScope.matchesTaskTypeFilter(t, selectedTaskType)) return false;
            }

            if (filterStartMs > 0 && !isTripInDateRange(t, filterStartMs, filterEndMs)) {
                return false;
            }

            return true;
        });

        let activeShipmentsCount = 0;

        filteredTrips.forEach(t => {
            const isTodayTrip = isTripInDateRange(t, todayDayMs, todayEndMs);

            if(t.status !== 'completed') {
                couriersWithActiveTrip.add(t.courierId);

                if (isTodayTrip && t.status === 'in_progress') {
                    const lastUpdate = t.destinations ? t.destinations.filter(d => d.status === 'done' || d.status === 'arrived').reduce((max, d) => {
                        const time = (d.completedTime || d.arrivalTime)?.seconds * 1000 || 0;
                        return time > max ? time : max;
                    }, (t.date?.seconds || 0) * 1000) : 0;

                    if(lastUpdate > 0 && Date.now() - lastUpdate > 30 * 60 * 1000) {
                        delayedCount++;
                    }
                }
            } else {
                totalCompletedTrips++;
                doneToday++;
                onTimeTrips++;
            }

            if(t.destinations && t.destinations.length > 0) {
                t.destinations.forEach((d, i) => {
                    const hasPodPhoto = !!(d.proofPhotoUrl || d.proofPhotoSj || (d.proofPhotoItems && d.proofPhotoItems.length > 0));
                    const isDone = (d.status === 'done' || d.status === 'completed' || d.status === 'delivered' || hasPodPhoto || t.status === 'completed');
                    if (filterStartMs > 0) {
                        const parseFn = typeof parseCompletionTimestamp === 'function' ? parseCompletionTimestamp : (v => v ? (typeof v === 'number' ? v : (v.seconds ? v.seconds * 1000 : new Date(v).getTime() || 0)) : 0);
                        const completedMs = parseFn(d.completedTime) || parseFn(d.completedAt);
                        if (isDone && completedMs > 0 && (completedMs < filterStartMs || completedMs > filterEndMs)) {
                            return;
                        }
                    }

                    totalStops++;
                    const isAccPending = (d.status === 'pending' && d.pendingReason && d.pendingReason.length > 0) || d.status === 'returned' || d.status === 'failed';
                    if (isDone) {
                        deliveredStops++;
                    } else if (isAccPending) {
                        returnedStops++;
                    } else {
                        inTransitStops++;
                        activeShipmentsCount++;
                    }
                });
                grandTotalKM += calculateAccurateTripKM(t);
            } else if (t.status !== 'completed') {
                activeShipmentsCount++;
                totalStops++;
                inTransitStops++;
            } else {
                totalStops++;
                deliveredStops++;
            }
        });

        for (const id in currentOnlineCouriers) {
            if (couriersWithActiveTrip.has(id)) {
                inTransitCouriers++;
            }
        }

        let totalStopsToday = 0;
        let deliveredStopsToday = 0;
        let returnedStopsToday = 0;
        let grandTotalKMToday = 0;

        filteredTrips.forEach(t => {
            if (isTripInDateRange(t, todayDayMs, todayEndMs)) {
                if (t.destinations && t.destinations.length > 0) {
                    t.destinations.forEach((d, i) => {
                        const hasPodPhoto = !!(d.proofPhotoUrl || d.proofPhotoSj || (d.proofPhotoItems && d.proofPhotoItems.length > 0));
                        const isDone = (d.status === 'done' || d.status === 'completed' || d.status === 'delivered' || hasPodPhoto || t.status === 'completed');

                        totalStopsToday++;
                        const isAccPending = (d.status === 'pending' && d.pendingReason && d.pendingReason.length > 0) || d.status === 'returned' || d.status === 'failed';
                        if (isDone) {
                            deliveredStopsToday++;
                        } else if (isAccPending) {
                            returnedStopsToday++;
                        }
                    });
                    grandTotalKMToday += calculateAccurateTripKM(t);
                } else {
                    totalStopsToday += 1;
                    if (t.status === 'completed') {
                        deliveredStopsToday += 1;
                    }
                }
            }
        });

        const displayDelivered = filterStartMs > 0 ? deliveredStops : deliveredStopsToday;
        const displayReturned = filterStartMs > 0 ? returnedStops : returnedStopsToday;
        const displayTotal = filterStartMs > 0 ? totalStops : totalStopsToday;
        const displayKM = filterStartMs > 0 ? grandTotalKM : grandTotalKMToday;
        const displayOnProgress = Math.max(0, displayTotal - displayDelivered - displayReturned);

        if(document.getElementById('stat-completed')) {
            document.getElementById('stat-completed').innerText = displayDelivered;
        }
        if(document.getElementById('stat-active-tasks')) {
            document.getElementById('stat-active-tasks').innerText = activeShipmentsCount;
        }
        if(document.getElementById('stat-active')) {
            document.getElementById('stat-active').innerText = displayTotal;
        }
        if(document.getElementById('stat-done')) document.getElementById('stat-done').innerText = totalStopsToday;
        if(document.getElementById('stat-delayed')) document.getElementById('stat-delayed').innerText = displayReturned;
        if(document.getElementById('stat-transit-count')) document.getElementById('stat-transit-count').innerText = inTransitStops;
        if(document.getElementById('stat-total-km')) document.getElementById('stat-total-km').innerText = displayKM.toFixed(1) + " km";

        const safeTotal = displayTotal > 0 ? displayTotal : 1;
        const pctDelivered = displayTotal > 0 ? Math.round((displayDelivered / safeTotal) * 100) : 0;
        const pctOnProgress = displayTotal > 0 ? Math.round((displayOnProgress / safeTotal) * 100) : 0;
        const pctReturned = displayTotal > 0 ? Math.round((displayReturned / safeTotal) * 100) : 0;

        if(document.getElementById('pct-delivered')) document.getElementById('pct-delivered').innerText = pctDelivered + "%";
        if(document.getElementById('pbar-delivered')) document.getElementById('pbar-delivered').style.width = pctDelivered + "%";

        if(document.getElementById('pct-pending')) document.getElementById('pct-pending').innerText = pctOnProgress + "%";
        if(document.getElementById('pbar-pending')) document.getElementById('pbar-pending').style.width = pctOnProgress + "%";

        if(document.getElementById('pct-returned')) document.getElementById('pct-returned').innerText = pctReturned + "%";
        if(document.getElementById('pbar-returned')) document.getElementById('pbar-returned').style.width = pctReturned + "%";

        const deliveryRate = displayTotal > 0 ? Math.round((displayDelivered / displayTotal) * 100) : 0;
        if(document.getElementById('stat-ontime')) document.getElementById('stat-ontime').innerText = deliveryRate + "%";

        window.VolumeComparison?.applyStatCards?.();
        if (!options.telemetryOnly) {
            refreshAllMonitorData();
            updateDynamicAlerts();
        } else if (typeof updateMapMarkers === 'function') {
            updateMapMarkers(activeFilter);
        }
        updateHeaderDate();
    } finally {
        isUpdatingStats = false;
    }
}

let refreshMonitorTimeout = null;
let refreshMonitorPendingFull = false;
function refreshAllMonitorData(options = {}) {
    if (!options || !options.telemetryOnly) refreshMonitorPendingFull = true;
    if (refreshMonitorTimeout) return;
    refreshMonitorTimeout = setTimeout(() => {
        refreshMonitorTimeout = null;
        const doFull = refreshMonitorPendingFull;
        refreshMonitorPendingFull = false;
        if (document.hidden) return;
        const view = document.querySelector('.view-section.active')?.id || 'view-dashboard';
        if (view === 'view-monitor') {
            if (doFull) {
                renderMonitorUI(activeFilter);
                updateMonitorSuggestions();
            }
            if (typeof updateMapMarkers === 'function') updateMapMarkers(activeFilter);
        }
        if (doFull && view === 'view-fleet' && typeof renderKPIView === 'function') renderKPIView();
        if (doFull && view === 'view-dashboard' && typeof VolumeComparison !== 'undefined' && typeof VolumeComparison.render === 'function') VolumeComparison.render();
    }, 100);
}

function addClientAtSameAddress(index) {
    const source = tripQueue[index];
    if (!source) return;
    const name = prompt('Nama klien lain untuk alamat ini:');
    if (!name || !name.trim()) return;
    tripQueue.push({...source, name: name.trim(), clientId: '', deliveryId: DeliveryIdentity.newId()});
    renderQueue();
}
window.addClientAtSameAddress = addClientAtSameAddress;

function renderQueue() {
    const queueEl = document.getElementById('dispatch-queue');
    const badgeEl = document.getElementById('queue-count-badge');

    if (badgeEl) {
        badgeEl.innerText = `${tripQueue.length} Total Destinasi`;
    }

    if (queueEl) {
        if (tripQueue.length === 0) {
            queueEl.innerHTML = '<div class="text-center py-4 text-muted extra-small"><i class="bi bi-box-arrow-in-down me-1"></i> Belum ada titik pengantaran yang ditambahkan ke rute.</div>';
        } else {
            queueEl.innerHTML = tripQueue.map((d, i) => `
                <div class="d-flex align-items-center justify-content-between p-2 bg-light border rounded-3 shadow-2fs mb-1">
                    <div class="d-flex align-items-center gap-2 overflow-hidden flex-grow-1">
                        <span class="badge bg-primary text-white fw-bold rounded-circle flex-shrink-0" style="width:24px; height:24px; display:flex; align-items:center; justify-content:center; font-size:0.75rem;">${i+1}</span>
                        <div class="overflow-hidden">
                            <div class="fw-bold text-dark text-truncate" style="font-size: 0.8rem;">${escapeCourierText(d.name)}</div>
                            ${d.address ? `<div class="text-muted extra-small text-truncate">${escapeCourierText(d.address)}</div>` : ''}
                        </div>
                    </div>
                    <button class="btn btn-sm btn-link text-primary p-1 ms-2 flex-shrink-0" onclick="addClientAtSameAddress(${i})" title="Tambah klien lain di alamat ini" aria-label="Tambah klien lain di alamat ini">
                        <i class="bi bi-person-plus fs-6" aria-hidden="true"></i>
                    </button>
                    <button class="btn btn-sm btn-link text-danger p-1 ms-2 flex-shrink-0" onclick="tripQueue.splice(${i},1);renderQueue()" title="Hapus dari Rute">
                        <i class="bi bi-x-circle fs-6"></i>
                    </button>
                </div>
            `).join('');
        }
    }

    if (typeof draftMarkersLayer !== 'undefined' && draftMarkersLayer && typeof L !== 'undefined') {
        draftMarkersLayer.clearLayers();
        tripQueue.forEach((d, i) => {
            const icon = L.divIcon({ className:'custom-div-icon', html:`<div class='marker-pin' style='background:#F59E0B'></div><div class='marker-num'>${i+1}</div>`, iconSize:[30,42], iconAnchor:[15,42] });
            L.marker([d.lat, d.lng], {icon}).addTo(draftMarkersLayer);
        });
    }
}

function formatProofPhotoTimestamp(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
    const parts = new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(safeDate);
    const getPart = (type) => {
        const found = parts.find(p => p.type === type);
        return found ? found.value : '';
    };
    const day = getPart('day');
    const month = getPart('month');
    const year = getPart('year');
    const rawHour = getPart('hour');
    const hour = rawHour === '24' ? '00' : rawHour;
    const minute = getPart('minute');
    const second = getPart('second');
    return `${day} ${month} ${year} • ${hour}:${minute}:${second} WIB`;
}

function formatProofPhotoCoords(lat, lng) {
    const latNum = parseFloat(lat);
    const lngNum = parseFloat(lng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum) || (latNum === 0 && lngNum === 0)) {
        return '';
    }
    return `Lat: ${latNum.toFixed(6)}, Lng: ${lngNum.toFixed(6)}`;
}

function drawProofPhotoTimestamp(ctx, width, height, date = new Date(), meta = {}) {
    if (!ctx || !(width > 0) || !(height > 0)) return;
    const lines = [];
    const customerName = String(meta?.customerName || '').replace(/\s+/g, ' ').trim();
    if (customerName) {
        lines.push({ text: customerName.length > 48 ? customerName.slice(0, 47) + '…' : customerName, color: '#ffffff', weight: '700' });
    }
    lines.push({ text: formatProofPhotoTimestamp(date), color: '#f8fafc', weight: '600' });
    const coordsLabel = formatProofPhotoCoords(meta?.latitude, meta?.longitude);
    if (coordsLabel) {
        lines.push({ text: coordsLabel, color: '#e2e8f0', weight: '600' });
    }

    const margin = Math.max(10, Math.round(Math.min(width, height) * 0.02));
    let fontSize = Math.max(13, Math.min(24, Math.round(width * 0.025)));
    const fontFamily = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

    ctx.save();
    const measureMaxWidth = (size) => {
        let maxW = 0;
        for (const line of lines) {
            ctx.font = `${line.weight} ${size}px ${fontFamily}`;
            maxW = Math.max(maxW, ctx.measureText(line.text).width);
        }
        return maxW;
    };

    let padX = Math.max(10, Math.round(fontSize * 0.55));
    let maxTextWidth = measureMaxWidth(fontSize);
    const maxPillWidth = Math.max(40, width - margin * 2);
    if (maxTextWidth + padX * 2 > maxPillWidth && maxTextWidth > 0) {
        const scale = (maxPillWidth - padX * 2) / maxTextWidth;
        fontSize = Math.max(9, Math.floor(fontSize * scale));
        padX = Math.max(8, Math.round(fontSize * 0.55));
        maxTextWidth = measureMaxWidth(fontSize);
    }

    const padY = Math.max(6, Math.round(fontSize * 0.35));
    const lineHeight = Math.round(fontSize * 1.28);
    const pillW = Math.min(maxPillWidth, Math.ceil(maxTextWidth + padX * 2));
    const pillH = Math.ceil(lines.length * lineHeight + padY * 2);
    const x = Math.max(margin, width - margin - pillW);
    const y = Math.max(margin, height - margin - pillH);
    const radius = Math.min(8, Math.floor(pillH / 2));

    ctx.fillStyle = 'rgba(15, 23, 42, 0.76)';
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + pillW - radius, y);
    ctx.quadraticCurveTo(x + pillW, y, x + pillW, y + radius);
    ctx.lineTo(x + pillW, y + pillH - radius);
    ctx.quadraticCurveTo(x + pillW, y + pillH, x + pillW - radius, y + pillH);
    ctx.lineTo(x + radius, y + pillH);
    ctx.quadraticCurveTo(x, y + pillH, x, y + pillH - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 2;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1;
    lines.forEach((line, idx) => {
        ctx.font = `${line.weight} ${fontSize}px ${fontFamily}`;
        ctx.fillStyle = line.color;
        ctx.fillText(line.text, x + padX, y + padY + lineHeight * idx + lineHeight / 2);
    });
    ctx.restore();
}

async function compressImageFile(file, maxDimension = 900, quality = 0.65, options = {}) {
    return new Promise((resolve) => {
        if (!file || !file.type || !file.type.startsWith('image/')) {
            return resolve(file);
        }
        const shouldStamp = Boolean(options && options.addTimestamp && !file.__isTimestamped);
        if (!shouldStamp && (file.__isCompressed || file.size < 90 * 1024)) {
            return resolve(file);
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                let width = img.width;
                let height = img.height;

                if (width > maxDimension || height > maxDimension) {
                    if (width > height) {
                        height = Math.round((height * maxDimension) / width);
                        width = maxDimension;
                    } else {
                        width = Math.round((width * maxDimension) / height);
                        height = maxDimension;
                    }
                }

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, 0, 0, width, height);
                if (shouldStamp) {
                    drawProofPhotoTimestamp(ctx, width, height, options.timestamp, options);
                }

                canvas.toBlob(
                    (blob) => {
                        if (blob) {
                            const compressedFile = new File([blob], (file.name || 'proof.jpg').replace(/\.[^/.]+$/, ".jpg"), {
                                type: 'image/jpeg',
                                lastModified: Date.now()
                            });
                            compressedFile.__isCompressed = true;
                            if (shouldStamp) compressedFile.__isTimestamped = true;
                            console.log(`[JS Compress] Compressed ${file.size} -> ${compressedFile.size} bytes`);
                            resolve(compressedFile);
                        } else {
                            resolve(file);
                        }
                    },
                    'image/jpeg',
                    quality
                );
            };
            img.onerror = () => resolve(file);
            img.src = e.target.result;
        };
        reader.onerror = () => resolve(file);
        reader.readAsDataURL(file);
    });
}

const DEFAULT_GDRIVE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwvx6J8im78IZ9hpMHSgDCrNp6UblxDs49uFyu-AokUSdfwT3tVWiJfGHh0nafTupw_/exec";

function getGdriveScriptUrl() {
    return localStorage.getItem('gdrive_script_url') || DEFAULT_GDRIVE_SCRIPT_URL;
}
window.getGdriveScriptUrl = getGdriveScriptUrl;

async function uploadToGoogleDrive(file, timeoutMs = 5000) {
    const scriptUrl = getGdriveScriptUrl();
    if (!scriptUrl) throw new Error("Google Drive Script URL not configured");

    const base64Data = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const res = e.target.result;
            const base64 = res.split(',')[1] || res;
            resolve(base64);
        };
        reader.readAsDataURL(file);
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const response = await fetch(scriptUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'text/plain;charset=utf-8'
            },
            body: JSON.stringify({
                filename: file.name || 'proof.jpg',
                contentType: file.type || 'image/jpeg',
                base64Data: base64Data
            }),
            signal: controller.signal
        });
        clearTimeout(timeoutId);
        const result = await response.json();
        if (result && result.status === 'success' && result.url) {
            return result.url;
        }
        throw new Error(result.message || 'Google Drive upload failed');
    } catch(err) {
        clearTimeout(timeoutId);
        throw err;
    }
}

async function uploadFileToCloudinaryOrFirebase(file) {
    if (!file) return "";
    const targetFile = (!file.__isCompressed && file.type && file.type.startsWith('image/'))
        ? await compressImageFile(file, 900, 0.65)
        : file;

    // 1. Primary: Google Drive 5TB Storage (dengan timeout 5 detik agar cepat fallback jika Apps Script lambat)
    const scriptUrl = getGdriveScriptUrl();
    if (scriptUrl) {
        try {
            const gdriveUrl = await uploadToGoogleDrive(targetFile, 5000);
            if (gdriveUrl) return gdriveUrl;
        } catch (e) {
            console.warn("Google Drive upload timeout/warning, beralih instan ke Firebase Storage:", e);
        }
    }

    // 2. Secondary: Firebase Storage (Sangat cepat ~200ms)
    try {
        const activeStorage = (typeof firebase !== 'undefined' && firebase.storage) ? firebase.storage() : null;
        if (activeStorage) {
            const ext = targetFile.type?.includes('png') ? 'png' : 'jpg';
            const ref = activeStorage.ref().child(`proofs/${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`);
            const snapshot = await ref.put(targetFile);
            const downloadUrl = await snapshot.ref.getDownloadURL();
            if (downloadUrl) return downloadUrl;
        }
    } catch(e) {
        console.warn("Firebase Storage fallback warning:", e);
    }

    // 3. Fallback: Data URL
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (evt) => resolve(evt.target.result || "");
        reader.onerror = () => resolve("");
        reader.readAsDataURL(targetFile);
    });
}

function getBulkSjUrls(tripData) {
    if (!tripData) return [];
    if (Array.isArray(tripData.adminBulkSjUrls) && tripData.adminBulkSjUrls.length > 0) {
        return tripData.adminBulkSjUrls.filter(u => u && typeof u === 'string' && u.trim().length > 0);
    }
    if (tripData.adminBulkSjUrl && typeof tripData.adminBulkSjUrl === 'string' && tripData.adminBulkSjUrl.trim().length > 0) {
        return tripData.adminBulkSjUrl.split(',').map(u => u.trim()).filter(u => u.length > 0);
    }
    return [];
}
window.getBulkSjUrls = getBulkSjUrls;

function openDispatchConfirmModal() {
    if (!tripQueue || tripQueue.length === 0) {
        return alert("TAMBAHKAN ALAMAT TUJUAN TERLEBIH DAHULU!\nSilakan tulis / cari nama toko atau alamat di langkah 2 (Add Destinations).");
    }
    const cidEl = document.getElementById('sel-courier');
    const cid = cidEl ? cidEl.value : "";
    const cName = cid ? ((typeof getCourierDisplayName === 'function' ? getCourierDisplayName(cid) : '') || (registeredUsers[cid] || 'Kurir')) : 'Pool (Belum Ditentukan)';
    const vType = cid ? getCourierVehicleType(cid, (registeredUsers[cid] || '')) : ((document.querySelector('input[name="dispatch-vehicle-type"]:checked')?.value) || "motor");
    const vPlate = (vType === 'mobil') ? (document.getElementById('dispatch-fleet-vehicle-select')?.value || 'Armada Mobil Standar') : 'Kurir Motor';

    const courierTextEl = document.getElementById('dispatch-modal-courier-name');
    if (courierTextEl) courierTextEl.textContent = cName;

    const countEl = document.getElementById('dispatch-modal-dest-count');
    if (countEl) countEl.textContent = `${tripQueue.length} Destinasi`;

    const fleetEl = document.getElementById('dispatch-modal-fleet');
    if (fleetEl) fleetEl.textContent = vPlate;

    const modalEl = document.getElementById('dispatchConfirmModal');
    if (modalEl && window.bootstrap?.Modal) {
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        modal.show();
    } else {
        submitTrip();
    }
}
window.openDispatchConfirmModal = openDispatchConfirmModal;

async function confirmAndExecuteDispatch() {
    const modalEl = document.getElementById('dispatchConfirmModal');
    if (modalEl && window.bootstrap?.Modal) {
        const modal = bootstrap.Modal.getInstance(modalEl);
        if (modal) modal.hide();
    }
    await submitTrip();
}
window.confirmAndExecuteDispatch = confirmAndExecuteDispatch;

async function submitTrip() {
    const btn = document.getElementById('dispatch-confirm-btn') || document.querySelector('[onclick*="submitTrip"]');
    const cidEl = document.getElementById('sel-courier');
    const cid = cidEl ? cidEl.value : "";

    if (!tripQueue || tripQueue.length === 0) return alert("TAMBAHKAN ALAMAT TUJUAN TERLEBIH DAHULU!\nSilakan centang lokasi dan klik (+ ADD SELECTED TO ROUTE) di langkah 2 (Add Destinations).");

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Mengirim...';
    }

    try {
        const activeDb = getDb();
        if (!activeDb) throw new Error("Firestore Database belum terhubung.");

        let adminBulkSjUrl = "";
        let adminBulkSjUrls = [];
        const sjFileEl = document.getElementById('dispatch-bulk-sj-file');
        if (sjFileEl && sjFileEl.files && sjFileEl.files.length > 0) {
            const bulkFiles = Array.from(sjFileEl.files);
            if (btn) btn.innerText = `UPLOADING ${bulkFiles.length} BULK SJ PHOTO(S)...`;
            const uploadPromises = bulkFiles.map(async (f) => {
                const targetFile = await compressImageFile(f, 900, 0.65);
                return await uploadFileToCloudinaryOrFirebase(targetFile);
            });
            const uploadResults = await Promise.all(uploadPromises);
            adminBulkSjUrls = uploadResults.filter(u => u && typeof u === 'string' && u.trim().length > 0);
            adminBulkSjUrl = adminBulkSjUrls.join(',');
        }

        // Determine region automatically from first destination address
        let tripRegion = "Jakarta Pusat";
        if (tripQueue.length > 0) {
            const firstAddr = (tripQueue[0].address || "").toLowerCase() + " " + (tripQueue[0].name || "").toLowerCase();
            if (firstAddr.includes("pusat") || firstAddr.includes("menteng") || firstAddr.includes("tanah abang") || firstAddr.includes("gondangdia") || firstAddr.includes("senen")) {
                tripRegion = "Jakarta Pusat";
            } else if (firstAddr.includes("timur") || firstAddr.includes("jatinegara") || firstAddr.includes("bassura") || firstAddr.includes("cakung") || firstAddr.includes("duren sawit") || firstAddr.includes("matraman") || firstAddr.includes("pulogadung")) {
                tripRegion = "Jakarta Timur";
            } else if (firstAddr.includes("utara") || firstAddr.includes("priok") || firstAddr.includes("kelapa gading") || firstAddr.includes("pademangan") || firstAddr.includes("ancol")) {
                tripRegion = "Jakarta Utara";
            } else if (firstAddr.includes("selatan") || firstAddr.includes("kebayoran") || firstAddr.includes("cilandak") || firstAddr.includes("pasarminggu") || firstAddr.includes("mampang") || firstAddr.includes("tebet")) {
                tripRegion = "Jakarta Selatan";
            } else if (firstAddr.includes("barat") || firstAddr.includes("jeruk") || firstAddr.includes("cengkareng") || firstAddr.includes("kalideres") || firstAddr.includes("grogol")) {
                tripRegion = "Jakarta Barat";
            } else if (firstAddr.includes("depok") || firstAddr.includes("beji") || firstAddr.includes("cimanggis") || firstAddr.includes("sawangan")) {
                tripRegion = "Depok";
            } else if (firstAddr.includes("bogor") || firstAddr.includes("cibinong") || firstAddr.includes("sentul") || firstAddr.includes("ciawi")) {
                tripRegion = "Bogor";
            } else if (firstAddr.includes("bekasi") || firstAddr.includes("tambun") || firstAddr.includes("cikarang") || firstAddr.includes("galaxy")) {
                tripRegion = "Bekasi";
            } else if (firstAddr.includes("tangerang") || firstAddr.includes("ciputat") || firstAddr.includes("rempoa") || firstAddr.includes("bsd") || firstAddr.includes("serpong")) {
                tripRegion = "Tangerang";
            } else if (firstAddr.includes("karawang") || firstAddr.includes("cikampek")) {
                tripRegion = "Karawang";
            } else if (firstAddr.includes("serang") || firstAddr.includes("banten") || firstAddr.includes("cilegon")) {
                tripRegion = "Serang";
            }
        }

        const id = "TRIP_" + Date.now();
        const statusToUse = cid ? "in_progress" : "pool";
        const vehicleType = cid ? getCourierVehicleType(cid, (registeredUsers[cid] || '')) : ((document.querySelector('input[name="dispatch-vehicle-type"]:checked')?.value) || "motor");

        let assignedVehiclePlate = '';
        let assignedVehicleName = '';
        if (vehicleType === 'mobil') {
            assignedVehiclePlate = document.getElementById('dispatch-fleet-vehicle-select')?.value || '';
            const vObj = COMPANY_FLEET_VEHICLES.find(v => v.plate === assignedVehiclePlate);
            assignedVehicleName = vObj ? vObj.name : (assignedVehiclePlate ? `Mobil ${assignedVehiclePlate}` : '');
        }

        const cName = cid ? ((typeof getCourierDisplayName === 'function' ? getCourierDisplayName(cid) : '') || (registeredUsers[cid] || '')) : '';
        const isCikokolSession = typeof isCikokolAdmin === 'function' && isCikokolAdmin();
        const selectedTaskType = isCikokolSession ? 'barang' : getSelectedDispatchTaskType();
        const fakturNoteEl = document.getElementById('dispatch-faktur-note');
        const fakturNoteVal = (!isCikokolSession && selectedTaskType === 'tukar_faktur' && fakturNoteEl) ? String(fakturNoteEl.value || '').trim() : '';
        const dispatchCourierObj = (typeof registeredUsersObjects !== 'undefined' && registeredUsersObjects && cid) ? registeredUsersObjects[cid] : MASTER_COURIERS.find(c => c.defaultUid === cid);
        const isEmergencyCross = cid && window.PasarMingguScope && typeof window.PasarMingguScope.isCrossAssignment === 'function'
            ? window.PasarMingguScope.isCrossAssignment(dispatchCourierObj || {}, selectedTaskType)
            : false;
        const activeBranchForTrip = getActiveBranchId();
        const resolvedTripBranch = (!activeBranchForTrip || activeBranchForTrip === 'all') ? 'pusat' : activeBranchForTrip;

        await activeDb.collection('trips').doc(id).set({
            tripId: id,
            courierId: cid,
            courierName: cName,
            carrier: cName,
            driver: cName,
            vehicleType: vehicleType,
            vehiclePlate: assignedVehiclePlate,
            vehicleName: assignedVehicleName,
            taskType: selectedTaskType,
            fakturNote: fakturNoteVal,
            isEmergencyCrossAssignment: isEmergencyCross,
            status: statusToUse,
            region: tripRegion,
            date: firebase.firestore.Timestamp.now(),
            acceptedTime: firebase.firestore.Timestamp.now(),
            adminBulkSjUrl: adminBulkSjUrl,
            adminBulkSjUrls: adminBulkSjUrls,
            branchId: resolvedTripBranch,
            destinations: tripQueue.map((d, i) => ({
                deliveryId: d.deliveryId || DeliveryIdentity.newId(),
                stopIndex: i + 1,
                locationName: d.name || d.locationName || "Tujuan",
                adminSJ: d.adminSJ || "", customer: d.customer || "",
                clientId: d.clientId || "",
                storeId: d.storeId || "",
                address: d.address || "",
                latitude: parseFloat(d.lat !== undefined ? d.lat : (d.latitude || -6.2088)),
                longitude: parseFloat(d.lng !== undefined ? d.lng : (d.longitude || 106.8456)),
                status: "pending",
                taskType: selectedTaskType,
                fakturNote: fakturNoteVal,
                proofPhotoUrl: "",
                proofPhotoSj: "",
                proofPhotoItems: [],
                vehiclePlate: assignedVehiclePlate,
                vehicleName: assignedVehicleName
            }))
        });

        syncDestinationsToMasterClients(tripQueue);

        if (cid) {
            showToast("BERHASIL DITUGASKAN! Pengiriman telah dikirim ke kurir.");
        } else {
            showToast("BERHASIL DISIMPAN KE SJ POOL! Pengiriman masuk ke penampungan wilayah.");
        }

        tripQueue = [];
        renderQueue();
        if (cidEl) cidEl.value = "";
        if (sjFileEl) sjFileEl.value = "";
        if (fakturNoteEl) fakturNoteEl.value = "";
        const radBarang = document.getElementById('task-type-barang');
        if (radBarang) radBarang.checked = true;
        if (typeof onDispatchTaskTypeChange === 'function') onDispatchTaskTypeChange();
        const fSel = document.getElementById('dispatch-fleet-vehicle-select');
        if (fSel) fSel.value = "";
        const fCont = document.getElementById('dispatch-fleet-vehicle-container');
        if (fCont) fCont.style.display = "none";
    } catch (e) {
        console.error("Submit Trip Error:", e);
        alert("Gagal menugaskan pengiriman: " + e.message);
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="bi bi-send-fill" style="font-size: 12px;"></i><span>Confirm & Dispatch</span>';
        }
    }
}

async function syncDestinationsToMasterClients(destinations) {
    const activeDb = getDb();
    if (!destinations || destinations.length === 0 || !activeDb) return;

    try {
        for (const d of destinations) {
            const name = d.locationName || d.name || "";
            const address = d.address || "";
            const lat = parseFloat(d.latitude !== undefined ? d.latitude : (d.lat !== undefined ? d.lat : 0));
            const lng = parseFloat(d.longitude !== undefined ? d.longitude : (d.lng !== undefined ? d.lng : 0));

            if (!name || !lat || !lng) continue;

            let region = "Auto-detected";
            const addrLower = address.toLowerCase();
            if (addrLower.includes("jakarta barat")) region = "Jakarta Barat";
            else if (addrLower.includes("jakarta pusat")) region = "Jakarta Pusat";
            else if (addrLower.includes("jakarta selatan")) region = "Jakarta Selatan";
            else if (addrLower.includes("jakarta timur")) region = "Jakarta Timur";
            else if (addrLower.includes("jakarta utara")) region = "Jakarta Utara";
            else if (addrLower.includes("serang")) region = "Serang";
            else if (addrLower.includes("cilegon")) region = "Cilegon";
            else if (addrLower.includes("pandeglang")) region = "Banten";
            else if (addrLower.includes("lebak")) region = "Banten";
            else if (addrLower.includes("banten")) region = "Banten";
            else if (addrLower.includes("bogor")) region = "Bogor";
            else if (addrLower.includes("cikarang")) region = "Cikarang";
            else if (addrLower.includes("tangerang")) region = "Tangerang";
            else if (addrLower.includes("bekasi")) region = "Bekasi";
            else if (addrLower.includes("karawang")) region = "Karawang";

            const clientDocId = "CLIENT_" + name.replace(/[^a-zA-Z0-9]/g, "_").toUpperCase();

            await activeDb.collection('clients').doc(clientDocId).set({
                name: name,
                address: address,
                latitude: lat,
                longitude: lng,
                region: region,
                updatedAt: firebase.firestore.Timestamp.now()
            }, { merge: true });
        }
    } catch (e) {
        console.error("Error auto-syncing clients to Master DB:", e);
    }
}

async function deleteTrip(tripId) {
    if (!confirm("Hapus tugas pengiriman ini dari sistem?")) return;
    try {
        const activeDb = getDb();
        if (!activeDb) return;
        await deleteTripWithImportKey(activeDb, tripId);
        showToast("Tugas berhasil dihapus.");
        if (document.getElementById('view-reports')?.classList.contains('active')) loadFullHistory();
    } catch(e) {
        alert("Gagal menghapus tugas: " + e.message);
    }
}

function filterRecentTable() {
    renderRecentShipments();
}

function updateMonitorSuggestions() {
    const dl = document.getElementById('monitor-datalist');
    if(!dl) return;
    const items = new Set();

    for (const id in registeredUsers) {
        if (!isCourierUser(id)) continue;
        if (typeof isCourierInActiveBranch === 'function' && !isCourierInActiveBranch(id)) continue;
        const name = registeredUsers[id];
        const hasTrip = allCurrentTrips.some(t => t.courierId === id);
        if (hasTrip || currentOnlineCouriers[id]) {
            items.add(name);
        }
    }

    allCurrentTrips.forEach(t => {
        if (typeof isTripInActiveBranch === 'function' && !isTripInActiveBranch(t)) return;
        items.add(t.id);
        if (t.destinations) {
            t.destinations.forEach(d => items.add(d.locationName));
        }
    });

    dl.innerHTML = Array.from(items).map(i => `<option value="${escapeClientHtml(i)}">`).join('');
}

window.monitorCategoryTab = window.monitorCategoryTab || 'all';

window.setMonitorCategoryTab = function(tab) {
    window.monitorCategoryTab = tab;
    renderMonitorUI();
};

function getPersonilCategory(cId, cName) {
    const normalized = typeof normalizeCourierIdentity === 'function'
        ? normalizeCourierIdentity(cId, cName)
        : null;
    if (normalized && (normalized.isMaster || normalized.role === 'driver' || normalized.vehicleType === 'mobil')) {
        return (normalized.role === 'driver' || normalized.vehicleType === 'mobil') ? 'driver' : 'kurir';
    }

    const checkStr = (String(cName || '') + ' ' + String(cId || '')).toLowerCase();
    const matchesToken = tok => {
        if (tok.length <= 4) {
            const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            return new RegExp('(?:^|[^a-z0-9])' + escaped + '(?:$|[^a-z0-9]|motor|driver|@)', 'i').test(checkStr);
        }
        return checkStr.includes(tok);
    };
    const driverTokens = ['rizki', 'soleh', 'romi', 'firdaus', 'alan', 'yakub', 'iwan', 'agung', 'husen', 'juhu', 'yusuf', 'heri', 'herialviano', 'arihermansyah', 'ari_hermansyah'];
    const kurirTokens = ['ahmad', 'beto', 'eri', 'irfan', 'baihaqi', 'baikaqi', 'bayhaqi', 'haris', 'umar', 'noval', 'jay', 'ferdi', 'jagat', 'jagad', 'pbseventeensc'];

    if (driverTokens.some(matchesToken)) return 'driver';
    if (kurirTokens.some(matchesToken)) return 'kurir';

    return normalized && normalized.vehicleType === 'mobil' ? 'driver' : 'kurir';
}

function monitorDayKey(date = new Date()) {
    return new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit'}).format(date);
}

function isMonitorTripToday(trip, now = new Date()) {
    if (!trip) return false;
    for (const value of [trip.date, trip.dateFolder, trip.assignedAt, trip.assignedTime, trip.acceptedTime]) {
        if (value === null || value === undefined || value === '') continue;
        if (typeof value === 'string') {
            const day = value.trim();
            if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return day === monitorDayKey(now);
            const localDate = day.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
            if (localDate) return `${localDate[3]}-${localDate[2]}-${localDate[1]}` === monitorDayKey(now);
        }
        const date = typeof value.toDate === 'function' ? value.toDate()
            : new Date(value.seconds !== undefined ? value.seconds * 1000
                : value._seconds !== undefined ? value._seconds * 1000 : value);
        if (!Number.isNaN(date.getTime())) return monitorDayKey(date) === monitorDayKey(now);
    }
    return false;
}

// Remove yesterday's cards after midnight even when there are no fresh GPS events.
if (!window._monitorDayRolloverInterval) {
    let lastMonitorDay = monitorDayKey();
    window._monitorDayRolloverInterval = setInterval(() => {
        const day = monitorDayKey();
        if (day !== lastMonitorDay) {
            lastMonitorDay = day;
            refreshAllMonitorData();
        }
    }, 60000);
}

function renderMonitorUI(filter) {
    const mList = document.getElementById('monitor-list');
    if(!mList) return;
    mList.innerHTML = '';

    const search = (typeof filter === 'string' ? filter : (document.getElementById('monitor-search')?.value || "")).toLowerCase().trim();
    const courierGroups = {};
    const refNow = typeof now !== 'undefined' ? now : new Date();
    const todayDayMs = new Date(refNow.getFullYear(), refNow.getMonth(), refNow.getDate()).getTime();
    const todayEndMs = todayDayMs + 86400000 - 1;

    // Only today's deliveries; GPS/status updates must not revive old assignments.
    allCurrentTrips.forEach(t => {
        if (!t || t.status === 'pool' || !isMonitorTripToday(t, refNow)) return;
        if (typeof isTripInActiveBranch === 'function' && !isTripInActiveBranch(t)) return;

        const cId = t.courierId;
        if (!cId) return;
        if (typeof isCourierInActiveBranch === 'function' && !isCourierInActiveBranch(cId)) return;
        const cName = registeredUsers[cId] || (typeof getCourierDisplayName === 'function' ? getCourierDisplayName(cId) : '') || t.driver || t.courierName || '';
        
        // HAPUS / HIDE NON-MASTER / ANONYMOUS "Carrier (...)"
        if (typeof isRecognizedCourier === 'function' && !isRecognizedCourier(cId, cName)) return;

        const norm = (typeof normalizeCourierIdentity === 'function')
            ? normalizeCourierIdentity(cId, cName)
            : { canonicalId: cId.toLowerCase(), displayName: cName };
        const key = norm.canonicalId || cId.toLowerCase();
        const displayName = norm.displayName || cName || key;

        const clients = t.destinations ? t.destinations.map(d => (d.locationName || '').toLowerCase()).join(" ") : "";

        if (displayName.toLowerCase().includes(search) || t.id.toLowerCase().includes(search) || clients.includes(search) || key.includes(search)) {
            let todayTotalStops = 0;
            let todayDoneStops = 0;

            if (t.destinations && t.destinations.length > 0) {
                t.destinations.forEach(d => {
                    const hasProof = (typeof hasRealProofPhoto === 'function') ? hasRealProofPhoto(d) : !!(d.proofPhotoUrl || d.proofPhotoSj || (d.proofPhotoItems && d.proofPhotoItems.length > 0));
                    const isDone = (d.status === 'done' || d.status === 'completed' || hasProof || (t.status === 'completed' && !d.pendingReason));
                    todayTotalStops++;
                    if (isDone) todayDoneStops++;
                });
            } else {
                todayTotalStops = 1;
                if (t.status === 'completed' || t.status === 'done') todayDoneStops = 1;
            }

            if (todayTotalStops > 0) {
                if (!courierGroups[key]) {
                    courierGroups[key] = { id: key, rawId: cId, name: displayName, trips: [], totalStops: 0, doneStops: 0, pendingStops: 0 };
                }
                courierGroups[key].trips.push(t);
                courierGroups[key].totalStops += todayTotalStops;
                courierGroups[key].doneStops += todayDoneStops;
                courierGroups[key].pendingStops += Math.max(0, todayTotalStops - todayDoneStops);
            }
        }
    });

    const courierIds = Object.keys(courierGroups);
    if(courierIds.length === 0) {
        mList.innerHTML = '<div class="col-12 text-center p-4 text-muted extra-small">Tidak ada pengantaran hari ini yang cocok dengan filter.</div>';
        return;
    }

    // Split strictly into 2 categories without mixing roles
    const kurirList = [];
    const driverList = [];

    courierIds.forEach(cId => {
        const c = courierGroups[cId];
        const category = getPersonilCategory(c.id, c.name);
        if (category === 'driver') {
            driverList.push(c);
        } else {
            kurirList.push(c);
        }
    });

    // Calculate online / idle counters
    const kurirOnlineCount = kurirList.filter(c => isCourierOnline(c.rawId || c.id)).length;
    const kurirIdleCount = kurirList.length - kurirOnlineCount;

    const driverOnlineCount = driverList.filter(c => isCourierOnline(c.rawId || c.id)).length;
    const driverIdleCount = driverList.length - driverOnlineCount;

    // Helper to build individual card HTML
    const buildCard = (c, catName) => {
        const cColor = getCourierColor(c.id, c.name);
        const progress = c.totalStops > 0 ? Math.round((c.doneStops / c.totalStops) * 100) : 0;
        const isOnline = isCourierOnline(c.rawId || c.id);
        const photoUrl = (typeof window.getCourierPhoto === 'function') ? window.getCourierPhoto(c.id, c.name) : null;

        const pendingStops = c.trips.reduce((acc, t) => acc + (t.destinations ? t.destinations.filter(d => d.status === 'pending_approval' || (d.status === 'pending' && d.pendingReason)).length : 0), 0);
        const pendingBadgeHtml = pendingStops > 0 ? `<span class="badge rounded-pill bg-danger text-white extra-small py-1 px-2 fw-bold ms-1" style="font-size:0.65rem"><i class="bi bi-exclamation-triangle-fill me-1"></i>${pendingStops} Pending</span>` : '';

        const bulkSjTrip = c.trips.find(t => getBulkSjUrls(t).length > 0);
        const activeTrip = c.trips[0];

        let bulkSjSectionHtml = '';
        if (bulkSjTrip) {
            const sjUrls = getBulkSjUrls(bulkSjTrip);
            bulkSjSectionHtml = `
                <div class="mt-2 p-2 bg-light border rounded-3 text-start">
                    <div class="d-flex justify-content-between align-items-center mb-1.5">
                        <small class="text-muted extra-small fw-bold text-uppercase" style="font-size:0.65rem;"><i class="bi bi-file-earmark-text-fill me-1 text-primary"></i> Foto Bulk SJ (${sjUrls.length})</small>
                        <button type="button" class="wtrack-action-icon is-delete" onclick="deleteBulkSjFromCard('${bulkSjTrip.id}')" title="Hapus Semua Foto Bulk SJ Kurir Ini" aria-label="Hapus Semua Foto Bulk SJ Kurir Ini"><i class="bi bi-trash"></i></button>
                    </div>
                    <div class="d-flex gap-1 mb-1.5">
                        <button class="btn btn-xs btn-bulk-sj-blue w-100 py-1.5 fw-bold" style="border-radius: 6px; font-size:0.725rem;" onclick="openAuditSjModal('${bulkSjTrip.id}')">
                            <i class="bi bi-eye-fill me-1"></i> Lihat ${sjUrls.length} Foto Bulk SJ
                        </button>
                    </div>
                    <div class="d-flex gap-1 align-items-center">
                        <input type="file" id="card-bulk-file-${bulkSjTrip.id}" accept="image/*" class="form-control form-control-sm py-1 px-2 extra-small bg-white" style="border-radius: 6px; font-size: 0.68rem;" multiple>
                        <button class="btn btn-xs btn-bulk-sj-blue fw-bold text-nowrap px-2 py-1" style="font-size: 0.68rem; border-radius: 6px;" onclick="uploadBulkSjFromCard('${bulkSjTrip.id}')">+ Upload</button>
                    </div>
                </div>`;
        } else if (activeTrip) {
            bulkSjSectionHtml = `
                <div class="mt-2 p-2 bg-light border rounded-3 text-start">
                    <small class="text-muted extra-small fw-bold text-uppercase d-block mb-1"><i class="bi bi-camera-fill me-1 text-primary"></i> Upload Foto Bulk SJ (Bisa >1)</small>
                    <div class="d-flex gap-1 align-items-center">
                        <input type="file" id="card-bulk-file-${activeTrip.id}" accept="image/*" class="form-control form-control-sm py-1 px-2 extra-small bg-white" style="border-radius: 6px; font-size: 0.68rem;" multiple>
                        <button class="btn btn-xs btn-bulk-sj-blue fw-bold text-nowrap px-2 py-1" style="font-size: 0.68rem; border-radius: 6px;" onclick="uploadBulkSjFromCard('${activeTrip.id}')">Upload</button>
                    </div>
                </div>`;
        }

        const avatarHtml = photoUrl
            ? `<img src="${photoUrl}" class="rounded-circle shadow-xs" style="width:34px; height:34px; object-fit:cover; border:2px solid ${cColor}; flex-shrink:0;" alt="${c.name}">`
            : `<div style="width:34px; height:34px; border-radius:50%; background:${cColor}; color:#fff; display:flex; align-items:center; justify-content:center; font-weight:bold; font-size:0.85rem; flex-shrink:0;">${(c.name || 'P').charAt(0).toUpperCase()}</div>`;

        return `
            <div class="col-sm-6 col-md-4 col-lg-3 col-xl-3 mb-3">
                <div class="border rounded-3 p-2.5 px-3 bg-white shadow-sm h-100 d-flex flex-column justify-content-between" style="border-top: 4px solid ${cColor} !important">
                    <div>
                        <div class="d-flex justify-content-between align-items-center mb-2">
                            <div class="d-flex align-items-center gap-2">
                                ${avatarHtml}
                                <div>
                                    <div class="fw-bold mb-0 text-dark text-truncate" style="font-size:0.875rem; max-width: 110px;" title="${c.name}">${c.name}</div>
                                    <small class="${isOnline ? 'text-success' : 'text-muted'} fw-semibold" style="font-size:0.65rem">
                                        <i class="bi bi-circle-fill me-1" style="font-size: 5px"></i> ${isOnline ? 'ONLINE' : 'IDLE / OFFLINE'}
                                    </small>
                                </div>
                            </div>
                            <div class="d-flex align-items-center gap-1">
                                <span class="badge rounded-pill bg-light text-dark border extra-small py-1 px-2" style="font-size:0.65rem">${c.trips.length} Tugas</span>
                                ${pendingBadgeHtml}
                                ${c.trips.length > 0 ? `
                                    <button type="button" class="wtrack-action-icon is-switch" onclick="openSwitchAllTripsCourierModal('${c.rawId || c.id}', '${c.name.replace(/'/g, "\\'")}', ${c.trips.length})" title="Switch / Transfer Semua Tugas ke Kurir/Driver Lain" aria-label="Switch Semua Tugas">
                                        <i class="bi bi-arrow-left-right"></i>
                                    </button>
                                    <button type="button" class="wtrack-action-icon is-restore" onclick="reactivateCourierAllTrips('${c.rawId || c.id}', '${c.name.replace(/'/g, "\\'")}')" title="Pulihkan hanya tugas hari ini yang belum selesai" aria-label="Pulihkan Tugas">
                                        <i class="bi bi-arrow-counterclockwise"></i>
                                    </button>
                                    <button type="button" class="wtrack-action-icon is-delete" onclick="deleteCourierActiveTrips('${c.rawId || c.id}', '${c.name.replace(/'/g, "\\'")}')" title="Batalkan Semua Tugas" aria-label="Batalkan Semua Tugas">
                                        <i class="bi bi-trash"></i>
                                    </button>` : ''}
                            </div>
                        </div>

                        <div class="mb-2">
                            <div class="d-flex justify-content-between extra-small mb-1">
                                <span class="text-muted fw-medium">Progress Selesai</span>
                                <span class="fw-bold text-dark">${c.doneStops}/${c.totalStops} Stops</span>
                            </div>
                            <div class="progress" style="height: 6px; border-radius: 6px; background: #F1F5F9">
                                <div class="progress-bar progress-bar-striped progress-bar-animated" style="width: ${progress}%; background: ${cColor}; border-radius: 6px;"></div>
                            </div>
                        </div>
                    </div>

                    <div>
                        <button class="btn btn-sm btn-dark w-100 py-1.5 fw-bold" style="border-radius: 8px; font-size:0.75rem" data-id="${c.rawId || c.id}" onclick="if(window.setFocusedDriver) window.setFocusedDriver(this.dataset.id); else focusOnCourier(this.dataset.id, true);">
                            <i class="bi bi-crosshair me-1"></i> FOCUS TRACKING
                        </button>
                        ${bulkSjSectionHtml}
                    </div>
                </div>
            </div>`;
    };

    const currentTab = window.monitorCategoryTab || 'all';

    // Top Segmented Control & Counters (Clean: Armada, Kurir, Driver tanpa icon)
    let html = `
        <div class="col-12 mb-3">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 bg-white p-2.5 rounded-3 border shadow-sm">
                <div class="btn-group p-1 bg-light rounded-3 border" role="group">
                    <button type="button" class="btn btn-sm ${currentTab === 'all' ? 'btn-white fw-bold shadow-xs active text-dark' : 'text-secondary fw-semibold'}" onclick="setMonitorCategoryTab('all')">
                        Armada
                    </button>
                    <button type="button" class="btn btn-sm ${currentTab === 'kurir' ? 'btn-white fw-bold shadow-xs active text-primary' : 'text-secondary fw-semibold'}" onclick="setMonitorCategoryTab('kurir')">
                        Kurir <span class="badge bg-success-subtle text-success ms-1">${kurirOnlineCount} Online</span> <span class="badge bg-secondary-subtle text-muted ms-1">${kurirIdleCount} Idle</span>
                    </button>
                    <button type="button" class="btn btn-sm ${currentTab === 'driver' ? 'btn-white fw-bold shadow-xs active text-primary' : 'text-secondary fw-semibold'}" onclick="setMonitorCategoryTab('driver')">
                        Driver <span class="badge bg-success-subtle text-success ms-1">${driverOnlineCount} Online</span> <span class="badge bg-secondary-subtle text-muted ms-1">${driverIdleCount} Idle</span>
                    </button>
                </div>
                <div class="extra-small text-muted fw-semibold">
                    Live Tracking: <b>${kurirOnlineCount + driverOnlineCount} Online</b> dari <b>${courierIds.length} Personil</b>
                </div>
            </div>
        </div>
    `;

    // Render Kurir Section
    if ((currentTab === 'all' || currentTab === 'kurir') && kurirList.length > 0) {
        html += `
            <div class="col-12 mt-2 mb-2">
                <div class="d-flex align-items-center justify-content-between p-2.5 px-3 bg-light border rounded-3">
                    <div class="d-flex align-items-center gap-2">
                        <span class="badge bg-primary text-white fw-bold px-2.5 py-1">KURIR</span>
                        <span class="fw-bold text-dark fs-6">Kurir Motor (${kurirList.length})</span>
                    </div>
                    <div class="d-flex align-items-center gap-2 extra-small">
                        <span class="badge bg-success-subtle text-success border border-success-subtle px-2 py-1"><i class="bi bi-circle-fill me-1" style="font-size:5px;"></i>${kurirOnlineCount} Online</span>
                        <span class="badge bg-secondary-subtle text-muted border px-2 py-1">${kurirIdleCount} Idle</span>
                    </div>
                </div>
            </div>
        `;
        kurirList.forEach(c => { html += buildCard(c, 'Kurir'); });
    }

    // Render Driver Section
    if ((currentTab === 'all' || currentTab === 'driver') && driverList.length > 0) {
        html += `
            <div class="col-12 mt-3 mb-2">
                <div class="d-flex align-items-center justify-content-between p-2.5 px-3 bg-light border rounded-3">
                    <div class="d-flex align-items-center gap-2">
                        <span class="badge bg-warning text-dark fw-bold px-2.5 py-1">DRIVER</span>
                        <span class="fw-bold text-dark fs-6">Driver Mobil (${driverList.length})</span>
                    </div>
                    <div class="d-flex align-items-center gap-2 extra-small">
                        <span class="badge bg-success-subtle text-success border border-success-subtle px-2 py-1"><i class="bi bi-circle-fill me-1" style="font-size:5px;"></i>${driverOnlineCount} Online</span>
                        <span class="badge bg-secondary-subtle text-muted border px-2 py-1">${driverIdleCount} Idle</span>
                    </div>
                </div>
            </div>
        `;
        driverList.forEach(c => { html += buildCard(c, 'Driver'); });
    }

    mList.innerHTML = html;
}

async function uploadBulkSjFromCard(tripId) {
    const fileEl = document.getElementById(`card-bulk-file-${tripId}`);
    const files = fileEl?.files;
    if (!files || files.length === 0) return alert("Pilih minimal 1 file foto Bulk SJ terlebih dahulu!");

    try {
        const activeDb = getDb();
        if (!activeDb) throw new Error("Firestore Database belum siap.");

        showToast(`⏳ Mengompres & mengunggah ${files.length} foto Bulk SJ...`);

        const bulkFiles = Array.from(files);
        const uploadPromises = bulkFiles.map(async (f) => {
            const targetFile = await compressImageFile(f, 900, 0.65);
            return await uploadFileToCloudinaryOrFirebase(targetFile);
        });
        const uploadResults = await Promise.all(uploadPromises);
        const uploadedUrls = uploadResults.filter(u => u && typeof u === 'string' && u.trim().length > 0);

        if (uploadedUrls.length === 0) throw new Error("Gagal mengunggah foto.");

        let trip = allCurrentTrips.find(t => t.id === tripId);
        let existingUrls = getBulkSjUrls(trip);

        if (!trip) {
            const docSnap = await activeDb.collection('trips').doc(tripId).get();
            if (docSnap.exists) {
                existingUrls = getBulkSjUrls(docSnap.data());
            }
        }

        const combinedUrls = [...existingUrls, ...uploadedUrls];
        const combinedString = combinedUrls.join(',');

        await activeDb.collection('trips').doc(tripId).update({
            adminBulkSjUrl: combinedString,
            adminBulkSjUrls: combinedUrls
        });

        if (trip) {
            trip.adminBulkSjUrl = combinedString;
            trip.adminBulkSjUrls = combinedUrls;
        }

        showToast(`✅ ${uploadedUrls.length} Foto Bulk SJ Awal Kantor berhasil disimpan!`);
        fileEl.value = "";
        if (typeof renderMonitorUI === 'function') renderMonitorUI();
    } catch (e) {
        console.error("Upload Bulk SJ error:", e);
        alert("Gagal menyimpan foto Bulk SJ: " + e.message);
    }
}
window.uploadBulkSjFromCard = uploadBulkSjFromCard;

async function deleteBulkSjFromCard(tripId) {
    if (!confirm("Apakah Anda yakin ingin menghapus SELURUH foto Bulk Surat Jalan untuk pengiriman ini?")) return;

    try {
        const activeDb = getDb();
        if (!activeDb) throw new Error("Firestore Database belum siap.");

        showToast("⏳ Menghapus foto Bulk SJ...");

        await activeDb.collection('trips').doc(tripId).update({
            adminBulkSjUrl: "",
            adminBulkSjUrls: []
        });

        const trip = allCurrentTrips.find(t => t.id === tripId);
        if (trip) {
            trip.adminBulkSjUrl = "";
            trip.adminBulkSjUrls = [];
        }

        showToast("✅ Foto Bulk SJ berhasil dihapus!");
        if (typeof renderMonitorUI === 'function') renderMonitorUI();
    } catch (e) {
        console.error("Delete Bulk SJ error:", e);
        alert("Gagal menghapus foto Bulk SJ: " + e.message);
    }
}
window.deleteBulkSjFromCard = deleteBulkSjFromCard;

async function deleteSingleBulkSjPhoto(tripId, index) {
    if (!confirm(`Hapus Foto Bulk SJ #${index + 1}?`)) return;

    try {
        const activeDb = getDb();
        if (!activeDb) throw new Error("Firestore Database belum siap.");

        const trip = allCurrentTrips.find(t => t.id === tripId);
        if (!trip) return alert("Data pengiriman tidak ditemukan!");

        let currentUrls = getBulkSjUrls(trip);
        if (index < 0 || index >= currentUrls.length) return;

        currentUrls.splice(index, 1);
        const combinedString = currentUrls.join(',');

        await activeDb.collection('trips').doc(tripId).update({
            adminBulkSjUrl: combinedString,
            adminBulkSjUrls: currentUrls
        });

        trip.adminBulkSjUrl = combinedString;
        trip.adminBulkSjUrls = currentUrls;

        showToast("✅ Foto Bulk SJ berhasil dihapus!");
        openAuditSjModal(tripId);
        if (typeof renderMonitorUI === 'function') renderMonitorUI();
    } catch (e) {
        console.error("Delete single photo error:", e);
        alert("Gagal menghapus foto: " + e.message);
    }
}
window.deleteSingleBulkSjPhoto = deleteSingleBulkSjPhoto;

async function uploadBulkSjFromModal(tripId) {
    const fileEl = document.getElementById(`modal-bulk-file-${tripId}`);
    const files = fileEl?.files;
    if (!files || files.length === 0) return alert("Pilih minimal 1 file foto terlebih dahulu!");

    try {
        const activeDb = getDb();
        if (!activeDb) throw new Error("Firestore Database belum siap.");

        showToast(`⏳ Mengompres & mengunggah ${files.length} foto Bulk SJ...`);

        const bulkFiles = Array.from(files);
        const uploadPromises = bulkFiles.map(async (f) => {
            const targetFile = await compressImageFile(f, 900, 0.65);
            return await uploadFileToCloudinaryOrFirebase(targetFile);
        });
        const uploadResults = await Promise.all(uploadPromises);
        const uploadedUrls = uploadResults.filter(u => u && typeof u === 'string' && u.trim().length > 0);

        if (uploadedUrls.length === 0) throw new Error("Gagal mengunggah foto.");

        let trip = allCurrentTrips.find(t => t.id === tripId);
        let existingUrls = getBulkSjUrls(trip);

        if (!trip) {
            const docSnap = await activeDb.collection('trips').doc(tripId).get();
            if (docSnap.exists) {
                existingUrls = getBulkSjUrls(docSnap.data());
            }
        }

        const combinedUrls = [...existingUrls, ...uploadedUrls];
        const combinedString = combinedUrls.join(',');

        await activeDb.collection('trips').doc(tripId).update({
            adminBulkSjUrl: combinedString,
            adminBulkSjUrls: combinedUrls
        });

        if (trip) {
            trip.adminBulkSjUrl = combinedString;
            trip.adminBulkSjUrls = combinedUrls;
        }

        showToast(`✅ ${uploadedUrls.length} Foto Bulk SJ tambahan berhasil disimpan!`);
        openAuditSjModal(tripId);
        if (typeof renderMonitorUI === 'function') renderMonitorUI();
    } catch (e) {
        console.error("Upload Bulk SJ modal error:", e);
        alert("Gagal menyimpan foto Bulk SJ: " + e.message);
    }
}
window.uploadBulkSjFromModal = uploadBulkSjFromModal;

function openAuditSjModal(tripId) {
    const trip = allCurrentTrips.find(t => t.id === tripId);
    if (!trip) return alert("Data pengiriman tidak ditemukan!");

    const cName = getCourierDisplayName(trip.courierId);
    const tripIdShort = '#' + trip.id.substring(Math.max(0, trip.id.length - 6));

    const titleEl = document.getElementById('auditSjModalTitle');
    const subtitleEl = document.getElementById('auditSjModalSubtitle');
    if (titleEl) titleEl.innerHTML = `<i class="bi bi-file-earmark-check-fill text-primary me-2"></i>Audit & Pencocokan SJ H+1 (${cName} - ${tripIdShort})`;
    if (subtitleEl) subtitleEl.innerText = `Sandingkan Foto Bulk SJ Admin awal dengan Foto POD SJ Kurir yang terkirim`;

    const adminContainer = document.getElementById('audit-admin-sj-container');
    const courierContainer = document.getElementById('audit-courier-pod-container');
    const adminCountBadge = document.getElementById('audit-admin-sj-count');

    const sjUrls = getBulkSjUrls(trip);
    if (adminCountBadge) adminCountBadge.innerText = `${sjUrls.length} Foto`;

    if (adminContainer) {
        let uploadBarHtml = `
            <div class="p-2.5 bg-light border rounded-3 mb-3 text-start">
                <small class="text-muted extra-small fw-bold text-uppercase d-block mb-1.5"><i class="bi bi-plus-circle-fill me-1 text-primary"></i> Tambah 1 Foto Bulk SJ Lagi</small>
                <div class="d-flex gap-1.5 align-items-center">
                    <input type="file" id="modal-bulk-file-${trip.id}" accept="image/*" class="form-control form-control-sm py-1 px-2 extra-small bg-white" style="border-radius: 6px; font-size: 0.68rem;" multiple>
                    <button class="btn btn-xs btn-primary fw-bold text-nowrap px-2.5 py-1" style="font-size: 0.68rem; border-radius: 6px;" onclick="uploadBulkSjFromModal('${trip.id}')">+ Upload Lagi</button>
                </div>
            </div>`;

        if (sjUrls.length > 0) {
            adminContainer.innerHTML = uploadBarHtml + sjUrls.map((url, idx) => `
                <div class="card border rounded-3 p-2 bg-white shadow-2fs mb-2 text-start">
                    <div class="d-flex align-items-center gap-3">
                        <img src="${url}" onerror="this.onerror=null; this.src='https://placehold.co/100x100?text=Gambar+Rusak';" class="rounded-2 cursor-pointer border flex-shrink-0" style="width: 85px; height: 85px; object-fit: cover;" onclick="openPoDModal('${url}')" title="Klik untuk memperbesar">
                        <div class="flex-grow-1 min-w-0">
                            <div class="fw-bold extra-small text-dark mb-1 text-truncate">📄 Foto Bulk SJ Admin #${idx + 1}</div>
                            <div class="d-flex gap-2 flex-wrap">
                                <a href="${url}" target="_blank" download class="btn btn-xs btn-dark fw-bold py-1 px-2.5" style="font-size:0.7rem; border-radius: 6px;">
                                    <i class="bi bi-download me-1"></i> Download HD
                                </a>
                                <button class="btn btn-xs btn-outline-danger fw-bold py-1 px-2.5" style="font-size:0.7rem; border-radius: 6px;" onclick="deleteSingleBulkSjPhoto('${trip.id}', ${idx})" title="Hapus foto ini">
                                    <i class="bi bi-trash-fill me-1"></i> Hapus
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            `).join('');
        } else {
            adminContainer.innerHTML = uploadBarHtml + `<div class="text-muted extra-small py-4 text-center"><i class="bi bi-image fs-1 d-block mb-2 opacity-50"></i> Belum ada Foto Bulk SJ Kantor dari Admin untuk tugas ini.</div>`;
        }
    }

    if (courierContainer) {
        const podSjItems = [];
        if (trip.destinations) {
            trip.destinations.forEach((d, idx) => {
                const locName = d.locationName || `Stop ${d.stopIndex || (idx + 1)}`;
                const extracted = extractDestinationPhotos(d, trip);
                const sjUrls = extracted.sjUrls && extracted.sjUrls.length > 0
                    ? extracted.sjUrls
                    : (d.proofPhotoUrl ? safeSplitPhotoUrls(d.proofPhotoUrl) : []);
                if (sjUrls.length > 0) {
                    podSjItems.push({
                        urls: sjUrls,
                        stopName: locName,
                        stopIndex: d.stopIndex || (idx + 1),
                        status: d.status
                    });
                }
            });
        }

        if (podSjItems.length === 0) {
            courierContainer.innerHTML = `<div class="text-muted extra-small py-5 text-center"><i class="bi bi-inbox fs-2 d-block mb-2 opacity-50"></i> Belum ada foto POD Surat Jalan terkirim dari kurir.</div>`;
        } else {
            courierContainer.innerHTML = podSjItems.map(p => {
                const combined = p.urls.join(',');
                const thumbsHtml = p.urls.map((u, uIdx) => `
                    <div class="position-relative d-inline-block flex-shrink-0">
                        <img src="${u}" onerror="this.onerror=null; this.src='https://placehold.co/100x100?text=Gambar+Rusak';" class="rounded-2 cursor-pointer border" style="width: 72px; height: 72px; object-fit: cover;" onclick="openPoDModal('${combined}')" title="Klik untuk memperbesar SJ #${uIdx + 1}">
                        ${p.urls.length > 1 ? `<span class="position-absolute bottom-0 start-0 m-1 badge bg-dark bg-opacity-75 text-white" style="font-size:0.6rem;padding:2px 5px;">#${uIdx + 1}</span>` : ''}
                    </div>
                `).join('');
                return `
                <div class="card border rounded-3 p-2 bg-white shadow-2fs mb-2 text-start">
                    <div class="d-flex align-items-center justify-content-between mb-2">
                        <div class="fw-bold extra-small text-dark text-truncate">Stop #${p.stopIndex}: ${p.stopName}</div>
                        <span class="badge bg-success text-white extra-small fw-bold" style="font-size:0.65rem;"><i class="bi bi-check-circle me-1"></i> ${p.urls.length} SJ Verified</span>
                    </div>
                    <div class="d-flex flex-wrap gap-2">${thumbsHtml}</div>
                </div>`;
            }).join('');
        }
    }

    const modalEl = document.getElementById('auditSjModal');
    if (modalEl && typeof bootstrap !== 'undefined') {
        new bootstrap.Modal(modalEl).show();
    }
}
window.openAuditSjModal = openAuditSjModal;

async function deleteCourierActiveTrips(courierId, courierName) {
    if (!confirm(`Batalkan / hapus semua tugas aktif milik "${courierName}"?`)) return;

    try {
        const activeDb = getDb();
        if (!activeDb) return;

        const activeTrips = allCurrentTrips.filter(t => t.courierId === courierId && t.status !== 'completed');
        if (activeTrips.length === 0) return showToast("Tidak ada tugas aktif.");

        const batch = activeDb.batch();
        activeTrips.forEach(t => {
            batch.delete(activeDb.collection('trips').doc(t.id));
        });
        await batch.commit();

        showToast(`Tugas aktif "${courierName}" berhasil dibatalkan.`);
    } catch(e) {
        alert("Gagal menghapus tugas: " + e.message);
    }
}

function isRecoveryCompleted(item) {
    if (!item) return false;
    if (['done', 'completed', 'delivered'].includes(String(item.status || '').toLowerCase())) return true;
    if (item.completedTime || item.completedAt) return true;
    return [item.proofPhotoUrl, item.proofPhotoSj, item.proofSJUrl, item.proofUrl, item.photoUrl,
        ...(Array.isArray(item.proofPhotoItems) ? item.proofPhotoItems : [])]
        .some(url => typeof url === 'string' && /^(https?:\/\/|data:image\/(?!svg))/i.test(url.trim()));
}

function buildRecoveryUpdate(trip) {
    // Completed trips and stops are immutable during recovery, including their proof.
    const destinations = Array.isArray(trip.destinations) ? trip.destinations : [];
    if (isRecoveryCompleted({status: trip.status, completedTime: trip.completedTime, completedAt: trip.completedAt})) return null;
    if (destinations.length <= 1 && isRecoveryCompleted(trip)) return null;
    if (destinations.length && destinations.every(isRecoveryCompleted)) return null;
    return {
        ...(destinations.length ? {destinations: destinations.map(d =>
            isRecoveryCompleted(d) ? d : {...d, status: 'in_progress'})} : {}),
        status: 'in_progress', deliveryStatus: 'in_progress'
    };
}

async function recoverTodayTrip(activeDb, tripId, belongsToCourier) {
    const ref = activeDb.collection('trips').doc(tripId);
    return activeDb.runTransaction(async transaction => {
        const snap = await transaction.get(ref);
        if (!snap.exists) return false;
        const trip = {...snap.data(), id: tripId};
        if (!isMonitorTripToday(trip)) return false;
        if (belongsToCourier && !belongsToCourier(trip)) return false;
        const update = buildRecoveryUpdate(trip);
        if (!update) return false;
        transaction.update(ref, update);
        return true;
    });
}

async function reactivateCourierAllTrips(courierId, courierName) {
    const todayStr = getLocalTodayDateString();

    if (!confirm(`Kembalikan / Aktifkan tugas HARI INI (${todayStr}) milik "${courierName}" ke status AKTIF (In Progress)?\n\nHanya tujuan yang belum selesai. Tujuan selesai dan foto bukti tetap tersimpan. Tugas hari sebelumnya diabaikan.`)) return;

    try {
        const activeAuth = getAuth();
        if (!activeAuth || !activeAuth.currentUser) {
            alert("Perhatian: Anda belum login dengan akun Firebase Admin resmi.\n\nDalam mode demo/offline, browser tidak memiliki izin (write permission) untuk mengubah database Firestore.\n\nSilakan Logout dan login menggunakan Email & Password Admin Anda.");
            const loginScreen = document.getElementById('login-screen');
            const mainWrapper = document.getElementById('main-wrapper');
            window.isDemoMode = false;
            if (loginScreen) loginScreen.style.setProperty('display', 'flex', 'important');
            if (mainWrapper) mainWrapper.style.setProperty('display', 'none', 'important');
            return;
        }

        const activeDb = getDb();
        if (!activeDb) throw new Error("Database belum siap.");

        const norm = typeof normalizeCourierIdentity === 'function' ? normalizeCourierIdentity(courierId, courierName) : { canonicalId: (courierId || '').toLowerCase() };
        const canon = norm.canonicalId;

        // HANYA PULIHKAN TUGAS HARI INI SAJA (Abaikan hari sebelumnya)
        const matchingTrips = (allCurrentTrips || []).filter(t => {
            if (!isMonitorTripToday(t)) return false;

            const tCid = t.courierId || '';
            const tCname = registeredUsers[tCid] || (typeof getCourierDisplayName === 'function' ? getCourierDisplayName(tCid) : '');
            const tNorm = typeof normalizeCourierIdentity === 'function' ? normalizeCourierIdentity(tCid, tCname) : { canonicalId: tCid.toLowerCase() };
            return tCid === courierId || tNorm.canonicalId === canon || (t.driver && t.driver.toLowerCase().includes(canon));
        });

        if (matchingTrips.length === 0) {
            alert(`Tidak ada tugas milik "${courierName}" untuk HARI INI (${todayStr}) yang perlu dipulihkan.\nTugas hari-hari sebelumnya diabaikan.`);
            return;
        }

        let recovered = 0;
        const belongsToCourier = t => {
            const tCid = t.courierId || '';
            const tNorm = normalizeCourierIdentity(tCid, t.courierName || t.driver || '');
            return tCid === courierId || (canon && tNorm.canonicalId === canon);
        };
        for (const trip of matchingTrips) {
            if (await recoverTodayTrip(activeDb, trip.id, belongsToCourier)) recovered++;
        }
        showToast(recovered
            ? `✅ Dipulihkan ${recovered} perjalanan hari ini yang belum selesai. Foto dan tujuan selesai tetap tersimpan.`
            : 'Tidak ada tugas hari ini yang belum selesai untuk dipulihkan.');
        updateGlobalStats();
        renderMonitorUI();
        renderRecentShipments();
    } catch(e) {
        console.error("Reactivate error:", e);
        if (e.code === 'permission-denied' || (e.message && e.message.includes('insufficient permissions'))) {
            alert("Izin Ditolak (Missing or insufficient permissions):\nAkun Anda belum terautentikasi atau tidak memiliki hak akses tulis ke Firestore.\n\nSilakan Logout dan login kembali menggunakan akun Admin resmi.");
        } else {
            alert("Gagal mengaktifkan kembali tugas: " + e.message);
        }
    }
}
window.reactivateCourierAllTrips = reactivateCourierAllTrips;

async function reactivateTripToActive(tripId) {
    const todayStr = getLocalTodayDateString();

    if (!confirm(`Kembalikan status pengiriman HARI INI ini ke AKTIF (In Progress)?\nHanya tujuan belum selesai yang diaktifkan. Tujuan selesai dan foto bukti tetap tersimpan.`)) return;
    try {
        const activeAuth = getAuth();
        if (!activeAuth || !activeAuth.currentUser) {
            alert("Perhatian: Anda belum login dengan akun Firebase Admin resmi.\n\nDalam mode demo/offline, browser tidak memiliki izin (write permission) untuk mengubah database Firestore.\n\nSilakan Logout dan login menggunakan Email & Password Admin Anda.");
            const loginScreen = document.getElementById('login-screen');
            const mainWrapper = document.getElementById('main-wrapper');
            window.isDemoMode = false;
            if (loginScreen) loginScreen.style.setProperty('display', 'flex', 'important');
            if (mainWrapper) mainWrapper.style.setProperty('display', 'none', 'important');
            return;
        }

        const activeDb = getDb();
        if (!activeDb) throw new Error("Firestore belum siap.");
        const tripRef = activeDb.collection('trips').doc(tripId);
        const snap = await tripRef.get();
        if (!snap.exists) throw new Error("Data pengiriman tidak ditemukan di Firestore.");
        const tData = snap.data();

        // Validasi: HANYA HARI INI (Abaikan hari sebelumnya)
        if (!isMonitorTripToday(tData)) {
            alert("Tombol pulihkan pengiriman HANYA berlaku untuk pengiriman HARI INI saja.\nPengiriman hari-hari sebelumnya diabaikan.");
            return;
        }

        const recovered = await recoverTodayTrip(activeDb, tripId);
        showToast(recovered
            ? '✅ Tugas hari ini yang belum selesai dipulihkan. Bukti pengiriman tetap tersimpan.'
            : 'Pengiriman sudah selesai; tidak ada tugas yang diaktifkan ulang.');
        updateGlobalStats();
        renderMonitorUI();
        renderRecentShipments();
    } catch(e) {
        console.error("Reactivate trip error:", e);
        if (e.code === 'permission-denied' || (e.message && e.message.includes('insufficient permissions'))) {
            alert("Izin Ditolak (Missing or insufficient permissions):\nAkun Anda belum terautentikasi atau tidak memiliki hak akses tulis ke Firestore.\n\nSilakan Logout dan login kembali menggunakan akun Admin resmi.");
        } else {
            alert("Gagal mengaktifkan kembali: " + e.message);
        }
    }
}
window.reactivateTripToActive = reactivateTripToActive;

function filterMonitorAll(val) {
    activeFilter = val;
    refreshAllMonitorData();

    for (const id in registeredUsers) {
        if (registeredUsers[id].toLowerCase() === val.toLowerCase()) {
            focusOnCourier(id, true);
            break;
        }
    }
}

function focusOnCourier(id, isMonitor = true) {
    switchTab('monitor', document.querySelector('[onclick*="monitor"]'));

    const targetMap = (typeof mapMonitor !== 'undefined' && mapMonitor) ? mapMonitor : (typeof map !== 'undefined' ? map : null);
    let targetPos = null;

    if (currentOnlineCouriers[id] && currentOnlineCouriers[id].lat && currentOnlineCouriers[id].lng) {
        targetPos = [parseFloat(currentOnlineCouriers[id].lat), parseFloat(currentOnlineCouriers[id].lng)];
    } else {
        const trip = allCurrentTrips.find(t => t.courierId === id && t.status !== 'completed');
        if (trip) {
            if (trip.acceptLatitude && trip.acceptLongitude) {
                targetPos = [parseFloat(trip.acceptLatitude), parseFloat(trip.acceptLongitude)];
            } else if (trip.destinations && trip.destinations.length > 0) {
                const firstDest = trip.destinations[0];
                targetPos = [parseFloat(firstDest.latitude || firstDest.lat), parseFloat(firstDest.longitude || firstDest.lng)];
            }
        }
    }

    if (targetPos && !isNaN(targetPos[0]) && !isNaN(targetPos[1]) && targetMap) {
        setTimeout(() => {
            if (typeof targetMap.invalidateSize === 'function') targetMap.invalidateSize();
            targetMap.flyTo(targetPos, 16, { duration: 1.5 });

            if (typeof monitorCouriersLayer !== 'undefined' && monitorCouriersLayer) {
                monitorCouriersLayer.eachLayer(marker => {
                    if (marker.courierId === id && typeof marker.openPopup === 'function') {
                        marker.openPopup();
                    }
                });
            }
        }, 300);
    } else {
        showToast("Lokasi kurir belum tersedia di peta.");
    }
}

let recentSortField = 'date';
let recentSortAsc = false;

function filterTableByCard(cardType) {
    if (window.VolumeComparison?.getShipmentSelection?.()) {
        const status = document.getElementById('recent-status-filter');
        if (status) status.value = cardType === 'completed' ? 'completed' :
            ['returned','delayed'].includes(cardType) ? 'returned' : cardType === 'active_tasks' ? 'active_all' : 'all';
        renderRecentShipments();
        return;
    }
    const sStatus = document.getElementById('recent-status-filter');
    const sStart = document.getElementById('recent-start-date');
    const sEnd = document.getElementById('recent-end-date');

    const todayStr = getLocalTodayDateString();

    if (cardType === 'completed') {
        if (sStatus) sStatus.value = "completed";
        if (sStart) sStart.value = todayStr;
        if (sEnd) sEnd.value = todayStr;
        if (typeof showToast === 'function') showToast("Menampilkan pengiriman Selesai Hari Ini");
    } else if (cardType === 'active_tasks') {
        if (sStatus) sStatus.value = "active_all";
        if (sStart) sStart.value = "";
        if (sEnd) sEnd.value = "";
        if (typeof showToast === 'function') showToast("Menampilkan seluruh Tugas Aktif di Sistem");
    } else if (cardType === 'active' || cardType === 'today') {
        if (sStatus) sStatus.value = "all";
        if (sStart) sStart.value = todayStr;
        if (sEnd) sEnd.value = todayStr;
        if (typeof showToast === 'function') showToast("Menampilkan pengiriman Hari Ini");
    } else if (cardType === 'returned' || cardType === 'delayed') {
        if (sStatus) sStatus.value = "returned";
        if (sStart) sStart.value = todayStr;
        if (sEnd) sEnd.value = todayStr;
        if (typeof showToast === 'function') showToast("Menampilkan pengiriman Returned / ACC Pending Hari Ini");
    } else if (cardType === 'in_transit') {
        if (sStatus) sStatus.value = "in_progress";
        if (sStart) sStart.value = todayStr;
        if (sEnd) sEnd.value = todayStr;
        if (typeof showToast === 'function') showToast("Menampilkan pengiriman In Progress Hari Ini");
    } else if (cardType === 'total_km') {
        if (sStatus) sStatus.value = "completed";
        if (sStart) sStart.value = todayStr;
        if (sEnd) sEnd.value = todayStr;
        if (typeof showToast === 'function') showToast("Menampilkan pengiriman Selesai Hari Ini");
    }

    renderRecentShipments();

    const targetEl = document.getElementById('recent-shipments-table') || document.querySelector('.card.border.rounded-4.p-4.mb-4');
    if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}
window.filterTableByCard = filterTableByCard;

function sortRecentShipments(field) {
    if (recentSortField === field) {
        recentSortAsc = !recentSortAsc;
    } else {
        recentSortField = field;
        recentSortAsc = (field === 'date' ? false : true);
    }
    renderRecentShipments();
}
window.sortRecentShipments = sortRecentShipments;

function isDummyAutoSJ(sj, tripId) {
    if (!sj) return true;
    const clean = String(sj).replace(/^#/, '').trim();
    if (!clean || clean === '-' || clean === 'null' || clean === 'undefined') return true;

    // Real Wellen Print Surat Jalan format: SJ-MMYY-NNNNN (e.g. SJ-1126-01260) is ALWAYS REAL!
    if (/^SJ-\d{2,4}-\d{4,6}$/i.test(clean)) return false;
    if (clean === tripId && !String(tripId).startsWith('TRIP_')) return false;

    if (tripId && String(tripId).startsWith('TRIP_') && tripId.length >= 5) {
        const suffix = tripId.substring(tripId.length - 5);
        if (clean === 'SJ-' + suffix || clean === suffix || clean === tripId || clean === 'SJ-' + tripId) return true;
    }
    if (/^SJ-\d{4,6}$/i.test(clean) && tripId && String(tripId).startsWith('TRIP_') && tripId.includes(clean.replace(/SJ-/i, ''))) return true;
    return false;
}
window.isDummyAutoSJ = isDummyAutoSJ;

function getRealSJNumber(d, t) {
    let candidate = (d && (d.sjNumber || d.noSJ)) || (t && (t.sjNumber || t.noSJ)) || '';
    const tripId = String((t && t.id) || (t && t.tripId) || '');
    if (!candidate && t && t.qrPayload) {
        const parts = String(t.qrPayload).split('|');
        if (parts.length >= 4 && parts[3]) candidate = parts[3];
    }
    if (!candidate && tripId) {
        const match = tripId.match(/SJ-\d{2,4}-\d{4,6}/i);
        if (match) candidate = match[0];
    }
    if (isDummyAutoSJ(candidate, tripId)) return '';
    return String(candidate).replace(/^#/, '').trim();
}
window.getRealSJNumber = getRealSJNumber;

let renderRecentShipmentsTimer = null;
function renderRecentShipments(filter = null, immediate = false) {
    if (immediate) {
        if (renderRecentShipmentsTimer) {
            clearTimeout(renderRecentShipmentsTimer);
            renderRecentShipmentsTimer = null;
        }
        executeRenderRecentShipments(filter);
        return;
    }
    if (renderRecentShipmentsTimer) {
        clearTimeout(renderRecentShipmentsTimer);
    }
    renderRecentShipmentsTimer = setTimeout(() => {
        renderRecentShipmentsTimer = null;
        executeRenderRecentShipments(filter);
    }, 16);
}

function executeRenderRecentShipments(filter = null) {
    const table = document.getElementById('recent-shipments-table');
    if(!table) return;

    const volumeSelection = window.VolumeComparison?.getShipmentSelection?.();
    const rawSearch = (typeof filter === 'string' ? filter : (document.getElementById('recent-shipment-search')?.value || "")).toLowerCase().trim();
    const selectedStatus = document.getElementById('recent-status-filter')?.value || "all";
    const selectedCarrier = document.getElementById('recent-carrier-filter')?.value || "all";
    const selectedTaskType = document.getElementById('recent-task-type-filter')?.value || "all";
    const startDateVal = document.getElementById('recent-start-date')?.value;
    const endDateVal = document.getElementById('recent-end-date')?.value;

    const shipmentRows = [];
    const now = new Date();
    const todayDayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    let filterStartMs = todayDayMs;
    let filterEndMs = todayDayMs + (24 * 60 * 60 * 1000) - 1;

    if (startDateVal) {
        const parsed = parseDateBoundary(startDateVal, false);
        if (parsed !== null) filterStartMs = parsed;
    }
    if (endDateVal) {
        const parsed = parseDateBoundary(endDateVal, true);
        if (parsed !== null) filterEndMs = parsed;
    }

    if (!startDateVal && !endDateVal) {
        const selectedDateMode = document.getElementById('recent-date-filter')?.value || "today";
        if (selectedDateMode === "today" || !selectedDateMode) {
            filterStartMs = todayDayMs;
            filterEndMs = todayDayMs + (24 * 60 * 60 * 1000) - 1;
        } else if (selectedDateMode === "3days") {
            filterStartMs = todayDayMs - (2 * 24 * 60 * 60 * 1000);
            filterEndMs = todayDayMs + (24 * 60 * 60 * 1000) - 1;
        } else if (selectedDateMode === "7days") {
            filterStartMs = todayDayMs - (6 * 24 * 60 * 60 * 1000);
            filterEndMs = todayDayMs + (24 * 60 * 60 * 1000) - 1;
        } else if (selectedDateMode === "month") {
            filterStartMs = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
            filterEndMs = todayDayMs + (24 * 60 * 60 * 1000) - 1;
        } else if (selectedDateMode === "all") {
            filterStartMs = 0;
            filterEndMs = Infinity;
        }
    }

    const scopedTripsForTable = typeof getScopedTrips === 'function' ? getScopedTrips(allCurrentTrips) : (allCurrentTrips || []);
    scopedTripsForTable.forEach(t => {
        if (!t || t.status === 'pool') return;
        if (typeof isTripInActiveBranch === 'function' && !isTripInActiveBranch(t)) {
            return;
        }
        if (selectedTaskType !== "all" && window.PasarMingguScope && typeof window.PasarMingguScope.matchesTaskTypeFilter === 'function') {
            if (!window.PasarMingguScope.matchesTaskTypeFilter(t, selectedTaskType)) return;
        }

        const courierIdStr = t.courierId || '';
        const cName = t.pickupStatus === 'collected' ? 'Pickup Customer' : typeof getCourierDisplayName === 'function' ? getCourierDisplayName(courierIdStr) : (courierIdStr ? courierIdStr.substring(0, 8) : 'Unknown');
        const tripIdStr = String(t.id || t.tripId || '');
        const rawDigits = tripIdStr.replace('TRIP_', '').replace(/_[A-Z0-9]+$/, '');
        let tripIdShort = '';
        if (tripIdStr.startsWith('SJ-')) {
            tripIdShort = '#' + tripIdStr;
        } else if (rawDigits.includes('SJ-')) {
            tripIdShort = '#' + rawDigits;
        } else if (tripIdStr.startsWith('TRIP_')) {
            tripIdShort = '#' + (rawDigits.length > 6 ? rawDigits.substring(rawDigits.length - 6) : rawDigits);
        } else {
            tripIdShort = '#' + (tripIdStr.length > 6 ? tripIdStr.substring(tripIdStr.length - 6) : tripIdStr);
        }
        const rawTripMs = t.date?.seconds ? t.date.seconds * 1000 : (t.date ? new Date(t.date).getTime() : (t.assignedAt ? new Date(t.assignedAt).getTime() : (tripIdStr ? parseInt(tripIdStr.replace('TRIP_', '')) || 0 : 0)));
        const tripMs = isNaN(rawTripMs) ? 0 : rawTripMs;
        const tripDateStr = tripMs ? new Date(tripMs).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

        // Check Carrier Filter
        if (selectedCarrier !== "all") {
            const courierInfo = normalizeCourierIdentity(courierIdStr, cName);
            const filterInfo = normalizeCourierIdentity(selectedCarrier, "");
            if (courierIdStr !== selectedCarrier &&
                cName.toLowerCase() !== selectedCarrier.toLowerCase() &&
                courierInfo.canonicalId !== filterInfo.canonicalId) {
                return;
            }
        }

        // Check Date Filter using robust date range check
        if (!volumeSelection && filterStartMs > 0 && !isTripInDateRange(t, filterStartMs, filterEndMs)) {
            return;
        }

        const tableDestinations = t.destinations?.length ? t.destinations : (volumeSelection ? [t] : []);
        if (tableDestinations.length) {
            tableDestinations.forEach((d, idx) => {
                if (!d) return;
                const selectedVolumeRow = volumeSelection?.get(`${t.id || t.tripId}:${idx}`);
                if (volumeSelection && !selectedVolumeRow) return;

                if (!volumeSelection && filterStartMs > 0) {
                    const hasPodPhoto = !!(d.proofPhotoUrl || d.proofPhotoSj || (d.proofPhotoItems && d.proofPhotoItems.length > 0));
                    const completed = (d.status === 'done' || d.status === 'completed' || d.status === 'delivered' || hasPodPhoto || t.status === 'completed');
                    const compMs = typeof destinationCompletionMs === 'function' ? destinationCompletionMs(d, t) : (typeof parseCompletionTimestamp === 'function' ? (parseCompletionTimestamp(d.completedTime) || parseCompletionTimestamp(d.completedAt)) : 0);
                    if (completed && compMs > 0 && (compMs < filterStartMs || compMs > filterEndMs)) {
                        return;
                    }
                }

                const customerName = d.customer || d.clientName || t.customer || t.clientName || '';
                let locName = d.locationName || customerName || 'Destination';
                if (locName === 'Tujuan Pengantaran' && customerName) {
                    locName = customerName;
                }
                const fullAddress = d.address || '';
                const stopIdx = d.stopIndex || (idx + 1);

                const uniqueShipmentId = `${tripIdShort}-${stopIdx}`;

                const photos = extractDestinationPhotos(d, t);
                const hasAnyPhoto = photos.allUrls.length > 0;

                const rawStatus = d.status || 'pending';
                const isKlienTutupApproved = (rawStatus === 'pending' && d.pendingReason && d.pendingReason.length > 0);
                const isPendingApproval = (rawStatus === 'pending_approval');

                const isDoneOrHasPhoto = selectedVolumeRow ? selectedVolumeRow.deliveredDestinations > 0 : (d.status === 'done' || d.status === 'completed' || d.status === 'delivered' || hasAnyPhoto);
                const status = selectedVolumeRow && !isDoneOrHasPhoto ? (d.status === 'arrived' ? 'in_progress' : (d.status || 'in_progress')) : isDoneOrHasPhoto ? 'completed' : (d.status === 'arrived' ? 'in_progress' : (isPendingApproval ? 'pending_approval' : (isKlienTutupApproved ? 'klien_tutup' : (t.status || 'pending'))));
                const statusClass = status === 'completed' ? 'delivered' : (status === 'assigned' ? 'pending' : (isKlienTutupApproved ? 'danger' : 'transit'));

                const timeStr = shipmentStatusTime(d, t, status);

                const searchableText = `${uniqueShipmentId} ${tripIdShort} ${t.id} ${cName} ${locName} ${fullAddress} ${window.SJLinks?.label(d, t) || ''} ${status} ${d.pendingReason || ''} ${tripDateStr}`.toLowerCase();
                const terms = rawSearch.split(/\s+/).filter(x => x.length > 0);
                const matchSearch = !rawSearch || terms.every(term => {
                    const cleanTerm = term.replace('#', '');
                    return searchableText.includes(term) || searchableText.includes(cleanTerm);
                });

                let matchStatus = false;
                if (selectedStatus === 'all') {
                    matchStatus = true;
                } else if (selectedStatus === 'active_all') {
                    matchStatus = (status !== 'completed');
                } else if (selectedStatus === 'pending') {
                    matchStatus = (status === 'pending' || isKlienTutupApproved || isPendingApproval);
                } else if (selectedStatus === 'delayed') {
                    const lastUpdate = t.destinations ? t.destinations.filter(d => d.status === 'done' || d.status === 'arrived').reduce((max, d) => {
                        const time = (d.completedTime || d.arrivalTime)?.seconds * 1000 || 0;
                        return time > max ? time : max;
                    }, (t.date?.seconds || 0) * 1000) : 0;
                    matchStatus = (status !== 'completed') && (Date.now() - lastUpdate > 30 * 60 * 1000);
                } else if (selectedStatus === 'returned') {
                    matchStatus = (status === 'returned' || status === 'failed' || status === 'klien_tutup' || isKlienTutupApproved || d.status === 'returned' || d.status === 'failed');
                } else {
                    matchStatus = (status === selectedStatus);
                }

                if (matchSearch && matchStatus) {
                    const photos = extractDestinationPhotos(d, t);

                    const realSJ = getRealSJNumber(d, t);
                    const itemDisplayId = realSJ ? `#${realSJ}-${stopIdx}` : uniqueShipmentId;

                    shipmentRows.push({
                        tripId: t.id,
                        destinationIndex: idx,
                        deliveryId: d.deliveryId || '',
                        destinationSnapshot: JSON.stringify(d),
                        displayId: itemDisplayId,
                        noSJ: realSJ || '-',
                        sjDisplay: window.SJLinks?.label(d, t) || realSJ || '-',
                        sjIdentityNeedsReview: d.sjIdentityStatus === 'needs-review',
                        adminSJ: d.adminSJ || t.adminSJ || window.CustomerMaster?.resolveName(d.customer || d.clientName || t.customer || t.clientName || d.locationName) || '',
                        dateStr: tripDateStr,
                        tripMs: tripMs,
                        stopIndex: stopIdx,
                        customer: customerName || (locName !== 'Tujuan Pengantaran' ? locName : '-'),
                        destinationName: locName,
                        fullAddress: fullAddress,
                        status: status,
                        statusClass: statusClass,
                        isKlienTutupApproved: isKlienTutupApproved,
                        isPendingApproval: isPendingApproval,
                        pendingReason: d.pendingReason || '',
                        pickupRecipient: t.pickupRecipient || '',
                        pendingProofPhotoUrl: d.pendingProofPhotoUrl || '',
                        courierId: courierIdStr,
                        carrier: cName,
                        vehiclePlate: d.vehiclePlate || t.vehiclePlate || '',
                        vehicleName: d.vehicleName || t.vehicleName || '',
                        eta: timeStr,
                        branchId: (window.PasarMingguScope && typeof window.PasarMingguScope.normalizeBranchId === 'function')
                            ? window.PasarMingguScope.normalizeBranchId(t.branchId || d.branchId || 'pusat')
                            : (t.branchId || d.branchId || 'pusat'),
                        proofSjUrl: photos.sjUrl,
                        proofSjUrls: photos.sjUrls || safeSplitPhotoUrls(photos.sjUrl),
                        proofItemUrl: photos.itemUrl,
                        proofItemUrls: photos.itemUrls || safeSplitPhotoUrls(photos.itemUrl),
                        proofUrl: d.proofPhotoUrl || photos.sjUrl || photos.itemUrl || '',
                        taskType: (window.PasarMingguScope && typeof window.PasarMingguScope.normalizeTaskType === 'function') ? window.PasarMingguScope.normalizeTaskType(d.taskType || t) : (t.taskType || 'barang'),
                        fakturNote: d.fakturNote || t.fakturNote || ''
                    });
                }
            });
        }
    });

    const isFiltered = !!(volumeSelection || startDateVal || endDateVal || selectedStatus !== 'all' || selectedCarrier !== 'all' || selectedTaskType !== 'all' || rawSearch.length > 0 || (document.getElementById('recent-date-filter')?.value && document.getElementById('recent-date-filter')?.value !== 'today'));
    const rowsToRender = isFiltered ? shipmentRows : shipmentRows.slice(0, 500);

    if (window.BulkAssignment) BulkAssignment.sync(rowsToRender);

    const totalBadge = document.getElementById('recent-shipments-total-badge');
    if (totalBadge) {
        if (rowsToRender.length === shipmentRows.length) {
            totalBadge.innerText = `${shipmentRows.length} Total Pengiriman (Full)`;
        } else {
            totalBadge.innerText = `Menampilkan ${rowsToRender.length} dari ${shipmentRows.length} Pengiriman`;
        }
    }

    const carrierSelect = document.getElementById('recent-carrier-filter');
    const activeBranchId = (typeof getActiveBranchId === 'function') ? getActiveBranchId() : 'all';
    const activeBranchKey = `${activeBranchId}:${typeof getActiveTaskTypeScope === 'function' ? getActiveTaskTypeScope() : 'all'}`;
    if (carrierSelect && (carrierSelect.dataset.branchKey !== activeBranchKey || carrierSelect.options.length <= 1)) {
        const curCarrierVal = carrierSelect.value || 'all';
        carrierSelect.innerHTML = '<option value="all">Semua Personil</option>' + buildCourierOptgroupHtml('', 'canonicalId');
        carrierSelect.dataset.branchKey = activeBranchKey;
        const hasOption = Array.from(carrierSelect.options).some(opt => opt.value === curCarrierVal);
        carrierSelect.value = hasOption ? curCarrierVal : 'all';
    }

    if (shipmentRows.length === 0) {
        const isSunday = new Date().getDay() === 0;
        const isFilteringToday = (!startDateVal && !endDateVal) || (startDateVal === getLocalTodayDateString() && endDateVal === getLocalTodayDateString());
        const emptyMsg = (isSunday && isFilteringToday)
            ? "Hari ini hari Minggu (Libur Operasional). Tidak ada jadwal pengiriman kurir aktif."
            : "Tidak ada data pengiriman yang cocok dengan filter tanggal/status ini.";
        table.innerHTML = `<tr><td colspan="11" class="text-center py-5 text-muted"><i class="bi bi-calendar2-check fs-2 d-block mb-2 text-secondary"></i>${emptyMsg}</td></tr>`;
        updateGlobalStats();
        return;
    }

    shipmentRows.sort((a, b) => {
        let valA, valB;
        if (recentSortField === 'date') {
            valA = a.tripMs || 0;
            valB = b.tripMs || 0;
        } else if (recentSortField === 'id') {
            valA = a.displayId.toLowerCase();
            valB = b.displayId.toLowerCase();
        } else if (recentSortField === 'destination') {
            valA = (a.customer || a.destinationName).toLowerCase();
            valB = (b.customer || b.destinationName).toLowerCase();
        } else if (recentSortField === 'status') {
            valA = a.status.toLowerCase();
            valB = b.status.toLowerCase();
        } else if (recentSortField === 'carrier') {
            valA = a.carrier.toLowerCase();
            valB = b.carrier.toLowerCase();
        } else if (recentSortField === 'eta') {
            valA = a.eta.toLowerCase();
            valB = b.eta.toLowerCase();
        }

        if (valA < valB) return recentSortAsc ? -1 : 1;
        if (valA > valB) return recentSortAsc ? 1 : -1;
        return 0;
    });

    const sortFields = ['date', 'destination', 'status', 'carrier', 'eta'];
    sortFields.forEach(f => {
        const iconEl = document.getElementById(`sort-icon-${f}`);
        if (iconEl) {
            if (recentSortField === f) {
                iconEl.className = recentSortAsc ? "bi bi-sort-up text-primary ms-1" : "bi bi-sort-down-alt text-primary ms-1";
            } else {
                iconEl.className = "bi bi-arrow-down-up text-muted ms-1";
            }
        }
    });

    const canManage = typeof canManageShipments === 'function' ? canManageShipments(typeof currentUserRole !== 'undefined' ? currentUserRole : '') : true;
    const isKawanLama = typeof isKawanLamaUser === 'function' ? isKawanLamaUser(typeof currentUserRole !== 'undefined' ? currentUserRole : '') : false;
    const escHtml = (typeof escapeClientHtml === 'function') ? escapeClientHtml : (t => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
    const rowsHtml = [];
    rowsToRender.forEach(s => {
        const localWorkflow = window.WTRACK_LOCAL_SANDBOX && window.DispatchWorkflow;
        const workflowRef = {tripId:s.tripId,destinationIndex:s.destinationIndex,deliveryId:s.deliveryId,noSJ:s.noSJ === '-' ? '' : s.noSJ,locationName:s.destinationName};
        const editAddressButton = (canManage && localWorkflow) ? `<button type="button" class="workflow-icon" title="Edit alamat kirim" aria-label="Edit alamat kirim" onclick="DispatchWorkflow.editAddress(${localWorkflow.argument(workflowRef)})">${localWorkflow.icon('edit')}</button>` : '';
        const displayAddress = localWorkflow ? localWorkflow.escape(s.fullAddress) : s.fullAddress;
        const displayPendingReason = localWorkflow ? localWorkflow.escape(s.pendingReason) : s.pendingReason;
        const uploadBtn = canManage ? `<button class="btn btn-sm btn-link text-primary p-0 ms-1 text-decoration-none" onclick="openManualUploadModal('${s.tripId}', ${s.stopIndex}, '${s.destinationName.replace(/'/g, "\\'")}')" title="Upload Foto PoD Manual Admin"><i class="bi bi-upload"></i></button>` : '';

        let podCellHtml = '';
        const sjUrls = Array.isArray(s.proofSjUrls) && s.proofSjUrls.length > 0
            ? s.proofSjUrls
            : safeSplitPhotoUrls(s.proofSjUrl);
        const itemUrls = Array.isArray(s.proofItemUrls) && s.proofItemUrls.length > 0
            ? s.proofItemUrls
            : safeSplitPhotoUrls(s.proofItemUrl);
        const isPmRow = (typeof isPasarMingguAdmin === 'function' && isPasarMingguAdmin(typeof currentUserRole !== 'undefined' ? currentUserRole : '', typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : ''))
            || (typeof isCikokolAdmin === 'function' && isCikokolAdmin(typeof currentUserRole !== 'undefined' ? currentUserRole : '', typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : ''))
            || Boolean(window.PasarMingguScope && typeof window.PasarMingguScope.isPasarMingguBranch === 'function' && window.PasarMingguScope.isPasarMingguBranch(s.branchId))
            || Boolean(window.PasarMingguScope && typeof window.PasarMingguScope.isCikokolBranch === 'function' && window.PasarMingguScope.isCikokolBranch(s.branchId));

        if (isPmRow || sjUrls.length > 1) {
            const sjSlotHtml = sjUrls.length > 0 ? `
                <div class="position-relative d-inline-block flex-shrink-0" style="width:42px;height:42px;">
                    <img src="${escapeCourierText(sjUrls[0])}" alt="Surat Jalan (${sjUrls.length})" style="width:42px; height:42px; border-radius:8px; object-fit:cover; border:1px solid #93c5fd; cursor:pointer;" onclick="openPoDModal(this.dataset.url)" data-url="${escapeCourierText(sjUrls.join(','))}" title="Klik untuk melihat ${sjUrls.length} foto Surat Jalan">
                    <span class="position-absolute bottom-0 end-0 badge rounded-pill ${sjUrls.length > 1 ? 'bg-primary' : 'bg-dark bg-opacity-75'} text-white" style="font-size:0.58rem;padding:2px 4px;transform:translate(18%,15%);border:1px solid #fff;">${sjUrls.length > 1 ? `SJ ${sjUrls.length}` : 'SJ'}</span>
                </div>` : '';
            const itemOnlyUrls = itemUrls.filter(u => !sjUrls.includes(u));
            const fallbackItemUrl = itemOnlyUrls[0] || (sjUrls.length === 0 ? safeSplitPhotoUrls(s.proofUrl)[0] : '');
            const itemSlotHtml = fallbackItemUrl ? `
                <div class="position-relative d-inline-block flex-shrink-0" style="width:42px;height:42px;">
                    <img src="${escapeCourierText(fallbackItemUrl)}" alt="Fisik Barang" style="width:42px; height:42px; border-radius:8px; object-fit:cover; border:1px solid #86efac; cursor:pointer;" onclick="openPoDModal(this.dataset.url)" data-url="${escapeCourierText(fallbackItemUrl)}" title="Klik untuk melihat foto fisik barang">
                    <span class="position-absolute bottom-0 end-0 badge rounded-pill bg-success text-white" style="font-size:0.56rem;padding:2px 4px;transform:translate(18%,15%);border:1px solid #fff;">Brg</span>
                </div>` : '';
            if (sjSlotHtml || itemSlotHtml) {
                podCellHtml = `
                    <div class="d-inline-flex align-items-center gap-2">
                        ${sjSlotHtml}
                        ${itemSlotHtml}
                        ${uploadBtn}
                    </div>`;
            }
        } else {
            const allPhotosList = [];
            if (s.proofSjUrl) {
                safeSplitPhotoUrls(s.proofSjUrl).forEach(u => { if (u && !allPhotosList.includes(u)) allPhotosList.push(u); });
            }
            if (s.proofItemUrl) {
                safeSplitPhotoUrls(s.proofItemUrl).forEach(u => { if (u && !allPhotosList.includes(u)) allPhotosList.push(u); });
            }
            if (s.proofUrl) {
                safeSplitPhotoUrls(s.proofUrl).forEach(u => { if (u && !allPhotosList.includes(u)) allPhotosList.push(u); });
            }

            if (allPhotosList.length > 0) {
                const photoThumbnails = allPhotosList.map((url, index) => `
                    <img src="${escapeCourierText(url)}" alt="Bukti foto ${index + 1}" style="width:40px; height:40px; min-width:40px; flex-shrink:0; border-radius:6px; object-fit:cover; border:1px solid #cbd5e1; cursor:pointer;" onclick="openPoDModal(this.dataset.url)" data-url="${escapeCourierText(url)}" title="Klik untuk perbesar bukti foto ${index + 1}">
                `).join('');
                podCellHtml = `
                    <div class="d-inline-flex align-items-center gap-2">
                        ${photoThumbnails}
                        ${uploadBtn}
                    </div>`;
            }
        }

        if (!podCellHtml) {
            if (s.pendingProofPhotoUrl) {
                const pendImg = safeSplitPhotoUrls(s.pendingProofPhotoUrl)[0] || '';
                podCellHtml = `
                    <div class="d-inline-flex align-items-center gap-1.5">
                        ${pendImg ? `<img src="${pendImg}" alt="Tutup" style="width:28px; height:28px; border-radius:6px; object-fit:cover; border:1px solid #fca5a5; cursor:pointer;" onclick="openPoDModal(this.dataset.url)" data-url="${s.pendingProofPhotoUrl.replace(/"/g, '&quot;')}" title="Klik untuk perbesar">` : ''}
                        <button type="button" class="btn btn-xs btn-outline-danger fw-bold py-1 px-2 d-inline-flex align-items-center gap-1 shadow-2xs" style="font-size:0.72rem; border-radius:6px;" onclick="openPoDModal(this.dataset.url)" data-url="${s.pendingProofPhotoUrl.replace(/"/g, '&quot;')}" title="Lihat Foto Lokasi Tutup">
                            <i class="bi bi-exclamation-triangle-fill"></i> Foto Tutup
                        </button>
                        ${uploadBtn}
                    </div>`;
            } else {
                podCellHtml = `<div class="d-inline-flex align-items-center">${uploadBtn}</div>`;
            }
        }

        let statusBadgeHtml = `<span class="badge-pill badge-${s.statusClass} fw-normal">${s.status}</span>`;
        let trStyle = '';

        if (s.isKlienTutupApproved) {
            trStyle = 'style="background: #FEF2F2 !important; border-left: 4px solid #EF4444 !important;"';
            statusBadgeHtml = `<span class="badge bg-danger text-white fw-bold px-2 py-1"><i class="bi bi-x-circle me-1"></i> PENDING (KLIEN TUTUP)</span>`;
        } else if (s.isPendingApproval) {
            trStyle = 'style="background: #FFF7ED !important; border-left: 4px solid #F97316 !important;"';
            const approvalActions = canManage ? `
                <div class="d-flex gap-1 mt-1">
                    <button class="btn btn-xs btn-success py-0.5 px-2 fw-bold" style="font-size: 0.68rem;" onclick="approveDestinationPending('${s.tripId}', ${s.stopIndex})"><i class="bi bi-check me-1"></i>Setujui</button>
                    <button class="btn btn-xs btn-outline-danger py-0.5 px-2 fw-bold" style="font-size: 0.68rem;" onclick="rejectDestinationPending('${s.tripId}', ${s.stopIndex})"><i class="bi bi-x me-1"></i>Tolak</button>
                </div>` : '';
            statusBadgeHtml = `
                <span class="badge bg-warning text-dark fw-bold px-2 py-1 mb-1 d-block"><i class="bi bi-hourglass-split me-1"></i> APPROVAL PENDING</span>
                ${approvalActions}`;
        }

        const vType = (typeof getCourierVehicleType === 'function') ? getCourierVehicleType(s.courierId, s.carrier) : 'motor';
        const isDriver = (vType === 'mobil');
        let vehicleBadgeHtml = '';
        if (s.vehiclePlate) {
            const isGenap = isEvenPlate(s.vehiclePlate);
            const ganjilGenapLabel = isGenap ? 'Genap (Kuning Soft)' : 'Ganjil (Biru Soft)';
            const plateColor = isGenap ? '#854d0e' : '#1d4ed8';
            if (canManage) {
                vehicleBadgeHtml = `<div class="font-mono cursor-pointer mt-0.5" style="font-size: 11.5px; font-weight: 400; color: ${plateColor};" onclick="adminChangeTripVehicle('${s.tripId}', '${s.vehiclePlate}')" title="Klik untuk ganti armada mobil (Admin) - Plat ${ganjilGenapLabel}">${s.vehiclePlate}</div>`;
            } else {
                vehicleBadgeHtml = `<div class="font-mono mt-0.5" style="font-size: 11.5px; font-weight: 400; color: ${plateColor};">${s.vehiclePlate}</div>`;
            }
        } else if (isDriver && canManage) {
            vehicleBadgeHtml = `<div class="text-muted cursor-pointer mt-0.5" style="font-size: 11.5px; font-weight: 400;" onclick="adminChangeTripVehicle('${s.tripId}', '')" title="Klik untuk tentukan armada mobil (Admin)">+ Mobil</div>`;
        }

        const carrierAvatarUrl = (typeof getCourierPhoto === 'function') ? getCourierPhoto(s.courierId, s.carrier) : null;
        const carrierAvatarHtml = carrierAvatarUrl
            ? `<img src="${carrierAvatarUrl}" alt="" style="width:22px;height:22px;border-radius:50%;object-fit:cover;margin-right:6px;border:1px solid #cbd5e1;vertical-align:middle;" onerror="this.style.display='none'">`
            : '';

        const selectionCell = (!isKawanLama && window.BulkAssignment) ? `<td class="text-center"><input type="checkbox" class="form-check-input shipment-select m-0" style="width:14px;height:14px;cursor:pointer" aria-label="Pilih pengantaran ${escapeCourierText(s.destinationName)}" data-key="${escapeCourierText(BulkAssignment.keyOf(s))}" ${BulkAssignment.isSelected(s) ? 'checked' : ''} onchange="BulkAssignment.toggle(this.dataset.key, this.checked)"></td>` : '';
        const actionCellHtml = canManage ? `
                <div class="d-inline-flex gap-1 align-items-center">
                    <button type="button" class="wtrack-action-icon is-switch" onclick="openSwitchCourierModal('${s.tripId}', ${s.stopIndex}, '${s.carrier.replace(/'/g, "\\'")}', '${s.destinationName.replace(/'/g, "\\'")}', '${s.displayId}', '${s.courierId || ''}')" title="Switch / Ganti Kurir & Driver" aria-label="Switch Kurir">
                        <i class="bi bi-arrow-left-right"></i>
                    </button>
                    <button type="button" class="wtrack-action-icon is-delete" onclick="${localWorkflow ? `DispatchWorkflow.confirmUnassign(this,${localWorkflow.argument(workflowRef)})` : `deleteDestinationStop('${s.tripId}', ${s.stopIndex}, '${s.destinationName.replace(/'/g, "\\'")}')`}" title="Hapus Titik Pengantaran Ini" aria-label="Hapus Titik Pengantaran">
                        <i class="bi bi-trash"></i>
                    </button>
                </div>` : '<span class="text-muted extra-small">View</span>';
        const taskTypeBadgeHtml = s.taskType === 'tukar_faktur'
            ? `<span class="badge ms-1" style="background:#F3E8FF;color:#6B21A8;border:1px solid #D8B4FE;font-size:10px;font-weight:600;vertical-align:middle;" title="${escapeCourierText(s.fakturNote || 'Tukar Faktur')}">Tukar Faktur</span>`
            : '';
        rowsHtml.push(`<tr ${trStyle}>
            ${selectionCell}
            <td class="fw-normal text-muted extra-small text-nowrap" style="white-space: nowrap;">${s.dateStr}</td>
            <td class="fw-medium font-monospace text-dark text-nowrap" style="font-weight: 500 !important; font-size: 12.5px; white-space: nowrap;">${s.noSJ && s.noSJ !== '-' ? (s.sjDisplay || s.noSJ) : '<span class="text-muted">-</span>'}${taskTypeBadgeHtml}${s.sjIdentityNeedsReview ? '<div class="text-warning" style="font-family:var(--font-sans);font-size:11px;white-space:normal" title="Tautan SJ lama belum terverifikasi dengan tujuan ini. Periksa toko dan alamat pada SJ asli.">Periksa tujuan SJ</div>' : ''}</td>
            <td class="text-muted extra-small text-nowrap" style="white-space: nowrap;">${s.adminSJ && s.adminSJ !== '-' ? escHtml(s.adminSJ) : '<span class="text-muted">-</span>'}</td>
            <td>
                <div class="d-flex align-items-center gap-1"><div class="fw-medium text-dark text-truncate" style="max-width:200px" title="${escapeCourierText(s.customer || s.destinationName)}">${escHtml(s.customer || s.destinationName)}</div></div>
                ${s.pickupRecipient && localWorkflow ? `<small class="text-primary d-block">Diambil oleh: ${localWorkflow.escape(s.pickupRecipient)}</small>` : ''}
                ${s.pendingReason ? `<small class="text-danger extra-small d-block fw-bold" style="max-width:200px;white-space:normal"><i class="bi bi-exclamation-circle me-1"></i>${displayPendingReason}</small>` : ''}
            </td>
            <td class="recent-col-address" style="max-width:260px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                <div class="d-flex align-items-center gap-1">
                    <span class="text-truncate" style="max-width:220px;" title="${escapeCourierText(s.fullAddress)}">${displayAddress || '<span class="text-muted">-</span>'}</span>
                    ${editAddressButton}
                </div>
            </td>
            <td class="text-nowrap" style="white-space: nowrap;">${podCellHtml}</td>
            <td class="fw-normal text-dark text-nowrap" style="white-space: nowrap;"><div class="d-inline-flex align-items-center">${carrierAvatarHtml}<span>${escHtml(s.carrier)}</span></div>${vehicleBadgeHtml}</td>
            <td class="text-nowrap" style="white-space: nowrap;">${statusBadgeHtml}</td>
            <td class="text-nowrap" style="white-space: nowrap;"><small class="fw-normal text-secondary">${s.eta}</small></td>
            <td class="text-nowrap">
                ${actionCellHtml}
            </td>
        </tr>`);
    });

    const finalHtml = rowsHtml.join('');
    if (table.innerHTML !== finalHtml) {
        table.innerHTML = finalHtml;
    }
    if (window.BulkAssignment) BulkAssignment.update();
    updateGlobalStats();
}

function toggleRecentAddressColumn(force) {
    const grid = document.getElementById('recent-shipments-grid');
    if (!grid) return;
    const isCurrentlyShown = grid.classList.contains('show-address');
    const nextState = (typeof force === 'boolean') ? force : !isCurrentlyShown;
    grid.classList.toggle('show-address', nextState);

    const btn = document.getElementById('btn-toggle-recent-address');
    const label = document.getElementById('btn-toggle-recent-address-label');
    const checkbox = document.getElementById('recent-show-address');
    if (checkbox) checkbox.checked = nextState;
    if (btn) {
        if (nextState) {
            btn.classList.remove('btn-light');
            btn.classList.add('btn-primary', 'text-white');
            if (label) label.innerText = 'Sembunyikan Alamat';
        } else {
            btn.classList.remove('btn-primary', 'text-white');
            btn.classList.add('btn-light');
            if (label) label.innerText = 'Alamat';
        }
    }
}
window.toggleRecentAddressColumn = toggleRecentAddressColumn;

function resetRecentFilters() {
    window.VolumeComparison?.clearShipmentSelection?.(false);
    const sSearch = document.getElementById('recent-shipment-search');
    const sStatus = document.getElementById('recent-status-filter');
    const sCarrier = document.getElementById('recent-carrier-filter');
    const sTaskType = document.getElementById('recent-task-type-filter');
    const sDate = document.getElementById('recent-date-filter');
    const sStart = document.getElementById('recent-start-date');
    const sEnd = document.getElementById('recent-end-date');

    const todayStr = getLocalTodayDateString();

    if (sSearch) sSearch.value = "";
    if (sStatus) sStatus.value = "all";
    if (sCarrier) sCarrier.value = "all";
    if (sTaskType) {
        const lockedScope = (typeof getActiveTaskTypeScope === 'function') ? getActiveTaskTypeScope() : 'all';
        sTaskType.value = (sTaskType.disabled && lockedScope !== 'all') ? lockedScope : 'all';
    }
    if (sDate) sDate.value = "today";
    if (sStart) sStart.value = todayStr;
    if (sEnd) sEnd.value = todayStr;

    recentSortField = 'date';
    recentSortAsc = false;

    renderRecentShipments();
    showToast("Filter tabel dikembalikan ke Hari Ini.");
}

function adminChangeTripVehicle(tripId, currentPlate = '') {
    const trip = (allCurrentTrips || []).find(t => t.id === tripId || t.tripId === tripId);
    if (!trip) return alert("Data pengiriman tidak ditemukan!");

    const cId = trip.courierId || '';
    const cName = (typeof registeredUsers !== 'undefined' && registeredUsers[cId]) 
        ? registeredUsers[cId] 
        : (typeof getCourierDisplayName === 'function' ? getCourierDisplayName(cId) : cId);

    const tripIdEl = document.getElementById('change-vehicle-trip-id');
    const tripLabelEl = document.getElementById('change-vehicle-trip-label');
    const courierEl = document.getElementById('change-vehicle-courier-name');
    const selEl = document.getElementById('change-vehicle-select');

    if (tripIdEl) tripIdEl.value = tripId;
    if (tripLabelEl) tripLabelEl.innerText = tripId;
    if (courierEl) courierEl.innerText = cName;
    if (selEl) {
        selEl.value = currentPlate || trip.vehiclePlate || '';
        if (!selEl.value && (trip.vehicleType === 'mobil' || (typeof getCourierVehicleType === 'function' && getCourierVehicleType(cId, cName) === 'mobil'))) {
            const courierInfo = normalizeCourierIdentity(cId, cName);
            const found = COMPANY_FLEET_VEHICLES.find(v => v.driverCanonical === courierInfo.canonicalId);
            if (found) selEl.value = found.plate;
        }
    }

    const modalEl = document.getElementById('modal-change-trip-vehicle');
    if (modalEl && typeof bootstrap !== 'undefined') {
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        modal.show();
    }
}
window.adminChangeTripVehicle = adminChangeTripVehicle;

async function saveAdminChangedVehicle() {
    const tripId = document.getElementById('change-vehicle-trip-id')?.value;
    const plate = document.getElementById('change-vehicle-select')?.value || '';
    if (!tripId) return;

    const vObj = COMPANY_FLEET_VEHICLES.find(v => v.plate === plate);
    const vName = vObj ? vObj.name : (plate ? `Mobil ${plate}` : '');

    try {
        const activeDb = getDb();
        if (!activeDb) return alert("Database offline");

        const tripRef = activeDb.collection('trips').doc(tripId);
        const docSnap = await tripRef.get();
        if (!docSnap.exists) return alert("Trip tidak ditemukan!");

        const tripData = docSnap.data();
        const updatedDestinations = (tripData.destinations || []).map(d => ({
            ...d,
            vehiclePlate: plate,
            vehicleName: vName
        }));

        await tripRef.update({
            vehiclePlate: plate,
            vehicleName: vName,
            destinations: updatedDestinations
        });

        // Update local memory
        const localTrip = (allCurrentTrips || []).find(t => t.id === tripId || t.tripId === tripId);
        if (localTrip) {
            localTrip.vehiclePlate = plate;
            localTrip.vehicleName = vName;
            if (localTrip.destinations) {
                localTrip.destinations.forEach(d => {
                    d.vehiclePlate = plate;
                    d.vehicleName = vName;
                });
            }
        }

        const modalEl = document.getElementById('modal-change-trip-vehicle');
        if (modalEl && typeof bootstrap !== 'undefined') {
            const modal = bootstrap.Modal.getInstance(modalEl);
            if (modal) modal.hide();
        }

        renderRecentShipments();
        showToast(`Armada mobil untuk trip ${tripId.substring(0, 10)} berhasil ditentukan: ${plate || 'Tanpa Mobil'}`);
    } catch (e) {
        console.error("Gagal simpan armada mobil:", e);
        alert("Gagal menyimpan armada mobil: " + e.message);
    }
}
window.saveAdminChangedVehicle = saveAdminChangedVehicle;

function isPasarMingguManualUploadContext(tripId, stopIndex, locationName) {
    const isPmAdmin = (typeof isPasarMingguAdmin === 'function')
        && isPasarMingguAdmin(
            typeof currentUserRole !== 'undefined' ? currentUserRole : '',
            typeof currentUserBranchId !== 'undefined' ? currentUserBranchId : ''
        );
    const tripMeta = Array.isArray(allCurrentTrips) ? allCurrentTrips.find(t => t.id === tripId || t.tripId === tripId) : null;
    const isPmTrip = Boolean(
        tripMeta && window.PasarMingguScope && typeof window.PasarMingguScope.isPasarMingguBranch === 'function'
        && window.PasarMingguScope.isPasarMingguBranch(tripMeta.branchId)
    );
    let existingSjCount = 0;
    if (tripMeta && Array.isArray(tripMeta.destinations)) {
        const idx = (typeof DeliveryIdentity !== 'undefined')
            ? DeliveryIdentity.destinationIndex(tripMeta.destinations, { stopIndex, destination: locationName })
            : -1;
        const dest = idx >= 0 ? tripMeta.destinations[idx] : tripMeta.destinations.find(d => Number(d.stopIndex) === Number(stopIndex));
        if (dest) {
            existingSjCount = extractDestinationPhotos(dest, tripMeta).sjUrls.length;
        }
    }
    return { isPmUpload: isPmAdmin || isPmTrip, existingSjCount };
}

function updateManualUploadCategoryUi() {
    const tripId = document.getElementById('upload-modal-trip-id')?.value || '';
    const stopIndex = parseInt(document.getElementById('upload-modal-stop-index')?.value || '0', 10);
    const locationName = document.getElementById('upload-modal-location-name')?.innerText || '';
    const category = document.getElementById('upload-modal-category')?.value || 'sj';
    const fileEl = document.getElementById('upload-modal-file');
    const labelEl = document.getElementById('upload-modal-file-label');
    const hintEl = document.getElementById('upload-modal-file-hint');
    const { isPmUpload, existingSjCount } = isPasarMingguManualUploadContext(tripId, stopIndex, locationName);

    if (!isPmUpload) {
        if (fileEl) fileEl.multiple = true;
        if (labelEl) labelEl.textContent = '2. Pilih File Foto Bukti (JPEG / PNG, Bisa >1)';
        if (hintEl) { hintEl.textContent = ''; hintEl.classList.add('d-none'); }
        return;
    }

    if (category === 'item') {
        if (fileEl) {
            fileEl.multiple = false;
            fileEl.value = '';
        }
        if (labelEl) labelEl.textContent = '2. Pilih File Foto Barang (Maksimal 1 Foto)';
        if (hintEl) {
            hintEl.textContent = 'Pasar Minggu: Foto fisik barang maksimal 1 foto.';
            hintEl.classList.remove('d-none');
        }
    } else {
        if (fileEl) fileEl.multiple = true;
        if (labelEl) labelEl.textContent = '2. Pilih File Foto Surat Jalan (Maksimal 5 Foto)';
        if (hintEl) {
            hintEl.textContent = `Pasar Minggu: Maksimal 5 foto Surat Jalan (saat ini ${existingSjCount}/5).`;
            hintEl.classList.remove('d-none');
        }
    }
}
window.updateManualUploadCategoryUi = updateManualUploadCategoryUi;

function openManualUploadModal(tripId, stopIndex, locationName) {
    const tripIdEl = document.getElementById('upload-modal-trip-id');
    const stopIdxEl = document.getElementById('upload-modal-stop-index');
    const locNameEl = document.getElementById('upload-modal-location-name');
    const categoryEl = document.getElementById('upload-modal-category');
    const fileEl = document.getElementById('upload-modal-file');
    const statusEl = document.getElementById('upload-modal-status');

    if (tripIdEl) tripIdEl.value = tripId;
    if (stopIdxEl) stopIdxEl.value = stopIndex;
    if (locNameEl) locNameEl.innerText = locationName || "Destination Stop #" + stopIndex;
    if (categoryEl) categoryEl.value = "sj";
    if (fileEl) fileEl.value = "";
    if (statusEl) statusEl.innerText = "";
    updateManualUploadCategoryUi();

    const modalEl = document.getElementById('manualUploadModal');
    if (modalEl && typeof bootstrap !== 'undefined') {
        new bootstrap.Modal(modalEl).show();
    }
}

async function submitManualUploadPhoto() {
    const tripId = document.getElementById('upload-modal-trip-id')?.value;
    const stopIndex = parseInt(document.getElementById('upload-modal-stop-index')?.value || '0');
    const category = document.getElementById('upload-modal-category')?.value || 'sj';
    const files = document.getElementById('upload-modal-file')?.files;
    const statusEl = document.getElementById('upload-modal-status');
    const btn = document.getElementById('upload-modal-submit-btn');

    if (!tripId || !files || files.length === 0) return alert("Pilih minimal 1 file foto terlebih dahulu!");

    const fileList = Array.from(files);
    const totalFiles = fileList.length;
    const modalLocNameForCheck = document.getElementById('upload-modal-location-name')?.innerText || '';
    const { isPmUpload, existingSjCount } = isPasarMingguManualUploadContext(tripId, stopIndex, modalLocNameForCheck);
    if (isPmUpload && category === 'item' && totalFiles > 1) {
        return alert("Pasar Minggu: Foto fisik barang maksimal 1 foto.");
    }
    if (isPmUpload && category === 'sj' && (existingSjCount + totalFiles) > 5) {
        return alert(`Pasar Minggu: Maksimal 5 foto Surat Jalan per pengiriman (sudah ada ${existingSjCount}, sisa slot ${Math.max(0, 5 - existingSjCount)}).`);
    }

    if (btn) { 
        btn.disabled = true; 
        btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>MENGUNGGAH (${totalFiles} Foto)...`; 
    }
    if (statusEl) {
        statusEl.innerHTML = `<span class="text-primary"><i class="bi bi-arrow-repeat me-1"></i>Mengompresi dan mengunggah ${totalFiles} foto sekaligus...</span>`;
    }

    try {
        const activeDb = getDb();
        if (!activeDb) throw new Error("Firestore Database belum terhubung.");

        const tripMeta = Array.isArray(allCurrentTrips) ? allCurrentTrips.find(t => t.id === tripId) : null;
        const destList = Array.isArray(tripMeta?.destinations) ? tripMeta.destinations : [];
        const modalLocName = document.getElementById('upload-modal-location-name')?.innerText || '';
        const matchedIdx = (typeof DeliveryIdentity !== 'undefined' && destList.length)
            ? DeliveryIdentity.destinationIndex(destList, { stopIndex, destination: modalLocName })
            : -1;
        const matchedDest = matchedIdx >= 0 ? destList[matchedIdx] : destList.find(d => Number(d.stopIndex) === stopIndex);
        const customerName = matchedDest?.customer || matchedDest?.clientName || matchedDest?.locationName || tripMeta?.customer || tripMeta?.clientName || modalLocName;
        const latitude = matchedDest?.latitude ?? matchedDest?.lat ?? tripMeta?.latitude ?? tripMeta?.lat;
        const longitude = matchedDest?.longitude ?? matchedDest?.lng ?? tripMeta?.longitude ?? tripMeta?.lng;

        let doneCount = 0;
        const uploadPromises = fileList.map(async (file) => {
            const targetFile = await compressImageFile(file, 900, 0.65, {
                addTimestamp: category === 'sj' || category === 'item',
                customerName,
                latitude,
                longitude
            });
            const photoUrl = await uploadFileToCloudinaryOrFirebase(targetFile);
            doneCount++;
            if (statusEl) {
                statusEl.innerHTML = `<span class="text-info"><i class="bi bi-cloud-arrow-up me-1"></i>Foto ${doneCount} dari ${totalFiles} selesai diunggah...</span>`;
            }
            return photoUrl;
        });

        const results = await Promise.all(uploadPromises);
        const uploadedUrls = results.filter(u => u && typeof u === 'string' && u.trim().length > 0);

        if (uploadedUrls.length === 0) throw new Error("Gagal mengunggah foto. Silakan periksa koneksi internet Anda.");

        if (statusEl) {
            statusEl.innerHTML = `<span class="text-success"><i class="bi bi-check2-all me-1"></i>Menyimpan data stop ke Firestore...</span>`;
        }

        const tripDocRef = activeDb.collection('trips').doc(tripId);
        const tripSnap = await tripDocRef.get();

        if (tripSnap.exists) {
            const tData = tripSnap.data();
            const targetLocName = document.getElementById('upload-modal-location-name')?.innerText || '';

            const destinations = tData.destinations || [];
            const selectedIndex = DeliveryIdentity.destinationIndex(destinations, {stopIndex, destination: targetLocName});
            if (selectedIndex < 0) throw new Error('Titik pengiriman tidak ditemukan. Muat ulang daftar.');
            const updatedDests = destinations.map((d, index) => {
                const isMatch = index === selectedIndex;
                if (isMatch) {
                    let existingSjArr = [];
                    safeSplitPhotoUrls(d.proofPhotoSjItems).forEach(u => { if (u && !existingSjArr.includes(u)) existingSjArr.push(u); });
                    safeSplitPhotoUrls(d.proofPhotoSj).forEach(u => { if (u && !existingSjArr.includes(u)) existingSjArr.push(u); });
                    let existingItems = Array.isArray(d.proofPhotoItems) ? [...d.proofPhotoItems] : (typeof d.proofPhotoItems === 'string' && d.proofPhotoItems ? safeSplitPhotoUrls(d.proofPhotoItems) : []);

                    if (category === 'sj') {
                        uploadedUrls.forEach(u => { if (!existingSjArr.includes(u)) existingSjArr.push(u); });
                    } else if (category === 'item') {
                        if (isPmUpload) {
                            existingItems = [uploadedUrls[0]];
                        } else {
                            uploadedUrls.forEach(u => {
                                if (!existingItems.includes(u)) existingItems.push(u);
                            });
                        }
                    }

                    const existingSj = existingSjArr.join(',');
                    const combined = [];
                    existingSjArr.forEach(u => { if (u && !combined.includes(u)) combined.push(u); });
                    existingItems.forEach(u => { if (u && !combined.includes(u)) combined.push(u); });

                    return {
                        ...d,
                        status: "done",
                        completedTime: firebase.firestore.Timestamp.now(),
                        proofPhotoSj: existingSj,
                        proofPhotoSjItems: existingSjArr,
                        proofPhotoItems: existingItems,
                        proofPhotoUrl: combined.join(',')
                    };
                }
                return d;
            });

            const allDone = updatedDests.every(d => d.status === 'done' || (d.proofPhotoUrl && d.proofPhotoUrl.length > 0));
            const updateMap = { destinations: updatedDests };
            if (allDone) updateMap.status = "completed";
            else if (tData.status === "assigned" || tData.status === "accepted") updateMap.status = "in_progress";

            await tripDocRef.update(updateMap);

            showToast("✅ BUKTI FOTO BERHASIL DIUNGGAH! Status stop diperbarui ke Selesai.");
            const modalEl = document.getElementById('manualUploadModal');
            if (modalEl && typeof bootstrap !== 'undefined') {
                const bsModal = bootstrap.Modal.getInstance(modalEl);
                if (bsModal) bsModal.hide();
            }

            if (typeof renderRecentShipments === 'function') renderRecentShipments();
            if (typeof loadFullHistory === 'function' && document.getElementById('view-reports')?.classList.contains('active')) loadFullHistory();
        } else {
            throw new Error("Data pengiriman tidak ditemukan di Firestore.");
        }
    } catch(e) {
        console.error("Manual upload error:", e);
        alert("Gagal mengunggah foto: " + e.message);
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-upload me-2"></i> UNGGAH & SELESAIKAN STOP'; }
        if (statusEl) statusEl.innerText = "";
    }
}

function resolveDestinationRegion(destination = {}) {
    const normalize = value => typeof value === 'string'
        ? value.toLowerCase().replace(/[^a-z0-9\s,]/g, ' ').replace(/\s+/g, ' ').trim() : '';
    const address = normalize(destination.address || destination.fullAddress || destination.formattedAddress);
    const jakarta = [
        ['Jakarta Pusat', /\b(?:(?:jakarta|jkt|jak)\s*(?:pusat|pst)|jakpus|central jakarta)\b/],
        ['Jakarta Selatan', /\b(?:(?:jakarta|jkt|jak)\s*(?:selatan|sel)|jaksel|south jakarta)\b/],
        ['Jakarta Barat', /\b(?:(?:jakarta|jkt|jak)\s*(?:barat|bar)|jakbar|west jakarta)\b/],
        ['Jakarta Timur', /\b(?:(?:jakarta|jkt|jak)\s*(?:timur|tim)|jaktim|east jakarta)\b/],
        ['Jakarta Utara', /\b(?:(?:jakarta|jkt|jak)\s*(?:utara|ut)|jakut|north jakarta)\b/]
    ];
    const cities = [
        ...jakarta,
        ['Bekasi', /\b(?:bekasi|bks)\b/], ['Tangerang', /\b(?:tangerang|tangsel)\b/],
        ['Depok', /\bdepok\b/], ['Bogor', /\bbogor\b/], ['Karawang', /\bkarawang\b/],
        ['Cilegon', /\bcilegon\b/], ['Serang', /\bserang\b/], ['Bandung', /\bbandung\b/],
        ['Cikarang', /\b(?:cikarang|jababeka|deltamas)\b/]
    ];
    const find = text => cities.find(([, pattern]) => pattern.test(text))?.[0];
    const operationalRegion = region => region === 'Bekasi' && /\b(?:cikarang|jababeka|deltamas)\b/.test(address)
        ? 'Cikarang' : region;

    // Prefer the destination municipality over city names inside street/shop names.
    const municipalities = [...address.matchAll(/\b(?:kota(?: administrasi)?|kabupaten|kab)\s+([^,]+)/g)];
    for (const match of municipalities.reverse()) {
        const region = find(match[1]);
        if (region) return operationalRegion(region);
        // Other explicitly named Indonesian cities/regencies remain usable in reports.
        const name = match[1].split(/\b(?:kec|kecamatan|jawa|banten|indonesia)\b|\d/)[0].trim();
        if (name && name.split(' ').length <= 3) return name.replace(/\b\w/g, char => char.toUpperCase());
    }
    const explicitRegion = find(address);
    if (explicitRegion) return operationalRegion(explicitRegion);

    // Only qualified district names: 'Utara' or 'Barat' alone is not Jakarta.
    const districts = [
        ['Jakarta Pusat', /\b(?:gambir|menteng|senen|tanah abang|kemayoran|cempaka putih|johar baru|sawah besar)\b/],
        ['Jakarta Selatan', /\b(?:kebayoran baru|kebayoran lama|cilandak|tebet|mampang prapatan|pasar minggu|pesanggrahan|jagakarsa|setiabudi|pancoran)\b/],
        ['Jakarta Barat', /\b(?:cengkareng|grogol petamburan|kalideres|kebon jeruk|kembangan|palmerah|taman sari|tambora)\b/],
        ['Jakarta Timur', /\b(?:cakung|ciracas|duren sawit|jatinegara|kramat jati|makasar|matraman|pasar rebo|pulo gadung|pulogadung)\b/],
        ['Jakarta Utara', /\b(?:cilincing|kelapa gading|koja|pademangan|penjaringan|tanjung priok)\b/],
        ['Bekasi', /\b(?:rawalumbu|rawa lumbu|medan satria|bantar gebang|bantargebang|jatiasih|mustika jaya|mustikajaya|tambun|cibitung|jatibening)\b/],
        ['Cikarang', /\bcikarang\b/],
        ['Tangerang', /\b(?:serpong|ciputat|pamulang|karawaci|cikokol|cipondoh|balaraja|cikupa|tigaraksa|pagedangan)\b/],
        ['Bogor', /\b(?:cibinong|cileungsi|citeureup|gunung putri|dramaga|bojonggede)\b/],
        ['Depok', /\b(?:pancoran mas|sukmajaya|cilodong|cimanggis|tapos|cinere)\b/]
    ];
    const district = address.match(/\b(?:kec|kecamatan)\s+([^,]+)/)?.[1];
    const districtRegion = district && districts.find(([, pattern]) => pattern.test(district))?.[0];
    if (districtRegion) return districtRegion;
    const namedRegion = find(normalize(destination.locationName || destination.name));
    if (namedRegion) return namedRegion;
    // Never copy a trip-wide region to unrelated stops or guess from a province.
    if (!address) return find(normalize(destination.region)) || 'Belum teridentifikasi';
    return 'Belum teridentifikasi';
}
window.resolveDestinationRegion = resolveDestinationRegion;

async function exportRecentShipmentsToExcel() {
    const volumeSelection = window.VolumeComparison?.getShipmentSelection?.();
    const rawSearch = (document.getElementById('recent-shipment-search')?.value || "").toLowerCase().trim();
    const selectedStatus = document.getElementById('recent-status-filter')?.value || "all";
    const selectedCarrier = document.getElementById('recent-carrier-filter')?.value || "all";
    const selectedTaskType = document.getElementById('recent-task-type-filter')?.value || "all";
    const startDateVal = document.getElementById('recent-start-date')?.value;
    const endDateVal = document.getElementById('recent-end-date')?.value;

    const now = new Date();
    const todayDayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    let filterStartMs = 0;
    let filterEndMs = Infinity;

    if (startDateVal) {
        const parsed = parseDateBoundary(startDateVal, false);
        if (parsed !== null) filterStartMs = parsed;
    }
    if (endDateVal) {
        const parsed = parseDateBoundary(endDateVal, true);
        if (parsed !== null) filterEndMs = parsed;
    }

    if (!startDateVal && !endDateVal) {
        const selectedDateMode = document.getElementById('recent-date-filter')?.value || "today";
        if (selectedDateMode === "today" || !selectedDateMode) {
            filterStartMs = todayDayMs;
            filterEndMs = todayDayMs + (24 * 60 * 60 * 1000) - 1;
        } else if (selectedDateMode === "3days") {
            filterStartMs = todayDayMs - (2 * 24 * 60 * 60 * 1000);
            filterEndMs = todayDayMs + (24 * 60 * 60 * 1000) - 1;
        } else if (selectedDateMode === "7days") {
            filterStartMs = todayDayMs - (6 * 24 * 60 * 60 * 1000);
            filterEndMs = todayDayMs + (24 * 60 * 60 * 1000) - 1;
        } else if (selectedDateMode === "month") {
            filterStartMs = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
            filterEndMs = todayDayMs + (24 * 60 * 60 * 1000) - 1;
        } else if (selectedDateMode === "all") {
            filterStartMs = 0;
            filterEndMs = Infinity;
        }
    }

    const exportData = [];

    const scopedTripsForTable = typeof getScopedTrips === 'function' ? getScopedTrips(allCurrentTrips) : (allCurrentTrips || []);
    scopedTripsForTable.forEach(t => {
        if (!t || t.status === 'pool') return;
        if (typeof isTripInActiveBranch === 'function' && !isTripInActiveBranch(t)) {
            return;
        }
        if (selectedTaskType !== "all" && window.PasarMingguScope && typeof window.PasarMingguScope.matchesTaskTypeFilter === 'function') {
            if (!window.PasarMingguScope.matchesTaskTypeFilter(t, selectedTaskType)) return;
        }

        const courierIdStr = t.courierId || '';
        const cName = typeof getCourierDisplayName === 'function' ? getCourierDisplayName(courierIdStr) : (courierIdStr ? courierIdStr.substring(0, 8) : 'Unknown');
        const tripIdStr = String(t.id || t.tripId || '');
        const rawDigits = tripIdStr.replace('TRIP_', '').replace(/_[A-Z0-9]+$/, '');
        let tripIdShort = '';
        if (tripIdStr.startsWith('SJ-')) {
            tripIdShort = '#' + tripIdStr;
        } else if (rawDigits.includes('SJ-')) {
            tripIdShort = '#' + rawDigits;
        } else if (tripIdStr.startsWith('TRIP_')) {
            tripIdShort = '#' + (rawDigits.length > 6 ? rawDigits.substring(rawDigits.length - 6) : rawDigits);
        } else {
            tripIdShort = '#' + (tripIdStr.length > 6 ? tripIdStr.substring(tripIdStr.length - 6) : tripIdStr);
        }
        const rawTripMs = t.date?.seconds ? t.date.seconds * 1000 : (t.date ? new Date(t.date).getTime() : (t.assignedAt ? new Date(t.assignedAt).getTime() : (tripIdStr ? parseInt(tripIdStr.replace('TRIP_', '')) || 0 : 0)));
        const tripMs = isNaN(rawTripMs) ? 0 : rawTripMs;
        const tripDateStr = tripMs ? new Date(tripMs).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

        // Check Carrier Filter using identity normalization
        if (selectedCarrier !== "all") {
            const courierInfo = normalizeCourierIdentity(courierIdStr, cName);
            const filterInfo = normalizeCourierIdentity(selectedCarrier, "");
            if (courierIdStr !== selectedCarrier &&
                cName.toLowerCase() !== selectedCarrier.toLowerCase() &&
                courierInfo.canonicalId !== filterInfo.canonicalId) {
                return;
            }
        }

        // Check Date Filter using flexible range check
        if (!volumeSelection && filterStartMs > 0 && !isTripInDateRange(t, filterStartMs, filterEndMs)) {
            return;
        }

        const tableDestinations = t.destinations?.length ? t.destinations : [t];
        if (tableDestinations.length) {
            tableDestinations.forEach((d, idx) => {
                if (!d) return;
                const selectedVolumeRow = volumeSelection?.get(`${t.id || t.tripId}:${idx}`);
                if (volumeSelection && !selectedVolumeRow) return;

                const locName = d.locationName || d.clientName || d.customer || 'Destination';
                const fullAddress = d.address || '-';
                const stopIdx = d.stopIndex || (idx + 1);
                const uniqueShipmentId = `${tripIdShort}-${stopIdx}`;

                const photos = extractDestinationPhotos(d, t);
                const hasAnyPhoto = photos.allUrls.length > 0;
                const rawStatus = d.status || 'pending';
                const isKlienTutupApproved = (rawStatus === 'pending' && d.pendingReason && d.pendingReason.length > 0) || rawStatus === 'klien_tutup';
                const isPendingApproval = (rawStatus === 'pending_approval');
                const isDoneOrHasPhoto = selectedVolumeRow ? selectedVolumeRow.deliveredDestinations > 0 : (d.status === 'done' || d.status === 'completed' || d.status === 'delivered' || hasAnyPhoto);
                const status = selectedVolumeRow && !isDoneOrHasPhoto ? (d.status === 'arrived' ? 'in_progress' : (d.status || 'in_progress')) : isDoneOrHasPhoto ? 'completed' : (d.status === 'arrived' ? 'in_progress' : (isPendingApproval ? 'pending_approval' : (isKlienTutupApproved ? 'klien_tutup' : (d.status === 'returned' || d.status === 'failed' ? d.status : (t.status || 'pending')))));

                const searchableText = `${uniqueShipmentId} ${tripIdShort} ${tripIdStr} ${cName} ${locName} ${fullAddress} ${window.SJLinks?.label(d, t) || ''} ${status} ${d.pendingReason || ''} ${tripDateStr}`.toLowerCase();
                const terms = rawSearch.split(/\s+/).filter(x => x.length > 0);
                const matchSearch = !rawSearch || terms.every(term => {
                    const cleanTerm = term.replace('#', '');
                    return searchableText.includes(term) || searchableText.includes(cleanTerm);
                });

                // Export report always includes all statuses (completed, in_progress, pending, returned/failed, etc.)
                const matchStatus = true;

                if (matchSearch && matchStatus) {
                    const completedStr = formatCompletionWIB(destinationCompletionMs(d, t), true);
                    const vType = d.vehicleType || t.vehicleType || getCourierVehicleType(courierIdStr, cName);
                    const sjLabel = (window.SJLinks?.label(d, t) || (typeof getRealSJNumber === 'function' ? getRealSJNumber(d, t) : '') || d.sjNumber || d.noSJ || t.sjNumber || t.noSJ || '-').trim() || '-';

                    exportData.push({
                        "Tanggal": tripDateStr,
                        "NO Surat Jalan / NO DO": sjLabel,
                        "Courier": cName,
                        "Tipe Armada": vType === 'mobil' ? 'Mobil' : 'Motor',
                        "Destination Name": locName,
                        "Full Address": fullAddress,
                        "Status": status,
                        "Completed Time": completedStr,
                        "Pending Reason": d.pendingReason || '-',
                        "Region": resolveDestinationRegion(d),
                        "Proof Photo URL": photos.allUrls.length > 0 ? photos.allUrls.join(', ') : '-'
                    });
                }
            });
        }
    });

    if (exportData.length === 0) return alert("Tidak ada data pengantaran yang sesuai filter untuk diekspor!");

    const periodStr = (startDateVal && endDateVal) ? `${startDateVal} s/d ${endDateVal}` : (startDateVal ? `Mulai ${startDateVal}` : 'Semua Tanggal');
    const carrierLabel = selectedCarrier === 'all' ? 'Semua Personil' : (typeof getCourierDisplayName === 'function' ? getCourierDisplayName(selectedCarrier) : selectedCarrier);

    // Gunakan ExcelJS untuk styling profesional KOP dan tabel warna
    if (typeof ExcelJS !== 'undefined') {
        const workbook = new ExcelJS.Workbook();
        workbook.creator = "Wtrack Logistics";
        workbook.created = new Date();

        const sheet = workbook.addWorksheet("Recent_Shipments", {
            views: [{ showGridLines: true }]
        });

        // 1. Title Row (Row 1) - 12 Kolom (A1:L1)
        sheet.mergeCells('A1:L1');
        const titleCell = sheet.getCell('A1');
        titleCell.value = "LAPORAN HISTORIS PENGANTARAN LOGISTIK - WTRACK LOGISTICS";
        titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
        titleCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF1F4E79' } // Dark Navy
        };
        titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
        sheet.getRow(1).height = 26;

        // 2. Subtitle Row (Row 2)
        const completedCount = exportData.filter(r => r.Status === 'completed' || r.Status === 'done').length;
        const failedCount = exportData.filter(r => ['returned', 'failed', 'klien_tutup'].includes(r.Status)).length;
        const otherCount = exportData.length - completedCount - failedCount;
        sheet.mergeCells('A2:L2');
        const subCell = sheet.getCell('A2');
        subCell.value = `Periode: ${periodStr}  |  Kurir/Driver: ${carrierLabel}  |  Total: ${exportData.length} Titik (Selesai: ${completedCount} | Proses/Pending: ${otherCount} | Gagal/Retur: ${failedCount})`;
        subCell.font = { name: 'Calibri', size: 9.5, italic: true, bold: true, color: { argb: 'FF1F4E79' } };
        subCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFEBF3FA' } // Soft Ice Blue
        };
        subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
        subCell.border = {
            top: { style: 'thin', color: { argb: 'FF94A3B8' } },
            bottom: { style: 'thin', color: { argb: 'FF94A3B8' } }
        };
        sheet.getRow(2).height = 20;

        // Row 3: Blank separator
        sheet.getRow(3).height = 8;

        // 3. Header Row (Row 4) - Kolom Plat Mobil, Jam Sampai, Stop #, Shipment ID, Trip Full ID dihapus
        const headerRow = sheet.getRow(4);
        headerRow.height = 26;
        const headers = [
            "No", "Tanggal", "NO Surat Jalan / NO DO", "Kurir / Driver", "Tipe Armada", 
            "Tujuan / Toko", "Alamat Lengkap", "Status", 
            "Jam Selesai", "Alasan Pending / Catatan", "Bukti Foto PoD", "Region"
        ];
        headers.forEach((h, idx) => {
            const cell = headerRow.getCell(idx + 1);
            cell.value = h;
            cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FF1F4E79' }
            };
            cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
            cell.border = {
                top: { style: 'thin', color: { argb: 'FF1F4E79' } },
                left: { style: 'thin', color: { argb: 'FF94A3B8' } },
                bottom: { style: 'medium', color: { argb: 'FF0F2C59' } },
                right: { style: 'thin', color: { argb: 'FF94A3B8' } }
            };
        });

        const thinBorder = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        };

        exportData.forEach((rowItem, idx) => {
            const row = sheet.getRow(idx + 5);
            row.height = 22;
            const isEven = (idx % 2 === 0);
            const bgArgb = isEven ? 'FFFFFFFF' : 'FFF8FAFC';

            const rowVals = [
                idx + 1,
                rowItem.Tanggal,
                rowItem["NO Surat Jalan / NO DO"] || rowItem["No. SJ"] || '-',
                rowItem.Courier || rowItem["Kurir / Driver"] || '-',
                rowItem["Tipe Armada"],
                rowItem["Destination Name"] || rowItem["Tujuan / Toko"] || '-',
                rowItem["Full Address"] || rowItem["Alamat Lengkap"] || '-',
                rowItem.Status,
                rowItem["Completed Time"] || rowItem["Jam Selesai"] || '-',
                rowItem["Pending Reason"] || rowItem["Alasan Pending / Catatan"] || '-',
                rowItem["Proof Photo URL"] || rowItem["Bukti Foto PoD"] || '-',
                rowItem.Region
            ];

            rowVals.forEach((val, cIdx) => {
                const cell = row.getCell(cIdx + 1);
                cell.border = thinBorder;
                cell.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: bgArgb }
                };

                if (cIdx === 0) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF475569' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                } else if (cIdx === 1 || cIdx === 4 || cIdx === 8) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9, color: { argb: 'FF334155' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                } else if (cIdx === 2) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
                } else if (cIdx === 3) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF1E293B' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'left' };
                } else if (cIdx === 5) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
                } else if (cIdx === 6) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 8.5, color: { argb: 'FF475569' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
                } else if (cIdx === 7) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9, bold: true };
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                    if (val === 'completed' || val === 'done') {
                        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
                        cell.font.color = { argb: 'FF166534' };
                    } else if (val === 'in_progress' || val === 'arrived') {
                        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
                        cell.font.color = { argb: 'FF1E40AF' };
                    } else if (val === 'pending_approval' || val === 'klien_tutup') {
                        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
                        cell.font.color = { argb: 'FF92400E' };
                    }
                } else if (cIdx === 9) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 8.5, color: { argb: 'FF475569' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
                } else if (cIdx === 10) {
                    if (val && typeof val === 'string' && val.startsWith('http')) {
                        const photoArr = val.split(',').map(s => s.trim()).filter(Boolean);
                        cell.value = {
                            text: photoArr.length > 1 ? `📸 Lihat PoD (${photoArr.length} Foto)` : '📸 Lihat Foto PoD',
                            hyperlink: photoArr[0]
                        };
                        cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF1D4ED8' }, underline: true };
                    } else {
                        cell.value = '-';
                        cell.font = { name: 'Calibri', size: 8.5, italic: true, color: { argb: 'FF94A3B8' } };
                    }
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                } else if (cIdx === 11) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9, color: { argb: 'FF334155' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
                }
            });
        });

        sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: headers.length } };
        sheet.columns = [
            { width: 6 },   // No
            { width: 14 },  // Tanggal
            { width: 22 },  // NO Surat Jalan / NO DO
            { width: 22 },  // Kurir / Driver
            { width: 14 },  // Tipe Armada
            { width: 28 },  // Tujuan / Toko
            { width: 36 },  // Alamat Lengkap
            { width: 18 },  // Status
            { width: 16 },  // Jam Selesai
            { width: 28 },  // Alasan Pending / Catatan
            { width: 20 },  // Bukti Foto PoD
            { width: 22 }   // Region
        ];

        // ==========================================
        // SHEET 2: Ringkasan Pivot Kurir
        // ==========================================
        const sheetPivot = workbook.addWorksheet("Pivot_Kurir", {
            views: [{ showGridLines: true }]
        });

        // 1. Aggregation for Pivot
        const pivotMap = new Map();
        exportData.forEach(item => {
            const courierName = item.Courier || item["Kurir / Driver"] || 'Tanpa Kurir';
            if (!pivotMap.has(courierName)) {
                pivotMap.set(courierName, { courier: courierName, total: 0, sukses: 0, gagal: 0, pending: 0 });
            }
            const stat = pivotMap.get(courierName);
            stat.total++;
            const s = String(item.Status || '').toLowerCase().trim();
            if (s === 'completed' || s === 'done' || s === 'delivered') {
                stat.sukses++;
            } else if (s === 'returned' || s === 'failed' || s === 'klien_tutup') {
                stat.gagal++;
            } else {
                stat.pending++;
            }
        });

        const pivotRows = Array.from(pivotMap.values()).sort((a, b) => {
            if (b.total !== a.total) return b.total - a.total;
            return a.courier.localeCompare(b.courier);
        });

        // 2. Title Row (Row 1)
        sheetPivot.mergeCells('A1:F1');
        const pivotTitle = sheetPivot.getCell('A1');
        pivotTitle.value = "RINGKASAN PIVOT PENGANTARAN KURIR - WTRACK LOGISTICS";
        pivotTitle.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
        pivotTitle.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF1F4E79' }
        };
        pivotTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
        sheetPivot.getRow(1).height = 26;

        // 3. Subtitle Row (Row 2)
        sheetPivot.mergeCells('A2:F2');
        const pivotSub = sheetPivot.getCell('A2');
        pivotSub.value = `Periode: ${periodStr}  |  Total Kurir: ${pivotRows.length} Personil  |  Total Pengantaran: ${exportData.length} Titik`;
        pivotSub.font = { name: 'Calibri', size: 9.5, italic: true, bold: true, color: { argb: 'FF1F4E79' } };
        pivotSub.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFEBF3FA' }
        };
        pivotSub.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
        pivotSub.border = {
            top: { style: 'thin', color: { argb: 'FF94A3B8' } },
            bottom: { style: 'thin', color: { argb: 'FF94A3B8' } }
        };
        sheetPivot.getRow(2).height = 20;

        // Row 3: Blank separator
        sheetPivot.getRow(3).height = 8;

        // 4. Header Row (Row 4)
        const pivotHeaderRow = sheetPivot.getRow(4);
        pivotHeaderRow.height = 26;
        const pivotHeaders = ["No", "Nama Kurir", "Total Pengantaran", "Sukses", "Gagal", "Pending"];
        pivotHeaders.forEach((h, idx) => {
            const cell = pivotHeaderRow.getCell(idx + 1);
            cell.value = h;
            cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FF1F4E79' }
            };
            cell.alignment = { vertical: 'middle', horizontal: idx === 1 ? 'left' : 'center', wrapText: true };
            cell.border = {
                top: { style: 'thin', color: { argb: 'FF1F4E79' } },
                left: { style: 'thin', color: { argb: 'FF94A3B8' } },
                bottom: { style: 'medium', color: { argb: 'FF0F2C59' } },
                right: { style: 'thin', color: { argb: 'FF94A3B8' } }
            };
        });

        let sumTotal = 0, sumSukses = 0, sumGagal = 0, sumPending = 0;
        pivotRows.forEach((r, idx) => {
            sumTotal += r.total;
            sumSukses += r.sukses;
            sumGagal += r.gagal;
            sumPending += r.pending;

            const row = sheetPivot.getRow(idx + 5);
            row.height = 22;
            const isEven = (idx % 2 === 0);
            const bgArgb = isEven ? 'FFFFFFFF' : 'FFF8FAFC';

            const vals = [
                idx + 1,
                r.courier,
                r.total,
                r.sukses,
                r.gagal,
                r.pending
            ];

            vals.forEach((val, cIdx) => {
                const cell = row.getCell(cIdx + 1);
                cell.border = thinBorder;
                cell.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: bgArgb }
                };

                if (cIdx === 0) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF475569' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                } else if (cIdx === 1) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF1E293B' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'left' };
                } else if (cIdx === 2) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                } else if (cIdx === 3) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF166534' } };
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                } else if (cIdx === 4) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: val > 0 ? { argb: 'FF991B1B' } : { argb: 'FF64748B' } };
                    if (val > 0) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                } else if (cIdx === 5) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: val > 0 ? { argb: 'FF92400E' } : { argb: 'FF64748B' } };
                    if (val > 0) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                }
            });
        });

        // 5. Total Row at bottom
        const totalRowIdx = pivotRows.length + 5;
        const totalRow = sheetPivot.getRow(totalRowIdx);
        totalRow.height = 24;

        sheetPivot.mergeCells(`A${totalRowIdx}:B${totalRowIdx}`);
        const totalLabelCell = totalRow.getCell(1);
        totalLabelCell.value = "TOTAL KESELURUHAN";
        totalLabelCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
        totalLabelCell.alignment = { vertical: 'middle', horizontal: 'center' };
        totalLabelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
        totalLabelCell.border = {
            top: { style: 'medium', color: { argb: 'FF94A3B8' } },
            bottom: { style: 'double', color: { argb: 'FF0F2C59' } },
            left: { style: 'thin', color: { argb: 'FF94A3B8' } },
            right: { style: 'thin', color: { argb: 'FF94A3B8' } }
        };
        totalRow.getCell(2).border = totalLabelCell.border;

        const totalValues = [sumTotal, sumSukses, sumGagal, sumPending];
        totalValues.forEach((val, i) => {
            const cell = totalRow.getCell(i + 3);
            cell.value = val;
            cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
            cell.border = {
                top: { style: 'medium', color: { argb: 'FF94A3B8' } },
                bottom: { style: 'double', color: { argb: 'FF0F2C59' } },
                left: { style: 'thin', color: { argb: 'FF94A3B8' } },
                right: { style: 'thin', color: { argb: 'FF94A3B8' } }
            };
        });

        sheetPivot.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: 6 } };
        sheetPivot.columns = [
            { width: 6 },   // No
            { width: 28 },  // Nama Kurir
            { width: 20 },  // Total Pengantaran
            { width: 16 },  // Sukses
            { width: 16 },  // Gagal
            { width: 16 }   // Pending
        ];

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        const cleanName = `Wtrack_Recent_Shipments_${periodStr.replace(/[\/\s:]/g, '_')}.xlsx`;
        a.download = cleanName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        return;
    }

    // Fallback: SheetJS
    if (typeof XLSX !== 'undefined') {
        const wb = XLSX.utils.book_new();
        const wsDetail = XLSX.utils.json_to_sheet(exportData);
        XLSX.utils.book_append_sheet(wb, wsDetail, "Recent Shipments");

        const pivotMap = new Map();
        exportData.forEach(item => {
            const courierName = item.Courier || item["Kurir / Driver"] || 'Tanpa Kurir';
            if (!pivotMap.has(courierName)) {
                pivotMap.set(courierName, { "Nama Kurir": courierName, "Total Pengantaran": 0, "Sukses": 0, "Gagal": 0, "Pending": 0 });
            }
            const stat = pivotMap.get(courierName);
            stat["Total Pengantaran"]++;
            const s = String(item.Status || '').toLowerCase().trim();
            if (s === 'completed' || s === 'done' || s === 'delivered') stat["Sukses"]++;
            else if (s === 'returned' || s === 'failed' || s === 'klien_tutup') stat["Gagal"]++;
            else stat["Pending"]++;
        });
        const wsPivot = XLSX.utils.json_to_sheet(Array.from(pivotMap.values()));
        XLSX.utils.book_append_sheet(wb, wsPivot, "Pivot Kurir");

        XLSX.writeFile(wb, `Wtrack_Recent_Shipments_${periodStr.replace(/[\/\s:]/g, '_')}.xlsx`);
    }
}
window.exportRecentShipmentsToExcel = exportRecentShipmentsToExcel;

function reportTripSJNumbers(trip) {
    const values = new Set();
    const add = value => {
        const text = String(value || '').replace(/^#/, '').trim();
        if (text && text !== '-') values.add(text);
    };
    if (trip) {
        add(trip.noSJ);
        add(trip.sjNumber);
        window.SJLinks?.numbers(trip).forEach(add);
        (trip.destinations || []).forEach(destination => {
            if (!destination) return;
            add(destination.noSJ);
            add(destination.sjNumber);
            window.SJLinks?.numbers(destination).forEach(add);
        });
    }
    return [...values].join(', ') || '-';
}

function loadFullHistory() {
    let tbody = document.getElementById('report-history-body');
    const historyList = document.getElementById('history-list');

    if (!tbody && historyList) {
        historyList.innerHTML = `
            <div class="table-responsive">
                <table class="table table-hover align-middle m-0">
                    <thead class="bg-light">
                        <tr class="extra-small text-muted text-uppercase">
                            <th>Trip ID</th>
                            <th>No. SJ</th>
                            <th>Kurir / Driver</th>
                            <th>Progres Titik</th>
                            <th>Tanggal</th>
                            <th>Status</th>
                            <th>Aksi</th>
                        </tr>
                    </thead>
                    <tbody id="report-history-body"></tbody>
                </table>
            </div>`;
        tbody = document.getElementById('report-history-body');
    }

    if (!tbody) return;
    tbody.innerHTML = '';

    const startVal = document.getElementById('rep-start-date')?.value;
    const endVal = document.getElementById('rep-end-date')?.value;
    const courierVal = document.getElementById('rep-courier-filter')?.value || 'all';
    const statusVal = document.getElementById('rep-status-filter')?.value || 'all';

    let filtered = allCurrentTrips || [];

    if (startVal || endVal) {
        const startMs = startVal ? new Date(startVal).setHours(0,0,0,0) : 0;
        const endMs = endVal ? new Date(endVal).setHours(23,59,59,999) : Infinity;

        filtered = filtered.filter(t => {
            return isTripInDateRange(t, startMs, endMs);
        });
    }

    if (courierVal !== 'all') {
        filtered = filtered.filter(t => {
            const courierInfo = normalizeCourierIdentity(t.courierId || '', '');
            const filterInfo = normalizeCourierIdentity(courierVal, '');
            return t.courierId === courierVal || courierInfo.canonicalId === filterInfo.canonicalId;
        });
    }

    if (statusVal !== 'all') {
        filtered = filtered.filter(t => t.status === statusVal);
    }

    lastLoadedHistory = filtered;

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="text-center py-4 text-muted extra-small">Tidak ada riwayat pengantaran sesuai filter.</td></tr>`;
        return;
    }

    filtered.forEach(t => {
        const cName = registeredUsers[t.courierId] || (typeof getCourierDisplayName === 'function' ? getCourierDisplayName(t.courierId) : t.courierId.substring(0,8));
        const dateStr = t.date ? new Date(t.date.seconds * 1000).toLocaleString('id-ID') : '-';
        const totalStops = t.destinations ? t.destinations.length : 1;
        const doneStops = t.destinations ? t.destinations.filter(d => d.status === 'done' || d.proofPhotoUrl).length : (t.status === 'completed' ? 1 : 0);

        tbody.innerHTML += `<tr>
            <td class="fw-bold">${(t.id || '').substring(0,12)}</td>
            <td class="font-monospace" style="font-size: 11.5px; white-space: nowrap;" title="${reportTripSJNumbers(t)}">${reportTripSJNumbers(t)}</td>
            <td>${cName}</td>
            <td><span class="fw-bold">${doneStops}</span> / ${totalStops} Titik</td>
            <td>${dateStr}</td>
            <td><span class="badge bg-dark">${(t.status || 'pending').toUpperCase()}</span></td>
            <td>
                <button type="button" class="wtrack-action-icon is-delete" onclick="deleteTrip('${t.id}')" title="Hapus Riwayat" aria-label="Hapus Riwayat">
                    <i class="bi bi-trash"></i>
                </button>
            </td>
        </tr>`;
    });
}
window.loadFullHistory = loadFullHistory;

async function exportFullReportsToExcel() {
    let listToExport = lastLoadedHistory;
    if (!listToExport || listToExport.length === 0) {
        const startVal = document.getElementById('rep-start-date')?.value;
        const endVal = document.getElementById('rep-end-date')?.value;
        if (startVal || endVal) {
            const startMs = startVal ? new Date(startVal).setHours(0,0,0,0) : 0;
            const endMs = endVal ? new Date(endVal).setHours(23,59,59,999) : Infinity;
            listToExport = (allCurrentTrips || []).filter(t => isTripInDateRange(t, startMs, endMs));
        } else {
            listToExport = allCurrentTrips || [];
        }
    }

    if (!listToExport || listToExport.length === 0) {
        return alert("Tidak ada data laporan untuk diekspor!");
    }

    const exportData = [];
    listToExport.forEach(t => {
        if (!t) return;
        const courierIdStr = t.courierId || '';
        const cName = registeredUsers[courierIdStr] || (typeof getCourierDisplayName === 'function' ? getCourierDisplayName(courierIdStr) : (courierIdStr ? courierIdStr.substring(0,8) : 'Unknown'));
        const dateStr = t.date?.seconds ? new Date(t.date.seconds * 1000).toLocaleString('id-ID') : '-';
        const vType = t.vehicleType || getCourierVehicleType(courierIdStr, cName);
        const vPlate = t.vehiclePlate || '-';

        if (t.destinations && t.destinations.length > 0) {
            t.destinations.forEach((d, idx) => {
                if (!d) return;
                exportData.push({
                    "Trip ID": t.id || t.tripId || '-',
                    "No. SJ": window.SJLinks?.label(d, t) || d.sjNumber || d.noSJ || t.sjNumber || t.noSJ || '-',
                    "Courier": cName,
                    "Tipe Armada": vType === 'mobil' ? 'Mobil' : 'Motor',
                    "Plat Mobil": d.vehiclePlate || vPlate,
                    "Date": dateStr,
                    "Stop Index": d.stopIndex || (idx + 1),
                    "Location Name": d.locationName || 'TBD',
                    "Address": d.address || '-',
                    "Stop Status": d.status || 'pending',
                    "Trip Status": t.status || '-',
                    "Region": resolveDestinationRegion(d),
                    "Proof URL": d.proofPhotoUrl || d.proofPhotoSj || '-'
                });
            });
        }
    });

    if (exportData.length === 0) {
        return alert("Tidak ada rincian destinasi pengiriman untuk diekspor!");
    }

    // Gunakan ExcelJS untuk format executive styled
    if (typeof ExcelJS !== 'undefined') {
        const workbook = new ExcelJS.Workbook();
        workbook.creator = "Wtrack Logistics";
        workbook.created = new Date();

        const sheet = workbook.addWorksheet("Full_Reports", {
            views: [{ showGridLines: true }]
        });

        // 1. Title Row
        sheet.mergeCells('A1:M1');
        const titleCell = sheet.getCell('A1');
        titleCell.value = "LAPORAN LENGKAP PENGIRIMAN LOGISTIK - WTRACK";
        titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
        titleCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF1F4E79' }
        };
        titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
        sheet.getRow(1).height = 26;

        // 2. Subtitle Row
        sheet.mergeCells('A2:M2');
        const subCell = sheet.getCell('A2');
        subCell.value = `Total Pengiriman: ${exportData.length} Titik  |  Dihasilkan Otomatis dari Database Terintegrasi Wtrack`;
        subCell.font = { name: 'Calibri', size: 9.5, italic: true, bold: true, color: { argb: 'FF1F4E79' } };
        subCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFEBF3FA' }
        };
        subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
        subCell.border = {
            top: { style: 'thin', color: { argb: 'FF94A3B8' } },
            bottom: { style: 'thin', color: { argb: 'FF94A3B8' } }
        };
        sheet.getRow(2).height = 20;

        // Row 3: Blank separator
        sheet.getRow(3).height = 8;

        // Header Row (Row 4)
        const headerRow = sheet.getRow(4);
        headerRow.height = 26;
        const headers = ["No", "Trip ID", "No. SJ", "Kurir / Driver", "Armada", "Plat Mobil", "Tanggal", "Stop #", "Tujuan / Toko", "Alamat Lengkap", "Status Stop", "Bukti Foto PoD", "Region"];
        headers.forEach((h, idx) => {
            const cell = headerRow.getCell(idx + 1);
            cell.value = h;
            cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FF1F4E79' }
            };
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            cell.border = {
                top: { style: 'thin', color: { argb: 'FF1F4E79' } },
                left: { style: 'thin', color: { argb: 'FF94A3B8' } },
                bottom: { style: 'medium', color: { argb: 'FF0F2C59' } },
                right: { style: 'thin', color: { argb: 'FF94A3B8' } }
            };
        });

        const thinBorder = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        };

        exportData.forEach((rowItem, idx) => {
            const row = sheet.getRow(idx + 5);
            row.height = 22;
            const isEven = (idx % 2 === 0);
            const bgArgb = isEven ? 'FFFFFFFF' : 'FFF8FAFC';

            const rowVals = [
                idx + 1,
                rowItem["Trip ID"],
                rowItem["No. SJ"],
                rowItem.Courier,
                rowItem["Tipe Armada"],
                rowItem["Plat Mobil"],
                rowItem.Date,
                rowItem["Stop Index"],
                rowItem["Location Name"],
                rowItem.Address,
                rowItem["Stop Status"],
                rowItem["Proof URL"],
                rowItem.Region
            ];

            rowVals.forEach((val, cIdx) => {
                const cell = row.getCell(cIdx + 1);
                cell.border = thinBorder;
                cell.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: bgArgb }
                };

                if (cIdx === 0) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF475569' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                } else if (cIdx === 1 || cIdx === 2 || cIdx === 4 || cIdx === 5 || cIdx === 6 || cIdx === 7) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9, color: { argb: 'FF334155' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                } else if (cIdx === 3) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF1E293B' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'left' };
                } else if (cIdx === 8) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
                } else if (cIdx === 9) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 8.5, color: { argb: 'FF475569' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
                } else if (cIdx === 10) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9, bold: true };
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                    if (val === 'completed' || val === 'done') {
                        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
                        cell.font.color = { argb: 'FF166534' };
                    } else {
                        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
                        cell.font.color = { argb: 'FF92400E' };
                    }
                } else if (cIdx === 11) {
                    const firstPhoto = safeSplitPhotoUrls(val)[0];
                    if (firstPhoto && firstPhoto.startsWith('http')) {
                        cell.value = {
                            text: '📸 Lihat Foto PoD',
                            hyperlink: firstPhoto
                        };
                        cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF1D4ED8' }, underline: true };
                    } else if (firstPhoto && firstPhoto.startsWith('data:image')) {
                        cell.value = '📸 Foto Tersimpan (Base64)';
                        cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF166534' } };
                    } else {
                        cell.value = '-';
                        cell.font = { name: 'Calibri', size: 8.5, italic: true, color: { argb: 'FF94A3B8' } };
                    }
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                } else if (cIdx === 12) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9, color: { argb: 'FF334155' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
                }
            });
        });

        sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: headers.length } };
        sheet.columns = [
            { width: 6 },   // No
            { width: 22 },  // Trip ID
            { width: 22 },  // No. SJ
            { width: 22 },  // Kurir
            { width: 14 },  // Armada
            { width: 16 },  // Plat Mobil
            { width: 20 },  // Tanggal
            { width: 8 },   // Stop #
            { width: 28 },  // Tujuan
            { width: 36 },  // Alamat
            { width: 16 },  // Status
            { width: 20 },  // Foto
            { width: 22 }   // Region
        ];

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `Wtrack_Full_Report_${new Date().toISOString().slice(0,10)}.xlsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        return;
    }

    if (typeof XLSX !== 'undefined') {
        const ws = XLSX.utils.json_to_sheet(exportData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Full Reports");
        XLSX.writeFile(wb, `Wtrack_Full_Report_${new Date().toISOString().slice(0,10)}.xlsx`);
    }
}
window.exportFullReportsToExcel = exportFullReportsToExcel;
window.exportToExcel = exportFullReportsToExcel;

async function clearAllHistory() {
    if (!confirm("Hapus SELURUH riwayat pengantaran? Tindakan ini tidak bisa dibatalkan.")) return;
    if (!confirm("APAKAH ANDA YAKIN? Semua data pengantaran akan hilang selamanya.")) return;

    try {
        const activeDb = getDb();
        if (!activeDb) return;
        const snap = await activeDb.collection('trips').get();
        if (snap.empty) return showToast("Tidak ada riwayat untuk dihapus.");

        const batch = activeDb.batch();
        snap.forEach(doc => batch.delete(doc.ref));
        await batch.commit();

        showToast("Semua riwayat berhasil dikosongkan.");
        loadFullHistory();
    } catch (e) {
        alert("Gagal menghapus riwayat: " + e.message);
    }
}

async function importClientsFromExcel() {
    if (window.CustomerMaster) return window.CustomerMaster.importFile(document.getElementById('client-excel-file'));
    if (typeof XLSX === 'undefined') return alert("SheetJS library not loaded!");
    const fileInput = document.getElementById('client-excel-file');
    const file = fileInput?.files?.[0];
    if (!file) return alert("Please select an Excel file first!");

    const progress = document.getElementById('import-progress');
    const status = document.getElementById('import-status');
    const progressBar = progress?.querySelector('.progress-bar');
    progress?.classList.remove('d-none');
    if (status) status.innerText = "Membaca file Excel...";

    const reader = new FileReader();
    reader.onerror = () => {
        const message = 'File Excel tidak dapat dibaca.';
        if (status) status.innerText = message;
        alert(message);
    };
    reader.onload = async event => {
        try {
            const workbook = XLSX.read(new Uint8Array(event.target.result), {type: 'array'});
            const sheet = workbook.Sheets[workbook.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json(sheet, {defval: ''});
            if (!rows.length) throw new Error('File Excel kosong.');

            const importedByName = new Map();
            const readValue = (row, aliases) => {
                const normalized = new Map(Object.entries(row).map(([key, value]) => [
                    String(key).toLowerCase().replace(/[^a-z0-9]/g, ''),
                    value
                ]));
                for (const alias of aliases) {
                    const value = normalized.get(alias.toLowerCase().replace(/[^a-z0-9]/g, ''));
                    if (value !== undefined && String(value).trim()) return String(value).trim();
                }
                return '';
            };

            rows.forEach(row => {
                const name = readValue(row, ['Nama customer', 'Customer', 'Customer Name', 'Name', 'Nama']);
                if (!name) return;
                const key = normalizeCustomerKey(name);
                if (!key) return;
                const previous = importedByName.get(key) || {};
                importedByName.set(key, {
                    ...previous,
                    name,
                    adminSJ: readValue(row, ['Admin SJ', 'Admin Surat Jalan', 'Admin']) || previous.adminSJ || '',
                    address: readValue(row, ['Alamat SJ', 'Alamat Kirim', 'Alamat', 'Address']) || previous.address || '',
                    region: readValue(row, ['Region', 'Wilayah', 'Area']) || previous.region || ''
                });
            });
            if (!importedByName.size) {
                throw new Error('Tidak ada nama customer yang valid. Pastikan kolom "Nama customer" tersedia.');
            }

            const localSandbox = !!window.WTRACK_LOCAL_SANDBOX;
            const activeDb = localSandbox ? null : getDb();
            if (!localSandbox && !activeDb) throw new Error('Database tidak terhubung.');

            let existingClients = [];
            if (localSandbox) {
                existingClients = JSON.parse(localStorage.getItem('wtrack_local_clients') || '[]');
                if (!Array.isArray(existingClients)) throw new Error('Database customer lokal tidak valid.');
            } else {
                const snapshot = await activeDb.collection('clients').get();
                snapshot.forEach(doc => existingClients.push({...doc.data(), id: doc.id}));
            }
            const existingByName = new Map();
            existingClients.forEach(client => {
                const key = normalizeCustomerKey(client.name);
                if (key && !existingByName.has(key)) existingByName.set(key, client);
            });

            const records = [...importedByName.entries()].map(([key, imported]) => {
                const existing = existingByName.get(key) || {};
                return {
                    id: existing.id || customerDocumentId(imported.name),
                    name: imported.name,
                    adminSJ: imported.adminSJ || existing.adminSJ || '',
                    address: imported.address || existing.address || '',
                    region: imported.region || existing.region || '',
                    latitude: existing.latitude ?? 0,
                    longitude: existing.longitude ?? 0,
                    ...(existing.createdAt ? {createdAt: existing.createdAt} : {})
                };
            });
            const mergedClients = new Map(existingClients.map(client => [
                client.id || customerDocumentId(client.name),
                {...client, id: client.id || customerDocumentId(client.name)}
            ]));
            records.forEach(record => mergedClients.set(record.id, record));
            const refreshedClients = [...mergedClients.values()];

            if (localSandbox) {
                localStorage.setItem('wtrack_local_clients', JSON.stringify(refreshedClients));
            } else {
                const chunkSize = 450;
                for (let start = 0; start < records.length; start += chunkSize) {
                    const batch = activeDb.batch();
                    records.slice(start, start + chunkSize).forEach(record => {
                        const payload = {
                            name: record.name,
                            adminSJ: record.adminSJ,
                            updatedAt: firebase.firestore.Timestamp.now()
                        };
                        if (record.address) payload.address = record.address;
                        if (record.region) payload.region = record.region;
                        if (record.latitude) payload.latitude = record.latitude;
                        if (record.longitude) payload.longitude = record.longitude;
                        if (!existingByName.has(normalizeCustomerKey(record.name))) {
                            payload.createdAt = firebase.firestore.Timestamp.now();
                        }
                        batch.set(activeDb.collection('clients').doc(record.id), payload, {merge: true});
                    });
                    await batch.commit();
                    const imported = Math.min(start + chunkSize, records.length);
                    if (progressBar) progressBar.style.width = `${Math.round(imported / records.length * 100)}%`;
                    if (status) status.innerText = `Menyimpan customer: ${imported}/${records.length}`;
                }
            }

            cachedAllClients = refreshedClients;
            if (progressBar) progressBar.style.width = '100%';
            if (status) status.innerText = `Berhasil menyinkronkan ${records.length} customer.`;
            fileInput.value = '';
            showToast(`Database customer diperbarui: ${records.length} customer.`);
            const regEl = document.getElementById('region-filter');
            await loadClientsByRegion(regEl ? regEl.value : "", true);
            setTimeout(() => progress?.classList.add('d-none'), 2000);
        } catch (error) {
            console.error('Gagal mengimpor database customer:', error);
            if (status) status.innerText = `Gagal mengimpor: ${error.message}`;
            alert(`Gagal mengimpor database customer: ${error.message}`);
        }
    };
    reader.readAsArrayBuffer(file);
}

function getTrackingConfigBranchScope() {
    const active = (typeof getActiveBranchId === 'function') ? String(getActiveBranchId() || '').toLowerCase().trim() : 'all';
    if (!active || active === 'all' || active === 'pusat') return 'pusat';
    return (typeof normalizeAppBranchId === 'function') ? normalizeAppBranchId(active, 'pusat') : active;
}
window.getTrackingConfigBranchScope = getTrackingConfigBranchScope;

function getTrackingConfigBranchLabel(branchKey) {
    if (branchKey === 'cikokol') return 'Cikokol';
    if (branchKey === 'pasar_minggu') return 'Pasar Minggu';
    if (branchKey === 'pusat') return 'Pusat';
    return String(branchKey || 'Pusat').replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function resolveBranchTrackingConfig(data, branchKey) {
    const doc = data && typeof data === 'object' ? data : {};
    if (doc.branches && typeof doc.branches === 'object' && doc.branches[branchKey] && typeof doc.branches[branchKey] === 'object') {
        return doc.branches[branchKey];
    }
    if (branchKey === 'pusat') return doc;
    return {};
}
window.resolveBranchTrackingConfig = resolveBranchTrackingConfig;

function applyTrackingConfigToForm(data) {
    window._lastTrackingConfigDoc = (data && typeof data === 'object') ? data : {};
    const branchKey = getTrackingConfigBranchScope();
    const branchLabel = getTrackingConfigBranchLabel(branchKey);
    const branchData = resolveBranchTrackingConfig(window._lastTrackingConfigDoc, branchKey);

    const cfgIntervalEl = document.getElementById('cfg-interval');
    const cfgGeofenceEl = document.getElementById('cfg-geofence');

    if (cfgIntervalEl) {
        if (branchData.intervalMs) {
            const mins = Math.round(branchData.intervalMs / (60 * 1000));
            cfgIntervalEl.value = mins > 0 ? mins : 1;
        } else {
            cfgIntervalEl.value = 1;
        }
    }

    if (cfgGeofenceEl) {
        const rawGeo = parseFloat(branchData.geofenceRadius);
        const legacyDist = parseFloat(branchData.minDistance);
        const val = (Number.isFinite(rawGeo) && rawGeo >= 200)
            ? rawGeo
            : ((Number.isFinite(legacyDist) && legacyDist >= 200) ? legacyDist : 200);
        cfgGeofenceEl.value = val;
    }

    const viewSettings = document.getElementById('view-settings');
    if (viewSettings) {
        let badge = document.getElementById('cfg-branch-scope-badge');
        if (!badge) {
            const titleEl = viewSettings.querySelector('h6');
            if (titleEl && titleEl.parentElement) {
                badge = document.createElement('span');
                badge.id = 'cfg-branch-scope-badge';
                badge.className = 'badge bg-primary-subtle text-primary border border-primary-subtle ms-2';
                badge.style.fontSize = '0.68rem';
                badge.style.fontWeight = '700';
                titleEl.appendChild(badge);
            }
        }
        if (badge) {
            badge.textContent = `Cabang ${branchLabel}`;
        }
    }
}
window.applyTrackingConfigToForm = applyTrackingConfigToForm;

function initTrackingConfigListener() {
    const activeDb = getDb();
    if (!activeDb) {
        setTimeout(initTrackingConfigListener, 500);
        return;
    }

    activeDb.collection('config').doc('tracking').onSnapshot(snap => {
        applyTrackingConfigToForm(snap?.data() || {});
        if (typeof updateMapMarkers === 'function') updateMapMarkers(activeFilter);
        if (typeof refreshAllMonitorData === 'function') refreshAllMonitorData({ telemetryOnly: true });
    }, err => {
        console.warn("Config listener error:", err);
    });
}
initTrackingConfigListener();

async function updateConfig() {
    const activeDb = getDb();
    if (!activeDb) return alert("Firebase database belum siap.");

    const minsInput = document.getElementById('cfg-interval');
    const geofenceInput = document.getElementById('cfg-geofence');

    let mins = parseFloat(minsInput?.value || "1");
    let geofence = parseFloat(geofenceInput?.value || "200");

    if (isNaN(mins) || mins < 1) mins = 1;
    if (isNaN(geofence) || geofence < 200) {
        geofence = 200;
    }

    if (minsInput) minsInput.value = mins;
    if (geofenceInput) geofenceInput.value = geofence;

    const intervalMs = mins * 60 * 1000;
    const branchKey = getTrackingConfigBranchScope();
    const branchLabel = getTrackingConfigBranchLabel(branchKey);
    const updatedAt = firebase.firestore.Timestamp.now();
    const branchPayload = {
        intervalMs: intervalMs,
        geofenceRadius: geofence,
        trackingMinDistance: 20,
        updatedAt: updatedAt
    };

    try {
        // Pusat also writes legacy top-level fields for backward compatibility (with minDistance decoupled at 20m);
        // non-Pusat branches ONLY write under branches.<branchKey> so they never affect Pusat or other branches.
        const writeDoc = (branchKey === 'pusat')
            ? {
                intervalMs: intervalMs,
                geofenceRadius: geofence,
                trackingMinDistance: 20,
                minDistance: 20,
                updatedAt: updatedAt,
                branches: { pusat: branchPayload }
            }
            : {
                branches: { [branchKey]: branchPayload }
            };

        await activeDb.collection('config').doc('tracking').set(writeDoc, { merge: true });

        showToast(`Konfigurasi Cabang ${branchLabel} tersimpan: ${mins} Menit / ${geofence} Meter.`);
    } catch (e) {
        alert("Gagal menyimpan konfigurasi: " + e.message);
    }
}
window.updateConfig = updateConfig;

async function resetConfigToDefault() {
    const branchKey = getTrackingConfigBranchScope();
    const branchLabel = getTrackingConfigBranchLabel(branchKey);
    if (!confirm(`Atur ulang konfigurasi Cabang ${branchLabel} ke Default (1 Menit Realtime & 200 Meter)?`)) return;

    const cfgIntervalEl = document.getElementById('cfg-interval');
    const cfgGeofenceEl = document.getElementById('cfg-geofence');

    if (cfgIntervalEl) cfgIntervalEl.value = 1;
    if (cfgGeofenceEl) cfgGeofenceEl.value = 200;

    await updateConfig();
}
window.resetConfigToDefault = resetConfigToDefault;

async function publishUpdateAuto() {
    const activeDb = getDb();
    if (!activeDb) return alert("Firebase belum siap.");
    const v = document.getElementById('upd-version').value, f = document.getElementById('upd-file').files[0];
    if (!v) return alert("Masukkan Version Code terlebih dahulu (contoh: 10)!");

    const prog = document.getElementById('upd-progress');
    const bar = prog ? prog.querySelector('.progress-bar') : null;
    if (prog) prog.classList.remove('d-none');
    if (bar) bar.style.width = '30%';

    try {
        let downloadUrl = "";

        if (f) {
            if (f.name.toLowerCase().endsWith('.apk') || (f.type && f.type.includes('android'))) {
                // APK is pre-hosted on Vercel assets CDN for instant 0ms deployment!
                downloadUrl = window.location.origin + "/assets/" + f.name;
                if (bar) bar.style.width = '80%';
            } else {
                if (bar) bar.style.width = '50%';
                downloadUrl = await uploadFileToCloudinaryOrFirebase(f);
                if (bar) bar.style.width = '80%';
            }
        }

        if (!downloadUrl) {
            downloadUrl = window.location.origin + "/assets/KurirKita_v10.apk";
        }

        if (bar) bar.style.width = '100%';

        await activeDb.collection('config').doc('app_status').set({
            versionCode: parseInt(v),
            downloadUrl: downloadUrl,
            updatedAt: firebase.firestore.Timestamp.now()
        }, { merge: true });

        showToast("✅ Berhasil mempublikasikan pembaruan APK (Versi " + v + ")!");
        setTimeout(() => {
            if (prog) prog.classList.add('d-none');
        }, 800);
    } catch (e) {
        console.error("Publish Update Error:", e);
        if (prog) prog.classList.add('d-none');
        alert("Gagal mempublikasikan pembaruan: " + e.message);
    }
}

function loadChatList(filter = "") {
    const container = document.getElementById('chat-list-container') || document.getElementById('chat-courier-list');
    if (!container) return;
    container.innerHTML = '';

    let totalCouriersInBranch = 0;

    for (const id in registeredUsers) {
        if (!isCourierUser(id)) continue;
        if (typeof isCourierInActiveBranch === 'function' && !isCourierInActiveBranch(id)) continue;

        totalCouriersInBranch++;
        const name = registeredUsers[id];
        if (filter && !name.toLowerCase().includes(filter.toLowerCase())) continue;

        const isOnline = currentOnlineCouriers[id];

        container.innerHTML += `
            <div class="p-3 border rounded-3 cursor-pointer d-flex justify-content-between align-items-center bg-white mb-2 shadow-2fs" onclick="openChat('${id}', '${name.replace(/'/g, "\\'")}')">
                <div class="d-flex align-items-center gap-2">
                    <div class="position-relative">
                        <img src="https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=111827&color=fff" style="width:32px; border-radius:50%">
                        <span class="position-absolute bottom-0 end-0 p-1 ${isOnline ? 'bg-success' : 'bg-secondary'} border border-light rounded-circle" style="width:8px; height:8px;"></span>
                    </div>
                    <div>
                        <span class="fw-semibold text-dark extra-small">${name}</span>
                        <small class="d-block text-muted" style="font-size:0.65rem;">${isOnline ? 'Online' : 'Offline'}</small>
                    </div>
                </div>
                <i class="bi bi-chevron-right text-muted"></i>
            </div>
        `;
    }

    if (totalCouriersInBranch === 0) {
        container.innerHTML = `<div class="text-center py-4 text-muted extra-small"><i class="bi bi-chat-dots me-1"></i> Belum ada kurir/driver terdaftar di cabang ini.</div>`;
    }
}

function filterCourierChat(val) {
    loadChatList(val);
}

function openChat(id, name) {
    currentChatId = id;
    const headerEl = document.getElementById('chat-header-main') || document.getElementById('chat-header-name');
    if (headerEl) headerEl.innerText = name;

    if (chatUnsub) chatUnsub();

    const box = document.getElementById('chat-messages-main') || document.getElementById('chat-messages-box');
    const activeDb = getDb();
    if (!box || !activeDb) return;
    box.innerHTML = '<p class="text-center py-4 text-muted extra-small">Loading messages...</p>';

    const col = activeDb.collection('chats').doc(id).collection('messages');
    chatUnsub = col.orderBy('timestamp', 'asc').onSnapshot(snap => {
        box.innerHTML = '';
        snap.forEach(doc => {
            const m = doc.data();
            const isAdmin = m.senderRole === 'admin' || m.senderId === 'admin';
            box.innerHTML += `
                <div class="bubble ${isAdmin ? 'admin' : 'courier'}">
                    ${m.text}
                </div>
            `;
        });
        box.scrollTop = box.scrollHeight;
    });
}

function sendChatMain() {
    const input = document.getElementById('chat-input-main') || document.getElementById('chat-input-text');
    const activeDb = getDb();
    if (!input || !currentChatId || !activeDb) return;
    const text = input.value.trim();
    if (!text) return;

    activeDb.collection('chats').doc(currentChatId).collection('messages').add({
        senderId: 'admin',
        senderRole: 'admin',
        text: text,
        timestamp: firebase.firestore.Timestamp.now()
    });

    input.value = '';
}

async function handleLogin(e) {
    if (e && e.preventDefault) e.preventDefault();
    ensureFirebaseApp();

    const emailEl = document.getElementById('login-email');
    const passEl = document.getElementById('login-password') || document.getElementById('login-pass');
    const err = document.getElementById('login-error');
    const btn = document.getElementById('btn-login-submit');

    if (!emailEl || !passEl) {
        alert("Form login tidak ditemukan pada halaman.");
        return;
    }

    const email = emailEl.value.trim();
    const pass = passEl.value;

    if (err) err.classList.add('d-none');

    if (!email || !pass) {
        const msg = "Email dan password wajib diisi.";
        if (err) {
            err.innerText = msg;
            err.classList.remove('d-none');
        }
        alert(msg);
        return;
    }

    if (btn) {
        btn.disabled = true;
        btn.innerText = "SIGNING IN...";
    }

    try {
        const firebaseAuth = getAuth();
        if (!firebaseAuth) {
            throw new Error("Sistem Autentikasi Firebase belum siap. Silakan refresh halaman.");
        }
        console.log("Mencoba login dengan email:", email);
        await window.BrowserSession?.prepare(firebaseAuth);
        await firebaseAuth.signInWithEmailAndPassword(email, pass);
        console.log("Login Firebase berhasil!");
    } catch (e) {
        console.error("Login Error Details:", e);
        if (btn) {
            btn.disabled = false;
            btn.innerText = "SIGN IN";
        }

        let friendlyMsg = e.message || String(e);
        if (e.code === 'auth/invalid-credential' || e.code === 'auth/user-not-found' || e.code === 'auth/wrong-password') {
            friendlyMsg = "Email (" + email + ") atau password yang Anda masukkan salah. Silakan periksa kembali password akun tersebut di Firebase Console.";
        } else if (e.code === 'auth/invalid-email') {
            friendlyMsg = "Format email tidak valid. Gunakan format email seperti adminlogistik@wellen.id";
        } else if (e.code === 'auth/too-many-requests') {
            friendlyMsg = "Akses terblokir sementara karena terlalu banyak percobaan login yang gagal. Silakan tunggu 2-3 menit.";
        } else if (e.code === 'auth/network-request-failed') {
            friendlyMsg = "Gagal terhubung ke Firebase. Periksa koneksi internet Anda.";
        } else if (e.code === 'auth/unauthorized-domain') {
            friendlyMsg = "Domain (" + window.location.hostname + ") belum diizinkan. Buka web menggunakan URL http://localhost:3000 atau tambahkan domain di Firebase Console -> Authentication -> Settings -> Authorized Domains.";
        }

        const fullErrText = friendlyMsg + (e.code ? " [" + e.code + "]" : "");
        if (err) {
            err.innerText = fullErrText;
            err.classList.remove('d-none');
        }
        alert(fullErrText);
    }
}

function loginAsLocalDemoAdmin() {
    if (typeof window !== 'undefined' && !window.WTRACK_LOCAL_SANDBOX) return;
    currentUserRole = 'super_admin';
    currentUserBranchId = 'pusat';
    currentUserEmail = '';
    window.currentUserEmail = '';
    currentUserUid = '';
    window.currentUserUid = '';

    const loginScreen = document.getElementById('login-screen');
    const mainWrapper = document.getElementById('main-wrapper');
    const profileName = document.getElementById('profile-name');
    const profileRole = document.getElementById('profile-role');
    const profileAvatar = document.getElementById('profile-avatar');

    if (loginScreen) loginScreen.style.setProperty('display', 'none', 'important');
    if (mainWrapper) mainWrapper.style.setProperty('display', 'flex', 'important');
    if (profileName) profileName.innerText = 'Super Admin';
    if (profileRole) profileRole.innerHTML = `<span class="d-inline-flex align-items-center gap-1" style="color: #10B981; font-weight: 500;"><span style="width: 5px; height: 5px; border-radius: 50%; background: #10B981; display: inline-block;"></span>Online</span>`;
    if (profileAvatar) {
        profileAvatar.onerror = null;
        profileAvatar.src = getRoleAvatarUrl('super_admin');
    }

    applyRoleAccessControl();
    if (typeof updateGlobalStats === 'function') updateGlobalStats();
    if (typeof renderRecentShipments === 'function') renderRecentShipments();
    if (typeof renderMonitorUI === 'function') renderMonitorUI();

    if (typeof initMaps === 'function') initMaps();
    if (typeof refreshMapSizes === 'function') refreshMapSizes();
}
window.loginAsLocalDemoAdmin = loginAsLocalDemoAdmin;

let adminAuthUnsubscribe = null;
let adminAuthUid = null;
let defaultBranchSelectorHtml = null;

function resolveDeterministicAuthProfile(user) {
    if (!user) return null;
    const uid = String(user.uid || '').trim();
    const uEmail = String(user.email || '').toLowerCase().trim();
    if (uid === 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92' || uEmail === 'admincikokol@gmail.com') {
        return { role: 'admin_cikokol', branchId: 'cikokol', branchName: 'Cikokol' };
    }
    const inferredCikokol = (typeof window !== 'undefined' && window.PasarMingguScope && typeof window.PasarMingguScope.inferCikokolRoleFromAuth === 'function')
        ? window.PasarMingguScope.inferCikokolRoleFromAuth(uEmail, uid)
        : null;
    if (inferredCikokol) {
        return { role: inferredCikokol.role, branchId: 'cikokol', branchName: inferredCikokol.branchName || 'Cikokol' };
    }
    if (uid === 'pHWTAEX1SpXx879UQITljiho35x1') {
        return { role: 'purchasing', branchId: 'pasar_minggu', branchName: 'Pasar Minggu' };
    }
    const inferredPM = (typeof window !== 'undefined' && window.PasarMingguScope && typeof window.PasarMingguScope.inferRoleAndBranchFromEmail === 'function')
        ? window.PasarMingguScope.inferRoleAndBranchFromEmail(uEmail)
        : null;
    if (inferredPM) {
        return { role: inferredPM.role, branchId: 'pasar_minggu', branchName: inferredPM.branchName || 'Pasar Minggu' };
    }
    if (uEmail.includes('dm2')) {
        return { role: 'admin_dm2', branchId: 'dm2', branchName: 'DM2' };
    }
    if (uEmail.includes('kawanlama') || uEmail.includes('kawan_lama') || uEmail.includes('klg')) {
        return { role: 'kawan_lama', branchId: 'pusat', branchName: 'Pusat' };
    }
    if (uEmail.includes('sales')) {
        return { role: 'sales_admin', branchId: 'pusat', branchName: 'Pusat' };
    }
    return null;
}

function applyAdminSessionToUi(session) {
    const uid = String(session?.uid || '').trim();
    const uEmail = String(session?.email || '').toLowerCase().trim();
    const uRole = String(session?.role || 'super_admin').toLowerCase().trim();
    const rawBranchId = session?.branchId || 'pusat';
    const branchName = session?.branchName || '';

    currentUserRole = uRole;
    window.currentUserRole = uRole;
    currentUserEmail = uEmail;
    window.currentUserEmail = uEmail;
    currentUserUid = uid;
    window.currentUserUid = uid;

    let resolvedBranchId = normalizeAppBranchId(rawBranchId, 'pusat');
    if (isPasarMingguAdmin(currentUserRole, resolvedBranchId)) {
        resolvedBranchId = 'pasar_minggu';
    } else if (isCikokolAdmin(currentUserRole, resolvedBranchId, currentUserUid, currentUserEmail)) {
        resolvedBranchId = 'cikokol';
    }
    currentUserBranchId = resolvedBranchId;

    applyRoleAccessControl();

    const branchWrapper = document.getElementById('branch-selector-wrapper');
    if (branchWrapper && defaultBranchSelectorHtml === null && typeof branchWrapper.querySelector === 'function' && branchWrapper.querySelector('#header-branch-filter')) {
        defaultBranchSelectorHtml = branchWrapper.innerHTML;
    }

    if (isPasarMingguAdmin(currentUserRole, currentUserBranchId)) {
        const pmScope = getActiveTaskTypeScope();
        const pmSuffix = isPurchasingUser(currentUserRole, currentUserUid)
            ? ' &middot; Purchasing'
            : (pmScope === 'tukar_faktur' ? ' &middot; Finance' : (pmScope === 'barang' ? ' &middot; Barang' : ''));
        if (branchWrapper) {
            branchWrapper.innerHTML = `<span class="badge bg-success-subtle text-success border border-success-subtle px-3 py-2 fw-bold" style="font-size: 0.8rem;"><i class="bi bi-building me-1"></i> Cabang Pasar Minggu${pmSuffix}</span>`;
        }
    } else if (isCikokolAdmin(currentUserRole, currentUserBranchId, currentUserUid, currentUserEmail)) {
        if (branchWrapper) {
            branchWrapper.innerHTML = `<span class="badge bg-success-subtle text-success border border-success-subtle px-3 py-2 fw-bold" style="font-size: 0.8rem;"><i class="bi bi-building me-1"></i> Cabang Cikokol</span>`;
        }
    } else if (currentUserRole === 'branch_admin' || currentUserRole === 'branch') {
        const branchTitle = (branchName || currentUserBranchId || 'Cikokol').toUpperCase();
        if (branchWrapper) {
            branchWrapper.innerHTML = `<span class="badge bg-success-subtle text-success border border-success-subtle px-3 py-2 fw-bold" style="font-size: 0.8rem;"><i class="bi bi-building me-1"></i> Cabang ${branchTitle}</span>`;
        }
    } else if (currentUserRole === 'admin_dm2' || currentUserRole === 'dm2' || currentUserRole === 'admintrafficdm2' || currentUserRole === 'traffic_dm2' || (currentUserRole || '').includes('dm2') || (currentUserRole || '').includes('traffic')) {
        if (branchWrapper) {
            branchWrapper.innerHTML = `<span class="badge bg-primary-subtle text-primary border border-primary-subtle px-3 py-2 fw-bold" style="font-size: 0.8rem;"><i class="bi bi-shield-check me-1"></i> Traffic DM2</span>`;
        }
    } else if (isKawanLamaUser(currentUserRole)) {
        if (branchWrapper) {
            branchWrapper.innerHTML = `<span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle px-3 py-2 fw-bold" style="font-size: 0.8rem;"><i class="bi bi-building-check me-1"></i> Kawan Lama Group</span>`;
        }
    } else {
        if (branchWrapper && defaultBranchSelectorHtml !== null && typeof branchWrapper.querySelector === 'function' && !branchWrapper.querySelector('#header-branch-filter')) {
            branchWrapper.innerHTML = defaultBranchSelectorHtml;
        }
        const branchSelect = document.getElementById('header-branch-filter');
        if (branchSelect) branchSelect.value = 'all';
    }

    const profileName = document.getElementById('profile-name');
    const profileRole = document.getElementById('profile-role');
    const profileAvatar = document.getElementById('profile-avatar');

    const isPM = isPasarMingguAdmin(currentUserRole, currentUserBranchId);
    const isCK = !isPM && isCikokolAdmin(currentUserRole, currentUserBranchId, currentUserUid, currentUserEmail);
    const roleDisplayName = getRoleDisplayName(currentUserRole);
    let nameText = session?.name || '';
    if (isPM || isCK || !nameText || nameText.toLowerCase() === 'admin' || nameText.toLowerCase() === 'admin logistik' || currentUserRole === 'super_admin') {
        nameText = (isCK && session?.name && !['admin', 'admin logistik'].includes(String(session.name).toLowerCase())) ? session.name : roleDisplayName;
    }

    if (profileName) profileName.innerText = nameText;
    if (profileRole) {
        if (isPM || isCK) {
            const emailLabel = escapeCourierText(uEmail || 'Online');
            profileRole.innerHTML = `<span class="d-inline-flex align-items-center gap-1 text-truncate" style="color: #10B981; font-weight: 500; max-width: 150px;" title="${emailLabel}"><span style="width: 5px; height: 5px; border-radius: 50%; background: #10B981; display: inline-block; flex-shrink: 0;"></span><span class="text-truncate">${emailLabel}</span></span>`;
        } else if (nameText.toLowerCase().includes('admin') && roleDisplayName.toLowerCase().includes('admin')) {
            profileRole.innerHTML = `<span class="d-inline-flex align-items-center gap-1" style="color: #10B981; font-weight: 500;"><span style="width: 5px; height: 5px; border-radius: 50%; background: #10B981; display: inline-block;"></span>Online</span>`;
        } else {
            profileRole.innerHTML = `<span class="d-inline-flex align-items-center gap-1" style="color: #10B981; font-weight: 500;"><span style="width: 5px; height: 5px; border-radius: 50%; background: #10B981; display: inline-block;"></span>${roleDisplayName}</span>`;
        }
    }

    const targetAvatar = getRoleAvatarUrl(currentUserRole, nameText);
    if (profileAvatar) {
        profileAvatar.onerror = function() {
            this.onerror = null;
            this.src = '/assets/avatars/admin_super.svg';
        };
        if (typeof profileAvatar.getAttribute !== 'function' || profileAvatar.getAttribute('src') !== targetAvatar) {
            profileAvatar.src = targetAvatar;
        }
    }

    if (typeof initDefaultDateFilters === 'function') initDefaultDateFilters();
    if (typeof switchBranchFilter === 'function') {
        try {
            switchBranchFilter(getActiveBranchId());
        } catch (err) {
            console.error('switchBranchFilter error:', err);
        }
    }

    return { nameText, roleDisplayName, targetAvatar };
}

function applyCachedAdminProfile(cached) {
    if (!cached || !cached.uid || window.isDemoMode) return false;
    applyAdminSessionToUi({
        uid: cached.uid,
        email: cached.email || '',
        role: cached.role || 'super_admin',
        branchId: cached.branchId || 'pusat',
        branchName: cached.branchName || '',
        name: cached.name || ''
    });
    const loginScreen = document.getElementById('login-screen');
    const mainWrapper = document.getElementById('main-wrapper');
    if (loginScreen) loginScreen.style.setProperty('display', 'none', 'important');
    if (mainWrapper) mainWrapper.style.setProperty('display', 'flex', 'important');
    window.AdminRuntime?.schedule('trips');
    return true;
}

function enterKawanLamaPresentationMode() {
    window.isKawanLamaPresentation = true;
    currentUserRole = 'kawan_lama';
    window.currentUserRole = 'kawan_lama';
    currentUserBranchId = 'pusat';
    currentUserEmail = '';
    window.currentUserEmail = '';
    currentUserUid = '';
    window.currentUserUid = '';

    const loginScreen = document.getElementById('login-screen');
    const mainWrapper = document.getElementById('main-wrapper');
    if (loginScreen) loginScreen.style.setProperty('display', 'none', 'important');
    if (mainWrapper) mainWrapper.style.setProperty('display', 'flex', 'important');

    const profileName = document.getElementById('profile-name');
    const profileRole = document.getElementById('profile-role');
    const profileAvatar = document.getElementById('profile-avatar');
    if (profileName) profileName.innerText = 'Kawan Lama Group';
    if (profileRole) {
        profileRole.innerHTML = `<span class="d-inline-flex align-items-center gap-1" style="color: #10B981; font-weight: 500;"><span style="width: 5px; height: 5px; border-radius: 50%; background: #10B981; display: inline-block;"></span>Presentation Mode</span>`;
    }
    if (profileAvatar) {
        profileAvatar.onerror = null;
        profileAvatar.src = getRoleAvatarUrl('kawan_lama');
    }

    const branchWrapper = document.getElementById('branch-selector-wrapper');
    if (branchWrapper) {
        branchWrapper.innerHTML = `<span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle px-3 py-2 fw-bold" style="font-size: 0.8rem;"><i class="bi bi-building-check me-1"></i> Kawan Lama Group</span>`;
    }

    applyRoleAccessControl();
    if (typeof switchTab === 'function') switchTab('dashboard');
    if (typeof initDefaultDateFilters === 'function') initDefaultDateFilters();
    window.AdminRuntime?.schedule('trips');
    if (typeof updateGlobalStats === 'function') updateGlobalStats();
    if (typeof renderRecentShipments === 'function') renderRecentShipments();

    setTimeout(() => {
        if (typeof initMaps === 'function') initMaps();
        if (typeof refreshMapSizes === 'function') refreshMapSizes();
    }, 300);
}
window.enterKawanLamaPresentationMode = enterKawanLamaPresentationMode;

function initAuthListener() {
    if (adminAuthUnsubscribe) return;
    if (isKawanLamaPresentationMode()) {
        enterKawanLamaPresentationMode();
    } else {
        try {
            const rawCachedProfile = localStorage.getItem('wtrack_cached_user_profile');
            if (rawCachedProfile) {
                applyCachedAdminProfile(JSON.parse(rawCachedProfile));
            }
        } catch (e) {}
    }
    ensureFirebaseApp();
    const firebaseAuth = getAuth();
    if (firebaseAuth) {
        adminAuthUnsubscribe = firebaseAuth.onAuthStateChanged(user => {
            adminAuthUid = user?.uid || null;
            if (window.isDemoMode) return;
            if (isKawanLamaPresentationMode()) {
                if (user && !user.isAnonymous) {
                    initRtdbListener(user.uid);
                } else {
                    detachRtdbListener();
                    currentOnlineCouriers = {};
                }
                return;
            }
            const loginScreen = document.getElementById('login-screen');
            const mainWrapper = document.getElementById('main-wrapper');

            if (user && !user.isAnonymous) {
                const uEmailEarly = (user.email || '').toLowerCase().trim();
                let cachedForThisUser = null;
                try {
                    const rawCached = typeof localStorage !== 'undefined' ? localStorage.getItem('wtrack_cached_user_profile') : null;
                    if (rawCached) {
                        const parsedCached = JSON.parse(rawCached);
                        if (parsedCached && parsedCached.uid === user.uid) {
                            cachedForThisUser = parsedCached;
                        }
                    }
                } catch (e) {}

                const deterministic = resolveDeterministicAuthProfile(user);
                let dashboardRevealed = false;
                const revealAuthenticatedDashboard = () => {
                    if (dashboardRevealed) return;
                    dashboardRevealed = true;
                    const loginBtn = document.getElementById('btn-login-submit');
                    if (loginBtn) {
                        loginBtn.disabled = false;
                        loginBtn.innerText = 'SIGN IN';
                    }
                    if (loginScreen) loginScreen.style.setProperty('display', 'none', 'important');
                    if (mainWrapper) mainWrapper.style.setProperty('display', 'flex', 'important');
                    setTimeout(() => {
                        if (typeof initMaps === 'function') initMaps();
                        if (typeof map !== 'undefined' && map && typeof map.invalidateSize === 'function') map.invalidateSize();
                        if (typeof mapMonitor !== 'undefined' && mapMonitor && typeof mapMonitor.invalidateSize === 'function') mapMonitor.invalidateSize();
                        if (typeof mapDispatch !== 'undefined' && mapDispatch && typeof mapDispatch.invalidateSize === 'function') mapDispatch.invalidateSize();
                    }, 300);
                };

                if (deterministic || cachedForThisUser) {
                    applyAdminSessionToUi({
                        uid: user.uid,
                        email: uEmailEarly,
                        role: deterministic ? deterministic.role : (cachedForThisUser.role || 'super_admin'),
                        branchId: deterministic ? deterministic.branchId : (cachedForThisUser.branchId || 'pusat'),
                        branchName: deterministic ? deterministic.branchName : (cachedForThisUser.branchName || ''),
                        name: cachedForThisUser?.name || ''
                    });
                    revealAuthenticatedDashboard();
                }

                initRtdbListener(user.uid);
                checkAccountDeletionPermission();

                const currentDb = getDb();
                if (currentDb) {
                    currentDb.collection('users').doc(user.uid).get().then(doc => {
                        if (firebaseAuth.currentUser?.uid !== user.uid) return;
                        let uData = doc.exists ? doc.data() : {};
                        let uRole = (uData.role || '').toLowerCase();
                        let uEmail = (user.email || '').toLowerCase();

                        const inferredPM = (window.PasarMingguScope && typeof window.PasarMingguScope.inferRoleAndBranchFromEmail === 'function')
                            ? window.PasarMingguScope.inferRoleAndBranchFromEmail(uEmail)
                            : null;
                        const inferredCikokol = (window.PasarMingguScope && typeof window.PasarMingguScope.inferCikokolRoleFromAuth === 'function')
                            ? window.PasarMingguScope.inferCikokolRoleFromAuth(uEmail, user.uid)
                            : null;

                        if (user.uid === 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92' || uEmail === 'admincikokol@gmail.com') {
                            uRole = 'admin_cikokol';
                        } else if (!uRole || uRole === 'courier' || uRole === 'kurir' || uEmail.includes('pbseventeensc')) {
                            if (user.uid === 'pHWTAEX1SpXx879UQITljiho35x1') {
                                uRole = 'purchasing';
                            } else if (uEmail.includes('sales')) {
                                uRole = 'sales_admin';
                            } else if (uEmail.includes('kawanlama') || uEmail.includes('kawan_lama') || uEmail.includes('klg')) {
                                uRole = 'kawan_lama';
                            } else if (uEmail.includes('dm2')) {
                                uRole = 'admin_dm2';
                            } else if (inferredPM) {
                                uRole = inferredPM.role;
                            } else if (inferredCikokol) {
                                uRole = inferredCikokol.role;
                            } else if (uEmail.includes('branch') || uEmail.includes('cikokol')) {
                                uRole = 'branch_admin';
                            } else {
                                uRole = 'super_admin';
                            }
                        }

                        const isCKLogin = isCikokolAdmin(uRole, uData.branchId || (inferredCikokol && inferredCikokol.branchId), user.uid, uEmail);
                        const defaultBranch = (uRole === 'admin_dm2' || uRole === 'dm2')
                            ? 'dm2'
                            : (isPasarMingguAdmin(uRole, uData.branchId || (inferredPM && inferredPM.branchId))
                                ? 'pasar_minggu'
                                : (isCKLogin ? 'cikokol' : 'pusat'));
                        const resolvedBranchId = normalizeAppBranchId(
                            uData.branchId || (inferredPM && inferredPM.branchId) || (inferredCikokol && inferredCikokol.branchId) || defaultBranch,
                            defaultBranch
                        );

                        const { nameText, roleDisplayName, targetAvatar } = applyAdminSessionToUi({
                            uid: user.uid,
                            email: uEmail,
                            role: uRole,
                            branchId: resolvedBranchId,
                            branchName: uData.branchName || '',
                            name: uData.name || ''
                        });

                        try {
                            localStorage.setItem('wtrack_cached_user_profile', JSON.stringify({
                                uid: user.uid,
                                email: uEmail,
                                role: currentUserRole,
                                branchId: currentUserBranchId,
                                branchName: uData.branchName || '',
                                name: nameText,
                                roleDisplayName: roleDisplayName,
                                avatar: targetAvatar
                            }));
                        } catch(e) {}

                        revealAuthenticatedDashboard();

                        if (!doc.exists || !doc.data().role) {
                            currentDb.collection('users').doc(user.uid).set({
                                email: user.email,
                                name: nameText,
                                role: uRole,
                                branchId: currentUserBranchId,
                                updatedAt: firebase.firestore.Timestamp.now()
                            }, { merge: true });
                        }
                    }).catch(e => {
                        console.warn("Could not fetch user role:", e);
                        if (!dashboardRevealed) {
                            applyAdminSessionToUi({
                                uid: user.uid,
                                email: uEmailEarly,
                                role: deterministic ? deterministic.role : 'super_admin',
                                branchId: deterministic ? deterministic.branchId : 'pusat',
                                branchName: deterministic ? deterministic.branchName : '',
                                name: ''
                            });
                            revealAuthenticatedDashboard();
                        }
                    });
                } else {
                    if (!dashboardRevealed) {
                        applyAdminSessionToUi({
                            uid: user.uid,
                            email: uEmailEarly,
                            role: deterministic ? deterministic.role : 'super_admin',
                            branchId: deterministic ? deterministic.branchId : 'pusat',
                            branchName: deterministic ? deterministic.branchName : '',
                            name: ''
                        });
                        revealAuthenticatedDashboard();
                    }
                }
            } else {
                detachRtdbListener();
                currentOnlineCouriers = {};
                currentUserRole = 'super_admin';
                window.currentUserRole = 'super_admin';
                currentUserBranchId = 'pusat';
                currentUserEmail = '';
                window.currentUserEmail = '';
                currentUserUid = '';
                window.currentUserUid = '';
                accountDeletionAllowed = false;
                accountDeletionCheckedFor = null;
                const loginBtn = document.getElementById('btn-login-submit');
                if (loginBtn) {
                    loginBtn.disabled = false;
                    loginBtn.innerText = 'SIGN IN';
                }
                if (loginScreen) loginScreen.style.setProperty('display', 'flex', 'important');
                if (mainWrapper) mainWrapper.style.setProperty('display', 'none', 'important');
            }
        });
    } else {
        setTimeout(initAuthListener, 250);
    }
}

initAuthListener();

function handleLogout() {
    if (isKawanLamaPresentationMode()) {
        window.location.href = '/';
        return;
    }
    if (confirm("Sign out dari dashboard?")) {
        window.isDemoMode = false;
        try { localStorage.removeItem('wtrack_cached_user_profile'); } catch(e) {}
        const loginScreen = document.getElementById('login-screen');
        const mainWrapper = document.getElementById('main-wrapper');
        if (loginScreen) loginScreen.style.setProperty('display', 'flex', 'important');
        if (mainWrapper) mainWrapper.style.setProperty('display', 'none', 'important');
        const firebaseAuth = getAuth();
        if (firebaseAuth) {
            firebaseAuth.signOut().then(() => {
                window.location.reload();
            }).catch(err => {
                alert("Logout error: " + err.message);
            });
        } else {
            window.location.reload();
        }
    }
}

function logout() {
    handleLogout();
}

function openSwitchCourierModal(tripId, stopIndex, currentCarrierName, destinationName, displayId, currentCourierId) {
    const modalEl = document.getElementById('switchCourierModal');
    if (!modalEl) return;

    document.getElementById('switch-modal-trip-id').value = tripId || '';
    document.getElementById('switch-modal-stop-index').value = stopIndex || '1';
    document.getElementById('switch-modal-mode').value = 'single_or_trip';
    document.getElementById('switch-modal-reason').value = '';

    const shipmentIdEl = document.getElementById('switch-modal-shipment-id');
    const destNameEl = document.getElementById('switch-modal-destination-name');
    const carrierEl = document.getElementById('switch-modal-current-carrier');
    const scopeContainer = document.getElementById('switch-scope-container');
    const tripRadioLabel = document.getElementById('switch-scope-trip-label');
    const stepNumEl = document.getElementById('switch-courier-step-num');
    const previewEl = document.getElementById('switch-target-preview');

    if (previewEl) previewEl.classList.add('d-none');
    if (shipmentIdEl) shipmentIdEl.innerText = displayId || `#${(tripId || '').slice(-6)}-${stopIndex}`;
    if (destNameEl) destNameEl.innerText = destinationName || '-';

    const curNorm = normalizeCourierIdentity(currentCourierId || '', currentCarrierName || '');
    const curRoleBadge = curNorm.role === 'driver' ? 'Driver Mobil' : 'Kurir Motor';
    if (carrierEl) {
        carrierEl.innerText = `${curNorm.displayName || currentCarrierName} (${curRoleBadge})`;
        carrierEl.className = curNorm.role === 'driver' ? 'badge bg-warning text-dark fw-bold px-2 py-1' : 'badge bg-primary text-white fw-bold px-2 py-1';
    }

    const tripObj = (allCurrentTrips || []).find(t => t.id === tripId || t.tripId === tripId);
    const destCount = tripObj && tripObj.destinations ? tripObj.destinations.length : 1;

    if (destCount > 1) {
        if (scopeContainer) scopeContainer.style.display = 'block';
        if (tripRadioLabel) tripRadioLabel.innerText = `Seluruh Surat Jalan / Trip (Semua ${destCount} Titik)`;
        const tripRadio = document.getElementById('switch-scope-trip');
        if (tripRadio) tripRadio.checked = true;
        if (stepNumEl) stepNumEl.innerText = '2';
    } else {
        if (scopeContainer) scopeContainer.style.display = 'none';
        const tripRadio = document.getElementById('switch-scope-trip');
        if (tripRadio) tripRadio.checked = true;
        if (stepNumEl) stepNumEl.innerText = '1';
    }

    const selectEl = document.getElementById('switch-modal-target-courier');
    if (selectEl) {
        selectEl.innerHTML = buildCourierOptgroupHtml('-- Pilih Kurir / Driver Pengganti --', 'defaultUid');
        Array.from(selectEl.options).forEach(opt => {
            if (opt.value) {
                const optNorm = normalizeCourierIdentity(opt.value, opt.text);
                if (optNorm.canonicalId === curNorm.canonicalId || opt.text.toLowerCase() === (curNorm.displayName || '').toLowerCase()) {
                    opt.disabled = true;
                    opt.text += ' (Kurir Saat Ini)';
                }
            }
        });
        selectEl.value = '';
    }

    if (typeof bootstrap !== 'undefined') {
        const bsModal = bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
        bsModal.show();
    }
}
window.openSwitchCourierModal = openSwitchCourierModal;

function openSwitchAllTripsCourierModal(courierId, courierName, activeTripCount) {
    const modalEl = document.getElementById('switchCourierModal');
    if (!modalEl) return;

    document.getElementById('switch-modal-trip-id').value = courierId || '';
    document.getElementById('switch-modal-stop-index').value = '0';
    document.getElementById('switch-modal-mode').value = 'all_courier_trips';
    document.getElementById('switch-modal-reason').value = '';

    const shipmentIdEl = document.getElementById('switch-modal-shipment-id');
    const destNameEl = document.getElementById('switch-modal-destination-name');
    const carrierEl = document.getElementById('switch-modal-current-carrier');
    const scopeContainer = document.getElementById('switch-scope-container');
    const stepNumEl = document.getElementById('switch-courier-step-num');
    const previewEl = document.getElementById('switch-target-preview');

    if (previewEl) previewEl.classList.add('d-none');
    if (shipmentIdEl) shipmentIdEl.innerText = `Semua Tugas Aktif (${activeTripCount || 0} Tugas)`;
    if (destNameEl) destNameEl.innerText = `Seluruh Rute & Jadwal Pengiriman Hari Ini`;

    const curNorm = normalizeCourierIdentity(courierId, courierName || '');
    const curRoleBadge = curNorm.role === 'driver' ? 'Driver Mobil' : 'Kurir Motor';
    if (carrierEl) {
        carrierEl.innerText = `${curNorm.displayName || courierName} (${curRoleBadge})`;
        carrierEl.className = curNorm.role === 'driver' ? 'badge bg-warning text-dark fw-bold px-2 py-1' : 'badge bg-primary text-white fw-bold px-2 py-1';
    }

    if (scopeContainer) scopeContainer.style.display = 'none';
    if (stepNumEl) stepNumEl.innerText = '1';

    const selectEl = document.getElementById('switch-modal-target-courier');
    if (selectEl) {
        selectEl.innerHTML = buildCourierOptgroupHtml('-- Pilih Kurir / Driver Pengganti --', 'defaultUid');
        Array.from(selectEl.options).forEach(opt => {
            if (opt.value) {
                const optNorm = normalizeCourierIdentity(opt.value, opt.text);
                if (optNorm.canonicalId === curNorm.canonicalId || opt.text.toLowerCase() === (curNorm.displayName || '').toLowerCase()) {
                    opt.disabled = true;
                    opt.text += ' (Kurir Saat Ini)';
                }
            }
        });
        selectEl.value = '';
    }

    if (typeof bootstrap !== 'undefined') {
        const bsModal = bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
        bsModal.show();
    }
}
window.openSwitchAllTripsCourierModal = openSwitchAllTripsCourierModal;

function onSwitchTargetCourierChange(val) {
    const previewEl = document.getElementById('switch-target-preview');
    const previewText = document.getElementById('switch-target-preview-text');
    if (!previewEl || !previewText) return;

    if (!val) {
        previewEl.classList.add('d-none');
        return;
    }

    const info = normalizeCourierIdentity(val, '');
    const roleText = info.role === 'driver' ? 'Driver Mobil (Armada Mobil)' : 'Kurir Motor (Armada Motor)';
    previewText.innerText = `Dialihkan ke: ${info.displayName} — ${roleText}`;
    previewEl.classList.remove('d-none');
}
window.onSwitchTargetCourierChange = onSwitchTargetCourierChange;

async function confirmSwitchCourier() {
    const btn = document.getElementById('switch-modal-submit-btn');
    const tripId = document.getElementById('switch-modal-trip-id')?.value;
    const stopIndex = parseInt(document.getElementById('switch-modal-stop-index')?.value || '0');
    const mode = document.getElementById('switch-modal-mode')?.value || 'single_or_trip';
    const targetUid = document.getElementById('switch-modal-target-courier')?.value;
    const reason = document.getElementById('switch-modal-reason')?.value?.trim() || '';
    const scope = document.querySelector('input[name="switch-scope"]:checked')?.value || 'entire_trip';

    if (!targetUid) {
        alert("Silakan pilih kurir atau driver pengganti terlebih dahulu!");
        return;
    }

    const activeDb = getDb();
    if (!activeDb) {
        alert("Database Firestore belum terhubung.");
        return;
    }

    const targetInfo = normalizeCourierIdentity(targetUid, '');
    const newVehicleType = targetInfo.vehicleType || (targetInfo.role === 'driver' ? 'mobil' : 'motor');
    const newCourierName = targetInfo.displayName || 'Kurir/Driver';
    const finalTargetUid = targetInfo.uid || targetUid;

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2" role="status"></span> MEMPROSES SWITCH...`;
    }

    try {
        if (mode === 'selected_stops' && window.BulkAssignment) {
            const moved = await BulkAssignment.confirm(activeDb, finalTargetUid, newVehicleType, reason);
            showToast(moved ? `Sukses! ${moved} pengantaran dialihkan ke ${newCourierName}.` : 'Pengantaran terpilih sudah ditugaskan ke personil tersebut.');
        } else if (mode === 'all_courier_trips') {
            const sourceCourierId = tripId;
            const sourceNorm = normalizeCourierIdentity(sourceCourierId, '');
            const todayWibKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
            const toWibDateKey = (val) => {
                if (!val) return '';
                if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) return val.trim();
                const ms = typeof val?.toMillis === 'function' ? val.toMillis() :
                    typeof val?.toDate === 'function' ? val.toDate().getTime() :
                    val?.seconds !== undefined ? Number(val.seconds) * 1000 :
                    val?._seconds !== undefined ? Number(val._seconds) * 1000 :
                    typeof val === 'number' ? val :
                    (typeof val === 'string' && val.startsWith('TRIP_') ? parseInt(val.replace('TRIP_', ''), 10) : Date.parse(val));
                if (!Number.isFinite(ms) || ms <= 0) return '';
                return new Date(ms + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
            };
            const isStopDone = (d) => !!(d && (['done', 'completed', 'delivered'].includes(String(d.status || '').toLowerCase()) || d.proofPhotoUrl || d.proofPhotoSj));

            const tripsToSwitch = (allCurrentTrips || []).filter(t => {
                const tNorm = normalizeCourierIdentity(t.courierId, '');
                const isMatch = (t.courierId === sourceCourierId || tNorm.canonicalId === sourceNorm.canonicalId || tNorm.uid === sourceNorm.uid);
                if (!isMatch || t.status === 'completed' || t.status === 'pool') return false;
                const tripDateKey = toWibDateKey(t.dateFolder || t.date || t.assignedAt || t.assignedTime || t.acceptedTime || t.id);
                if (tripDateKey !== todayWibKey) return false;
                if (Array.isArray(t.destinations) && t.destinations.length > 0) {
                    return t.destinations.some(d => !isStopDone(d));
                }
                return true;
            });

            if (tripsToSwitch.length === 0) {
                alert("Tidak ada tugas aktif hari ini yang belum selesai untuk dialihkan.");
                return;
            }

            const batch = activeDb.batch();
            const nowTs = firebase.firestore.Timestamp.now();
            let switchedTripCount = 0;
            let switchedStopCount = 0;

            tripsToSwitch.forEach(t => {
                const ref = activeDb.collection('trips').doc(t.id);
                const dests = Array.isArray(t.destinations) ? t.destinations : [];
                const doneStops = dests.filter(isStopDone);
                const remainingStops = dests.filter(d => !isStopDone(d));

                if (dests.length > 0 && doneStops.length > 0 && remainingStops.length > 0) {
                    // Preserve already-delivered stops under the original courier so KPI & reports stay accurate.
                    const keptDests = doneStops.map((d, i) => ({ ...d, stopIndex: i + 1 }));
                    const movedDests = remainingStops.map((d, i) => ({ ...d, stopIndex: i + 1 }));
                    batch.update(ref, {
                        destinations: keptDests,
                        status: 'completed',
                        deliveryStatus: 'completed',
                        completedAt: nowTs
                    });
                    const newRef = activeDb.collection('trips').doc();
                    const newTrip = {
                        ...t,
                        tripId: newRef.id,
                        courierId: finalTargetUid,
                        courierName: newCourierName,
                        driver: newCourierName,
                        carrier: newCourierName,
                        vehicleType: newVehicleType,
                        status: 'in_progress',
                        deliveryStatus: 'in_progress',
                        previousCourierId: t.courierId || '',
                        switchedFromTripId: t.id,
                        switchedAt: nowTs,
                        switchedReason: reason || 'Switch admin live tracking',
                        acceptedTime: nowTs,
                        completedAt: null,
                        destinations: movedDests
                    };
                    if ('id' in newTrip) delete newTrip.id;
                    batch.set(newRef, newTrip);
                    switchedTripCount++;
                    switchedStopCount += movedDests.length;
                } else {
                    batch.update(ref, {
                        courierId: finalTargetUid,
                        courierName: newCourierName,
                        driver: newCourierName,
                        carrier: newCourierName,
                        vehicleType: newVehicleType,
                        status: 'in_progress',
                        previousCourierId: t.courierId || '',
                        switchedAt: nowTs,
                        switchedReason: reason || 'Switch admin live tracking',
                        acceptedTime: nowTs
                    });
                    switchedTripCount++;
                    switchedStopCount += Math.max(1, remainingStops.length || dests.length);
                }
            });
            await batch.commit();

            showToast(`Sukses! ${switchedTripCount} tugas hari ini (${switchedStopCount} titik belum selesai) berhasil dialihkan ke ${newCourierName} (${targetInfo.role === 'driver' ? 'Driver Mobil' : 'Kurir Motor'}).`);
        } else {
            const tripRef = activeDb.collection('trips').doc(tripId);
            const snap = await tripRef.get();
            if (!snap.exists) {
                alert("Data pengiriman tidak ditemukan di Firestore.");
                return;
            }

            const tData = snap.data();
            const currentDests = tData.destinations || [];

            if (scope === 'entire_trip' || currentDests.length <= 1) {
                await tripRef.update({
                    courierId: finalTargetUid,
                    courierName: newCourierName,
                    driver: newCourierName,
                    carrier: newCourierName,
                    vehicleType: newVehicleType,
                    status: (tData.status === 'pool' || !tData.status) ? 'in_progress' : tData.status,
                    previousCourierId: tData.courierId || '',
                    switchedAt: firebase.firestore.Timestamp.now(),
                    switchedReason: reason || 'Switch admin',
                    acceptedTime: firebase.firestore.Timestamp.now()
                });

                showToast(`Sukses! Seluruh tugas pengiriman #${tripId.slice(-6)} dialihkan ke ${newCourierName}.`);
            } else {
                const targetDest = currentDests.find(d => d.stopIndex === stopIndex);
                if (!targetDest) {
                    alert("Titik pengantaran tidak ditemukan pada surat jalan ini.");
                    return;
                }

                // Hapus titik ini dari trip lama dan susun ulang nomor urut sisanya
                const updatedOldDests = currentDests.filter(d => d.stopIndex !== stopIndex);
                updatedOldDests.forEach((d, i) => d.stopIndex = i + 1);

                await tripRef.update({
                    destinations: updatedOldDests
                });

                // Buat trip baru untuk kurir/driver tujuan
                const newTripId = "TRIP_" + Date.now();
                await activeDb.collection('trips').doc(newTripId).set({
                    tripId: newTripId,
                    courierId: finalTargetUid,
                    courierName: newCourierName,
                    driver: newCourierName,
                    carrier: newCourierName,
                    vehicleType: newVehicleType,
                    status: "in_progress",
                    region: tData.region || "Jakarta Pusat",
                    date: firebase.firestore.Timestamp.now(),
                    acceptedTime: firebase.firestore.Timestamp.now(),
                    branchId: tData.branchId || getActiveBranchId(),
                    adminBulkSjUrl: tData.adminBulkSjUrl || '',
                    adminBulkSjUrls: tData.adminBulkSjUrls || [],
                    switchedFromTripId: tripId,
                    switchedReason: reason || 'Switch single stop',
                    destinations: [{
                        stopIndex: 1,
                        locationName: targetDest.locationName,
                        address: targetDest.address || "",
                        latitude: parseFloat(targetDest.latitude !== undefined ? targetDest.latitude : -6.2088),
                        longitude: parseFloat(targetDest.longitude !== undefined ? targetDest.longitude : 106.8456),
                        status: targetDest.status || "pending",
                        proofPhotoUrl: targetDest.proofPhotoUrl || ""
                    }]
                });

                showToast(`Sukses! Titik "${targetDest.locationName}" berhasil dipisahkan dan dialihkan ke ${newCourierName}.`);
            }
        }

        const modalEl = document.getElementById('switchCourierModal');
        if (modalEl && typeof bootstrap !== 'undefined') {
            const inst = bootstrap.Modal.getInstance(modalEl);
            if (inst) inst.hide();
        }

        if (typeof renderRecentShipments === 'function') renderRecentShipments();
        if (typeof renderMonitorUI === 'function') renderMonitorUI();
    } catch(err) {
        console.error("Error switching courier:", err);
        alert("Gagal melakukan switch kurir: " + err.message);
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = `<i class="bi bi-arrow-left-right"></i> <span>KONFIRMASI SWITCH PENUGASAN</span>`;
        }
    }
}
window.confirmSwitchCourier = confirmSwitchCourier;

async function deleteDestinationStop(tripId, stopIndex, locationName) {
    if (!confirm(`Hapus titik pengantaran "${locationName}" (#Stop ${stopIndex}) dari pengiriman ini?`)) return;

    try {
        const activeDb = getDb();
        if (!activeDb) return;
        const tripRef = activeDb.collection('trips').doc(tripId);
        const snap = await tripRef.get();

        if (!snap.exists) return showToast("Pengiriman tidak ditemukan.");

        const tData = snap.data();
        const currentDests = tData.destinations || [];

        const updatedDests = currentDests.filter(d => d.stopIndex !== stopIndex && d.locationName !== locationName);

        if (updatedDests.length === 0) {
            if (window.UnifiedPoolUI && typeof window.UnifiedPoolUI.deleteTripsFromCloud === 'function') {
                await window.UnifiedPoolUI.deleteTripsFromCloud([{...tData, id: tripId}]);
            } else {
                await tripRef.delete();
            }
            showToast("Titik pengantaran terakhir dihapus, pengiriman dibatalkan.");
        } else {
            updatedDests.forEach((d, idx) => d.stopIndex = idx + 1);

            await tripRef.update({
                destinations: updatedDests
            });
            showToast(`Titik pengantaran "${locationName}" berhasil dihapus.`);
        }
    } catch(e) {
        console.error("Error deleting destination stop:", e);
        alert("Gagal menghapus titik pengantaran: " + e.message);
    }
}


function collectPoDArchivePhotos() {
    const rawSearch = (document.getElementById('archive-search-input')?.value || "").toLowerCase().trim();
    const selectedCourier = document.getElementById('archive-courier-filter')?.value || "all";
    const startDateVal = document.getElementById('archive-start-date')?.value;
    const endDateVal = document.getElementById('archive-end-date')?.value;
    const selectedCategory = document.getElementById('archive-category-filter')?.value || "all";

    let filterStartMs = 0;
    let filterEndMs = Infinity;

    if (startDateVal) {
        const parsed = parseDateBoundary(startDateVal, false);
        if (parsed !== null) filterStartMs = parsed;
    }
    if (endDateVal) {
        const parsed = parseDateBoundary(endDateVal, true);
        if (parsed !== null) filterEndMs = parsed;
    }

    const photos = [];
    (allCurrentTrips || []).forEach(t => {
        if (!t) return;
        if (typeof isTripInActiveBranch === 'function' && !isTripInActiveBranch(t)) return;
        if (t.courierId && typeof isCourierInActiveBranch === 'function' && !isCourierInActiveBranch(t.courierId)) return;

        const courierIdStr = t.courierId || '';
        const cName = typeof getCourierDisplayName === 'function' ? getCourierDisplayName(courierIdStr) : (courierIdStr ? courierIdStr.substring(0, 8) : 'Unknown');
        const tripIdStr = String(t.id || t.tripId || '');
        const rawDigits = tripIdStr.replace('TRIP_', '').replace(/_[A-Z0-9]+$/, '');
        let tripIdShort = '';
        if (tripIdStr.startsWith('SJ-')) {
            tripIdShort = '#' + tripIdStr;
        } else if (rawDigits.includes('SJ-')) {
            tripIdShort = '#' + rawDigits;
        } else if (tripIdStr.startsWith('TRIP_')) {
            tripIdShort = '#' + (rawDigits.length > 6 ? rawDigits.substring(rawDigits.length - 6) : rawDigits);
        } else {
            tripIdShort = '#' + (tripIdStr.length > 6 ? tripIdStr.substring(tripIdStr.length - 6) : tripIdStr);
        }
        const tripMs = t.date?.seconds ? t.date.seconds * 1000 : (t.date ? new Date(t.date).getTime() : (tripIdStr.startsWith('TRIP_') ? parseInt(tripIdStr.replace('TRIP_', '')) || 0 : 0));
        const tripDateStr = tripMs ? new Date(tripMs).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

        // Check Courier Filter with canonical identity normalization
        if (selectedCourier !== 'all') {
            const courierInfo = normalizeCourierIdentity(courierIdStr, cName);
            const filterInfo = normalizeCourierIdentity(selectedCourier, "");
            if (courierIdStr !== selectedCourier &&
                cName.toLowerCase() !== selectedCourier.toLowerCase() &&
                courierInfo.canonicalId !== filterInfo.canonicalId) {
                return;
            }
        }

        // Check Date Filter using isTripInDateRange
        if (filterStartMs > 0 && !isTripInDateRange(t, filterStartMs, filterEndMs)) {
            return;
        }

        // 0. Include Admin Bulk SJ if present
        if (selectedCategory === 'all' || selectedCategory === 'admin_bulk') {
            const bulkUrls = typeof getTripAdminBulkSjUrls === 'function'
                ? getTripAdminBulkSjUrls(t)
                : (Array.isArray(t.adminBulkSjUrls) ? t.adminBulkSjUrls : (t.adminBulkSjUrl ? t.adminBulkSjUrl.split(',').map(s => s.trim()).filter(Boolean) : []));

            bulkUrls.forEach((bUrl, bIdx) => {
                if (!bUrl) return;
                const bulkSearchable = `${tripIdShort} ${tripIdStr} ${cName} bulk sj kantor surat jalan gabungan ${tripDateStr}`.toLowerCase();
                const terms = rawSearch.split(/\s+/).filter(x => x.length > 0);
                const matchSearch = !rawSearch || terms.every(term => {
                    const cleanTerm = term.replace('#', '');
                    return bulkSearchable.includes(term) || bulkSearchable.includes(cleanTerm);
                });
                if (matchSearch) {
                    photos.push({
                        url: bUrl,
                        category: 'admin_bulk',
                        categoryTag: bulkUrls.length > 1 ? `🏢 Bulk SJ #${bIdx + 1}` : '🏢 Bulk SJ Kantor',
                        badgeClass: 'bg-secondary',
                        shipmentId: `${tripIdShort}-BULK`,
                        clientName: `Admin Dispatch (${t.destinations ? t.destinations.length : 0} Toko)`,
                        fullAddress: 'Dokumen Gabungan Kantor',
                        courierName: cName,
                        dateStr: tripDateStr,
                        tripMs: tripMs,
                        stopIndex: 0
                    });
                }
            });
        }

        // Destination Photos
        if (t.destinations && Array.isArray(t.destinations)) {
            t.destinations.forEach((d, idx) => {
                if (!d) return;
                const locName = d.locationName || 'Destination';
                const fullAddress = d.address || '';
                const stopIdx = d.stopIndex || (idx + 1);
                const uniqueShipmentId = `${tripIdShort}-${stopIdx}`;

                const dCompletedMs = d.completedTime?.seconds ? d.completedTime.seconds * 1000 : (d.completedTime ? new Date(d.completedTime).getTime() : 0);
                const dArrivalMs = d.arrivalTime?.seconds ? d.arrivalTime.seconds * 1000 : (d.arrivalTime ? new Date(d.arrivalTime).getTime() : 0);
                const destTimeMs = dCompletedMs || dArrivalMs || tripMs;
                const destDateStr = destTimeMs ? new Date(destTimeMs).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : tripDateStr;

                // Destination date filtering
                if (filterStartMs > 0) {
                    const isDestInRange = (destTimeMs >= filterStartMs && destTimeMs <= filterEndMs);
                    const isTripInRange = (tripMs >= filterStartMs && tripMs <= filterEndMs);
                    if (!isDestInRange && !isTripInRange) return;
                }

                const searchableText = `${uniqueShipmentId} ${tripIdShort} ${tripIdStr} ${cName} ${locName} ${fullAddress} ${destDateStr} ${d.pendingReason || ''}`.toLowerCase();
                const terms = rawSearch.split(/\s+/).filter(x => x.length > 0);
                const matchSearch = !rawSearch || terms.every(term => {
                    const cleanTerm = term.replace('#', '');
                    return searchableText.includes(term) || searchableText.includes(cleanTerm);
                });
                if (!matchSearch) return;

                const extracted = extractDestinationPhotos(d, t);
                const seenUrls = new Set();

                // 1. Surat Jalan (SJ)
                if (extracted.sjUrl && (selectedCategory === 'all' || selectedCategory === 'sj')) {
                    const sjList = safeSplitPhotoUrls(extracted.sjUrl);
                    sjList.forEach((sjUrl, sIdx) => {
                        if (sjUrl && !seenUrls.has(sjUrl)) {
                            seenUrls.add(sjUrl);
                            photos.push({
                                url: sjUrl,
                                category: 'sj',
                                categoryTag: sjList.length > 1 ? `📄 Surat Jalan #${sIdx + 1}` : '📄 Surat Jalan',
                                badgeClass: 'bg-primary',
                                shipmentId: uniqueShipmentId,
                                clientName: locName,
                                fullAddress: fullAddress,
                                courierName: cName,
                                dateStr: destDateStr,
                                tripMs: destTimeMs,
                                stopIndex: stopIdx
                            });
                        }
                    });
                }

                // 2. Physical Item photos
                if (extracted.itemUrls && extracted.itemUrls.length > 0 && (selectedCategory === 'all' || selectedCategory === 'item')) {
                    extracted.itemUrls.forEach((itemUrl, itemIdx) => {
                        if (itemUrl && !seenUrls.has(itemUrl)) {
                            seenUrls.add(itemUrl);
                            photos.push({
                                url: itemUrl,
                                category: 'item',
                                categoryTag: extracted.itemUrls.length > 1 ? `📦 Barang #${itemIdx + 1}` : '📦 Barang',
                                badgeClass: 'bg-success',
                                shipmentId: uniqueShipmentId,
                                clientName: locName,
                                fullAddress: fullAddress,
                                courierName: cName,
                                dateStr: destDateStr,
                                tripMs: destTimeMs,
                                stopIndex: stopIdx
                            });
                        }
                    });
                }

                // 3. Pending / Toko Tutup photo
                if (d.pendingProofPhotoUrl && (selectedCategory === 'all' || selectedCategory === 'item' || selectedCategory === 'pending')) {
                    const pendList = safeSplitPhotoUrls(d.pendingProofPhotoUrl);
                    pendList.forEach((pendUrl) => {
                        if (pendUrl && !seenUrls.has(pendUrl)) {
                            seenUrls.add(pendUrl);
                            photos.push({
                                url: pendUrl,
                                category: 'pending',
                                categoryTag: `⚠️ Toko Tutup`,
                                badgeClass: 'bg-danger',
                                shipmentId: uniqueShipmentId,
                                clientName: locName,
                                fullAddress: fullAddress,
                                courierName: cName,
                                dateStr: destDateStr,
                                tripMs: destTimeMs,
                                stopIndex: stopIdx
                            });
                        }
                    });
                }

                // 4. Any other photo from allUrls
                if (extracted.allUrls && (selectedCategory === 'all' || selectedCategory === 'item')) {
                    extracted.allUrls.forEach((extraUrl, eIdx) => {
                        if (extraUrl && !seenUrls.has(extraUrl)) {
                            seenUrls.add(extraUrl);
                            photos.push({
                                url: extraUrl,
                                category: 'item',
                                categoryTag: `📸 Foto PoD #${eIdx + 1}`,
                                badgeClass: 'bg-info text-dark',
                                shipmentId: uniqueShipmentId,
                                clientName: locName,
                                fullAddress: fullAddress,
                                courierName: cName,
                                dateStr: destDateStr,
                                tripMs: destTimeMs,
                                stopIndex: stopIdx
                            });
                        }
                    });
                }
            });
        }
    });

    photos.sort((a, b) => (b.tripMs || 0) - (a.tripMs || 0));
    return photos;
}

function renderPoDArchiveView(filter = "") {
    const grid = document.getElementById('archive-photo-grid');
    if (!grid) return;

    const archiveCourierSelect = document.getElementById('archive-courier-filter');
    const activeBranchId = (typeof getActiveBranchId === 'function') ? getActiveBranchId() : 'all';
    const activeBranchKey = `${activeBranchId}:${typeof getActiveTaskTypeScope === 'function' ? getActiveTaskTypeScope() : 'all'}`;
    if (archiveCourierSelect && (archiveCourierSelect.dataset.branchKey !== activeBranchKey || archiveCourierSelect.options.length <= 1)) {
        const curVal = archiveCourierSelect.value || 'all';
        let optHtml = '<option value="all">Semua Kurir & Driver</option>';
        optHtml += buildCourierOptgroupHtml('', 'canonicalId');
        archiveCourierSelect.innerHTML = optHtml;
        archiveCourierSelect.dataset.branchKey = activeBranchKey;
        const hasOption = Array.from(archiveCourierSelect.options).some(opt => opt.value === curVal);
        archiveCourierSelect.value = hasOption ? curVal : 'all';
    }

    const photos = collectPoDArchivePhotos();

    const badge = document.getElementById('archive-count-badge');
    if (badge) badge.innerText = `${photos.length} Foto Ditemukan`;

    if (photos.length === 0) {
        grid.innerHTML = `<div class="col-12 text-center py-5 text-muted extra-small">
            <i class="bi bi-search fs-2 d-block mb-2 text-secondary"></i>
            Tidak ada foto bukti pengiriman (PoD) yang sesuai dengan filter.
        </div>`;
        return;
    }

    const gridHtml = [];
    photos.forEach(p => {
        gridHtml.push(`
            <div class="col-6 col-sm-4 col-md-3 col-lg-2">
                <div class="card h-100 border shadow-sm overflow-hidden" style="border-radius: 12px;">
                    <div class="position-relative" style="height: 120px; background: #f1f5f9;">
                        <img src="${p.url}" onerror="this.onerror=null; this.src='https://placehold.co/100x100?text=Gambar+Rusak';" class="w-100 h-100 object-fit-cover cursor-pointer" onclick="openPoDModal('${p.url}')" title="Klik untuk memperbesar">
                        <span class="position-absolute top-0 start-0 m-1 badge bg-dark opacity-75 extra-small fw-normal">${p.shipmentId}</span>
                        <span class="position-absolute bottom-0 start-0 m-1 badge ${p.badgeClass || 'bg-secondary'} extra-small fw-bold" style="font-size: 0.625rem;">${p.categoryTag || 'POD'}</span>
                    </div>
                    <div class="p-2 bg-white">
                        <div class="fw-semibold extra-small text-truncate text-dark" title="${p.clientName}">${p.clientName}</div>
                        <div class="extra-small text-truncate text-muted fw-normal">${p.courierName} &bull; ${p.dateStr}</div>
                    </div>
                </div>
            </div>
        `);
    });

    grid.innerHTML = gridHtml.join('');
}
window.renderPoDArchiveView = renderPoDArchiveView;

async function exportPoDArchiveToExcel() {
    const photos = collectPoDArchivePhotos();
    if (photos.length === 0) {
        return alert("Tidak ada data foto PoD yang sesuai filter untuk diekspor!");
    }

    const startDateVal = document.getElementById('archive-start-date')?.value;
    const endDateVal = document.getElementById('archive-end-date')?.value;
    const selectedCourier = document.getElementById('archive-courier-filter')?.value || "all";
    const periodStr = (startDateVal && endDateVal) ? `${startDateVal} s/d ${endDateVal}` : (startDateVal ? `Mulai ${startDateVal}` : 'Semua Tanggal');
    const carrierLabel = selectedCourier === 'all' ? 'Semua Personil' : (typeof getCourierDisplayName === 'function' ? getCourierDisplayName(selectedCourier) : selectedCourier);

    if (typeof ExcelJS !== 'undefined') {
        const workbook = new ExcelJS.Workbook();
        workbook.creator = "Wtrack Logistics";
        workbook.created = new Date();

        const sheet = workbook.addWorksheet("Arsip_PoD", {
            views: [{ showGridLines: true }]
        });

        // 1. Title Row
        sheet.mergeCells('A1:G1');
        const titleCell = sheet.getCell('A1');
        titleCell.value = "LAPORAN ARSIP FOTO BUKTI PENGIRIMAN (POD) - WTRACK LOGISTICS";
        titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
        titleCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF1E293B' } // Dark Slate
        };
        titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
        sheet.getRow(1).height = 26;

        // 2. Subtitle Row
        sheet.mergeCells('A2:G2');
        const subCell = sheet.getCell('A2');
        subCell.value = `Periode: ${periodStr}  |  Kurir/Driver: ${carrierLabel}  |  Total Foto: ${photos.length} Berkas Bukti`;
        subCell.font = { name: 'Calibri', size: 9.5, italic: true, bold: true, color: { argb: 'FF1E293B' } };
        subCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFF1F5F9' }
        };
        subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
        sheet.getRow(2).height = 20;

        // 3. Header Row (Row 4)
        sheet.getRow(3).height = 8;
        const headers = ["No", "Tanggal", "Shipment ID", "Toko / Klien", "Alamat Destinasi", "Kurir / Driver", "Kategori & Bukti Foto PoD"];
        const headerRow = sheet.getRow(4);
        headerRow.values = headers;
        headerRow.height = 24;

        headers.forEach((h, i) => {
            const cell = headerRow.getCell(i + 1);
            cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FF334155' } // Slate
            };
            cell.alignment = { vertical: 'middle', horizontal: (i === 0 || i === 1 || i === 2) ? 'center' : 'left' };
            cell.border = {
                top: { style: 'medium', color: { argb: 'FF1E293B' } },
                bottom: { style: 'medium', color: { argb: 'FF1E293B' } },
                left: { style: 'thin', color: { argb: 'FF94A3B8' } },
                right: { style: 'thin', color: { argb: 'FF94A3B8' } }
            };
        });

        const thinBorder = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        };

        photos.forEach((p, idx) => {
            const row = sheet.getRow(idx + 5);
            row.height = 22;
            const isEven = (idx % 2 === 0);
            const bgArgb = isEven ? 'FFFFFFFF' : 'FFF8FAFC';

            const rowVals = [
                idx + 1,
                p.dateStr,
                p.shipmentId,
                p.clientName,
                p.fullAddress || '-',
                p.courierName,
                p.url
            ];

            rowVals.forEach((val, cIdx) => {
                const cell = row.getCell(cIdx + 1);
                cell.border = thinBorder;
                cell.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: bgArgb }
                };

                if (cIdx === 0) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF475569' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                } else if (cIdx === 1 || cIdx === 2) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9, color: { argb: 'FF334155' } };
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                } else if (cIdx === 3 || cIdx === 4 || cIdx === 5) {
                    cell.value = val;
                    cell.font = { name: 'Calibri', size: 9, color: { argb: 'FF0F172A' }, bold: (cIdx === 3) };
                    cell.alignment = { vertical: 'middle', horizontal: 'left' };
                } else if (cIdx === 6) {
                    if (val && typeof val === 'string' && val.startsWith('http')) {
                        cell.value = {
                            text: `${p.categoryTag || '📸 Buka Foto'} (Klik Disini)`,
                            hyperlink: val
                        };
                        cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF1D4ED8' }, underline: true };
                    } else {
                        cell.value = '-';
                        cell.font = { name: 'Calibri', size: 8.5, italic: true, color: { argb: 'FF94A3B8' } };
                    }
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                }
            });
        });

        sheet.columns = [
            { width: 6 },   // No
            { width: 14 },  // Tanggal
            { width: 16 },  // Shipment ID
            { width: 28 },  // Toko / Klien
            { width: 35 },  // Alamat Destinasi
            { width: 18 },  // Kurir / Driver
            { width: 28 }   // Kategori & Foto
        ];

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        const fileDateStr = (startDateVal || 'all') + (endDateVal ? `_sd_${endDateVal}` : '');
        link.download = `Laporan_Arsip_PoD_${fileDateStr}.xlsx`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showToast("Laporan Excel Arsip PoD berhasil diunduh.");
    } else {
        alert("Pustaka ExcelJS belum siap. Silakan muat ulang halaman.");
    }
}
window.exportPoDArchiveToExcel = exportPoDArchiveToExcel;

function resetPoDArchiveFilter() {
    const sSearch = document.getElementById('archive-search-input');
    const sCourier = document.getElementById('archive-courier-filter');
    const sStart = document.getElementById('archive-start-date');
    const sEnd = document.getElementById('archive-end-date');
    const sCat = document.getElementById('archive-category-filter');

    if (sSearch) sSearch.value = "";
    if (sCourier) sCourier.value = "all";
    if (sStart) sStart.value = "";
    if (sEnd) sEnd.value = "";
    if (sCat) sCat.value = "all";

    renderPoDArchiveView();
    showToast("Filter arsip dikembalikan.");
}
window.resetPoDArchiveFilter = resetPoDArchiveFilter;

// ==========================================
// ESSE-STYLE PAGE TITLE HEADER & ID/ENG TOGGLE
// ==========================================
const VIEW_TITLE_MAP = {
    dashboard: { id: 'Dashboard', en: 'Dashboard' },
    pool: { id: 'Delivery Order', en: 'Delivery Order' },
    monitor: { id: 'Live Tracking', en: 'Live Tracking' },
    dispatch: { id: 'Manual Dispatch', en: 'Manual Dispatch' },
    spk: { id: 'Production Plan', en: 'Production Plan' },
    'branch-workstation': { id: 'Workstation Cikokol', en: 'Cikokol Workstation' },
    'material-usage': { id: 'Usage', en: 'Usage' },
    'material-master': { id: 'Master Bahan', en: 'Material Master' },
    'warehouse-master': { id: 'Master Data Warehouse', en: 'Warehouse Master' },
    'machine-master': { id: 'Mesin Produksi', en: 'Machine Master' },
    'operator-master': { id: 'Operator Mesin', en: 'Operator Master' },
    'branch-master': { id: 'Master Data Cabang', en: 'Branch Master' },
    reports: { id: 'Shipping Report', en: 'Shipping Report' },
    fleet: { id: 'Courier Performance (KPI)', en: 'Courier Performance (KPI)' },
    'pod-archive': { id: 'PoD Photo Archive', en: 'PoD Photo Archive' },
    chat: { id: 'Drivers Chat', en: 'Drivers Chat' },
    customers: { id: 'Data Customer', en: 'Customer Data' },
    'courier-audit': { id: 'Daily Courier Audit', en: 'Daily Courier Audit' },
    'fleet-inventory': { id: 'Fleet Inventory', en: 'Fleet Inventory' },
    settings: { id: 'Settings', en: 'Settings' }
};

const VIEW_ICON_MAP = {
    dashboard: 'bi-grid-fill',
    pool: 'bi-truck-front-fill',
    'delivery-order': 'bi-truck-front-fill',
    monitor: 'bi-geo-alt-fill',
    'live-tracking': 'bi-geo-alt-fill',
    dispatch: 'bi-send-plus-fill',
    'manual-dispatch': 'bi-send-plus-fill',
    spk: 'bi-kanban',
    'spk-management': 'bi-kanban',
    'import-spk': 'bi-box-arrow-in-down',
    'spk-import': 'bi-box-arrow-in-down',
    'deskprint-prefile': 'bi-file-earmark-text-fill',
    'prod-machine-assign': 'bi-printer',
    'prod-scheduling': 'bi-calendar-event',
    'prod-view': 'bi-pc-display-horizontal',
    'prod-outdoor': 'bi-sun',
    'prod-indoor': 'bi-grid',
    'inv-material': 'bi-layers',
    'inv-ink': 'bi-droplet-half',
    'inv-consumables': 'bi-tools',
    'inv-supplier': 'bi-person-badge',
    'qc-quality-control': 'bi-shield-check',
    'qc-packaging': 'bi-box-seam',
    'branch-workstation': 'bi-building',
    workstation: 'bi-building',
    'material-usage': 'bi-layers',
    'material-master': 'bi-boxes',
    'warehouse-master': 'bi-box-seam',
    'machine-master': 'bi-cpu',
    'operator-master': 'bi-person-gear',
    'branch-master': 'bi-buildings',
    reports: 'bi-bar-chart-line',
    fleet: 'bi-speedometer2',
    'pod-archive': 'bi-camera-fill',
    chat: 'bi-chat-dots',
    customers: 'bi-people-fill',
    'courier-audit': 'bi-card-checklist',
    'fleet-inventory': 'bi-truck-front-fill',
    settings: 'bi-gear-fill'
};

function updatePageTitleHeader(viewId, el, explicitCategory) {
    const brandEl = document.getElementById('esse-breadcrumb-brand');
    const crumbEl = document.getElementById('esse-breadcrumb-current');
    const titleEl = document.getElementById('esse-page-title');
    if (!crumbEl) return;

    const lang = window.currentAppLanguage || localStorage.getItem('wtrack_lang') || 'id';
    const navEl = (el && typeof el.querySelector === 'function' ? el : null) || document.getElementById('nav-' + viewId);
    const navSpan = navEl ? navEl.querySelector('span:not(.badge)') : null;
    let label = '';
    if (navSpan && navSpan.textContent.trim()) {
        label = navSpan.textContent.trim();
    } else if (VIEW_TITLE_MAP[viewId]) {
        label = VIEW_TITLE_MAP[viewId][lang] || VIEW_TITLE_MAP[viewId].id;
    } else if (el && typeof el.innerText === 'string' && el.innerText.trim()) {
        label = el.innerText.trim().split('\n')[0].trim();
    } else {
        label = String(viewId || 'Dashboard');
    }

    let category = explicitCategory || '';
    if (!category && navEl && typeof navEl.closest === 'function') {
        const parentGroup = navEl.closest('.sidebar-accordion-group');
        if (parentGroup) {
            const groupTitle = parentGroup.querySelector('.group-title');
            if (groupTitle && groupTitle.textContent.trim()) {
                category = groupTitle.textContent.trim();
            }
        }
    }

    if (!category) {
        if (viewId === 'dashboard') {
            category = 'Wellen Print';
        } else if (viewId === 'settings') {
            category = 'Settings';
            if (typeof applyTrackingConfigToForm === 'function') applyTrackingConfigToForm(window._lastTrackingConfigDoc || {});
        }
    }

    if (brandEl) {
        brandEl.textContent = category || 'Wellen Print';
    }

    crumbEl.textContent = label;
    const textEl = document.getElementById('esse-page-title-text');
    const iconEl = document.getElementById('esse-page-title-icon');
    if (textEl) {
        textEl.textContent = label;
    } else if (titleEl) {
        titleEl.textContent = label;
    }

    let iconClass = VIEW_ICON_MAP[viewId] || '';
    if (navEl) {
        const iconChild = navEl.querySelector('.ua-icon, i');
        if (iconChild && iconChild.classList) {
            for (const cls of iconChild.classList) {
                if (cls.startsWith('bi-') && cls !== 'bi' && cls !== 'group-icon' && cls !== 'sub-icon') {
                    iconClass = cls;
                    break;
                }
            }
        }
    }
    if (!iconClass) iconClass = VIEW_ICON_MAP[viewId] || 'bi-grid-fill';

    if (iconEl && iconClass) {
        iconEl.innerHTML = `<i class="bi ${iconClass}"></i>`;
        if (window.UseAnimationsAdapter && typeof window.UseAnimationsAdapter.upgradeIcons === 'function') {
            window.UseAnimationsAdapter.upgradeIcons(iconEl);
        }
    }
    window.__currentPageTitleKey = viewId;
}
window.updatePageTitleHeader = updatePageTitleHeader;

const I18N_PHRASES = [
    ['Hari Ini', 'Today'],
    ['Semua', 'All'],
    ['Semua Status', 'All Statuses'],
    ['Semua Bahan', 'All Materials'],
    ['Semua Tanggal', 'All Dates'],
    ['Bulan Ini', 'This Month'],
    ['Pengiriman Terbaru', 'Recent Shipments'],
    ['Daftar Customer', 'Customer List'],
    ['Data Customer', 'Customer Data'],
    ['Master Bahan', 'Material Master'],
    ['Master Data Bahan', 'Material Master Data'],
    ['Usage Bahan', 'Material Usage'],
    ['Pemakaian bahan dari seluruh item Delivery Order yang diimpor.', 'Material usage from all imported Delivery Order items.'],
    ['Pemakaian Bahan · M2', 'Material Usage · M2'],
    ['Jenis Bahan', 'Material Types'],
    ['Total Berat · KG', 'Total Weight · KG'],
    ['Rekap Bahan', 'Material Summary'],
    ['Detail per SJ', 'Detail per DO'],
    ['Nama Bahan', 'Material Name'],
    ['Jumlah SJ', 'DO Count'],
    ['Total Berat KG', 'Total Weight (KG)'],
    ['Total Berat (KG) · Line Dipilih', 'Total Weight (KG) · Selected Lines'],
    ['Total Berat (KG)', 'Total Weight (KG)'],
    ['Berat (KG)', 'Weight (KG)'],
    ['Bahan / Lapis', 'Material / Layer'],
    ['Dasar tanggal', 'Date basis'],
    ['Tanggal SJ', 'DO Date'],
    ['Tanggal Import', 'Import Date'],
    ['Dari', 'From'],
    ['Sampai', 'To'],
    ['Bahan', 'Material'],
    ['Export Excel', 'Export Excel'],
    ['SJ Pool', 'DO Pool'],
    ['Belum Ready', 'Not Ready'],
    ['Pending / Gagal', 'Pending / Failed'],
    ['Gagal Kirim', 'Delivery Failed'],
    ['Pending Kurir', 'Courier Pending'],
    ['Menunggu Pickup', 'Awaiting Pickup'],
    ['Diambil', 'Picked Up'],
    ['Sudah Diambil', 'Picked Up'],
    ['Tugaskan', 'Assign'],
    ['Cetak', 'Print'],
    ['Tutup', 'Close'],
    ['Batal', 'Cancel'],
    ['Simpan', 'Save'],
    ['Simpan ke Pool', 'Save to Pool'],
    ['Simpan material', 'Save material'],
    ['Selesai', 'Done'],
    ['Tambah', 'Add'],
    ['Tambah Customer', 'Add Customer'],
    ['Muat Ulang', 'Refresh'],
    ['Muat ulang', 'Refresh'],
    ['Detail Item', 'Item Details'],
    ['Detail item', 'Item Details'],
    ['Tanggal', 'Date'],
    ['Alamat', 'Address'],
    ['Wilayah', 'Region'],
    ['Berat', 'Weight'],
    ['Aksi', 'Actions'],
    ['Pilih', 'Select'],
    ['Jenis', 'Type'],
    ['Material & Finishing', 'Material & Finishing'],
    ['Pilih bahan / varian', 'Select material / variant'],
    ['Pilih Sticker Vynil', 'Select Vinyl Sticker'],
    ['Tanpa tambahan stiker', 'No extra sticker'],
    ['Tanpa tambahan laminasi', 'No extra lamination'],
    ['Sesuai nama barang', 'Match item name'],
    ['Jasa / tanpa berat', 'Service / no weight'],
    ['Belum dipilih', 'Not selected'],
    ['Belum diatur', 'Not set'],
    ['Terisi', 'Assigned'],
    ['Isi Admin', 'Set Admin'],
    ['Isi Admin sekaligus', 'Bulk Set Admin'],
    ['Daftar Admin', 'Admin Directory'],
    ['Nama Admin', 'Admin Name'],
    ['Terapkan Admin', 'Apply Admin'],
    ['Pilih admin', 'Select admin'],
    ['Pilih semua hasil', 'Select all results'],
    ['Batal pilih', 'Clear selection'],
    ['Belum ada file dipilih.', 'No file selected yet.'],
    ['Belum ada Delivery Order di pool.', 'No Delivery Orders in pool yet.'],
    ['Belum ada data pengiriman.', 'No shipment data yet.'],
    ['Belum ada pemakaian bahan pada rentang ini.', 'No material usage in this date range.'],
    ['Belum ada customer yang sesuai.', 'No matching customers found.'],
    ['Memuat customer...', 'Loading customers...'],
    ['Tidak ada notifikasi baru.', 'No new notifications.'],
    ['Notifikasi System', 'System Notifications'],
    ['Lihat Semua Alert di Dashboard', 'View All Alerts in Dashboard'],
    ['Rumus: M2 × (KG/M2 bahan utama + stiker + laminasi).', 'Formula: M2 × (KG/M2 base material + sticker + lamination).'],
    ['-- Pilih Kurir Motor atau Driver Mobil --', '-- Select Motorcycle Courier or Car Driver --'],
    ['Pilih Kurir', 'Select Courier'],
    ['Filter', 'Filter'],
    ['Kolom Alamat', 'Address Column'],
    ['Ukuran', 'Size'],
    ['ukuran', 'size'],
    ['Produksi Cikokol', 'Cikokol Production'],
    ['Branch cikokol', 'Cikokol Branch'],
    ['Branch Cikokol', 'Cikokol Branch'],
    ['Cari No. DO, Customer...', 'Search DO No., Customer...'],
    ['Cari No. DO / Customer...', 'Search DO No. / Customer...'],
    ['Cari customer, admin, region...', 'Search customer, admin, region...'],
    ['Cari bahan, SJ, item...', 'Search material, DO, item...'],
    ['Cari admin...', 'Search admin...'],
    ['Cari...', 'Search...'],
    // SPK Local & Production Corporate Phrases
    ['Laporan SPK (Bahan & Tinta)', 'Material & Ink Report'],
    ['SKU Barang Jadi', 'Finished Goods'],
    ['Dashboard Wall', 'Production Wall'],
    ['Tugas Operator (By ID)', 'Operator Tasks'],
    ['Branch & Divisi Mesin', 'Branches & Machines'],
    ['QC Inspection', 'QC Inspection'],
    ['Stok Bahan', 'Inventory'],
    ['Stok Opname', 'Stock Opname'],
    ['Stok Realtime', 'Real-Time Stock'],
    ['Kekurangan Bahan', 'Material Shortages'],
    ['Master Supplier', 'Suppliers'],
    ['Riwayat Proses', 'Process Log'],
    ['Scan SJ Supplier (OCR)', 'Scan Supplier DO (OCR)'],
    ['Report Dashboard', 'Report Dashboard'],
    // Sidebar Groups & Sub-Items (ID <-> Corporate EN)
    ['Produksi', 'Production'],
    ['Logistik & Pengiriman', 'Logistics & Shipping'],
    ['Analitik & Laporan', 'Analytics & Report'],
    ['Pengaturan', 'Settings'],
    ['Mode Gelap', 'Dark Mode'],
    ['Import SPK', 'SPK Import'],
    ['Jadwal Produksi', 'Production Scheduling'],
    ['Monitor Produksi', 'Production View'],
    ['Inspeksi QC', 'QC Inspection'],
    ['Import Surat Jalan', 'Delivery Order Import'],
    ['Pelacakan Live', 'Live Tracking'],
    ['Surat Jalan', 'Delivery Order'],
    ['Dispatch Manual', 'Manual Dispatch'],
    ['Armada', 'Fleet Inventory'],
    ['Perbandingan Volume', 'Volume Comparison'],
    ['Laporan Efisiensi', 'Efficiency Report'],
    ['Laporan Waste', 'Waste Report'],
    ['Analisis Biaya', 'Cost Analysis'],
    ['Laporan Pengiriman', 'Shipping Report'],
    ['Audit Kurir Harian', 'Daily Courier Audit'],
    ['Performa Kurir (KPI)', 'Courier Performance (KPI)'],
    ['Arsip Foto PoD', 'PoD Photo Archive'],
    ['Chat Kurir', 'Drivers Chat'],
    ['Pemakaian Bahan', 'Usage'],
    ['Bahan & SKU', 'Materials & SKU'],
    ['Mesin Produksi', 'Production Machines'],
    ['Operator Mesin', 'Machine Operators'],
    ['Cabang / Branch', 'Branches'],
    ['Database Customer', 'Customer Database'],
    ['Pendahuluan', 'Overview'],
    ['View as Operator', 'View as Operator']
];

const I18N_REGEX_RULES = [
    { id: /^(\d+)\s+DO aktif$/i, en: '$1 active DOs', rev: /^(\d+)\s+active DOs?$/i, toId: '$1 DO aktif' },
    { id: /^(\d+)\s+dipilih$/i, en: '$1 selected', rev: /^(\d+)\s+selected$/i, toId: '$1 dipilih' },
    { id: /^(\d+)\s+\/\s+(\d+)\s+line dipilih$/i, en: '$1 / $2 lines selected', rev: /^(\d+)\s+\/\s+(\d+)\s+lines selected$/i, toId: '$1 / $2 line dipilih' },
    { id: /^(\d+)\s+line belum dihitung$/i, en: '$1 lines uncalculated', rev: /^(\d+)\s+lines? uncalculated$/i, toId: '$1 line belum dihitung' },
    { id: /^(\d+)\s+Delivery Order$/i, en: '$1 Delivery Orders', rev: /^(\d+)\s+Delivery Orders?$/i, toId: '$1 Delivery Order' },
    { id: /^Menampilkan\s+(\d+)[–-](\d+)\s+dari\s+(\d+)\s+(data|customer)$/i, en: 'Showing $1–$2 of $3 $4', rev: /^Showing\s+(\d+)[–-](\d+)\s+of\s+(\d+)\s+(data|customer)$/i, toId: 'Menampilkan $1–$2 dari $3 $4' },
    { id: /^(\d+)\s+dipilih dari\s+(\d+)\s+hasil$/i, en: '$1 selected of $2 results', rev: /^(\d+)\s+selected of\s+(\d+)\s+results$/i, toId: '$1 dipilih dari $2 hasil' },
    { id: /^Pilih semua hasil\s+\((\d+)\)$/i, en: 'Select all results ($1)', rev: /^Select all results\s+\((\d+)\)$/i, toId: 'Pilih semua hasil ($1)' }
];

const __i18nOrigText = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
const __i18nOrigAttr = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
const __i18nIdToEn = new Map(I18N_PHRASES);
const __i18nEnToId = new Map(I18N_PHRASES.map(([id, en]) => [en, id]));
let __i18nObserverPaused = false;

function translateString(raw, targetLang) {
    if (!raw || typeof raw !== 'string') return raw;
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    const lead = raw.slice(0, raw.indexOf(trimmed));
    const trail = raw.slice(raw.indexOf(trimmed) + trimmed.length);

    if (targetLang === 'en') {
        if (__i18nIdToEn.has(trimmed)) return lead + __i18nIdToEn.get(trimmed) + trail;
        for (const r of I18N_REGEX_RULES) {
            if (r.id.test(trimmed)) return lead + trimmed.replace(r.id, r.en) + trail;
        }
    } else {
        if (__i18nEnToId.has(trimmed)) return lead + __i18nEnToId.get(trimmed) + trail;
        for (const r of I18N_REGEX_RULES) {
            if (r.rev.test(trimmed)) return lead + trimmed.replace(r.rev, r.toId) + trail;
        }
    }
    return raw;
}

function translateSubtree(rootEl, targetLang) {
    if (!rootEl || !document.createTreeWalker) return;
    __i18nObserverPaused = true;
    try {
        const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
            const parentTag = node.parentElement ? node.parentElement.tagName : '';
            if (parentTag === 'SCRIPT' || parentTag === 'STYLE' || parentTag === 'NOSCRIPT') continue;
            if (__i18nOrigText && !__i18nOrigText.has(node)) {
                __i18nOrigText.set(node, node.nodeValue);
            }
            const base = __i18nOrigText ? __i18nOrigText.get(node) : node.nodeValue;
            const nextVal = targetLang === 'en' ? translateString(base, 'en') : translateString(base, 'id');
            if (node.nodeValue !== nextVal) node.nodeValue = nextVal;
        }

        if (rootEl.querySelectorAll) {
            rootEl.querySelectorAll('[placeholder], [title], [aria-label]').forEach(el => {
                if (__i18nOrigAttr && !__i18nOrigAttr.has(el)) {
                    __i18nOrigAttr.set(el, {
                        placeholder: el.getAttribute('placeholder'),
                        title: el.getAttribute('title'),
                        'aria-label': el.getAttribute('aria-label')
                    });
                }
                const orig = __i18nOrigAttr ? __i18nOrigAttr.get(el) : null;
                ['placeholder', 'title', 'aria-label'].forEach(attr => {
                    const val = orig ? orig[attr] : el.getAttribute(attr);
                    if (val) {
                        const nextAttr = translateString(val, targetLang);
                        if (el.getAttribute(attr) !== nextAttr) el.setAttribute(attr, nextAttr);
                    }
                });
            });
        }
    } finally {
        __i18nObserverPaused = false;
    }
}
window.translateSubtree = translateSubtree;

let __i18nScheduled = false;
function scheduleI18nRefresh() {
    if (__i18nScheduled || (window.currentAppLanguage || 'id') !== 'en') return;
    __i18nScheduled = true;
    const raf = window.requestAnimationFrame || (fn => setTimeout(fn, 20));
    raf(() => {
        __i18nScheduled = false;
        translateSubtree(document.body, window.currentAppLanguage || 'id');
    });
}

function applyAppLanguage(lang) {
    const normalized = lang === 'en' ? 'en' : 'id';
    window.currentAppLanguage = normalized;
    document.documentElement.lang = normalized === 'en' ? 'en' : 'id';

    document.querySelectorAll('#lang-switcher .lang-switcher-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.lang === normalized);
    });

    translateSubtree(document.body, normalized);

    const activeView = document.querySelector('.view-section.active');
    const activeId = window.__currentPageTitleKey || (activeView ? activeView.id.replace(/^view-/, '') : 'dashboard');
    updatePageTitleHeader(activeId);

    document.querySelectorAll('iframe').forEach(frame => {
        try {
            if (frame.contentWindow) {
                frame.contentWindow.postMessage({ type: 'wtrack:setLang', lang: normalized }, location.origin);
            }
        } catch (_) {}
    });
}
window.applyAppLanguage = applyAppLanguage;

window.addEventListener('message', ev => {
    if (ev.origin !== location.origin) return;
    if (ev.data && ev.data.type === 'wtrack:langChanged') {
        const next = ev.data.lang === 'en' ? 'en' : 'id';
        if (window.currentAppLanguage !== next) {
            setAppLanguage(next);
        }
    }
});

function setAppLanguage(lang) {
    const normalized = lang === 'en' ? 'en' : 'id';
    try { localStorage.setItem('wtrack_lang', normalized); } catch (_) {}
    applyAppLanguage(normalized);
}
window.setAppLanguage = setAppLanguage;

document.addEventListener('DOMContentLoaded', () => {
    let saved = 'id';
    try { saved = localStorage.getItem('wtrack_lang') || 'id'; } catch (_) {}
    applyAppLanguage(saved);
    if (typeof MutationObserver === 'function' && document.body) {
        const obs = new MutationObserver(() => {
            if (!__i18nObserverPaused) {
                scheduleI18nRefresh();
            }
        });
        obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
});
