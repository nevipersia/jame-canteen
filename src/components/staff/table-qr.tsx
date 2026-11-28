"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** The link a table's QR sticker and NFC tag should open. */
export function tableUrl(origin: string, token: string) {
  return `${origin}/t/${token}`;
}

/** True when this page is open on a computer or local network address. */
export function isLocalOrigin(origin: string) {
  try {
    const host = new URL(origin).hostname;
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".local") ||
      /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host)
    );
  } catch {
    return false;
  }
}

export function useOrigin() {
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- window is only available after mount
    setOrigin(window.location.origin);
  }, []);
  return origin;
}

export function TableQr({ url, size = 200, label }: { url: string; size?: number; label: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    QRCode.toDataURL(url, { margin: 1, width: size * 2, errorCorrectionLevel: "M", color: { dark: "#2B2420", light: "#FFFFFF" } })
      .then((data) => alive && setSrc(data))
      .catch(() => alive && setSrc(null));
    return () => {
      alive = false;
    };
  }, [url, size]);

  if (!src) return <div style={{ width: size, height: size }} className="rounded-lg bg-sand" aria-hidden />;
  // eslint-disable-next-line @next/next/no-img-element -- generated data URL
  return <img src={src} width={size} height={size} alt={`QR code for ${label}`} className="rounded-lg" />;
}
