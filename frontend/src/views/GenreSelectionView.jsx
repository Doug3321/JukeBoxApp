import { useEffect, useMemo, useState } from "react";
import { fmtSegundos } from "../customs/utils/formatters";

const TEMPO_VOTACAO_SEGUNDOS = 60;
const TEMPO_EXIBICAO_VOTOS_MS = 5000;

/**
 * TELA 2 — Seleção de Música para Mudança de Gênero (sem rolagem).
 * - Exibe 7 músicas representantes de gêneros sorteados (1..7) + 8 (Mais Gêneros).
 * - Contagem regressiva de 01:00 para escolha do novo gênero.
 * - Clicar em "8 - Mais Gêneros" atualiza a lista e reinicia o contador para 01:00.
 * - Ao fim da contagem, exibe os votos por 5 segundos (sem contador desses 5s)
 *   e avança automaticamente para a Tela 3 (Resultado da Votação).
 */
export default function GenreSelectionView({
  generosExibidos,
  onSelecionarGenero,
  onMaisGeneros,
}) {
  const [tempoRestante, setTempoRestante] = useState(TEMPO_VOTACAO_SEGUNDOS);
  const [exibindoVotos, setExibindoVotos] = useState(false);

  const generoVencedor = useMemo(() => {
    if (!generosExibidos.length) return null;
    return generosExibidos.reduce((maior, atual) =>
      atual.votos > maior.votos ? atual : maior
    );
  }, [generosExibidos]);

  // Cronômetro regressivo de 1 minuto
  useEffect(() => {
    if (exibindoVotos) return undefined;

    if (tempoRestante <= 0) {
      setExibindoVotos(true);
      return undefined;
    }

    const timer = setInterval(() => {
      setTempoRestante((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [tempoRestante, exibindoVotos]);

  // Após encerrar a contagem, exibe os votos por 5 segundos e vai para a Tela 3
  useEffect(() => {
    if (!exibindoVotos || !generoVencedor) return undefined;

    const timeout = setTimeout(() => {
      onSelecionarGenero(generoVencedor);
    }, TEMPO_EXIBICAO_VOTOS_MS);

    return () => clearTimeout(timeout);
  }, [exibindoVotos, generoVencedor, onSelecionarGenero]);

  const handleMaisGeneros = () => {
    onMaisGeneros();
    setExibindoVotos(false);
    setTempoRestante(TEMPO_VOTACAO_SEGUNDOS);
  };

  const progressoTimer = Math.round((tempoRestante / TEMPO_VOTACAO_SEGUNDOS) * 100);
  const tempoCritico = !exibindoVotos && tempoRestante <= 10;

  return (
    <div className="jk-screen jk-screen-genres" data-cy="screen-genre-selection">
      <header className="jk-header jk-header-compact">
        <div className="jk-brand">
          <span className="jk-brand-icon jk-brand-icon-sm" aria-hidden="true">
            🎚️
          </span>
          <div>
            <span className="jk-brand-title jk-brand-title-sm">
              MUDAR <span>GÊNERO</span>
            </span>
          </div>
        </div>

        {/* Cronômetro de 1 minuto da votação */}
        <div
          className={`jk-timer-box ${tempoCritico ? "is-urgent" : ""} ${
            exibindoVotos ? "is-done" : ""
          }`}
          data-cy="genre-vote-timer"
        >
          <span className="jk-timer-label">
            {exibindoVotos ? "Votação encerrada" : "Tempo para votar"}
          </span>
          <span className="jk-timer-value">{fmtSegundos(tempoRestante)}</span>
        </div>
      </header>

      {/* Barra visual do tempo restante */}
      <div className="jk-timer-bar-track" aria-hidden="true">
        <div
          className={`jk-timer-bar-fill ${tempoCritico ? "is-urgent" : ""}`}
          style={{ width: `${progressoTimer}%` }}
        />
      </div>

      <section className="jk-panel jk-panel-genres">
        <div className="jk-panel-header jk-panel-header-compact">
          <div>
            <h2>Escolha o Próximo Gênero</h2>
            <p className="muted small">
              A música escolhida define o próximo gênero principal exibido na JukeBox
            </p>
          </div>
        </div>

        <div className="jk-genre-grid jk-genre-grid-fit">
          {generosExibidos.map((item) => {
            const isVencedor = exibindoVotos && generoVencedor?.genero === item.genero;

            return (
              <button
                key={`${item.numero}-${item.genero}`}
                type="button"
                className={`jk-key-card jk-genre-card ${isVencedor ? "is-winner" : ""}`}
                style={{ "--key-accent": item.cor }}
                onClick={() => onSelecionarGenero(item)}
                data-cy={`genre-option-${item.numero}`}
              >
                <span className="jk-key-num">{item.numero}</span>

                <div className="jk-genre-card-body">
                  <span className="jk-genre-pill">{item.genero}</span>
                  <span className="jk-genre-track-name">{item.musica}</span>
                  <span className="jk-genre-track-artist">{item.artista}</span>
                </div>

                {exibindoVotos && (
                  <span className="jk-vote-reveal" data-cy={`genre-votes-${item.numero}`}>
                    <strong>{item.votos}</strong>
                    <small>votos</small>
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            className="jk-key-card jk-key-action-more jk-genre-card"
            onClick={handleMaisGeneros}
            data-cy="genre-option-more"
          >
            <span className="jk-key-num">8</span>

            <div className="jk-genre-card-body">
              <span className="jk-genre-track-name">Mais Gêneros</span>
              <span className="jk-genre-track-artist">Atualizar a lista de gêneros</span>
            </div>

            <span className="jk-key-meta">🔄 Atualizar</span>
          </button>
        </div>
      </section>
    </div>
  );
}
