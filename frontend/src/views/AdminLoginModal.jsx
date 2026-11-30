import { useState } from "react";

/**
 * Modal de Autenticação de Administrador.
 * Solicitado a partir da Tela 1 ("Acessar configurações de ADM")
 * para validar login e senha antes de liberar a Tela 4 (Dashboard CRUD).
 */
export default function AdminLoginModal({ aberto, onFechar, onEntrarDashboard }) {
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");

  if (!aberto) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    // Fase atual: navegação visual para o Dashboard (Tela 4).
    // Na próxima etapa será conectado ao POST /api/auth/login (JWT Bearer).
    onEntrarDashboard({ login });
  };

  return (
    <div className="modal-backdrop" onClick={onFechar} data-cy="admin-login-modal">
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
            onClick={onFechar}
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
              placeholder="Ex: admin"
              value={login}
              onChange={(e) => setLogin(e.target.value)}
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
              onChange={(e) => setSenha(e.target.value)}
              data-cy="admin-password-input"
            />
          </div>

          <div className="jk-login-hint">
            <span>🛡️ Protegido por JWT Bearer Token + RBAC (role: admin)</span>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-cancelar" onClick={onFechar}>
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
