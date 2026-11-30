"""Adapter concreto para a API do YouTube Music (ytmusicapi).

Responsabilidade (Padrão Adapter + SRP):
- Consultar o YouTube Music com limite rígido de resultados e cache TTL para agir rápido.
- Traduzir o JSON retornado pelo YouTube Music para a entidade de domínio `Musica`.
"""
import time
from typing import Any

from app.adapters.music_provider_adapter import MusicProviderAdapter
from app.core.config import settings
from app.entities import Musica


def _parse_duration_ms(item: dict[str, Any]) -> int:
    """Converte `duration_seconds` ou string `MM:SS` do YouTube Music em milissegundos."""
    duration_seconds = item.get("duration_seconds")
    if isinstance(duration_seconds, (int, float)) and duration_seconds > 0:
        return int(duration_seconds * 1000)

    duration_str = item.get("duration")
    if isinstance(duration_str, str) and ":" in duration_str:
        parts = [p.strip() for p in duration_str.split(":")]
        if all(p.isdigit() for p in parts):
            total_sec = 0
            for part in parts:
                total_sec = total_sec * 60 + int(part)
            return total_sec * 1000

    return 210_000  # fallback 3m30s


def _pick_best_thumbnail(thumbnails: list[dict[str, Any]] | None) -> str | None:
    """Escolhe a capa de maior resolução disponível no JSON do YouTube Music."""
    if not thumbnails:
        return None
    valid = [t for t in thumbnails if isinstance(t, dict) and t.get("url")]
    if not valid:
        return None
    best = max(valid, key=lambda t: int(t.get("width") or 0))
    return str(best["url"])


class YouTubeMusicAdapter(MusicProviderAdapter):
    """Adapta o cliente `ytmusicapi` para o contrato `MusicProviderAdapter`."""

    def __init__(
        self,
        client: Any | None = None,
        max_limit: int | None = None,
        cache_ttl_seconds: int | None = None,
    ):
        self._client = client
        self.max_limit = max_limit or settings.YTMUSIC_SEARCH_LIMIT
        self.cache_ttl_seconds = (
            cache_ttl_seconds
            if cache_ttl_seconds is not None
            else settings.YTMUSIC_CACHE_TTL_SECONDS
        )
        self._cache: dict[tuple[str, int, str], tuple[float, list[Musica]]] = {}

    def _get_client(self) -> Any:
        if self._client is None:
            from ytmusicapi import YTMusic

            self._client = YTMusic()
        return self._client

    def limpar_cache(self) -> None:
        self._cache.clear()

    def adaptar_item(
        self,
        raw_item: dict[str, Any],
        genero_padrao: str | None = None,
    ) -> Musica | None:
        """Transforma um objeto JSON cru do YouTube Music na entidade `Musica`."""
        video_id = raw_item.get("videoId")
        titulo = (raw_item.get("title") or "").strip()
        if not video_id or not titulo:
            return None

        raw_artists = raw_item.get("artists") or []
        artistas = [
            str(a.get("name")).strip()
            for a in raw_artists
            if isinstance(a, dict) and a.get("name")
        ]
        if not artistas:
            artistas = ["Artista Desconhecido"]

        raw_album = raw_item.get("album")
        if isinstance(raw_album, dict):
            nome_album = str(raw_album.get("name") or "Single").strip()
            id_album = str(raw_album.get("id") or f"yt-album-{video_id}")
        else:
            nome_album = "Single"
            id_album = f"yt-album-{video_id}"

        generos = [genero_padrao.lower()] if genero_padrao else []

        return Musica(
            id_musica=f"yt-{video_id}",
            titulo_musica=titulo,
            duracao_ms=_parse_duration_ms(raw_item),
            popularidade=80,
            dancabilidade=0.65,
            improprio=bool(raw_item.get("isExplicit", False)),
            id_album=id_album,
            nome_album=nome_album,
            artistas=artistas,
            generos=generos,
            video_id=str(video_id),
            capa_url=_pick_best_thumbnail(raw_item.get("thumbnails")),
            fonte="youtube_music",
        )

    def buscar_musicas(
        self,
        query: str,
        limit: int = 8,
        genero: str | None = None,
    ) -> list[Musica]:
        termo = query.strip()
        if not termo:
            return []

        limite_seguro = max(1, min(limit, self.max_limit))
        cache_key = (termo.lower(), limite_seguro, (genero or "").lower())

        agora = time.monotonic()
        cached = self._cache.get(cache_key)
        if cached and (agora - cached[0]) < self.cache_ttl_seconds:
            return list(cached[1])

        client = self._get_client()
        resultados_crus = client.search(
            termo,
            filter="songs",
            limit=limite_seguro,
        )

        musicas: list[Musica] = []
        vistos: set[str] = set()
        for raw_item in resultados_crus or []:
            musica = self.adaptar_item(raw_item, genero_padrao=genero)
            if musica and musica.id_musica not in vistos:
                vistos.add(musica.id_musica)
                musicas.append(musica)
            if len(musicas) >= limite_seguro:
                break

        self._cache[cache_key] = (agora, musicas)
        return list(musicas)

    def buscar_por_genero(
        self,
        genero: str,
        limit: int = 8,
    ) -> list[Musica]:
        termo = f"top {genero.strip()} hits"
        return self.buscar_musicas(query=termo, limit=limit, genero=genero.strip())


_yt_adapter_instance: YouTubeMusicAdapter | None = None


def get_music_provider_adapter() -> MusicProviderAdapter:
    global _yt_adapter_instance
    if _yt_adapter_instance is None:
        _yt_adapter_instance = YouTubeMusicAdapter()
    return _yt_adapter_instance
