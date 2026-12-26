import 'package:pollybase/pollybase.dart';

Future<List<dynamic>> items(Uri appOrigin, String sessionToken) async {
  final client = Pollybase(appOrigin, () => sessionToken);
  return (await client.get('items')) as List<dynamic>;
}
