import { useCallback, useEffect, useRef, useState } from "react";
import YouTubeAudioPlayer from "./customs/components/YouTubeAudioPlayer";
import { useDeviceContext } from "./customs/utils/deviceDetection";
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
import MobileVoteView, { DesktopMobileOnlyNotice } from "./views/MobileVoteView";
import PlayerView from "./views/PlayerView";
import VoteResultView from "./views/VoteResultView";

/**
 * Orquestrador principal das 5 telas da JukeBox:
 * - Dispositivos móveis (ou /votar no celular): abre exclusivamente a Tela 5 (MobileVoteView).
 * - Desktop / TV: abre as Telas 1..4 sincronizadas em tempo real via WebSocket Observer.
 */
export default function App() {
  const { isMobile, isVoteRoute, isPreviewParam } = useDeviceContext();
  const [simularMobile, setSimularMobile] = useState(false);

  // 1) Celular real (em qualquer rota / ou /votar): tela exclusiva mobile sem scroll
  if (isMobile) {
    return <MobileVoteView />;
  }

  // 2) Desktop abrindo /votar diretamente: reconhece que não é celular e mostra QR Code
  if (isVoteRoute && !isPreviewParam && !simularMobile) {
    return (
      <DesktopMobileOnlyNotice
        onVoltarTv={() => {
          window.history.pushState({}, "", "/");
          window.dispatchEvent(new PopStateEvent("popstate"));
        }}
        onSimularMobile={() => setSimularMobile(true)}
      />
    );
  }

  // 3) Pré-visualização simulada da Tela 5 no desktop (para testes / apresentação)
  if (isPreviewParam || simularMobile) {
    return (
      <MobileVoteView
        modoSimulado
        onSairSimulacao={() => {
          setSimularMobile(false);
          if (isVoteRoute || isPreviewParam) {
            window.history.pushState({}, "", "/");
            window.dispatchEvent(new PopStateEvent("popstate"));
          }
        }}
      />
    );
  }

  return <JukeboxTvApp onAbrirSimuladorMobile={() => setSimularMobile(true)} />;
}

function JukeboxTvApp({ onAbrirSimuladorMobile }) {
  const [telaAtual, setTelaAtual] = useState("player");
  const [loginAdmAberto, setLoginAdmAberto] = useState(false);
  const [acelerarSinal, setAcelerarSinal] = useState(0);
  const [statusFeedback, setStatusFeedback] = useState("");
  const [carregandoGeneros, setCarregandoGeneros] = useState(false);
  const [somLiberado, setSomLiberado] = useState(false);

  const [estado, setEstado] = useState({
    apiConectada: false,
    telaAtiva: "player",
    usuariosConectados: 10,
    celularesConectados: 0,
    rodadaPlayerId: 1,
    rodadaGeneroId: 1,
    totalVotosMusicas: 0,
    votosMaisMusicas: 0,
    votosMudarGenero: 0,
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
      if (snap.eventoRodada === "mudar_genero") {
        setTelaAtual("genres");
        avisar("Mudar Gênero venceu! Abrindo votação de gêneros.");
      } else if (snap.eventoRodada === "novas_musicas") {
        avisar("Mais Músicas venceu! Novas faixas geradas e votos resetados.");
      } else if (snap.eventoRodada === "campea_definida" && snap.proximaMusicaDefinida) {
        avisar(`Campeã definida: ${snap.proximaMusicaDefinida.titulo} (aguardando faixa atual terminar)`);
      } else if (snap.eventoRodada === "nova_faixa_iniciada" && snap.musicaAtual) {
        avisar(`Iniciando campeã: ${snap.musicaAtual.titulo}`);
      } else if (snap.eventoRodada === "voto_cancelado") {
        avisar("Um participante desistiu do voto.");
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

  const telaAtualRef = useRef(telaAtual);
  telaAtualRef.current = telaAtual;

  // Inscrição WebSocket Observer da TV: recebe votos, desistências e presença dos celulares ao vivo
  useEffect(() => {
    const disconnect = jukeboxService.connectRealtime("tv", (snap, evento) => {
      aplicarSnapshot(snap);
      if (telaAtualRef.current === "dashboard") return;

      if (evento === "mudar_genero" || (snap.telaAtiva === "genres" && telaAtualRef.current === "player")) {
        setTelaAtual("genres");
        avisar("Celulares votaram para Mudar Gênero!");
      } else if (evento === "novas_musicas") {
        avisar("Mais Músicas venceu! Novas opções geradas.");
      } else if (evento === "novos_generos") {
        avisar("Mais Gêneros venceu! Lista atualizada e timer reiniciado.");
      } else if (evento === "campea_definida" && snap.proximaMusicaDefinida) {
        avisar(`Próxima definida: ${snap.proximaMusicaDefinida.titulo}`);
      }
    });
    return disconnect;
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
    avisar("Lista atualizada · timer reiniciado para 00:20");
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
    jukeboxService.setActiveScreen("player").then((snap) => {
      if (snap) aplicarSnapshot(snap);
    });
  }, [aplicarSnapshot]);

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
          onClick={handleVoltarPlayer}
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
          onClick={() => {
            setTelaAtual("result");
            jukeboxService.setActiveScreen("result");
          }}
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
        <button
          type="button"
          className="jk-preview-sim"
          onClick={onAbrirSimuladorMobile}
          title="Abrir pré-visualização da 5ª Tela exclusiva para celulares (/votar)"
          data-cy="preview-mobile-screen"
        >
          📱 Tela 5 · Celular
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
          key={estado.rodadaGeneroId}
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
