"use client";

import { useEffect, useRef, useState } from "react";

interface CopyGroupLinkButtonProps {
  groupSlug: string;
}

export function CopyGroupLinkButton({ groupSlug }: CopyGroupLinkButtonProps) {
  const [feedback, setFeedback] = useState<"idle" | "copied" | "error">("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const scheduleReset = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      setFeedback("idle");
    }, 2500);
  };

  const handleCopy = async () => {
    const shareUrl = `${window.location.origin}/grupos/${encodeURIComponent(groupSlug)}`;

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = shareUrl;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        document.body.removeChild(textarea);
        if (!copied) {
          throw new Error("Copy command failed");
        }
      }
      setFeedback("copied");
      scheduleReset();
    } catch {
      setFeedback("error");
      scheduleReset();
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
    >
      <span aria-live="polite">
        {feedback === "copied"
          ? "¡Enlace copiado!"
          : feedback === "error"
            ? "No se pudo copiar"
            : "Copiar enlace"}
      </span>
    </button>
  );
}
