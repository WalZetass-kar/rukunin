package id.rukunin.android.core.network.di

import retrofit2.converter.kotlinx.serialization.asConverterFactory
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import id.rukunin.android.core.network.AuthHeaderInterceptor
import id.rukunin.android.core.network.BuildConfig
import id.rukunin.android.core.network.api.RukuninAuthApi
import id.rukunin.android.core.network.api.RukuninCoreApi
import id.rukunin.android.core.network.api.RukuninSiagaApi
import id.rukunin.android.core.network.api.RukuninSiagaSyncApi
import kotlinx.serialization.json.Json
import okhttp3.ConnectionSpec
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import java.util.concurrent.TimeUnit
import javax.inject.Named
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object NetworkModule {

    @Provides
    @Singleton
    fun provideJson(): Json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        encodeDefaults = true
    }

    @Provides
    @Singleton
    fun provideOkHttpClient(
        authHeaderInterceptor: AuthHeaderInterceptor,
    ): OkHttpClient {
        val builder = OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .writeTimeout(30, TimeUnit.SECONDS)
            .connectionSpecs(listOf(ConnectionSpec.MODERN_TLS, ConnectionSpec.COMPATIBLE_TLS))
            .addInterceptor(authHeaderInterceptor)

        if (BuildConfig.DEBUG) {
            val logging = HttpLoggingInterceptor().apply {
                level = HttpLoggingInterceptor.Level.BASIC
                redactHeader("Authorization")
            }
            builder.addInterceptor(logging)
        }
        return builder.build()
    }

    @Provides
    @Singleton
    fun provideRetrofit(
        @Named("apiBaseUrl") apiBaseUrl: String,
        okHttpClient: OkHttpClient,
        json: Json,
    ): Retrofit {
        val contentType = "application/json".toMediaType()
        return Retrofit.Builder()
            .baseUrl(apiBaseUrl)
            .client(okHttpClient)
            .addConverterFactory(json.asConverterFactory(contentType))
            .build()
    }

    @Provides
    @Singleton
    fun provideRukuninAuthApi(retrofit: Retrofit): RukuninAuthApi =
        retrofit.create(RukuninAuthApi::class.java)

    @Provides
    @Singleton
    fun provideRukuninCoreApi(retrofit: Retrofit): RukuninCoreApi =
        retrofit.create(RukuninCoreApi::class.java)

    @Provides
    @Singleton
    fun provideRukuninSiagaSyncApi(retrofit: Retrofit): RukuninSiagaSyncApi =
        retrofit.create(RukuninSiagaSyncApi::class.java)

    @Provides
    @Singleton
    fun provideRukuninSiagaApi(retrofit: Retrofit): RukuninSiagaApi =
        retrofit.create(RukuninSiagaApi::class.java)
}
