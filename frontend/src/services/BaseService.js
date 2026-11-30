import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";
export const AUTH_TOKEN_KEY = "jukebox_jwt_token";

/**
 * Instância HTTP compartilhada (Axios) com injeção automática do Bearer Token JWT.
 */
export const httpClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

httpClient.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

/**
 * BaseService: classe base orientada a objetos para padronizar
 * comunicação HTTP (Axios) de todos os serviços do front-end.
 */
export class BaseService {
  constructor(resourcePath = "", client = httpClient) {
    this.resourcePath = resourcePath.replace(/\/+$/, "");
    this.client = client;
  }

  buildUrl(path = "") {
    if (!path) return this.resourcePath || "/";
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    return `${this.resourcePath}${normalizedPath}`;
  }

  cleanParams(params = {}) {
    return Object.fromEntries(
      Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== "")
    );
  }

  async get(path = "", params = {}, config = {}) {
    const response = await this.client.get(this.buildUrl(path), {
      ...config,
      params: this.cleanParams(params),
    });
    return response.data;
  }

  async post(path = "", data = {}, config = {}) {
    const response = await this.client.post(this.buildUrl(path), data, config);
    return response.data;
  }

  async put(path = "", data = {}, config = {}) {
    const response = await this.client.put(this.buildUrl(path), data, config);
    return response.data;
  }

  async patch(path = "", data = {}, config = {}) {
    const response = await this.client.patch(this.buildUrl(path), data, config);
    return response.data;
  }

  async delete(path = "", config = {}) {
    const response = await this.client.delete(this.buildUrl(path), config);
    return response.data;
  }
}

export default BaseService;
