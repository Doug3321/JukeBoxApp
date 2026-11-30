"""Interface do padrão Adapter para provedores externos de música (DIP)."""
from abc import ABC, abstractmethod
from app.entities import Musica


class MusicProviderAdapter(ABC):
    """Contrato único esperado pelo domínio, independente do formato JSON externo."""

    @abstractmethod
    def buscar_musicas(
        self,
        query: str,
        limit: int = 8,
        genero: str | None = None,
    ) -> list[Musica]:
        ...

    @abstractmethod
    def buscar_por_genero(
        self,
        genero: str,
        limit: int = 8,
    ) -> list[Musica]:
        ...
