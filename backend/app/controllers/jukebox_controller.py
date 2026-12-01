"""Rotas HTTP da JukeBox (busca limitada no YouTube Music, estado, votos e gêneros)."""
from fastapi import APIRouter, Depends, Query

from app.adapters import get_music_provider_adapter
from app.repositories import get_musica_repository
from app.schemas.jukebox_schema import (
    BuscaYoutubeResponseDTO,
    JukeboxStateDTO,
    SimularVotosRequestDTO,
    VotoGeneroRequestDTO,
)
from app.security.dependencies import auth_middleware
from app.services.jukebox_service import JukeboxService, get_jukebox_service

router = APIRouter(prefix="/jukebox", tags=["JukeBox"])


def get_service() -> JukeboxService:
    return get_jukebox_service(
        music_adapter=get_music_provider_adapter(),
        musica_repo=get_musica_repository(),
    )


@router.get("/search", response_model=BuscaYoutubeResponseDTO)
def buscar_musicas_youtube(
    q: str = Query(..., min_length=1, description="Termo de busca (música ou artista)"),
    limit: int = Query(5, ge=1, le=8, description="Limite rápido de músicas retornadas"),
    genero: str | None = Query(None, description="Gênero opcional para rotular resultados"),
    svc: JukeboxService = Depends(get_service),
):
    return svc.buscar_disponiveis(query=q, limit=limit, genero=genero)


@router.get("/genero/{genero}/musicas", response_model=BuscaYoutubeResponseDTO)
def listar_musicas_por_genero(
    genero: str,
    limit: int = Query(5, ge=1, le=8, description="Limite rápido de músicas por gênero"),
    svc: JukeboxService = Depends(get_service),
):
    return svc.buscar_por_genero(genero=genero, limit=limit)


@router.get("/state", response_model=JukeboxStateDTO)
def obter_estado_jukebox(
    include_genres: bool = Query(False, description="Inclui os 7 gêneros da Tela 2"),
    svc: JukeboxService = Depends(get_service),
):
    return svc.obter_estado(incluir_generos=include_genres)


@router.post("/tracks/{id_musica}/vote", response_model=JukeboxStateDTO)
def votar_musica(
    id_musica: str,
    _user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    return svc.votar_musica(id_musica)


@router.post("/player/more-tracks/vote", response_model=JukeboxStateDTO)
def votar_mais_musicas_do_genero(
    _user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    return svc.votar_mais_musicas_genero()


@router.post("/player/song-ended", response_model=JukeboxStateDTO)
def musica_atual_terminou(
    _user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    return svc.finalizar_musica_atual()


@router.post("/genres/open", response_model=JukeboxStateDTO)
def abrir_tela_generos(
    _user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    return svc.abrir_selecao_generos()


@router.post("/genres/vote", response_model=JukeboxStateDTO)
def votar_genero(
    payload: VotoGeneroRequestDTO,
    _user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    return svc.votar_genero(payload.genero)


@router.post("/genres/next-page", response_model=JukeboxStateDTO)
def mais_generos(
    _user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    return svc.proxima_pagina_generos()


@router.post("/genres/finalize", response_model=JukeboxStateDTO)
def finalizar_votacao_genero(
    payload: VotoGeneroRequestDTO | None = None,
    _user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    genero = payload.genero if payload else None
    return svc.finalizar_votacao_genero(genero_forcado=genero)


@router.post("/simulate-votes", response_model=JukeboxStateDTO)
def simular_votos(
    payload: SimularVotosRequestDTO,
    _user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    return svc.simular_votos(
        tela=payload.tela,
        quantidade=payload.quantidade,
        alvo=payload.alvo,
    )
