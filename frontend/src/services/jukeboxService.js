import { BaseService } from "./BaseService";
import { authService } from "./authService";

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
    telaAtiva: apiState.tela_ativa || "genres",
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
 * Serviço de comunicação HTTP e WebSocket com os endpoints da JukeBox.
 */
export class JukeboxService extends BaseService {
  constructor() {
    super("/jukebox");
    this.apiConectada = false;
    this._lastTrackId = null;
    this._lastElapsed = 0;
    this._songEndingPromise = null;
    this._lastSongEndedAt = 0;
  }

  async _execApi(fn) {
    try {
      await authService.ensureGuestSession();
      let apiState;
      try {
        apiState = await fn();
      } catch (firstErr) {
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
        this._lastElapsed = adapted.musicaAtual.tempoAtualSegundos || 0;
      }
      return adapted;
    } catch (err) {
      this.apiConectada = false;
      console.error("[jukeboxService] Falha na comunicação com a API:", err.message);
      return null;
    }
  }

  getState(includeGenres = false) {
    return this._execApi(() => this.get("/state", { include_genres: includeGenres }));
  }

  syncElapsed(segundos) {
    this._lastElapsed = segundos;
  }

  async tickProgress(segundos = 1, musicaAtualRef = null) {
    if (!musicaAtualRef) return null;
    const novoTempo = (musicaAtualRef.tempoAtualSegundos || 0) + segundos;
    if (novoTempo >= musicaAtualRef.duracaoSegundos) {
      return this.songEnded();
    }
    this._lastElapsed = novoTempo;
    return null;
  }

  setActiveScreen(tela) {
    return this._execApi(() => this.post("/screen", { tela }));
  }

  voteTrack(trackId) {
    return this._execApi(() => this.post(`/tracks/${trackId}/vote`));
  }

  voteMoreGenreTracks() {
    return this._execApi(() => this.post("/player/more-tracks/vote"));
  }

  voteChangeGenre() {
    return this._execApi(() => this.post("/player/change-genre/vote"));
  }

  cancelPlayerVote() {
    return this._execApi(() => this.delete("/player/vote"));
  }

  async songEnded() {
    if (this._songEndingPromise) {
      return this._songEndingPromise;
    }
    const agora = Date.now();
    if (agora - this._lastSongEndedAt < 2500) {
      return null;
    }

    this._lastSongEndedAt = agora;
    this._lastElapsed = 0;

    this._songEndingPromise = this._execApi(() => this.post("/player/song-ended")).finally(
      () => {
        this._songEndingPromise = null;
      }
    );

    return this._songEndingPromise;
  }

  openGenreSelection() {
    return this._execApi(() => this.post("/genres/open"));
  }

  nextGenrePage() {
    return this._execApi(() => this.post("/genres/next-page"));
  }

  voteGenre(genero) {
    return this._execApi(() => this.post("/genres/vote", { genero }));
  }

  voteMoreGenres() {
    return this._execApi(() => this.post("/genres/more/vote"));
  }

  cancelGenreVote() {
    return this._execApi(() => this.delete("/genres/vote"));
  }

  finalizeGenreVoting(vencedorManual = null) {
    this._lastElapsed = 0;
    return this._execApi(() =>
      this.post(
        "/genres/finalize",
        vencedorManual?.genero ? { genero: vencedorManual.genero } : {}
      )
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

  connectRealtime(clientType = "tv", onStateUpdate, onConnectionChange) {
    if (typeof WebSocket === "undefined") {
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
      if (closedByCaller) return;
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
              this._lastElapsed = adapted.musicaAtual.tempoAtualSegundos || 0;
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
        if (!closedByCaller) {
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
}

export const jukeboxService = new JukeboxService();
export default jukeboxService;
