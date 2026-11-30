"""Rotas HTTP da JukeBox (busca limitada no YouTube Music, estado, votos e gêneros)."""
from fastapi import APIRouter, Depends, Query

from app.adapters import get_music_provider_adapter
from app.repositories import get_musica_repository
from app.schemas.jukebox_schema import (
    BuscaYoutubeResponseDTO,
    JukeboxStateDTO,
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
def obter_estado_jukebox(svc: JukeboxService = Depends(get_service)):
    return svc.obter_estado()


@router.post("/tracks/{id_musica}/vote", response_model=JukeboxStateDTO)
def votar_musica(
    id_musica: str,
    _user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    return svc.votar_musica(id_musica)


@router.post("/player/next", response_model=JukeboxStateDTO)
def proxima_musica(
    _user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    return svc.pular_para_mais_votada()


@router.post("/genres/vote")
def votar_genero(
    payload: VotoGeneroRequestDTO,
    _user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    return svc.votar_genero(payload.genero)


@router.post("/genres/next-page")
def mais_generos(
    _user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    return {"generos": svc.proxima_pagina_generos()}


@router.post("/genres/select", response_model=JukeboxStateDTO)
def aplicar_genero(
    payload: VotoGeneroRequestDTO,
    _user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    return svc.aplicar_genero_vencedor(payload.genero)
