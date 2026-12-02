"""DTOs (contratos JSON) das rotas principais da JukeBox e busca YouTube Music."""
from pydantic import BaseModel, Field


class MusicaJukeboxDTO(BaseModel):
    id_musica: str
    titulo_musica: str
    artistas: list[str]
    nome_album: str
    generos: list[str]
    subgeneros: list[str] = []
    duracao_ms: int
    duracao_segundos: int
    popularidade: int
    nota_classificacao: str = "9.0"
    classificacao: str = "Livre"
    improprio: bool
    video_id: str | None = None
    capa_url: str | None = None
    cor_genero: str = "#00B0FF"
    fonte: str = "youtube_music"


class BuscaYoutubeResponseDTO(BaseModel):
    query: str
    limite_aplicado: int
    total_retornado: int
    fonte: str
    musicas: list[MusicaJukeboxDTO]


class VotoGeneroRequestDTO(BaseModel):
    genero: str = Field(..., min_length=1)


class TelaAtivaRequestDTO(BaseModel):
    tela: str = Field(..., pattern="^(player|genres|result)$")


class SimularVotosRequestDTO(BaseModel):
    tela: str = Field("player", pattern="^(player|genres)$")
    quantidade: int = Field(5, ge=1, le=20)
    alvo: str | None = Field(None, pattern="^(tracks|more_tracks)$")


class MeuVotoDTO(BaseModel):
    tipo: str  # "track" | "more_tracks" | "change_genre" | "genre" | "more_genres"
    valor: str
    label: str


class GeneroCardDTO(BaseModel):
    numero: int
    id: str
    genero: str
    cor: str
    musica: str
    artista: str
    album: str
    video_id: str | None = None
    capa_url: str | None = None
    votos: int = 0


class ResultadoVotacaoDTO(BaseModel):
    genero_escolhido: str
    cor_genero: str
    musica_escolhida: str
    artista: str
    album: str
    votos_vencedor: int
    total_votos: int
    capa_url: str | None = None


class JukeboxStateDTO(BaseModel):
    tela_ativa: str = "player"  # "player" | "genres" | "result"
    usuarios_conectados: int = 10
    celulares_conectados: int = 0
    rodada_player_id: int = 1
    rodada_genero_id: int = 1
    genero_atual: str
    tempo_atual_segundos: int = 0
    musica_atual: MusicaJukeboxDTO | None = None
    proxima_musica_definida: MusicaJukeboxDTO | None = None
    opcoes_musicas: list[MusicaJukeboxDTO] = []
    total_votos_musicas: int = 0
    votos_mais_musicas: int = 0
    votos_mudar_genero: int = 0
    total_votos_rodada_player: int = 0
    total_votos_generos: int = 0
    votos_mais_generos: int = 0
    todos_votaram_genero: bool = False
    evento_rodada: str | None = None  # "novas_musicas" | "campea_definida" | "nova_faixa_iniciada" | "mudar_genero" | "voto_cancelado" | "novos_generos"
    meu_voto_player: MeuVotoDTO | None = None
    meu_voto_genero: MeuVotoDTO | None = None
    generos_exibidos: list[GeneroCardDTO] = []
    resultado_votacao: ResultadoVotacaoDTO | None = None
