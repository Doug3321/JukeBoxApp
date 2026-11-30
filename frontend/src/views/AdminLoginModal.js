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
      setErro("Credenciais inválidas.");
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
              data-cy="admin-password-input"
            />
          </div>

          {erro && (
            <div className="jk-login-error" role="alert" data-cy="admin-login-error">
              {erro}
            </div>
          )}

          <div className="modal-actions">
            <button type="submit" className="btn-salvar" data-cy="admin-login-submit">
              Entrar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
