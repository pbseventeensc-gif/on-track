package com.KurirKita

import android.Manifest
import android.annotation.SuppressLint
import android.app.*
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.os.BatteryManager
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.KurirKita.model.CourierLocation
import com.google.android.gms.location.*
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.database.FirebaseDatabase
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore

class TrackingService : Service() {

    private val database = FirebaseDatabase.getInstance("https://ontrack-fccb8-default-rtdb.asia-southeast1.firebasedatabase.app").getReference("courier_live_location")
    private lateinit var fusedLocationClient: FusedLocationProviderClient
    private lateinit var locationCallback: LocationCallback
    
    private var lastLocation: Location? = null
    private var totalDistanceKm: Double = 0.0
    private var trackingIntervalMs: Long = 20000L // 20 detik (Hemat baterai & anti panas)
    private var trackingMinDistance: Float = 20f  // Minimal gerak 20 meter baru update GPS
    private var courierBranchKey: String = "pusat"
    private var lastTrackingConfigSnapshot: DocumentSnapshot? = null

    private fun normalizeBranchKey(raw: String?): String {
        val compact = (raw ?: "").lowercase().replace(Regex("[^a-z0-9]+"), "")
        return when {
            compact.isEmpty() || compact == "pusat" || compact == "all" -> "pusat"
            compact == "cikokol" -> "cikokol"
            compact == "pasarminggu" || compact == "pasming" -> "pasar_minggu"
            else -> (raw ?: "pusat").lowercase().trim().replace(Regex("\\s+"), "_")
        }
    }

    private fun applyRemoteTrackingConfig(snapshot: DocumentSnapshot?) {
        if (snapshot == null || !snapshot.exists()) return
        val branchesMap = snapshot.get("branches") as? Map<*, *>
        val branchCfg = branchesMap?.get(courierBranchKey) as? Map<*, *>

        val rawInterval = (branchCfg?.get("intervalMs") as? Number)?.toLong()
            ?: if (courierBranchKey == "pusat") snapshot.getLong("intervalMs") else null

        // Decouple GPS movement distance from geofenceRadius (>= 200m)
        val rawBranchDist = (branchCfg?.get("trackingMinDistance") as? Number)?.toDouble()
        val rawLegacyDist = if (courierBranchKey == "pusat") {
            snapshot.getDouble("trackingMinDistance")
                ?: snapshot.getDouble("minDistance")?.takeIf { it < 200.0 }
        } else null
        val newDistance = (rawBranchDist ?: rawLegacyDist)?.toFloat()?.coerceIn(10f, 100f)

        var changed = false
        if (rawInterval != null && rawInterval >= 10000L && rawInterval != trackingIntervalMs) {
            trackingIntervalMs = rawInterval
            changed = true
        }
        if (newDistance != null && newDistance != trackingMinDistance) {
            trackingMinDistance = newDistance
            changed = true
        }

        if (changed) {
            Log.d("TrackingService", "Silent config sync ($courierBranchKey): $trackingIntervalMs ms, $trackingMinDistance m")
            startLocationUpdates()
        }
    }

    override fun onCreate() {
        super.onCreate()
        fusedLocationClient = LocationServices.getFusedLocationProviderClient(this)

        val currentUid = FirebaseAuth.getInstance().currentUser?.uid
        if (currentUid != null) {
            FirebaseFirestore.getInstance().collection("users").document(currentUid).get()
                .addOnSuccessListener { userDoc ->
                    val branchRaw = userDoc?.getString("branchId")
                    val resolved = normalizeBranchKey(branchRaw)
                    if (resolved != courierBranchKey) {
                        courierBranchKey = resolved
                        applyRemoteTrackingConfig(lastTrackingConfigSnapshot)
                    }
                }
        }
        
        // Listen for remote settings silently (isolated per branch)
        FirebaseFirestore.getInstance().collection("config").document("tracking")
            .addSnapshotListener { snapshot, _ ->
                lastTrackingConfigSnapshot = snapshot
                applyRemoteTrackingConfig(snapshot)
            }

        locationCallback = object : LocationCallback() {
            override fun onLocationResult(locationResult: LocationResult) {
                locationResult.lastLocation?.let { location ->
                    updateTelemetry(location)
                }
            }
        }
    }

    private fun updateTelemetry(location: Location) {
        // Filter akurasi GPS buruk (> 35m) agar tidak terjadi GPS loncat / drift saat parkir atau di dalam gedung
        if (location.hasAccuracy() && location.accuracy > 35f) {
            return
        }

        val courierId = FirebaseAuth.getInstance().currentUser?.uid ?: "anonymous"
        
        // Smart Odometer: Hanya hitung jarak jika perpindahan nyata >= 15m dan <= 2000m
        lastLocation?.let { prev ->
            val distance = prev.distanceTo(location) // meters
            if (distance in 15f..2000f) {
                // Faktor koreksi lekukan jalan raya (1.18x dari garis lurus antar titik sampel)
                totalDistanceKm += ((distance * 1.18) / 1000.0)
            }
        }
        lastLocation = location

        // Get Battery Level
        val batteryStatus: Intent? = IntentFilter(Intent.ACTION_BATTERY_CHANGED).let { ifilter ->
            applicationContext.registerReceiver(null, ifilter)
        }
        val batteryLevel = batteryStatus?.let { intent ->
            val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
            val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
            (level * 100 / scale.toFloat()).toInt()
        } ?: 0

        val courierLocation = CourierLocation(
            courierId = courierId,
            lat = location.latitude,
            lng = location.longitude,
            batteryLevel = batteryLevel,
            lastUpdated = Timestamp.now(),
            totalDistanceKm = totalDistanceKm
        )

        database.child(courierId).setValue(courierLocation)
        Log.d("TrackingService", "Telemetry sent: $courierLocation")
    }

    private fun hasLocationPermission(): Boolean {
        val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    @SuppressLint("MissingPermission")
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!hasLocationPermission()) {
            Log.w("TrackingService", "Location permission missing; stopping TrackingService.")
            stopSelf()
            return START_NOT_STICKY
        }

        createNotificationChannel()
        val notification = NotificationCompat.Builder(this, "tracking_channel")
            .setContentTitle("Traffic Well Aktif")
            .setContentText("Sedang melacak lokasi perjalanan...")
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setOngoing(true)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(1, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        } else {
            startForeground(1, notification)
        }
        startLocationUpdates()

        return START_STICKY
    }

    @SuppressLint("MissingPermission")
    private fun startLocationUpdates() {
        fusedLocationClient.removeLocationUpdates(locationCallback)
        
        val locationRequest = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, trackingIntervalMs)
            .setMinUpdateIntervalMillis(trackingIntervalMs / 2)
            .setMinUpdateDistanceMeters(trackingMinDistance) // Filter by radius/distance
            .build()

        fusedLocationClient.requestLocationUpdates(locationRequest, locationCallback, null)
    }

    private fun showConfigUpdateNotification() {
        val intervalText = if (trackingIntervalMs >= 60000) "${trackingIntervalMs / 60000} Menit" else "${trackingIntervalMs / 1000} Detik"
        val distanceText = if (trackingMinDistance >= 1000) "${trackingMinDistance / 1000} KM" else "${trackingMinDistance.toInt()} Meter"
        
        val channelId = "config_force_loud_v5" // New channel ID to bypass system cached settings
        val manager = getSystemService(NotificationManager::class.java)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val name = "SINKRONISASI ATURAN"
            val importance = NotificationManager.IMPORTANCE_HIGH
            val channel = NotificationChannel(channelId, name, importance).apply {
                description = "Notifikasi perubahan aturan pelacakan"
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 1000, 500, 1000)
                setSound(android.provider.Settings.System.DEFAULT_NOTIFICATION_URI, 
                    android.media.AudioAttributes.Builder()
                        .setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION)
                        .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build())
                setLockscreenVisibility(Notification.VISIBILITY_PUBLIC)
                setShowBadge(true)
            }
            manager.createNotificationChannel(channel)
        }

        val notification = NotificationCompat.Builder(this, channelId)
            .setContentTitle("KEBIJAKAN BARU DITERAPKAN")
            .setContentText("Kirim tiap $intervalText / $distanceText")
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVibrate(longArrayOf(0, 1000, 500, 1000))
            .setSound(android.provider.Settings.System.DEFAULT_NOTIFICATION_URI)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setAutoCancel(true)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .build()

        manager.notify(System.currentTimeMillis().toInt(), notification)
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                "tracking_channel",
                "Courier Tracking",
                NotificationManager.IMPORTANCE_LOW
            )
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(channel)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        super.onDestroy()
        fusedLocationClient.removeLocationUpdates(locationCallback)
    }
}
