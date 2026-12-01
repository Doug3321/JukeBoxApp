"""Adapter concreto para a API do YouTube Music (ytmusicapi).

Responsabilidade (Padrão Adapter + SRP):
- Consultar o YouTube Music com limite rígido de resultados e cache TTL para agir rápido.
- Traduzir o JSON retornado pelo YouTube Music para a entidade de domínio `Musica`.
"""
from dataclasses import replace
import re
import time
from typing import Any
import unicodedata

from app.adapters.music_provider_adapter import MusicProviderAdapter
from app.core.config import settings
from app.entities import Musica

TERMOS_ALTERNATIVOS = (
    "cover",
    "karaoke",
    "remix",
    "sped up",
    "slowed",
    "live",
    "ao vivo",
    "instrumental",
)


def _normalizar_texto(texto: str) -> str:
    sem_acento = unicodedata.normalize("NFKD", texto or "").encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9\s]", " ", sem_acento.lower()).strip()


def pontuar_candidato_youtube(musica_banco: Musica, candidato: Musica) -> int:
    """Pontua o quão bem um candidato do YouTube Music corresponde à música do banco."""
    score = 0

    titulo_banco = _normalizar_texto(musica_banco.titulo_musica)
    titulo_cand = _normalizar_texto(candidato.titulo_musica)
    if titulo_banco and titulo_cand:
        if titulo_banco == titulo_cand:
            score += 40
        elif titulo_banco in titulo_cand or titulo_cand in titulo_banco:
            score += 30
        else:
            palavras_b = set(titulo_banco.split())
            palavras_c = set(titulo_cand.split())
            if palavras_b and len(palavras_b & palavras_c) / len(palavras_b) >= 0.6:
                score += 20

    artistas_banco = [_normalizar_texto(a) for a in musica_banco.artistas if a]
    artistas_cand = [_normalizar_texto(a) for a in candidato.artistas if a]
    if any(
        ab and ac and (ab == ac or ab in ac or ac in ab)
        for ab in artistas_banco
        for ac in artistas_cand
    ):
        score += 35

    if musica_banco.duracao_ms > 0 and candidato.duracao_ms > 0:
        diff_seg = abs(musica_banco.duracao_ms - candidato.duracao_ms) / 1000.0
        if diff_seg <= 5:
            score += 15
        elif diff_seg <= 15:
            score += 8

    album_banco = _normalizar_texto(musica_banco.nome_album)
    album_cand = _normalizar_texto(candidato.nome_album)
    if album_banco and album_cand and (album_banco == album_cand or album_banco in album_cand):
        score += 10

    for termo in TERMOS_ALTERNATIVOS:
        if termo in titulo_cand and termo not in titulo_banco:
            score -= 20
            break

    return score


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
        variante: int = 0,
    ) -> list[Musica]:
        g = genero.strip()
        consultas = [
            f"top {g} hits",
            f"best {g} classics",
            f"popular {g} songs",
            f"{g} greatest hits",
        ]
        termo = consultas[variante % len(consultas)]
        return self.buscar_musicas(query=termo, limit=limit, genero=g)

    def enriquecer_musica(self, musica: Musica) -> Musica:
        """Resolve `video_id` e `capa_url` no YouTube Music (limit=3 + filtro por pontuação)
        para uma música cadastrada no nosso banco de dados.
        """
        if musica.video_id and musica.capa_url:
            return musica

        artista_principal = musica.artistas[0] if musica.artistas else ""
        termo = f"{musica.titulo_musica} {artista_principal}".strip()
        if not termo:
            return musica

        candidatos = self.buscar_musicas(query=termo, limit=3)
        if not candidatos:
            return musica

        # Escolhe o candidato com maior pontuação frente ao banco (preserva ordem em empate)
        melhor = max(
            candidatos,
            key=lambda cand: pontuar_candidato_youtube(musica, cand),
        )
        return replace(
            musica,
            video_id=melhor.video_id or musica.video_id,
            capa_url=melhor.capa_url or musica.capa_url,
            fonte="database+youtube_music",
        )


_yt_adapter_instance: YouTubeMusicAdapter | None = None


def get_music_provider_adapter() -> MusicProviderAdapter:
    global _yt_adapter_instance
    if _yt_adapter_instance is None:
        _yt_adapter_instance = YouTubeMusicAdapter()
    return _yt_adapter_instance
