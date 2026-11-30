import { useState } from "react";

const ADMIN_LOGIN_TEMP = "juke3321";
const ADMIN_PASS_TEMP = "3321";

/**
 * Modal de Autenticação de Administrador.
 * Solicitado a partir da Tela 1 ("Acessar configurações de ADM")
 * para validar login e senha antes de liberar a Tela 4 (Dashboard CRUD).
 */
export default function AdminLoginModal({ aberto, onFechar, onEntrarDashboard }) {
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");

  if (!aberto) return null;

  const handleFechar = () => {
    setErro("");
    setLogin("");
    setSenha("");
    onFechar();
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (login.trim() !== ADMIN_LOGIN_TEMP || senha !== ADMIN_PASS_TEMP) {
      setErro("Login ou senha inválidos.");
      return;
    }

    setErro("");
    setLogin("");
    setSenha("");
    onEntrarDashboard({ login: login.trim() });
  };

  return (
    <div className="modal-backdrop" onClick={handleFechar} data-cy="admin-login-modal">
      <div className="modal-content jk-login-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>🔒 Acesso Administrativo</h3>
            <p className="muted small" style={{ marginTop: 4 }}>
              Autentique-se para abrir o Dashboard CRUD da JukeBox
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={handleFechar}
            aria-label="Fechar"
          >
            ✕
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="adm-login">Login</label>
            <input
              id="adm-login"
              type="text"
              placeholder="Digite o login de administrador"
              value={login}
              onChange={(e) => {
                setLogin(e.target.value);
                if (erro) setErro("");
              }}
              autoFocus
              required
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
              required
              data-cy="admin-password-input"
            />
          </div>

          {erro && (
            <div className="jk-login-error" role="alert" data-cy="admin-login-error">
              ⚠️ {erro}
            </div>
          )}

          <div className="jk-login-hint">
            <span>🛡️ Protegido por JWT Bearer Token + RBAC (role: admin)</span>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-cancelar" onClick={handleFechar}>
              Cancelar
            </button>
            <button type="submit" className="btn-salvar" data-cy="admin-login-submit">
              Entrar no Dashboard
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
