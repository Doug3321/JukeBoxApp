import { AUTH_TOKEN_KEY, BaseService } from "./BaseService";

/**
 * AuthService: encapsula autenticação JWT (Bearer Token) e sessão do administrador.
 */
export class AuthService extends BaseService {
  constructor() {
    super("/auth");
  }

  async login(login, password) {
    const data = await this.post("/login", { login, password });
    if (data?.token && typeof window !== "undefined") {
      localStorage.setItem(AUTH_TOKEN_KEY, data.token);
    }
    return data;
  }

  logout() {
    if (typeof window !== "undefined") {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  }

  getToken() {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(AUTH_TOKEN_KEY);
  }

  isAuthenticated() {
    return Boolean(this.getToken());
  }
}

export const authService = new AuthService();
export default authService;
