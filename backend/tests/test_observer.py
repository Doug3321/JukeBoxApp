"""Testes unitários do padrão GoF Observer (JukeboxEventHub e WebSocketClientObserver)."""
import asyncio

from app.observers.jukebox_observer import (
    JukeboxEventHub,
    JukeboxObserver,
    WebSocketClientObserver,
)


class FakeObserver(JukeboxObserver):
    """Observador em memória para validar inscrições, deduplicação e broadcast."""

    def __init__(self, client_id: str, client_type: str = "mobile", falhar: bool = False):
        self._client_id = client_id
        self._client_type = client_type
        self.falhar = falhar
        self.recebidos: list[dict] = []

    @property
    def client_id(self) -> str:
        return self._client_id

    @property
    def client_type(self) -> str:
        return self._client_type

    async def notificar(self, evento: dict) -> None:
        if self.falhar:
            raise ConnectionResetError("socket desconectado")
        self.recebidos.append(evento)


class FakeWebSocket:
    """Simula um WebSocket do FastAPI para testar o WebSocketClientObserver."""

    def __init__(self, falhar_ao_fechar: bool = False):
        self.mensagens: list[dict] = []
        self.fechado_com: int | None = None
        self.falhar_ao_fechar = falhar_ao_fechar

    async def send_json(self, data: dict) -> None:
        self.mensagens.append(data)

    async def close(self, code: int = 1000) -> None:
        if self.falhar_ao_fechar:
            raise RuntimeError("já fechado")
        self.fechado_com = code


def test_inscrever_conta_apenas_celulares_mas_total_inclui_tv():
    hub = JukeboxEventHub()
    tv = FakeObserver("tv-1", "tv")
    cel1 = FakeObserver("mobile-1", "mobile")
    cel2 = FakeObserver("mobile-2", "mobile")

    _, qtd_tv = hub.inscrever(tv)
    _, qtd_1 = hub.inscrever(cel1)
    _, qtd_2 = hub.inscrever(cel2)

    assert qtd_tv == 0
    assert qtd_1 == 1
    assert qtd_2 == 2
    assert hub.contar_celulares() == 2
    assert hub.total_conectados() == 3


def test_inscrever_mesmo_client_id_deduplica_e_retorna_anterior():
    hub = JukeboxEventHub()
    antigo = FakeObserver("mobile-cel1", "mobile")
    novo = FakeObserver("mobile-cel1", "mobile")

    anterior_1, _ = hub.inscrever(antigo)
    anterior_2, qtd = hub.inscrever(novo)

    assert anterior_1 is None
    assert anterior_2 is antigo
    assert qtd == 1
    assert hub.total_conectados() == 1


def test_desinscrever_com_instancia_antiga_nao_remove_reconexao_ativa():
    hub = JukeboxEventHub()
    antigo = FakeObserver("mobile-cel1", "mobile")
    novo = FakeObserver("mobile-cel1", "mobile")
    hub.inscrever(antigo)
    hub.inscrever(novo)

    qtd = hub.desinscrever("mobile-cel1", observer=antigo)

    assert qtd == 1
    assert hub.total_conectados() == 1


def test_desinscrever_instancia_ativa_remove_observador():
    hub = JukeboxEventHub()
    cel = FakeObserver("mobile-cel1", "mobile")
    hub.inscrever(cel)

    qtd = hub.desinscrever("mobile-cel1", observer=cel)

    assert qtd == 0
    assert hub.total_conectados() == 0


def test_notificar_todos_envia_evento_e_remove_observadores_quebrados():
    hub = JukeboxEventHub()
    saudavel = FakeObserver("tv-1", "tv")
    quebrado = FakeObserver("mobile-morto", "mobile", falhar=True)
    hub.inscrever(saudavel)
    hub.inscrever(quebrado)

    asyncio.run(hub.notificar_todos({"tipo": "state_update", "evento": "vote"}))

    assert saudavel.recebidos == [{"tipo": "state_update", "evento": "vote"}]
    assert hub.total_conectados() == 1
    assert hub.contar_celulares() == 0


def test_notificar_todos_sem_observadores_nao_falha():
    hub = JukeboxEventHub()

    asyncio.run(hub.notificar_todos({"tipo": "state_update"}))

    assert hub.total_conectados() == 0


def test_websocket_client_observer_envia_json_e_fecha_com_seguranca():
    ws_ok = FakeWebSocket()
    obs_ok = WebSocketClientObserver(ws_ok, "mobile-a", "mobile")
    ws_err = FakeWebSocket(falhar_ao_fechar=True)
    obs_err = WebSocketClientObserver(ws_err, "tv-b", "outro-valor")

    asyncio.run(obs_ok.notificar({"ok": True}))
    asyncio.run(obs_ok.fechar())
    asyncio.run(obs_err.fechar())

    assert obs_ok.client_id == "mobile-a"
    assert obs_ok.client_type == "mobile"
    assert obs_err.client_type == "tv"
    assert ws_ok.mensagens == [{"ok": True}]
    assert ws_ok.fechado_com == 1000


def test_disparar_broadcast_em_event_loop_ativo_entrega_evento():
    hub = JukeboxEventHub()
    obs = FakeObserver("tv-1", "tv")
    hub.inscrever(obs)

    async def _executar():
        hub.disparar_broadcast({"tipo": "state_update", "evento": "ping"})
        await asyncio.sleep(0)

    asyncio.run(_executar())

    assert obs.recebidos == [{"tipo": "state_update", "evento": "ping"}]


def test_disparar_broadcast_fora_de_event_loop_nao_lanca_excecao():
    hub = JukeboxEventHub()
    hub.inscrever(FakeObserver("tv-1", "tv"))

    hub.disparar_broadcast({"tipo": "state_update"})
