import { useDashboardController } from "../customs/hooks/useDashboardController";
import ArtistasChart from "./components/ArtistasChart";
import CantorSection from "./components/CantorSection";
import DancabilidadeChart from "./components/DancabilidadeChart";
import ImproprioChart from "./components/ImproprioChart";
import ModalAtualizar from "./components/ModalAtualizar";
import ModalCriarMusica from "./components/ModalCriarMusica";
import ModalDeletar from "./components/ModalDeletar";
import PopularidadeChart from "./components/PopularidadeChart";
import ResumoKpis from "./components/ResumoKpis";
import SqlBanner from "./components/SqlBanner";
import TopMusicasTable from "./components/TopMusicasTable";

/**
 * TELA 4 — Dashboard Administrativo com métricas analíticas e CRUD do catálogo.
 */
export default function DashboardView({ onVoltarJukebox }) {
  const {
    dados,
    filtros,
    loading,
    backendOffline,
    versaoCatalogo,
    atualizarFiltro,
    cantorSelecionado,
    setCantorSelecionado,
    cantorDetalhe,
    carregandoCantor,
    modalCriarAberto,
    setModalCriarAberto,
    modalAtualizarAberto,
    setModalAtualizarAberto,
    itemParaAtualizar,
    modalDeletarAberto,
    setModalDeletarAberto,
    musicaParaDeletar,
    handleSalvarNovaMusica,
    handleSalvarAtualizar,
    handleConfirmarDeletar,
    abrirAtualizarMusica,
    abrirDeletar,
    sqlInfo,
    fecharSqlBanner,
  } = useDashboardController();

  return (
    <div className="app" data-cy="screen-dashboard">
      <header className="topo">
        <div className="marca">
          <span className="logo">🎧</span>
          <div>
            <h1>
              Jukebox <span>Dashboard ADM</span>
            </h1>
          </div>
        </div>

        <div className="acoes-topo">
          {onVoltarJukebox && (
            <button
              type="button"
              className="jk-ghost-btn"
              onClick={onVoltarJukebox}
              data-cy="dashboard-back-jukebox"
            >
              ← Voltar à JukeBox
            </button>
          )}

          <button
            className="btn-add-musica"
            onClick={() => setModalCriarAberto(true)}
            title="Adicionar nova música ao catálogo"
          >
            ➕ Adicionar Música
          </button>

          <div className="filtros">
            <label>
              Gênero
              <select
                value={filtros.genero}
                onChange={(e) => atualizarFiltro("genero", e.target.value)}
              >
                <option value="">Todos</option>
                {dados.listaGeneros.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
            {filtros.genero && (
              <button
                className="btn-limpar"
                onClick={() => atualizarFiltro("genero", "")}
              >
                ✕ Limpar
              </button>
            )}
          </div>
        </div>
      </header>

      <SqlBanner sqlInfo={sqlInfo} onFechar={fecharSqlBanner} />

      {backendOffline && (
        <div className="aviso-offline">
          <span>⚠️ Não foi possível conectar à API no momento.</span>
        </div>
      )}

      {loading && <div className="loading-bar" />}

      <main className={loading ? "carregando" : ""}>
        <ResumoKpis resumo={dados.resumo} />

        <div className="grid">
          <CantorSection
            cantores={dados.cantores}
            cantorSelecionado={cantorSelecionado}
            cantorDetalhe={cantorDetalhe}
            carregandoCantor={carregandoCantor}
            onSelecionarCantor={setCantorSelecionado}
            onAbrirDeletar={abrirDeletar}
            onAbrirAtualizarMusica={abrirAtualizarMusica}
            versaoCatalogo={versaoCatalogo}
          />

          <TopMusicasTable
            musicas={dados.topMusicas}
            limit={filtros.limitTop}
            onLimitChange={(v) => atualizarFiltro("limitTop", v)}
            onAbrirDeletar={abrirDeletar}
            onAbrirAtualizarMusica={abrirAtualizarMusica}
          />

          <DancabilidadeChart generos={dados.generos} />

          <ArtistasChart artistas={dados.artistas} />

          <ImproprioChart dados={dados.improprio} />

          <PopularidadeChart faixas={dados.faixas} />
        </div>
      </main>

      <ModalCriarMusica
        aberto={modalCriarAberto}
        onFechar={() => setModalCriarAberto(false)}
        onSalvar={handleSalvarNovaMusica}
        listaGeneros={dados.listaGeneros}
        cantores={dados.cantores}
      />

      <ModalAtualizar
        aberto={modalAtualizarAberto}
        onFechar={() => setModalAtualizarAberto(false)}
        onSalvar={handleSalvarAtualizar}
        itemPreDefinido={itemParaAtualizar}
      />

      <ModalDeletar
        aberto={modalDeletarAberto}
        onFechar={() => setModalDeletarAberto(false)}
        onConfirmar={handleConfirmarDeletar}
        musicaParaDeletar={musicaParaDeletar}
      />

      <footer className="rodape-container">
        <div className="rodape muted">
          DCA3603 • Engenharia de Software • UFRN 2026.2 — Grupo 7
        </div>
      </footer>
    </div>
  );
}
