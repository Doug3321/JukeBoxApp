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
  const serverElapsed = Math.max(0, apiState.tempo_atual_segundos || 0);
  const tempoInicial = sameTrack ? Math.max(prevElapsed, serverElapsed) : serverElapsed;
  const musicaAtual = adaptTrack(
    apiState.musica_atual,
    apiState.genero_atual,
    tempoInicial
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

  const adaptMeuVoto = (v) =>
    v
      ? {
          tipo: v.tipo,
          valor: v.valor,
          label: v.label,
        }
      : null;

  return {
    apiConectada: true,
    telaAtiva: apiState.tela_ativa || "player",
    usuariosConectados: apiState.usuarios_conectados ?? USUARIOS_CONECTADOS_PADRAO,
    celularesConectados: apiState.celulares_conectados ?? 0,
    rodadaPlayerId: apiState.rodada_player_id ?? 1,
    rodadaGeneroId: apiState.rodada_genero_id ?? 1,
    musicaAtual,
    proximaMusicaDefinida,
    opcoesMusicas,
    generoAtual: apiState.genero_atual,
    totalVotosMusicas: apiState.total_votos_musicas ?? 0,
    votosMaisMusicas: apiState.votos_mais_musicas ?? 0,
    votosMudarGenero: apiState.votos_mudar_genero ?? 0,
    totalVotosRodadaPlayer: apiState.total_votos_rodada_player ?? 0,
    totalVotosGeneros: apiState.total_votos_generos ?? 0,
    votosMaisGeneros: apiState.votos_mais_generos ?? 0,
    todosVotaramGenero: Boolean(apiState.todos_votaram_genero),
    eventoRodada: apiState.evento_rodada || null,
    meuVotoPlayer: adaptMeuVoto(apiState.meu_voto_player),
    meuVotoGenero: adaptMeuVoto(apiState.meu_voto_genero),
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
    this._telaAtiva = "player";
    this._usuariosConectados = USUARIOS_CONECTADOS_PADRAO;
    this._rodadaPlayerId = 1;
    this._rodadaGeneroId = 1;
    this._generoAtual = rock.genero;
    this._offsetOpcoes = 0;
    this._musicaAtual = buildTrackObject(rock, rock.musicas[0], 104);
    this._proximaMusicaDefinida = null;
    this._votosMusicas = {};
    this._votosMaisMusicas = 0;
    this._votosMudarGenero = 0;
    this._meuVotoPlayerMock = null;
    this._paginaGeneros = 0;
    this._votosGeneros = this._gerarVotosZeradosGeneros(0);
    this._votosMaisGeneros = 0;
    this._meuVotoGeneroMock = null;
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

  _escolherComDesempateAleatorio(lista) {
    if (!lista?.length) return null;
    const maiorVotos = Math.max(...lista.map((item) => item.votos || 0));
    const empatados = lista.filter((item) => (item.votos || 0) === maiorVotos);
    return empatados[Math.floor(Math.random() * empatados.length)];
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

    // Caso contrário, define a música campeã (desempate aleatório) e aguarda a música atual terminar
    const opcoes = buildTrackOptionsForGenre(
      this._generoAtual,
      this._musicaAtual.id,
      this._votosMusicas,
      this._offsetOpcoes
    );
    const campea = this._escolherComDesempateAleatorio(opcoes);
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
      telaAtiva: this._telaAtiva || "player",
      usuariosConectados: this._usuariosConectados,
      celularesConectados: 0,
      rodadaPlayerId: this._rodadaPlayerId || 1,
      rodadaGeneroId: this._rodadaGeneroId || 1,
      musicaAtual: { ...this._musicaAtual },
      proximaMusicaDefinida: this._proximaMusicaDefinida
        ? { ...this._proximaMusicaDefinida }
        : null,
      opcoesMusicas,
      generoAtual: this._generoAtual,
      totalVotosMusicas,
      votosMaisMusicas: this._votosMaisMusicas,
      votosMudarGenero: this._votosMudarGenero || 0,
      totalVotosRodadaPlayer,
      totalVotosGeneros,
      votosMaisGeneros: this._votosMaisGeneros || 0,
      todosVotaramGenero: totalVotosGeneros >= this._usuariosConectados,
      eventoRodada,
      meuVotoPlayer: this._meuVotoPlayerMock ? { ...this._meuVotoPlayerMock } : null,
      meuVotoGenero: this._meuVotoGeneroMock ? { ...this._meuVotoGeneroMock } : null,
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

  async setActiveScreen(tela) {
    return this._execApi(
      () => this.post("/screen", { tela }),
      () => {
        this._telaAtiva = tela;
        return this._snapshotMock();
      }
    );
  }

  async voteTrack(trackId) {
    return this._execApi(
      () => this.post(`/tracks/${trackId}/vote`),
      () => {
        if (this._proximaMusicaDefinida) {
          return this._snapshotMock("campea_definida");
        }
        if (this._meuVotoPlayerMock) {
          return this._snapshotMock();
        }
        const opcoes = buildTrackOptionsForGenre(
          this._generoAtual,
          this._musicaAtual.id,
          this._votosMusicas,
          this._offsetOpcoes
        );
        const idx = opcoes.findIndex((o) => o.id === trackId);
        const escolhida = opcoes[idx];
        this._votosMusicas[trackId] = (this._votosMusicas[trackId] || 0) + 1;
        this._meuVotoPlayerMock = {
          tipo: "track",
          valor: trackId,
          label: escolhida ? `${idx + 1} · ${escolhida.titulo}` : "Música escolhida",
        };
        const evento = this._avaliarQuorumMock();
        if (evento === "novas_musicas") {
          this._meuVotoPlayerMock = null;
          this._rodadaPlayerId += 1;
        }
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
        if (this._meuVotoPlayerMock) {
          return this._snapshotMock();
        }
        this._votosMaisMusicas += 1;
        this._meuVotoPlayerMock = {
          tipo: "more_tracks",
          valor: "more_tracks",
          label: "5 · Mais Músicas do Gênero",
        };
        const evento = this._avaliarQuorumMock();
        if (evento === "novas_musicas") {
          this._meuVotoPlayerMock = null;
          this._rodadaPlayerId += 1;
        }
        return this._snapshotMock(evento);
      }
    );
  }

  async voteChangeGenre() {
    return this._execApi(
      () => this.post("/player/change-genre/vote"),
      () => {
        if (this._proximaMusicaDefinida) {
          return this._snapshotMock("campea_definida");
        }
        if (this._meuVotoPlayerMock) {
          return this._snapshotMock();
        }
        this._votosMudarGenero = (this._votosMudarGenero || 0) + 1;
        this._meuVotoPlayerMock = {
          tipo: "change_genre",
          valor: "change_genre",
          label: "6 · Mudar Gênero",
        };
        return this._snapshotMock();
      }
    );
  }

  async cancelPlayerVote() {
    return this._execApi(
      () => this.delete("/player/vote"),
      () => {
        const prev = this._meuVotoPlayerMock;
        if (prev) {
          if (prev.tipo === "track" && this._votosMusicas[prev.valor] > 0) {
            this._votosMusicas[prev.valor] -= 1;
          } else if (prev.tipo === "more_tracks" && this._votosMaisMusicas > 0) {
            this._votosMaisMusicas -= 1;
          } else if (prev.tipo === "change_genre" && this._votosMudarGenero > 0) {
            this._votosMudarGenero -= 1;
          }
          this._meuVotoPlayerMock = null;
          if (
            this._proximaMusicaDefinida &&
            this._totalVotosRodadaPlayer() < this._usuariosConectados
          ) {
            this._proximaMusicaDefinida = null;
          }
        }
        return this._snapshotMock("voto_cancelado");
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
            escolhida = novas[Math.floor(Math.random() * novas.length)];
          } else {
            escolhida = this._escolherComDesempateAleatorio(opcoes);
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
        if (this._meuVotoGeneroMock) {
          return this._snapshotMock();
        }
        if (this._totalVotosGeneros() < this._usuariosConectados) {
          this._votosGeneros[genero] = (this._votosGeneros[genero] || 0) + 1;
          const generos = buildGenreSelectionPage(this._paginaGeneros, this._votosGeneros);
          const item = generos.find((g) => g.genero === genero);
          this._meuVotoGeneroMock = {
            tipo: "genre",
            valor: genero,
            label: item ? `${item.numero} · ${item.genero}` : genero,
          };
        }
        return this._snapshotMock();
      }
    );
  }

  async voteMoreGenres() {
    return this._execApi(
      () => this.post("/genres/more/vote"),
      () => {
        if (this._meuVotoGeneroMock) {
          return this._snapshotMock();
        }
        this._votosMaisGeneros = (this._votosMaisGeneros || 0) + 1;
        this._meuVotoGeneroMock = {
          tipo: "more_genres",
          valor: "more_genres",
          label: "8 · Mais Gêneros",
        };
        return this._snapshotMock();
      }
    );
  }

  async cancelGenreVote() {
    return this._execApi(
      () => this.delete("/genres/vote"),
      () => {
        const prev = this._meuVotoGeneroMock;
        if (prev) {
          if (prev.tipo === "genre" && this._votosGeneros[prev.valor] > 0) {
            this._votosGeneros[prev.valor] -= 1;
          } else if (prev.tipo === "more_genres" && this._votosMaisGeneros > 0) {
            this._votosMaisGeneros -= 1;
          }
          this._meuVotoGeneroMock = null;
        }
        return this._snapshotMock("voto_cancelado");
      }
    );
  }

  _buildWebSocketUrl(clientType = "tv") {
    const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:8000/api";
    const deviceId = encodeURIComponent(authService.getOrCreateDeviceId());
    const qs = `client=${clientType}&device_id=${deviceId}`;
    if (apiUrl.startsWith("http://") || apiUrl.startsWith("https://")) {
      const wsBase = apiUrl.replace(/^http/i, "ws").replace(/\/$/, "");
      return `${wsBase}/jukebox/ws?${qs}`;
    }
    const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const cleanPath = apiUrl.startsWith("/") ? apiUrl.replace(/\/$/, "") : `/${apiUrl}`;
    return `${wsProto}//${window.location.host}${cleanPath}/jukebox/ws?${qs}`;
  }

  /**
   * Inscreve o cliente (TV ou celular) no canal Observer via WebSocket em tempo real.
   * Deduplica por device_id persistente (sem usuários fantasmas) e reconecta automaticamente.
   */
  connectRealtime(clientType = "tv", onStateUpdate, onConnectionChange) {
    if (this.useMock || typeof WebSocket === "undefined") {
      if (onConnectionChange) onConnectionChange(false);
      return () => {};
    }

    let ws = null;
    let closedByCaller = false;
    let reconnectTimer = null;
    let pingTimer = null;

    const cleanupSocket = () => {
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      if (ws) {
        try {
          ws.close();
        } catch {
          // noop
        }
        ws = null;
      }
    };

    const connect = () => {
      if (closedByCaller || this.useMock) return;
      cleanupSocket();
      try {
        ws = new WebSocket(this._buildWebSocketUrl(clientType));
      } catch {
        if (onConnectionChange) onConnectionChange(false);
        return;
      }

      const currentWs = ws;

      currentWs.onopen = () => {
        if (currentWs !== ws) return;
        if (onConnectionChange) onConnectionChange(true);
        pingTimer = setInterval(() => {
          if (currentWs.readyState === WebSocket.OPEN) {
            currentWs.send("ping");
          }
        }, 15000);
      };

      currentWs.onmessage = (event) => {
        if (event.data === "pong") return;
        try {
          const msg = JSON.parse(event.data);
          if (msg?.tipo === "state_update" && msg.state && onStateUpdate) {
            const adapted = adaptBackendState(
              msg.state,
              this._lastTrackId,
              this._lastElapsed
            );
            if (adapted.musicaAtual && adapted.musicaAtual.id !== this._lastTrackId) {
              this._lastTrackId = adapted.musicaAtual.id;
              this._lastElapsed = 0;
            }
            onStateUpdate(adapted, msg.evento || null);
          }
        } catch {
          // Ignora mensagens não JSON
        }
      };

      currentWs.onclose = () => {
        if (currentWs !== ws) return;
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        if (onConnectionChange) onConnectionChange(false);
        if (!closedByCaller && !this.useMock) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };

      currentWs.onerror = () => {
        if (currentWs.readyState === WebSocket.OPEN) {
          currentWs.close();
        }
      };
    };

    const handlePageHide = () => {
      cleanupSocket();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && !closedByCaller) {
        if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
          connect();
        }
      }
    };

    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    connect();

    return () => {
      closedByCaller = true;
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      cleanupSocket();
    };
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
          vencedorManual || this._escolherComDesempateAleatorio(generos);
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
