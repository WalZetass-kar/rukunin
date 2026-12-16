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
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.runBlocking
import javax.inject.Inject
import javax.inject.Singleton

interface SessionVault {
    val activeTenantIdFlow: Flow<String?>
    val themeModeFlow: Flow<String>
    suspend fun saveAuthToken(token: String)
    suspend fun readAuthToken(): String?
    fun readAuthTokenBlocking(): String?
    suspend fun saveActiveTenantId(tenantId: String?)
    fun readActiveTenantIdBlocking(): String?
    suspend fun saveThemeMode(mode: String)
    suspend fun clearSession()

    companion object {
        const val THEME_SYSTEM = "system"
        const val THEME_LIGHT = "light"
        const val THEME_DARK = "dark"
    }
}

private val Context.sessionDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "rukunin_encrypted_session_v1"
)

@Singleton
class TinkSessionVault @Inject constructor(
    @ApplicationContext private val context: Context,
) : SessionVault {

    private companion object {
        const val KEYSET_NAME = "rukunin_session_keyset"
        const val PREF_FILE_NAME = "rukunin_tink_keyset_prefs"
        const val MASTER_KEY_URI = "android-keystore://rukunin_session_master_key"
        val ASSOCIATED_DATA = "rukunin-session-v1".toByteArray(Charsets.UTF_8)

        val KEY_TOKEN_ENC = stringPreferencesKey("enc_bearer_token")
        val KEY_TENANT_ID = stringPreferencesKey("active_tenant_id")
        val KEY_THEME_MODE = stringPreferencesKey("app_theme_mode")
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

    override val activeTenantIdFlow: Flow<String?> =
        context.sessionDataStore.data.map { prefs -> prefs[KEY_TENANT_ID] }

    override val themeModeFlow: Flow<String> =
        context.sessionDataStore.data.map { prefs ->
            when (prefs[KEY_THEME_MODE]) {
                SessionVault.THEME_LIGHT -> SessionVault.THEME_LIGHT
                SessionVault.THEME_DARK -> SessionVault.THEME_DARK
                else -> SessionVault.THEME_SYSTEM
            }
        }

    override suspend fun saveAuthToken(token: String) {
        val ciphertext = aead.encrypt(token.toByteArray(Charsets.UTF_8), ASSOCIATED_DATA)
        val encoded = Base64.encodeToString(ciphertext, Base64.NO_WRAP)
        context.sessionDataStore.edit { prefs ->
            prefs[KEY_TOKEN_ENC] = encoded
        }
    }

    override suspend fun readAuthToken(): String? {
        val encoded = context.sessionDataStore.data.first()[KEY_TOKEN_ENC] ?: return null
        return runCatching {
            val bytes = Base64.decode(encoded, Base64.NO_WRAP)
            String(aead.decrypt(bytes, ASSOCIATED_DATA), Charsets.UTF_8)
        }.getOrNull()
    }

    override fun readAuthTokenBlocking(): String? = runBlocking { readAuthToken() }

    override suspend fun saveActiveTenantId(tenantId: String?) {
        context.sessionDataStore.edit { prefs ->
            if (tenantId.isNullOrBlank()) {
                prefs.remove(KEY_TENANT_ID)
            } else {
                prefs[KEY_TENANT_ID] = tenantId
            }
        }
    }

    override fun readActiveTenantIdBlocking(): String? = runBlocking {
        context.sessionDataStore.data.first()[KEY_TENANT_ID]
    }

    override suspend fun saveThemeMode(mode: String) {
        val normalized = when (mode) {
            SessionVault.THEME_LIGHT -> SessionVault.THEME_LIGHT
            SessionVault.THEME_DARK -> SessionVault.THEME_DARK
            else -> SessionVault.THEME_SYSTEM
        }
        context.sessionDataStore.edit { prefs ->
            prefs[KEY_THEME_MODE] = normalized
        }
    }

    override suspend fun clearSession() {
        context.sessionDataStore.edit { prefs ->
            prefs.remove(KEY_TOKEN_ENC)
            prefs.remove(KEY_TENANT_ID)
        }
    }
}
