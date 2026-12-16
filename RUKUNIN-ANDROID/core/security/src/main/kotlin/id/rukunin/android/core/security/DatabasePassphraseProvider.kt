package id.rukunin.android.core.security

import android.content.Context
import android.util.Base64
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.google.crypto.tink.Aead
import com.google.crypto.tink.RegistryConfiguration
import com.google.crypto.tink.aead.AeadConfig
import com.google.crypto.tink.aead.AesGcmKeyManager
import com.google.crypto.tink.integration.android.AndroidKeysetManager
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import java.security.SecureRandom
import javax.inject.Inject
import javax.inject.Singleton

interface DatabasePassphraseProvider {
    fun getOrCreatePassphrase(): ByteArray
}

private val Context.dbKeyDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "rukunin_encrypted_db_key_v1",
)

@Singleton
class TinkDatabasePassphraseProvider @Inject constructor(
    @ApplicationContext private val context: Context,
) : DatabasePassphraseProvider {

    private companion object {
        const val KEYSET_NAME = "rukunin_db_keyset"
        const val PREF_FILE_NAME = "rukunin_tink_db_keyset_prefs"
        const val MASTER_KEY_URI = "android-keystore://rukunin_db_master_key"
        val ASSOCIATED_DATA = "rukunin-sqlcipher-v1".toByteArray(Charsets.UTF_8)
        val KEY_DB_PASSPHRASE_ENC = stringPreferencesKey("enc_sqlcipher_key")
    }

    private val aead: Aead by lazy {
        AeadConfig.register()
        AndroidKeysetManager.Builder()
            .withSharedPref(context, KEYSET_NAME, PREF_FILE_NAME)
            .withKeyTemplate(AesGcmKeyManager.aes256GcmTemplate())
            .withMasterKeyUri(MASTER_KEY_URI)
            .build()
            .keysetHandle
            .getPrimitive(RegistryConfiguration.get(), Aead::class.java)
    }

    override fun getOrCreatePassphrase(): ByteArray = runBlocking {
        val existing = context.dbKeyDataStore.data.first()[KEY_DB_PASSPHRASE_ENC]
        if (!existing.isNullOrBlank()) {
            val decrypted = runCatching {
                aead.decrypt(Base64.decode(existing, Base64.NO_WRAP), ASSOCIATED_DATA)
            }.getOrNull()
            if (decrypted != null && decrypted.size == 32) {
                return@runBlocking decrypted
            }
        }

        val generated = ByteArray(32).also { SecureRandom().nextBytes(it) }
        val ciphertext = aead.encrypt(generated, ASSOCIATED_DATA)
        val encoded = Base64.encodeToString(ciphertext, Base64.NO_WRAP)
        context.dbKeyDataStore.edit { prefs ->
            prefs[KEY_DB_PASSPHRASE_ENC] = encoded
        }
        generated
    }
}
