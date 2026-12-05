"""Testes do JukeboxService: o "cérebro" da votação.

Cada teste segue o padrão  PREPARAR -> AGIR -> VERIFICAR  (em inglês: AAA).
As fixtures `servico` e `servico_no_player` vêm do conftest.py.
Com 3 celulares conectados, o quórum é 3: a rodada só fecha com 3 votos.
"""
import time

import pytest

from app.core.config import settings
from app.services.jukebox_service import JukeboxService


# =========================================================================== #
# Tela 2 - votação de gênero
# =========================================================================== #
def test_tela_inicial_e_a_de_generos_com_7_cards(servico):
    estado = servico.obter_estado(incluir_generos=True)

    assert estado.tela_ativa == "genres"
    assert len(estado.generos_exibidos) == 7


def test_voto_em_genero_soma_um_voto(servico):
    estado = servico.obter_estado(incluir_generos=True)
    alvo = estado.generos_exibidos[0].genero

    estado = servico.votar_genero(alvo, "u1")

    card = next(c for c in estado.generos_exibidos if c.genero == alvo)
    assert card.votos == 1
    assert estado.total_votos_generos == 1
    assert estado.meu_voto_genero.valor == alvo


def test_mesmo_usuario_nao_vota_duas_vezes_no_genero(servico):
    estado = servico.obter_estado(incluir_generos=True)
    a, b = estado.generos_exibidos[0].genero, estado.generos_exibidos[1].genero

    servico.votar_genero(a, "u1")
    estado = servico.votar_genero(b, "u1")  # segunda tentativa é ignorada

    assert estado.total_votos_generos == 1
    assert estado.meu_voto_genero.valor == a


def test_cancelar_voto_de_genero_remove_o_voto(servico):
    estado = servico.obter_estado(incluir_generos=True)
    servico.votar_genero(estado.generos_exibidos[0].genero, "u1")

    estado = servico.cancelar_voto_genero("u1")

    assert estado.total_votos_generos == 0
    assert estado.evento_rodada == "voto_cancelado"
    assert estado.meu_voto_genero is None


def test_todos_votaram_so_fica_true_quando_atinge_o_quorum(servico):
    genero = servico.obter_estado(incluir_generos=True).generos_exibidos[0].genero

    estado = servico.votar_genero(genero, "u1")
    estado = servico.votar_genero(genero, "u2")
    assert estado.todos_votaram_genero is False  # 2 de 3

    estado = servico.votar_genero(genero, "u3")
    assert estado.todos_votaram_genero is True  # 3 de 3


def test_votos_alem_do_quorum_sao_ignorados(servico):
    genero = servico.obter_estado(incluir_generos=True).generos_exibidos[0].genero
    for usuario in ("u1", "u2", "u3"):
        servico.votar_genero(genero, usuario)

    estado = servico.votar_genero(genero, "u4")

    assert estado.total_votos_generos == 3


def test_admin_tem_voto_absoluto_no_genero(servico):
    genero = servico.obter_estado(incluir_generos=True).generos_exibidos[0].genero

    estado = servico.votar_genero(genero, "admin", is_admin=True)

    card = next(c for c in estado.generos_exibidos if c.genero == genero)
    assert estado.evento_rodada == "admin_voto_absoluto"
    assert estado.todos_votaram_genero is True
    assert card.votos >= estado.usuarios_conectados


def test_finalizar_votacao_escolhe_o_genero_mais_votado(servico):
    cards = servico.obter_estado(incluir_generos=True).generos_exibidos
    a, b = cards[0].genero, cards[1].genero
    servico.votar_genero(a, "u1")
    servico.votar_genero(a, "u2")
    servico.votar_genero(b, "u3")

    estado = servico.finalizar_votacao_genero(user_id="tv")

    assert estado.tela_ativa == "result"
    assert estado.genero_atual == a
    assert estado.resultado_votacao.genero_escolhido == a
    assert estado.resultado_votacao.votos_vencedor == 2
    assert estado.resultado_votacao.total_votos == 3


def test_finalizar_votacao_com_genero_forcado_ignora_a_contagem(servico):
    cards = servico.obter_estado(incluir_generos=True).generos_exibidos
    a, b = cards[0].genero, cards[1].genero
    servico.votar_genero(a, "u1")

    estado = servico.finalizar_votacao_genero(genero_forcado=b, user_id="tv")

    assert estado.genero_atual == b


def test_finalizar_votacao_zera_os_votos_e_abre_nova_rodada(servico):
    genero = servico.obter_estado(incluir_generos=True).generos_exibidos[0].genero
    servico.votar_genero(genero, "u1")
    rodada_antes = servico.obter_estado().rodada_genero_id

    estado = servico.finalizar_votacao_genero(user_id="tv")

    assert estado.total_votos_generos == 0
    assert estado.rodada_genero_id == rodada_antes + 1


def test_maioria_pedindo_mais_generos_sorteia_novos_cards(servico):
    servico.obter_estado(incluir_generos=True)
    rodada_antes = servico.obter_estado().rodada_genero_id

    servico.votar_mais_generos("u1")
    servico.votar_mais_generos("u2")
    estado = servico.votar_mais_generos("u3")

    assert estado.evento_rodada == "novos_generos"
    assert estado.rodada_genero_id == rodada_antes + 1
    assert estado.total_votos_generos == 0
    assert len(estado.generos_exibidos) == 7


# =========================================================================== #
# Tela 1 - player
# =========================================================================== #
def test_apos_escolher_o_genero_o_player_tem_musica_e_4_opcoes(servico_no_player):
    estado = servico_no_player.obter_estado()

    assert estado.tela_ativa == "player"
    assert estado.musica_atual is not None
    assert len(estado.opcoes_musicas) == 4


def test_musica_tocando_nao_aparece_entre_as_opcoes(servico_no_player):
    estado = servico_no_player.obter_estado()

    ids_opcoes = {m.id_musica for m in estado.opcoes_musicas}
    assert estado.musica_atual.id_musica not in ids_opcoes


def test_musica_atual_e_do_genero_escolhido(servico_no_player):
    estado = servico_no_player.obter_estado()

    assert estado.musica_atual.generos == [estado.genero_atual.lower()]


def test_voto_na_musica_e_registrado(servico_no_player):
    escolhida = servico_no_player.obter_estado().opcoes_musicas[0].id_musica

    estado = servico_no_player.votar_musica(escolhida, "u1")

    assert estado.total_votos_musicas == 1
    assert estado.meu_voto_player.valor == escolhida


def test_voto_em_musica_que_nao_esta_nas_opcoes_nao_conta(servico_no_player):
    estado = servico_no_player.votar_musica("id-que-nao-existe", "u1")

    assert estado.total_votos_musicas == 0


def test_mesmo_usuario_nao_vota_duas_vezes_na_musica(servico_no_player):
    opcoes = servico_no_player.obter_estado().opcoes_musicas
    a, b = opcoes[0].id_musica, opcoes[1].id_musica

    servico_no_player.votar_musica(a, "u1")
    estado = servico_no_player.votar_musica(b, "u1")

    assert estado.total_votos_musicas == 1
    assert estado.meu_voto_player.valor == a


def test_cancelar_voto_do_player(servico_no_player):
    escolhida = servico_no_player.obter_estado().opcoes_musicas[0].id_musica
    servico_no_player.votar_musica(escolhida, "u1")

    estado = servico_no_player.cancelar_voto_player("u1")

    assert estado.total_votos_musicas == 0
    assert estado.evento_rodada == "voto_cancelado"


def test_antes_do_quorum_nenhuma_musica_e_definida(servico_no_player):
    escolhida = servico_no_player.obter_estado().opcoes_musicas[0].id_musica
    servico_no_player.votar_musica(escolhida, "u1")

    estado = servico_no_player.votar_musica(escolhida, "u2")  # 2 de 3

    assert estado.proxima_musica_definida is None
    assert estado.evento_rodada is None


def test_ao_atingir_o_quorum_a_musica_mais_votada_vira_a_proxima(servico_no_player):
    escolhida = servico_no_player.obter_estado().opcoes_musicas[0].id_musica
    servico_no_player.votar_musica(escolhida, "u1")
    servico_no_player.votar_musica(escolhida, "u2")

    estado = servico_no_player.votar_musica(escolhida, "u3")

    assert estado.evento_rodada == "campea_definida"
    assert estado.proxima_musica_definida.id_musica == escolhida


def test_maioria_pedindo_mais_musicas_gera_4_opcoes_novas(servico_no_player):
    antigas = {m.id_musica for m in servico_no_player.obter_estado().opcoes_musicas}
    rodada_antes = servico_no_player.obter_estado().rodada_player_id

    servico_no_player.votar_mais_musicas_genero("u1")
    servico_no_player.votar_mais_musicas_genero("u2")
    estado = servico_no_player.votar_mais_musicas_genero("u3")

    novas = {m.id_musica for m in estado.opcoes_musicas}
    assert estado.evento_rodada == "novas_musicas"
    assert len(novas) == 4
    assert novas.isdisjoint(antigas)  # nenhuma música repetida
    assert estado.total_votos_rodada_player == 0  # votos zerados
    assert estado.rodada_player_id == rodada_antes + 1


def test_maioria_pedindo_mudar_genero_volta_para_a_tela_de_generos(servico_no_player):
    servico_no_player.votar_mudar_genero("u1")
    servico_no_player.votar_mudar_genero("u2")

    estado = servico_no_player.votar_mudar_genero("u3")

    assert estado.evento_rodada == "mudar_genero"
    assert estado.tela_ativa == "genres"


def test_admin_troca_a_musica_na_hora(servico_no_player):
    escolhida = servico_no_player.obter_estado().opcoes_musicas[2].id_musica

    estado = servico_no_player.votar_musica(escolhida, "admin", is_admin=True)

    assert estado.evento_rodada == "admin_troca_instantanea"
    assert estado.musica_atual.id_musica == escolhida
    assert escolhida not in {m.id_musica for m in estado.opcoes_musicas}


def test_admin_pede_mais_musicas_e_o_efeito_e_imediato(servico_no_player):
    estado = servico_no_player.votar_mais_musicas_genero("admin", is_admin=True)

    assert estado.evento_rodada == "novas_musicas"
    assert estado.total_votos_rodada_player == 0


def test_fim_da_musica_toca_a_campea_e_zera_os_votos(servico_no_player, adapter):
    escolhida = servico_no_player.obter_estado().opcoes_musicas[0].id_musica
    for usuario in ("u1", "u2", "u3"):
        servico_no_player.votar_musica(escolhida, usuario)
    rodada_antes = servico_no_player.obter_estado().rodada_player_id

    estado = servico_no_player.finalizar_musica_atual("tv")

    assert estado.evento_rodada == "nova_faixa_iniciada"
    assert estado.musica_atual.id_musica == escolhida
    assert estado.proxima_musica_definida is None
    assert estado.total_votos_musicas == 0
    assert estado.rodada_player_id == rodada_antes + 1
    assert escolhida in adapter.enriquecidas  # pediu video_id/capa ao YouTube


def test_fim_da_musica_sem_votos_escolhe_uma_das_opcoes(servico_no_player):
    opcoes = {m.id_musica for m in servico_no_player.obter_estado().opcoes_musicas}

    estado = servico_no_player.finalizar_musica_atual("tv")

    assert estado.musica_atual.id_musica in opcoes


def test_falha_no_youtube_nao_derruba_o_fluxo(adapter_quebrado, repo):
    """Resiliência: se o adapter lançar exceção, a música continua tocável (sem video_id)."""
    servico = JukeboxService(adapter_quebrado, repo)
    servico.atualizar_celulares_conectados(3)
    genero = servico.obter_estado(incluir_generos=True).generos_exibidos[0].genero

    estado = servico.finalizar_votacao_genero(genero_forcado=genero, user_id="tv")

    assert estado.musica_atual is not None
    assert estado.musica_atual.video_id is None


# =========================================================================== #
# Quórum e tempo
# =========================================================================== #
def test_sem_celulares_conectados_usa_o_quorum_padrao(adapter, repo):
    servico = JukeboxService(adapter, repo)

    assert servico.obter_estado().usuarios_conectados == 10


def test_com_celulares_conectados_o_quorum_e_o_numero_deles(adapter, repo):
    servico = JukeboxService(adapter, repo)

    servico.atualizar_celulares_conectados(4)

    assert servico.obter_estado().usuarios_conectados == 4


def test_numero_negativo_de_celulares_vira_zero(adapter, repo):
    servico = JukeboxService(adapter, repo)

    servico.atualizar_celulares_conectados(-5)

    assert servico.obter_estado().celulares_conectados == 0


def test_fora_da_tela_do_player_o_tempo_da_musica_e_zero(servico):
    assert servico.obter_estado().tempo_atual_segundos == 0


def test_tempo_da_musica_acompanha_o_relogio(servico_no_player):
    # Simulamos que a música começou há 30 s, sem dormir de verdade:
    # teste com sleep() é lento e instável.
    servico_no_player._musica_iniciada_em = time.monotonic() - 30

    tempo = servico_no_player.obter_estado().tempo_atual_segundos

    assert 30 <= tempo <= 32


def test_tempo_da_musica_nunca_passa_da_duracao(servico_no_player):
    servico_no_player._musica_iniciada_em = time.monotonic() - 100_000

    estado = servico_no_player.obter_estado()

    assert estado.tempo_atual_segundos == estado.musica_atual.duracao_segundos


# =========================================================================== #
# Busca
# =========================================================================== #
def test_buscar_por_genero_devolve_as_mais_populares_primeiro(servico):
    resposta = servico.buscar_por_genero("rock", limit=3)

    assert resposta.fonte == "database"
    assert [m.popularidade for m in resposta.musicas] == [88, 84, 80]


def test_buscar_por_genero_com_variante_pagina_os_resultados(servico):
    resposta = servico.buscar_por_genero("rock", limit=3, variante=1)

    assert [m.popularidade for m in resposta.musicas] == [76, 72, 68]


def test_buscar_disponiveis_encontra_pelo_titulo_sem_diferenciar_maiusculas(servico):
    resposta = servico.buscar_disponiveis("ROCK SONG 12")

    assert resposta.fonte == "database"
    assert [m.titulo_musica for m in resposta.musicas] == ["Rock Song 12"]


def test_buscar_disponiveis_filtra_por_genero(servico):
    resposta = servico.buscar_disponiveis("song", genero="jazz")

    assert resposta.total_retornado > 0
    assert all("jazz" in m.generos for m in resposta.musicas)


@pytest.mark.parametrize(
    "pedido, esperado",
    [(0, 1), (-3, 1), (5, 5), (999, settings.YTMUSIC_SEARCH_LIMIT)],
)
def test_buscar_disponiveis_limita_a_quantidade_de_resultados(servico, pedido, esperado):
    resposta = servico.buscar_disponiveis("song", limit=pedido)

    assert resposta.limite_aplicado == esperado


def test_busca_sem_resultado_no_banco_cai_para_o_youtube(servico):
    resposta = servico.buscar_disponiveis("zzzz-nao-existe")

    assert resposta.fonte == "youtube_music"
    assert resposta.total_retornado == 0


# =========================================================================== #
# BUGS CONHECIDOS (xfail)
# =========================================================================== #
# `xfail(strict=True)` significa: "sei que este teste FALHA hoje por causa de um
# bug". Enquanto o bug existir, o pytest mostra "xfailed" e a suíte continua
# verde. Quando alguém corrigir o bug, o teste passa, o pytest acusa XPASS
# (erro, por causa do strict) e a pessoa remove o marcador. O teste descreve o
# comportamento CORRETO.
@pytest.mark.xfail(strict=True, reason="BUG: voto em gênero inexistente é aceito e conta para o quórum")
def test_voto_em_genero_inexistente_deve_ser_ignorado(servico):
    servico.obter_estado(incluir_generos=True)

    estado = servico.votar_genero("GENERO QUE NAO EXISTE", "u1")

    assert estado.total_votos_generos == 0


@pytest.mark.xfail(strict=True, reason="BUG: voto de player na tela de resultado muda a tela")
def test_voto_de_player_nao_deve_mudar_a_tela_de_resultado(servico):
    servico.atualizar_celulares_conectados(1)
    genero = servico.obter_estado(incluir_generos=True).generos_exibidos[0].genero
    servico.finalizar_votacao_genero(genero_forcado=genero, user_id="tv")
    assert servico.obter_estado().tela_ativa == "result"

    estado = servico.votar_mudar_genero("u1")

    assert estado.tela_ativa == "result"


@pytest.mark.xfail(strict=True, reason="BUG: resultado_votacao antigo nunca é limpo")
def test_resultado_da_votacao_antigo_some_ao_reabrir_os_generos(servico):
    genero = servico.obter_estado(incluir_generos=True).generos_exibidos[0].genero
    servico.finalizar_votacao_genero(genero_forcado=genero, user_id="tv")

    estado = servico.abrir_selecao_generos("tv")

    assert estado.resultado_votacao is None


@pytest.mark.xfail(strict=True, reason="BUG: quórum não é reavaliado quando um celular desconecta")
def test_quorum_e_reavaliado_quando_celular_desconecta(servico_no_player):
    escolhida = servico_no_player.obter_estado().opcoes_musicas[0].id_musica
    servico_no_player.votar_musica(escolhida, "u1")

    servico_no_player.atualizar_celulares_conectados(1)  # 2 celulares caíram

    assert servico_no_player.obter_estado().proxima_musica_definida is not None


@pytest.mark.xfail(strict=True, reason="BUG: voto absoluto do admin é zerado se outro usuário cancelar")
def test_voto_absoluto_do_admin_sobrevive_ao_cancelamento_de_outro(servico):
    cards = servico.obter_estado(incluir_generos=True).generos_exibidos
    a, b = cards[0].genero, cards[1].genero
    servico.votar_genero(b, "u1")
    servico.votar_genero(a, "admin", is_admin=True)

    estado = servico.cancelar_voto_genero("u1")

    card = next(c for c in estado.generos_exibidos if c.genero == a)
    assert card.votos >= estado.usuarios_conectados
