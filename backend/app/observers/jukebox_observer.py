"""Implementação do padrão GoF Observer para eventos em tempo real da JukeBox.

- `JukeboxObserver` (Observer abstrato): contrato para qualquer assinante de estado.
- `WebSocketClientObserver` (ConcreteObserver): cliente TV ou celular conectado via WebSocket.
- `JukeboxEventHub` (Subject): gerencia inscrições, conta dispositivos móveis conectados
  e propaga atualizações instantaneamente para todos os assinantes ativos.
"""
from abc import ABC, abstractmethod
import asyncio
import logging
from typing import Any

from fastapi import WebSocket

logger = logging.getLogger(__name__)


class JukeboxObserver(ABC):
    """Interface Observer (GoF): todo cliente interessado em mudanças de estado implementa este contrato."""

    @property
    @abstractmethod
    def client_id(self) -> str:
        raise NotImplementedError

    @property
    @abstractmethod
    def client_type(self) -> str:
        """Retorna 'mobile' ou 'tv'."""
        raise NotImplementedError

    @abstractmethod
    async def notificar(self, evento: dict[str, Any]) -> None:
        raise NotImplementedError


class WebSocketClientObserver(JukeboxObserver):
    """ConcreteObserver que entrega eventos em tempo real via WebSocket."""

    def __init__(self, websocket: WebSocket, client_id: str, client_type: str = "tv"):
        self._websocket = websocket
        self._client_id = client_id
        self._client_type = "mobile" if client_type == "mobile" else "tv"

    @property
    def client_id(self) -> str:
        return self._client_id

    @property
    def client_type(self) -> str:
        return self._client_type

    async def notificar(self, evento: dict[str, Any]) -> None:
        await self._websocket.send_json(evento)

    async def fechar(self) -> None:
        try:
            await self._websocket.close(code=1000)
        except Exception:
            pass


class JukeboxEventHub:
    """Subject (GoF Observer): mantém a lista de observadores (TVs e celulares) e faz broadcast."""

    def __init__(self) -> None:
        self._observers: dict[str, JukeboxObserver] = {}

    def inscrever(self, observer: JukeboxObserver) -> tuple[JukeboxObserver | None, int]:
        """Inscreve observador deduplicando por client_id (evita usuários fantasmas)."""
        anterior = self._observers.get(observer.client_id)
        self._observers[observer.client_id] = observer
        return anterior, self.contar_celulares()

    def desinscrever(
        self,
        client_id: str,
        observer: JukeboxObserver | None = None,
    ) -> int:
        """Remove observador somente se ainda for a mesma instância ativa."""
        atual = self._observers.get(client_id)
        if atual is not None and (observer is None or atual is observer):
            self._observers.pop(client_id, None)
        return self.contar_celulares()

    def contar_celulares(self) -> int:
        return sum(1 for obs in self._observers.values() if obs.client_type == "mobile")

    def total_conectados(self) -> int:
        return len(self._observers)

    async def notificar_todos(self, evento: dict[str, Any]) -> None:
        if not self._observers:
            return

        desconectados: list[str] = []
        for client_id, obs in list(self._observers.items()):
            try:
                await obs.notificar(evento)
            except Exception:
                logger.debug("Observer %s desconectado durante broadcast", client_id)
                desconectados.append(client_id)

        for cid in desconectados:
            self._observers.pop(cid, None)

    def disparar_broadcast(self, evento: dict[str, Any]) -> None:
        """Agenda broadcast assíncrono de forma segura a partir de rotas síncronas ou assíncronas."""
        if not self._observers:
            return
        try:
            loop = asyncio.get_running_loop()
            loop.create_task(self.notificar_todos(evento))
        except RuntimeError:
            # Em chamadas síncronas fora de loop (ex.: TestClient / threadpool do FastAPI),
            # usa anyio se disponível ou ignora quando não há clientes WS ativos.
            try:
                import anyio

                anyio.from_thread.run(self.notificar_todos, evento)
            except Exception:
                logger.debug("Sem event loop ativo para broadcast WS")


_event_hub_instance: JukeboxEventHub | None = None


def get_jukebox_event_hub() -> JukeboxEventHub:
    global _event_hub_instance
    if _event_hub_instance is None:
        _event_hub_instance = JukeboxEventHub()
    return _event_hub_instance
