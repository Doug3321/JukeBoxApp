"""Testes de segurança: hash de senha, JWT e os middlewares 401/403.

Estes são os testes mais simples do projeto: funções "puras" (entra um valor,
sai outro), sem estado. Ótimo ponto de partida para aprender.
"""
import time

import jwt as pyjwt
import pytest
from fastapi import HTTPException

from app.core.config import settings
from app.security.dependencies import admin_middleware, auth_middleware
from app.security.jwt_handler import (
    TokenValidationError,
    create_access_token,
    decode_access_token,
)
from app.security.password import hash_password, verify_password


def _token_com(claims: dict, segredo: str | None = None) -> str:
    """Helper: monta um JWT "na mão" para simular tokens malformados/adulterados."""
    return pyjwt.encode(
        claims,
        segredo or settings.JWT_SECRET,
        algorithm=settings.JWT_ALGORITHM,
    )


# ------------------------------- senhas ----------------------------------- #
def test_hash_nao_guarda_a_senha_em_texto_puro():
    hash_ = hash_password("minha-senha")

    assert hash_ != "minha-senha"
    assert hash_.startswith("$2")  # prefixo dos hashes bcrypt


def test_verify_password_aceita_a_senha_correta():
    hash_ = hash_password("minha-senha")

    assert verify_password("minha-senha", hash_) is True


def test_verify_password_rejeita_senha_errada():
    hash_ = hash_password("minha-senha")

    assert verify_password("outra-senha", hash_) is False


def test_mesma_senha_gera_hashes_diferentes_por_causa_do_salt():
    assert hash_password("igual") != hash_password("igual")


def test_verify_password_com_hash_invalido_retorna_false_em_vez_de_quebrar():
    assert verify_password("qualquer", "isto-nao-e-um-hash-bcrypt") is False


def test_senha_com_acentos_funciona():
    hash_ = hash_password("senha-ção-ñ")

    assert verify_password("senha-ção-ñ", hash_) is True


# --------------------------------- JWT ------------------------------------ #
@pytest.mark.parametrize("role", ["user", "admin"])
def test_token_criado_pode_ser_decodificado(role):
    token = create_access_token(sub="alice", role=role)

    assert decode_access_token(token) == {"login": "alice", "role": role}


def test_create_access_token_recusa_role_inexistente():
    with pytest.raises(ValueError, match="Role inválida"):
        create_access_token(sub="alice", role="superusuario")


def test_token_expirado_e_rejeitado():
    token = create_access_token(sub="alice", role="user", expires_minutes=-1)

    with pytest.raises(TokenValidationError):
        decode_access_token(token)


def test_token_assinado_com_outro_segredo_e_rejeitado():
    token = _token_com(
        {"sub": "x", "role": "admin", "exp": int(time.time()) + 600},
        segredo="um-segredo-diferente-com-mais-de-32-bytes!!",
    )

    with pytest.raises(TokenValidationError):
        decode_access_token(token)


def test_token_adulterado_e_rejeitado():
    token = create_access_token(sub="alice", role="user")
    adulterado = token[:-3] + ("AAA" if not token.endswith("AAA") else "BBB")

    with pytest.raises(TokenValidationError):
        decode_access_token(adulterado)


def test_texto_qualquer_nao_e_um_token():
    with pytest.raises(TokenValidationError):
        decode_access_token("isto-nao-e-um-jwt")


@pytest.mark.parametrize(
    "claims",
    [
        {"sub": "x", "exp": int(time.time()) + 600},  # sem role
        {"role": "user", "exp": int(time.time()) + 600},  # sem sub
        {"sub": "x", "role": "user"},  # sem exp
        {"sub": "x", "role": "superusuario", "exp": int(time.time()) + 600},
        {"sub": "   ", "role": "user", "exp": int(time.time()) + 600},
    ],
    ids=["sem-role", "sem-sub", "sem-exp", "role-invalida", "sub-em-branco"],
)
def test_token_com_claims_ausentes_ou_invalidas_e_rejeitado(claims):
    with pytest.raises(TokenValidationError):
        decode_access_token(_token_com(claims))


# ------------------- middlewares: 401 (autenticação) e 403 ----------------- #
def test_auth_middleware_sem_header_retorna_401():
    with pytest.raises(HTTPException) as erro:
        auth_middleware(authorization=None)

    assert erro.value.status_code == 401


@pytest.mark.parametrize("header", ["", "Bearer ", "Basic abc123", "abc123"])
def test_auth_middleware_com_header_fora_do_padrao_retorna_401(header):
    with pytest.raises(HTTPException) as erro:
        auth_middleware(authorization=header)

    assert erro.value.status_code == 401


def test_auth_middleware_com_token_invalido_retorna_401():
    with pytest.raises(HTTPException) as erro:
        auth_middleware(authorization="Bearer token-falso")

    assert erro.value.status_code == 401


def test_auth_middleware_com_token_valido_devolve_o_usuario():
    token = create_access_token(sub="alice", role="user")

    usuario = auth_middleware(authorization=f"Bearer {token}")

    assert usuario == {"login": "alice", "role": "user"}


def test_admin_middleware_deixa_o_admin_passar():
    admin = {"login": "root", "role": "admin"}

    assert admin_middleware(current_user=admin) == admin


def test_admin_middleware_bloqueia_usuario_comum_com_403():
    with pytest.raises(HTTPException) as erro:
        admin_middleware(current_user={"login": "alice", "role": "user"})

    assert erro.value.status_code == 403
