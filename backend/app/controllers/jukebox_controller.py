"""Rotas HTTP e WebSocket da JukeBox (estado, votos, cancelamento de voto e Observer em tempo real)."""
import asyncio
from uuid import uuid4

from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect

from app.adapters import get_music_provider_adapter
from app.observers import WebSocketClientObserver, get_jukebox_event_hub
from app.repositories import get_musica_repository
from app.schemas.jukebox_schema import (
    BuscaYoutubeResponseDTO,
    JukeboxStateDTO,
    SimularVotosRequestDTO,
    TelaAtivaRequestDTO,
    VotoGeneroRequestDTO,
)
from app.security.dependencies import (
    admin_middleware,
    auth_middleware,
    optional_auth_middleware,
)
from app.services.jukebox_service import JukeboxService, get_jukebox_service

router = APIRouter(prefix="/jukebox", tags=["JukeBox"])


def get_service() -> JukeboxService:
    return get_jukebox_service(
        music_adapter=get_music_provider_adapter(),
        musica_repo=get_musica_repository(),
    )


def _notificar_observers(svc: JukeboxService, evento: str | None = None) -> None:
    """Dispara broadcast via Subject Observer para todas as TVs e celulares conectados."""
    hub = get_jukebox_event_hub()
    if hub.total_conectados() == 0:
        return
    estado_publico = svc.obter_estado(incluir_generos=True, user_id=None)
    payload = {
        "tipo": "state_update",
        "evento": evento,
        "state": estado_publico.model_dump(),
    }
    hub.disparar_broadcast(payload)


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
    user: dict | None = Depends(optional_auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    user_id = user.get("login") if user else None
    return svc.obter_estado(incluir_generos=include_genres, user_id=user_id)


@router.post("/screen", response_model=JukeboxStateDTO)
def atualizar_tela_ativa(
    payload: TelaAtivaRequestDTO,
    user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    estado = svc.definir_tela_ativa(payload.tela, user_id=user["login"])
    _notificar_observers(svc, evento="screen_changed")
    return estado


@router.post("/tracks/{id_musica}/vote", response_model=JukeboxStateDTO)
def votar_musica(
    id_musica: str,
    user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    is_admin = user.get("role") == "admin"
    estado = svc.votar_musica(id_musica, user_id=user["login"], is_admin=is_admin)
    _notificar_observers(svc, evento=estado.evento_rodada or "vote")
    return estado


@router.post("/player/more-tracks/vote", response_model=JukeboxStateDTO)
def votar_mais_musicas_do_genero(
    user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    is_admin = user.get("role") == "admin"
    estado = svc.votar_mais_musicas_genero(user_id=user["login"], is_admin=is_admin)
    _notificar_observers(svc, evento=estado.evento_rodada or "vote")
    return estado


@router.post("/player/change-genre/vote", response_model=JukeboxStateDTO)
def votar_mudar_genero(
    user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    is_admin = user.get("role") == "admin"
    estado = svc.votar_mudar_genero(user_id=user["login"], is_admin=is_admin)
    _notificar_observers(svc, evento=estado.evento_rodada or "vote")
    return estado


@router.delete("/player/vote", response_model=JukeboxStateDTO)
def cancelar_voto_player(
    user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    estado = svc.cancelar_voto_player(user_id=user["login"])
    _notificar_observers(svc, evento="voto_cancelado")
    return estado


@router.post("/player/song-ended", response_model=JukeboxStateDTO)
def musica_atual_terminou(
    user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    estado = svc.finalizar_musica_atual(user_id=user["login"])
    _notificar_observers(svc, evento="nova_faixa_iniciada")
    return estado


@router.post("/genres/open", response_model=JukeboxStateDTO)
def abrir_tela_generos(
    user: dict = Depends(admin_middleware),
    svc: JukeboxService = Depends(get_service),
):
    estado = svc.abrir_selecao_generos(user_id=user["login"])
    _notificar_observers(svc, evento="screen_changed")
    return estado


@router.post("/genres/vote", response_model=JukeboxStateDTO)
def votar_genero(
    payload: VotoGeneroRequestDTO,
    user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    is_admin = user.get("role") == "admin"
    estado = svc.votar_genero(payload.genero, user_id=user["login"], is_admin=is_admin)
    _notificar_observers(svc, evento=estado.evento_rodada or "genre_vote")
    return estado


@router.post("/genres/more/vote", response_model=JukeboxStateDTO)
def votar_mais_generos(
    user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    estado = svc.votar_mais_generos(user_id=user["login"])
    _notificar_observers(svc, evento=estado.evento_rodada or "genre_vote")
    return estado


@router.delete("/genres/vote", response_model=JukeboxStateDTO)
def cancelar_voto_genero(
    user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    estado = svc.cancelar_voto_genero(user_id=user["login"])
    _notificar_observers(svc, evento="voto_cancelado")
    return estado


@router.post("/genres/next-page", response_model=JukeboxStateDTO)
def mais_generos(
    user: dict = Depends(admin_middleware),
    svc: JukeboxService = Depends(get_service),
):
    estado = svc.proxima_pagina_generos(user_id=user["login"])
    _notificar_observers(svc, evento="novos_generos")
    return estado


@router.post("/genres/finalize", response_model=JukeboxStateDTO)
def finalizar_votacao_genero(
    payload: VotoGeneroRequestDTO | None = None,
    user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    genero = payload.genero if payload else None
    estado = svc.finalizar_votacao_genero(genero_forcado=genero, user_id=user["login"])
    _notificar_observers(svc, evento="genre_finalized")
    return estado


@router.post("/simulate-votes", response_model=JukeboxStateDTO)
def simular_votos(
    payload: SimularVotosRequestDTO,
    user: dict = Depends(auth_middleware),
    svc: JukeboxService = Depends(get_service),
):
    estado = svc.simular_votos(
        tela=payload.tela,
        quantidade=payload.quantidade,
        alvo=payload.alvo,
        user_id=user["login"],
    )
    _notificar_observers(svc, evento=estado.evento_rodada or "simulated_votes")
    return estado


@router.websocket("/ws")
async def jukebox_websocket(
    websocket: WebSocket,
    client: str = Query("tv", pattern="^(tv|mobile)$"),
    device_id: str | None = Query(None, max_length=80),
):
    """Canal WebSocket em tempo real (padrão GoF Observer) com deduplicação por device_id."""
    await websocket.accept()
    hub = get_jukebox_event_hub()
    svc = get_service()
    safe_device = "".join(c for c in (device_id or "") if c.isalnum() or c in "-_")[:48]
    client_id = f"{client}-{safe_device}" if safe_device else f"{client}-{uuid4().hex[:10]}"
    observer = WebSocketClientObserver(websocket=websocket, client_id=client_id, client_type=client)

    anterior, qtd_celulares = hub.inscrever(observer)
    if anterior is not None and isinstance(anterior, WebSocketClientObserver):
        await anterior.fechar()

    svc.atualizar_celulares_conectados(qtd_celulares)

    # Envia o estado atual imediatamente e avisa os demais observadores sobre a presença atualizada
    estado_inicial = svc.obter_estado(incluir_generos=True, user_id=None)
    await hub.notificar_todos(
        {
            "tipo": "state_update",
            "evento": "presence_changed",
            "state": estado_inicial.model_dump(),
        }
    )

    try:
        while True:
            # Timeout de heartbeat (45s): remove automaticamente sockets zumbis/celulares fechados
            msg = await asyncio.wait_for(websocket.receive_text(), timeout=45.0)
            if msg == "ping":
                await websocket.send_text("pong")
    except (WebSocketDisconnect, asyncio.TimeoutError):
        pass
    finally:
        qtd_celulares = hub.desinscrever(client_id, observer=observer)
        svc.atualizar_celulares_conectados(qtd_celulares)
        estado_atualizado = svc.obter_estado(incluir_generos=True, user_id=None)
        await hub.notificar_todos(
            {
                "tipo": "state_update",
                "evento": "presence_changed",
                "state": estado_atualizado.model_dump(),
            }
        )
