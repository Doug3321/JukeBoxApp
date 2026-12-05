"""Testes do DashboardService: estatísticas (COUNT, AVG...) e CRUD de músicas.

Aqui usamos um catálogo MINÚSCULO e escrito à mão (5 músicas) de propósito:
assim dá para calcular os resultados esperados com uma calculadora e ter
certeza de que o teste está certo.
"""
import pytest

from app.schemas.dashboard_schema import AtualizarItemDTO, CriarMusicaDTO
from app.services.dashboard_service import DashboardService



@pytest.fixture
def repo_pequeno(fabrica_musica, fabrica_repo):
    return fabrica_repo(
        [
            fabrica_musica("m1", "Bohemian Rhapsody", ["Queen"], ["rock"], 90, "A Night at the Opera", 354_000, False, 0.4),
            fabrica_musica("m2", "Another One Bites the Dust", ["Queen"], ["rock", "funk"], 80, "The Game", 215_000, False, 0.9),
            fabrica_musica("m3", "Lose Yourself", ["Eminem"], ["hip-hop"], 85, "8 Mile", 326_000, True, 0.7),
            fabrica_musica("m4", "Mockingbird", ["Eminem"], ["hip-hop"], 70, "Encore", 250_000, True, 0.6),
            fabrica_musica("m5", "Garota de Ipanema", ["Tom Jobim", "Vinicius de Moraes"], ["jazz"], 15, "Getz/Gilberto", 300_000, False, 0.5),
        ]
    )


@pytest.fixture
def dashboard(repo_pequeno):
    return DashboardService(repo_pequeno)


# ------------------------------ estatísticas ------------------------------ #
def test_resumo_geral(dashboard):
    resumo = dashboard.resumo()

    assert resumo.total_musicas == 5
    assert resumo.total_artistas == 4  # Queen, Eminem, Tom Jobim, Vinicius
    assert resumo.total_albuns == 5
    assert resumo.total_generos == 4  # rock, funk, hip-hop, jazz
    assert resumo.popularidade_media == 68.0  # (90+80+85+70+15) / 5
    assert resumo.dancabilidade_media == 0.62
    assert resumo.duracao_media_min == 4.82  # 289000 ms / 60000
    assert resumo.percentual_improprio == 40.0  # 2 de 5


def test_resumo_filtrado_por_genero(dashboard):
    resumo = dashboard.resumo(genero="rock")

    assert resumo.total_musicas == 2
    assert resumo.popularidade_media == 85.0


def test_resumo_de_genero_sem_musicas_devolve_zeros(dashboard):
    resumo = dashboard.resumo(genero="inexistente")

    assert resumo.total_musicas == 0
    assert resumo.popularidade_media == 0


def test_resumo_de_catalogo_vazio_nao_quebra(fabrica_repo):
    assert DashboardService(fabrica_repo()).resumo().total_musicas == 0


def test_top_musicas_ordena_por_popularidade_e_respeita_o_limite(dashboard):
    top = dashboard.top_musicas(limit=2)

    assert [m.titulo_musica for m in top] == ["Bohemian Rhapsody", "Lose Yourself"]


def test_top_musicas_filtra_por_genero(dashboard):
    top = dashboard.top_musicas(genero="hip-hop")

    assert [m.titulo_musica for m in top] == ["Lose Yourself", "Mockingbird"]


def test_generos_ordenados_por_popularidade_media(dashboard):
    stats = dashboard.generos(ordenar_por="popularidade_media")

    assert [(g.genero, g.popularidade_media) for g in stats] == [
        ("rock", 85.0),
        ("funk", 80.0),
        ("hip-hop", 77.5),
        ("jazz", 15.0),
    ]


def test_generos_por_total_de_musicas_respeita_o_limite(dashboard):
    stats = dashboard.generos(limit=2, ordenar_por="total_musicas")

    assert {g.genero for g in stats} == {"rock", "hip-hop"}  # os dois com 2 músicas


def test_artistas_ordenados_por_quantidade_e_depois_popularidade(dashboard):
    artistas = dashboard.artistas(limit=2)

    assert [(a.artista, a.total_musicas, a.popularidade_media) for a in artistas] == [
        ("Queen", 2, 85.0),
        ("Eminem", 2, 77.5),
    ]


def test_improprio_separa_explicitas_de_livres(dashboard):
    por_classe = {s.classificacao: s.total_musicas for s in dashboard.improprio()}

    assert por_classe == {"Livre": 3, "Explícita": 2}


def test_faixas_de_popularidade(dashboard):
    faixas = {f.faixa: f.total_musicas for f in dashboard.faixas_popularidade()}

    assert faixas == {"0-19": 1, "20-39": 0, "40-59": 0, "60-79": 1, "80-100": 3}


@pytest.mark.parametrize(
    "popularidade, faixa",
    [(0, "0-19"), (19, "0-19"), (20, "20-39"), (39, "20-39"), (40, "40-59"),
     (79, "60-79"), (80, "80-100"), (100, "80-100")],
)
def test_faixas_de_popularidade_nos_limites(fabrica_musica, fabrica_repo, popularidade, faixa):
    """Testar as FRONTEIRAS (19/20, 79/80...) é onde costumam estar os bugs."""
    servico = DashboardService(fabrica_repo([fabrica_musica(popularidade=popularidade)]))

    faixas = {f.faixa: f.total_musicas for f in servico.faixas_popularidade()}

    assert faixas[faixa] == 1
    assert sum(faixas.values()) == 1


def test_lista_de_generos_vem_ordenada_e_sem_repeticao(dashboard):
    assert dashboard.lista_generos() == ["funk", "hip-hop", "jazz", "rock"]


# --------------------------------- busca ---------------------------------- #
@pytest.mark.parametrize(
    "termo, esperado",
    [
        ("BOHEMIAN", ["Bohemian Rhapsody"]),  # título, sem diferenciar maiúsculas
        ("opera", ["Bohemian Rhapsody"]),  # álbum
        ("queen", ["Bohemian Rhapsody", "Another One Bites the Dust"]),  # artista, mais popular primeiro
        ("vinicius", ["Garota de Ipanema"]),  # coautor
        ("xyz", []),
    ],
)
def test_buscar_musicas(dashboard, termo, esperado):
    assert [m.titulo_musica for m in dashboard.buscar_musicas(termo)] == esperado


def test_listar_cantores_traz_todos(dashboard):
    assert set(dashboard.listar_cantores()) == {"Queen", "Eminem", "Tom Jobim", "Vinicius de Moraes"}


def test_detalhar_cantor_ignora_maiusculas_e_ordena_albuns(dashboard):
    detalhe = dashboard.detalhar_cantor("eminem")

    assert detalhe.total_musicas == 2
    assert detalhe.generos == ["hip-hop"]
    assert [a.nome_album for a in detalhe.albuns_sucesso] == ["8 Mile", "Encore"]
    assert detalhe.musicas[0].titulo_musica == "Lose Yourself"


def test_detalhar_cantor_desconhecido_devolve_vazio(dashboard):
    detalhe = dashboard.detalhar_cantor("Ninguém")

    assert detalhe.total_musicas == 0
    assert detalhe.musicas == []


# ---------------------------------- CRUD ---------------------------------- #
def test_criar_musica_salva_no_repositorio_com_dados_normalizados(dashboard, repo_pequeno):
    dados = CriarMusicaDTO(
        titulo_musica="Nova Musica",
        artista="  Artista Novo  ",
        album="Album Novo",
        genero="  Rock ",
        duracao_min=2.0,
        popularidade=60,
    )

    resposta = dashboard.criar_musica(dados)

    salva = repo_pequeno.buscar_por_id(resposta.dados["id_musica"])
    assert resposta.sucesso is True
    assert salva is not None
    assert salva.duracao_ms == 120_000
    assert salva.artistas == ["Artista Novo"]  # sem espaços
    assert salva.generos == ["rock"]  # minúsculo


def test_criar_musica_aumenta_o_total_do_resumo(dashboard):
    dashboard.criar_musica(CriarMusicaDTO(titulo_musica="X", artista="Y", album="Z", genero="pop"))

    assert dashboard.resumo().total_musicas == 6


def test_atualizar_titulo_de_musica(dashboard, repo_pequeno):
    resposta = dashboard.atualizar_item(
        AtualizarItemDTO(tipo="musica", identificador="m1", novo_nome="Novo Titulo")
    )

    assert resposta.sucesso is True
    assert repo_pequeno.buscar_por_id("m1").titulo_musica == "Novo Titulo"


def test_atualizar_musica_inexistente_falha(dashboard):
    resposta = dashboard.atualizar_item(
        AtualizarItemDTO(tipo="musica", identificador="nao-existe", novo_nome="X")
    )

    assert resposta.sucesso is False
    assert "não encontrada" in resposta.mensagem


def test_atualizar_nome_de_artista_afeta_todas_as_musicas_dele(dashboard, repo_pequeno):
    resposta = dashboard.atualizar_item(
        AtualizarItemDTO(tipo="artista", identificador="Queen", novo_nome="Queen Oficial")
    )

    assert resposta.sucesso is True
    assert "2" in resposta.mensagem
    assert repo_pequeno.buscar_por_id("m1").artistas == ["Queen Oficial"]
    assert repo_pequeno.buscar_por_id("m2").artistas == ["Queen Oficial"]


def test_atualizar_nome_de_album(dashboard, repo_pequeno):
    resposta = dashboard.atualizar_item(
        AtualizarItemDTO(tipo="album", identificador="Encore", novo_nome="Encore (Deluxe)")
    )

    assert resposta.sucesso is True
    assert repo_pequeno.buscar_por_id("m4").nome_album == "Encore (Deluxe)"


def test_atualizar_tipo_aceita_maiusculas_e_espacos(dashboard):
    resposta = dashboard.atualizar_item(
        AtualizarItemDTO(tipo="  MUSICA ", identificador="m1", novo_nome="Outro")
    )

    assert resposta.sucesso is True


def test_atualizar_com_tipo_invalido_falha(dashboard):
    resposta = dashboard.atualizar_item(
        AtualizarItemDTO(tipo="playlist", identificador="x", novo_nome="y")
    )

    assert resposta.sucesso is False
    assert "Tipo inválido" in resposta.mensagem


def test_deletar_musica_remove_do_repositorio(dashboard, repo_pequeno):
    resposta = dashboard.deletar_musica("m5")

    assert resposta.sucesso is True
    assert "Garota de Ipanema" in resposta.mensagem
    assert repo_pequeno.buscar_por_id("m5") is None


def test_deletar_musica_inexistente_falha(dashboard):
    resposta = dashboard.deletar_musica("nao-existe")

    assert resposta.sucesso is False


@pytest.mark.xfail(strict=True, reason="BUG: renomear artista que não existe retorna sucesso=True")
def test_atualizar_artista_inexistente_deve_falhar(dashboard):
    resposta = dashboard.atualizar_item(
        AtualizarItemDTO(tipo="artista", identificador="Artista Fantasma", novo_nome="Outro")
    )

    assert resposta.sucesso is False
