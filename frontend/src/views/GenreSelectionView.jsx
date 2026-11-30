import OptionKeyCard from "../customs/components/OptionKeyCard";

/**
 * TELA 2 — Seleção de Música para Mudança de Gênero.
 * Exibe músicas mais votadas de 7 gêneros sorteados (1..7)
 * e a opção 8 (Mais gêneros) para carregar um novo conjunto de gêneros.
 * Ao selecionar uma opção (1..7), exibe a Tela 3 (Resultado da Votação).
 */
export default function GenreSelectionView({
  generosExibidos,
  onSelecionarGenero,
  onMaisGeneros,
  onVoltarPlayer,
}) {
  return (
    <div className="jk-screen" data-cy="screen-genre-selection">
      <header className="jk-header">
        <div className="jk-brand">
          <span className="jk-brand-icon" aria-hidden="true">
            🎚️
          </span>
          <div>
            <span className="jk-brand-title">
              TROCAR <span>GÊNERO</span>
            </span>
            <p className="jk-brand-sub">
              Escolha a música mais votada do gênero que vai assumir a JukeBox
            </p>
          </div>
        </div>

        <button
          type="button"
          className="jk-ghost-btn"
          onClick={onVoltarPlayer}
          data-cy="back-to-player"
        >
          ← Voltar ao Player
        </button>
      </header>

      <section className="jk-panel jk-panel-full">
        <div className="jk-panel-header">
          <div>
            <h2>Músicas em Destaque por Gênero</h2>
            <p className="muted small">
              A música escolhida define o próximo gênero principal exibido na Tela 1
            </p>
          </div>
          <span className="jk-panel-hint">Teclado numérico: 1 – 8</span>
        </div>

        <div className="jk-genre-grid">
          {generosExibidos.map((item) => (
            <OptionKeyCard
              key={`${item.numero}-${item.genero}`}
              numero={item.numero}
              titulo={item.genero}
              subtitulo={`${item.artista} — ${item.musica}`}
              badge="Mais votada"
              meta={`${item.votos} votos`}
              variante="genre"
              corDestaque={item.cor}
              onClick={() => onSelecionarGenero(item)}
              dataCy={`genre-option-${item.numero}`}
            />
          ))}

          <OptionKeyCard
            numero={8}
            titulo="Mais Gêneros"
            subtitulo="Atualiza a lista exibindo gêneros diferentes dos atuais"
            variante="action-more"
            meta="🔄 Atualizar"
            onClick={onMaisGeneros}
            dataCy="genre-option-more"
          />
        </div>
      </section>

      <footer className="jk-footer">
        <span className="muted small">
          Selecione de 1 a 7 para confirmar o novo gênero ou 8 para sortear outros estilos
        </span>
      </footer>
    </div>
  );
}
