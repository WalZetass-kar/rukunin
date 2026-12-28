package id.rukunin.android.core.notification

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton

object SiagaNotificationChannels {
    const val CHANNEL_SOS_CRITICAL = "siaga_sos_critical"
    const val CHANNEL_SERVICE_ONGOING = "siaga_service_ongoing"
    const val CHANNEL_CHAT_MESSAGES = "siaga_chat_messages"
    const val CHANNEL_CORE_BILLING = "rukunin_core_billing"
}

@Singleton
class SiagaNotificationHelper @Inject constructor(
    @ApplicationContext private val context: Context,
) {

    fun ensureChannelsCreated() {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channels = listOf(
            NotificationChannel(
                SiagaNotificationChannels.CHANNEL_SOS_CRITICAL,
                "SOS Darurat RuangRT Siaga",
                NotificationManager.IMPORTANCE_HIGH,
            ).apply {
                description = "Peringatan darurat warga yang membutuhkan respon segera"
                enableVibration(true)
            },
            NotificationChannel(
                SiagaNotificationChannels.CHANNEL_SERVICE_ONGOING,
                "Sesi Siaga Aktif (PTT & Lokasi)",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "Menampilkan status Walkie-Talkie atau berbagi lokasi yang sedang berjalan"
                setSound(null, null)
            },
            NotificationChannel(
                SiagaNotificationChannels.CHANNEL_CHAT_MESSAGES,
                "Pesan Grup RuangRT Siaga",
                NotificationManager.IMPORTANCE_DEFAULT,
            ),
            NotificationChannel(
                SiagaNotificationChannels.CHANNEL_CORE_BILLING,
                "Tagihan & Pengumuman RT",
                NotificationManager.IMPORTANCE_DEFAULT,
            ),
        )
        manager.createNotificationChannels(channels)
    }

    fun buildOngoingServiceNotification(
        title: String,
        body: String,
        stopPendingIntent: PendingIntent?,
    ): Notification {
        ensureChannelsCreated()
        val builder = NotificationCompat.Builder(context, SiagaNotificationChannels.CHANNEL_SERVICE_ONGOING)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle(title)
            .setContentText(body)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)

        if (stopPendingIntent != null) {
            builder.addAction(
                android.R.drawable.ic_menu_close_clear_cancel,
                "Matikan",
                stopPendingIntent,
            )
        }
        return builder.build()
    }

    fun showSosBannerNotification(
        sosId: String,
        title: String,
        senderName: String,
    ) {
        playSosWarningSound()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        ensureChannelsCreated()
        val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("deep_link_sos_id", sosId)
        }
        val pi = launchIntent?.let {
            PendingIntent.getActivity(
                context,
                sosId.hashCode(),
                it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }
        val notification = NotificationCompat.Builder(context, SiagaNotificationChannels.CHANNEL_SOS_CRITICAL)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle("SOS DARURAT: $title")
            .setContentText("Dari $senderName — Ketuk untuk melihat lokasi & merespon")
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()

        NotificationManagerCompat.from(context).notify(sosId.hashCode(), notification)
    }

    fun showChatNotification(
        groupId: String,
        title: String = "Pesan Baru RuangRT Siaga",
        body: String = "Ada pesan baru di grup Siaga",
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        ensureChannelsCreated()
        val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("deep_link_siaga_group_id", groupId)
        }
        val pi = launchIntent?.let {
            PendingIntent.getActivity(
                context,
                groupId.hashCode(),
                it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }
        val notification = NotificationCompat.Builder(context, SiagaNotificationChannels.CHANNEL_CHAT_MESSAGES)
            .setSmallIcon(android.R.drawable.stat_notify_chat)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()

        NotificationManagerCompat.from(context).notify(("chat_$groupId").hashCode(), notification)
    }

    fun showAnnouncementNotification(
        announcementId: String,
        title: String,
        category: String = "",
        body: String = "",
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        ensureChannelsCreated()
        val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("deep_link_announcement_id", announcementId)
        }
        val pi = launchIntent?.let {
            PendingIntent.getActivity(
                context,
                ("ann_$announcementId").hashCode(),
                it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }
        val channelTitle = if (category.isNotBlank()) "Pengumuman RT · $category" else "Pengumuman RT"
        val displayBody = body.ifBlank { title }
        val notification = NotificationCompat.Builder(context, SiagaNotificationChannels.CHANNEL_CORE_BILLING)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(channelTitle)
            .setContentText(title)
            .setStyle(NotificationCompat.BigTextStyle().bigText("$title\n$displayBody".trim()))
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()

        NotificationManagerCompat.from(context).notify(("ann_$announcementId").hashCode(), notification)
    }

    private var activeAlarmPlayer: MediaPlayer? = null

    fun playSosWarningSound() {
        runCatching {
            activeAlarmPlayer?.let { prev ->
                runCatching { prev.stop() }
                runCatching { prev.release() }
            }
            val player = MediaPlayer.create(context, R.raw.sos_warning)?.apply {
                setVolume(1.0f, 1.0f)
                setOnCompletionListener { mp ->
                    runCatching { mp.release() }
                    if (activeAlarmPlayer === mp) activeAlarmPlayer = null
                }
                start()
            }
            activeAlarmPlayer = player
        }
    }
}
