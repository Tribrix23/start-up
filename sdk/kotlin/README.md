# Pollybase for Android

Include this directory as a Gradle library module named :pollybase. The parent build should supply the Android library and Kotlin Android plugins (AGP 8.x). Use compile SDK 35 or newer. Add `implementation(project(":pollybase"))` in the app. See Items.kt for a call from a background thread. Construct Pollybase with your HTTPS application origin and a session token provider. Use get(resource, query), post(resource, JSONObject), put(resource, JSONObject) or delete(resource). JSON responses use Android org.json. HTTP errors raise PollybaseException.
