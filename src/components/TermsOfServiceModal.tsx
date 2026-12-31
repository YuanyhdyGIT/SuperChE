import React, { useEffect } from 'react';
import { Scale, ShieldAlert, X } from 'lucide-react';
import {
  DISCLAIMER_SUMMARY,
  DISCLAIMER_TITLE,
  TERMS_OF_SERVICE_SECTIONS,
} from '../engine/engineeringDisclaimer';

interface TermsOfServiceModalProps {
  onClose: () => void;
}

export const TermsOfServiceModal: React.FC<TermsOfServiceModalProps> = ({ onClose }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="SuperChE Terms of Service"
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
              <Scale className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                SuperChE Terms of Service &amp; {DISCLAIMER_TITLE}
              </h2>
              <p className="text-[11px] font-mono text-slate-400">
                Applies to all on-screen views, CAD files, simulations, and exported engineering reports
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition-colors"
            title="Close Terms of Service (Esc)"
            aria-label="Close Terms of Service"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="p-3.5 rounded-xl bg-amber-950/35 border border-amber-500/40 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-100 leading-relaxed">{DISCLAIMER_SUMMARY}</p>
          </div>

          {TERMS_OF_SERVICE_SECTIONS.map((sec) => (
            <section
              key={sec.heading}
              className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1.5"
            >
              <h3 className="text-xs font-bold text-cyan-300">{sec.heading}</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{sec.body}</p>
            </section>
          ))}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3 bg-slate-950 border-t border-slate-800 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
