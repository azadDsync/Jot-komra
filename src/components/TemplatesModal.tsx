"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { LayoutTemplate, Loader2, X } from "lucide-react";
import { applyKomraTemplate, KOMRA_TEMPLATES } from "@/lib/templates";
import { ItemTypeIcon } from "./ItemTypeIcon";

interface TemplatesModalProps {
  isOpen: boolean;
  workspaceId: string;
  onClose: () => void;
  onTemplateApplied: (createdItemId: string) => void;
}

function TemplatesModalInner({
  workspaceId,
  onClose,
  onTemplateApplied,
}: Omit<TemplatesModalProps, "isOpen">) {
  const [applyingId, setApplyingId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !applyingId) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [applyingId, onClose]);

  const handleUseTemplate = async (templateId: string) => {
    setApplyingId(templateId);
    try {
      const createdId = await applyKomraTemplate(workspaceId, templateId);
      if (createdId) {
        onTemplateApplied(createdId);
      }
      onClose();
    } finally {
      setApplyingId(null);
    }
  };

  return createPortal(
    <div
      onClick={() => {
        if (!applyingId) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Jot Komra Templates"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "var(--komra-bg-elevated)",
          borderColor: "var(--komra-border-strong)",
          boxShadow: "var(--komra-shadow-popover)",
        }}
        className="w-[min(640px,95vw)] overflow-hidden rounded-2xl border p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <LayoutTemplate size={18} className="text-[var(--komra-accent)]" />
            <h2
              className="text-[17px] font-semibold"
              style={{ color: "var(--komra-text-primary)" }}
            >
              Free Study & Workspace Templates
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close templates"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--komra-text-muted)] hover:bg-black/5 hover:text-[var(--komra-text-primary)] dark:hover:bg-white/[0.08]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {KOMRA_TEMPLATES.map((tpl) => {
            const busy = applyingId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                disabled={Boolean(applyingId)}
                onClick={() => void handleUseTemplate(tpl.id)}
                style={{
                  backgroundColor: "var(--komra-bg-secondary)",
                  borderColor: "var(--komra-border)",
                }}
                className="flex flex-col items-start justify-between rounded-xl border p-4 text-left transition-colors hover:border-[var(--komra-accent)]"
              >
                <div className="w-full">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <ItemTypeIcon type={tpl.kind} size={15} />
                      <span
                        className="text-[10.5px] font-semibold tracking-wider uppercase"
                        style={{ color: "var(--komra-text-muted)" }}
                      >
                        {tpl.category}
                      </span>
                    </span>
                    {busy && (
                      <Loader2
                        size={14}
                        className="animate-spin text-[var(--komra-accent)]"
                      />
                    )}
                  </div>
                  <div
                    className="text-[14px] font-semibold"
                    style={{ color: "var(--komra-text-primary)" }}
                  >
                    {tpl.title}
                  </div>
                  <p
                    className="mt-1 text-[12px] leading-relaxed"
                    style={{ color: "var(--komra-text-secondary)" }}
                  >
                    {tpl.description}
                  </p>
                </div>
                <span className="mt-3 text-[11.5px] font-medium text-[var(--komra-accent)]">
                  Use template →
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function TemplatesModal({ isOpen, ...rest }: TemplatesModalProps) {
  if (!isOpen || typeof document === "undefined") return null;
  return <TemplatesModalInner {...rest} />;
}
