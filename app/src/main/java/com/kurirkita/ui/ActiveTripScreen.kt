package com.KurirKita.ui

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.os.Build
import android.location.Location
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.draw.clip
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import coil.compose.rememberAsyncImagePainter
import com.KurirKita.model.Destination
import com.KurirKita.model.Trip
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.storage.FirebaseStorage
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import com.cloudinary.android.MediaManager
import com.cloudinary.android.callback.ErrorInfo
import com.cloudinary.android.callback.UploadCallback
import androidx.core.content.FileProvider
import java.io.File
import android.net.Uri
import java.io.ByteArrayOutputStream
import java.util.UUID

data class FleetVehicleOption(
    val id: String,
    val name: String,
    val plate: String,
    val category: String,
    val defaultPerson: String
)

val COMPANY_FLEET_VEHICLES = listOf(
    FleetVehicleOption("FLT-GMX-001", "Granmax B 9227 SCH (Agung)", "B 9227 SCH", "Granmax", "Agung"),
    FleetVehicleOption("FLT-GMX-002", "Granmax B 9939 SCH (Soleh)", "B 9939 SCH", "Granmax", "Soleh"),
    FleetVehicleOption("FLT-GMX-003", "Granmax B 9158 SCE (Romi)", "B 9158 SCE", "Granmax", "Romi"),
    FleetVehicleOption("FLT-GMX-004", "Granmax B 9278 SCD (Alan)", "B 9278 SCD", "Granmax", "Alan"),
    FleetVehicleOption("FLT-GMX-005", "Granmax B 9107 SCE (Yakub)", "B 9107 SCE", "Granmax", "Yakub"),
    FleetVehicleOption("FLT-GMX-006", "Granmax B 1004 BKP (Cadangan Gudang)", "B 1004 BKP", "Granmax", "Gudang"),
    FleetVehicleOption("FLT-TRK-001", "Truk Box B 9032 SCG (Iwan)", "B 9032 SCG", "Truk Box", "Iwan"),
    FleetVehicleOption("FLT-TRK-002", "Truk Box B 9177 SCH (Husen)", "B 9177 SCH", "Truk Box", "Husen"),
    FleetVehicleOption("FLT-TRK-003", "Truk Box B 9842 NCC (Altur)", "B 9842 NCC", "Truk Box", "Altur"),
    FleetVehicleOption("FLT-TRK-004", "Truk Box B 9084 SCH (Rizki)", "B 9084 SCH", "Truk Box", "Rizki"),
    FleetVehicleOption("FLT-PCK-001", "Pick Up B 9463 SAJ (Gudang)", "B 9463 SAJ", "Pick Up", "Gudang"),
    FleetVehicleOption("FLT-L30-001", "L300 B 9243 PCJ (Gudang)", "B 9243 PCJ", "L300", "Gudang")
)

object DraftPhotoManager {
    fun getSjFile(context: android.content.Context, tripId: String, stopIndex: Int): File {
        return File(context.filesDir, "draft_${tripId}_stop_${stopIndex}_sj.jpg")
    }
    fun getItemFile(context: android.content.Context, tripId: String, stopIndex: Int, index: Int): File {
        return File(context.filesDir, "draft_${tripId}_stop_${stopIndex}_item_${index}.jpg")
    }
    fun getPendingFile(context: android.content.Context, tripId: String, stopIndex: Int): File {
        return File(context.filesDir, "draft_${tripId}_stop_${stopIndex}_pending.jpg")
    }
    fun clearDraftsForStop(context: android.content.Context, tripId: String, stopIndex: Int) {
        try {
            getSjFile(context, tripId, stopIndex).delete()
            getItemFile(context, tripId, stopIndex, 0).delete()
            getItemFile(context, tripId, stopIndex, 1).delete()
            getPendingFile(context, tripId, stopIndex).delete()
        } catch (_: Exception) {}
    }
}

fun decodeSampledBitmapFromFile(file: File, reqWidth: Int = 1024, reqHeight: Int = 1024): Bitmap? {
    if (!file.exists() || file.length() == 0L) return null
    return try {
        val options = android.graphics.BitmapFactory.Options().apply {
            inJustDecodeBounds = true
        }
        android.graphics.BitmapFactory.decodeFile(file.absolutePath, options)

        var inSampleSize = 1
        val height = options.outHeight
        val width = options.outWidth
        if (height > reqHeight || width > reqWidth) {
            val halfHeight = height / 2
            val halfWidth = width / 2
            while ((halfHeight / inSampleSize) >= reqHeight || (halfWidth / inSampleSize) >= reqWidth) {
                inSampleSize *= 2
            }
        }

        val decodeOptions = android.graphics.BitmapFactory.Options().apply {
            this.inSampleSize = inSampleSize
            this.inPreferredConfig = android.graphics.Bitmap.Config.RGB_565
        }

        var bitmap = android.graphics.BitmapFactory.decodeFile(file.absolutePath, decodeOptions)

        if (bitmap != null) {
            try {
                val exifInterface = android.media.ExifInterface(file.absolutePath)
                val orientation = exifInterface.getAttributeInt(
                    android.media.ExifInterface.TAG_ORIENTATION,
                    android.media.ExifInterface.ORIENTATION_UNDEFINED
                )
                val matrix = android.graphics.Matrix()
                when (orientation) {
                    android.media.ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
                    android.media.ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
                    android.media.ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
                }
                if (!matrix.isIdentity) {
                    bitmap = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
                }
            } catch (_: Exception) {}
        }
        bitmap
    } catch (_: Exception) {
        null
    }
}

@SuppressLint("MissingPermission")
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ActiveTripScreen(trip: Trip, onBack: () -> Unit, onChatClick: () -> Unit) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val db = FirebaseFirestore.getInstance()
    val auth = remember { FirebaseAuth.getInstance() }
    var currentTrip by remember { mutableStateOf(trip) }
    val storage = FirebaseStorage.getInstance()
    val fusedLocationClient = remember { LocationServices.getFusedLocationProviderClient(context) }
    var geofenceRadius by remember { mutableStateOf(200f) }

    val isDriver = remember(currentTrip) {
        val role = currentTrip.vehicleType.lowercase()
        val courierId = currentTrip.courierId.lowercase()
        val userEmail = auth.currentUser?.email?.lowercase() ?: ""
        role == "mobil" ||
        userEmail.contains("driver") ||
        listOf("agung", "iwan", "soleh", "romi", "alan", "yakub", "husen", "altur", "rizki", "firdaus").any {
            courierId.contains(it) || userEmail.contains(it)
        }
    }
    var showCarPickerDialog by remember { mutableStateOf(false) }

    LaunchedEffect(currentTrip.branchId) {
        val rawBranch = currentTrip.branchId.lowercase().replace(Regex("[^a-z0-9]+"), "")
        val branchKey = when {
            rawBranch.isEmpty() || rawBranch == "pusat" || rawBranch == "all" -> "pusat"
            rawBranch == "cikokol" -> "cikokol"
            rawBranch == "pasarminggu" || rawBranch == "pasming" -> "pasar_minggu"
            else -> currentTrip.branchId.lowercase().trim().replace(Regex("\\s+"), "_")
        }
        db.collection("config").document("tracking").addSnapshotListener { snap, _ ->
            val branches = snap?.get("branches") as? Map<*, *>
            val branchCfg = branches?.get(branchKey) as? Map<*, *>
            val branchRadius = (branchCfg?.get("geofenceRadius") as? Number)?.toFloat()
                ?: (branchCfg?.get("minDistance") as? Number)?.toFloat()
            val resolvedRadius = branchRadius
                ?: if (branchKey == "pusat") snap?.getDouble("geofenceRadius")?.toFloat() else null
            geofenceRadius = if (resolvedRadius != null && resolvedRadius > 0f) resolvedRadius else 200f
        }
    }

    DisposableEffect(trip.tripId) {
        val reg = db.collection("trips").document(trip.tripId).addSnapshotListener { s, _ ->
            s?.toObject(Trip::class.java)?.let { currentTrip = it }
        }
        onDispose { reg.remove() }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Detail Perjalanan", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) },
                navigationIcon = {
                    IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Kembali") }
                },
                actions = {
                    IconButton(onClick = onChatClick) {
                        Icon(Icons.AutoMirrored.Filled.Chat, contentDescription = "Chat", tint = Color(0xFFF1C40F))
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface)
            )
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).padding(innerPadding).padding(horizontal = 16.dp)
        ) {
            // Auto-activate assigned trip directly without requiring "ACCEPT" button click
            LaunchedEffect(currentTrip.tripId, currentTrip.status) {
                if (currentTrip.status == "assigned") {
                    db.collection("trips").document(currentTrip.tripId).update(
                        "status", "in_progress",
                        "acceptedTime", Timestamp.now()
                    )
                    fusedLocationClient.lastLocation.addOnSuccessListener { loc ->
                        if (loc != null) {
                            db.collection("trips").document(currentTrip.tripId).update(
                                "acceptLatitude", loc.latitude,
                                "acceptLongitude", loc.longitude
                            )
                        }
                    }
                }
            }

            Card(
                modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                shape = RoundedCornerShape(12.dp)
            ) {
                Row(modifier = Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("STATUS SAAT INI", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f))
                        Text(
                            if (currentTrip.status == "assigned") "TUGAS HARI INI" else currentTrip.status.replace("_", " ").uppercase(),
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Black
                        )
                    }
                }
            }

            if (isDriver) {
                Card(
                    modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = if (currentTrip.vehiclePlate.isNotEmpty()) Color(0xFFF0FDF4) else Color(0xFFFFFBEB)
                    ),
                    border = androidx.compose.foundation.BorderStroke(
                        width = 1.dp,
                        color = if (currentTrip.vehiclePlate.isNotEmpty()) Color(0xFF22C55E) else Color(0xFFF59E0B)
                    ),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                "ARMADA MOBIL PENGANTARAN",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = if (currentTrip.vehiclePlate.isNotEmpty()) Color(0xFF15803D) else Color(0xFFB45309)
                            )
                            Spacer(modifier = Modifier.height(2.dp))
                            if (currentTrip.vehiclePlate.isNotEmpty()) {
                                Text(
                                    text = currentTrip.vehicleName.ifEmpty { "Mobil: ${currentTrip.vehiclePlate}" },
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Black,
                                    color = Color(0xFF14532D)
                                )
                                Text(
                                    text = "Plat: ${currentTrip.vehiclePlate}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = Color(0xFF166534)
                                )
                            } else {
                                Text(
                                    text = "⚠️ Belum Memilih Mobil",
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Black,
                                    color = Color(0xFF9A3412)
                                )
                                Text(
                                    text = "Pilih mobil operasional yang digunakan hari ini",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = Color(0xFFB45309)
                                )
                            }
                        }

                        Button(
                            onClick = { showCarPickerDialog = true },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (currentTrip.vehiclePlate.isNotEmpty()) Color(0xFF16A34A) else Color(0xFFEA580C)
                            ),
                            shape = RoundedCornerShape(8.dp),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                        ) {
                            Icon(Icons.Default.DirectionsCar, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                if (currentTrip.vehiclePlate.isNotEmpty()) "Ganti" else "Pilih Mobil",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
            }

            if (showCarPickerDialog) {
                AlertDialog(
                    onDismissRequest = { showCarPickerDialog = false },
                    title = {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.DirectionsCar, contentDescription = null, tint = Color(0xFF15803D))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Pilih Mobil Pengantaran", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                        }
                    },
                    text = {
                        Column(modifier = Modifier.fillMaxWidth().heightIn(max = 420.dp).verticalScroll(rememberScrollState())) {
                            Text(
                                "Pilih armada operasional mobil yang Anda kendarai hari ini:",
                                style = MaterialTheme.typography.bodySmall,
                                color = Color.Gray,
                                modifier = Modifier.padding(bottom = 12.dp)
                            )

                            COMPANY_FLEET_VEHICLES.forEach { car ->
                                val isSelected = currentTrip.vehiclePlate == car.plate
                                Card(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 4.dp)
                                        .clickable {
                                            db.collection("trips").document(currentTrip.tripId).update(
                                                "vehiclePlate", car.plate,
                                                "vehicleName", car.name,
                                                "vehicleType", "mobil"
                                            ).addOnSuccessListener {
                                                Toast.makeText(context, "Mobil dipilih: ${car.name}", Toast.LENGTH_SHORT).show()
                                                showCarPickerDialog = false
                                            }.addOnFailureListener { e ->
                                                Toast.makeText(context, "Gagal simpan mobil: ${e.message}", Toast.LENGTH_SHORT).show()
                                            }
                                        },
                                    colors = CardDefaults.cardColors(
                                        containerColor = if (isSelected) Color(0xFFDCFCE7) else MaterialTheme.colorScheme.surfaceVariant
                                    ),
                                    border = if (isSelected) androidx.compose.foundation.BorderStroke(2.dp, Color(0xFF16A34A)) else null,
                                    shape = RoundedCornerShape(8.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().padding(12.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            if (car.category == "Truk Box") "🚚" else "🚐",
                                            style = MaterialTheme.typography.titleLarge,
                                            modifier = Modifier.padding(end = 12.dp)
                                        )
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(car.name, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodyMedium)
                                            Text("Plat: ${car.plate} • Default: ${car.defaultPerson}", style = MaterialTheme.typography.labelSmall, color = Color.Gray)
                                        }
                                        if (isSelected) {
                                            Icon(Icons.Default.Check, contentDescription = null, tint = Color(0xFF16A34A))
                                        }
                                    }
                                }
                            }
                        }
                    },
                    confirmButton = {
                        TextButton(onClick = { showCarPickerDialog = false }) {
                            Text("Tutup")
                        }
                    }
                )
            }

            Text("Titik Tujuan", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.padding(bottom = 8.dp))

            LazyColumn(modifier = Modifier.fillMaxSize()) {
                items(
                    items = currentTrip.destinations.sortedBy { it.stopIndex },
                    key = { it.stopIndex }
                ) { dest ->
                    DestinationItem(
                        dest = dest,
                        currentTrip = currentTrip,
                        client = fusedLocationClient,
                        radius = geofenceRadius,
                        isDriver = isDriver,
                        onRequestCarPicker = { showCarPickerDialog = true },
                        onUpdateStatus = { status ->
                            updateDestinationStatus(db, currentTrip, dest, status, null)
                        },
                        onUpdateWithCategorizedPhotos = { status, sjBmp, itemBmps ->
                            uploadCategorizedPhotosAndUpdate(context, storage, db, currentTrip, dest, sjBmp, itemBmps, status)
                        },
                        onUpdatePendingApproval = { reason, photoBmp ->
                            uploadPendingProofPhotoAndUpdate(context, storage, db, currentTrip, dest, reason, photoBmp)
                        }
                    )
                }
                item { Spacer(modifier = Modifier.height(20.dp)) }
            }
        }
    }
}

@SuppressLint("MissingPermission")
private fun validateSecurityAndLocation(
    context: android.content.Context,
    client: com.google.android.gms.location.FusedLocationProviderClient,
    targetLat: Double,
    targetLng: Double,
    radius: Float,
    onValid: () -> Unit
) {
    if (targetLat == 0.0 && targetLng == 0.0) {
        onValid()
        return
    }

    client.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, CancellationTokenSource().token).addOnSuccessListener { loc ->
        if (loc == null) {
            client.lastLocation.addOnSuccessListener { lastLoc ->
                if (lastLoc != null) {
                    checkLocationAndExecute(context, lastLoc, targetLat, targetLng, radius, onValid)
                } else {
                    Toast.makeText(context, "GPS belum terdeteksi", Toast.LENGTH_SHORT).show()
                }
            }.addOnFailureListener {
                Toast.makeText(context, "Gagal membaca GPS", Toast.LENGTH_SHORT).show()
            }
            return@addOnSuccessListener
        }
        checkLocationAndExecute(context, loc, targetLat, targetLng, radius, onValid)
    }.addOnFailureListener {
        client.lastLocation.addOnSuccessListener { lastLoc ->
            if (lastLoc != null) {
                checkLocationAndExecute(context, lastLoc, targetLat, targetLng, radius, onValid)
            } else {
                Toast.makeText(context, "Gagal membaca GPS", Toast.LENGTH_SHORT).show()
            }
        }.addOnFailureListener {
            Toast.makeText(context, "Gagal membaca GPS", Toast.LENGTH_SHORT).show()
        }
    }
}

private fun checkLocationAndExecute(
    context: android.content.Context,
    loc: Location,
    targetLat: Double,
    targetLng: Double,
    radius: Float,
    onValid: () -> Unit
) {
    val isMock = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) loc.isMock else @Suppress("DEPRECATION") loc.isFromMockProvider
    if (isMock) {
        Toast.makeText(context, "🚨 Fake GPS terdeteksi!", Toast.LENGTH_LONG).show()
        return
    }
    if (targetLat == 0.0 && targetLng == 0.0) {
        onValid()
        return
    }
    val ageMs = System.currentTimeMillis() - loc.time
    if (loc.time > 0L && ageMs > 60_000L) {
        Toast.makeText(context, "Lokasi GPS sudah usang. Tunggu sinyal GPS terbaru lalu coba lagi.", Toast.LENGTH_LONG).show()
        return
    }
    val res = FloatArray(1)
    Location.distanceBetween(loc.latitude, loc.longitude, targetLat, targetLng, res)
    if (loc.hasAccuracy() && loc.accuracy > 150f) {
        val maxAllowedWithUncertainty = radius + minOf(loc.accuracy, 2500f)
        if (res[0] <= maxAllowedWithUncertainty) {
            onValid()
        } else {
            Toast.makeText(context, "Lokasi terlalu jauh dari titik tujuan (±%.0f m, GPS ±%.0f m). Aktifkan Lokasi Akurat (Precise) di pengaturan HP lalu coba lagi.".format(res[0], loc.accuracy), Toast.LENGTH_LONG).show()
        }
        return
    }
    val tolerance = if (loc.hasAccuracy()) minOf(30f, maxOf(0f, loc.accuracy)) else 0f
    val effectiveDistance = maxOf(0f, res[0] - tolerance)
    if (effectiveDistance > radius) {
        Toast.makeText(context, "Terlalu Jauh dari Lokasi! Jarak: %.0f m (Maks %.0f m)".format(res[0], radius), Toast.LENGTH_LONG).show()
    } else {
        onValid()
    }
}

@Composable
fun DestinationItem(
    dest: Destination,
    currentTrip: Trip,
    client: com.google.android.gms.location.FusedLocationProviderClient,
    radius: Float,
    isDriver: Boolean,
    onRequestCarPicker: () -> Unit,
    onUpdateStatus: (String) -> Unit,
    onUpdateWithCategorizedPhotos: (String, Bitmap?, List<Bitmap>) -> Unit,
    onUpdatePendingApproval: (String, Bitmap) -> Unit
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    var isUploading by remember { mutableStateOf(false) }

    androidx.compose.runtime.LaunchedEffect(dest.status, dest.proofPhotoUrl, dest.pendingProofPhotoUrl) {
        isUploading = false
    }

    var showPhotoDialog by remember { mutableStateOf(false) }
    var selectedFullImageUrl by remember { mutableStateOf<String?>(null) }

    // Persistent draft files on disk (survives LMK, camera app opening, and LazyColumn recycling)
    val sjFile = remember(currentTrip.tripId, dest.stopIndex) {
        DraftPhotoManager.getSjFile(context, currentTrip.tripId, dest.stopIndex)
    }
    val item0File = remember(currentTrip.tripId, dest.stopIndex) {
        DraftPhotoManager.getItemFile(context, currentTrip.tripId, dest.stopIndex, 0)
    }
    val item1File = remember(currentTrip.tripId, dest.stopIndex) {
        DraftPhotoManager.getItemFile(context, currentTrip.tripId, dest.stopIndex, 1)
    }
    val pendingFile = remember(currentTrip.tripId, dest.stopIndex) {
        DraftPhotoManager.getPendingFile(context, currentTrip.tripId, dest.stopIndex)
    }

    var draftVersion by rememberSaveable(currentTrip.tripId, dest.stopIndex) { mutableStateOf(0) }

    var capturedSjBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var capturedItem0Bitmap by remember { mutableStateOf<Bitmap?>(null) }
    var capturedItem1Bitmap by remember { mutableStateOf<Bitmap?>(null) }
    var pendingPhotoBitmap by remember { mutableStateOf<Bitmap?>(null) }

    LaunchedEffect(currentTrip.tripId, dest.stopIndex, draftVersion) {
        capturedSjBitmap = if (sjFile.exists() && sjFile.length() > 0) decodeSampledBitmapFromFile(sjFile, 1024, 1024) else null
        capturedItem0Bitmap = if (item0File.exists() && item0File.length() > 0) decodeSampledBitmapFromFile(item0File, 1024, 1024) else null
        capturedItem1Bitmap = if (item1File.exists() && item1File.length() > 0) decodeSampledBitmapFromFile(item1File, 1024, 1024) else null
        pendingPhotoBitmap = if (pendingFile.exists() && pendingFile.length() > 0) decodeSampledBitmapFromFile(pendingFile, 1024, 1024) else null
    }

    val capturedItemBitmaps = listOfNotNull(capturedItem0Bitmap, capturedItem1Bitmap)
    var activeCaptureMode by rememberSaveable { mutableStateOf("sj") } // "sj" or "item" or "pending"

    // Pending Approval Dialog state
    var showPendingDialog by remember { mutableStateOf(false) }
    var pendingReasonSelected by remember { mutableStateOf("Klien Tutup / Toko Belum Buka") }
    var customPendingReason by remember { mutableStateOf("") }

    var photoUriString by rememberSaveable { mutableStateOf<String?>(null) }

    val cameraLauncher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { success ->
        val currentUri = photoUriString?.let { Uri.parse(it) }
        if (success && currentUri != null) {
            try {
                val targetFile = when (activeCaptureMode) {
                    "sj" -> sjFile
                    "item" -> if (!item0File.exists() || item0File.length() == 0L) item0File else item1File
                    "pending" -> pendingFile
                    else -> null
                }
                if (targetFile != null) {
                    context.contentResolver.openInputStream(currentUri)?.use { input ->
                        targetFile.outputStream().use { output ->
                            input.copyTo(output)
                        }
                    }
                    draftVersion++
                    Toast.makeText(context, "Foto tersimpan aman", Toast.LENGTH_SHORT).show()
                }
            } catch (e: Exception) {
                Toast.makeText(context, "Gagal menyimpan foto: ${e.message}", Toast.LENGTH_SHORT).show()
            }
        }
    }

    fun launchCameraForSj() {
        try {
            activeCaptureMode = "sj"
            val file = File(context.cacheDir, "temp_proof_sj_${System.currentTimeMillis()}.jpg")
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            photoUriString = uri.toString()
            cameraLauncher.launch(uri)
        } catch (e: Exception) {
            Toast.makeText(context, "Gagal membuka kamera: ${e.message}", Toast.LENGTH_SHORT).show()
        }
    }

    fun launchCameraForItem() {
        if (capturedItemBitmaps.size >= 2) {
            Toast.makeText(context, "Maksimal 2 foto barang sudah diambil", Toast.LENGTH_SHORT).show()
            return
        }
        try {
            activeCaptureMode = "item"
            val file = File(context.cacheDir, "temp_proof_item_${System.currentTimeMillis()}.jpg")
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            photoUriString = uri.toString()
            cameraLauncher.launch(uri)
        } catch (e: Exception) {
            Toast.makeText(context, "Gagal membuka kamera: ${e.message}", Toast.LENGTH_SHORT).show()
        }
    }

    fun launchCameraForPending() {
        try {
            activeCaptureMode = "pending"
            val file = File(context.cacheDir, "temp_proof_pending_${System.currentTimeMillis()}.jpg")
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            photoUriString = uri.toString()
            cameraLauncher.launch(uri)
        } catch (e: Exception) {
            Toast.makeText(context, "Gagal membuka kamera: ${e.message}", Toast.LENGTH_SHORT).show()
        }
    }

    // Pending Approval Request Dialog
    if (showPendingDialog) {
        Dialog(onDismissRequest = { showPendingDialog = false }) {
            Card(
                modifier = Modifier.fillMaxWidth().padding(8.dp),
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("⚠️ Pending Shipment / Tunda", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        IconButton(onClick = { showPendingDialog = false }) {
                            Icon(Icons.Default.Close, contentDescription = "Tutup")
                        }
                    }

                    Spacer(modifier = Modifier.height(8.dp))
                    Text("Pilih Alasan:", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)

                    val reasons = listOf(
                        "Klien Tutup / Toko Belum Buka",
                        "Penerima Tidak Ada di Lokasi",
                        "Alamat Tidak Ditemukan / Salah",
                        "Lainnya"
                    )
                    reasons.forEach { r ->
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp)
                        ) {
                            RadioButton(
                                selected = (pendingReasonSelected == r),
                                onClick = { pendingReasonSelected = r }
                            )
                            Text(r, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(start = 4.dp))
                        }
                    }

                    if (pendingReasonSelected == "Lainnya") {
                        OutlinedTextField(
                            value = customPendingReason,
                            onValueChange = { customPendingReason = it },
                            label = { Text("Tuliskan Alasan") },
                            modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)
                        )
                    }

                    Spacer(modifier = Modifier.height(8.dp))
                    Text("Foto Bukti Pintu/Lokasi Tutup (Wajib):", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)

                    if (pendingPhotoBitmap != null) {
                        Card(
                            modifier = Modifier.fillMaxWidth().height(120.dp).padding(vertical = 6.dp),
                            shape = RoundedCornerShape(8.dp)
                        ) {
                            Image(
                                bitmap = pendingPhotoBitmap!!.asImageBitmap(),
                                contentDescription = "Foto Pintu Tutup",
                                modifier = Modifier.fillMaxSize(),
                                contentScale = androidx.compose.ui.layout.ContentScale.Crop
                            )
                        }
                    }

                    OutlinedButton(
                        onClick = { launchCameraForPending() },
                        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(if (pendingPhotoBitmap == null) "AMBIL FOTO LOKASI TUTUP" else "FOTO ULANG")
                    }

                    Spacer(modifier = Modifier.height(12.dp))
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                        TextButton(onClick = { showPendingDialog = false }) { Text("Batal") }
                        Spacer(modifier = Modifier.width(8.dp))
                        Button(
                            onClick = {
                                val finalReason = if (pendingReasonSelected == "Lainnya") customPendingReason.ifEmpty { "Klien Tutup" } else pendingReasonSelected
                                if (pendingPhotoBitmap == null) {
                                    Toast.makeText(context, "Wajib mengambil 1 foto lokasi tutup", Toast.LENGTH_SHORT).show()
                                    return@Button
                                }
                                showPendingDialog = false
                                isUploading = true
                                onUpdatePendingApproval(finalReason, pendingPhotoBitmap!!)
                            },
                            enabled = pendingPhotoBitmap != null,
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFE11D48), contentColor = Color.White),
                            shape = RoundedCornerShape(8.dp)
                        ) {
                            Text("KIRIM LAPORAN", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }

    if (showPhotoDialog && (dest.proofPhotoUrl.isNotEmpty() || dest.pendingProofPhotoUrl.isNotEmpty())) {
        Dialog(onDismissRequest = { showPhotoDialog = false }) {
            Card(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 550.dp),
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            "Foto Bukti Pengantaran",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        IconButton(onClick = { showPhotoDialog = false }) {
                            Icon(Icons.Default.Close, contentDescription = "Tutup")
                        }
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    LazyColumn(
                        modifier = Modifier.fillMaxWidth().weight(1f, fill = false),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        // Pending Proof Photo
                        if (dest.pendingProofPhotoUrl.isNotEmpty()) {
                            item {
                                Text(
                                    "🚨 Foto Lokasi/Pintu Tutup",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFFE11D48),
                                    modifier = Modifier.padding(bottom = 4.dp)
                                )
                                Card(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(220.dp)
                                        .clickable { selectedFullImageUrl = dest.pendingProofPhotoUrl },
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Box(modifier = Modifier.fillMaxSize()) {
                                        Image(
                                            painter = rememberAsyncImagePainter(dest.pendingProofPhotoUrl),
                                            contentDescription = null,
                                            modifier = Modifier.fillMaxSize(),
                                            contentScale = androidx.compose.ui.layout.ContentScale.Crop
                                        )
                                        Surface(
                                            color = Color(0xFFE11D48),
                                            shape = RoundedCornerShape(topStart = 8.dp, bottomEnd = 8.dp),
                                            modifier = Modifier.align(Alignment.TopStart)
                                        ) {
                                            Text(
                                                "🚨 Klien Tutup",
                                                color = Color.White,
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.Bold,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                            )
                                        }
                                        Surface(
                                            color = Color.Black.copy(0.6f),
                                            shape = RoundedCornerShape(topStart = 8.dp, bottomEnd = 8.dp),
                                            modifier = Modifier.align(Alignment.BottomEnd)
                                        ) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                            ) {
                                                Icon(
                                                    Icons.Default.ZoomIn,
                                                    contentDescription = null,
                                                    tint = Color.White,
                                                    modifier = Modifier.size(14.dp)
                                                )
                                                Spacer(modifier = Modifier.width(4.dp))
                                                Text(
                                                    "Ketuk untuk memperbesar",
                                                    color = Color.White,
                                                    style = MaterialTheme.typography.labelSmall,
                                                    fontWeight = FontWeight.Medium
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // 1. Show Surat Jalan Photo if present
                        if (dest.proofPhotoSj.isNotEmpty()) {
                            item {
                                Text(
                                    "📄 Surat Jalan (SJ)",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.padding(bottom = 4.dp)
                                )
                                Card(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(220.dp)
                                        .clickable { selectedFullImageUrl = dest.proofPhotoSj },
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Box(modifier = Modifier.fillMaxSize()) {
                                        Image(
                                            painter = rememberAsyncImagePainter(dest.proofPhotoSj),
                                            contentDescription = null,
                                            modifier = Modifier.fillMaxSize(),
                                            contentScale = androidx.compose.ui.layout.ContentScale.Crop
                                        )
                                        Surface(
                                            color = Color(0xFF1E40AF),
                                            shape = RoundedCornerShape(topStart = 8.dp, bottomEnd = 8.dp),
                                            modifier = Modifier.align(Alignment.TopStart)
                                        ) {
                                            Text(
                                                "📄 Surat Jalan",
                                                color = Color.White,
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.Bold,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                            )
                                        }
                                        Surface(
                                            color = Color.Black.copy(0.6f),
                                            shape = RoundedCornerShape(topStart = 8.dp, bottomEnd = 8.dp),
                                            modifier = Modifier.align(Alignment.BottomEnd)
                                        ) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                            ) {
                                                Icon(
                                                    Icons.Default.ZoomIn,
                                                    contentDescription = null,
                                                    tint = Color.White,
                                                    modifier = Modifier.size(14.dp)
                                                )
                                                Spacer(modifier = Modifier.width(4.dp))
                                                Text(
                                                    "Ketuk untuk memperbesar",
                                                    color = Color.White,
                                                    style = MaterialTheme.typography.labelSmall,
                                                    fontWeight = FontWeight.Medium
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // 2. Show Item Photos if present
                        if (dest.proofPhotoItems.isNotEmpty()) {
                            item {
                                Text(
                                    "📦 Foto Barang (${dest.proofPhotoItems.size})",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF15803D),
                                    modifier = Modifier.padding(top = 8.dp, bottom = 4.dp)
                                )
                            }
                            itemsIndexed(dest.proofPhotoItems) { idx, url ->
                                Card(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(220.dp)
                                        .clickable { selectedFullImageUrl = url },
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Box(modifier = Modifier.fillMaxSize()) {
                                        Image(
                                            painter = rememberAsyncImagePainter(url),
                                            contentDescription = null,
                                            modifier = Modifier.fillMaxSize(),
                                            contentScale = androidx.compose.ui.layout.ContentScale.Crop
                                        )
                                        Surface(
                                            color = Color(0xFF15803D),
                                            shape = RoundedCornerShape(topStart = 8.dp, bottomEnd = 8.dp),
                                            modifier = Modifier.align(Alignment.TopStart)
                                        ) {
                                            Text(
                                                "📦 Barang #${idx + 1}",
                                                color = Color.White,
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.Bold,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                            )
                                        }
                                        Surface(
                                            color = Color.Black.copy(0.6f),
                                            shape = RoundedCornerShape(topStart = 8.dp, bottomEnd = 8.dp),
                                            modifier = Modifier.align(Alignment.BottomEnd)
                                        ) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                            ) {
                                                Icon(
                                                    Icons.Default.ZoomIn,
                                                    contentDescription = null,
                                                    tint = Color.White,
                                                    modifier = Modifier.size(14.dp)
                                                )
                                                Spacer(modifier = Modifier.width(4.dp))
                                                Text(
                                                    "Ketuk untuk memperbesar",
                                                    color = Color.White,
                                                    style = MaterialTheme.typography.labelSmall,
                                                    fontWeight = FontWeight.Medium
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // Fallback for legacy single/comma-separated proofPhotoUrl
                        if (dest.proofPhotoSj.isEmpty() && dest.proofPhotoItems.isEmpty() && dest.pendingProofPhotoUrl.isEmpty() && dest.proofPhotoUrl.isNotEmpty()) {
                            val legacyUrls = dest.proofPhotoUrl.split(",").map { it.trim() }.filter { it.isNotEmpty() }
                            itemsIndexed(legacyUrls) { idx, url ->
                                Card(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(220.dp)
                                        .clickable { selectedFullImageUrl = url },
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Box(modifier = Modifier.fillMaxSize()) {
                                        Image(
                                            painter = rememberAsyncImagePainter(url),
                                            contentDescription = null,
                                            modifier = Modifier.fillMaxSize(),
                                            contentScale = androidx.compose.ui.layout.ContentScale.Crop
                                        )
                                        Surface(
                                            color = Color.Black.copy(0.6f),
                                            shape = RoundedCornerShape(topStart = 8.dp, bottomEnd = 8.dp),
                                            modifier = Modifier.align(Alignment.TopStart)
                                        ) {
                                            Text(
                                                "Foto #${idx + 1}",
                                                color = Color.White,
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.Bold,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                            )
                                        }
                                        Surface(
                                            color = Color.Black.copy(0.6f),
                                            shape = RoundedCornerShape(topStart = 8.dp, bottomEnd = 8.dp),
                                            modifier = Modifier.align(Alignment.BottomEnd)
                                        ) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                            ) {
                                                Icon(
                                                    Icons.Default.ZoomIn,
                                                    contentDescription = null,
                                                    tint = Color.White,
                                                    modifier = Modifier.size(14.dp)
                                                )
                                                Spacer(modifier = Modifier.width(4.dp))
                                                Text(
                                                    "Ketuk untuk memperbesar",
                                                    color = Color.White,
                                                    style = MaterialTheme.typography.labelSmall,
                                                    fontWeight = FontWeight.Medium
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (selectedFullImageUrl != null) {
        Dialog(
            onDismissRequest = { selectedFullImageUrl = null },
            properties = androidx.compose.ui.window.DialogProperties(usePlatformDefaultWidth = false)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black.copy(alpha = 0.95f))
                    .clickable { selectedFullImageUrl = null },
                contentAlignment = Alignment.Center
            ) {
                Image(
                    painter = rememberAsyncImagePainter(selectedFullImageUrl),
                    contentDescription = "Foto Bukti Fullsize",
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(16.dp),
                    contentScale = androidx.compose.ui.layout.ContentScale.Fit
                )

                IconButton(
                    onClick = { selectedFullImageUrl = null },
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .statusBarsPadding()
                        .padding(16.dp)
                        .background(Color.Black.copy(alpha = 0.6f), CircleShape)
                ) {
                    Icon(
                        imageVector = Icons.Default.Close,
                        contentDescription = "Tutup",
                        tint = Color.White
                    )
                }

                Surface(
                    color = Color.Black.copy(alpha = 0.6f),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .navigationBarsPadding()
                        .padding(bottom = 24.dp)
                ) {
                    Text(
                        text = "Ketuk di mana saja untuk menutup",
                        color = Color.White,
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Medium,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
                    )
                }
            }
        }
    }

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 8.dp)
            .then(
                if (dest.status == "pending" && dest.pendingReason.isNotEmpty()) {
                    Modifier.border(1.5.dp, Color(0xFFE11D48), RoundedCornerShape(16.dp))
                } else Modifier
            ),
        colors = CardDefaults.cardColors(
            containerColor = when (dest.status) {
                "done" -> MaterialTheme.colorScheme.primaryContainer.copy(0.4f)
                "pending_approval" -> Color(0xFFFFF7ED) // Orange-tint
                "pending" -> if (dest.pendingReason.isNotEmpty()) Color(0xFFFEF2F2) else MaterialTheme.colorScheme.surface // Red block if Klien Tutup
                else -> MaterialTheme.colorScheme.surface
            }
        ),
        shape = RoundedCornerShape(16.dp),
        elevation = CardDefaults.cardElevation(2.dp)
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(
                    shape = CircleShape,
                    color = when (dest.status) {
                        "done" -> Color(0xFF43A047)
                        "pending_approval" -> Color(0xFFEA580C)
                        "pending" -> if (dest.pendingReason.isNotEmpty()) Color(0xFFE11D48) else MaterialTheme.colorScheme.primary
                        else -> MaterialTheme.colorScheme.primary
                    },
                    modifier = Modifier.size(24.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            dest.stopIndex.toString(),
                            color = Color.White,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
                Spacer(modifier = Modifier.width(12.dp))
                Text(
                    text = dest.locationName,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.ExtraBold
                )
            }
            if (dest.address.isNotEmpty()) {
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = dest.address,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant.copy(0.7f)
                )
            }
            Spacer(modifier = Modifier.height(16.dp))
            if (dest.status == "done") {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        Icons.Default.CheckCircle,
                        contentDescription = null,
                        tint = Color(0xFF43A047),
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Terkirim", color = Color(0xFF43A047), fontWeight = FontWeight.Bold)
                    if (dest.proofPhotoUrl.isNotEmpty() || dest.proofPhotoSj.isNotEmpty() || dest.proofPhotoItems.isNotEmpty()) {
                        val count = if (dest.proofPhotoSj.isNotEmpty() || dest.proofPhotoItems.isNotEmpty()) {
                            (if (dest.proofPhotoSj.isNotEmpty()) 1 else 0) + dest.proofPhotoItems.size
                        } else {
                            dest.proofPhotoUrl.split(",").map { it.trim() }.filter { it.isNotEmpty() }.size
                        }
                        Spacer(modifier = Modifier.width(12.dp))
                        TextButton(onClick = { showPhotoDialog = true }) {
                            Text("LIHAT FOTO ($count)", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            } else if (dest.status == "pending_approval") {
                // Pending Approval State
                Column(modifier = Modifier.fillMaxWidth()) {
                    Surface(
                        color = Color(0xFFEA580C).copy(alpha = 0.15f),
                        shape = RoundedCornerShape(8.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(12.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.HourglassTop, contentDescription = null, tint = Color(0xFFEA580C), modifier = Modifier.size(18.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("MENUNGGU APPROVAL ADMIN (KLIEN TUTUP)", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = Color(0xFFEA580C))
                            }
                            if (dest.pendingReason.isNotEmpty()) {
                                Text("Alasan: ${dest.pendingReason}", style = MaterialTheme.typography.bodySmall, color = Color.Black, modifier = Modifier.padding(top = 4.dp))
                            }
                        }
                    }
                }
            } else if (dest.status == "pending" && dest.pendingReason.isNotEmpty()) {
                // Approved Pending State (Klien Tutup Verified)
                Column(modifier = Modifier.fillMaxWidth()) {
                    Surface(
                        color = Color(0xFFE11D48).copy(alpha = 0.15f),
                        shape = RoundedCornerShape(8.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(10.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.Cancel, contentDescription = null, tint = Color(0xFFE11D48), modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("PENDING - KLIEN TUTUP (APPROVED ADMIN)", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = Color(0xFFE11D48))
                            }
                            Text("Alasan: ${dest.pendingReason}", style = MaterialTheme.typography.bodySmall, color = Color.Black, modifier = Modifier.padding(top = 2.dp))
                        }
                    }
                }
            } else {
                if (dest.status == "pending") {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                        Button(
                            onClick = {
                                validateSecurityAndLocation(context, client, dest.latitude, dest.longitude, radius) {
                                    onUpdateStatus("arrived")
                                }
                            },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = MaterialTheme.colorScheme.secondaryContainer,
                                contentColor = MaterialTheme.colorScheme.onSecondaryContainer
                            )
                        ) {
                            Text("SAYA TIBA", fontWeight = FontWeight.Bold)
                        }
                    }
                } else if (dest.status == "arrived") {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalAlignment = Alignment.Start
                    ) {
                        Text(
                            "Upload Bukti Pengantaran",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.padding(bottom = 6.dp)
                        )

                        // COMPACT ROW FOR PHOTO CAPTURE & PREVIEWS
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(bottom = 8.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            // 1. SJ Photo Section (Compact)
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    "📄 Surat Jalan",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.padding(bottom = 4.dp)
                                )
                                if (capturedSjBitmap != null) {
                                    Box(
                                        modifier = Modifier
                                            .size(80.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                    ) {
                                        Image(
                                            bitmap = capturedSjBitmap!!.asImageBitmap(),
                                            contentDescription = "Foto SJ",
                                            modifier = Modifier.fillMaxSize(),
                                            contentScale = androidx.compose.ui.layout.ContentScale.Crop
                                        )
                                        IconButton(
                                            onClick = {
                                                sjFile.delete()
                                                capturedSjBitmap = null
                                                draftVersion++
                                            },
                                            enabled = !isUploading,
                                            modifier = Modifier
                                                .align(Alignment.TopEnd)
                                                .size(22.dp)
                                                .padding(2.dp)
                                                .background(Color.Black.copy(0.6f), CircleShape)
                                        ) {
                                            Icon(Icons.Default.Close, contentDescription = "Hapus", tint = Color.White, modifier = Modifier.size(12.dp))
                                        }
                                    }
                                } else {
                                    OutlinedButton(
                                        onClick = {
                                            validateSecurityAndLocation(context, client, dest.latitude, dest.longitude, radius) {
                                                launchCameraForSj()
                                            }
                                        },
                                        enabled = !isUploading,
                                        shape = RoundedCornerShape(8.dp),
                                        contentPadding = PaddingValues(4.dp),
                                        modifier = Modifier.height(36.dp).fillMaxWidth()
                                    ) {
                                        Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(14.dp))
                                        Spacer(modifier = Modifier.width(2.dp))
                                        Text("Ambil SJ", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }

                            // 2. Item Photos Section (Compact)
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    "📦 Barang (${capturedItemBitmaps.size}/2)",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF15803D),
                                    modifier = Modifier.padding(bottom = 4.dp)
                                )
                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    if (capturedItem0Bitmap != null) {
                                        Box(
                                            modifier = Modifier
                                                .size(38.dp)
                                                .clip(RoundedCornerShape(6.dp))
                                        ) {
                                            Image(
                                                bitmap = capturedItem0Bitmap!!.asImageBitmap(),
                                                contentDescription = "Barang 1",
                                                modifier = Modifier.fillMaxSize(),
                                                contentScale = androidx.compose.ui.layout.ContentScale.Crop
                                            )
                                            IconButton(
                                                onClick = {
                                                    item0File.delete()
                                                    if (item1File.exists()) {
                                                        item1File.renameTo(item0File)
                                                    }
                                                    draftVersion++
                                                },
                                                enabled = !isUploading,
                                                modifier = Modifier
                                                    .align(Alignment.TopEnd)
                                                    .size(16.dp)
                                                    .background(Color.Black.copy(0.6f), CircleShape)
                                            ) {
                                                Icon(Icons.Default.Close, contentDescription = "Hapus", tint = Color.White, modifier = Modifier.size(10.dp))
                                            }
                                        }
                                    }
                                    if (capturedItem1Bitmap != null) {
                                        Box(
                                            modifier = Modifier
                                                .size(38.dp)
                                                .clip(RoundedCornerShape(6.dp))
                                        ) {
                                            Image(
                                                bitmap = capturedItem1Bitmap!!.asImageBitmap(),
                                                contentDescription = "Barang 2",
                                                modifier = Modifier.fillMaxSize(),
                                                contentScale = androidx.compose.ui.layout.ContentScale.Crop
                                            )
                                            IconButton(
                                                onClick = {
                                                    item1File.delete()
                                                    draftVersion++
                                                },
                                                enabled = !isUploading,
                                                modifier = Modifier
                                                    .align(Alignment.TopEnd)
                                                    .size(16.dp)
                                                    .background(Color.Black.copy(0.6f), CircleShape)
                                            ) {
                                                Icon(Icons.Default.Close, contentDescription = "Hapus", tint = Color.White, modifier = Modifier.size(10.dp))
                                            }
                                        }
                                    }
                                    if (capturedItemBitmaps.size < 2) {
                                        OutlinedButton(
                                            onClick = {
                                                validateSecurityAndLocation(context, client, dest.latitude, dest.longitude, radius) {
                                                    launchCameraForItem()
                                                }
                                            },
                                            enabled = !isUploading,
                                            shape = RoundedCornerShape(8.dp),
                                            contentPadding = PaddingValues(4.dp),
                                            modifier = Modifier.height(36.dp).fillMaxWidth()
                                        ) {
                                            Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(14.dp))
                                            Spacer(modifier = Modifier.width(2.dp))
                                            Text("Ambil", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
                                        }
                                    }
                                }
                            }
                        }

                        // SUBMIT SECTION
                        val hasSj = capturedSjBitmap != null
                        val hasItems = capturedItemBitmaps.isNotEmpty()
                        val isPhotosComplete = hasSj && hasItems
                        val totalPhotos = (if (hasSj) 1 else 0) + capturedItemBitmaps.size

                        Row(
                            modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            OutlinedButton(
                                onClick = {
                                    validateSecurityAndLocation(context, client, dest.latitude, dest.longitude, radius) {
                                        showPendingDialog = true
                                    }
                                },
                                enabled = !isUploading,
                                colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFFE11D48)),
                                border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE11D48)),
                                shape = RoundedCornerShape(8.dp),
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                                modifier = Modifier.height(36.dp)
                            ) {
                                Icon(Icons.Default.Warning, contentDescription = null, modifier = Modifier.size(14.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("PENDING", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
                            }

                            Button(
                                onClick = {
                                    if (!isPhotosComplete) {
                                        android.widget.Toast.makeText(context, "Foto Surat Jalan dan Foto Barang wajib diambil sebelum menyelesaikan!", android.widget.Toast.LENGTH_LONG).show()
                                        return@Button
                                    }
                                    if (isDriver && currentTrip.vehiclePlate.isEmpty()) {
                                        android.widget.Toast.makeText(context, "Khusus Driver: Wajib memilih mobil pengantaran terlebih dahulu!", android.widget.Toast.LENGTH_LONG).show()
                                        onRequestCarPicker()
                                        return@Button
                                    }
                                    validateSecurityAndLocation(context, client, dest.latitude, dest.longitude, radius) {
                                        isUploading = true
                                        onUpdateWithCategorizedPhotos("done", capturedSjBitmap, capturedItemBitmaps)
                                    }
                                },
                                enabled = !isUploading && isPhotosComplete,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = Color(0xFFF1C40F),
                                    contentColor = Color.Black,
                                    disabledContainerColor = Color(0xFFE2E8F0),
                                    disabledContentColor = Color(0xFF94A3B8)
                                ),
                                shape = RoundedCornerShape(8.dp),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                                modifier = Modifier.height(36.dp)
                            ) {
                                if (isUploading) {
                                    CircularProgressIndicator(modifier = Modifier.size(16.dp), color = Color.Black, strokeWidth = 2.dp)
                                } else if (isPhotosComplete) {
                                    Text("KIRIM ($totalPhotos FOTO)", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Black)
                                } else if (!hasSj && !hasItems) {
                                    Text("FOTO SJ & BARANG WAJIB", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Black)
                                } else if (!hasSj) {
                                    Text("FOTO SJ WAJIB", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Black)
                                } else {
                                    Text("FOTO BARANG WAJIB", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Black)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun uploadPendingProofPhotoAndUpdate(
    context: android.content.Context,
    storage: FirebaseStorage,
    db: FirebaseFirestore,
    trip: Trip,
    dest: Destination,
    reason: String,
    photoBitmap: Bitmap
) {
    Thread {
        val bytes = compressBitmapToBytes(photoBitmap, maxDimension = 1200, quality = 75)
        uploadSinglePhotoBytes(storage, bytes) { url ->
            val updated = trip.destinations.map {
                if (it.stopIndex == dest.stopIndex) {
                    it.copy(
                        status = "pending_approval",
                        pendingReason = reason,
                        pendingProofPhotoUrl = url ?: "",
                        vehiclePlate = trip.vehiclePlate.ifEmpty { it.vehiclePlate },
                        vehicleName = trip.vehicleName.ifEmpty { it.vehicleName }
                    )
                } else it
            }
            val map = mutableMapOf<String, Any>("destinations" to updated)
            if (trip.vehiclePlate.isNotEmpty()) {
                map["vehiclePlate"] = trip.vehiclePlate
                map["vehicleName"] = trip.vehicleName
            }
            db.collection("trips").document(trip.tripId).update(map)
            DraftPhotoManager.clearDraftsForStop(context, trip.tripId, dest.stopIndex)
        }
    }.start()
}

private fun compressBitmapToBytes(source: Bitmap, maxDimension: Int = 1000, quality: Int = 65): ByteArray {
    val w = source.width
    val h = source.height

    val scaled = if (w > maxDimension || h > maxDimension) {
        val ratio = w.toFloat() / h.toFloat()
        val (finalW, finalH) = if (ratio > 1) {
            maxDimension to (maxDimension / ratio).toInt()
        } else {
            (maxDimension * ratio).toInt() to maxDimension
        }
        Bitmap.createScaledBitmap(source, finalW, finalH, true)
    } else {
        source
    }

    val baos = ByteArrayOutputStream()
    scaled.compress(Bitmap.CompressFormat.JPEG, quality, baos)
    return baos.toByteArray()
}

private fun uploadCategorizedPhotosAndUpdate(
    context: android.content.Context,
    storage: FirebaseStorage,
    db: FirebaseFirestore,
    trip: Trip,
    dest: Destination,
    sjBitmap: Bitmap?,
    itemBitmaps: List<Bitmap>,
    status: String
) {
    val totalToUpload = (if (sjBitmap != null) 1 else 0) + itemBitmaps.size
    if (totalToUpload == 0) {
        updateDestinationStatus(db, trip, dest, status, null)
        DraftPhotoManager.clearDraftsForStop(context, trip.tripId, dest.stopIndex)
        return
    }

    var sjUrl: String? = null
    val itemUrls = java.util.Collections.synchronizedList(mutableListOf<String?>())
    repeat(itemBitmaps.size) { itemUrls.add(null) }

    var finishedCount = 0

    fun checkAndFinish() {
        synchronized(itemUrls) {
            finishedCount++
            if (finishedCount == totalToUpload) {
                val validSjUrl = sjUrl ?: ""
                val validItemUrls = itemUrls.filterNotNull().filter { it.isNotEmpty() }

                val combinedList = mutableListOf<String>()
                if (validSjUrl.isNotEmpty()) combinedList.add(validSjUrl)
                combinedList.addAll(validItemUrls)
                val combinedUrl = if (combinedList.isNotEmpty()) combinedList.joinToString(",") else null

                updateDestinationStatus(db, trip, dest, status, combinedUrl, validSjUrl, validItemUrls)
                DraftPhotoManager.clearDraftsForStop(context, trip.tripId, dest.stopIndex)
            }
        }
    }

    // Compress & Upload SJ photo in background thread for sub-second speed
    if (sjBitmap != null) {
        Thread {
            val bytes = compressBitmapToBytes(sjBitmap, maxDimension = 1000, quality = 65)
            uploadSinglePhotoBytes(storage, bytes) { url ->
                sjUrl = url
                checkAndFinish()
            }
        }.start()
    }

    // Compress & Upload Item photos in background threads
    itemBitmaps.forEachIndexed { index, bitmap ->
        Thread {
            val bytes = compressBitmapToBytes(bitmap, maxDimension = 1000, quality = 65)
            uploadSinglePhotoBytes(storage, bytes) { url ->
                itemUrls[index] = url
                checkAndFinish()
            }
        }.start()
    }
}

private fun uploadToGoogleDriveFallback(bytes: ByteArray, scriptUrl: String, onComplete: (String?) -> Unit) {
    Thread {
        try {
            val base64 = android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP)
            val json = org.json.JSONObject().apply {
                put("filename", "proof_${System.currentTimeMillis()}.jpg")
                put("contentType", "image/jpeg")
                put("base64Data", base64)
            }

            var targetUrl = scriptUrl
            var redirectCount = 0
            var finalUrl: String? = null

            while (redirectCount < 5 && targetUrl.isNotEmpty()) {
                val conn = java.net.URL(targetUrl).openConnection() as java.net.HttpURLConnection
                conn.connectTimeout = 30000
                conn.readTimeout = 30000
                conn.instanceFollowRedirects = false

                if (redirectCount == 0) {
                    conn.requestMethod = "POST"
                    conn.setRequestProperty("Content-Type", "text/plain;charset=utf-8")
                    conn.doOutput = true
                    conn.outputStream.use { os ->
                        os.write(json.toString().toByteArray(Charsets.UTF_8))
                    }
                } else {
                    conn.requestMethod = "GET"
                }

                val code = conn.responseCode
                if (code == java.net.HttpURLConnection.HTTP_MOVED_TEMP || code == java.net.HttpURLConnection.HTTP_MOVED_PERM || code == 307 || code == 308) {
                    val loc = conn.getHeaderField("Location")
                    if (!loc.isNullOrEmpty()) {
                        targetUrl = loc
                        redirectCount++
                        continue
                    }
                }

                if (code in 200..299) {
                    val respText = conn.inputStream.bufferedReader().use { it.readText() }
                    try {
                        val respJson = org.json.JSONObject(respText)
                        if (respJson.optString("status") == "success") {
                            finalUrl = respJson.optString("url")
                        }
                    } catch (_: Exception) {}
                }
                break
            }

            android.os.Handler(android.os.Looper.getMainLooper()).post {
                onComplete(finalUrl)
            }
        } catch (e: Exception) {
            android.os.Handler(android.os.Looper.getMainLooper()).post {
                onComplete(null)
            }
        }
    }.start()
}

private fun uploadSinglePhotoBytes(storage: FirebaseStorage, bytes: ByteArray, onComplete: (String?) -> Unit) {
    var completed = false
    val lock = Any()
    fun safeComplete(url: String?) {
        synchronized(lock) {
            if (!completed) {
                completed = true
                onComplete(url)
            }
        }
    }

    val handler = android.os.Handler(android.os.Looper.getMainLooper())
    val timeoutRunnable = Runnable {
        safeComplete(null)
    }
    handler.postDelayed(timeoutRunnable, 35000)

    val gdriveScriptUrl = "https://script.google.com/macros/s/AKfycbwvx6J8im78IZ9hpMHSgDCrNp6UblxDs49uFyu-AokUSdfwT3tVWiJfGHh0nafTupw_/exec"

    // 1. Primary: Google Drive (5TB subscription storage)
    uploadToGoogleDriveFallback(bytes, gdriveScriptUrl) { gdriveUrl ->
        if (!gdriveUrl.isNullOrEmpty()) {
            handler.removeCallbacks(timeoutRunnable)
            safeComplete(gdriveUrl)
        } else {
            // 2. Secondary fallback: Firebase Storage (Cloudinary removed)
            try {
                val ref = storage.reference.child("proofs/${UUID.randomUUID()}.jpg")
                ref.putBytes(bytes).addOnSuccessListener {
                    ref.downloadUrl.addOnSuccessListener { uri ->
                        handler.removeCallbacks(timeoutRunnable)
                        safeComplete(uri.toString())
                    }.addOnFailureListener {
                        handler.removeCallbacks(timeoutRunnable)
                        safeComplete(null)
                    }
                }.addOnFailureListener {
                    handler.removeCallbacks(timeoutRunnable)
                    safeComplete(null)
                }
            } catch (e: Exception) {
                handler.removeCallbacks(timeoutRunnable)
                safeComplete(null)
            }
        }
    }
}

private fun uploadToCloudinaryFallback(bytes: ByteArray, onComplete: (String?) -> Unit) {
    try {
        MediaManager.get().upload(bytes).unsigned("KurirTrack").option("folder", "wellen_proofs").callback(object : UploadCallback {
            override fun onStart(id: String?) {}
            override fun onProgress(id: String?, b: Long, t: Long) {}
            override fun onSuccess(id: String?, res: Map<*, *>?) {
                val url = res?.get("secure_url") as? String
                onComplete(url)
            }
            override fun onError(id: String?, e: ErrorInfo?) { onComplete(null) }
            override fun onReschedule(id: String?, e: ErrorInfo?) { onComplete(null) }
        }).dispatch()
    } catch (e: Exception) {
        onComplete(null)
    }
}

private fun updateDestinationStatus(
    db: FirebaseFirestore,
    trip: Trip,
    dest: Destination,
    status: String,
    combinedUrl: String?,
    sjUrl: String? = null,
    itemUrls: List<String> = emptyList()
) {
    val updated = trip.destinations.map {
        if (it.stopIndex == dest.stopIndex) {
            it.copy(
                status = status,
                arrivalTime = if (status == "arrived") Timestamp.now() else it.arrivalTime,
                completedTime = if (status == "done") Timestamp.now() else it.completedTime,
                proofPhotoUrl = combinedUrl ?: it.proofPhotoUrl,
                proofPhotoSj = sjUrl ?: it.proofPhotoSj,
                proofPhotoItems = if (itemUrls.isNotEmpty()) itemUrls else it.proofPhotoItems,
                vehiclePlate = trip.vehiclePlate.ifEmpty { it.vehiclePlate },
                vehicleName = trip.vehicleName.ifEmpty { it.vehicleName }
            )
        } else it
    }
    val map = mutableMapOf<String, Any>("destinations" to updated)
    if (status == "arrived" && trip.status != "completed") map["status"] = "in_progress"
    if (updated.all { it.status == "done" }) map["status"] = "completed"
    if (trip.vehiclePlate.isNotEmpty()) {
        map["vehiclePlate"] = trip.vehiclePlate
        map["vehicleName"] = trip.vehicleName
    }
    db.collection("trips").document(trip.tripId).update(map)
}
