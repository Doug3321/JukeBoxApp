"""Testes do AuthService (login e sessão de visitante)."""
import pytest
from fastapi import HTTPException

from app.entities import Usuario
from app.repositories.usuario_repository import UsuarioRepository
from app.schemas.auth_schema import LoginRequestDTO
from app.security.jwt_handler import decode_access_token
from app.security.password import hash_password
from app.services.auth_service import AuthService


class FakeUsuarioRepository(UsuarioRepository):
    """Evita ler o .env e as senhas reais do projeto: usamos usuários de mentira."""

    def __init__(self):
        self._usuarios = {
            "admin-teste": Usuario("admin-teste", hash_password("senha-certa"), "admin"),
            "comum-teste": Usuario("comum-teste", hash_password("1234"), "user"),
        }

    def buscar_por_login(self, login):
        return self._usuarios.get(login.strip())

    def salvar(self, usuario):
        self._usuarios[usuario.login] = usuario
        return usuario


@pytest.fixture
def auth():
    return AuthService(FakeUsuarioRepository())


def test_login_correto_devolve_token_com_a_role_do_usuario(auth):
    resposta = auth.autenticar(LoginRequestDTO(login="admin-teste", password="senha-certa"))

    assert resposta.role == "admin"
    assert resposta.login == "admin-teste"
    assert decode_access_token(resposta.token) == {"login": "admin-teste", "role": "admin"}


def test_senha_errada_retorna_401(auth):
    with pytest.raises(HTTPException) as erro:
        auth.autenticar(LoginRequestDTO(login="admin-teste", password="errada"))

    assert erro.value.status_code == 401


def test_login_inexistente_retorna_a_mesma_mensagem_da_senha_errada(auth):
    """Segurança: não pode revelar se o login existe (evita enumeração de usuários)."""
    with pytest.raises(HTTPException) as erro_login:
        auth.autenticar(LoginRequestDTO(login="fantasma", password="qualquer"))
    with pytest.raises(HTTPException) as erro_senha:
        auth.autenticar(LoginRequestDTO(login="admin-teste", password="errada"))

    assert erro_login.value.status_code == erro_senha.value.status_code == 401
    assert erro_login.value.detail == erro_senha.value.detail


def test_sessao_de_visitante_tem_role_user_e_token_valido(auth):
    sessao = auth.criar_sessao_visitante()

    assert sessao.role == "user"
    assert sessao.login.startswith("guest-")
    assert decode_access_token(sessao.token) == {"login": sessao.login, "role": "user"}


def test_cada_visitante_recebe_uma_identidade_diferente(auth):
    assert auth.criar_sessao_visitante().login != auth.criar_sessao_visitante().login
