package id.rukunin.android.data.resident.di

import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import id.rukunin.android.data.resident.CommunityRepositoryImpl
import id.rukunin.android.data.resident.ResidentRepositoryImpl
import id.rukunin.android.domain.repository.CommunityRepository
import id.rukunin.android.domain.repository.ResidentRepository
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
abstract class ResidentDataModule {
    @Binds
    @Singleton
    abstract fun bindResidentRepository(impl: ResidentRepositoryImpl): ResidentRepository

    @Binds
    @Singleton
    abstract fun bindCommunityRepository(impl: CommunityRepositoryImpl): CommunityRepository
}
