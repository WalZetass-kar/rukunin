package id.rukunin.android.core.designsystem.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import id.rukunin.android.core.designsystem.R
import id.rukunin.android.core.designsystem.theme.RukuninColors

@Composable
fun RukuninCard(
    modifier: Modifier = Modifier,
    borderColor: Color = RukuninColors.HairlineBorder,
    containerColor: Color = RukuninColors.PureWhite,
    contentPadding: PaddingValues = PaddingValues(16.dp),
    content: @Composable ColumnScope.() -> Unit,
) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        color = containerColor,
        border = BorderStroke(1.dp, borderColor),
        shadowElevation = 0.dp,
    ) {
        Column(modifier = Modifier.padding(contentPadding), content = content)
    }
}

@Composable
fun RukuninPrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    isLoading: Boolean = false,
    containerColor: Color = RukuninColors.BrandForestGreen,
    leadingIcon: ImageVector? = null,
) {
    Button(
        onClick = onClick,
        enabled = enabled && !isLoading,
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp),
        shape = RoundedCornerShape(12.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = containerColor,
            contentColor = RukuninColors.BrandWhite,
        ),
    ) {
        if (isLoading) {
            CircularProgressIndicator(
                modifier = Modifier.size(18.dp),
                strokeWidth = 2.dp,
                color = RukuninColors.BrandWhite,
            )
            Spacer(Modifier.width(10.dp))
        } else if (leadingIcon != null) {
            Icon(
                imageVector = leadingIcon,
                contentDescription = null,
                tint = RukuninColors.BrandWhite,
                modifier = Modifier.size(18.dp),
            )
            Spacer(Modifier.width(8.dp))
        }
        Text(text = text, style = MaterialTheme.typography.labelLarge, color = RukuninColors.BrandWhite)
    }
}

@Composable
fun RukuninSecondaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    leadingIcon: ImageVector? = null,
) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp),
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(1.dp, RukuninColors.HairlineBorder),
        colors = ButtonDefaults.outlinedButtonColors(
            containerColor = RukuninColors.PureWhite,
            contentColor = RukuninColors.ForestGreen,
        ),
    ) {
        if (leadingIcon != null) {
            Icon(
                imageVector = leadingIcon,
                contentDescription = null,
                tint = RukuninColors.ForestGreen,
                modifier = Modifier.size(18.dp),
            )
            Spacer(Modifier.width(8.dp))
        }
        Text(text = text, style = MaterialTheme.typography.labelLarge, color = RukuninColors.ForestGreen)
    }
}

@Composable
fun RukuninTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    placeholder: String? = null,
    required: Boolean = false,
    singleLine: Boolean = true,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    leadingIcon: (@Composable () -> Unit)? = null,
    trailingIcon: (@Composable () -> Unit)? = null,
    isError: Boolean = false,
    supportingText: String? = null,
) {
    val isMarkedRequired = required || label.trimEnd().endsWith("*")
    val cleanLabel = label.trimEnd().removeSuffix("*").trimEnd()
    val placeholderColor = RukuninColors.CharcoalText.copy(alpha = 0.62f)
    val errorRed = RukuninColors.EmergencyRed

    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = modifier.fillMaxWidth(),
        label = {
            if (isMarkedRequired) {
                Text(
                    buildAnnotatedString {
                        append(cleanLabel)
                        append(" ")
                        withStyle(SpanStyle(color = errorRed, fontWeight = FontWeight.Bold)) {
                            append("*")
                        }
                    },
                )
            } else {
                Text(cleanLabel)
            }
        },
        placeholder = placeholder?.let {
            {
                Text(
                    text = it,
                    color = placeholderColor,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        },
        singleLine = singleLine,
        keyboardOptions = keyboardOptions,
        visualTransformation = visualTransformation,
        leadingIcon = leadingIcon,
        trailingIcon = trailingIcon,
        isError = isError,
        supportingText = supportingText?.let { { Text(it) } },
        shape = RoundedCornerShape(12.dp),
        colors = OutlinedTextFieldDefaults.colors(
            focusedTextColor = RukuninColors.CharcoalText,
            unfocusedTextColor = RukuninColors.CharcoalText,
            focusedPlaceholderColor = placeholderColor,
            unfocusedPlaceholderColor = placeholderColor,
            focusedLabelColor = RukuninColors.ForestGreen,
            unfocusedLabelColor = RukuninColors.CharcoalText.copy(alpha = 0.78f),
            cursorColor = RukuninColors.ForestGreen,
            focusedBorderColor = RukuninColors.ForestGreen,
            unfocusedBorderColor = RukuninColors.HairlineBorder,
            focusedContainerColor = RukuninColors.PureWhite,
            unfocusedContainerColor = RukuninColors.PureWhite,
            errorBorderColor = RukuninColors.EmergencyRed,
            errorLabelColor = RukuninColors.EmergencyRed,
            errorSupportingTextColor = RukuninColors.EmergencyRed,
        ),
    )
}

@Composable
fun RukuninStatusChip(
    label: String,
    icon: ImageVector,
    containerColor: Color,
    contentColor: Color,
    modifier: Modifier = Modifier,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(999.dp),
        color = containerColor,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = contentColor,
                modifier = Modifier.size(14.dp),
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                color = contentColor,
            )
        }
    }
}

@Composable
fun RukuninBrandMark(
    modifier: Modifier = Modifier,
    useFullWordmark: Boolean = false,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(10.dp),
        color = RukuninColors.BrandWhite,
        border = BorderStroke(1.dp, RukuninColors.HairlineBorder),
    ) {
        Image(
            painter = painterResource(
                id = if (useFullWordmark) R.drawable.rukunin_logo_full else R.drawable.rukunin_logo_mark,
            ),
            contentDescription = "Logo RuangRT",
            contentScale = ContentScale.Crop,
            modifier = Modifier
                .fillMaxSize()
                .clip(RoundedCornerShape(10.dp)),
        )
    }
}

@Composable
fun BotanicalForestBackdrop(
    modifier: Modifier = Modifier,
) {
    Canvas(modifier = modifier.fillMaxSize()) {
        val w = size.width
        val h = size.height
        val mint = Color(0xFFA7F3D0)

        // Rolling green neighborhood horizon
        val hillPath = Path().apply {
            moveTo(0f, h * 0.84f)
            quadraticTo(w * 0.28f, h * 0.66f, w * 0.56f, h * 0.78f)
            quadraticTo(w * 0.80f, h * 0.88f, w, h * 0.72f)
            lineTo(w, h)
            lineTo(0f, h)
            close()
        }
        drawPath(hillPath, color = mint.copy(alpha = 0.08f))

        // Tall shade tree canopy on bottom-right
        val treeX = w * 0.86f
        val treeBaseY = h * 0.96f
        drawRoundRect(
            color = mint.copy(alpha = 0.14f),
            topLeft = Offset(treeX - w * 0.011f, h * 0.56f),
            size = Size(w * 0.022f, treeBaseY - h * 0.56f),
            cornerRadius = CornerRadius(6f, 6f),
        )
        drawCircle(color = mint.copy(alpha = 0.11f), radius = h * 0.22f, center = Offset(treeX, h * 0.44f))
        drawCircle(color = mint.copy(alpha = 0.09f), radius = h * 0.16f, center = Offset(treeX - h * 0.14f, h * 0.52f))
        drawCircle(color = mint.copy(alpha = 0.09f), radius = h * 0.17f, center = Offset(treeX + h * 0.13f, h * 0.51f))

        // Stylized pine tree beside main tree
        val pineX = w * 0.73f
        val pinePath = Path().apply {
            moveTo(pineX, h * 0.34f)
            lineTo(pineX + h * 0.15f, h * 0.62f)
            lineTo(pineX + h * 0.08f, h * 0.62f)
            lineTo(pineX + h * 0.19f, h * 0.82f)
            lineTo(pineX - h * 0.19f, h * 0.82f)
            lineTo(pineX - h * 0.08f, h * 0.62f)
            lineTo(pineX - h * 0.15f, h * 0.62f)
            close()
        }
        drawPath(pinePath, color = mint.copy(alpha = 0.09f))
        drawRoundRect(
            color = mint.copy(alpha = 0.13f),
            topLeft = Offset(pineX - w * 0.008f, h * 0.80f),
            size = Size(w * 0.016f, h * 0.16f),
            cornerRadius = CornerRadius(4f, 4f),
        )

        // Subtle neighborhood house silhouette among trees
        val houseLeft = w * 0.57f
        val houseRight = w * 0.67f
        val houseMid = (houseLeft + houseRight) / 2f
        val housePath = Path().apply {
            moveTo(houseLeft, h * 0.76f)
            lineTo(houseMid, h * 0.63f)
            lineTo(houseRight, h * 0.76f)
            lineTo(houseRight, h * 0.94f)
            lineTo(houseLeft, h * 0.94f)
            close()
        }
        drawPath(housePath, color = Color.White.copy(alpha = 0.065f))

        // Delicate botanical leaf branch sweeping top-right
        val branchPath = Path().apply {
            moveTo(w * 0.98f, h * 0.04f)
            quadraticTo(w * 0.86f, h * 0.16f, w * 0.78f, h * 0.32f)
        }
        drawPath(branchPath, color = mint.copy(alpha = 0.16f), style = Stroke(width = 2.5f))
        drawOval(
            color = mint.copy(alpha = 0.10f),
            topLeft = Offset(w * 0.88f, h * 0.05f),
            size = Size(w * 0.06f, h * 0.09f),
        )
        drawOval(
            color = mint.copy(alpha = 0.09f),
            topLeft = Offset(w * 0.81f, h * 0.14f),
            size = Size(w * 0.055f, h * 0.085f),
        )

        // Subtle leaf accent on top-left corner
        val leftSprig = Path().apply {
            moveTo(0f, h * 0.18f)
            quadraticTo(w * 0.10f, h * 0.14f, w * 0.18f, h * 0.28f)
        }
        drawPath(leftSprig, color = mint.copy(alpha = 0.13f), style = Stroke(width = 2.2f))
        drawOval(
            color = mint.copy(alpha = 0.08f),
            topLeft = Offset(w * 0.04f, h * 0.08f),
            size = Size(w * 0.06f, h * 0.085f),
        )
    }
}
