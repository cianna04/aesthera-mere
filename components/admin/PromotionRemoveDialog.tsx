"use client";

import { useEffect, useRef } from "react";
import AdminModalPortal from "@/components/admin/AdminModalPortal";

export default function PromotionRemoveDialog({ title, saving, error, onCancel, onConfirm }: {
  title: string;
  saving: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    cancelRef.current?.focus();
    return () => { dialog?.close(); };
  }, []);

  return <AdminModalPortal>
    <dialog ref={dialogRef} role="alertdialog" aria-labelledby="delete-promo-title" aria-describedby="delete-promo-description" aria-busy={saving}
      className="m-auto max-h-[calc(100dvh-3rem)] w-[calc(100vw-2rem)] max-w-[440px] overflow-y-auto rounded-[24px] border border-[#4C5534]/15 bg-[#FFFCF3] p-0 text-[#4C5534] shadow-2xl backdrop:bg-[#172119]/55 backdrop:backdrop-blur-sm"
      onCancel={(event) => { event.preventDefault(); if (!saving) onCancel(); }}
      onClick={(event) => {
        if (saving || event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onCancel();
      }}>
      <section className="p-5 sm:p-6">
        <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.18em] text-[#8A5148]">Remove promotion</p>
        <h2 id="delete-promo-title" className="mt-2 font-seasons text-2xl">Remove this promotion?</h2>
        <p id="delete-promo-description" className="mt-3 break-words font-montserrat text-xs leading-6 text-[#80755F]">Remove <strong>{title}</strong> from the promotions list and public website?</p>
        {error && <p role="alert" className="mt-4 rounded-xl bg-[#F8EDE8] px-4 py-3 font-montserrat text-xs leading-5 text-[#8A5148]">{error}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button ref={cancelRef} type="button" disabled={saving} onClick={onCancel} className="min-h-11 rounded-full border border-[#4C5534]/20 px-5 font-montserrat text-[10px] font-semibold uppercase disabled:opacity-50">Cancel</button>
          <button type="button" disabled={saving} onClick={onConfirm} className="min-h-11 rounded-full bg-[#8A5148] px-5 font-montserrat text-[10px] font-semibold uppercase text-white disabled:opacity-50">{saving ? "Removing…" : "Remove promotion"}</button>
        </div>
      </section>
    </dialog>
  </AdminModalPortal>;
}
