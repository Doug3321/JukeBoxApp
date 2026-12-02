import { useEffect, useState } from "react";
import QRCode from "qrcode";

/**
 * Componente offline de QR Code (gerado localmente via canvas/DataURL)
 * para levar os celulares direto à 5ª Tela (/votar).
 */
export default function QrCodeBox({
  url,
  size = 112,
  label = "Vote pelo celular",
  compact = false,
}) {
  const [dataUrl, setDataUrl] = useState("");

  useEffect(() => {
    let ativo = true;
    if (!url) return undefined;

    QRCode.toDataURL(url, {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: "M",
      color: {
        dark: "#0b0f19",
        light: "#ffffff",
      },
    })
      .then((img) => {
        if (ativo) setDataUrl(img);
      })
      .catch(() => {
        if (ativo) setDataUrl("");
      });

    return () => {
      ativo = false;
    };
  }, [url, size]);

  return (
    <div
      className={`jk-qr-box ${compact ? "is-compact" : ""}`}
      data-cy="jukebox-qr-code"
      title={`Escaneie para votar: ${url}`}
    >
      <div className="jk-qr-frame" style={{ width: size, height: size }}>
        {dataUrl ? (
          <img src={dataUrl} alt={`QR Code para ${url}`} width={size} height={size} />
        ) : (
          <span className="jk-qr-loading">QR</span>
        )}
      </div>
      {label && <span className="jk-qr-label">{label}</span>}
    </div>
  );
}
