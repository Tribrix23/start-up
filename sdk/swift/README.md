# Pollybase for iOS

In Xcode add this folder as a local Swift package and link Pollybase. Requires iOS 15+. Import Pollybase. Create `let client = try PollybaseClient(origin: appURL) { try await readSessionToken() }`. Use `let rows: [Item] = try await client.get("items")` with your own Decodable model. post and put accept an Encodable body, delete takes a resource path. Writes return Data. See Items.swift. Use an HTTPS origin and a short-lived application session token.
