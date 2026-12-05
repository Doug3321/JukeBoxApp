"""Testes do YouTubeMusicAdapter (padrão Adapter).

O adapter conversa com a internet (biblioteca ytmusicapi). No teste, trocamos
essa biblioteca por um CLIENTE FALSO que devolve respostas prontas e anota
quantas vezes foi chamado. Assim o teste é rápido e não depende de rede.
"""
import pytest

from app.adapters.youtube_music_adapter import (
    YouTubeMusicAdapter,
    _parse_duration_ms,
    _pick_best_thumbnail,
    pontuar_candidato_youtube,
)


class FakeYTClient:
    """Imita o `YTMusic().search(...)` e guarda o histórico de chamadas."""

    def __init__(self, resultados=None):
        self.resultados = resultados or []
        self.chamadas = []

    def search(self, termo, filter=None, limit=None):
        self.chamadas.append({"termo": termo, "limit": limit})
        return self.resultados


def item_yt(
    video_id="abc123",
    titulo="Bohemian Rhapsody",
    artistas=("Queen",),
    album="A Night at the Opera",
    duracao="5:54",
):
    """Monta um item no formato cru que o YouTube Music devolve."""
    return {
        "videoId": video_id,
        "title": titulo,
        "artists": [{"name": a} for a in artistas],
        "album": {"name": album, "id": "alb-1"} if album else None,
        "duration": duracao,
        "isExplicit": False,
        "thumbnails": [
            {"url": "http://img/pequena.jpg", "width": 60},
            {"url": "http://img/grande.jpg", "width": 544},
        ],
    }


@pytest.fixture
def cliente():
    return FakeYTClient([item_yt()])


@pytest.fixture
def adaptador(cliente):
    return YouTubeMusicAdapter(client=cliente, max_limit=8, cache_ttl_seconds=300)


# ------------------------- conversão do JSON cru -------------------------- #
def test_adaptar_item_converte_o_json_para_musica(adaptador):
    musica = adaptador.adaptar_item(item_yt())

    assert musica.id_musica == "yt-abc123"
    assert musica.video_id == "abc123"
    assert musica.titulo_musica == "Bohemian Rhapsody"
    assert musica.artistas == ["Queen"]
    assert musica.nome_album == "A Night at the Opera"
    assert musica.duracao_ms == 354_000
    assert musica.capa_url == "http://img/grande.jpg"  # a de maior resolução
    assert musica.fonte == "youtube_music"


def test_adaptar_item_sem_video_id_ou_titulo_devolve_none(adaptador):
    assert adaptador.adaptar_item({**item_yt(), "videoId": None}) is None
    assert adaptador.adaptar_item({**item_yt(), "title": "  "}) is None


def test_adaptar_item_sem_artista_usa_valor_padrao(adaptador):
    musica = adaptador.adaptar_item(item_yt(artistas=()))

    assert musica.artistas == ["Artista Desconhecido"]


def test_adaptar_item_sem_album_vira_single(adaptador):
    assert adaptador.adaptar_item(item_yt(album=None)).nome_album == "Single"


def test_adaptar_item_guarda_o_genero_em_minusculo(adaptador):
    assert adaptador.adaptar_item(item_yt(), genero_padrao="ROCK").generos == ["rock"]


@pytest.mark.parametrize(
    "item, esperado_ms",
    [
        ({"duration_seconds": 200}, 200_000),
        ({"duration": "3:30"}, 210_000),
        ({"duration": "1:02:03"}, 3_723_000),
        ({"duration_seconds": 0, "duration": "1:00"}, 60_000),
        ({"duration": "abc"}, 210_000),  # inválida -> padrão de 3m30s
        ({"duration": "1:xx"}, 210_000),
        ({}, 210_000),
    ],
)
def test_parse_duration_ms(item, esperado_ms):
    assert _parse_duration_ms(item) == esperado_ms


def test_pick_best_thumbnail_escolhe_a_maior_largura():
    thumbs = [{"url": "a", "width": 100}, {"url": "b", "width": 400}, {"url": "c", "width": 200}]

    assert _pick_best_thumbnail(thumbs) == "b"


@pytest.mark.parametrize("thumbs", [None, [], [{"width": 10}]])
def test_pick_best_thumbnail_sem_url_valida_devolve_none(thumbs):
    assert _pick_best_thumbnail(thumbs) is None


# -------------------------------- busca ---------------------------------- #
def test_busca_com_texto_vazio_nem_chama_o_youtube(adaptador, cliente):
    assert adaptador.buscar_musicas("   ") == []
    assert cliente.chamadas == []


def test_busca_devolve_musicas_adaptadas(adaptador):
    resultado = adaptador.buscar_musicas("queen")

    assert [m.id_musica for m in resultado] == ["yt-abc123"]


def test_segunda_busca_igual_usa_o_cache(adaptador, cliente):
    adaptador.buscar_musicas("queen")
    adaptador.buscar_musicas("QUEEN")  # mesma busca, só muda a caixa

    assert len(cliente.chamadas) == 1


def test_busca_diferente_nao_usa_o_cache(adaptador, cliente):
    adaptador.buscar_musicas("queen")
    adaptador.buscar_musicas("eminem")

    assert len(cliente.chamadas) == 2


def test_cache_com_ttl_zero_sempre_consulta_de_novo(cliente):
    adaptador = YouTubeMusicAdapter(client=cliente, cache_ttl_seconds=0)

    adaptador.buscar_musicas("queen")
    adaptador.buscar_musicas("queen")

    assert len(cliente.chamadas) == 2


def test_limpar_cache_forca_nova_consulta(adaptador, cliente):
    adaptador.buscar_musicas("queen")
    adaptador.limpar_cache()
    adaptador.buscar_musicas("queen")

    assert len(cliente.chamadas) == 2


def test_limite_pedido_e_cortado_no_maximo_configurado(cliente):
    adaptador = YouTubeMusicAdapter(client=cliente, max_limit=3)

    adaptador.buscar_musicas("queen", limit=50)

    assert cliente.chamadas[0]["limit"] == 3


def test_resultados_repetidos_sao_removidos():
    cliente = FakeYTClient([item_yt("v1"), item_yt("v1"), item_yt("v2")])
    adaptador = YouTubeMusicAdapter(client=cliente)

    resultado = adaptador.buscar_musicas("queen")

    assert [m.video_id for m in resultado] == ["v1", "v2"]


@pytest.mark.parametrize(
    "variante, termo_esperado",
    [
        (0, "top rock hits"),
        (1, "best rock classics"),
        (2, "popular rock songs"),
        (3, "rock greatest hits"),
        (4, "top rock hits"),  # volta ao começo
    ],
)
def test_buscar_por_genero_alterna_as_consultas(adaptador, cliente, variante, termo_esperado):
    adaptador.buscar_por_genero("rock", variante=variante)

    assert cliente.chamadas[-1]["termo"] == termo_esperado


# ------------------------- enriquecer_musica ------------------------------ #
def test_musica_ja_enriquecida_nao_consulta_o_youtube(adaptador, cliente, fabrica_musica):
    musica = fabrica_musica()
    musica.video_id = "ja-tem"
    musica.capa_url = "http://ja-tem.jpg"

    resultado = adaptador.enriquecer_musica(musica)

    assert resultado is musica
    assert cliente.chamadas == []


def test_enriquecer_preenche_video_id_e_capa(adaptador, fabrica_musica):
    musica = fabrica_musica(
        titulo="Bohemian Rhapsody", artistas=["Queen"], album="A Night at the Opera", duracao_ms=354_000
    )

    resultado = adaptador.enriquecer_musica(musica)

    assert resultado.video_id == "abc123"
    assert resultado.capa_url == "http://img/grande.jpg"
    assert resultado.fonte == "database+youtube_music"
    assert musica.video_id is None  # a original não foi alterada


def test_enriquecer_prefere_o_candidato_mais_parecido(fabrica_musica):
    karaoke = item_yt("karaoke1", "Bohemian Rhapsody (Karaoke Version)", ("Karaoke Band",), "Karaoke Hits", "5:00")
    original = item_yt("original1")
    adaptador = YouTubeMusicAdapter(client=FakeYTClient([karaoke, original]))
    musica = fabrica_musica(
        titulo="Bohemian Rhapsody", artistas=["Queen"], album="A Night at the Opera", duracao_ms=354_000
    )

    assert adaptador.enriquecer_musica(musica).video_id == "original1"


def test_pontuacao_de_um_candidato_perfeito(adaptador, fabrica_musica):
    musica = fabrica_musica(
        titulo="Bohemian Rhapsody", artistas=["Queen"], album="A Night at the Opera", duracao_ms=354_000
    )
    candidato = adaptador.adaptar_item(item_yt())

    # título igual (40) + artista (35) + duração (15) + álbum (10)
    assert pontuar_candidato_youtube(musica, candidato) == 100


def test_versao_karaoke_pontua_menos_que_a_original(adaptador, fabrica_musica):
    musica = fabrica_musica(titulo="Bohemian Rhapsody", artistas=["Queen"], duracao_ms=354_000)
    original = adaptador.adaptar_item(item_yt())
    karaoke = adaptador.adaptar_item(item_yt("k1", "Bohemian Rhapsody - Karaoke", ("Queen",)))

    assert pontuar_candidato_youtube(musica, original) > pontuar_candidato_youtube(musica, karaoke)


@pytest.mark.xfail(strict=True, reason="BUG: enriquecer_musica usa o 'melhor' candidato mesmo com pontuação zero")
def test_enriquecer_nao_deve_usar_candidato_sem_relacao_nenhuma(fabrica_musica):
    sem_relacao = item_yt("lixo1", "Totally Different Song", ("Someone Else",), "Outro Album", "1:40")
    adaptador = YouTubeMusicAdapter(client=FakeYTClient([sem_relacao]))
    musica = fabrica_musica(
        titulo="Bohemian Rhapsody", artistas=["Queen"], album="A Night at the Opera", duracao_ms=354_000
    )

    resultado = adaptador.enriquecer_musica(musica)

    assert resultado.video_id is None
