import { useCallback, useEffect, useRef, useState } from "react";
import YouTubeAudioPlayer from "./customs/components/YouTubeAudioPlayer";
import { jukeboxService } from "./services/jukeboxService";
import {
  GENRE_SELECTION_SETS,
  NOW_PLAYING_MOCK,
  TRACK_OPTIONS_MOCK,
  VOTE_RESULT_MOCK,
} from "./services/mock/jukeboxMock";
import AdminLoginModal from "./views/AdminLoginModal";
import DashboardView from "./views/DashboardView";
import GenreSelectionView from "./views/GenreSelectionView";
import PlayerView from "./views/PlayerView";
import VoteResultView from "./views/VoteResultView";

/**
 * Orquestrador principal das 4 telas da JukeBox conectado ao Back-End real
 * (FastAPI + YouTube Music Adapter + JWT Bearer) com fallback automático para Mock.
 */
export default function App() {
  const [telaAtual, setTelaAtual] = useState("player");
  const [loginAdmAberto, setLoginAdmAberto] = useState(false);
  const [acelerarSinal, setAcelerarSinal] = useState(0);
  const [statusFeedback, setStatusFeedback] = useState("");
  const [carregandoGeneros, setCarregandoGeneros] = useState(false);
  const [somLiberado, setSomLiberado] = useState(false);

  const [estado, setEstado] = useState({
    apiConectada: false,
    usuariosConectados: 10,
    totalVotosMusicas: 0,
    votosMaisMusicas: 0,
    totalVotosRodadaPlayer: 0,
    totalVotosGeneros: 0,
    todosVotaramGenero: false,
    musicaAtual: NOW_PLAYING_MOCK,
    proximaMusicaDefinida: null,
    opcoesMusicas: TRACK_OPTIONS_MOCK,
    generosExibidos: GENRE_SELECTION_SETS[0],
    resultadoVotacao: VOTE_RESULT_MOCK,
  });

  const avisar = useCallback((msg) => {
    setStatusFeedback(msg);
  }, []);

  useEffect(() => {
    if (!statusFeedback) return undefined;
    const t = setTimeout(() => setStatusFeedback(""), 3200);
    return () => clearTimeout(t);
  }, [statusFeedback]);

  const aplicarSnapshot = useCallback((snap) => {
    if (!snap) return;
    setEstado((prev) => ({
      ...prev,
      ...snap,
      musicaAtual: snap.musicaAtual || prev.musicaAtual,
      proximaMusicaDefinida: snap.proximaMusicaDefinida ?? null,
      opcoesMusicas: snap.opcoesMusicas?.length ? snap.opcoesMusicas : prev.opcoesMusicas,
      generosExibidos: snap.generosExibidos?.length ? snap.generosExibidos : prev.generosExibidos,
      resultadoVotacao: snap.resultadoVotacao || prev.resultadoVotacao,
    }));
  }, []);

  const reportarEventoPlayer = useCallback(
    (snap, fallbackMsg) => {
      if (snap.eventoRodada === "novas_musicas") {
        avisar("Mais Músicas venceu! Novas faixas geradas e votos resetados.");
      } else if (snap.eventoRodada === "campea_definida" && snap.proximaMusicaDefinida) {
        avisar(`Campeã definida: ${snap.proximaMusicaDefinida.titulo} (aguardando faixa atual terminar)`);
      } else if (snap.eventoRodada === "nova_faixa_iniciada" && snap.musicaAtual) {
        avisar(`Iniciando campeã: ${snap.musicaAtual.titulo}`);
      } else if (fallbackMsg) {
        avisar(fallbackMsg);
      }
    },
    [avisar]
  );

  // Carga inicial via Back-End real (ou fallback Mock se o servidor estiver desligado)
  useEffect(() => {
    jukeboxService.getState(false).then((snap) => {
      aplicarSnapshot(snap);
      if (snap?.apiConectada) {
        avisar("Conectado ao Back-End + YouTube Music");
      }
    });
  }, [aplicarSnapshot, avisar]);

  const musicaAtualRef = useRef(estado.musicaAtual);
  musicaAtualRef.current = estado.musicaAtual;

  // Avança barra de progresso localmente quando não há YouTube Player conduzindo o tempo
  useEffect(() => {
    if (telaAtual !== "player") return undefined;

    const interval = setInterval(async () => {
      const atual = musicaAtualRef.current;
      if (!atual || atual.videoId) return;

      const snap = await jukeboxService.tickProgress(1, atual);
      if (snap) {
        aplicarSnapshot(snap);
        reportarEventoPlayer(snap);
      } else {
        setEstado((prev) => ({
          ...prev,
          musicaAtual: {
            ...prev.musicaAtual,
            tempoAtualSegundos: Math.min(
              prev.musicaAtual.duracaoSegundos,
              (prev.musicaAtual.tempoAtualSegundos || 0) + 1
            ),
          },
        }));
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [telaAtual, aplicarSnapshot, reportarEventoPlayer]);

  const handleYouTubeProgress = useCallback((tempoAtualSegundos, duracaoReal) => {
    jukeboxService.syncElapsed(tempoAtualSegundos);
    setEstado((prev) => ({
      ...prev,
      musicaAtual: {
        ...prev.musicaAtual,
        tempoAtualSegundos,
        duracaoSegundos: duracaoReal || prev.musicaAtual.duracaoSegundos,
      },
    }));
  }, []);

  const handleVotarMusica = useCallback(
    async (item) => {
      const snap = await jukeboxService.voteTrack(item.id);
      aplicarSnapshot(snap);
      reportarEventoPlayer(
        snap,
        `Voto (${snap.totalVotosRodadaPlayer}/${snap.usuariosConectados}) em #${item.numero}`
      );
    },
    [aplicarSnapshot, reportarEventoPlayer]
  );

  const handleVotarMaisMusicas = useCallback(async () => {
    const snap = await jukeboxService.voteMoreGenreTracks();
    aplicarSnapshot(snap);
    reportarEventoPlayer(
      snap,
      `Voto em Mais Músicas (${snap.totalVotosRodadaPlayer}/${snap.usuariosConectados})`
    );
  }, [aplicarSnapshot, reportarEventoPlayer]);

  const handleMusicaTerminou = useCallback(async () => {
    const snap = await jukeboxService.songEnded();
    if (!snap) return;
    aplicarSnapshot(snap);
    reportarEventoPlayer(snap);
  }, [aplicarSnapshot, reportarEventoPlayer]);

  const handleIrParaGeneros = useCallback(async () => {
    setCarregandoGeneros(true);
    setTelaAtual("genres");
    const snap = await jukeboxService.openGenreSelection();
    aplicarSnapshot(snap);
    setCarregandoGeneros(false);
  }, [aplicarSnapshot]);

  const handleVotarGenero = useCallback(
    async (item) => {
      const snap = await jukeboxService.voteGenre(item.genero);
      aplicarSnapshot(snap);
      if (snap.todosVotaramGenero) {
        avisar(`Todos votaram (${snap.usuariosConectados}/${snap.usuariosConectados}) · encerrando contagem!`);
      } else {
        avisar(`Voto (${snap.totalVotosGeneros}/${snap.usuariosConectados}) em ${item.genero}`);
      }
    },
    [aplicarSnapshot, avisar]
  );

  const handleMaisGeneros = useCallback(async () => {
    setCarregandoGeneros(true);
    const snap = await jukeboxService.nextGenrePage();
    aplicarSnapshot(snap);
    setCarregandoGeneros(false);
    avisar("Lista atualizada · timer reiniciado para 00:30");
  }, [aplicarSnapshot, avisar]);

  const handleEncerrarVotacao = useCallback(
    async (vencedor) => {
      const snap = await jukeboxService.finalizeGenreVoting(vencedor);
      aplicarSnapshot(snap);
      setTelaAtual("result");
    },
    [aplicarSnapshot]
  );

  const handleVoltarPlayer = useCallback(() => {
    setTelaAtual("player");
  }, []);

  const handleSimularVotos = async (alvo = "tracks") => {
    const snap = await jukeboxService.simulateMobileVotes(telaAtual, 5, alvo);
    aplicarSnapshot(snap);
    if (telaAtual === "player") {
      reportarEventoPlayer(
        snap,
        `Votos simulados: ${snap.totalVotosRodadaPlayer}/${snap.usuariosConectados}`
      );
    } else if (telaAtual === "genres") {
      if (snap.todosVotaramGenero) {
        avisar(`Quórum total (${snap.usuariosConectados}/${snap.usuariosConectados}) · pulando timer!`);
      } else {
        avisar(`Votos simulados: ${snap.totalVotosGeneros}/${snap.usuariosConectados}`);
      }
    }
  };

  const handleAlternarFonte = async () => {
    const proximoMock = !jukeboxService.useMock;
    jukeboxService.setUseMock(proximoMock);
    const snap = await jukeboxService.getState(telaAtual === "genres");
    aplicarSnapshot(snap);
    avisar(snap.apiConectada ? "Conectado à API Real (FastAPI)" : "Usando Mock local");
  };

  const handleEntrarDashboard = () => {
    setLoginAdmAberto(false);
    setTelaAtual("dashboard");
  };

  const votosAtuais =
    telaAtual === "genres" ? estado.totalVotosGeneros : estado.totalVotosRodadaPlayer;

  return (
    <>
      {/* Player invisível oficial do YouTube Music quando houver videoId real */}
      <YouTubeAudioPlayer
        videoId={estado.musicaAtual?.videoId}
        ativo={telaAtual === "player"}
        somLiberado={somLiberado}
        onProgress={handleYouTubeProgress}
        onEnded={handleMusicaTerminou}
      />

      {/* Barra discreta de status da API, som e controles de teste */}
      <nav className="jk-preview-bar" aria-label="Navegação e status da API">
        <button
          type="button"
          className={`jk-api-pill ${estado.apiConectada ? "is-online" : "is-mock"}`}
          onClick={handleAlternarFonte}
          title="Clique para alternar entre API Real (FastAPI) e Mock local"
        >
          {estado.apiConectada ? "🟢 API Real" : "🟡 Mock"}
        </button>

        <button
          type="button"
          className={telaAtual === "player" ? "active" : ""}
          onClick={() => setTelaAtual("player")}
        >
          Tela 1 · Player
        </button>
        <button
          type="button"
          className={telaAtual === "genres" ? "active" : ""}
          onClick={handleIrParaGeneros}
        >
          Tela 2 · Gêneros
        </button>
        <button
          type="button"
          className={telaAtual === "result" ? "active" : ""}
          onClick={() => setTelaAtual("result")}
        >
          Tela 3 · Resultado
        </button>
        <button
          type="button"
          className={telaAtual === "dashboard" ? "active" : ""}
          onClick={() => setLoginAdmAberto(true)}
        >
          Tela 4 · ADM
        </button>

        {estado.musicaAtual?.videoId && telaAtual === "player" && (
          <button
            type="button"
            className="jk-preview-sim"
            onClick={() => setSomLiberado((s) => !s)}
          >
            {somLiberado ? "🔊 Som ON" : "🔇 Ativar Som"}
          </button>
        )}

        {telaAtual === "player" && (
          <>
            <span className="jk-preview-sep" aria-hidden="true" />
            <span className="jk-preview-label">
              👥 {votosAtuais}/{estado.usuariosConectados}
            </span>
            <button
              type="button"
              className="jk-preview-sim"
              onClick={() => handleSimularVotos("tracks")}
              title="Simula +5 votos nas músicas 1–4"
            >
              📱 +5 Músicas
            </button>
            <button
              type="button"
              className="jk-preview-sim"
              onClick={() => handleSimularVotos("more_tracks")}
              title="Simula +5 votos na opção 5 (Mais Músicas do Gênero)"
            >
              🔄 +5 Mais
            </button>
            <button
              type="button"
              className="jk-preview-sim"
              onClick={handleMusicaTerminou}
              title="Simula o término da música atual para iniciar a campeã"
            >
              ⏭ Fim da Música
            </button>
          </>
        )}

        {telaAtual === "genres" && (
          <>
            <span className="jk-preview-sep" aria-hidden="true" />
            <span className="jk-preview-label">
              👥 {votosAtuais}/{estado.usuariosConectados}
            </span>
            <button
              type="button"
              className="jk-preview-sim"
              onClick={() => handleSimularVotos("tracks")}
              title="Simula +5 votos nos gêneros"
            >
              📱 +5 Votos
            </button>
            <button
              type="button"
              className="jk-preview-sim"
              onClick={() => setAcelerarSinal((n) => n + 1)}
              title="Pula o cronômetro de 30s para os últimos 3 segundos"
            >
              ⏩ Timer → 3s
            </button>
          </>
        )}

        {carregandoGeneros && <span className="jk-preview-toast">Buscando no YouTube Music...</span>}
        {!carregandoGeneros && statusFeedback && (
          <span className="jk-preview-toast">{statusFeedback}</span>
        )}
      </nav>

      {telaAtual === "player" && (
        <PlayerView
          musicaAtual={estado.musicaAtual}
          proximaMusicaDefinida={estado.proximaMusicaDefinida}
          opcoesMusicas={estado.opcoesMusicas}
          onVotarMusica={handleVotarMusica}
          onVotarMaisMusicas={handleVotarMaisMusicas}
          onIrParaGeneros={handleIrParaGeneros}
          onAbrirLoginAdm={() => setLoginAdmAberto(true)}
        />
      )}

      {telaAtual === "genres" && (
        <GenreSelectionView
          generosExibidos={estado.generosExibidos}
          todosVotaram={estado.todosVotaramGenero}
          onVotarGenero={handleVotarGenero}
          onEncerrarVotacao={handleEncerrarVotacao}
          onMaisGeneros={handleMaisGeneros}
          acelerarSinal={acelerarSinal}
        />
      )}

      {telaAtual === "result" && (
        <VoteResultView
          resultado={estado.resultadoVotacao}
          onVoltarPlayer={handleVoltarPlayer}
        />
      )}

      {telaAtual === "dashboard" && (
        <DashboardView onVoltarJukebox={handleVoltarPlayer} />
      )}

      <AdminLoginModal
        aberto={loginAdmAberto}
        onFechar={() => setLoginAdmAberto(false)}
        onEntrarDashboard={handleEntrarDashboard}
      />
    </>
  );
}
