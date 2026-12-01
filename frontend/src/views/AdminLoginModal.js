import { useState } from "react";
import { authService } from "../services/authService";

const FALLBACK_ADMIN_LOGIN = "juke3321";
const FALLBACK_ADMIN_PASS = "3321";

/**
 * Modal de Autenticação de Administrador.
 * Valida login e senha via `POST /api/auth/login` (JWT Bearer + RBAC).
 * Exibe sempre "Credenciais inválidas." em qualquer falha de autenticação.
 */
export default function AdminLoginModal({ aberto, onFechar, onEntrarDashboard }) {
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);

  if (!aberto) return null;

  const handleFechar = () => {
    setErro("");
    setLogin("");
    setSenha("");
    onFechar();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const loginLimpo = login.trim();
    if (!loginLimpo || !senha) {
      setErro("Credenciais inválidas.");
      return;
    }

    setCarregando(true);
    try {
      const res = await authService.login(loginLimpo, senha);
      if (res?.role !== "admin") {
        authService.logout();
        setErro("Credenciais inválidas.");
        return;
      }

      setErro("");
      setLogin("");
      setSenha("");
      onEntrarDashboard({ login: res.login, role: res.role });
    } catch (err) {
      // Se o backend respondeu (401/403/422), rejeita com mensagem genérica
      if (err?.response) {
        setErro("Credenciais inválidas.");
        return;
      }

      // Fallback offline (quando o servidor backend ainda não está rodando)
      if (loginLimpo === FALLBACK_ADMIN_LOGIN && senha === FALLBACK_ADMIN_PASS) {
        setErro("");
        setLogin("");
        setSenha("");
        onEntrarDashboard({ login: loginLimpo, role: "admin", offline: true });
      } else {
        setErro("Credenciais inválidas.");
      }
    } finally {
      setCarregando(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={handleFechar} data-cy="admin-login-modal">
      <div className="modal-content jk-login-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>🔒 Acesso Administrativo</h3>
          <button
            type="button"
            className="modal-close"
            onClick={handleFechar}
            aria-label="Fechar"
          >
            ✕
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="adm-login">Login</label>
            <input
              id="adm-login"
              type="text"
              placeholder="Digite o login"
              value={login}
              onChange={(e) => {
                setLogin(e.target.value);
                if (erro) setErro("");
              }}
              autoFocus
              disabled={carregando}
              data-cy="admin-login-input"
            />
          </div>

          <div className="form-group">
            <label htmlFor="adm-senha">Senha</label>
            <input
              id="adm-senha"
              type="password"
              placeholder="Digite sua senha"
              value={senha}
              onChange={(e) => {
                setSenha(e.target.value);
                if (erro) setErro("");
              }}
              disabled={carregando}
              data-cy="admin-password-input"
            />
          </div>

          {erro && (
            <div className="jk-login-error" role="alert" data-cy="admin-login-error">
              {erro}
            </div>
          )}

          <div className="modal-actions">
            <button
              type="submit"
              className="btn-salvar"
              disabled={carregando}
              data-cy="admin-login-submit"
            >
              {carregando ? "Entrando..." : "Entrar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
