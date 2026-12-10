"use client";

import { useRef, useState, type PointerEvent } from "react";

/** Sign with a finger or mouse. Gives back a small PNG, or "" when cleared. */
export function SignaturePad({ label, onChange }: { label: string; onChange: (png: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const inked = useRef(false);

  const point = (e: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const box = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * e.currentTarget.width, ((e.clientY - box.top) / box.height) * e.currentTarget.height];
  };
  const start = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const g = e.currentTarget.getContext("2d")!;
    g.lineWidth = 3;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = "#0b1f33";
    g.beginPath();
    g.moveTo(...point(e));
    drawing.current = true;
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const g = e.currentTarget.getContext("2d")!;
    g.lineTo(...point(e));
    g.stroke();
    inked.current = true;
  };
  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    if (inked.current) onChange(canvas.current!.toDataURL("image/png"));
  };

  return (
    <div className="flex flex-col gap-2">
      <canvas
        ref={canvas}
        width={480}
        height={150}
        role="img"
        aria-label={label}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        className="h-36 w-full max-w-[480px] cursor-crosshair touch-none rounded-xl border-[1.5px] border-dashed border-[#5b6a80] bg-white"
      />
      <button
        type="button"
        className="min-h-9 self-start text-sm font-semibold text-brand hover:underline"
        onClick={() => {
          canvas.current!.getContext("2d")!.clearRect(0, 0, 480, 150);
          inked.current = false;
          onChange("");
        }}
      >
        Clear
      </button>
    </div>
  );
}

/** A signature already given: the drawing, or the name in script for seeded and paper ones. */
export function Signature({ png, name }: { png?: string; name: string }) {
  if (!png) return <span className="disp text-lg italic">{name}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={png} alt={`Signature of ${name}`} className="h-12 w-36 rounded bg-white object-contain" />;
}
