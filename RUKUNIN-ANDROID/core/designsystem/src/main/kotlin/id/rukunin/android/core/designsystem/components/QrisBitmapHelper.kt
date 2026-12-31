package id.rukunin.android.core.designsystem.components

import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.EncodeHintType
import com.google.zxing.MultiFormatReader
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.GlobalHistogramBinarizer
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import id.rukunin.android.core.common.QrisDynamicConverter
import java.io.File
import java.io.FileOutputStream

object QrisBitmapHelper {

    fun renderQrBitmap(payload: String, sizePx: Int = 560): Bitmap? = runCatching {
        val hints = mapOf(
            EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M,
            EncodeHintType.MARGIN to 2,
            EncodeHintType.CHARACTER_SET to "UTF-8",
        )
        val matrix = QRCodeWriter().encode(payload, BarcodeFormat.QR_CODE, sizePx, sizePx, hints)
        val width = matrix.width
        val height = matrix.height
        val pixels = IntArray(width * height)
        val fg = 0xFF071D16.toInt()
        val bg = Color.WHITE
        for (y in 0 until height) {
            val offset = y * width
            for (x in 0 until width) {
                pixels[offset + x] = if (matrix[x, y]) fg else bg
            }
        }
        Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888).apply {
            setPixels(pixels, 0, width, 0, 0, width, height)
        }
    }.getOrNull()

    fun decodeQrisFromUri(context: Context, uri: Uri): QrisDynamicConverter.NormalizedQris? = runCatching {
        val rawBitmap = context.contentResolver.openInputStream(uri)?.use { stream ->
            BitmapFactory.decodeStream(stream)
        } ?: return@runCatching null

        try {
            val fullScaled = scaleBitmapMax(rawBitmap, 1200)
            val candidates = buildList {
                add(fullScaled)
                if (fullScaled.width > 760 || fullScaled.height > 760) {
                    add(scaleBitmapMax(rawBitmap, 720))
                }
                // Center crop & lower-center crop for DANA/GoPay/Bank poster-style QRIS standees
                cropFraction(fullScaled, 0.08f, 0.14f, 0.84f, 0.74f)?.let(::add)
                cropFraction(fullScaled, 0.12f, 0.22f, 0.76f, 0.65f)?.let(::add)
            }

            val reader = MultiFormatReader().apply {
                setHints(
                    mapOf(
                        DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.QR_CODE),
                        DecodeHintType.TRY_HARDER to true,
                        DecodeHintType.ALSO_INVERTED to true,
                    ),
                )
            }

            for (bmp in candidates) {
                val decoded = tryDecodeBitmap(reader, bmp)
                if (decoded != null) {
                    val normalized = QrisDynamicConverter.normalizeStatic(decoded)
                    if (normalized != null) return@runCatching normalized
                }
            }
            null
        } finally {
            rawBitmap.recycle()
        }
    }.getOrNull()

    private fun tryDecodeBitmap(reader: MultiFormatReader, bmp: Bitmap): String? {
        val w = bmp.width
        val h = bmp.height
        val pixels = IntArray(w * h)
        bmp.getPixels(pixels, 0, w, 0, 0, w, h)
        val source = RGBLuminanceSource(w, h, pixels)

        return runCatching {
            reader.decodeWithState(BinaryBitmap(HybridBinarizer(source))).text
        }.getOrElse {
            runCatching {
                reader.decodeWithState(BinaryBitmap(GlobalHistogramBinarizer(source))).text
            }.getOrNull()
        }.also {
            reader.reset()
        }
    }

    private fun scaleBitmapMax(src: Bitmap, maxDim: Int): Bitmap {
        val largest = maxOf(src.width, src.height)
        if (largest <= maxDim) return src
        val ratio = maxDim.toFloat() / largest.toFloat()
        val nw = maxOf(1, (src.width * ratio).toInt())
        val nh = maxOf(1, (src.height * ratio).toInt())
        return Bitmap.createScaledBitmap(src, nw, nh, true)
    }

    private fun cropFraction(src: Bitmap, fx: Float, fy: Float, fw: Float, fh: Float): Bitmap? {
        val x = (src.width * fx).toInt().coerceIn(0, src.width - 1)
        val y = (src.height * fy).toInt().coerceIn(0, src.height - 1)
        val w = (src.width * fw).toInt().coerceIn(1, src.width - x)
        val h = (src.height * fh).toInt().coerceIn(1, src.height - y)
        return runCatching { Bitmap.createBitmap(src, x, y, w, h) }.getOrNull()
    }

    fun saveDynamicQrisCardToGallery(
        context: Context,
        dynamicPayload: String,
        title: String,
        amountFormatted: String,
        nmid: String?,
        amountRawRupiah: Long,
    ): Boolean = runCatching {
        val qrBmp = renderQrBitmap(dynamicPayload, 520) ?: return@runCatching false

        val width = 760
        val height = 960
        val card = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(card)

        val bgPaint = Paint().apply { color = Color.WHITE }
        canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), bgPaint)

        // Header bar
        val headerPaint = Paint().apply { color = 0xFF0E3B2E.toInt() }
        canvas.drawRect(0f, 0f, width.toFloat(), 156f, headerPaint)

        val subPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = 0xFFD6F7E8.toInt()
            textSize = 22f
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText("QRIS DINAMIS · NOMINAL OTOMATIS", width / 2f, 56f, subPaint)

        val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = 30f
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val clippedTitle = if (title.length > 32) title.take(32) + "..." else title
        canvas.drawText(clippedTitle, width / 2f, 104f, titlePaint)

        if (!nmid.isNullOrBlank()) {
            val nmidPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = 0xFFA7E8CC.toInt()
                textSize = 19f
                textAlign = Paint.Align.CENTER
            }
            canvas.drawText("NMID: $nmid", width / 2f, 136f, nmidPaint)
        }

        // QR Frame
        val qrSize = 520
        val qrLeft = (width - qrSize) / 2
        val qrTop = 190
        val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            color = 0xFFDCECE4.toInt()
            strokeWidth = 3f
        }
        canvas.drawRoundRect(
            RectF(qrLeft - 14f, qrTop - 14f, qrLeft + qrSize + 14f, qrTop + qrSize + 14f),
            20f,
            20f,
            borderPaint,
        )
        canvas.drawBitmap(qrBmp, null, Rect(qrLeft, qrTop, qrLeft + qrSize, qrTop + qrSize), null)
        qrBmp.recycle()

        // Nominal box
        val pillRect = RectF(84f, 750f, width - 84f, 858f)
        canvas.drawRoundRect(pillRect, 18f, 18f, Paint().apply { color = 0xFFECFDF5.toInt() })
        canvas.drawRoundRect(
            pillRect,
            18f,
            18f,
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                color = 0xFF2E7D5B.toInt()
                strokeWidth = 2.5f
            },
        )

        canvas.drawText(
            "TOTAL PEMBAYARAN OTOMATIS",
            width / 2f,
            788f,
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = 0xFF174D38.toInt()
                textSize = 20f
                textAlign = Paint.Align.CENTER
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            },
        )
        canvas.drawText(
            amountFormatted,
            width / 2f,
            838f,
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = 0xFF071D16.toInt()
                textSize = 42f
                textAlign = Paint.Align.CENTER
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            },
        )

        canvas.drawText(
            "Scan via DANA, GoPay, OVO, ShopeePay, BCA, BRI, Mandiri, BSI & SeaBank",
            width / 2f,
            912f,
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = 0xFF475569.toInt()
                textSize = 19f
                textAlign = Paint.Align.CENTER
            },
        )

        val fileName = "RuangRT_QRIS_Dinamis_${amountRawRupiah}_${System.currentTimeMillis()}.png"
        val saved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val values = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
                put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/RuangRT")
                put(MediaStore.Images.Media.IS_PENDING, 1)
            }
            val resolver = context.contentResolver
            val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
            if (uri != null) {
                resolver.openOutputStream(uri)?.use { out ->
                    card.compress(Bitmap.CompressFormat.PNG, 100, out)
                }
                values.clear()
                values.put(MediaStore.Images.Media.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
                true
            } else {
                false
            }
        } else {
            val dir = File(context.getExternalFilesDir(Environment.DIRECTORY_PICTURES), "RuangRT").apply { mkdirs() }
            val outFile = File(dir, fileName)
            FileOutputStream(outFile).use { out ->
                card.compress(Bitmap.CompressFormat.PNG, 100, out)
            }
            true
        }

        card.recycle()
        saved
    }.getOrDefault(false)
}
