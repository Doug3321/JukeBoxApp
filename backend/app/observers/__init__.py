"""Padrão GoF Observer para sincronização em tempo real entre TV e celulares."""
from app.observers.jukebox_observer import (
    JukeboxEventHub,
    JukeboxObserver,
    WebSocketClientObserver,
    get_jukebox_event_hub,
)

__all__ = [
    "JukeboxObserver",
    "WebSocketClientObserver",
    "JukeboxEventHub",
    "get_jukebox_event_hub",
]
