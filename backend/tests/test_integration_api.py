"""Testes de integração da API HTTP e WebSocket (FastAPI TestClient).

Valida a integração ponta a ponta entre rotas (controllers), validação Pydantic
(schemas), autenticação JWT + RBAC (middlewares 401/403), regras de negócio
(services) e broadcast em tempo real (Observer/WebSocket), usando repositórios
e adapter isolados em memória (sem depender de MySQL ou internet).
"""
import pytest
from fastapi.testclient import TestClient

from app.controllers import auth_controller, dashboard_controller, jukebox_controller
from app.entities import Usuario
from app.main import app
from app.observers.jukebox_observer import JukeboxEventHub
from app.repositories.usuario_repository import UsuarioRepository
from app.security.password import hash_password
from app.services.auth_service import AuthService
from app.services.dashboard_service import DashboardService
from app.services.jukebox_service import JukeboxService


class FakeUsuarioRepository(UsuarioRepository):
    """Repositório de usuários isolado para os testes de integração."""

    def __init__(self):
        self._usuarios = {
            "admin-ci": Usuario("admin-ci", hash_password("senha-admin"), "admin"),
            "user-ci": Usuario("user-ci", hash_password("senha-user"), "user"),
        }

    def buscar_por_login(self, login: str) -> Usuario | None:
        return self._usuarios.get(login.strip())

    def salvar(self, usuario: Usuario) -> Usuario:
        self._usuarios[usuario.login] = usuario
        return usuario


@pytest.fixture
def api_client(repo, adapter, monkeypatch):
    """TestClient isolado com estado limpo por teste (FIRST: Independent/Repeatable)."""
    auth_svc = AuthService(FakeUsuarioRepository())
    dash_svc = DashboardService(repo)
    jukebox_svc = JukeboxService(adapter, repo)
    hub = JukeboxEventHub()

    app.dependency_overrides[auth_controller.get_auth_service] = lambda: auth_svc
    app.dependency_overrides[dashboard_controller.get_service] = lambda: dash_svc
    app.dependency_overrides[jukebox_controller.get_service] = lambda: jukebox_svc
    monkeypatch.setattr(jukebox_controller, "get_jukebox_event_hub", lambda: hub)
    monkeypatch.setattr(jukebox_controller, "get_service", lambda: jukebox_svc)

    with TestClient(app) as client:
        yield client, jukebox_svc, hub

    app.dependency_overrides.clear()


def _headers_admin(client: TestClient) -> dict[str, str]:
    resp = client.post(
        "/api/auth/login",
        json={"login": "admin-ci", "password": "senha-admin"},
    )
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['token']}"}


def _headers_guest(client: TestClient) -> dict[str, str]:
    resp = client.post("/api/auth/guest")
    assert resp.status_code == 201
    return {"Authorization": f"Bearer {resp.json()['token']}"}


# =========================================================================== #
# Health, Autenticação (JWT) e Autorização (RBAC 401/403)
# =========================================================================== #
def test_health_retorna_ok(api_client):
    client, _, _ = api_client

    resp = client.get("/health")

    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert "data_source" in body
    assert body["ytmusic_search_limit"] >= 1


def test_fluxo_login_guest_e_me(api_client):
    client, _, _ = api_client

    admin_headers = _headers_admin(client)
    me_admin = client.get("/api/auth/me", headers=admin_headers)
    assert me_admin.status_code == 200
    assert me_admin.json() == {"login": "admin-ci", "role": "admin"}

    guest_headers = _headers_guest(client)
    me_guest = client.get("/api/auth/me", headers=guest_headers)
    assert me_guest.status_code == 200
    assert me_guest.json()["role"] == "user"
    assert me_guest.json()["login"].startswith("guest-")


def test_login_invalido_retorna_401_e_payload_incompleto_422(api_client):
    client, _, _ = api_client

    err_401 = client.post("/api/auth/login", json={"login": "admin-ci", "password": "errada"})
    err_422 = client.post("/api/auth/login", json={"login": "admin-ci"})

    assert err_401.status_code == 401
    assert err_422.status_code == 422


def test_rotas_protegidas_sem_token_retornam_401(api_client):
    client, _, _ = api_client

    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/dashboard/resumo").status_code == 401
    assert client.post("/api/jukebox/genres/vote", json={"genero": "Rock"}).status_code == 401


def test_visitante_recebe_403_em_rotas_exclusivas_de_admin(api_client):
    client, _, _ = api_client
    guest_headers = _headers_guest(client)

    assert client.get("/api/dashboard/resumo", headers=guest_headers).status_code == 403
    assert client.post("/api/jukebox/genres/open", headers=guest_headers).status_code == 403
    assert client.post("/api/jukebox/genres/next-page", headers=guest_headers).status_code == 403


# =========================================================================== #
# Dashboard Administrativo — Consultas Analíticas e CRUD
# =========================================================================== #
def test_dashboard_endpoints_analiticos_retornam_200_para_admin(api_client):
    client, _, _ = api_client
    headers = _headers_admin(client)

    resumo = client.get("/api/dashboard/resumo", headers=headers)
    assert resumo.status_code == 200
    assert resumo.json()["total_musicas"] == 96

    assert client.get("/api/dashboard/top-musicas?limit=5&genero=rock", headers=headers).status_code == 200
    assert client.get("/api/dashboard/generos?limit=5&ordenar_por=popularidade_media", headers=headers).status_code == 200
    assert client.get("/api/dashboard/artistas?limit=5", headers=headers).status_code == 200
    assert client.get("/api/dashboard/improprio", headers=headers).status_code == 200
    assert client.get("/api/dashboard/faixas-popularidade", headers=headers).status_code == 200
    assert client.get("/api/dashboard/lista-generos", headers=headers).status_code == 200
    assert client.get("/api/dashboard/cantores/lista?limit=10", headers=headers).status_code == 200

    detalhe = client.get("/api/dashboard/cantores/detalhe?nome_artista=Banda+Rock", headers=headers)
    assert detalhe.status_code == 200
    assert detalhe.json()["total_musicas"] == 12

    invalido = client.get("/api/dashboard/generos?ordenar_por=coluna_invalida", headers=headers)
    assert invalido.status_code == 422


def test_dashboard_crud_completo_criar_buscar_atualizar_e_deletar(api_client):
    client, _, _ = api_client
    headers = _headers_admin(client)

    # 1) Create (201)
    criada = client.post(
        "/api/dashboard/musicas",
        headers=headers,
        json={
            "titulo_musica": "Faixa Integracao CI",
            "artista": "Banda CI",
            "album": "Album CI",
            "genero": "rock",
            "duracao_min": 3.5,
            "popularidade": 85,
            "dancabilidade": 0.72,
            "improprio": False,
        },
    )
    assert criada.status_code == 201
    body_create = criada.json()
    assert body_create["sucesso"] is True
    id_musica = body_create["dados"]["id_musica"]

    # 2) Read / Search (200)
    busca = client.get("/api/dashboard/musicas/buscar?q=Integracao", headers=headers)
    assert busca.status_code == 200
    assert any(m["id_musica"] == id_musica for m in busca.json())

    # 3) Update (200) — sucesso e álbum inexistente
    upd = client.put(
        "/api/dashboard/atualizar",
        headers=headers,
        json={"tipo": "musica", "identificador": id_musica, "novo_nome": "Faixa Renomeada CI"},
    )
    assert upd.status_code == 200
    assert upd.json()["sucesso"] is True

    upd_album_inexistente = client.put(
        "/api/dashboard/atualizar",
        headers=headers,
        json={"tipo": "album", "identificador": "Album Fantasma", "novo_nome": "Outro"},
    )
    assert upd_album_inexistente.status_code == 200
    assert upd_album_inexistente.json()["sucesso"] is False

    # 4) Delete (200)
    delecao = client.delete(f"/api/dashboard/musicas/{id_musica}", headers=headers)
    assert delecao.status_code == 200
    assert delecao.json()["sucesso"] is True

    # Segunda deleção não encontra mais o registro
    segunda = client.delete(f"/api/dashboard/musicas/{id_musica}", headers=headers)
    assert segunda.status_code == 200
    assert segunda.json()["sucesso"] is False


# =========================================================================== #
# JukeBox — Ciclo completo das telas via HTTP
# =========================================================================== #
def test_jukebox_busca_e_estado_inicial_publico(api_client):
    client, _, _ = api_client

    search = client.get("/api/jukebox/search?q=Rock&limit=3")
    assert search.status_code == 200
    assert search.json()["total_retornado"] == 3

    por_genero = client.get("/api/jukebox/genero/rock/musicas?limit=4")
    assert por_genero.status_code == 200
    assert por_genero.json()["total_retornado"] == 4

    estado = client.get("/api/jukebox/state?include_genres=true")
    assert estado.status_code == 200
    assert estado.json()["tela_ativa"] == "genres"
    assert len(estado.json()["generos_exibidos"]) == 7

    # Token malformado em rota com optional_auth_middleware não quebra a consulta pública
    estado_token_ruim = client.get(
        "/api/jukebox/state",
        headers={"Authorization": "Bearer token-invalido"},
    )
    assert estado_token_ruim.status_code == 200
    assert estado_token_ruim.json()["meu_voto_genero"] is None


def test_jukebox_fluxo_completo_votacao_generos_resultado_e_player(api_client):
    client, svc, _ = api_client
    svc.atualizar_celulares_conectados(2)
    guest1 = _headers_guest(client)
    guest2 = _headers_guest(client)
    admin = _headers_admin(client)

    # Tela 2: votar em gênero, desistir do voto e votar novamente
    st0 = client.get("/api/jukebox/state?include_genres=true", headers=guest1).json()
    genero_alvo = st0["generos_exibidos"][0]["genero"]

    v1 = client.post("/api/jukebox/genres/vote", headers=guest1, json={"genero": genero_alvo})
    assert v1.status_code == 200
    assert v1.json()["total_votos_generos"] == 1
    assert v1.json()["meu_voto_genero"]["valor"] == genero_alvo

    cancel_g = client.delete("/api/jukebox/genres/vote", headers=guest1)
    assert cancel_g.status_code == 200
    assert cancel_g.json()["total_votos_generos"] == 0

    # Voto na opção 8 (mais gêneros) + admin avançando página
    more_g = client.post("/api/jukebox/genres/more/vote", headers=guest1)
    assert more_g.status_code == 200
    assert more_g.json()["votos_mais_generos"] == 1

    next_p = client.post("/api/jukebox/genres/next-page", headers=admin)
    assert next_p.status_code == 200
    assert next_p.json()["evento_rodada"] == "novos_generos"

    # Finaliza Tela 2 -> Tela 3 ("result") -> Tela 1 ("player")
    genero_final = next_p.json()["generos_exibidos"][0]["genero"]
    fin = client.post("/api/jukebox/genres/finalize", headers=guest1, json={"genero": genero_final})
    assert fin.status_code == 200
    assert fin.json()["tela_ativa"] == "result"
    assert fin.json()["resultado_votacao"]["genero_escolhido"] == genero_final

    # Validação de tela inválida retorna 422
    assert client.post("/api/jukebox/screen", headers=guest1, json={"tela": "invalida"}).status_code == 422

    to_player = client.post("/api/jukebox/screen", headers=guest1, json={"tela": "player"})
    assert to_player.status_code == 200
    assert to_player.json()["tela_ativa"] == "player"
    opcoes = to_player.json()["opcoes_musicas"]
    assert len(opcoes) == 4

    # Voto na faixa + cancelamento + quórum de 2 celulares
    id_escolhida = opcoes[0]["id_musica"]
    vp1 = client.post(f"/api/jukebox/tracks/{id_escolhida}/vote", headers=guest1)
    assert vp1.status_code == 200
    assert vp1.json()["total_votos_musicas"] == 1

    cp1 = client.delete("/api/jukebox/player/vote", headers=guest1)
    assert cp1.status_code == 200
    assert cp1.json()["total_votos_musicas"] == 0

    client.post(f"/api/jukebox/tracks/{id_escolhida}/vote", headers=guest1)
    vp2 = client.post(f"/api/jukebox/tracks/{id_escolhida}/vote", headers=guest2)
    assert vp2.status_code == 200
    assert vp2.json()["proxima_musica_definida"]["id_musica"] == id_escolhida

    # Fim da música inicia a campeã
    ended = client.post("/api/jukebox/player/song-ended", headers=guest1)
    assert ended.status_code == 200
    assert ended.json()["musica_atual"]["id_musica"] == id_escolhida

    # Opção 5 (mais músicas) e Opção 6 (mudar gênero) via Admin
    more_t = client.post("/api/jukebox/player/more-tracks/vote", headers=admin)
    assert more_t.status_code == 200
    assert more_t.json()["evento_rodada"] == "novas_musicas"

    chg_g = client.post("/api/jukebox/player/change-genre/vote", headers=admin)
    assert chg_g.status_code == 200
    assert chg_g.json()["tela_ativa"] == "genres"

    open_g = client.post("/api/jukebox/genres/open", headers=admin)
    assert open_g.status_code == 200
    assert open_g.json()["tela_ativa"] == "genres"


# =========================================================================== #
# WebSocket Observer — Presença em tempo real e deduplicação por device_id
# =========================================================================== #
def test_websocket_observer_presenca_ping_e_deduplicacao(api_client):
    client, svc, _ = api_client

    with client.websocket_connect("/api/jukebox/ws?client=tv&device_id=tv-sala") as ws_tv:
        msg_tv = ws_tv.receive_json()
        assert msg_tv["tipo"] == "state_update"
        assert msg_tv["evento"] == "presence_changed"
        assert msg_tv["state"]["celulares_conectados"] == 0

        ws_tv.send_text("ping")
        assert ws_tv.receive_text() == "pong"

        with client.websocket_connect("/api/jukebox/ws?client=mobile&device_id=cel-1") as ws_mob:
            msg_mob = ws_mob.receive_json()
            assert msg_mob["state"]["celulares_conectados"] == 1
            msg_tv_update = ws_tv.receive_json()
            assert msg_tv_update["state"]["celulares_conectados"] == 1

            # Voto HTTP enquanto TV está conectada dispara broadcast pelo hub Observer
            guest_headers = _headers_guest(client)
            genero_alvo = msg_mob["state"]["generos_exibidos"][0]["genero"]
            resp_voto = client.post(
                "/api/jukebox/genres/vote",
                headers=guest_headers,
                json={"genero": genero_alvo},
            )
            assert resp_voto.status_code == 200
            assert resp_voto.json()["total_votos_generos"] == 1

            # Reconexão do mesmo device_id substitui o socket anterior (sem duplicar contagem)
            with client.websocket_connect("/api/jukebox/ws?client=mobile&device_id=cel-1") as ws_mob_dup:
                msg_dup = ws_mob_dup.receive_json()
                assert msg_dup["state"]["celulares_conectados"] == 1
                assert svc.obter_estado().celulares_conectados == 1

        # Após os celulares desconectarem, presença volta a 0
        assert svc.obter_estado().celulares_conectados == 0
