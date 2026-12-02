import { useEffect, useMemo, useRef, useState } from "react";
import QrCodeBox from "../customs/components/QrCodeBox";
import { getMobileVoteUrl } from "../customs/utils/deviceDetection";
import { fmtSegundos } from "../customs/utils/formatters";

const TEMPO_VOTACAO_SEGUNDOS = 20;
const TEMPO_EXIBICAO_VOTOS_MS = 5000;

function escolherVencedorComDesempate(lista) {
  if (!lista?.length) return null;
  const maiorVotos = Math.max(...lista.map((item) => item.votos || 0));
  const empatados = lista.filter((item) => (item.votos || 0) === maiorVotos);
  return empatados[Math.floor(Math.random() * empatados.length)];
}

/**
 * TELA 2 — Seleção de Música para Mudança de Gênero (sem rolagem).
 * - Exibe 7 músicas representantes de gêneros sorteados (1..7) + 8 (Mais Gêneros).
 * - Contagem regressiva de 00:20 para escolha do novo gênero.
 * - Se o número de votos igualar o número de usuários conectados, pula o timer imediatamente.
 * - Clicar em "8 - Mais Gêneros" atualiza a lista e reinicia o contador para 00:20.
 * - Ao fim da contagem, exibe os votos por 5 segundos (sem contador desses 5s)
 *   e avança automaticamente para a Tela 3 (Resultado da Votação).
 */
export default function GenreSelectionView({
  generosExibidos,
  todosVotaram = false,
  adminLogado = false,
  onSairAdmin,
  onVotarGenero,
  onEncerrarVotacao,
  onMaisGeneros,
  acelerarSinal = 0,
}) {
  const [tempoRestante, setTempoRestante] = useState(TEMPO_VOTACAO_SEGUNDOS);
  const [exibindoVotos, setExibindoVotos] = useState(false);
  const [vencedorFixado, setVencedorFixado] = useState(null);
  const vencedorFixadoRef = useRef(null);

  const generoVencedor = useMemo(() => {
    if (vencedorFixado) return vencedorFixado;
    if (!generosExibidos.length) return null;
    return generosExibidos.reduce((maior, atual) =>
      atual.votos > maior.votos ? atual : maior
    );
  }, [generosExibidos, vencedorFixado]);

  // Se todos os usuários conectados já votaram, pula o timer imediatamente
  useEffect(() => {
    if (todosVotaram && !exibindoVotos) {
      setTempoRestante(0);
    }
  }, [todosVotaram, exibindoVotos]);

  // Atalho de teste (mock): acelera o cronômetro para 3 segundos restantes
  useEffect(() => {
    if (acelerarSinal > 0 && !exibindoVotos) {
      setTempoRestante(3);
    }
  }, [acelerarSinal, exibindoVotos]);

  // Cronômetro regressivo de 20 segundos
  useEffect(() => {
    if (exibindoVotos) return undefined;

    if (tempoRestante <= 0) {
      const sorteado = escolherVencedorComDesempate(generosExibidos);
      vencedorFixadoRef.current = sorteado;
      setVencedorFixado(sorteado);
      setExibindoVotos(true);
      return undefined;
    }

    const timer = setInterval(() => {
      setTempoRestante((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [tempoRestante, exibindoVotos, generosExibidos]);

  // Após encerrar a contagem, exibe os votos por 5 segundos e vai para a Tela 3
  useEffect(() => {
    if (!exibindoVotos) return undefined;

    const vencedor = vencedorFixadoRef.current || generoVencedor;
    if (!vencedor) return undefined;

    const timeout = setTimeout(() => {
      onEncerrarVotacao(vencedor);
    }, TEMPO_EXIBICAO_VOTOS_MS);

    return () => clearTimeout(timeout);
  }, [exibindoVotos, generoVencedor, onEncerrarVotacao]);

  const handleMaisGeneros = () => {
    if (onMaisGeneros) onMaisGeneros();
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

        <div className="jk-genre-header-right">
          {adminLogado && onSairAdmin && (
            <button
              type="button"
              className="jk-admin-active-pill"
              onClick={onSairAdmin}
              title="Modo Administrador ativo (voto absoluto). Clique para sair."
            >
              🛡️ ADM · Sair
            </button>
          )}

          {/* QR Code compacto para votar pelo celular já na abertura da Tela 2 */}
          <QrCodeBox url={getMobileVoteUrl()} size={56} label="" compact />

          {/* Cronômetro de 20 segundos da votação */}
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
                disabled={exibindoVotos}
                onClick={() => onVotarGenero && onVotarGenero(item)}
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
