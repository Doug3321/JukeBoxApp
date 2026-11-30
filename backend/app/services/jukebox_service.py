"""Serviço principal da JukeBox.

Integra:
- `MusicProviderAdapter` (YouTube Music com busca limitada e rápida + cache TTL)
- `MusicaRepository` (fallback local/banco relacional caso a API externa falhe)
- Estado da música atual, opções `1..4` (excluindo a música tocando), votação e troca de gênero.
"""
import logging
from app.adapters.music_provider_adapter import MusicProviderAdapter
from app.core.config import settings
from app.entities import Musica
from app.repositories.musica_repository import MusicaRepository
from app.schemas.jukebox_schema import (
    BuscaYoutubeResponseDTO,
    JukeboxStateDTO,
    MusicaJukeboxDTO,
)

logger = logging.getLogger(__name__)

GENEROS_PADRAO = [
    "ROCK",
    "REGGAE",
    "RAP",
    "HIP HOP",
    "METAL",
    "FUNK",
    "CLÁSSICA",
    "MPB",
    "ELETRÔNICA",
    "POP",
    "SERTANEJO",
    "JAZZ",
    "SAMBA",
    "FORRÓ",
]


def _to_dto(musica: Musica) -> MusicaJukeboxDTO:
    return MusicaJukeboxDTO(
        id_musica=musica.id_musica,
        titulo_musica=musica.titulo_musica,
        artistas=musica.artistas,
        nome_album=musica.nome_album,
        generos=musica.generos,
        duracao_ms=musica.duracao_ms,
        duracao_segundos=max(1, musica.duracao_ms // 1000),
        popularidade=musica.popularidade,
        improprio=musica.improprio,
        video_id=musica.video_id,
        capa_url=musica.capa_url,
        fonte=musica.fonte,
    )


class JukeboxService:
    def __init__(
        self,
        music_adapter: MusicProviderAdapter,
        musica_repo: MusicaRepository | None = None,
    ):
        self.music_adapter = music_adapter
        self.musica_repo = musica_repo
        self._genero_atual: str = "ROCK"
        self._musica_atual: Musica | None = None
        self._opcoes_atuais: list[Musica] = []
        self._votos_musicas: dict[str, int] = {}
        self._votos_generos: dict[str, int] = {}
        self._pagina_generos: int = 0

    def buscar_disponiveis(
        self,
        query: str,
        limit: int = 5,
        genero: str | None = None,
    ) -> BuscaYoutubeResponseDTO:
        """Busca músicas na API do YouTube Music com limite rígido para resposta rápida."""
        limite_seguro = max(1, min(limit, settings.YTMUSIC_SEARCH_LIMIT))
        fonte = "youtube_music"

        try:
            musicas = self.music_adapter.buscar_musicas(
                query=query,
                limit=limite_seguro,
                genero=genero,
            )
        except Exception as exc:
            logger.warning("Falha ao consultar YouTube Music (%s); usando fallback local.", exc)
            musicas = self._fallback_repositorio(query=query, genero=genero, limit=limite_seguro)
            fonte = "database_fallback"

        return BuscaYoutubeResponseDTO(
            query=query,
            limite_aplicado=limite_seguro,
            total_retornado=len(musicas),
            fonte=fonte,
            musicas=[_to_dto(m) for m in musicas],
        )

    def buscar_por_genero(self, genero: str, limit: int = 5) -> BuscaYoutubeResponseDTO:
        """Busca até `limit` músicas de um gênero via YouTube Music (com fallback local)."""
        limite_seguro = max(1, min(limit, settings.YTMUSIC_SEARCH_LIMIT))
        fonte = "youtube_music"

        try:
            musicas = self.music_adapter.buscar_por_genero(
                genero=genero,
                limit=limite_seguro,
            )
        except Exception as exc:
            logger.warning("Falha YouTube Music para gênero %s (%s); usando fallback.", genero, exc)
            musicas = self._fallback_repositorio(query="", genero=genero, limit=limite_seguro)
            fonte = "database_fallback"

        return BuscaYoutubeResponseDTO(
            query=genero,
            limite_aplicado=limite_seguro,
            total_retornado=len(musicas),
            fonte=fonte,
            musicas=[_to_dto(m) for m in musicas],
        )

    def _fallback_repositorio(
        self,
        query: str,
        genero: str | None,
        limit: int,
    ) -> list[Musica]:
        if not self.musica_repo:
            return []
        todas = self.musica_repo.listar_todas()
        q = query.strip().lower()
        g = (genero or "").strip().lower()

        filtradas = todas
        if g:
            filtradas = [m for m in filtradas if any(g in mg.lower() for mg in m.generos)]
        if q:
            filtradas = [
                m
                for m in filtradas
                if q in m.titulo_musica.lower()
                or any(q in a.lower() for a in m.artistas)
                or q in m.nome_album.lower()
            ]
        return sorted(filtradas, key=lambda m: m.popularidade, reverse=True)[:limit]

    def _garantir_estado_carregado(self) -> None:
        if self._musica_atual is not None and self._opcoes_atuais:
            return
        self._carregar_genero(self._genero_atual)

    def _carregar_genero(self, genero: str) -> None:
        self._genero_atual = genero.upper()
        # Busca 5 faixas: 1 tocando + 4 opções (sem repetir a música que está tocando)
        resultado = self.buscar_por_genero(self._genero_atual, limit=5)
        musicas = [
            Musica(
                id_musica=m.id_musica,
                titulo_musica=m.titulo_musica,
                duracao_ms=m.duracao_ms,
                popularidade=m.popularidade,
                dancabilidade=0.65,
                improprio=m.improprio,
                id_album=f"alb-{m.id_musica}",
                nome_album=m.nome_album,
                artistas=m.artistas,
                generos=m.generos or [self._genero_atual.lower()],
                video_id=m.video_id,
                capa_url=m.capa_url,
                fonte=m.fonte,
            )
            for m in resultado.musicas
        ]
        if musicas:
            self._musica_atual = musicas[0]
            self._opcoes_atuais = [
                m for m in musicas[1:] if m.id_musica != self._musica_atual.id_musica
            ][:4]
        else:
            self._musica_atual = None
            self._opcoes_atuais = []
        self._votos_musicas = {}

    def obter_estado(self) -> JukeboxStateDTO:
        self._garantir_estado_carregado()
        inicio = (self._pagina_generos * 7) % len(GENEROS_PADRAO)
        generos_pagina = GENEROS_PADRAO[inicio : inicio + 7]

        return JukeboxStateDTO(
            genero_atual=self._genero_atual,
            musica_atual=_to_dto(self._musica_atual) if self._musica_atual else None,
            opcoes_musicas=[_to_dto(m) for m in self._opcoes_atuais],
            total_votos_rodada=sum(self._votos_musicas.values()),
            generos_disponiveis=generos_pagina,
        )

    def votar_musica(self, id_musica: str) -> JukeboxStateDTO:
        self._garantir_estado_carregado()
        ids_validos = {m.id_musica for m in self._opcoes_atuais}
        if id_musica in ids_validos:
            self._votos_musicas[id_musica] = self._votos_musicas.get(id_musica, 0) + 1
        return self.obter_estado()

    def pular_para_mais_votada(self) -> JukeboxStateDTO:
        self._garantir_estado_carregado()
        if not self._opcoes_atuais:
            return self.obter_estado()

        escolhida = max(
            self._opcoes_atuais,
            key=lambda m: self._votos_musicas.get(m.id_musica, 0),
        )
        antiga = self._musica_atual
        self._musica_atual = escolhida
        novas_opcoes = [m for m in self._opcoes_atuais if m.id_musica != escolhida.id_musica]
        if antiga and antiga.id_musica != escolhida.id_musica:
            novas_opcoes.append(antiga)
        self._opcoes_atuais = novas_opcoes[:4]
        self._votos_musicas = {}
        return self.obter_estado()

    def votar_genero(self, genero: str) -> dict:
        chave = genero.strip().upper()
        self._votos_generos[chave] = self._votos_generos.get(chave, 0) + 1
        return {
            "genero": chave,
            "votos": self._votos_generos[chave],
            "total_votos": sum(self._votos_generos.values()),
        }

    def proxima_pagina_generos(self) -> list[str]:
        total_paginas = max(1, (len(GENEROS_PADRAO) + 6) // 7)
        self._pagina_generos = (self._pagina_generos + 1) % total_paginas
        self._votos_generos = {}
        inicio = self._pagina_generos * 7
        return GENEROS_PADRAO[inicio : inicio + 7]

    def aplicar_genero_vencedor(self, genero: str) -> JukeboxStateDTO:
        self._votos_generos = {}
        self._carregar_genero(genero)
        return self.obter_estado()


_jukebox_service_instance: JukeboxService | None = None


def get_jukebox_service(
    music_adapter: MusicProviderAdapter,
    musica_repo: MusicaRepository | None = None,
) -> JukeboxService:
    global _jukebox_service_instance
    if _jukebox_service_instance is None:
        _jukebox_service_instance = JukeboxService(music_adapter, musica_repo)
    return _jukebox_service_instance
