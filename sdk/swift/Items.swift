import Foundation
import Pollybase

struct Item: Decodable { let id: String; let name: String? }

func items(appOrigin: URL, sessionToken: String) async throws -> [Item] {
    let client = try PollybaseClient(origin: appOrigin) { sessionToken }
    return try await client.get("items")
}
