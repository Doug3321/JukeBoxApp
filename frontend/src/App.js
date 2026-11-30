import { useCallback, useState } from "react";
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
 * Orquestrador principal das 4 telas da JukeBox:
 * - Tela 1: PlayerView (Tocando Agora + opções 1..4 + 5 Próxima + 6 Pular Gênero + link ADM)
 * - Tela 2: GenreSelectionView (Músicas mais votadas de 7 gêneros + 8 Mais gêneros)
 * - Tela 3: VoteResultView (Resultado da votação + aviso do novo gênero -> volta à Tela 1)
 * - Tela 4: DashboardView (Dashboard CRUD administrativo após login ADM)
 */
export default function App() {
  const [telaAtual, setTelaAtual] = useState("player");
  const [loginAdmAberto, setLoginAdmAberto] = useState(false);
  const [paginaGeneros, setPaginaGeneros] = useState(0);
  const [resultadoVotacao, setResultadoVotacao] = useState(VOTE_RESULT_MOCK);

  const generosExibidos = GENRE_SELECTION_SETS[paginaGeneros % GENRE_SELECTION_SETS.length];

  const handleSelecionarGenero = useCallback((itemGenero) => {
    setResultadoVotacao({
      generoEscolhido: itemGenero.genero,
      corGenero: itemGenero.cor,
      musicaEscolhida: itemGenero.musica,
      artista: itemGenero.artista,
      votosVencedor: itemGenero.votos,
      totalVotos: 86,
      capaUrl: itemGenero.capaUrl,
    });
    setTelaAtual("result");
  }, []);

  const handleVoltarPlayer = useCallback(() => {
    setTelaAtual("player");
  }, []);

  const handleMaisGeneros = () => {
    setPaginaGeneros((p) => (p + 1) % GENRE_SELECTION_SETS.length);
  };

  const handleEntrarDashboard = () => {
    setLoginAdmAberto(false);
    setTelaAtual("dashboard");
  };

  return (
    <>
      {/* Barra discreta para facilitar a visualização rápida das 4 telas durante o desenvolvimento */}
      <nav className="jk-preview-bar" aria-label="Navegação rápida das telas">
        <span className="jk-preview-label">Visualização das Telas:</span>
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
          onClick={() => setTelaAtual("genres")}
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
          Tela 4 · Dashboard ADM
        </button>
      </nav>

      {telaAtual === "player" && (
        <PlayerView
          musicaAtual={NOW_PLAYING_MOCK}
          opcoesMusicas={TRACK_OPTIONS_MOCK}
          onIrParaGeneros={() => setTelaAtual("genres")}
          onAbrirLoginAdm={() => setLoginAdmAberto(true)}
        />
      )}

      {telaAtual === "genres" && (
        <GenreSelectionView
          generosExibidos={generosExibidos}
          onSelecionarGenero={handleSelecionarGenero}
          onMaisGeneros={handleMaisGeneros}
        />
      )}

      {telaAtual === "result" && (
        <VoteResultView
          resultado={resultadoVotacao}
          onVoltarPlayer={handleVoltarPlayer}
        />
      )}

      {telaAtual === "dashboard" && (
        <DashboardView onVoltarJukebox={() => setTelaAtual("player")} />
      )}

      <AdminLoginModal
        aberto={loginAdmAberto}
        onFechar={() => setLoginAdmAberto(false)}
        onEntrarDashboard={handleEntrarDashboard}
      />
    </>
  );
}
