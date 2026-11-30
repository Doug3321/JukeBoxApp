"""Repositório de usuários com interface abstrata (DIP) e implementação inicial."""
from abc import ABC, abstractmethod

from app.core.config import settings
from app.entities import Usuario
from app.security.password import hash_password


class UsuarioRepository(ABC):
    @abstractmethod
    def buscar_por_login(self, login: str) -> Usuario | None:
        ...

    @abstractmethod
    def salvar(self, usuario: Usuario) -> Usuario:
        ...


class InMemoryUsuarioRepository(UsuarioRepository):
    """Mantém usuários com senha protegida por hash bcrypt."""

    def __init__(self):
        self._usuarios: dict[str, Usuario] = {
            settings.ADMIN_LOGIN: Usuario(
                login=settings.ADMIN_LOGIN,
                password_hash=hash_password(settings.ADMIN_PASSWORD),
                role="admin",
            ),
            "usuario": Usuario(
                login="usuario",
                password_hash=hash_password("1234"),
                role="user",
            ),
        }

    def buscar_por_login(self, login: str) -> Usuario | None:
        return self._usuarios.get(login.strip())

    def salvar(self, usuario: Usuario) -> Usuario:
        self._usuarios[usuario.login] = usuario
        return usuario


_usuario_repo_instance: InMemoryUsuarioRepository | None = None


def get_usuario_repository() -> UsuarioRepository:
    global _usuario_repo_instance
    if _usuario_repo_instance is None:
        _usuario_repo_instance = InMemoryUsuarioRepository()
    return _usuario_repo_instance
