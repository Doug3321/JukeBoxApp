"""DTOs (contratos JSON) das rotas principais da JukeBox e busca YouTube Music."""
from pydantic import BaseModel, Field


class MusicaJukeboxDTO(BaseModel):
    id_musica: str
    titulo_musica: str
    artistas: list[str]
    nome_album: str
    generos: list[str]
    duracao_ms: int
    duracao_segundos: int
    popularidade: int
    improprio: bool
    video_id: str | None = None
    capa_url: str | None = None
    fonte: str = "youtube_music"


class BuscaYoutubeResponseDTO(BaseModel):
    query: str
    limite_aplicado: int
    total_retornado: int
    fonte: str
    musicas: list[MusicaJukeboxDTO]


class VotoGeneroRequestDTO(BaseModel):
    genero: str = Field(..., min_length=1)


class GeneroOpcaoDTO(BaseModel):
    numero: int
    genero: str
    musica: MusicaJukeboxDTO
    votos: int = 0


class JukeboxStateDTO(BaseModel):
    genero_atual: str
    musica_atual: MusicaJukeboxDTO | None = None
    opcoes_musicas: list[MusicaJukeboxDTO] = []
    total_votos_rodada: int = 0
    generos_disponiveis: list[str] = []
