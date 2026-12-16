pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\.android.*")
                includeGroupByRegex("com\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "RukuninAndroid"

// Phase 1 — Foundation Modules (Active)
include(":app")
include(":core:common")
include(":core:designsystem")
include(":core:security")
include(":core:network")
include(":domain")
include(":data:authentication")
include(":feature:authentication")
include(":feature:onboarding")

// Phase 2 — Main Rukunin Modules (Active)
include(":data:resident")
include(":data:billing")
include(":data:payment")
include(":data:finance")
include(":data:announcement")
include(":feature:dashboard")
include(":feature:residents")
include(":feature:payment")
include(":feature:finance")
include(":feature:announcements")
include(":feature:profile")

// Phase 3 — Offline-First Core Modules (Active)
include(":core:database")
include(":data:repository")

// Phase 4 — Rukunin Siaga Online Modules (Active)
include(":core:location")
include(":core:notification")
include(":data:siaga")
include(":feature-siaga:dashboard")

// Phase 5 — Rukunin Siaga Offline P2P
include(":core:p2p")
