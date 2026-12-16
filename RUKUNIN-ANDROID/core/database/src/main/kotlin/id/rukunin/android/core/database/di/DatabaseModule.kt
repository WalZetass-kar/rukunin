package id.rukunin.android.core.database.di

import android.content.Context
import androidx.room.Room
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import id.rukunin.android.core.database.RukuninDatabase
import id.rukunin.android.core.database.dao.CoreCacheDao
import id.rukunin.android.core.database.dao.SiagaAndOutboxDao
import id.rukunin.android.core.security.DatabasePassphraseProvider
import net.zetetic.database.sqlcipher.SupportOpenHelperFactory
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object DatabaseModule {

    @Provides
    @Singleton
    fun provideRukuninDatabase(
        @ApplicationContext context: Context,
        passphraseProvider: DatabasePassphraseProvider,
    ): RukuninDatabase {
        System.loadLibrary("sqlcipher")
        val passphrase = passphraseProvider.getOrCreatePassphrase()
        val factory = SupportOpenHelperFactory(passphrase)

        return Room.databaseBuilder(
            context,
            RukuninDatabase::class.java,
            "rukunin_encrypted_v1.db",
        )
            .openHelperFactory(factory)
            .build()
    }

    @Provides
    fun provideCoreCacheDao(db: RukuninDatabase): CoreCacheDao = db.coreCacheDao()

    @Provides
    fun provideSiagaAndOutboxDao(db: RukuninDatabase): SiagaAndOutboxDao = db.siagaAndOutboxDao()
}
