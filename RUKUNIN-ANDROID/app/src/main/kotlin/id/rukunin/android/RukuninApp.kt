package id.rukunin.android

import android.app.Application
import androidx.hilt.work.HiltWorkerFactory
import androidx.work.Configuration
import dagger.hilt.android.HiltAndroidApp
import id.rukunin.android.core.notification.SiagaNotificationHelper
import javax.inject.Inject

@HiltAndroidApp
class RukuninApp : Application(), Configuration.Provider {

    @Inject
    lateinit var workerFactory: HiltWorkerFactory

    @Inject
    lateinit var siagaNotificationHelper: SiagaNotificationHelper

    override fun onCreate() {
        super.onCreate()
        siagaNotificationHelper.ensureChannelsCreated()
    }

    override val workManagerConfiguration: Configuration
        get() = Configuration.Builder()
            .setWorkerFactory(workerFactory)
            .build()
}
