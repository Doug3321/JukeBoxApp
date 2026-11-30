from dataclasses import dataclass


@dataclass
class Usuario:
    """Entidade de domínio para autenticação e autorização (RBAC)."""
    login: str
    password_hash: str
    role: str = "user"  # "admin" ou "user"
