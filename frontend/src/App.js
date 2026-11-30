import { useCallback, useEffect, useState } from "react";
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
 * Orquestrador principal das 4 telas da JukeBox conectado ao JukeboxService (modo Mock):
 * - Tela 1: PlayerView (progresso vivo; se votos == usuários conectados, pula o timer da música)
 * - Tela 2: GenreSelectionView (votação de 00:30; se votos == usuários conectados, pula o timer -> revela votos 5s -> Tela 3)
 * - Tela 3: VoteResultView (resultado da votação -> retorna em 5s à Tela 1 já no novo gênero)
 * - Tela 4: DashboardView (Dashboard CRUD administrativo após login juke3321 / 3321)
 */
export default function App() {
  const [telaAtual, setTelaAtual] = useState("player");
  const [loginAdmAberto, setLoginAdmAberto] = useState(false);
  const [acelerarSinal, setAcelerarSinal] = useState(0);
  const [mockFeedback, setMockFeedback] = useState("");

  const [estado, setEstado] = useState({
    usuariosConectados: 10,
    totalVotosMusicas: 0,
    totalVotosGeneros: 0,
    todosVotaramGenero: false,
    musicaAtual: NOW_PLAYING_MOCK,
    opcoesMusicas: TRACK_OPTIONS_MOCK,
    generosExibidos: GENRE_SELECTION_SETS[0],
    resultadoVotacao: VOTE_RESULT_MOCK,
  });

  const avisarMock = useCallback((msg) => {
    setMockFeedback(msg);
  }, []);

  useEffect(() => {
    if (!mockFeedback) return undefined;
    const t = setTimeout(() => setMockFeedback(""), 2600);
    return () => clearTimeout(t);
  }, [mockFeedback]);

  // Carga inicial do estado Mock via jukeboxService
  useEffect(() => {
    jukeboxService.getState().then((snap) => {
      setEstado((prev) => ({
        ...prev,
        ...snap,
        resultadoVotacao: snap.resultadoVotacao || prev.resultadoVotacao,
      }));
    });
  }, []);

  // Avança a duração da música tocando (1s em 1s) enquanto estiver na Tela 1
  useEffect(() => {
    if (telaAtual !== "player") return undefined;

    const interval = setInterval(async () => {
      const snap = await jukeboxService.tickProgress(1);
      setEstado((prev) => ({
        ...prev,
        ...snap,
        resultadoVotacao: snap.resultadoVotacao || prev.resultadoVotacao,
      }));
    }, 1000);

    return () => clearInterval(interval);
  }, [telaAtual]);

  const handleVotarMusica = useCallback(
    async (item) => {
      const snap = await jukeboxService.voteTrack(item.id);
      setEstado((prev) => ({ ...prev, ...snap, resultadoVotacao: prev.resultadoVotacao }));
      if (snap.pulouPorQuorum) {
        avisarMock(`Todos votaram (${snap.usuariosConectados}/${snap.usuariosConectados}) · pulou para ${snap.musicaAtual.titulo}`);
      } else {
        avisarMock(`Voto mock (${snap.totalVotosMusicas}/${snap.usuariosConectados}) em #${item.numero}`);
      }
    },
    [avisarMock]
  );

  const handleProximaMusica = useCallback(async () => {
    const snap = await jukeboxService.skipToMostVoted();
    setEstado((prev) => ({ ...prev, ...snap, resultadoVotacao: prev.resultadoVotacao }));
    avisarMock(`Pulou para mais votada: ${snap.musicaAtual.titulo}`);
  }, [avisarMock]);

  const handleIrParaGeneros = useCallback(async () => {
    const snap = await jukeboxService.registerChangeGenreVote(true);
    setEstado((prev) => ({ ...prev, ...snap, resultadoVotacao: prev.resultadoVotacao }));
    setTelaAtual("genres");
  }, []);

  const handleVotarGenero = useCallback(
    async (item) => {
      const snap = await jukeboxService.voteGenre(item.genero);
      setEstado((prev) => ({ ...prev, ...snap, resultadoVotacao: prev.resultadoVotacao }));
      if (snap.todosVotaramGenero) {
        avisarMock(`Todos votaram (${snap.usuariosConectados}/${snap.usuariosConectados}) · encerrando contagem!`);
      } else {
        avisarMock(`Voto mock (${snap.totalVotosGeneros}/${snap.usuariosConectados}) em ${item.genero}`);
      }
    },
    [avisarMock]
  );

  const handleMaisGeneros = useCallback(async () => {
    const snap = await jukeboxService.nextGenrePage();
    setEstado((prev) => ({ ...prev, ...snap, resultadoVotacao: prev.resultadoVotacao }));
    avisarMock("Lista atualizada · timer reiniciado para 00:30");
  }, [avisarMock]);

  const handleEncerrarVotacao = useCallback(async (vencedor) => {
    const snap = await jukeboxService.finalizeGenreVoting(vencedor);
    setEstado((prev) => ({
      ...prev,
      ...snap,
      resultadoVotacao: snap.resultadoVotacao || prev.resultadoVotacao,
    }));
    setTelaAtual("result");
  }, []);

  const handleVoltarPlayer = useCallback(() => {
    setTelaAtual("player");
  }, []);

  const handleSimularVotos = async () => {
    const snap = await jukeboxService.simulateMobileVotes(telaAtual, 5);
    setEstado((prev) => ({ ...prev, ...snap, resultadoVotacao: prev.resultadoVotacao }));
    if (telaAtual === "player") {
      if (snap.pulouPorQuorum) {
        avisarMock(`Quórum total (${snap.usuariosConectados}/${snap.usuariosConectados}) · pulou para ${snap.musicaAtual.titulo}`);
      } else {
        avisarMock(`Votos simulados: ${snap.totalVotosMusicas}/${snap.usuariosConectados}`);
      }
    } else if (telaAtual === "genres") {
      if (snap.todosVotaramGenero) {
        avisarMock(`Quórum total (${snap.usuariosConectados}/${snap.usuariosConectados}) · pulando timer!`);
      } else {
        avisarMock(`Votos simulados: ${snap.totalVotosGeneros}/${snap.usuariosConectados}`);
      }
    }
  };

  const handleEntrarDashboard = () => {
    setLoginAdmAberto(false);
    setTelaAtual("dashboard");
  };

  const votosAtuais =
    telaAtual === "genres" ? estado.totalVotosGeneros : estado.totalVotosMusicas;

  return (
    <>
      {/* Barra discreta de navegação e testes Mock */}
      <nav className="jk-preview-bar" aria-label="Navegação e simulador Mock">
        <span className="jk-preview-label">Mock:</span>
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

        {(telaAtual === "player" || telaAtual === "genres") && (
          <>
            <span className="jk-preview-sep" aria-hidden="true" />
            <span className="jk-preview-label">
              👥 {votosAtuais}/{estado.usuariosConectados} votos
            </span>
            <button
              type="button"
              className="jk-preview-sim"
              onClick={handleSimularVotos}
              title="Simula +5 votos chegando de celulares no mock"
            >
              📱 +5 Votos
            </button>
          </>
        )}

        {telaAtual === "genres" && (
          <button
            type="button"
            className="jk-preview-sim"
            onClick={() => setAcelerarSinal((n) => n + 1)}
            title="Pula o cronômetro de 30s para os últimos 3 segundos"
          >
            ⏩ Timer → 3s
          </button>
        )}

        {mockFeedback && <span className="jk-preview-toast">{mockFeedback}</span>}
      </nav>

      {telaAtual === "player" && (
        <PlayerView
          musicaAtual={estado.musicaAtual}
          opcoesMusicas={estado.opcoesMusicas}
          onVotarMusica={handleVotarMusica}
          onProximaMusica={handleProximaMusica}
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
