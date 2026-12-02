import { AUTH_TOKEN_KEY, BaseService } from "./BaseService";

const AUTH_ROLE_KEY = "jukebox_jwt_role";
const DEVICE_ID_KEY = "jukebox_device_id";

function decodeJwtPayload(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(base64);
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/**
 * AuthService: encapsula autenticação JWT (Bearer Token) para Admin e Visitantes (celulares).
 */
export class AuthService extends BaseService {
  constructor() {
    super("/auth");
    this._guestPromise = null;
  }

  _persistSession(data) {
    if (typeof window !== "undefined" && data?.token) {
      localStorage.setItem(AUTH_TOKEN_KEY, data.token);
      if (data.role) {
        localStorage.setItem(AUTH_ROLE_KEY, data.role);
      }
    }
  }

  isTokenExpired(token = this.getToken()) {
    if (!token) return true;
    const payload = decodeJwtPayload(token);
    if (!payload || typeof payload.exp !== "number") return true;
    // Margem de 30s antes da expiração real para renovar com segurança
    return Date.now() >= (payload.exp - 30) * 1000;
  }

  async login(login, password) {
    const data = await this.post("/login", { login, password });
    this._persistSession(data);
    return data;
  }

  async renewGuestSession() {
    if (this._guestPromise) return this._guestPromise;

    this.logout();
    this._guestPromise = this.post("/guest")
      .then((data) => {
        this._persistSession(data);
        return data;
      })
      .finally(() => {
        this._guestPromise = null;
      });

    return this._guestPromise;
  }

  async ensureGuestSession() {
    const token = this.getToken();
    if (token && !this.isTokenExpired(token)) {
      return { token, role: this.getRole() || "user" };
    }
    return this.renewGuestSession();
  }

  logout() {
    if (typeof window !== "undefined") {
      localStorage.removeItem(AUTH_TOKEN_KEY);
      localStorage.removeItem(AUTH_ROLE_KEY);
    }
  }

  getOrCreateDeviceId() {
    if (typeof window === "undefined") return "server-device";
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  }

  getToken() {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(AUTH_TOKEN_KEY);
  }

  getRole() {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(AUTH_ROLE_KEY);
  }

  isAuthenticated() {
    const token = this.getToken();
    return Boolean(token) && !this.isTokenExpired(token);
  }

  isAdmin() {
    return this.isAuthenticated() && this.getRole() === "admin";
  }
}

export const authService = new AuthService();
export default authService;
