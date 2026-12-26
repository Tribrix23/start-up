plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.pollybase.sdk"
    compileSdk = 35
    defaultConfig { minSdk = 23 }
}
