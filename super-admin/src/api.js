export const TOKEN_KEY = "admin_token";
export const BRAND = import.meta.env.VITE_BRAND || "ScanGow";
export const WHATSAPP = (import.meta.env.VITE_WHATSAPP || "96176765054").replace(/\D/g, "");
export const PRICE = import.meta.env.VITE_PRICE || 60;
export const API_BASE = import.meta.env.VITE_API_BASE || "/api/";
export const API_CONNECTION_EVENT = "api-connection-change";

let apiUnavailable = false;

export function isApiUnavailable() {
  return apiUnavailable;
}

function setApiUnavailable(unavailable) {
  if (apiUnavailable === unavailable) return;
  apiUnavailable = unavailable;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(API_CONNECTION_EVENT));
}

export async function fetchApi(path, options) {
  try {
    const response = await fetch(API_BASE + path, options);
    setApiUnavailable([502, 503, 504].includes(response.status));
    return response;
  } catch (issue) {
    setApiUnavailable(true);
    throw Object.assign(new Error("No connection to server"), { code: "API_UNAVAILABLE", cause: issue });
  }
}

export async function api(path, method = "GET", body) {
  const isForm = body instanceof FormData;
  const headers = { Authorization: "Bearer " + (localStorage.getItem(TOKEN_KEY) || "") };
  if (!isForm) headers["Content-Type"] = "application/json";
  const r = await fetchApi(path, {
    method,
    headers,
    credentials: "same-origin",
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || "Something went wrong"), { status: r.status });
  return d;
}
