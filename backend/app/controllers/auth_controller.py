"""Rotas HTTP de Autenticação (POST /api/auth/login, /guest e GET /me)."""
from fastapi import APIRouter, Depends, status

from app.repositories.usuario_repository import get_usuario_repository
from app.schemas.auth_schema import LoginRequestDTO, TokenResponseDTO, UserInfoDTO
from app.security.dependencies import auth_middleware
from app.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["Autenticação"])


def get_auth_service() -> AuthService:
    return AuthService(get_usuario_repository())


@router.post("/login", response_model=TokenResponseDTO, status_code=status.HTTP_200_OK)
def login(
    credenciais: LoginRequestDTO,
    svc: AuthService = Depends(get_auth_service),
):
    return svc.autenticar(credenciais)


@router.post("/guest", response_model=TokenResponseDTO, status_code=status.HTTP_201_CREATED)
def guest_session(svc: AuthService = Depends(get_auth_service)):
    return svc.criar_sessao_visitante()


@router.get("/me", response_model=UserInfoDTO)
def me(current_user: dict[str, str] = Depends(auth_middleware)):
    return UserInfoDTO(login=current_user["login"], role=current_user["role"])
