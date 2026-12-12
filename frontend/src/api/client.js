import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  withCredentials: true,
});

// The API sleeps on Render's free tier after 15 idle minutes, and the first
// request after that can take 30-60 seconds. Any request still running after
// SLOW_MS marks the API as "waking"; the notice in StoreShell shows until every
// slow request has finished, so visitors know the site isn't broken.
const SLOW_MS = 3000;
let slowCount = 0;
const slowListeners = new Set();
const notify = () => slowListeners.forEach((fn) => fn(slowCount > 0));

export function onSlowChange(fn) {
  slowListeners.add(fn);
  fn(slowCount > 0);
  return () => slowListeners.delete(fn);
}

api.interceptors.request.use((config) => {
  config.slowTimer = setTimeout(() => {
    config.wasSlow = true;
    slowCount++;
    notify();
  }, SLOW_MS);
  return config;
});

function settle(config) {
  if (!config) return;
  clearTimeout(config.slowTimer);
  if (config.wasSlow) {
    config.wasSlow = false;
    slowCount--;
    notify();
  }
}

api.interceptors.response.use(
  (res) => {
    settle(res.config);
    return res;
  },
  (err) => {
    settle(err.config);
    return Promise.reject(err);
  }
);

// The API's error message, or a fallback when the request never got one
// (network down, server asleep).
export function errorMessage(err, fallback = "Something went wrong") {
  return err?.response?.data?.error || fallback;
}

// Fetch a file through the API (so the auth cookie is sent) and hand it to
// the browser as a download, using the filename the server suggests.
export async function downloadFile(url) {
  const res = await api.get(url, { responseType: "blob" });
  const disposition = res.headers["content-disposition"] || "";
  const name = /filename="?([^"]+)"?/.exec(disposition)?.[1] || "download";
  const href = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
  URL.revokeObjectURL(href);
}

export default api;
