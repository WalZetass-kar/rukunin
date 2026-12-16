package id.rukunin.android.domain.usecase

import id.rukunin.android.core.common.AppError
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.EmergencyType
import id.rukunin.android.domain.model.SiagaChatMessage
import id.rukunin.android.domain.model.SosAlert
import id.rukunin.android.domain.repository.SiagaRepository
import javax.inject.Inject

class SendGroupMessageUseCase @Inject constructor(
    private val siagaRepository: SiagaRepository,
) {
    suspend operator fun invoke(groupId: String, rawContent: String): AppResult<SiagaChatMessage> {
        val clean = rawContent.trim()
        if (groupId.isBlank()) {
            return AppResult.Failure(AppError.Validation("Pilih grup Siaga terlebih dahulu."))
        }
        if (clean.isEmpty() || clean.length > 2000) {
            return AppResult.Failure(AppError.Validation("Pesan wajib diisi antara 1 hingga 2000 karakter."))
        }
        return siagaRepository.sendGroupMessage(groupId, clean, "text")
    }
}

class TriggerSosUseCase @Inject constructor(
    private val siagaRepository: SiagaRepository,
) {
    suspend operator fun invoke(
        groupId: String,
        emergencyType: EmergencyType,
        title: String,
        description: String?,
    ): AppResult<SosAlert> {
        if (groupId.isBlank()) {
            return AppResult.Failure(AppError.Validation("Grup tujuan SOS tidak valid."))
        }
        val safeTitle = title.trim().ifEmpty { "Darurat ${emergencyType.labelId}" }
        return siagaRepository.triggerSos(
            groupId = groupId,
            emergencyType = emergencyType,
            title = safeTitle,
            description = description?.trim()?.takeIf { it.isNotEmpty() },
        )
    }
}
