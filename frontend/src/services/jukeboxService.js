import { BaseService } from "./BaseService";
import { authService } from "./authService";
import {
  GENRES_CATALOG,
  buildGenreSelectionPage,
  buildTrackObject,
  buildTrackOptionsForGenre,
  getGenreEntry,
} from "./mock/jukeboxMock";

const USUARIOS_CONECTADOS_PADRAO = 10;

const fmtMinSec = (sec = 0) => {
  const total = Math.max(0, Math.floor(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

function adaptTrack(dto, generoAtual, tempoAtual = 0) {
  if (!dto) return null;
  const duracaoSegundos =
    dto.duracao_segundos || Math.max(1, Math.floor((dto.duracao_ms || 210000) / 1000));
  return {
    id: dto.id_musica,
    titulo: dto.titulo_musica,
    artista: (dto.artistas || []).join(", ") || "Artista Desconhecido",
    album: dto.nome_album || "Single",
    capaUrl: dto.capa_url || null,
    videoId: dto.video_id || null,
    classificacao: dto.classificacao || (dto.improprio ? "16+" : "Livre"),
    notaClassificacao: dto.nota_classificacao || "9.0",
    duracaoSegundos,
    duracao: fmtMinSec(duracaoSegundos),
    tempoAtualSegundos: tempoAtual,
    generoPrincipal: (generoAtual || dto.generos?.[0] || "ROCK").toUpperCase(),
    corGenero: dto.cor_genero || "#00B0FF",
    subgeneros: dto.subgeneros?.length ? dto.subgeneros : dto.generos || [],
    fonte: dto.fonte || "youtube_music",
  };
}

function adaptBackendState(apiState, prevTrackId = null, prevElapsed = 0) {
  const sameTrack =
    apiState.musica_atual && apiState.musica_atual.id_musica === prevTrackId;
  const musicaAtual = adaptTrack(
    apiState.musica_atual,
    apiState.genero_atual,
    sameTrack ? prevElapsed : 0
  );

  const proximaMusicaDefinida = adaptTrack(
    apiState.proxima_musica_definida,
    apiState.genero_atual,
    0
  );

  const opcoesMusicas = (apiState.opcoes_musicas || []).map((m, idx) => ({
    ...adaptTrack(m, apiState.genero_atual, 0),
    numero: idx + 1,
    votos: 0,
  }));

  const generosExibidos = (apiState.generos_exibidos || []).map((g) => ({
    numero: g.numero,
    id: g.id,
    genero: g.genero,
    cor: g.cor,
    musica: g.musica,
    artista: g.artista,
    album: g.album,
    videoId: g.video_id || null,
    capaUrl: g.capa_url || null,
    votos: g.votos || 0,
  }));

  const res = apiState.resultado_votacao;
  const resultadoVotacao = res
    ? {
        generoEscolhido: res.genero_escolhido,
        corGenero: res.cor_genero,
        musicaEscolhida: res.musica_escolhida,
        artista: res.artista,
        album: res.album,
        votosVencedor: res.votos_vencedor,
        totalVotos: res.total_votos,
        capaUrl: res.capa_url || null,
      }
    : null;

  return {
    apiConectada: true,
    usuariosConectados: apiState.usuarios_conectados ?? USUARIOS_CONECTADOS_PADRAO,
    musicaAtual,
    proximaMusicaDefinida,
    opcoesMusicas,
    generoAtual: apiState.genero_atual,
    totalVotosMusicas: apiState.total_votos_musicas ?? 0,
    votosMaisMusicas: apiState.votos_mais_musicas ?? 0,
    totalVotosRodadaPlayer: apiState.total_votos_rodada_player ?? 0,
    totalVotosGeneros: apiState.total_votos_generos ?? 0,
    todosVotaramGenero: Boolean(apiState.todos_votaram_genero),
    eventoRodada: apiState.evento_rodada || null,
    generosExibidos,
    resultadoVotacao,
  };
}

/**
 * JukeboxService: estende BaseService (Axios) consumindo o Back-End FastAPI real
 * (YouTube Music Adapter + JWT Bearer), com fallback local completo em memória.
 */
export class JukeboxService extends BaseService {
  constructor() {
    super("/jukebox");
    this.useMock = false;
    this.apiConectada = false;
    this._lastTrackId = null;
    this._lastElapsed = 0;
    this._songEndingPromise = null;
    this._lastSongEndedAt = 0;
    this._resetMockState();
  }

  setUseMock(ativo) {
    this.useMock = Boolean(ativo);
  }

  _resetMockState() {
    const rock = getGenreEntry("ROCK");
    this._usuariosConectados = USUARIOS_CONECTADOS_PADRAO;
    this._generoAtual = rock.genero;
    this._offsetOpcoes = 0;
    this._musicaAtual = buildTrackObject(rock, rock.musicas[0], 104);
    this._proximaMusicaDefinida = null;
    this._votosMusicas = {};
    this._votosMaisMusicas = 0;
    this._paginaGeneros = 0;
    this._votosGeneros = this._gerarVotosZeradosGeneros(0);
    this._resultadoVotacao = null;
  }

  _gerarVotosZeradosGeneros(page) {
    const totalPages = Math.ceil(GENRES_CATALOG.length / 7);
    const normalized = ((page % totalPages) + totalPages) % totalPages;
    const slice = GENRES_CATALOG.slice(normalized * 7, normalized * 7 + 7);
    const map = {};
    slice.forEach((item) => {
      map[item.genero] = 0;
    });
    return map;
  }

  _totalVotosMusicas() {
    return Object.values(this._votosMusicas).reduce((acc, v) => acc + v, 0);
  }

  _totalVotosRodadaPlayer() {
    return this._totalVotosMusicas() + this._votosMaisMusicas;
  }

  _totalVotosGeneros() {
    return Object.values(this._votosGeneros).reduce((acc, v) => acc + v, 0);
  }

  _avaliarQuorumMock() {
    if (this._totalVotosRodadaPlayer() < this._usuariosConectados) {
      return null;
    }

    // Se "Mais Músicas do Gênero" tiver mais votos que o total das músicas 1..4:
    // gera novas músicas do gênero e reseta os votos (sem interromper a faixa atual)
    if (this._votosMaisMusicas > this._totalVotosMusicas()) {
      this._offsetOpcoes += 1;
      this._votosMusicas = {};
      this._votosMaisMusicas = 0;
      this._proximaMusicaDefinida = null;
      return "novas_musicas";
    }

    // Caso contrário, define a música campeã e aguarda a música atual terminar
    const opcoes = buildTrackOptionsForGenre(
      this._generoAtual,
      this._musicaAtual.id,
      this._votosMusicas,
      this._offsetOpcoes
    );
    const campea = opcoes.reduce(
      (melhor, atual) => (atual.votos > melhor.votos ? atual : melhor),
      opcoes[0]
    );
    this._proximaMusicaDefinida = campea;
    return "campea_definida";
  }

  _snapshotMock(eventoRodada = null) {
    const opcoesMusicas = buildTrackOptionsForGenre(
      this._generoAtual,
      this._musicaAtual.id,
      this._votosMusicas,
      this._offsetOpcoes
    );
    const generosExibidos = buildGenreSelectionPage(
      this._paginaGeneros,
      this._votosGeneros
    );
    const totalVotosMusicas = this._totalVotosMusicas();
    const totalVotosRodadaPlayer = this._totalVotosRodadaPlayer();
    const totalVotosGeneros = this._totalVotosGeneros();

    return {
      apiConectada: false,
      usuariosConectados: this._usuariosConectados,
      musicaAtual: { ...this._musicaAtual },
      proximaMusicaDefinida: this._proximaMusicaDefinida
        ? { ...this._proximaMusicaDefinida }
        : null,
      opcoesMusicas,
      generoAtual: this._generoAtual,
      totalVotosMusicas,
      votosMaisMusicas: this._votosMaisMusicas,
      totalVotosRodadaPlayer,
      totalVotosGeneros,
      todosVotaramGenero: totalVotosGeneros >= this._usuariosConectados,
      eventoRodada,
      generosExibidos,
      resultadoVotacao: this._resultadoVotacao ? { ...this._resultadoVotacao } : null,
    };
  }

  async _execApi(fn, fallbackMockFn) {
    if (this.useMock) {
      this.apiConectada = false;
      return fallbackMockFn();
    }
    try {
      await authService.ensureGuestSession();
      let apiState;
      try {
        apiState = await fn();
      } catch (firstErr) {
        // Se o token expirou ou foi invalidado (401), renova sessão guest e tenta 1 vez
        if (firstErr?.response?.status === 401) {
          await authService.renewGuestSession();
          apiState = await fn();
        } else {
          throw firstErr;
        }
      }
      this.apiConectada = true;
      const adapted = adaptBackendState(apiState, this._lastTrackId, this._lastElapsed);
      if (adapted.musicaAtual && adapted.musicaAtual.id !== this._lastTrackId) {
        this._lastTrackId = adapted.musicaAtual.id;
        this._lastElapsed = 0;
      }
      return adapted;
    } catch (err) {
      console.warn("[jukeboxService] API indisponível, usando fallback Mock:", err.message);
      this.apiConectada = false;
      return fallbackMockFn();
    }
  }

  async getState(includeGenres = false) {
    return this._execApi(
      () => this.get("/state", { include_genres: includeGenres }),
      () => this._snapshotMock()
    );
  }

  syncElapsed(segundos) {
    this._lastElapsed = segundos;
    if (this._musicaAtual) {
      this._musicaAtual = {
        ...this._musicaAtual,
        tempoAtualSegundos: segundos,
      };
    }
  }

  async tickProgress(segundos = 1, musicaAtualRef = null) {
    if (this.apiConectada && !this.useMock && musicaAtualRef) {
      const novoTempo = (musicaAtualRef.tempoAtualSegundos || 0) + segundos;
      if (novoTempo >= musicaAtualRef.duracaoSegundos) {
        return this.songEnded();
      }
      this._lastElapsed = novoTempo;
      return null;
    }

    const novoTempo = this._musicaAtual.tempoAtualSegundos + segundos;
    if (novoTempo >= this._musicaAtual.duracaoSegundos) {
      return this.songEnded();
    }
    this._musicaAtual = {
      ...this._musicaAtual,
      tempoAtualSegundos: novoTempo,
    };
    return this._snapshotMock();
  }

  async voteTrack(trackId) {
    return this._execApi(
      () => this.post(`/tracks/${trackId}/vote`),
      () => {
        if (this._proximaMusicaDefinida) {
          return this._snapshotMock("campea_definida");
        }
        this._votosMusicas[trackId] = (this._votosMusicas[trackId] || 0) + 1;
        const evento = this._avaliarQuorumMock();
        return this._snapshotMock(evento);
      }
    );
  }

  async voteMoreGenreTracks() {
    return this._execApi(
      () => this.post("/player/more-tracks/vote"),
      () => {
        if (this._proximaMusicaDefinida) {
          return this._snapshotMock("campea_definida");
        }
        this._votosMaisMusicas += 1;
        const evento = this._avaliarQuorumMock();
        return this._snapshotMock(evento);
      }
    );
  }

  async songEnded() {
    // Trava contra chamadas simultâneas ou loop rápido (< 2.5s)
    if (this._songEndingPromise) {
      return this._songEndingPromise;
    }
    const agora = Date.now();
    if (agora - this._lastSongEndedAt < 2500) {
      return null;
    }

    this._lastSongEndedAt = agora;
    this._lastElapsed = 0;

    this._songEndingPromise = this._execApi(
      () => this.post("/player/song-ended"),
      () => {
        const opcoes = buildTrackOptionsForGenre(
          this._generoAtual,
          this._musicaAtual.id,
          this._votosMusicas,
          this._offsetOpcoes
        );

        let escolhida = this._proximaMusicaDefinida;
        if (!escolhida) {
          if (this._votosMaisMusicas > this._totalVotosMusicas()) {
            this._offsetOpcoes += 1;
            const novas = buildTrackOptionsForGenre(
              this._generoAtual,
              this._musicaAtual.id,
              {},
              this._offsetOpcoes
            );
            escolhida = novas[0];
          } else {
            escolhida = opcoes.reduce(
              (melhor, atual) => (atual.votos > melhor.votos ? atual : melhor),
              opcoes[0]
            );
          }
        }

        const entry = getGenreEntry(this._generoAtual);
        const raw = entry.musicas.find((m) => m.id === escolhida.id) || entry.musicas[0];
        this._musicaAtual = buildTrackObject(entry, raw, 0);
        this._proximaMusicaDefinida = null;
        this._votosMusicas = {};
        this._votosMaisMusicas = 0;
        return this._snapshotMock("nova_faixa_iniciada");
      }
    ).finally(() => {
      this._songEndingPromise = null;
    });

    return this._songEndingPromise;
  }

  async openGenreSelection() {
    return this._execApi(
      () => this.post("/genres/open"),
      () => {
        this._votosGeneros = this._gerarVotosZeradosGeneros(this._paginaGeneros);
        return this._snapshotMock();
      }
    );
  }

  async nextGenrePage() {
    return this._execApi(
      () => this.post("/genres/next-page"),
      () => {
        const totalPages = Math.ceil(GENRES_CATALOG.length / 7);
        this._paginaGeneros = (this._paginaGeneros + 1) % totalPages;
        this._votosGeneros = this._gerarVotosZeradosGeneros(this._paginaGeneros);
        return this._snapshotMock();
      }
    );
  }

  async voteGenre(genero) {
    return this._execApi(
      () => this.post("/genres/vote", { genero }),
      () => {
        if (this._totalVotosGeneros() < this._usuariosConectados) {
          this._votosGeneros[genero] = (this._votosGeneros[genero] || 0) + 1;
        }
        return this._snapshotMock();
      }
    );
  }

  async finalizeGenreVoting(vencedorManual = null) {
    this._lastElapsed = 0;
    return this._execApi(
      () =>
        this.post(
          "/genres/finalize",
          vencedorManual?.genero ? { genero: vencedorManual.genero } : {}
        ),
      () => {
        const generos = buildGenreSelectionPage(this._paginaGeneros, this._votosGeneros);
        const totalVotos = generos.reduce((acc, g) => acc + g.votos, 0);
        const vencedor =
          vencedorManual ||
          generos.reduce(
            (maior, atual) => (atual.votos > maior.votos ? atual : maior),
            generos[0]
          );
        const entry = getGenreEntry(vencedor.genero);
        const faixaVencedora = entry.musicas[0];

        this._generoAtual = entry.genero;
        this._offsetOpcoes = 0;
        this._musicaAtual = buildTrackObject(entry, faixaVencedora, 0);
        this._proximaMusicaDefinida = null;
        this._votosMusicas = {};
        this._votosMaisMusicas = 0;
        this._resultadoVotacao = {
          generoEscolhido: entry.genero,
          corGenero: entry.cor,
          musicaEscolhida: faixaVencedora.titulo,
          artista: faixaVencedora.artista,
          album: faixaVencedora.album,
          votosVencedor: vencedor.votos,
          totalVotos: Math.max(totalVotos, vencedor.votos),
          capaUrl: vencedor.capaUrl,
        };
        return this._snapshotMock();
      }
    );
  }

  async simulateMobileVotes(tela = "player", quantidade = 5, alvo = "tracks") {
    return this._execApi(
      () => this.post("/simulate-votes", { tela, quantidade, alvo }),
      () => {
        if (tela === "player") {
          if (this._proximaMusicaDefinida) {
            return this._snapshotMock("campea_definida");
          }
          const opcoes = buildTrackOptionsForGenre(
            this._generoAtual,
            this._musicaAtual.id,
            this._votosMusicas,
            this._offsetOpcoes
          );
          const restantes = Math.max(0, this._usuariosConectados - this._totalVotosRodadaPlayer());
          for (let i = 0; i < Math.min(quantidade, restantes); i += 1) {
            if (alvo === "more_tracks") {
              this._votosMaisMusicas += 1;
            } else {
              const sorteada = opcoes[Math.floor(Math.random() * opcoes.length)];
              this._votosMusicas[sorteada.id] = (this._votosMusicas[sorteada.id] || 0) + 1;
            }
          }
          const evento = this._avaliarQuorumMock();
          return this._snapshotMock(evento);
        }

        const generos = buildGenreSelectionPage(this._paginaGeneros, this._votosGeneros);
        const restantes = Math.max(0, this._usuariosConectados - this._totalVotosGeneros());
        for (let i = 0; i < Math.min(quantidade, restantes); i += 1) {
          const sorteado = generos[Math.floor(Math.random() * generos.length)];
          this._votosGeneros[sorteado.genero] = (this._votosGeneros[sorteado.genero] || 0) + 1;
        }
        return this._snapshotMock();
      }
    );
  }
}

export const jukeboxService = new JukeboxService();
export default jukeboxService;
