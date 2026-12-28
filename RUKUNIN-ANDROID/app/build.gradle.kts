plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.ksp)
    alias(libs.plugins.hilt)
}

android {
    namespace = "id.rukunin.android"
    compileSdk = 35

    defaultConfig {
        applicationId = "id.rukunin.android"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0-phase1"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    flavorDimensions += "environment"
    productFlavors {
        create("dev") {
            dimension = "environment"
            applicationIdSuffix = ".dev"
            versionNameSuffix = "-dev"
            buildConfigField("String", "API_BASE_URL", "\"https://ruangrt.walworks.my.id/api/v1/\"")
            buildConfigField("String", "WS_BASE_URL", "\"wss://ruangrt.walworks.my.id/api/v1/siaga/ws\"")
            buildConfigField("Boolean", "ALLOW_DEMO_LOGIN", "true")
        }
        create("staging") {
            dimension = "environment"
            applicationIdSuffix = ".staging"
            versionNameSuffix = "-staging"
            buildConfigField("String", "API_BASE_URL", "\"https://staging-api.rukunin.id/api/v1/\"")
            buildConfigField("String", "WS_BASE_URL", "\"wss://staging-api.rukunin.id/api/v1/siaga/ws\"")
            buildConfigField("Boolean", "ALLOW_DEMO_LOGIN", "true")
        }
        create("prod") {
            dimension = "environment"
            buildConfigField("String", "API_BASE_URL", "\"https://api.rukunin.id/api/v1/\"")
            buildConfigField("String", "WS_BASE_URL", "\"wss://api.rukunin.id/api/v1/siaga/ws\"")
            buildConfigField("Boolean", "ALLOW_DEMO_LOGIN", "false")
        }
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation(project(":core:common"))
    implementation(project(":core:designsystem"))
    implementation(project(":core:security"))
    implementation(project(":core:database"))
    implementation(project(":core:network"))
    implementation(project(":core:location"))
    implementation(project(":core:notification"))
    implementation(project(":core:p2p"))
    implementation(project(":domain"))
    implementation(project(":data:authentication"))
    implementation(project(":data:resident"))
    implementation(project(":data:billing"))
    implementation(project(":data:payment"))
    implementation(project(":data:finance"))
    implementation(project(":data:announcement"))
    implementation(project(":data:siaga"))
    implementation(project(":data:repository"))
    implementation(project(":feature:authentication"))
    implementation(project(":feature:onboarding"))
    implementation(project(":feature:dashboard"))
    implementation(project(":feature:residents"))
    implementation(project(":feature:payment"))
    implementation(project(":feature:finance"))
    implementation(project(":feature:announcements"))
    implementation(project(":feature:profile"))
    implementation(project(":feature-siaga:dashboard"))

    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.work.runtime.ktx)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.hilt.android)
    implementation(libs.hilt.navigation.compose)
    implementation(libs.hilt.work)
    ksp(libs.hilt.compiler)
    ksp(libs.hilt.androidx.compiler)

    testImplementation(libs.junit)
}
