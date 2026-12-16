package id.rukunin.android.core.location

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.os.Looper
import androidx.core.content.ContextCompat
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.coroutines.resume

data class GeoSnapshot(
    val latitude: Double?,
    val longitude: Double?,
    val accuracyMeters: Int?,
    val freshness: String, // realtime | last_known | unavailable
    val capturedAtEpochMs: Long = System.currentTimeMillis(),
)

interface LocationTracker {
    fun hasLocationPermission(): Boolean
    suspend fun captureOneShot(timeoutMs: Long = 3_000L): GeoSnapshot
    fun observeLocationUpdates(intervalMs: Long = 15_000L): Flow<GeoSnapshot>
}

@Singleton
class FusedLocationTracker @Inject constructor(
    @ApplicationContext private val context: Context,
) : LocationTracker {

    private val client by lazy { LocationServices.getFusedLocationProviderClient(context) }

    override fun hasLocationPermission(): Boolean {
        val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    @SuppressLint("MissingPermission")
    override suspend fun captureOneShot(timeoutMs: Long): GeoSnapshot {
        if (!hasLocationPermission()) {
            return GeoSnapshot(null, null, null, "unavailable")
        }

        val current = withTimeoutOrNull(timeoutMs) {
            suspendCancellableCoroutine { cont ->
                val cts = CancellationTokenSource()
                client.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, cts.token)
                    .addOnSuccessListener { loc ->
                        if (cont.isActive) cont.resume(loc)
                    }
                    .addOnFailureListener {
                        if (cont.isActive) cont.resume(null)
                    }
                cont.invokeOnCancellation { cts.cancel() }
            }
        }

        if (current != null) {
            return GeoSnapshot(
                latitude = current.latitude,
                longitude = current.longitude,
                accuracyMeters = if (current.hasAccuracy()) current.accuracy.toInt() else null,
                freshness = "realtime",
            )
        }

        val lastKnown = withTimeoutOrNull(1_000L) {
            suspendCancellableCoroutine { cont ->
                client.lastLocation
                    .addOnSuccessListener { loc -> if (cont.isActive) cont.resume(loc) }
                    .addOnFailureListener { if (cont.isActive) cont.resume(null) }
            }
        }

        return if (lastKnown != null) {
            GeoSnapshot(
                latitude = lastKnown.latitude,
                longitude = lastKnown.longitude,
                accuracyMeters = if (lastKnown.hasAccuracy()) lastKnown.accuracy.toInt() else null,
                freshness = "last_known",
            )
        } else {
            GeoSnapshot(null, null, null, "unavailable")
        }
    }

    @SuppressLint("MissingPermission")
    override fun observeLocationUpdates(intervalMs: Long): Flow<GeoSnapshot> = callbackFlow {
        if (!hasLocationPermission()) {
            close()
            return@callbackFlow
        }

        val req = LocationRequest.Builder(Priority.PRIORITY_BALANCED_POWER_ACCURACY, intervalMs)
            .setMinUpdateIntervalMillis(maxOf(5_000L, intervalMs / 2))
            .build()

        val callback = object : LocationCallback() {
            override fun onLocationResult(result: LocationResult) {
                val loc = result.lastLocation ?: return
                trySend(
                    GeoSnapshot(
                        latitude = loc.latitude,
                        longitude = loc.longitude,
                        accuracyMeters = if (loc.hasAccuracy()) loc.accuracy.toInt() else null,
                        freshness = "realtime",
                    ),
                )
            }
        }

        client.requestLocationUpdates(req, callback, Looper.getMainLooper())
        awaitClose { client.removeLocationUpdates(callback) }
    }
}
