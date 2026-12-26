# Pollybase for Flutter mobile

Add a local dependency with `flutter pub add pollybase --path ../path/to/sdk/flutter`. Import package:pollybase/pollybase.dart. Create `Pollybase(Uri.parse('https://app.example.com'), readSessionToken)`. The provider can be synchronous or async. Use get('items'), post('items', body), put('items/42', body) or delete('items/42'). See items.dart. Enable internet access in your Android app. This package uses dart:io for native apps.
