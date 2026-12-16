package id.rukunin.android.service

import android.Manifest
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import dagger.hilt.android.AndroidEntryPoint
import id.rukunin.android.core.notification.SiagaNotificationHelper
import javax.inject.Inject

@AndroidEntryPoint
class SiagaForegroundService : Service() {

    @Inject
    lateinit var notificationHelper: SiagaNotificationHelper

    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        runCatching {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        }
        wakeLock = null
        super.onDestroy()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }

        val pttActive = intent?.getBooleanExtra(EXTRA_PTT_ACTIVE, false) ?: false
        val locationActive = intent?.getBooleanExtra(EXTRA_LOCATION_ACTIVE, false) ?: false
        val standbyActive = intent?.action == ACTION_START_STANDBY || pttActive || locationActive
        if (!standbyActive) {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }

        val title = when {
            pttActive && locationActive -> "Rukunin Siaga: PTT & Lokasi Aktif"
            pttActive -> "Rukunin Siaga: Saluran Suara Aktif"
            locationActive -> "Rukunin Siaga: Berbagi Lokasi Aktif"
            else -> "Rukunin Siaga Standby"
        }
        val body = if (pttActive || locationActive) {
            "Ketuk Matikan pada notifikasi atau buka aplikasi untuk menghentikan."
        } else {
            "Siap menerima suara PTT, peringatan SOS, dan chat warga."
        }

        val stopIntent = Intent(this, SiagaForegroundService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPendingIntent = PendingIntent.getService(
            this,
            2001,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val notification = notificationHelper.buildOngoingServiceNotification(
            title = title,
            body = body,
            stopPendingIntent = stopPendingIntent,
        )

        val hasMic = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        val hasLoc = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

        var fgType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
        } else 0
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && pttActive && hasMic) {
            fgType = fgType or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && locationActive && hasLoc) {
            fgType = fgType or ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
        }

        runCatching {
            if (wakeLock == null) {
                val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "rukunin:siaga_standby")
            }
            if (wakeLock?.isHeld == false) {
                wakeLock?.acquire(60 * 60 * 1000L)
            }
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, fgType)
        }.onFailure {
            stopSelf()
        }
        return START_STICKY
    }

    companion object {
        private const val NOTIFICATION_ID = 4041
        private const val ACTION_START_STANDBY = "id.rukunin.android.siaga.ACTION_START_STANDBY"
        private const val ACTION_SYNC_STATE = "id.rukunin.android.siaga.ACTION_SYNC_STATE"
        private const val ACTION_STOP = "id.rukunin.android.siaga.ACTION_STOP"
        private const val EXTRA_PTT_ACTIVE = "extra_ptt_active"
        private const val EXTRA_LOCATION_ACTIVE = "extra_location_active"

        fun startStandby(context: Context) {
            val intent = Intent(context, SiagaForegroundService::class.java).apply {
                action = ACTION_START_STANDBY
            }
            runCatching {
                ContextCompat.startForegroundService(context, intent)
            }
        }

        fun stopAll(context: Context) {
            val intent = Intent(context, SiagaForegroundService::class.java).apply {
                action = ACTION_STOP
            }
            runCatching { context.stopService(intent) }
        }

        fun syncState(context: Context, pttActive: Boolean, locationActive: Boolean) {
            val intent = Intent(context, SiagaForegroundService::class.java).apply {
                action = if (pttActive || locationActive) ACTION_SYNC_STATE else ACTION_START_STANDBY
                putExtra(EXTRA_PTT_ACTIVE, pttActive)
                putExtra(EXTRA_LOCATION_ACTIVE, locationActive)
            }
            runCatching {
                ContextCompat.startForegroundService(context, intent)
            }
        }
    }
}
