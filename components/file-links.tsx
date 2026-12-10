"use client";

/**
 * Downloads and file views made on the device (the data is local, so there is no
 * server URL to link to): a CSV built on click, and a stored photo or PDF opened
 * in a new tab.
 */

function dataUrlToBlob(dataUrl: string): Blob {
  const [head, body] = dataUrl.split(",", 2);
  const mime = head.match(/^data:([^;]+)/)?.[1] ?? "application/octet-stream";
  const bin = atob(body ?? "");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function openBlob(blob: Blob, download?: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  if (download) a.download = download;
  else {
    a.target = "_blank";
    a.rel = "noopener";
  }
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function CsvDownload({
  filename,
  build,
  className,
  children,
}: {
  filename: string;
  build: () => string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button type="button" className={className} onClick={() => openBlob(new Blob([build()], { type: "text/csv;charset=utf-8" }), filename)}>
      {children}
    </button>
  );
}

export function FileLink({ dataUrl, download, className, children }: { dataUrl?: string; download?: string; className?: string; children: React.ReactNode }) {
  if (!dataUrl) return null;
  return (
    <button type="button" className={className} onClick={() => openBlob(dataUrlToBlob(dataUrl), download)}>
      {children}
    </button>
  );
}
