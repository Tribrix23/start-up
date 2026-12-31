import s from "./api-endpoint.module.css";

type Route =
  | { method: "GET"; path: "/" | "/v1/databases" | "/v1/tables" | "/v1/collections" }
  | {
      method: "POST";
      path:
        "/" | "/v1/query" | "/v1/insert" | `/v1/table/${"select" | "describe" | "explain" | "update" | "delete"}`;
    };

export function Endpoint({ method, path }: Route) {
  const write = ["/v1/insert", "/v1/table/update", "/v1/table/delete"].includes(path);
  return (
    <p className={s.route}>
      <span className={method === "GET" ? s.get : s.post}>{method}</span> <span>{path}</span>{" "}
      <span className={s.scope}>{method === "POST" && path === "/" ? "Scope depends on operation" : write ? "gateway:write" : "gateway:read"}</span>
    </p>
  );
}
