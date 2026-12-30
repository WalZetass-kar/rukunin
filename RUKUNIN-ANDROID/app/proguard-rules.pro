-keepattributes *Annotation*, InnerClasses, Signature
-dontnote kotlinx.serialization.AnnotationsKt

# Kotlinx Serialization (Network DTOs & P2P Packets)
-keepattributes *Annotation*, InnerClasses, Signature, EnclosingMethod
-keep,includedescriptorclasses class id.rukunin.android.**$$serializer { *; }
-keepclassmembers class id.rukunin.android.** { *** Companion; }
-keepclasseswithmembers class id.rukunin.android.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keepclassmembers class kotlinx.serialization.json.** { *** Companion; }
-keepclasseswithmembers class kotlinx.serialization.json.** { kotlinx.serialization.KSerializer serializer(...); }
-keep,includedescriptorclasses class id.rukunin.android.core.network.dto.** { *; }
-keep,includedescriptorclasses class id.rukunin.android.core.p2p.** { *; }

# SQLCipher
-keep class net.sqlcipher.** { *; }
-keep class net.zetetic.** { *; }

# Retrofit / OkHttp
-keepattributes Signature, Exceptions
-keep class id.rukunin.android.core.network.api.** { *; }
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn retrofit2.**

# Strip verbose/debug/info logs in release builds
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
    public static int i(...);
}
