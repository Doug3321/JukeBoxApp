"""Testes do CsvMusicaRepository usando um CSV pequeno criado na hora.

`tmp_path` é uma fixture nativa do pytest: uma pasta temporária, única para
cada teste e apagada depois. Perfeita para testar leitura de arquivo sem
depender do dataset de 12 MB.
"""
import pytest

from app.repositories.csv_musica_repository import CsvMusicaRepository

CSV_PEQUENO = """track_id,track_name,artists,album_name,popularity,duration_ms,danceability,explicit,track_genre
t1,Musica Um,Artista A;Artista B,Album X,70,200000,0.5,True,Rock
t2,Musica Dois,Artista C,Album Y,40,180000.0,0.8,False,pop
t1,Musica Um,Artista A;Artista B,Album X,70,200000,0.5,True,metal
"""


@pytest.fixture
def repo_csv(tmp_path):
    arquivo = tmp_path / "dataset.csv"
    arquivo.write_text(CSV_PEQUENO, encoding="utf-8")
    return CsvMusicaRepository(str(arquivo))


def test_carrega_as_musicas_unindo_linhas_repetidas(repo_csv):
    # t1 aparece 2 vezes (um gênero em cada linha) e deve virar 1 música só
    assert len(repo_csv.listar_todas()) == 2


def test_mesma_musica_em_varios_generos_acumula_os_generos(repo_csv):
    assert repo_csv.buscar_por_id("t1").generos == ["rock", "metal"]  # minúsculos


def test_artistas_separados_por_ponto_e_virgula(repo_csv):
    assert repo_csv.buscar_por_id("t1").artistas == ["Artista A", "Artista B"]


def test_converte_tipos_corretamente(repo_csv):
    musica = repo_csv.buscar_por_id("t2")

    assert musica.popularidade == 40
    assert musica.duracao_ms == 180_000  # "180000.0" vira int
    assert musica.dancabilidade == 0.8
    assert musica.improprio is False
    assert repo_csv.buscar_por_id("t1").improprio is True


def test_buscar_por_id_inexistente_devolve_none(repo_csv):
    assert repo_csv.buscar_por_id("nao-existe") is None


def test_arquivo_inexistente_lanca_erro_claro(tmp_path):
    with pytest.raises(FileNotFoundError):
        CsvMusicaRepository(str(tmp_path / "nao-existe.csv"))


def test_criar_e_remover(repo_csv, fabrica_musica):
    repo_csv.criar(fabrica_musica(id_musica="novo"))
    assert repo_csv.buscar_por_id("novo") is not None

    assert repo_csv.remover("novo") is True
    assert repo_csv.remover("novo") is False  # segunda remoção: já não existe


def test_atualizar_titulo(repo_csv):
    assert repo_csv.atualizar_musica("t1", "Novo") is True
    assert repo_csv.buscar_por_id("t1").titulo_musica == "Novo"
    assert repo_csv.atualizar_musica("nao-existe", "X") is False


def test_atualizar_artista_devolve_quantas_musicas_mudaram(repo_csv):
    assert repo_csv.atualizar_artista("Artista A", "Artista Z") == 1
    assert repo_csv.atualizar_artista("Ninguem", "X") == 0
