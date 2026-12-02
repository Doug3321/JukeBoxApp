"""Serviço principal da JukeBox.

Arquitetura de dados:
- Fonte oficial das músicas e gêneros: `MusicaRepository` (banco relacional MySQL / CSV do Spotify,
  totalmente integrado ao CRUD do Dashboard ADM).
- `MusicProviderAdapter` (`YouTubeMusicAdapter`): enriquece a faixa em reprodução / vencedora
  com `video_id` (áudio real) e `capa_url` usando busca rápida (`limit=1` + cache TTL).

Regras da Tela 1:
- Opções 1..4: músicas cadastradas no banco para o gênero atual (excluindo sempre a que está tocando).
- Opção 5: "Mais Músicas do Gênero".
- Quando o total de votos da rodada atinge `usuarios_conectados`:
  - Se "Mais Músicas do Gênero" tiver mais votos que o total das músicas 1..4:
    sorteia 4 novas músicas do gênero no banco (sem cortar a atual) e reseta os votos.
  - Caso contrário, a música campeã entre 1..4 fica definida como próxima e
    aguarda a música atual terminar para começar a tocar.

Regras da Tela 2:
- Sorteia 7 gêneros aleatórios cadastrados no banco com uma música destaque de cada gênero.
- Opção 8 ("Mais Gêneros") sorteia 7 novos gêneros diferentes dos atuais.
"""
import logging
import random
import time

from app.adapters.music_provider_adapter import MusicProviderAdapter
from app.core.config import settings
from app.entities import Musica
from app.repositories.musica_repository import MusicaRepository
from app.schemas.jukebox_schema import (
    BuscaYoutubeResponseDTO,
    GeneroCardDTO,
    JukeboxStateDTO,
    MeuVotoDTO,
    MusicaJukeboxDTO,
    ResultadoVotacaoDTO,
)

logger = logging.getLogger(__name__)

USUARIOS_CONECTADOS_PADRAO = 10

# Pool de gêneros fortes/clássicos cadastrados no banco (sempre 4 sorteados na Tela 2)
GENEROS_FORTES = {
    "rock",
    "reggae",
    "pop",
    "hip-hop",
    "metal",
    "funk",
    "sertanejo",
    "mpb",
    "samba",
    "pagode",
    "forro",
    "electronic",
    "jazz",
    "classical",
    "r-n-b",
    "reggaeton",
}

QTD_GENEROS_FORTES = 4
QTD_GENEROS_SECUNDARIOS = 3

CORES_GENERO = [
    "#00B0FF",
    "#22C55E",
    "#F59E0B",
    "#A855F7",
    "#EF4444",
    "#EC4899",
    "#38BDF8",
    "#10B981",
    "#06B6D4",
    "#F43F5E",
    "#D97706",
    "#6366F1",
    "#EAB308",
    "#F97316",
]

CORES_FIXAS = {
    "ROCK": "#00B0FF",
    "REGGAE": "#22C55E",
    "HIP-HOP": "#A855F7",
    "RAP": "#F59E0B",
    "METAL": "#EF4444",
    "FUNK": "#EC4899",
    "CLASSICAL": "#38BDF8",
    "MPB": "#10B981",
    "ELECTRONIC": "#06B6D4",
    "POP": "#F43F5E",
    "SERTANEJO": "#D97706",
    "JAZZ": "#6366F1",
    "SAMBA": "#EAB308",
    "FORRO": "#F97316",
}


def _cor_para_genero(nome: str) -> str:
    chave = nome.strip().upper()
    if chave in CORES_FIXAS:
        return CORES_FIXAS[chave]
    indice = sum(ord(ch) for ch in chave) % len(CORES_GENERO)
    return CORES_GENERO[indice]


def _formatar_nome_genero(nome: str) -> str:
    return nome.strip().replace("-", " ").upper()


def _to_dto(musica: Musica, genero_atual: str | None = None) -> MusicaJukeboxDTO:
    genero_raw = (genero_atual or (musica.generos[0] if musica.generos else "rock")).strip().lower()
    genero_display = _formatar_nome_genero(genero_raw)
    cor = _cor_para_genero(genero_raw)
    nota = round(min(9.9, max(5.5, 5.0 + (musica.popularidade / 20.0))), 1)

    subgeneros = [
        _formatar_nome_genero(g).title()
        for g in musica.generos
        if g.strip().lower() != genero_raw
    ][:3]

    return MusicaJukeboxDTO(
        id_musica=musica.id_musica,
        titulo_musica=musica.titulo_musica,
        artistas=musica.artistas,
        nome_album=musica.nome_album,
        generos=musica.generos or [genero_raw],
        subgeneros=subgeneros,
        duracao_ms=musica.duracao_ms,
        duracao_segundos=max(1, musica.duracao_ms // 1000),
        popularidade=musica.popularidade,
        nota_classificacao=f"{nota:.1f}",
        classificacao="16+" if musica.improprio else "Livre",
        improprio=musica.improprio,
        video_id=musica.video_id,
        capa_url=musica.capa_url,
        cor_genero=cor,
        fonte=musica.fonte,
    )


class JukeboxService:
    def __init__(
        self,
        music_adapter: MusicProviderAdapter,
        musica_repo: MusicaRepository | None = None,
        usuarios_conectados: int = USUARIOS_CONECTADOS_PADRAO,
    ):
        self.music_adapter = music_adapter
        self.musica_repo = musica_repo
        self._usuarios_conectados: int = usuarios_conectados
        self._celulares_conectados: int = 0
        self._tela_ativa: str = "genres"
        self._rodada_player_id: int = 1
        self._rodada_genero_id: int = 1
        self._genero_atual: str = "rock"
        self._musica_atual: Musica | None = None
        self._musica_iniciada_em: float | None = None
        self._proxima_musica_definida: Musica | None = None
        self._opcoes_atuais: list[Musica] = []
        self._votos_musicas: dict[str, int] = {}
        self._votos_mais_musicas: int = 0
        self._votos_mudar_genero: int = 0
        self._votos_usuario_player: dict[str, tuple[str, str]] = {}
        self._generos_sorteados: list[tuple[str, Musica]] = []
        self._votos_generos: dict[str, int] = {}
        self._votos_mais_generos: int = 0
        self._votos_usuario_genero: dict[str, tuple[str, str]] = {}
        self._sim_seq: int = 0
        self._resultado_votacao: ResultadoVotacaoDTO | None = None

    def _enriquecer_com_youtube(self, musica: Musica | None) -> Musica | None:
        if musica is None:
            return None
        try:
            return self.music_adapter.enriquecer_musica(musica)
        except Exception as exc:
            logger.warning(
                "Não foi possível enriquecer '%s' no YouTube Music (%s); mantendo dados do banco.",
                musica.titulo_musica,
                exc,
            )
            return musica

    def _listar_musicas_banco_por_genero(self, genero: str) -> list[Musica]:
        if not self.musica_repo:
            return []
        g = genero.strip().lower()
        g_hifen = g.replace(" ", "-")
        todas = self.musica_repo.listar_todas()
        filtradas = [
            m
            for m in todas
            if any(mg.lower() in (g, g_hifen) for mg in m.generos)
        ]
        if not filtradas:
            filtradas = [
                m for m in todas if any(g in mg.lower() for mg in m.generos)
            ]
        return sorted(filtradas, key=lambda m: m.popularidade, reverse=True)

    def _listar_generos_validos_banco(self) -> list[str]:
        """Retorna todos os gêneros do banco que possuem pelo menos 5 músicas cadastradas."""
        if not self.musica_repo:
            return []
        contagem: dict[str, int] = {}
        for m in self.musica_repo.listar_todas():
            for g in m.generos:
                chave = g.strip().lower()
                if chave:
                    contagem[chave] = contagem.get(chave, 0) + 1
        validos = [g for g, total in contagem.items() if total >= 5]
        return sorted(validos) if validos else sorted(contagem.keys())

    def buscar_disponiveis(
        self,
        query: str,
        limit: int = 5,
        genero: str | None = None,
    ) -> BuscaYoutubeResponseDTO:
        """Busca músicas no banco de dados (e opcionalmente no YouTube Music se solicitado)."""
        limite_seguro = max(1, min(limit, settings.YTMUSIC_SEARCH_LIMIT))
        musicas = self._buscar_no_banco(query=query, genero=genero, limit=limite_seguro)
        fonte = "database"

        if not musicas:
            try:
                musicas = self.music_adapter.buscar_musicas(
                    query=query,
                    limit=limite_seguro,
                    genero=genero,
                )
                fonte = "youtube_music"
            except Exception as exc:
                logger.warning("Falha na busca YouTube Music (%s).", exc)

        return BuscaYoutubeResponseDTO(
            query=query,
            limite_aplicado=limite_seguro,
            total_retornado=len(musicas),
            fonte=fonte,
            musicas=[_to_dto(m, genero) for m in musicas],
        )

    def buscar_por_genero(
        self,
        genero: str,
        limit: int = 5,
        variante: int = 0,
    ) -> BuscaYoutubeResponseDTO:
        limite_seguro = max(1, min(limit, settings.YTMUSIC_SEARCH_LIMIT))
        musicas_banco = self._listar_musicas_banco_por_genero(genero)
        if musicas_banco:
            inicio = (variante * limite_seguro) % max(1, len(musicas_banco))
            fatia = musicas_banco[inicio : inicio + limite_seguro]
            return BuscaYoutubeResponseDTO(
                query=genero,
                limite_aplicado=limite_seguro,
                total_retornado=len(fatia),
                fonte="database",
                musicas=[_to_dto(m, genero) for m in fatia],
            )

        musicas = self.music_adapter.buscar_por_genero(
            genero=genero,
            limit=limite_seguro,
            variante=variante,
        )
        return BuscaYoutubeResponseDTO(
            query=genero,
            limite_aplicado=limite_seguro,
            total_retornado=len(musicas),
            fonte="youtube_music",
            musicas=[_to_dto(m, genero) for m in musicas],
        )

    def _buscar_no_banco(
        self,
        query: str,
        genero: str | None,
        limit: int,
    ) -> list[Musica]:
        if not self.musica_repo:
            return []
        todas = self.musica_repo.listar_todas()
        q = query.strip().lower()
        g = (genero or "").strip().lower()

        filtradas = todas
        if g:
            filtradas = [m for m in filtradas if any(g in mg.lower() for mg in m.generos)]
        if q:
            filtradas = [
                m
                for m in filtradas
                if q in m.titulo_musica.lower()
                or any(q in a.lower() for a in m.artistas)
                or q in m.nome_album.lower()
            ]
        return sorted(filtradas, key=lambda m: m.popularidade, reverse=True)[:limit]

    def _garantir_estado_carregado(self) -> None:
        if self._tela_ativa == "genres":
            if not self._generos_sorteados:
                self._generos_sorteados = self._sortear_sete_generos_do_banco(evitar_atuais=False)
            return
        if self._musica_atual is None or not self._opcoes_atuais:
            self._carregar_genero(self._genero_atual)

    def _garantir_player_carregado(self) -> None:
        if self._musica_atual is None or not self._opcoes_atuais:
            self._carregar_genero(self._genero_atual)

    def _quorum_atual(self) -> int:
        """Usa a quantidade real de celulares conectados via WS; se 0, mantém padrão de simulação."""
        return self._celulares_conectados if self._celulares_conectados > 0 else self._usuarios_conectados

    def atualizar_celulares_conectados(self, quantidade: int) -> None:
        self._celulares_conectados = max(0, quantidade)

    def _proximo_id_simulado(self) -> str:
        self._sim_seq += 1
        return f"sim-{self._sim_seq}"

    def _recomputar_votos_player(self) -> None:
        votos_musicas: dict[str, int] = {}
        votos_mais = 0
        votos_mudar = 0
        for tipo, valor in self._votos_usuario_player.values():
            if tipo == "track":
                votos_musicas[valor] = votos_musicas.get(valor, 0) + 1
            elif tipo == "more_tracks":
                votos_mais += 1
            elif tipo == "change_genre":
                votos_mudar += 1
        self._votos_musicas = votos_musicas
        self._votos_mais_musicas = votos_mais
        self._votos_mudar_genero = votos_mudar

    def _recomputar_votos_genero(self) -> None:
        votos_generos: dict[str, int] = {}
        votos_mais = 0
        for tipo, valor in self._votos_usuario_genero.values():
            if tipo == "genre":
                votos_generos[valor] = votos_generos.get(valor, 0) + 1
            elif tipo == "more_genres":
                votos_mais += 1
        self._votos_generos = votos_generos
        self._votos_mais_generos = votos_mais

    def _resetar_votos_player(self) -> None:
        self._votos_usuario_player = {}
        self._votos_musicas = {}
        self._votos_mais_musicas = 0
        self._votos_mudar_genero = 0
        self._rodada_player_id += 1

    def _resetar_votos_genero(self) -> None:
        self._votos_usuario_genero = {}
        self._votos_generos = {}
        self._votos_mais_generos = 0
        self._rodada_genero_id += 1

    def _total_votos_musicas(self) -> int:
        return sum(self._votos_musicas.values())

    def _total_votos_rodada_player(self) -> int:
        return self._total_votos_musicas() + self._votos_mais_musicas + self._votos_mudar_genero

    def _total_votos_rodada_genero(self) -> int:
        return sum(self._votos_generos.values()) + self._votos_mais_generos

    def _sortear_opcoes_do_banco(
        self,
        genero: str,
        excluir_ids: set[str],
        titulo_atual: str = "",
        quantidade: int = 4,
    ) -> list[Musica]:
        candidatas = self._listar_musicas_banco_por_genero(genero)
        if not candidatas:
            return []

        # Trabalha prioritariamente com o top 60 mais populares do gênero para músicas reconhecíveis
        pool_popular = candidatas[: min(60, len(candidatas))]
        elegiveis = [
            m
            for m in pool_popular
            if m.id_musica not in excluir_ids
            and m.titulo_musica.strip().lower() != titulo_atual.strip().lower()
        ]
        if len(elegiveis) < quantidade:
            elegiveis = [
                m
                for m in candidatas
                if m.id_musica not in excluir_ids
                and m.titulo_musica.strip().lower() != titulo_atual.strip().lower()
            ]
        if len(elegiveis) < quantidade:
            elegiveis = [
                m
                for m in candidatas
                if m.titulo_musica.strip().lower() != titulo_atual.strip().lower()
            ]

        if len(elegiveis) <= quantidade:
            return elegiveis[:quantidade]
        return random.sample(elegiveis, quantidade)

    def _carregar_genero(self, genero: str, faixa_inicial: Musica | None = None) -> None:
        self._genero_atual = genero.strip().lower().replace(" ", "-")
        self._proxima_musica_definida = None

        musicas_banco = self._listar_musicas_banco_por_genero(self._genero_atual)
        if not musicas_banco:
            # Fallback para o adapter apenas se o banco estiver vazio
            musicas_banco = self.music_adapter.buscar_por_genero(self._genero_atual, limit=5)

        if faixa_inicial is not None:
            escolhida = faixa_inicial
        elif musicas_banco:
            # Escolhe entre as 10 mais populares do gênero no banco
            top_pool = musicas_banco[: min(10, len(musicas_banco))]
            escolhida = random.choice(top_pool)
        else:
            escolhida = None

        self._musica_atual = self._enriquecer_com_youtube(escolhida)
        excluir = {self._musica_atual.id_musica} if self._musica_atual else set()
        titulo_atual = self._musica_atual.titulo_musica if self._musica_atual else ""

        if self.musica_repo and self._listar_musicas_banco_por_genero(self._genero_atual):
            self._opcoes_atuais = self._sortear_opcoes_do_banco(
                self._genero_atual,
                excluir_ids=excluir,
                titulo_atual=titulo_atual,
                quantidade=4,
            )
        else:
            self._opcoes_atuais = [
                m for m in musicas_banco if m.id_musica not in excluir
            ][:4]

        self._resetar_votos_player()

    def _gerar_novas_musicas_do_genero(self) -> None:
        """Sorteia 4 novas músicas do gênero atual direto do banco e reseta os votos."""
        excluir = {m.id_musica for m in self._opcoes_atuais}
        if self._musica_atual:
            excluir.add(self._musica_atual.id_musica)
        titulo_atual = self._musica_atual.titulo_musica if self._musica_atual else ""

        novas = self._sortear_opcoes_do_banco(
            self._genero_atual,
            excluir_ids=excluir,
            titulo_atual=titulo_atual,
            quantidade=4,
        )
        if not novas and not self.musica_repo:
            novas = [
                m
                for m in self.music_adapter.buscar_por_genero(self._genero_atual, limit=8, variante=1)
                if m.id_musica not in excluir
            ][:4]

        if novas:
            self._opcoes_atuais = novas[:4]
        self._proxima_musica_definida = None
        self._resetar_votos_player()

    @staticmethod
    def _escolher_com_desempate_aleatorio(opcoes: list, obter_votos):
        """Escolhe a opção com mais votos; em empate (ou sem votos), sorteia aleatoriamente."""
        if not opcoes:
            return None
        maior_votos = max(obter_votos(item) for item in opcoes)
        empatadas = [item for item in opcoes if obter_votos(item) == maior_votos]
        return random.choice(empatadas)

    def _avaliar_quorum_player(self) -> str | None:
        """Aplica a regra de quórum total da Tela 1."""
        quorum = self._quorum_atual()
        if self._total_votos_rodada_player() < quorum:
            return None

        total_musicas = self._total_votos_musicas()

        if self._votos_mudar_genero > total_musicas and self._votos_mudar_genero >= self._votos_mais_musicas:
            self._tela_ativa = "genres"
            self._resetar_votos_player()
            self._resetar_votos_genero()
            self._generos_sorteados = self._sortear_sete_generos_do_banco(evitar_atuais=False)
            return "mudar_genero"

        if self._votos_mais_musicas > total_musicas:
            self._gerar_novas_musicas_do_genero()
            return "novas_musicas"

        if self._opcoes_atuais:
            campea = self._escolher_com_desempate_aleatorio(
                self._opcoes_atuais,
                lambda m: self._votos_musicas.get(m.id_musica, 0),
            )
            self._proxima_musica_definida = campea
            return "campea_definida"

        return None

    def _sortear_sete_generos_do_banco(self, evitar_atuais: bool = False) -> list[tuple[str, Musica]]:
        """Sorteia 7 gêneros do banco: sempre 4 fortes/clássicos + 3 secundários."""
        todos_generos = self._listar_generos_validos_banco()
        if not todos_generos:
            return []

        atuais = {g for g, _ in self._generos_sorteados} if evitar_atuais else set()

        fortes_disponiveis = [g for g in todos_generos if g in GENEROS_FORTES]
        secundarios_disponiveis = [g for g in todos_generos if g not in GENEROS_FORTES]

        fortes_novos = [g for g in fortes_disponiveis if g not in atuais]
        if len(fortes_novos) < QTD_GENEROS_FORTES:
            fortes_novos = fortes_disponiveis

        secundarios_novos = [g for g in secundarios_disponiveis if g not in atuais]
        if len(secundarios_novos) < QTD_GENEROS_SECUNDARIOS:
            secundarios_novos = secundarios_disponiveis

        escolhidos_fortes = random.sample(
            fortes_novos,
            min(QTD_GENEROS_FORTES, len(fortes_novos)),
        )
        escolhidos_secundarios = random.sample(
            secundarios_novos,
            min(QTD_GENEROS_SECUNDARIOS, len(secundarios_novos)),
        )

        # Completa até 7 caso o banco de teste tenha poucos gêneros
        escolhidos = escolhidos_fortes + escolhidos_secundarios
        if len(escolhidos) < 7:
            restantes = [g for g in todos_generos if g not in escolhidos]
            escolhidos.extend(random.sample(restantes, min(7 - len(escolhidos), len(restantes))))

        resultado: list[tuple[str, Musica]] = []
        for g in escolhidos:
            faixas = self._listar_musicas_banco_por_genero(g)
            if faixas:
                destaque = random.choice(faixas[: min(5, len(faixas))])
                resultado.append((g, destaque))
        return resultado

    def _montar_cards_generos(self, garantir: bool = False) -> list[GeneroCardDTO]:
        if garantir and not self._generos_sorteados:
            self._generos_sorteados = self._sortear_sete_generos_do_banco(evitar_atuais=False)

        cards: list[GeneroCardDTO] = []
        for idx, (g_raw, musica) in enumerate(self._generos_sorteados, start=1):
            nome_display = _formatar_nome_genero(g_raw)
            cards.append(
                GeneroCardDTO(
                    numero=idx,
                    id=musica.id_musica,
                    genero=nome_display,
                    cor=_cor_para_genero(g_raw),
                    musica=musica.titulo_musica,
                    artista=", ".join(musica.artistas),
                    album=musica.nome_album,
                    video_id=musica.video_id,
                    capa_url=musica.capa_url,
                    votos=self._votos_generos.get(nome_display, 0),
                )
            )
        return cards

    def _obter_meu_voto_player(self, user_id: str | None) -> MeuVotoDTO | None:
        if not user_id or user_id not in self._votos_usuario_player:
            return None
        tipo, valor = self._votos_usuario_player[user_id]
        if tipo == "more_tracks":
            return MeuVotoDTO(tipo=tipo, valor=valor, label="5 · Mais Músicas do Gênero")
        if tipo == "change_genre":
            return MeuVotoDTO(tipo=tipo, valor=valor, label="6 · Mudar Gênero")
        for idx, musica in enumerate(self._opcoes_atuais, start=1):
            if musica.id_musica == valor:
                return MeuVotoDTO(
                    tipo="track",
                    valor=valor,
                    label=f"{idx} · {musica.titulo_musica}",
                )
        return MeuVotoDTO(tipo=tipo, valor=valor, label="Voto registrado")

    def _obter_meu_voto_genero(self, user_id: str | None) -> MeuVotoDTO | None:
        if not user_id or user_id not in self._votos_usuario_genero:
            return None
        tipo, valor = self._votos_usuario_genero[user_id]
        if tipo == "more_genres":
            return MeuVotoDTO(tipo=tipo, valor=valor, label="8 · Mais Gêneros")
        for idx, (g_raw, _) in enumerate(self._generos_sorteados, start=1):
            nome = _formatar_nome_genero(g_raw)
            if nome == valor:
                return MeuVotoDTO(tipo="genre", valor=valor, label=f"{idx} · {nome}")
        return MeuVotoDTO(tipo="genre", valor=valor, label=valor)

    def _tempo_atual_musica_segundos(self) -> int:
        """Retorna o segundo exato da faixa atual para sincronizar novos PCs e F5 (estilo rádio)."""
        if (
            self._musica_atual is None
            or self._musica_iniciada_em is None
            or self._tela_ativa != "player"
        ):
            return 0
        decorrido = max(0, int(time.monotonic() - self._musica_iniciada_em))
        duracao = max(1, self._musica_atual.duracao_ms // 1000)
        return min(duracao, decorrido)

    def _montar_estado(
        self,
        incluir_generos: bool = False,
        evento_rodada: str | None = None,
        user_id: str | None = None,
    ) -> JukeboxStateDTO:
        self._garantir_estado_carregado()
        garantir_generos = incluir_generos or self._tela_ativa == "genres"
        generos_cards = self._montar_cards_generos(garantir=garantir_generos)
        quorum = self._quorum_atual()
        total_votos_musicas = self._total_votos_musicas()
        total_votos_rodada = self._total_votos_rodada_player()
        total_votos_generos = sum(self._votos_generos.values())
        total_rodada_genero = self._total_votos_rodada_genero()

        return JukeboxStateDTO(
            tela_ativa=self._tela_ativa,
            usuarios_conectados=quorum,
            celulares_conectados=self._celulares_conectados,
            rodada_player_id=self._rodada_player_id,
            rodada_genero_id=self._rodada_genero_id,
            genero_atual=_formatar_nome_genero(self._genero_atual),
            tempo_atual_segundos=self._tempo_atual_musica_segundos(),
            musica_atual=(
                _to_dto(self._musica_atual, self._genero_atual)
                if self._musica_atual
                else None
            ),
            proxima_musica_definida=(
                _to_dto(self._proxima_musica_definida, self._genero_atual)
                if self._proxima_musica_definida
                else None
            ),
            opcoes_musicas=[_to_dto(m, self._genero_atual) for m in self._opcoes_atuais],
            total_votos_musicas=total_votos_musicas,
            votos_mais_musicas=self._votos_mais_musicas,
            votos_mudar_genero=self._votos_mudar_genero,
            total_votos_rodada_player=total_votos_rodada,
            total_votos_generos=total_votos_generos,
            votos_mais_generos=self._votos_mais_generos,
            todos_votaram_genero=total_rodada_genero >= quorum,
            evento_rodada=evento_rodada,
            meu_voto_player=self._obter_meu_voto_player(user_id),
            meu_voto_genero=self._obter_meu_voto_genero(user_id),
            generos_exibidos=generos_cards,
            resultado_votacao=self._resultado_votacao,
        )

    def obter_estado(
        self,
        incluir_generos: bool = False,
        user_id: str | None = None,
    ) -> JukeboxStateDTO:
        return self._montar_estado(incluir_generos=incluir_generos, user_id=user_id)

    def definir_tela_ativa(self, tela: str, user_id: str | None = None) -> JukeboxStateDTO:
        self._tela_ativa = tela
        if tela == "genres" and not self._generos_sorteados:
            self._generos_sorteados = self._sortear_sete_generos_do_banco(evitar_atuais=False)
        if tela == "player" and self._musica_atual is not None and self._musica_iniciada_em is None:
            self._musica_iniciada_em = time.monotonic()
        return self._montar_estado(incluir_generos=(tela == "genres"), user_id=user_id)

    def abrir_selecao_generos(self, user_id: str | None = None) -> JukeboxStateDTO:
        self._tela_ativa = "genres"
        self._musica_iniciada_em = None
        self._resetar_votos_genero()
        self._generos_sorteados = self._sortear_sete_generos_do_banco(evitar_atuais=False)
        return self._montar_estado(incluir_generos=True, user_id=user_id)

    def votar_musica(
        self,
        id_musica: str,
        user_id: str | None = None,
        is_admin: bool = False,
    ) -> JukeboxStateDTO:
        self._garantir_player_carregado()

        # Voto absoluto do Administrador: troca a música tocando INSTANTANEAMENTE
        if is_admin:
            escolhida = next((m for m in self._opcoes_atuais if m.id_musica == id_musica), None)
            if escolhida is not None:
                self._musica_atual = self._enriquecer_com_youtube(escolhida)
                self._musica_iniciada_em = time.monotonic()
                self._proxima_musica_definida = None
                self._tela_ativa = "player"
                excluir = {self._musica_atual.id_musica}
                if self.musica_repo and self._listar_musicas_banco_por_genero(self._genero_atual):
                    self._opcoes_atuais = self._sortear_opcoes_do_banco(
                        self._genero_atual,
                        excluir_ids=excluir,
                        titulo_atual=self._musica_atual.titulo_musica,
                        quantidade=4,
                    )
                else:
                    self._opcoes_atuais = [
                        m for m in self._opcoes_atuais if m.id_musica != self._musica_atual.id_musica
                    ][:4]
                self._resetar_votos_player()
                return self._montar_estado(
                    evento_rodada="admin_troca_instantanea",
                    user_id=user_id,
                )

        if self._proxima_musica_definida is not None:
            return self._montar_estado(evento_rodada="campea_definida", user_id=user_id)

        chave = user_id or self._proximo_id_simulado()
        if user_id and user_id in self._votos_usuario_player:
            return self._montar_estado(user_id=user_id)

        ids_validos = {m.id_musica for m in self._opcoes_atuais}
        if id_musica in ids_validos:
            self._votos_usuario_player[chave] = ("track", id_musica)
            self._recomputar_votos_player()

        evento = self._avaliar_quorum_player()
        return self._montar_estado(
            incluir_generos=(self._tela_ativa == "genres"),
            evento_rodada=evento,
            user_id=user_id,
        )

    def votar_mais_musicas_genero(
        self,
        user_id: str | None = None,
        is_admin: bool = False,
    ) -> JukeboxStateDTO:
        self._garantir_player_carregado()

        # Voto absoluto do Administrador: gera 4 novas músicas do gênero na hora
        if is_admin:
            self._gerar_novas_musicas_do_genero()
            return self._montar_estado(evento_rodada="novas_musicas", user_id=user_id)

        if self._proxima_musica_definida is not None:
            return self._montar_estado(evento_rodada="campea_definida", user_id=user_id)

        chave = user_id or self._proximo_id_simulado()
        if user_id and user_id in self._votos_usuario_player:
            return self._montar_estado(user_id=user_id)

        self._votos_usuario_player[chave] = ("more_tracks", "more_tracks")
        self._recomputar_votos_player()

        evento = self._avaliar_quorum_player()
        return self._montar_estado(
            incluir_generos=(self._tela_ativa == "genres"),
            evento_rodada=evento,
            user_id=user_id,
        )

    def votar_mudar_genero(
        self,
        user_id: str | None = None,
        is_admin: bool = False,
    ) -> JukeboxStateDTO:
        self._garantir_player_carregado()

        # Voto absoluto do Administrador: abre a Tela 2 de gêneros imediatamente
        if is_admin:
            self._tela_ativa = "genres"
            self._resetar_votos_player()
            self._resetar_votos_genero()
            self._generos_sorteados = self._sortear_sete_generos_do_banco(evitar_atuais=False)
            return self._montar_estado(
                incluir_generos=True,
                evento_rodada="mudar_genero",
                user_id=user_id,
            )

        if self._proxima_musica_definida is not None:
            return self._montar_estado(evento_rodada="campea_definida", user_id=user_id)

        chave = user_id or self._proximo_id_simulado()
        if user_id and user_id in self._votos_usuario_player:
            return self._montar_estado(user_id=user_id)

        self._votos_usuario_player[chave] = ("change_genre", "change_genre")
        self._recomputar_votos_player()

        evento = self._avaliar_quorum_player()
        return self._montar_estado(
            incluir_generos=(self._tela_ativa == "genres"),
            evento_rodada=evento,
            user_id=user_id,
        )

    def cancelar_voto_player(self, user_id: str) -> JukeboxStateDTO:
        """Permite ao usuário desistir do voto na Tela 1 antes da próxima música começar."""
        self._garantir_estado_carregado()
        if user_id in self._votos_usuario_player:
            del self._votos_usuario_player[user_id]
            self._recomputar_votos_player()
            if (
                self._proxima_musica_definida is not None
                and self._total_votos_rodada_player() < self._quorum_atual()
            ):
                self._proxima_musica_definida = None
            return self._montar_estado(evento_rodada="voto_cancelado", user_id=user_id)
        return self._montar_estado(user_id=user_id)

    def finalizar_musica_atual(self, user_id: str | None = None) -> JukeboxStateDTO:
        self._garantir_player_carregado()
        if not self._opcoes_atuais and not self._proxima_musica_definida:
            return self._montar_estado(user_id=user_id)

        escolhida = self._proxima_musica_definida
        if escolhida is None:
            if self._votos_mais_musicas > self._total_votos_musicas():
                self._gerar_novas_musicas_do_genero()
                escolhida = random.choice(self._opcoes_atuais) if self._opcoes_atuais else None
            else:
                escolhida = self._escolher_com_desempate_aleatorio(
                    self._opcoes_atuais,
                    lambda m: self._votos_musicas.get(m.id_musica, 0),
                )

        if escolhida is None:
            return self._montar_estado(user_id=user_id)

        # Enriquece a música campeã com video_id + capa do YouTube Music antes de começar a tocar
        self._musica_atual = self._enriquecer_com_youtube(escolhida)
        self._musica_iniciada_em = time.monotonic()
        self._proxima_musica_definida = None
        self._tela_ativa = "player"

        excluir = {self._musica_atual.id_musica}
        if self.musica_repo and self._listar_musicas_banco_por_genero(self._genero_atual):
            self._opcoes_atuais = self._sortear_opcoes_do_banco(
                self._genero_atual,
                excluir_ids=excluir,
                titulo_atual=self._musica_atual.titulo_musica,
                quantidade=4,
            )
        else:
            self._opcoes_atuais = [
                m for m in self._opcoes_atuais if m.id_musica != self._musica_atual.id_musica
            ][:4]

        self._resetar_votos_player()
        return self._montar_estado(evento_rodada="nova_faixa_iniciada", user_id=user_id)

    def votar_genero(
        self,
        genero: str,
        user_id: str | None = None,
        is_admin: bool = False,
    ) -> JukeboxStateDTO:
        chave_genero = _formatar_nome_genero(genero)

        # Voto absoluto do Administrador: garante maioria absoluta imediata para o gênero escolhido
        if is_admin:
            maior_atual = max(self._votos_generos.values(), default=0)
            votos_absolutos = max(self._quorum_atual(), maior_atual + 1)
            self._votos_generos[chave_genero] = votos_absolutos
            chave_user = user_id or "admin"
            self._votos_usuario_genero[chave_user] = ("genre", chave_genero)
            estado = self._montar_estado(
                incluir_generos=True,
                evento_rodada="admin_voto_absoluto",
                user_id=user_id,
            )
            estado.todos_votaram_genero = True
            return estado

        chave_user = user_id or self._proximo_id_simulado()
        if user_id and user_id in self._votos_usuario_genero:
            return self._montar_estado(incluir_generos=True, user_id=user_id)

        if self._total_votos_rodada_genero() < self._quorum_atual():
            self._votos_usuario_genero[chave_user] = ("genre", chave_genero)
            self._recomputar_votos_genero()
        return self._montar_estado(incluir_generos=True, user_id=user_id)

    def votar_mais_generos(self, user_id: str | None = None) -> JukeboxStateDTO:
        chave_user = user_id or self._proximo_id_simulado()
        if user_id and user_id in self._votos_usuario_genero:
            return self._montar_estado(incluir_generos=True, user_id=user_id)

        if self._total_votos_rodada_genero() < self._quorum_atual():
            self._votos_usuario_genero[chave_user] = ("more_genres", "more_genres")
            self._recomputar_votos_genero()

        if (
            self._total_votos_rodada_genero() >= self._quorum_atual()
            and self._votos_mais_generos > sum(self._votos_generos.values())
        ):
            self._resetar_votos_genero()
            self._generos_sorteados = self._sortear_sete_generos_do_banco(evitar_atuais=True)
            return self._montar_estado(
                incluir_generos=True,
                evento_rodada="novos_generos",
                user_id=user_id,
            )
        return self._montar_estado(incluir_generos=True, user_id=user_id)

    def cancelar_voto_genero(self, user_id: str) -> JukeboxStateDTO:
        """Permite ao usuário desistir do voto na Tela 2 enquanto a contagem estiver aberta."""
        if user_id in self._votos_usuario_genero:
            del self._votos_usuario_genero[user_id]
            self._recomputar_votos_genero()
            return self._montar_estado(
                incluir_generos=True,
                evento_rodada="voto_cancelado",
                user_id=user_id,
            )
        return self._montar_estado(incluir_generos=True, user_id=user_id)

    def proxima_pagina_generos(self, user_id: str | None = None) -> JukeboxStateDTO:
        self._tela_ativa = "genres"
        self._resetar_votos_genero()
        self._generos_sorteados = self._sortear_sete_generos_do_banco(evitar_atuais=True)
        return self._montar_estado(
            incluir_generos=True,
            evento_rodada="novos_generos",
            user_id=user_id,
        )

    def finalizar_votacao_genero(
        self,
        genero_forcado: str | None = None,
        user_id: str | None = None,
    ) -> JukeboxStateDTO:
        cards = self._montar_cards_generos(garantir=True)
        if not cards:
            return self._montar_estado(user_id=user_id)

        total_votos = sum(c.votos for c in cards)
        if genero_forcado:
            alvo = _formatar_nome_genero(genero_forcado)
            vencedor = next((c for c in cards if c.genero == alvo), cards[0])
        else:
            vencedor = self._escolher_com_desempate_aleatorio(cards, lambda c: c.votos)

        par_vencedor = next(
            ((g, m) for g, m in self._generos_sorteados if _formatar_nome_genero(g) == vencedor.genero),
            (vencedor.genero.lower(), None),
        )
        genero_raw, faixa_banco = par_vencedor
        faixa_enriquecida = self._enriquecer_com_youtube(faixa_banco) if faixa_banco else None

        self._resultado_votacao = ResultadoVotacaoDTO(
            genero_escolhido=vencedor.genero,
            cor_genero=vencedor.cor,
            musica_escolhida=vencedor.musica,
            artista=vencedor.artista,
            album=vencedor.album,
            votos_vencedor=vencedor.votos,
            total_votos=max(total_votos, vencedor.votos),
            capa_url=faixa_enriquecida.capa_url if faixa_enriquecida else vencedor.capa_url,
        )

        self._resetar_votos_genero()
        self._tela_ativa = "result"
        self._musica_iniciada_em = None
        self._carregar_genero(genero_raw, faixa_inicial=faixa_enriquecida)
        return self._montar_estado(incluir_generos=False, user_id=user_id)

    def simular_votos(
        self,
        tela: str = "player",
        quantidade: int = 5,
        alvo: str | None = None,
        user_id: str | None = None,
    ) -> JukeboxStateDTO:
        self._garantir_estado_carregado()
        quorum = self._quorum_atual()

        if tela == "player" and self._opcoes_atuais:
            if self._proxima_musica_definida is not None:
                return self._montar_estado(evento_rodada="campea_definida", user_id=user_id)

            restantes = max(0, quorum - self._total_votos_rodada_player())
            for _ in range(min(quantidade, restantes)):
                sim_id = self._proximo_id_simulado()
                if alvo == "more_tracks":
                    self._votos_usuario_player[sim_id] = ("more_tracks", "more_tracks")
                else:
                    sorteada = random.choice(self._opcoes_atuais)
                    self._votos_usuario_player[sim_id] = ("track", sorteada.id_musica)
            self._recomputar_votos_player()
            evento = self._avaliar_quorum_player()
            return self._montar_estado(
                incluir_generos=(self._tela_ativa == "genres"),
                evento_rodada=evento,
                user_id=user_id,
            )

        if tela == "genres":
            cards = self._montar_cards_generos(garantir=True)
            restantes = max(0, quorum - self._total_votos_rodada_genero())
            for _ in range(min(quantidade, restantes)):
                sim_id = self._proximo_id_simulado()
                sorteado = random.choice(cards)
                self._votos_usuario_genero[sim_id] = ("genre", sorteado.genero)
            self._recomputar_votos_genero()
            return self._montar_estado(incluir_generos=True, user_id=user_id)

        return self._montar_estado(user_id=user_id)


_jukebox_service_instance: JukeboxService | None = None


def get_jukebox_service(
    music_adapter: MusicProviderAdapter,
    musica_repo: MusicaRepository | None = None,
) -> JukeboxService:
    global _jukebox_service_instance
    if _jukebox_service_instance is None:
        _jukebox_service_instance = JukeboxService(music_adapter, musica_repo)
    return _jukebox_service_instance
