"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { centeredCrop, moveCrop, pixelCrop, resizeCrop, type CropCorner, type CropRect } from "@/lib/result-image-crop";
import styles from "./ResultImageField.module.css";

type Props = {
  label: string;
  previewLabel: string;
  src: string;
  disabled: boolean;
  cropping: boolean;
  onCropOpen: () => void;
  onCropClose: () => void;
  onChange: (src: string) => void;
  onError: (message: string) => void;
};
type Shape = "free" | "original" | "square" | "portrait" | "homepage";
const corners: CropCorner[] = ["nw", "ne", "sw", "se"];
const cornerNames = { nw: "top left", ne: "top right", sw: "bottom left", se: "bottom right" };
const button = "min-h-10 rounded-full border border-[#4C5534]/20 px-3.5 font-montserrat text-[10px] font-semibold normal-case text-[#4C5534] disabled:opacity-50";

export default function ResultImageField({ label, previewLabel, src, disabled, cropping, onCropOpen, onCropClose, onChange, onError }: Props) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, width: 1, height: 1 });
  const [shape, setShape] = useState<Shape>("free");
  const [loading, setLoading] = useState(false);
  const [undo, setUndo] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const mounted = useRef(true);
  const previewUrl = useRef<string | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; if (previewUrl.current) URL.revokeObjectURL(previewUrl.current); };
  }, []);
  const gesture = useRef<{ pointerId: number; mode: CropCorner | "move"; crop: CropRect; x: number; y: number } | null>(null);
  const imageAspect = image ? image.naturalWidth / image.naturalHeight : 1;
  const aspect = shape === "free" ? undefined : shape === "original" ? imageAspect : shape === "square" ? 1 : shape === "portrait" ? 4 / 5 : 15 / 16;
  const pixels = image ? pixelCrop(crop, image.naturalWidth, image.naturalHeight) : null;

  async function openCrop() {
    if (!src || disabled || loading) return;
    setLoading(true);
    let objectUrl: string | null = null;
    try {
      const response = await fetch(src);
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (!mounted.current) return;
      objectUrl = URL.createObjectURL(blob);
      const source = new window.Image();
      source.src = objectUrl;
      await source.decode();
      if (!mounted.current) { URL.revokeObjectURL(objectUrl); return; }
      if (!source.naturalWidth || !source.naturalHeight) throw new Error();
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
      previewUrl.current = objectUrl;
      setImage(source); setShape("free"); setCrop(centeredCrop(source.naturalWidth / source.naturalHeight));
      onCropOpen();
    } catch {
      if (objectUrl && objectUrl !== previewUrl.current) URL.revokeObjectURL(objectUrl);
      if (mounted.current) onError("Could not open this picture for cropping. Try uploading it again.");
    }
    finally { if (mounted.current) setLoading(false); }
  }

  function point(event: { clientX: number; clientY: number }) {
    const bounds = stage.current!.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) / bounds.width, y: (event.clientY - bounds.top) / bounds.height };
  }

  function start(event: PointerEvent<HTMLButtonElement>, mode: CropCorner | "move") {
    if (event.button !== 0 || disabled) return;
    event.preventDefault(); event.currentTarget.focus();
    const position = point(event);
    gesture.current = { pointerId: event.pointerId, mode, crop, ...position };
    stage.current?.setPointerCapture(event.pointerId);
  }

  function adjust(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const position = point(event);
    setCrop(current.mode === "move" ? moveCrop(current.crop, position.x - current.x, position.y - current.y) :
      resizeCrop(current.crop, current.mode, position, imageAspect, aspect));
  }

  function keyboard(event: KeyboardEvent<HTMLButtonElement>, mode: CropCorner | "move") {
    if (!image || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const step = event.shiftKey ? 10 : 1;
    const dx = event.key === "ArrowLeft" ? -step / image.naturalWidth : event.key === "ArrowRight" ? step / image.naturalWidth : 0;
    const dy = event.key === "ArrowUp" ? -step / image.naturalHeight : event.key === "ArrowDown" ? step / image.naturalHeight : 0;
    setCrop((current) => mode === "move" ? moveCrop(current, dx, dy) : resizeCrop(current, mode, {
      x: current.x + (mode.includes("w") ? 0 : current.width) + dx,
      y: current.y + (mode.includes("n") ? 0 : current.height) + dy,
    }, imageAspect, aspect));
  }

  function apply() {
    if (!image || !pixels) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = pixels.width; canvas.height = pixels.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error();
      context.drawImage(image, pixels.x, pixels.y, pixels.width, pixels.height, 0, 0, pixels.width, pixels.height);
      const cropped = canvas.toDataURL("image/png");
      if (!cropped.startsWith("data:image/png;base64,")) throw new Error();
      if (Math.ceil((cropped.length - cropped.indexOf(",") - 1) * 3 / 4) > 5 * 1024 * 1024) {
        onError("This crop is over 5 MB. Choose a smaller area or upload a smaller picture."); return;
      }
      setUndo((original) => original ?? src);
      onChange(cropped); onCropClose();
    } catch { onError("Could not apply this crop. Try uploading the picture again."); }
  }

  const selectionStyle = { left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.width * 100}%`, height: `${crop.height * 100}%` };
  return <div role="group" aria-label={label} className="min-w-0 rounded-2xl border border-[#4C5534]/12 bg-[#F5F1E7] p-4">
    <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.12em] text-[#80755F]">{label}</p>
    {cropping && image ? <>
      <label className="mt-4 flex flex-wrap items-center gap-2 font-montserrat text-[10px] text-[#4C5534]">Crop shape
        <select aria-label={`Crop shape for ${label}`} value={shape} onChange={(event) => {
          const value = event.target.value as Shape;
          const nextAspect = value === "free" ? undefined : value === "original" ? imageAspect : value === "square" ? 1 : value === "portrait" ? 4 / 5 : 15 / 16;
          setShape(value); setCrop(centeredCrop(imageAspect, nextAspect));
        }} className="min-h-11 max-w-full rounded-xl border border-[#4C5534]/20 bg-[#FFFCF3] px-3 text-xs">
          <option value="free">Free crop</option><option value="original">Original shape</option><option value="square">Square</option><option value="portrait">Portrait (4:5)</option><option value="homepage">Homepage picture (15:16)</option>
        </select>
      </label>
      <div ref={stage} className={styles.stage} style={{ "--source-aspect": imageAspect } as CSSProperties}
        onPointerMove={adjust} onPointerUp={() => { gesture.current = null; }} onPointerCancel={() => { gesture.current = null; }} onLostPointerCapture={() => { gesture.current = null; }}>
        <Image src={image.src} alt={`Crop source for ${label}`} fill sizes="480px" unoptimized draggable={false} className={styles.source} />
        <div className={styles.mask} style={{ inset: `0 0 ${100 - crop.y * 100}% 0` }} />
        <div className={styles.mask} style={{ inset: `${(crop.y + crop.height) * 100}% 0 0 0` }} />
        <div className={styles.mask} style={{ ...selectionStyle, left: 0, width: `${crop.x * 100}%` }} />
        <div className={styles.mask} style={{ ...selectionStyle, left: `${(crop.x + crop.width) * 100}%`, width: `${(1 - crop.x - crop.width) * 100}%` }} />
        <button type="button" aria-label={`Move crop selection for ${label}`} className={styles.selection} style={selectionStyle} onPointerDown={(event) => start(event, "move")} onKeyDown={(event) => keyboard(event, "move")} />
        {corners.map((corner) => <button key={corner} type="button" data-corner={corner} aria-label={`Resize ${cornerNames[corner]} crop corner for ${label}`} className={styles.handle}
          style={{ left: `${(crop.x + (corner.includes("w") ? 0 : crop.width)) * 100}%`, top: `${(crop.y + (corner.includes("n") ? 0 : crop.height)) * 100}%` }}
          onPointerDown={(event) => start(event, corner)} onKeyDown={(event) => keyboard(event, corner)} />)}
      </div>
      <p aria-live="polite" className="font-montserrat text-[10px] leading-5 text-[#80755F]">{pixels?.width} × {pixels?.height} px · Drag the selection or resize its corners. Arrow keys also work.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={apply} className="min-h-10 rounded-full bg-[#4C5534] px-3.5 font-montserrat text-[10px] font-semibold text-white">Apply crop</button>
        <button type="button" onClick={() => setCrop(centeredCrop(imageAspect, aspect))} className={button}>Reset selection</button>
        <button type="button" onClick={onCropClose} className={button}>Cancel crop</button>
      </div>
    </> : <>
      {src && <div className="relative mt-3 aspect-[4/3] overflow-hidden rounded-xl bg-white"><Image src={src} alt={previewLabel} fill sizes="(max-width: 768px) 90vw, 40vw" className="object-contain" unoptimized /></div>}
      {src && <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={disabled || loading} onClick={() => void openCrop()} className={button}>{loading ? "Opening…" : "Crop picture"}</button>
        {undo && <button type="button" disabled={disabled} onClick={() => { onChange(undo); setUndo(null); }} className={button}>Undo crop</button>}
      </div>}
    </>}
    <input type="file" aria-label={`Upload ${label}`} accept="image/jpeg,image/png,image/webp" disabled={disabled || cropping || loading} onChange={(event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) { onError("Choose a JPG, PNG, or WebP image under 5 MB."); return; }
      const reader = new FileReader();
      reader.onload = () => { if (mounted.current && typeof reader.result === "string") { setUndo(null); onChange(reader.result); } };
      reader.onerror = () => { if (mounted.current) onError("Could not read this picture. Try choosing it again."); };
      reader.readAsDataURL(file);
    }} className="mt-3 block w-full min-w-0 font-montserrat text-[10px] normal-case text-[#80755F] file:mr-2 file:rounded-full file:border-0 file:bg-[#4C5534] file:px-3 file:py-2 file:text-white disabled:opacity-50" />
  </div>;
}
