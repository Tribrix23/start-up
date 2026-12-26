import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public enum PollybaseError: Error {
    case invalidOrigin, invalidResource, invalidSession, http(Int)
}

private final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

public final class PollybaseClient {
    private let origin: URL
    private let token: () async throws -> String
    private let session: URLSession

    public init(origin: URL, token: @escaping () async throws -> String) throws {
        guard origin.scheme == "https", origin.host?.isEmpty == false,
              origin.user == nil, origin.password == nil, ["","/"].contains(origin.path),
              origin.query == nil, origin.fragment == nil else { throw PollybaseError.invalidOrigin }
        self.origin = origin
        self.token = token
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.timeoutIntervalForRequest = 22
        config.timeoutIntervalForResource = 22
        session = URLSession(configuration: config, delegate: NoRedirect(), delegateQueue: nil)
    }

    deinit { session.invalidateAndCancel() }

    public func get<T: Decodable>(_ resource: String, query: [String:String] = [:]) async throws -> T {
        let data = try await request("GET", resource, query: query)
        return try JSONDecoder().decode(T.self, from: data)
    }

    @discardableResult
    public func post<T: Encodable>(_ resource: String, body: T) async throws -> Data {
        try await request("POST", resource, body: JSONEncoder().encode(body))
    }

    @discardableResult
    public func put<T: Encodable>(_ resource: String, body: T) async throws -> Data {
        try await request("PUT", resource, body: JSONEncoder().encode(body))
    }

    @discardableResult
    public func delete(_ resource: String) async throws -> Data {
        try await request("DELETE", resource)
    }

    private func request(_ method: String, _ resource: String,
                         query: [String:String] = [:], body: Data? = nil) async throws -> Data {
        guard resource.components(separatedBy: "/").allSatisfy({
            !$0.isEmpty && $0.range(of: "[^a-zA-Z0-9_-]", options: .regularExpression) == nil
        }), var parts = URLComponents(url: origin, resolvingAgainstBaseURL: false)
        else { throw PollybaseError.invalidResource }
        parts.path = "/api/" + resource
        if !query.isEmpty {
            parts.queryItems = query.map { URLQueryItem(name: $0.key, value: $0.value) }
            parts.percentEncodedQuery = parts.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")
        }
        guard let url = parts.url else { throw PollybaseError.invalidResource }
        let bearer = try await token()
        guard !bearer.isEmpty, bearer.utf8.allSatisfy({ (33...126).contains($0) }),
              !["pb_prod_", "pb_dev_", "pb_pat_"].contains(where: { bearer.hasPrefix($0) })
        else { throw PollybaseError.invalidSession }
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData)
        req.httpMethod = method
        req.httpBody = body
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        if body != nil { req.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        req.setValue("Bearer " + bearer, forHTTPHeaderField: "Authorization")
        let (data, response) = try await session.data(for: req)
        guard let http = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        guard (200...299).contains(http.statusCode) else { throw PollybaseError.http(http.statusCode) }
        return data
    }
}
