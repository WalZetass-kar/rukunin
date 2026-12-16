package id.rukunin.android.feature.announcements

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.CommunityNews
import id.rukunin.android.domain.model.UserRole
import id.rukunin.android.domain.repository.AnnouncementRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class NewsUiState(
    val isLoading: Boolean = true,
    val isSubmitting: Boolean = false,
    val items: List<CommunityNews> = emptyList(),
    val errorMessage: String? = null,
    val successMessage: String? = null,
)

@HiltViewModel
class NewsViewModel @Inject constructor(
    private val repository: AnnouncementRepository,
) : ViewModel() {

    private val _uiState = MutableStateFlow(NewsUiState())
    val uiState: StateFlow<NewsUiState> = _uiState.asStateFlow()

    fun load(role: UserRole) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            val canManage = role.isManagement
            val res = if (canManage) repository.getManagedNews() else repository.getPublishedNews()
            when (res) {
                is AppResult.Success -> _uiState.update { it.copy(isLoading = false, items = res.data) }
                is AppResult.Failure -> _uiState.update { it.copy(isLoading = false, errorMessage = res.error.message) }
            }
        }
    }

    fun saveNews(
        role: UserRole,
        editingId: String?,
        title: String,
        category: String,
        summary: String,
        content: String,
        photos: List<String>,
        location: String?,
        eventDate: String?,
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            val cover = photos.firstOrNull()
            val gallery = if (photos.size > 1) photos.drop(1) else emptyList()
            val cleanLoc = location?.trim()?.takeIf { it.isNotEmpty() }
            val cleanDate = eventDate?.trim()?.takeIf { it.isNotEmpty() }

            val res = if (editingId == null) {
                repository.createNews(
                    title = title.trim(),
                    category = category.trim().ifEmpty { "Kegiatan Warga" },
                    summary = summary.trim(),
                    content = content.trim(),
                    coverImageUrl = cover,
                    galleryImageUrls = gallery,
                    location = cleanLoc,
                    eventDate = cleanDate,
                )
            } else {
                repository.updateNews(
                    newsId = editingId,
                    title = title.trim(),
                    category = category.trim().ifEmpty { "Kegiatan Warga" },
                    summary = summary.trim(),
                    content = content.trim(),
                    coverImageUrl = cover,
                    galleryImageUrls = gallery,
                    location = cleanLoc,
                    eventDate = cleanDate,
                )
            }

            when (res) {
                is AppResult.Success -> {
                    _uiState.update {
                        it.copy(
                            isSubmitting = false,
                            successMessage = if (editingId == null) "Berita berhasil diterbitkan." else "Berita berhasil diperbarui.",
                        )
                    }
                    load(role)
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
                }
            }
        }
    }

    fun deleteNews(role: UserRole, newsId: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = repository.deleteNews(newsId)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Berita berhasil dihapus.") }
                    load(role)
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
                }
            }
        }
    }
}
