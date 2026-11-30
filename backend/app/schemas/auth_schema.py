"""DTOs de Autenticação e Autorização (JWT Bearer)."""
from pydantic import BaseModel, Field


class LoginRequestDTO(BaseModel):
    login: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)


class TokenResponseDTO(BaseModel):
    token: str
    token_type: str = "Bearer"
    login: str
    role: str


class UserInfoDTO(BaseModel):
    login: str
    role: str
