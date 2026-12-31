package id.rukunin.android.data.resident

import id.rukunin.android.core.common.AppError
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.core.common.map
import id.rukunin.android.core.database.dao.CoreCacheDao
import id.rukunin.android.core.database.entity.CachedAnnouncement
import id.rukunin.android.core.database.entity.CachedHousehold
import id.rukunin.android.core.database.entity.CachedInvoice
import id.rukunin.android.core.database.entity.CachedPayment
import id.rukunin.android.core.database.entity.CachedResident
import id.rukunin.android.core.network.ApiCallExecutor
import id.rukunin.android.core.network.api.RukuninCoreApi
import id.rukunin.android.core.network.dto.ApproveJoinRequestBodyDto
import id.rukunin.android.core.network.dto.CreateHouseholdRequestDto
import id.rukunin.android.core.network.dto.CreateInvitationRequestDto
import id.rukunin.android.core.network.dto.CreateResidentRequestDto
import id.rukunin.android.core.network.dto.HouseholdDto
import id.rukunin.android.core.network.dto.ReasonRequestDto
import id.rukunin.android.core.network.dto.ResidentDto
import id.rukunin.android.core.network.dto.ResidentPortalResponseDto
import id.rukunin.android.core.network.dto.UpdateHouseLocationRequestDto
import id.rukunin.android.core.network.dto.UpdateHouseholdRequestDto
import id.rukunin.android.core.network.dto.UpdateResidentProfileRequestDto
import id.rukunin.android.core.network.dto.UpdateResidentRequestDto
import id.rukunin.android.core.security.SessionVault
import id.rukunin.android.domain.model.Announcement
import id.rukunin.android.domain.model.CashAccount
import id.rukunin.android.domain.model.FeeType
import id.rukunin.android.domain.model.Household
import id.rukunin.android.domain.model.InvitationSummary
import id.rukunin.android.domain.model.Invoice
import id.rukunin.android.domain.model.InvoiceStatus
import id.rukunin.android.domain.model.JoinRequestSummary
import id.rukunin.android.domain.model.Payment
import id.rukunin.android.domain.model.PaymentAllocation
import id.rukunin.android.domain.model.PaymentSettings
import id.rukunin.android.domain.model.PaymentStatus
import id.rukunin.android.domain.model.ResidentPortalData
import id.rukunin.android.domain.model.ResidentSummary
import id.rukunin.android.domain.repository.ResidentRepository
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class ResidentRepositoryImpl @Inject constructor(
    private val coreApi: RukuninCoreApi,
    private val executor: ApiCallExecutor,
    private val cacheDao: CoreCacheDao,
    private val sessionVault: SessionVault,
) : ResidentRepository {

    override suspend fun getResidentPortal(): AppResult<ResidentPortalData> {
        val tenantId = sessionVault.readActiveTenantIdBlocking()
        return when (val res = executor.execute { coreApi.getResidentPortal() }) {
            is AppResult.Success -> {
                val portal = res.data.toDomain()
                if (!tenantId.isNullOrBlank()) {
                    val now = System.currentTimeMillis()
                    cacheDao.replaceInvoices(
                        tenantId,
                        portal.invoices.map {
                            CachedInvoice(
                                id = it.id,
                                tenantId = tenantId,
                                householdId = it.householdId,
                                houseCode = portal.houseCode ?: it.houseCode,
                                feeTypeId = it.feeTypeId,
                                feeNameSnapshot = it.feeName,
                                periodLabel = it.periodLabel,
                                periodStart = it.periodStart,
                                periodEnd = it.periodEnd,
                                dueDate = it.dueDate,
                                amount = it.amount,
                                paidAmount = it.paidAmount,
                                status = it.status.wire,
                                cancelReason = it.cancelReason,
                                syncedAtEpochMs = now,
                            )
                        },
                    )
                    cacheDao.replacePayments(
                        tenantId,
                        portal.payments.map {
                            CachedPayment(
                                id = it.id,
                                tenantId = tenantId,
                                householdId = it.householdId,
                                houseCode = portal.houseCode ?: it.houseCode,
                                amount = it.amount,
                                channel = it.channel,
                                referenceNumber = it.referenceNumber,
                                proofLabel = it.proofLabel,
                                status = it.status.wire,
                                paidAt = it.paidAt,
                                rejectionReason = it.rejectionReason,
                                reversalReason = it.reversalReason,
                                note = it.note,
                                syncedAtEpochMs = now,
                            )
                        },
                    )
                    cacheDao.replaceAnnouncements(
                        tenantId,
                        portal.announcements.map {
                            CachedAnnouncement(
                                id = it.id,
                                tenantId = tenantId,
                                title = it.title,
                                body = it.body,
                                category = it.category,
                                visibility = it.visibility,
                                publishedAt = it.publishedAt,
                                syncedAtEpochMs = now,
                            )
                        },
                    )
                }
                AppResult.Success(portal)
            }
            is AppResult.Failure -> {
                if (res.error is AppError.NetworkUnavailable && !tenantId.isNullOrBlank()) {
                    val cachedInvoices = cacheDao.getInvoices(tenantId).map {
                        Invoice(
                            id = it.id,
                            householdId = it.householdId,
                            houseCode = it.houseCode,
                            feeTypeId = it.feeTypeId,
                            feeName = it.feeNameSnapshot,
                            periodLabel = it.periodLabel,
                            periodStart = it.periodStart,
                            periodEnd = it.periodEnd,
                            dueDate = it.dueDate,
                            amount = it.amount,
                            paidAmount = it.paidAmount,
                            status = InvoiceStatus.fromWire(it.status),
                            cancelReason = it.cancelReason,
                        )
                    }
                    val cachedPayments = cacheDao.getPayments(tenantId).map {
                        Payment(
                            id = it.id,
                            householdId = it.householdId,
                            houseCode = it.houseCode,
                            amount = it.amount,
                            channel = it.channel,
                            referenceNumber = it.referenceNumber,
                            proofLabel = it.proofLabel,
                            proofDataUrl = null,
                            status = PaymentStatus.fromWire(it.status),
                            paidAt = it.paidAt,
                            rejectionReason = it.rejectionReason,
                            reversalReason = it.reversalReason,
                            note = it.note,
                            allocations = emptyList(),
                        )
                    }
                    val cachedAnn = cacheDao.getAnnouncements(tenantId).map {
                        Announcement(it.id, it.title, it.body, it.category, it.visibility, it.publishedAt)
                    }
                    if (cachedInvoices.isNotEmpty() || cachedAnn.isNotEmpty()) {
                        return AppResult.Success(
                            ResidentPortalData(
                                residentName = null,
                                houseCode = cachedInvoices.firstOrNull()?.houseCode,
                                addressDetail = null,
                                householdMembers = emptyList(),
                                invoices = cachedInvoices,
                                payments = cachedPayments,
                                announcements = cachedAnn,
                                paymentSettings = PaymentSettings(null, null, null),
                                totalBalance = "0.00",
                                totalIncome = "0.00",
                                totalExpense = "0.00",
                                cashAccounts = emptyList(),
                            ),
                        )
                    }
                }
                res
            }
        }
    }

    override suspend fun updateOwnProfile(fullName: String, phone: String?): AppResult<Unit> =
        executor.execute {
            coreApi.updateResidentProfile(UpdateResidentProfileRequestDto(fullName, phone))
        }.map { }

    override suspend fun updateOwnHouseLocation(latitude: Double?, longitude: Double?): AppResult<Unit> =
        executor.execute {
            coreApi.updateResidentHouseLocation(UpdateHouseLocationRequestDto(latitude, longitude))
        }.map { }

    override suspend fun getHouseholds(): AppResult<List<Household>> {
        val tenantId = sessionVault.readActiveTenantIdBlocking()
        return when (val res = executor.execute { coreApi.getHouseholds() }) {
            is AppResult.Success -> {
                val mapped = res.data.households.map { it.toDomain() }
                val items = if (!tenantId.isNullOrBlank()) {
                    mapped.filter { it.tenantId.isBlank() || it.tenantId == tenantId }
                } else {
                    mapped
                }
                if (!tenantId.isNullOrBlank()) {
                    val now = System.currentTimeMillis()
                    val hhEntities = items.map {
                        CachedHousehold(
                            id = it.id,
                            tenantId = tenantId,
                            houseCode = it.houseCode,
                            addressDetail = it.addressDetail,
                            occupancyStatus = it.occupancyStatus,
                            outstandingAmount = it.outstandingAmount,
                            syncedAtEpochMs = now,
                            latitude = it.latitude,
                            longitude = it.longitude,
                        )
                    }
                    val resEntities = items.flatMap { hh ->
                        hh.residents.map { r ->
                            CachedResident(
                                id = r.id,
                                tenantId = tenantId,
                                householdId = hh.id,
                                fullName = r.fullName,
                                phone = r.phone,
                                relationship = r.relationship,
                                isPrimaryPayer = r.isPrimaryPayer,
                                status = r.status,
                            )
                        }
                    }
                    cacheDao.replaceHouseholdsAndResidents(tenantId, hhEntities, resEntities)
                }
                AppResult.Success(items)
            }
            is AppResult.Failure -> {
                if (res.error is AppError.NetworkUnavailable && !tenantId.isNullOrBlank()) {
                    val cached = cacheDao.getHouseholdsWithResidents(tenantId)
                    if (cached.isNotEmpty()) {
                        return AppResult.Success(
                            cached.map { pair ->
                                Household(
                                    id = pair.household.id,
                                    tenantId = pair.household.tenantId,
                                    houseCode = pair.household.houseCode,
                                    addressDetail = pair.household.addressDetail,
                                    occupancyStatus = pair.household.occupancyStatus,
                                    latitude = pair.household.latitude,
                                    longitude = pair.household.longitude,
                                    outstandingAmount = pair.household.outstandingAmount,
                                    residents = pair.residents.map { r ->
                                        ResidentSummary(
                                            id = r.id,
                                            householdId = r.householdId,
                                            fullName = r.fullName,
                                            phone = r.phone,
                                            relationship = r.relationship,
                                            isPrimaryPayer = r.isPrimaryPayer,
                                            status = r.status,
                                        )
                                    },
                                )
                            },
                        )
                    }
                }
                res
            }
        }
    }

    override suspend fun createHousehold(
        houseCode: String,
        addressDetail: String?,
        occupancyStatus: String,
        latitude: Double?,
        longitude: Double?,
        primaryResidentName: String?,
        primaryResidentPhone: String?,
        primaryResidentNik: String?,
        primaryResidentNoKk: String?,
        primaryResidentBirthPlace: String?,
        primaryResidentBirthDate: String?,
        primaryResidentGender: String?,
        primaryResidentOccupation: String?,
        primaryResidentResidencyStatus: String?,
    ): AppResult<Unit> = executor.execute {
        coreApi.createHousehold(
            CreateHouseholdRequestDto(
                houseCode = houseCode,
                addressDetail = addressDetail,
                occupancyStatus = occupancyStatus,
                latitude = latitude,
                longitude = longitude,
                primaryResidentName = primaryResidentName,
                primaryResidentPhone = primaryResidentPhone,
                primaryResidentNik = primaryResidentNik,
                primaryResidentNoKk = primaryResidentNoKk,
                primaryResidentBirthPlace = primaryResidentBirthPlace,
                primaryResidentBirthDate = primaryResidentBirthDate,
                primaryResidentGender = primaryResidentGender,
                primaryResidentOccupation = primaryResidentOccupation,
                primaryResidentResidencyStatus = primaryResidentResidencyStatus,
            ),
        )
    }.map { }

    override suspend fun updateHousehold(
        householdId: String,
        houseCode: String,
        addressDetail: String?,
        occupancyStatus: String,
        latitude: Double?,
        longitude: Double?,
    ): AppResult<Unit> = executor.execute {
        coreApi.updateHousehold(
            householdId = householdId,
            body = UpdateHouseholdRequestDto(
                houseCode = houseCode,
                addressDetail = addressDetail,
                occupancyStatus = occupancyStatus,
                latitude = latitude,
                longitude = longitude,
            ),
        )
    }.map { }

    override suspend fun updateHouseholdLocation(
        householdId: String,
        latitude: Double?,
        longitude: Double?,
    ): AppResult<Unit> = executor.execute {
        coreApi.updateHouseholdLocation(
            householdId = householdId,
            body = UpdateHouseLocationRequestDto(latitude = latitude, longitude = longitude),
        )
    }.map { }

    override suspend fun deleteHousehold(householdId: String): AppResult<Unit> =
        executor.execute { coreApi.deleteHousehold(householdId) }.map { }

    override suspend fun addResident(
        householdId: String,
        fullName: String,
        phone: String?,
        relationship: String,
        isPrimaryPayer: Boolean,
        nik: String?,
        noKk: String?,
        birthPlace: String?,
        birthDate: String?,
        gender: String?,
        occupation: String?,
        residencyStatus: String?,
    ): AppResult<Unit> = executor.execute {
        coreApi.createResident(
            CreateResidentRequestDto(
                householdId = householdId,
                fullName = fullName,
                nik = nik,
                noKk = noKk,
                birthPlace = birthPlace,
                birthDate = birthDate,
                gender = gender,
                occupation = occupation,
                residencyStatus = residencyStatus,
                phone = phone,
                relationship = relationship,
                isPrimaryPayer = isPrimaryPayer,
            ),
        )
    }.map { }

    override suspend fun updateResident(
        residentId: String,
        fullName: String,
        phone: String?,
        relationship: String?,
        status: String?,
        isPrimaryPayer: Boolean,
        nik: String?,
        noKk: String?,
        birthPlace: String?,
        birthDate: String?,
        gender: String?,
        occupation: String?,
        residencyStatus: String?,
    ): AppResult<Unit> = executor.execute {
        coreApi.updateResident(
            residentId = residentId,
            body = UpdateResidentRequestDto(
                fullName = fullName,
                nik = nik,
                noKk = noKk,
                birthPlace = birthPlace,
                birthDate = birthDate,
                gender = gender,
                occupation = occupation,
                residencyStatus = residencyStatus,
                phone = phone,
                relationship = relationship,
                status = status,
                isPrimaryPayer = isPrimaryPayer,
            ),
        )
    }.map { }

    override suspend fun deleteResident(residentId: String): AppResult<Unit> =
        executor.execute { coreApi.deleteResident(residentId) }.map { }

    override suspend fun getInvitations(): AppResult<List<InvitationSummary>> =
        executor.execute { coreApi.getInvitations() }.map { res ->
            res.invitations.map { inv ->
                InvitationSummary(
                    id = inv.id,
                    inviteCode = inv.inviteCode,
                    purpose = inv.purpose,
                    assignedRole = inv.assignedRole,
                    maxUses = inv.maxUses,
                    usedCount = inv.usedCount,
                    expiresAt = inv.expiresAt,
                    revokedAt = inv.revokedAt,
                )
            }
        }

    override suspend fun createInvitation(
        purpose: String,
        assignedRole: String,
        expiresInDays: Int,
    ): AppResult<Unit> = executor.execute {
        coreApi.createInvitation(
            CreateInvitationRequestDto(
                purpose = purpose,
                assignedRole = assignedRole,
                maxUses = 100,
                expiresInDays = expiresInDays,
            ),
        )
    }.map { }

    override suspend fun revokeInvitation(invitationId: String): AppResult<Unit> =
        executor.execute { coreApi.revokeInvitation(invitationId) }.map { }

    override suspend fun getJoinRequests(): AppResult<List<JoinRequestSummary>> =
        executor.execute { coreApi.getJoinRequests() }.map { res ->
            res.joinRequests.map { jr ->
                JoinRequestSummary(
                    id = jr.id,
                    fullName = jr.fullName,
                    phone = jr.phone,
                    requestedHouseCode = jr.requestedHouseCode,
                    requestedAddressDetail = jr.requestedAddressDetail,
                    latitude = jr.latitude?.toDoubleOrNull(),
                    longitude = jr.longitude?.toDoubleOrNull(),
                    note = jr.note,
                    status = jr.status,
                    rejectionReason = jr.rejectionReason,
                    createdAt = jr.createdAt,
                )
            }
        }

    override suspend fun approveJoinRequest(
        joinRequestId: String,
        createHouseholdFromRequest: Boolean,
    ): AppResult<Unit> = executor.execute {
        coreApi.approveJoinRequest(
            joinRequestId,
            ApproveJoinRequestBodyDto(createHouseholdFromRequest = createHouseholdFromRequest),
        )
    }.map { }

    override suspend fun rejectJoinRequest(joinRequestId: String, reason: String): AppResult<Unit> =
        executor.execute {
            coreApi.rejectJoinRequest(
                joinRequestId,
                ReasonRequestDto(reason = reason.ifBlank { "Ditolak oleh pengurus" }),
            )
        }.map { }
}

private fun ResidentDto.toDomain() = ResidentSummary(
    id = id,
    householdId = householdId,
    fullName = fullName,
    nik = nik,
    noKk = noKk,
    birthPlace = birthPlace,
    birthDate = birthDate,
    gender = gender,
    occupation = occupation,
    residencyStatus = residencyStatus,
    phone = phone,
    relationship = relationship,
    isPrimaryPayer = isPrimaryPayer,
    status = status,
)

private fun HouseholdDto.toDomain() = Household(
    id = id,
    tenantId = tenantId.orEmpty(),
    houseCode = houseCode,
    addressDetail = addressDetail,
    occupancyStatus = occupancyStatus,
    latitude = latitude,
    longitude = longitude,
    residents = residents.map { it.toDomain() },
    outstandingAmount = outstandingAmount,
)

private fun ResidentPortalResponseDto.toDomain() = ResidentPortalData(
    residentName = resident?.fullName,
    houseCode = resident?.houseCode,
    addressDetail = resident?.addressDetail,
    householdMembers = householdMembers.map { it.toDomain() },
    invoices = invoices.map {
        Invoice(
            id = it.id,
            householdId = it.householdId,
            houseCode = it.houseCode,
            feeTypeId = it.feeTypeId,
            feeName = it.feeNameSnapshot,
            periodLabel = it.periodLabel,
            periodStart = it.periodStart,
            periodEnd = it.periodEnd,
            dueDate = it.dueDate,
            amount = it.amount,
            paidAmount = it.paidAmount,
            status = InvoiceStatus.fromWire(it.status),
            cancelReason = it.cancelReason,
        )
    },
    payments = payments.map { p ->
        Payment(
            id = p.id,
            householdId = p.householdId,
            houseCode = p.houseCode,
            amount = p.amount,
            channel = p.channel,
            referenceNumber = p.referenceNumber,
            proofLabel = p.proofLabel,
            proofDataUrl = p.proofDataUrl,
            status = PaymentStatus.fromWire(p.status),
            paidAt = p.paidAt,
            rejectionReason = p.rejectionReason,
            reversalReason = p.reversalReason,
            note = p.note,
            allocations = p.allocations.map { a ->
                PaymentAllocation(a.invoiceId, a.amount, a.feeName, a.periodLabel)
            },
        )
    },
    announcements = announcements.map {
        Announcement(it.id, it.title, it.body, it.category, it.visibility, it.publishedAt)
    },
    feeTypes = feeTypes.map {
        FeeType(
            id = it.id,
            name = it.name,
            amount = it.amount,
            frequency = it.frequency,
            dueDay = it.dueDay,
            isActive = it.isActive,
            cashAccountId = it.cashAccountId,
            cashAccountName = it.cashAccountName,
        )
    },
    allowPartialPayments = allowPartialPayments,
    paymentSettings = PaymentSettings(
        qrisImageUrl = paymentSettings.qrisImageUrl,
        qrisLabel = paymentSettings.qrisLabel,
        bankAccountInfo = paymentSettings.bankAccountInfo,
        qrisPayload = paymentSettings.qrisPayload,
    ),
    totalBalance = aggregateFinance.totalBalance,
    totalIncome = aggregateFinance.totalIncome,
    totalExpense = aggregateFinance.totalExpense,
    cashAccounts = aggregateFinance.cashAccounts.map {
        CashAccount(
            id = it.id,
            name = it.name,
            accountType = it.accountType,
            openingBalance = it.openingBalance,
            totalIncome = it.totalIncome,
            totalExpense = it.totalExpense,
            currentBalance = it.currentBalance,
            isActive = it.isActive,
        )
    },
)
