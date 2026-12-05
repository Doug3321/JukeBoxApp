"""Fixtures compartilhadas por todos os arquivos de teste.

O pytest lê este arquivo automaticamente. Tudo que for decorado com
@pytest.fixture pode ser "pedido" por qualquer teste, bastando escrever o
nome da fixture como parâmetro da função de teste.

Aqui ficam os DUBLÊS DE TESTE (fakes): versões falsas e simples das peças que
o JukeboxService usa (repositório de músicas e adapter do YouTube). Com eles,
os testes rodam em milissegundos, sem MySQL, sem internet e sem CSV de 12 MB.
"""
import random
from dataclasses import replace

import pytest

from app.adapters.music_provider_adapter import MusicProviderAdapter
from app.entities import Musica
from app.repositories.musica_repository import MusicaRepository
from app.services.jukebox_service import JukeboxService

# 8 gêneros x 12 músicas = catálogo pequeno e previsível para os testes
GENEROS_TESTE = ["rock", "pop", "jazz", "metal", "samba", "mpb", "forro", "sertanejo"]
MUSICAS_POR_GENERO = 12


# --------------------------------------------------------------------------- #
# Dublês (fakes)
# --------------------------------------------------------------------------- #
class FakeMusicaRepository(MusicaRepository):
    """Repositório 100% em memória, com o mesmo contrato do repositório real."""

    def __init__(self, musicas=None):
        self._musicas = {m.id_musica: m for m in (musicas or [])}

    def listar_todas(self):
        return list(self._musicas.values())

    def buscar_por_id(self, id_musica):
        return self._musicas.get(id_musica)

    def criar(self, musica):
        self._musicas[musica.id_musica] = musica
        return musica

    def atualizar_musica(self, id_musica, novo_titulo):
        if id_musica not in self._musicas:
            return False
        self._musicas[id_musica].titulo_musica = novo_titulo
        return True

    def atualizar_artista(self, nome_antigo, novo_nome):
        total = 0
        for m in self._musicas.values():
            if nome_antigo in m.artistas:
                m.artistas = [novo_nome if a == nome_antigo else a for a in m.artistas]
                total += 1
        return total

    def atualizar_album(self, nome_antigo, novo_nome):
        total = 0
        for m in self._musicas.values():
            if m.nome_album == nome_antigo:
                m.nome_album = novo_nome
                total += 1
        return total

    def remover(self, id_musica):
        return self._musicas.pop(id_musica, None) is not None


class FakeMusicAdapter(MusicProviderAdapter):
    """Finge ser o YouTube Music: nunca acessa a internet e anota o que foi pedido."""

    def __init__(self):
        self.enriquecidas = []  # ids das músicas que o service pediu para enriquecer

    def buscar_musicas(self, query, limit=8, genero=None):
        return []

    def buscar_por_genero(self, genero, limit=8, variante=0):
        return []

    def enriquecer_musica(self, musica):
        self.enriquecidas.append(musica.id_musica)
        return replace(
            musica,
            video_id=f"vid-{musica.id_musica}",
            capa_url="http://capa.test/img.jpg",
        )


class FakeMusicAdapterQuebrado(FakeMusicAdapter):
    """Adapter que sempre falha, para testar a resiliência do service."""

    def enriquecer_musica(self, musica):
        raise RuntimeError("YouTube Music fora do ar")


# --------------------------------------------------------------------------- #
# Fixtures
# --------------------------------------------------------------------------- #
@pytest.fixture(autouse=True)
def semente_aleatoria():
    """autouse=True: roda antes de TODO teste. Fixa o random para o resultado
    dos sorteios ser sempre o mesmo (teste que muda sozinho é teste ruim)."""
    random.seed(1234)


@pytest.fixture
def fabrica_musica():
    """Devolve uma FUNÇÃO que cria Musica com valores padrão.
    Assim cada teste só escreve o que importa para ele."""

    def _criar(
        id_musica="m1",
        titulo="Musica Teste",
        artistas=None,
        generos=None,
        popularidade=50,
        album="Album Teste",
        duracao_ms=200_000,
        improprio=False,
        dancabilidade=0.5,
    ):
        return Musica(
            id_musica=id_musica,
            titulo_musica=titulo,
            duracao_ms=duracao_ms,
            popularidade=popularidade,
            dancabilidade=dancabilidade,
            improprio=improprio,
            id_album=album,
            nome_album=album,
            artistas=artistas if artistas is not None else ["Artista Teste"],
            generos=generos if generos is not None else ["rock"],
        )

    return _criar


@pytest.fixture
def fabrica_repo():
    """Devolve a classe do repositório fake, para criar um repositório com as
    músicas que o teste quiser:  fabrica_repo([musica1, musica2])."""
    return FakeMusicaRepository


@pytest.fixture
def catalogo(fabrica_musica):
    """96 músicas: 8 gêneros x 12. A popularidade sobe de 44 a 88 em cada gênero."""
    musicas = []
    for genero in GENEROS_TESTE:
        for k in range(1, MUSICAS_POR_GENERO + 1):
            musicas.append(
                fabrica_musica(
                    id_musica=f"{genero}-{k:02d}",
                    titulo=f"{genero.title()} Song {k:02d}",
                    artistas=[f"Banda {genero.title()}"],
                    generos=[genero],
                    popularidade=40 + k * 4,
                    album=f"Album {genero.title()}",
                )
            )
    return musicas


@pytest.fixture
def repo(catalogo):
    return FakeMusicaRepository(catalogo)


@pytest.fixture
def adapter():
    return FakeMusicAdapter()


@pytest.fixture
def adapter_quebrado():
    return FakeMusicAdapterQuebrado()


@pytest.fixture
def servico(adapter, repo):
    """JukeboxService com 3 celulares conectados => o quórum é de 3 votos."""
    s = JukeboxService(adapter, repo)
    s.atualizar_celulares_conectados(3)
    return s


@pytest.fixture
def servico_no_player(servico):
    """Serviço já com um gênero escolhido e a tela do player ativa."""
    estado = servico.obter_estado(incluir_generos=True)
    genero = estado.generos_exibidos[0].genero
    servico.finalizar_votacao_genero(genero_forcado=genero, user_id="tv")
    servico.definir_tela_ativa("player", user_id="tv")
    return servico
