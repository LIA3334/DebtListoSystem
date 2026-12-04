import axios from "axios";
// Production is served by Express on the same origin. Vite dev remains local.
const api = axios.create({
  baseURL: import.meta.env.PROD ? "/api" : (import.meta.env.VITE_API_URL || "http://localhost:5000/api"),
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});
export default api;
