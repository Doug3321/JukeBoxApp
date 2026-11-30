import OptionKeyCard from "../customs/components/OptionKeyCard";
import { fmtSegundos } from "../customs/utils/formatters";

/**
 * TELA 1 — Tela de Tocar Música (Exibição Principal da JukeBox — sem rolagem).
 * - Centro: capa do álbum com disco de vinil girando, gênero principal em destaque
 *   (subgêneros quase invisíveis), título, artista, álbum, classificação e progresso.
 * - Parte inferior: opções numeradas 1..4 (excluindo a música atual e sem contagem de votos),
 *   5 (Próxima música) e 6 (Pular gênero -> Tela 2). Votação feita pelo celular.
 * - Rodapé: opção para acessar configurações de ADM (login -> Tela 4).
 */
export default function PlayerView({
  musicaAtual,
  opcoesMusicas,
  onIrParaGeneros,
  onAbrirLoginAdm,
}) {
  const progressoPercent = Math.min(
    100,
    Math.round((musicaAtual.tempoAtualSegundos / musicaAtual.duracaoSegundos) * 100)
  );

  // Garante que a música que está tocando nunca apareça na lista de opções
  const opcoesFiltradas = opcoesMusicas
    .filter(
      (item) =>
        item.id !== musicaAtual.id &&
        item.titulo.trim().toLowerCase() !== musicaAtual.titulo.trim().toLowerCase()
    )
    .slice(0, 4);

  return (
    <div className="jk-screen jk-screen-player" data-cy="screen-player">
      {/* Cabeçalho compacto da JukeBox (sem "Tocando Agora") */}
      <header className="jk-header jk-header-compact">
        <div className="jk-brand">
          <span className="jk-brand-icon jk-brand-icon-sm" aria-hidden="true">
            🎵
          </span>
          <span className="jk-brand-title jk-brand-title-sm">
            JUKE<span>BOX</span>
          </span>
        </div>

        <span className="jk-mobile-cue">📱 Vote pelo celular usando o número</span>
      </header>

      {/* CENTRO DA TELA — Música em Reprodução com Disco Girando */}
      <section className="jk-stage jk-stage-fit">
        <div className="jk-vinyl-showcase">
          <div className="jk-cover-sleeve">
            <img
              src={musicaAtual.capaUrl}
              alt={`Capa do álbum ${musicaAtual.album}`}
              className="jk-cover-img"
            />
          </div>

          <div className="jk-vinyl-disc" aria-hidden="true">
            <div className="jk-vinyl-grooves" />
            <div className="jk-vinyl-label">
              <img src={musicaAtual.capaUrl} alt="" />
              <span className="jk-vinyl-hole" />
            </div>
          </div>
        </div>

        <div className="jk-track-info">
          {/* Gênero principal em destaque + subgêneros bem discretos */}
          <div className="jk-genre-block">
            <span className="jk-genre-main" data-cy="main-genre">
              {musicaAtual.generoPrincipal}
            </span>
            <span className="jk-subgenres" title="Subgêneros relacionados">
              {musicaAtual.subgeneros.join(" · ")}
            </span>
          </div>

          <h1 className="jk-track-title" data-cy="track-title">
            {musicaAtual.titulo}
          </h1>

          <p className="jk-track-artist">{musicaAtual.artista}</p>

          <div className="jk-track-meta-row">
            <span className="jk-meta-chip">
              💿 Álbum: <strong>{musicaAtual.album}</strong>
            </span>
            <span className="jk-meta-chip jk-meta-rating">
              ⭐ Classificação: <strong>{musicaAtual.notaClassificacao}</strong>
              <span className="jk-classification-tag">{musicaAtual.classificacao}</span>
            </span>
          </div>

          {/* Barra de Progresso e Duração */}
          <div className="jk-progress-area">
            <div className="jk-progress-track">
              <div
                className="jk-progress-fill"
                style={{ width: `${progressoPercent}%` }}
              />
            </div>
            <div className="jk-progress-times">
              <span>{fmtSegundos(musicaAtual.tempoAtualSegundos)}</span>
              <span>{fmtSegundos(musicaAtual.duracaoSegundos)}</span>
            </div>
          </div>
        </div>
      </section>

      {/* PARTE DE BAIXO — Opções 1..4 (sem contagem de votos) + 5 Próxima + 6 Pular Gênero */}
      <section className="jk-panel jk-panel-compact">
        <div className="jk-panel-header jk-panel-header-compact">
          <h2>
            Músicas de <span className="jk-accent">{musicaAtual.generoPrincipal}</span>
          </h2>
          <span className="muted small">Escolha o número no seu celular</span>
        </div>

        <div className="jk-options-grid jk-options-grid-compact">
          {opcoesFiltradas.map((item, idx) => (
            <OptionKeyCard
              key={item.id}
              numero={idx + 1}
              titulo={`${item.artista} — ${item.titulo}`}
              subtitulo={`Álbum: ${item.album} · ${item.duracao}`}
              variante="default"
              dataCy={`track-option-${idx + 1}`}
            />
          ))}

          <OptionKeyCard
            numero={5}
            titulo="Próxima Música"
            subtitulo="Pula para a música mais votada da lista"
            variante="action-next"
            meta="⏭ Pular"
            dataCy="option-next-track"
          />

          <OptionKeyCard
            numero={6}
            titulo="Pular Gênero"
            subtitulo="Trocar o gênero principal da JukeBox"
            variante="action-genre"
            meta="🔀 Gêneros"
            onClick={onIrParaGeneros}
            dataCy="option-skip-genre"
          />
        </div>
      </section>

      {/* RODAPÉ — Acesso às Configurações de ADM (Tela 4 via Login) */}
      <footer className="jk-footer jk-footer-compact">
        <span className="muted small">Grupo 7 • Projeto JukeBox • DCA3603</span>
        <button
          type="button"
          className="jk-admin-trigger"
          onClick={onAbrirLoginAdm}
          data-cy="open-admin-login"
        >
          🔒 Acessar configurações de ADM
        </button>
      </footer>
    </div>
  );
}
