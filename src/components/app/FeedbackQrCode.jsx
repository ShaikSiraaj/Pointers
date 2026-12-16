import { useEffect, useState } from "react";
import QRCode from "qrcode";

export default function FeedbackQrCode({ value, alt, filename = "feedback-qr.png", size = 180 }) {
  const [image, setImage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setImage("");
    setError("");
    QRCode.toDataURL(value, {
      width: size,
      margin: 2,
      errorCorrectionLevel: "M",
    })
      .then((dataUrl) => {
        if (active) setImage(dataUrl);
      })
      .catch((cause) => {
        if (active) setError(cause?.message || "Could not generate the QR code.");
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (error) return <p className="text-xs text-destructive">{error}</p>;
  if (!image) return <div className="h-36 w-36 animate-pulse rounded-lg bg-muted" aria-label="Generating QR code" />;

  return (
    <div className="inline-flex flex-col items-center gap-2">
      <img
        src={image}
        alt={alt}
        width={size}
        height={size}
        className="rounded-lg border border-border bg-white p-1"
      />
      <a
        href={image}
        download={filename}
        className="text-xs font-medium text-primary hover:underline"
      >
        Download QR code
      </a>
    </div>
  );
}
