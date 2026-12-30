package id.rukunin.android.feature.profile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.CommunityPoll
import id.rukunin.android.domain.model.GuestLog
import id.rukunin.android.domain.model.InAppNotification
import id.rukunin.android.domain.model.InventoryAsset
import id.rukunin.android.domain.model.InventoryLoan
import id.rukunin.android.domain.model.LetterRequest
import id.rukunin.android.domain.model.ResidentReport
import id.rukunin.android.domain.repository.CommunityRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class CommunityServicesUiState(
    val isLoading: Boolean = false,
    val isBusy: Boolean = false,
    val letters: List<LetterRequest> = emptyList(),
    val reports: List<ResidentReport> = emptyList(),
    val guests: List<GuestLog> = emptyList(),
    val polls: List<CommunityPoll> = emptyList(),
    val assets: List<InventoryAsset> = emptyList(),
    val loans: List<InventoryLoan> = emptyList(),
    val notifications: List<InAppNotification> = emptyList(),
    val unreadNotifications: Int = 0,
    val signatureUrl: String? = null,
    val errorMessage: String? = null,
    val successMessage: String? = null,
)

@HiltViewModel
class CommunityServicesViewModel @Inject constructor(
    private val repo: CommunityRepository,
) : ViewModel() {

    private val _uiState = MutableStateFlow(CommunityServicesUiState())
    val uiState: StateFlow<CommunityServicesUiState> = _uiState.asStateFlow()

    fun clearMessages() {
        _uiState.update { it.copy(errorMessage = null, successMessage = null) }
    }

    // ---- Surat Pengantar ----
    fun loadLetters() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            when (val res = repo.getLetters()) {
                is AppResult.Success -> _uiState.update { it.copy(isLoading = false, letters = res.data) }
                is AppResult.Failure -> _uiState.update { it.copy(isLoading = false, errorMessage = res.error.message) }
            }
        }
    }

    fun createLetter(
        letterType: String,
        applicantName: String,
        applicantNik: String?,
        houseCode: String?,
        purpose: String,
        notes: String?,
        onDone: () -> Unit = {},
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null, successMessage = null) }
            when (val res = repo.createLetter(letterType, applicantName, applicantNik, houseCode, purpose, notes)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isBusy = false, successMessage = "Pengajuan surat berhasil dikirim ke pengurus RT.") }
                    onDone()
                    loadLetters()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    fun reviewLetter(letterId: String, approve: Boolean, reason: String? = null) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null, successMessage = null) }
            when (val res = repo.reviewLetter(letterId, approve, reason)) {
                is AppResult.Success -> {
                    _uiState.update {
                        it.copy(
                            isBusy = false,
                            successMessage = if (approve) "Surat disetujui & nomor surat resmi diterbitkan." else "Pengajuan surat ditolak.",
                        )
                    }
                    loadLetters()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    fun deleteLetter(letterId: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null) }
            when (val res = repo.deleteLetter(letterId)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isBusy = false, successMessage = "Surat dihapus.") }
                    loadLetters()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    // ---- Pengaduan Warga ----
    fun loadReports() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            when (val res = repo.getReports()) {
                is AppResult.Success -> _uiState.update { it.copy(isLoading = false, reports = res.data) }
                is AppResult.Failure -> _uiState.update { it.copy(isLoading = false, errorMessage = res.error.message) }
            }
        }
    }

    fun createReport(
        category: String,
        title: String,
        description: String,
        locationNote: String?,
        photoUrl: String?,
        onDone: () -> Unit = {},
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null, successMessage = null) }
            when (val res = repo.createReport(category, title, description, locationNote, photoUrl)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isBusy = false, successMessage = "Laporan warga berhasil dikirim.") }
                    onDone()
                    loadReports()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    fun updateReport(reportId: String, status: String, responseNote: String?) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null, successMessage = null) }
            when (val res = repo.updateReport(reportId, status, responseNote)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isBusy = false, successMessage = "Status laporan diperbarui.") }
                    loadReports()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    fun deleteReport(reportId: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null) }
            when (val res = repo.deleteReport(reportId)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isBusy = false, successMessage = "Laporan dihapus.") }
                    loadReports()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    // ---- Buku Tamu 1x24 Jam ----
    fun loadGuests() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            when (val res = repo.getGuests()) {
                is AppResult.Success -> _uiState.update { it.copy(isLoading = false, guests = res.data) }
                is AppResult.Failure -> _uiState.update { it.copy(isLoading = false, errorMessage = res.error.message) }
            }
        }
    }

    fun createGuest(
        guestName: String,
        guestIdNumber: String?,
        guestPhone: String?,
        guestCount: Int,
        visitType: String,
        purpose: String,
        vehiclePlate: String?,
        houseCode: String?,
        onDone: () -> Unit = {},
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null, successMessage = null) }
            when (val res = repo.createGuest(guestName, guestIdNumber, guestPhone, guestCount, visitType, purpose, vehiclePlate, houseCode)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isBusy = false, successMessage = "Laporan tamu berhasil dicatat.") }
                    onDone()
                    loadGuests()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    fun checkoutGuest(guestId: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null) }
            when (val res = repo.checkoutGuest(guestId)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isBusy = false, successMessage = "Status tamu diperbarui: Sudah Pulang.") }
                    loadGuests()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    // ---- Musyawarah & Voting ----
    fun loadPolls() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            when (val res = repo.getPolls()) {
                is AppResult.Success -> _uiState.update { it.copy(isLoading = false, polls = res.data) }
                is AppResult.Failure -> _uiState.update { it.copy(isLoading = false, errorMessage = res.error.message) }
            }
        }
    }

    fun createPoll(title: String, description: String?, options: List<String>, onDone: () -> Unit = {}) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null, successMessage = null) }
            when (val res = repo.createPoll(title, description, options)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isBusy = false, successMessage = "Musyawarah & voting baru berhasil dibuka.") }
                    onDone()
                    loadPolls()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    fun castVote(pollId: String, optionId: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null, successMessage = null) }
            when (val res = repo.castVote(pollId, optionId)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isBusy = false, successMessage = "Pilihan suara rumah Anda berhasil disimpan.") }
                    // Silent background refresh so counts update cleanly without loading flash
                    when (val refreshed = repo.getPolls()) {
                        is AppResult.Success -> _uiState.update { it.copy(polls = refreshed.data) }
                        else -> Unit
                    }
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    fun togglePollStatus(pollId: String, nextStatus: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null) }
            when (val res = repo.updatePollStatus(pollId, nextStatus)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isBusy = false, successMessage = "Status voting diperbarui.") }
                    loadPolls()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    // ---- Inventaris & Peminjaman RT ----
    fun loadInventory() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            when (val res = repo.getInventory()) {
                is AppResult.Success -> _uiState.update {
                    it.copy(isLoading = false, assets = res.data.assets, loans = res.data.loans)
                }
                is AppResult.Failure -> _uiState.update { it.copy(isLoading = false, errorMessage = res.error.message) }
            }
        }
    }

    fun createAsset(
        name: String,
        category: String,
        totalQty: Int,
        condition: String,
        storageLocation: String?,
        notes: String?,
        onDone: () -> Unit = {},
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null, successMessage = null) }
            when (val res = repo.createAsset(name, category, totalQty, condition, storageLocation, notes)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isBusy = false, successMessage = "Aset inventaris RT ditambahkan.") }
                    onDone()
                    loadInventory()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    fun createLoan(
        assetId: String,
        qty: Int,
        purpose: String,
        neededDate: String,
        dueReturnDate: String?,
        houseCode: String?,
        onDone: () -> Unit = {},
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null, successMessage = null) }
            when (val res = repo.createLoan(assetId, qty, purpose, neededDate, dueReturnDate, houseCode)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isBusy = false, successMessage = "Pengajuan pinjam barang terkirim ke pengurus RT.") }
                    onDone()
                    loadInventory()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    fun reviewLoan(loanId: String, action: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null, successMessage = null) }
            when (val res = repo.reviewLoan(loanId, action, null)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isBusy = false, successMessage = "Status peminjaman berhasil diperbarui.") }
                    loadInventory()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    // ---- Notifikasi In-App ----
    fun loadNotifications() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            when (val res = repo.getNotifications()) {
                is AppResult.Success -> _uiState.update {
                    it.copy(
                        isLoading = false,
                        notifications = res.data.notifications,
                        unreadNotifications = res.data.unreadCount,
                    )
                }
                is AppResult.Failure -> _uiState.update { it.copy(isLoading = false, errorMessage = res.error.message) }
            }
        }
    }

    fun markAllNotificationsRead() {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true) }
            when (repo.markAllNotificationsRead()) {
                is AppResult.Success -> {
                    _uiState.update {
                        it.copy(
                            isBusy = false,
                            unreadNotifications = 0,
                            notifications = it.notifications.map { n -> n.copy(isRead = true) },
                            successMessage = "Semua notifikasi ditandai sudah dibaca.",
                        )
                    }
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false) }
            }
        }
    }

    // ---- Tanda Tangan Digital & Logo RT ----
    fun loadSignature() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            when (val res = repo.getSignature()) {
                is AppResult.Success -> _uiState.update { it.copy(isLoading = false, signatureUrl = res.data) }
                is AppResult.Failure -> _uiState.update { it.copy(isLoading = false, errorMessage = res.error.message) }
            }
        }
    }

    fun saveSignature(dataUrl: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null, successMessage = null) }
            when (val res = repo.saveSignature(dataUrl)) {
                is AppResult.Success -> _uiState.update {
                    it.copy(isBusy = false, signatureUrl = res.data, successMessage = "Tanda tangan digital berhasil disimpan.")
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    fun deleteSignature() {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null) }
            when (val res = repo.deleteSignature()) {
                is AppResult.Success -> _uiState.update {
                    it.copy(isBusy = false, signatureUrl = null, successMessage = "Tanda tangan digital dihapus.")
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }

    fun updateTenantLogo(logoDataUrl: String?, onUpdated: () -> Unit) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBusy = true, errorMessage = null, successMessage = null) }
            when (val res = repo.updateTenantLogo(logoDataUrl)) {
                is AppResult.Success -> {
                    _uiState.update {
                        it.copy(
                            isBusy = false,
                            successMessage = if (logoDataUrl == null) "Logo RT dihapus." else "Logo khusus RT berhasil diperbarui.",
                        )
                    }
                    onUpdated()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isBusy = false, errorMessage = res.error.message) }
            }
        }
    }
}
