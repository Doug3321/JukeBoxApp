from dataclasses import dataclass, field


@dataclass
class Musica:
    """Entidade de domínio Musica (catálogo relacional + metadados YouTube Music)."""
    id_musica: str
    titulo_musica: str
    duracao_ms: int
    popularidade: int
    dancabilidade: float
    improprio: bool
    id_album: str
    nome_album: str = ""
    artistas: list[str] = field(default_factory=list)
    generos: list[str] = field(default_factory=list)
    video_id: str | None = None
    capa_url: str | None = None
    fonte: str = "database"
