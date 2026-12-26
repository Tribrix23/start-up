import com.pollybase.sdk.Pollybase
import org.json.JSONArray

// Run on a background thread.
fun items(appOrigin: String, sessionToken: String): JSONArray =
    Pollybase(appOrigin) { sessionToken }.get("items") as JSONArray
