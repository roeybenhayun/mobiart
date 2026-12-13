import com.android.build.api.variant.ApplicationAndroidComponentsExtension

plugins {
    id("com.android.application")
}

android {
    namespace = "dev.mobiart.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "dev.mobiart.app"
        minSdk = 28
        targetSdk = 35
        versionCode = 1
        versionName = "0.1"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    packaging {
        resources {
            excludes += setOf("META-INF/INDEX.LIST", "META-INF/*.kotlin_module", "META-INF/io.netty.versions.properties", "META-INF/DEPENDENCIES")
        }
    }
}

kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}

dependencies {
    implementation(project(":brain-server"))
}

/** The web art (../web) is bundled into the APK under assets/web; the brain phone serves it. */
abstract class BundleWeb : DefaultTask() {
    @get:InputDirectory abstract val webDir: DirectoryProperty
    @get:InputFile @get:Optional abstract val defaultSettings: RegularFileProperty
    @get:OutputDirectory abstract val outputDir: DirectoryProperty

    @TaskAction
    fun run() {
        val out = outputDir.get().asFile
        out.deleteRecursively()
        webDir.get().asFile.copyRecursively(out.resolve("web"))
        defaultSettings.orNull?.asFile?.takeIf { it.exists() }?.copyTo(out.resolve("settings-default.json"))
    }
}

val bundleWeb = tasks.register<BundleWeb>("bundleWeb") {
    webDir.set(rootProject.layout.projectDirectory.dir("web"))
    // The brain's first-run settings (city, rules…) come from data/settings.json when present.
    rootProject.file("data/settings.json").takeIf { it.exists() }?.let { defaultSettings.set(it) }
}

extensions.getByType<ApplicationAndroidComponentsExtension>().onVariants { variant ->
    variant.sources.assets?.addGeneratedSourceDirectory(bundleWeb, BundleWeb::outputDir)
}
