import { useCallback, useEffect, useRef, useState } from "react";
import YouTubeAudioPlayer from "./customs/components/YouTubeAudioPlayer";
import { useDeviceContext } from "./customs/utils/deviceDetection";
import { jukeboxService } from "./services/jukeboxService";
import AdminLoginModal from "./views/AdminLoginModal";
import DashboardView from "./views/DashboardView";
import GenreSelectionView from "./views/GenreSelectionView";
import MobileVoteView, { DesktopMobileOnlyNotice } from "./views/MobileVoteView";
import PlayerView from "./views/PlayerView";
import VoteResultView from "./views/VoteResultView";

/**
 * Orquestrador final das 5 telas da JukeBox:
 * - Dispositivo móvel (ou /votar no celular): abre exclusivamente a Tela 5 (MobileVoteView).
 * - Desktop / TV: inicia sempre na Tela 2 (Escolha de Gênero) -> Tela 3 (Resultado +
 *   pré-carregamento da música na API/YouTube) -> Tela 1 (Player tocando a música votada).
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

  // 3) Pré-visualização simulada apenas se acessada explicitamente (?preview=mobile)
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

  return <JukeboxTvApp />;
}

function JukeboxTvApp() {
  // Ao iniciar do zero, o aplicativo sempre começa na Tela 2 (Escolha de Gênero)
  const [telaAtual, setTelaAtual] = useState("genres");
  const [loginAdmAberto, setLoginAdmAberto] = useState(false);
  const [somLiberado, setSomLiberado] = useState(true);
  const [carregandoInicial, setCarregandoInicial] = useState(true);

  const [estado, setEstado] = useState({
    apiConectada: false,
    telaAtiva: "genres",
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
    musicaAtual: null,
    proximaMusicaDefinida: null,
    opcoesMusicas: [],
    generosExibidos: [],
    resultadoVotacao: null,
  });

  const finalizePromiseRef = useRef(null);
  const telaAtualRef = useRef(telaAtual);
  telaAtualRef.current = telaAtual;

  const musicaAtualRef = useRef(estado.musicaAtual);
  musicaAtualRef.current = estado.musicaAtual;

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

  // Garante sempre API Real e carrega o estado inicial (começando na Tela 2)
  useEffect(() => {
    jukeboxService.setUseMock(false);
    let ativo = true;

    jukeboxService.getState(true).then((snap) => {
      if (!ativo) return;
      aplicarSnapshot(snap);
      // Se o backend já tiver uma faixa tocando na Tela 1, acompanha; do zero inicia na Tela 2
      if (snap?.telaAtiva === "player" && snap?.musicaAtual) {
        setTelaAtual("player");
      } else {
        setTelaAtual("genres");
      }
      setCarregandoInicial(false);
    });

    return () => {
      ativo = false;
    };
  }, [aplicarSnapshot]);

  // Inscrição WebSocket Observer da TV: recebe votos, desistências e mudanças de tela dos celulares
  useEffect(() => {
    const disconnect = jukeboxService.connectRealtime("tv", (snap, evento) => {
      aplicarSnapshot(snap);
      if (telaAtualRef.current === "dashboard") return;

      if (
        evento === "mudar_genero" ||
        (snap.telaAtiva === "genres" && telaAtualRef.current === "player")
      ) {
        setTelaAtual("genres");
      }
    });
    return disconnect;
  }, [aplicarSnapshot]);

  // Fallback de progresso local apenas se uma faixa não tiver videoId do YouTube
  useEffect(() => {
    if (telaAtual !== "player") return undefined;

    const interval = setInterval(async () => {
      const atual = musicaAtualRef.current;
      if (!atual || atual.videoId) return;

      const snap = await jukeboxService.tickProgress(1, atual);
      if (snap) {
        aplicarSnapshot(snap);
      } else {
        setEstado((prev) => ({
          ...prev,
          musicaAtual: prev.musicaAtual
            ? {
                ...prev.musicaAtual,
                tempoAtualSegundos: Math.min(
                  prev.musicaAtual.duracaoSegundos,
                  (prev.musicaAtual.tempoAtualSegundos || 0) + 1
                ),
              }
            : null,
        }));
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [telaAtual, aplicarSnapshot]);

  const handleYouTubeProgress = useCallback((tempoAtualSegundos, duracaoSegundos) => {
    jukeboxService.syncElapsed(tempoAtualSegundos);
    setEstado((prev) => {
      if (!prev.musicaAtual) return prev;
      return {
        ...prev,
        musicaAtual: {
          ...prev.musicaAtual,
          tempoAtualSegundos,
          duracaoSegundos: duracaoSegundos || prev.musicaAtual.duracaoSegundos,
        },
      };
    });
  }, []);

  const handleVotarMusica = useCallback(
    async (item) => {
      const snap = await jukeboxService.voteTrack(item.id);
      aplicarSnapshot(snap);
    },
    [aplicarSnapshot]
  );

  const handleVotarMaisMusicas = useCallback(async () => {
    const snap = await jukeboxService.voteMoreGenreTracks();
    aplicarSnapshot(snap);
  }, [aplicarSnapshot]);

  const handleMusicaTerminou = useCallback(async () => {
    const snap = await jukeboxService.songEnded();
    if (!snap) return;
    aplicarSnapshot(snap);
  }, [aplicarSnapshot]);

  const handleIrParaGeneros = useCallback(async () => {
    setTelaAtual("genres");
    const snap = await jukeboxService.openGenreSelection();
    aplicarSnapshot(snap);
  }, [aplicarSnapshot]);

  const handleVotarGenero = useCallback(
    async (item) => {
      const snap = await jukeboxService.voteGenre(item.genero);
      aplicarSnapshot(snap);
    },
    [aplicarSnapshot]
  );

  const handleMaisGeneros = useCallback(async () => {
    const snap = await jukeboxService.nextGenrePage();
    aplicarSnapshot(snap);
  }, [aplicarSnapshot]);

  // Ao encerrar a Tela 2: entra IMEDIATAMENTE na Tela 3 (5s) e usa esse tempo
  // para buscar o video_id/capa na API e já pré-carregar o áudio no YouTube Player!
  const handleEncerrarVotacao = useCallback(
    (vencedor) => {
      const totalVotos = (estado.generosExibidos || []).reduce(
        (acc, g) => acc + (g.votos || 0),
        0
      );

      if (vencedor) {
        setEstado((prev) => ({
          ...prev,
          telaAtiva: "result",
          resultadoVotacao: {
            generoEscolhido: vencedor.genero,
            corGenero: vencedor.cor,
            musicaEscolhida: vencedor.musica,
            artista: vencedor.artista,
            album: vencedor.album,
            votosVencedor: vencedor.votos || 0,
            totalVotos: Math.max(totalVotos, vencedor.votos || 0),
            capaUrl: vencedor.capaUrl || null,
          },
        }));
      }

      setTelaAtual("result");

      // Baixa/enriquece a faixa vencedora na API enquanto a Tela 3 fica exibida por 5s
      const promessa = jukeboxService
        .finalizeGenreVoting(vencedor)
        .then((snap) => {
          aplicarSnapshot(snap);
          return snap;
        })
        .catch(() => null);

      finalizePromiseRef.current = promessa;
    },
    [aplicarSnapshot, estado.generosExibidos]
  );

  // Ao fim dos 5s da Tela 3: garante que o pré-carregamento terminou e inicia a Tela 1 tocando!
  const handleVoltarPlayer = useCallback(async () => {
    if (finalizePromiseRef.current) {
      await finalizePromiseRef.current;
      finalizePromiseRef.current = null;
    }

    if (!musicaAtualRef.current) {
      const snap = await jukeboxService.getState(false);
      aplicarSnapshot(snap);
    }

    if (musicaAtualRef.current) {
      setTelaAtual("player");
      jukeboxService.setActiveScreen("player").then((snap) => {
        if (snap) aplicarSnapshot(snap);
      });
    } else {
      setTelaAtual("genres");
    }
  }, [aplicarSnapshot]);

  const handleEntrarDashboard = () => {
    setLoginAdmAberto(false);
    setTelaAtual("dashboard");
  };

  if (carregandoInicial) {
    return (
      <div className="jk-screen jk-screen-center">
        <div className="jk-brand">
          <span className="jk-brand-icon" aria-hidden="true">
            🎵
          </span>
          <span className="jk-brand-title">
            JUKE<span>BOX</span>
          </span>
        </div>
        <p className="muted">Preparando a JukeBox...</p>
      </div>
    );
  }

  return (
    <>
      {/* Player oficial do YouTube Music: pré-carrega durante a Tela 3 e toca na Tela 1 */}
      <YouTubeAudioPlayer
        videoId={estado.musicaAtual?.videoId}
        ativo={telaAtual === "player"}
        somLiberado={somLiberado}
        onProgress={handleYouTubeProgress}
        onEnded={handleMusicaTerminou}
      />

      {telaAtual === "player" && estado.musicaAtual && (
        <PlayerView
          musicaAtual={estado.musicaAtual}
          proximaMusicaDefinida={estado.proximaMusicaDefinida}
          opcoesMusicas={estado.opcoesMusicas}
          somLiberado={somLiberado}
          onToggleSom={() => setSomLiberado((s) => !s)}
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
        />
      )}

      {telaAtual === "result" && estado.resultadoVotacao && (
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
