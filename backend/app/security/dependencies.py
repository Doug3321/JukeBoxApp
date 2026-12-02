"""Middlewares / dependências FastAPI de Autenticação (401) e Autorização RBAC (403)."""
from fastapi import Depends, Header, HTTPException, status

from app.security.jwt_handler import TokenValidationError, decode_access_token


def auth_middleware(authorization: str | None = Header(default=None)) -> dict[str, str]:
    """Valida o cabeçalho `Authorization: Bearer <JWT>`. Retorna 401 se inválido."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token ausente ou inválido.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = authorization.removeprefix("Bearer ").strip()
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token ausente ou inválido.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        return decode_access_token(token)
    except TokenValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def optional_auth_middleware(
    authorization: str | None = Header(default=None),
) -> dict[str, str] | None:
    """Lê o usuário autenticado se o header Bearer estiver presente; retorna None caso contrário."""
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.removeprefix("Bearer ").strip()
    if not token:
        return None
    try:
        return decode_access_token(token)
    except TokenValidationError:
        return None


def admin_middleware(
    current_user: dict[str, str] = Depends(auth_middleware),
) -> dict[str, str]:
    """Exige `role == 'admin'`. Retorna 403 Forbidden para usuários comuns."""
    if current_user.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso administrativo necessário.",
        )
    return current_user
