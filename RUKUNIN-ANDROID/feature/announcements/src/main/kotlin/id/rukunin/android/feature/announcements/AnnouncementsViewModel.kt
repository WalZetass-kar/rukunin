package id.rukunin.android.feature.announcements

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.Announcement
import id.rukunin.android.domain.repository.AnnouncementRepository
import id.rukunin.android.domain.usecase.PublishAnnouncementUseCase
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class AnnouncementsUiState(
    val isLoading: Boolean = true,
    val isSubmitting: Boolean = false,
    val items: List<Announcement> = emptyList(),
    val errorMessage: String? = null,
    val successMessage: String? = null,
)

@HiltViewModel
class AnnouncementsViewModel @Inject constructor(
    private val repository: AnnouncementRepository,
    private val publishAnnouncementUseCase: PublishAnnouncementUseCase,
) : ViewModel() {

    private val _uiState = MutableStateFlow(AnnouncementsUiState())
    val uiState: StateFlow<AnnouncementsUiState> = _uiState.asStateFlow()

    fun load() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            when (val res = repository.getAnnouncements()) {
                is AppResult.Success -> _uiState.update { it.copy(isLoading = false, items = res.data) }
                is AppResult.Failure -> _uiState.update { it.copy(isLoading = false, errorMessage = res.error.message) }
            }
        }
    }

    fun publish(title: String, body: String, category: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = publishAnnouncementUseCase(title, body, category)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Pengumuman berhasil diterbitkan.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun update(announcementId: String, title: String, body: String, category: String) {
        viewModelScope.launch {
            if (title.trim().length < 3 || body.trim().length < 5) {
                _uiState.update { it.copy(errorMessage = "Judul dan isi pengumuman wajib diisi lengkap.") }
                return@launch
            }
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (
                val res = repository.updateAnnouncement(
                    announcementId = announcementId,
                    title = title.trim(),
                    body = body.trim(),
                    category = category.trim().ifEmpty { "Umum" },
                    visibility = "residents",
                )
            ) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Pengumuman diperbarui.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun delete(announcementId: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = repository.deleteAnnouncement(announcementId)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Pengumuman dihapus.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }
}
