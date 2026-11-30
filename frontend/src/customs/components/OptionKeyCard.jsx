/**
 * OptionKeyCard: tecla numerada reutilizável no estilo painel físico de JukeBox.
 * Usada nas opções 1..6 da Tela 1 e 1..8 da Tela 2.
 */
export default function OptionKeyCard({
  numero,
  titulo,
  subtitulo,
  badge,
  meta,
  variante = "default",
  corDestaque,
  onClick,
  dataCy,
}) {
  return (
    <button
      type="button"
      className={`jk-key-card jk-key-${variante}`}
      style={corDestaque ? { "--key-accent": corDestaque } : undefined}
      onClick={onClick}
      data-cy={dataCy}
    >
      <span className="jk-key-num">{numero}</span>

      <div className="jk-key-body">
        <div className="jk-key-top">
          <span className="jk-key-title">{titulo}</span>
          {badge && <span className="jk-key-badge">{badge}</span>}
        </div>
        {subtitulo && <span className="jk-key-sub">{subtitulo}</span>}
      </div>

      {meta && <span className="jk-key-meta">{meta}</span>}
    </button>
  );
}
