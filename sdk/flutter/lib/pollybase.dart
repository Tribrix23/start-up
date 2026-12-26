import 'dart:async';
import 'dart:convert';
import 'dart:io';

class PollybaseException implements Exception {
  final int status;
  const PollybaseException(this.status);
  @override
  String toString() => 'Application API request failed ($status)';
}

class Pollybase {
  final Uri origin;
  final FutureOr<String> Function() getToken;
  final Duration timeout;
  Pollybase(this.origin, this.getToken, {this.timeout = const Duration(seconds: 22)}) {
    if (origin.scheme != 'https' || origin.host.isEmpty || origin.userInfo.isNotEmpty ||
        !['', '/'].contains(origin.path) || origin.hasQuery || origin.hasFragment) {
      throw ArgumentError('Use an HTTPS application origin');
    }
  }
  Future<dynamic> get(String resource, {Map<String,String>? query}) =>
      _request('GET', resource, query: query);
  Future<dynamic> post(String resource, Map<String,dynamic> body) => _request('POST', resource, body: body);
  Future<dynamic> put(String resource, Map<String,dynamic> body) => _request('PUT', resource, body: body);
  Future<dynamic> delete(String resource) => _request('DELETE', resource);

  Future<dynamic> _request(String method, String resource,
      {Map<String,String>? query, Map<String,dynamic>? body}) async {
    if (!resource.split('/').every((s) => RegExp(r'^[A-Za-z0-9_-]+$').hasMatch(s))) {
      throw ArgumentError('Invalid application resource');
    }
    final token = await getToken();
    if (!RegExp(r'^[!-~]+$').hasMatch(token) || RegExp(r'^pb_(dev|prod|pat)_').hasMatch(token)) {
      throw ArgumentError('Use an application session token');
    }
    final client = HttpClient()..connectionTimeout = timeout;
    try {
      final url = origin.replace(path: '/api/$resource', queryParameters: query);
      final request = await client.openUrl(method, url).timeout(timeout);
      request.followRedirects = false;
      request.headers.set(HttpHeaders.authorizationHeader, 'Bearer $token');
      request.headers.set(HttpHeaders.acceptHeader, 'application/json');
      if (body != null) {
        request.headers.contentType = ContentType.json;
        request.add(utf8.encode(jsonEncode(body)));
      }
      final response = await request.close().timeout(timeout);
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw PollybaseException(response.statusCode);
      }
      if (response.statusCode == 204) return null;
      return jsonDecode(await utf8.decoder.bind(response).join().timeout(timeout));
    } finally {
      client.close(force: true);
    }
  }
}
