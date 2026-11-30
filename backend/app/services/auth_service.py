"""Serviço de autenticação: login com bcrypt + emissão de JWT (admin e guest)."""
import uuid
from fastapi import HTTPException, status

from app.repositories.usuario_repository import UsuarioRepository
from app.schemas.auth_schema import LoginRequestDTO, TokenResponseDTO
from app.security.jwt_handler import create_access_token
from app.security.password import verify_password


class AuthService:
    def __init__(self, usuario_repo: UsuarioRepository):
        self.usuario_repo = usuario_repo

    def autenticar(self, credenciais: LoginRequestDTO) -> TokenResponseDTO:
        usuario = self.usuario_repo.buscar_por_login(credenciais.login)
        if not usuario or not verify_password(credenciais.password, usuario.password_hash):
            # Mensagem propositalmente genérica para não revelar se o login existe
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Credenciais inválidas.",
            )

        token = create_access_token(sub=usuario.login, role=usuario.role)
        return TokenResponseDTO(
            token=token,
            login=usuario.login,
            role=usuario.role,
        )

    def criar_sessao_visitante(self) -> TokenResponseDTO:
        """Gera um JWT anônimo (`role=user`) para votação pelo celular via QR Code."""
        guest_id = f"guest-{uuid.uuid4().hex[:8]}"
        token = create_access_token(sub=guest_id, role="user")
        return TokenResponseDTO(
            token=token,
            login=guest_id,
            role="user",
        )
