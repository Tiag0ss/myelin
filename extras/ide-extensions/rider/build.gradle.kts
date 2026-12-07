plugins {
    id("java")
    id("org.jetbrains.kotlin.jvm") version "1.9.24"
    id("org.jetbrains.intellij") version "1.17.4"
}

group = "com.projectmanagement"
version = providers.gradleProperty("pluginVersion").get()

repositories {
    mavenCentral()
}

dependencies {
    implementation("com.google.code.gson:gson:2.11.0")
}

java {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
}

kotlin {
    // Prefer a local JDK 21+ for the Gradle JVM; emit Java 17 bytecode for the IDE.
    jvmToolchain(21)
}

tasks.withType<org.jetbrains.kotlin.gradle.tasks.KotlinCompile>().configureEach {
    kotlinOptions.jvmTarget = "17"
}

intellij {
    version.set(providers.gradleProperty("platformVersion"))
    type.set("RD")
    plugins.set(listOf())
}

tasks {
    patchPluginXml {
        sinceBuild.set("241")
        // Rider 2026.3 is RD-263.*; keep a little headroom past current EAP/stable.
        untilBuild.set("269.*")
        // Keep description/change-notes from src/main/resources/META-INF/plugin.xml
        // (patchPluginXml merges version + idea-version; do not blank the overview fields).
    }

    buildSearchableOptions {
        enabled = false
    }
}
