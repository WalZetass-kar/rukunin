package id.rukunin.android.core.designsystem.components

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import android.util.LruCache
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import id.rukunin.android.core.designsystem.theme.LocalRukuninBaseOrigin
import id.rukunin.android.core.designsystem.theme.RukuninColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * Mengonversi URI gambar terpilih menjadi Data URL JPEG terkompresi (<= 750 KB sesuai batas API)
 * serta mendekode Data URL menjadi ImageBitmap untuk ditampilkan aman tanpa OOM.
 */
object ImageDataUrlCodec {
    private const val MAX_DATA_URL_LENGTH = 720_000
    private const val MAX_DIMENSION = 1024

    fun encodeUriToDataUrl(context: Context, uri: Uri): String? {
        val resolver = context.contentResolver
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null

        var sampleSize = 1
        while ((bounds.outWidth / sampleSize) > MAX_DIMENSION || (bounds.outHeight / sampleSize) > MAX_DIMENSION) {
            sampleSize *= 2
        }

        val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
        val bitmap = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, decodeOpts) }
            ?: return null

        return try {
            var quality = 84
            var result: String? = null
            val baos = ByteArrayOutputStream()
            while (quality >= 40) {
                baos.reset()
                bitmap.compress(Bitmap.CompressFormat.JPEG, quality, baos)
                val dataUrl = "data:image/jpeg;base64," + Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
                if (dataUrl.length <= MAX_DATA_URL_LENGTH) {
                    result = dataUrl
                    break
                }
                quality -= 12
            }
            result
        } finally {
            bitmap.recycle()
        }
    }

    private val urlBitmapCache = LruCache<String, ImageBitmap>(40)

    fun decodeDataUrl(dataUrl: String?): ImageBitmap? {
        if (dataUrl.isNullOrBlank() || !dataUrl.trimStart().startsWith("data:", ignoreCase = true)) return null
        return runCatching {
            val comma = dataUrl.indexOf(',')
            val b64 = if (comma >= 0) dataUrl.substring(comma + 1) else dataUrl
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
        }.getOrNull()
    }

    suspend fun loadRemoteImage(rawUrl: String, baseOrigin: String): ImageBitmap? {
        val trimmed = rawUrl.trim()
        if (trimmed.isEmpty() || trimmed.startsWith("data:", ignoreCase = true)) return null
        val resolved = when {
            trimmed.startsWith("http://", ignoreCase = true) || trimmed.startsWith("https://", ignoreCase = true) -> trimmed
            trimmed.startsWith("/") && baseOrigin.isNotBlank() -> "${baseOrigin.trimEnd('/')}$trimmed"
            else -> return null
        }
        urlBitmapCache.get(resolved)?.let { return it }
        return withContext(Dispatchers.IO) {
            runCatching {
                val conn = (URL(resolved).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 8_000
                    readTimeout = 10_000
                    doInput = true
                }
                conn.inputStream.use { stream ->
                    BitmapFactory.decodeStream(stream)?.asImageBitmap()
                }
            }.getOrNull()?.also { bmp ->
                urlBitmapCache.put(resolved, bmp)
            }
        }
    }
}

@Composable
fun DataUrlImage(
    dataUrl: String?,
    contentDescription: String,
    modifier: Modifier = Modifier,
    height: Dp = 200.dp,
) {
    val baseOrigin = LocalRukuninBaseOrigin.current
    val inlineBitmap = remember(dataUrl) { ImageDataUrlCodec.decodeDataUrl(dataUrl) }
    val isRemote = remember(dataUrl) {
        val t = dataUrl?.trim().orEmpty()
        t.startsWith("/") || t.startsWith("http://", ignoreCase = true) || t.startsWith("https://", ignoreCase = true)
    }
    var remoteBitmap by remember(dataUrl, baseOrigin) { mutableStateOf<ImageBitmap?>(null) }
    var loadingRemote by remember(dataUrl, baseOrigin) { mutableStateOf(isRemote && inlineBitmap == null) }

    LaunchedEffect(dataUrl, baseOrigin) {
        if (isRemote && inlineBitmap == null && !dataUrl.isNullOrBlank()) {
            loadingRemote = true
            remoteBitmap = ImageDataUrlCodec.loadRemoteImage(dataUrl, baseOrigin)
            loadingRemote = false
        } else {
            loadingRemote = false
        }
    }

    val bitmap = inlineBitmap ?: remoteBitmap
    if (bitmap != null) {
        Image(
            bitmap = bitmap,
            contentDescription = contentDescription,
            contentScale = ContentScale.Fit,
            modifier = modifier
                .fillMaxWidth()
                .height(height)
                .clip(RoundedCornerShape(10.dp))
                .background(RukuninColors.PureWhite),
        )
    } else if (loadingRemote) {
        Box(
            modifier = modifier
                .fillMaxWidth()
                .height(height)
                .clip(RoundedCornerShape(10.dp))
                .background(RukuninColors.OffWhiteBg),
            contentAlignment = Alignment.Center,
        ) {
            CircularProgressIndicator(color = RukuninColors.SecondaryGreen)
        }
    } else {
        Box(
            modifier = modifier
                .fillMaxWidth()
                .height(84.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(RukuninColors.OffWhiteBg),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = "Gambar tidak tersedia",
                style = MaterialTheme.typography.labelSmall,
                color = RukuninColors.MutedSlate,
            )
        }
    }
}
