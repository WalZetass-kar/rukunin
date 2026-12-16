-keepattributes *Annotation*, InnerClasses, Signature
-dontnote kotlinx.serialization.AnnotationsKt

# Kotlinx Serialization (Network DTOs & P2P Packets)
-keepclassmembers class kotlinx.serialization.json.** { *** Companion; }
-keepclasseswithmembers class kotlinx.serialization.json.** { kotlinx.serialization.KSerializer serializer(...); }
-keep,includedescriptorclasses class id.rukunin.android.core.network.dto.**$$serializer { *; }
-keepclassmembers class id.rukunin.android.core.network.dto.** { *** Companion; }
-keep,includedescriptorclasses class id.rukunin.android.core.p2p.**$$serializer { *; }
-keepclassmembers class id.rukunin.android.core.p2p.** { *** Companion; }

# SQLCipher
-keep class net.sqlcipher.** { *; }
-keep class net.zetetic.** { *; }

# Retrofit / OkHttp
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn retrofit2.**

# Strip verbose/debug/info logs in release builds
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
    public static int i(...);
}
