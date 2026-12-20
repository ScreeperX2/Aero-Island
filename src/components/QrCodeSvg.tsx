import React, { useMemo } from 'react';
import { generateQrMatrix } from '../lib/qr';

interface QrCodeSvgProps {
  value: string;
  size?: number;
}

export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({ value, size = 112 }) => {
  const matrix = useMemo(() => generateQrMatrix(value), [value]);
  const n = matrix.length;
  const quiet = 2;
  const viewSize = n + quiet * 2;

  return (
    <div
      className="rounded-xl p-1.5 bg-white shadow-md inline-flex items-center justify-center shrink-0"
      style={{ width: size + 12, height: size + 12 }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        shapeRendering="crispEdges"
        aria-label="Quick Share QR Code"
      >
        <rect width={viewSize} height={viewSize} fill="#ffffff" />
        {matrix.map((row, y) =>
          row.map((dark, x) =>
            dark ? (
              <rect key={`${x}-${y}`} x={x + quiet} y={y + quiet} width={1} height={1} fill="#0f172a" />
            ) : null,
          ),
        )}
      </svg>
    </div>
  );
};
