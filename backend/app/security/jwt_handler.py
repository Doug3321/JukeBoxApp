"""Emissão e validação de tokens JWT (HS256) seguindo o padrão Bearer (RFC 6750)."""
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from jwt import InvalidTokenError

from app.core.config import settings

VALID_ROLES = {"user", "admin"}


class TokenValidationError(Exception):
    """Lançada quando o JWT está ausente, malformado, expirado ou com claims inválidas."""


def create_access_token(
    sub: str,
    role: str,
    expires_minutes: int | None = None,
) -> str:
    if role not in VALID_ROLES:
        raise ValueError(f"Role inválida: {role}")

    expire_delta = timedelta(minutes=expires_minutes or settings.JWT_EXPIRE_MINUTES)
    now = datetime.now(timezone.utc)
    claims: dict[str, Any] = {
        "sub": sub,
        "role": role,
        "iat": int(now.timestamp()),
        "exp": int((now + expire_delta).timestamp()),
    }
    return jwt.encode(claims, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, str]:
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
            options={"require": ["exp", "sub", "role"]},
        )
    except InvalidTokenError as exc:
        raise TokenValidationError("Token inválido ou expirado.") from exc

    sub = payload.get("sub")
    role = payload.get("role")
    if not isinstance(sub, str) or not sub.strip() or role not in VALID_ROLES:
        raise TokenValidationError("Claims do token inválidas.")

    return {"login": sub, "role": role}
