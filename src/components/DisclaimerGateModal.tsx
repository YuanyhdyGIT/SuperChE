import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download, FileWarning, ShieldAlert, X } from 'lucide-react';
import {
  DISCLAIMER_CHECKBOX_LABEL,
  DISCLAIMER_SUMMARY,
  executeConfirmedDownload,
  PendingDownloadRequest,
  subscribeDisclaimerDownloads,
} from '../engine/engineeringDisclaimer';

interface DisclaimerGateModalProps {
  onOpenTerms: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const DisclaimerGateModal: React.FC<DisclaimerGateModalProps> = ({ onOpenTerms }) => {
  const [queue, setQueue] = useState<PendingDownloadRequest[]>([]);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    return subscribeDisclaimerDownloads((req) => {
      setQueue((prev) => [...prev, req]);
    });
  }, []);

  const current = queue[0] ?? null;

  useEffect(() => {
    setAccepted(false);
  }, [current?.id]);

  if (!current) return null;

  const badgeStyles =
    current.category === 'CAD'
      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
      : current.category === 'REPORT'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : 'bg-amber-500/20 text-amber-300 border-amber-500/40';

  const handleCancel = () => {
    setAccepted(false);
    setQueue((prev) => prev.slice(1));
  };

  const handleAcceptAndDownload = () => {
    if (!accepted) return;
    executeConfirmedDownload(current);
    setAccepted(false);
    setQueue((prev) => prev.slice(1));
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="disclaimer-gate-title"
    >
      <div className="w-full max-w-2xl bg-slate-900 border-2 border-amber-500/60 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-amber-950/80 via-slate-950 to-rose-950/60 border-b border-amber-500/40 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-500/50 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldAlert className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h2 id="disclaimer-gate-title" className="text-sm font-bold text-amber-200 tracking-wide">
                &ldquo;Not Engineering Advice&rdquo; — Mandatory Pre-Download Disclaimer
              </h2>
              <p className="text-[11px] font-mono text-slate-300 mt-0.5">
                Click-through acknowledgment required before any CAD, report, or data export
                {queue.length > 1 ? ` · (${queue.length} queued)` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={handleCancel}
            className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition-colors shrink-0"
            title="Cancel Download"
            aria-label="Cancel Download"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* File Metadata Strip */}
          <div className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileWarning className="w-4 h-4 text-amber-400 shrink-0" />
              <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold shrink-0 ${badgeStyles}`}>
                {current.category}
              </span>
              <span className="text-xs font-mono text-slate-100 truncate" title={current.filename}>
                {current.filename}
              </span>
            </div>
            <span className="text-[11px] font-mono text-slate-400 shrink-0">
              {formatBytes(current.sizeBytes)}
            </span>
          </div>

          {/* Disclaimer Notice Box */}
          <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-500/40 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Preliminary Computer-Generated Estimate — Provided &ldquo;As-Is&rdquo;</span>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed">{DISCLAIMER_SUMMARY}</p>
            <div className="pt-1">
              <button
                type="button"
                onClick={onOpenTerms}
                className="text-xs font-semibold text-cyan-300 hover:text-cyan-200 underline underline-offset-2 transition-colors"
              >
                Read Full Terms of Service
              </button>
            </div>
          </div>

          {/* Mandatory Checkbox */}
          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-950/80 border border-slate-700 hover:border-amber-500/50 cursor-pointer transition-colors select-none">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 text-amber-500 focus:ring-amber-500/60 cursor-pointer shrink-0"
            />
            <span className="text-xs text-slate-200 leading-relaxed">
              {DISCLAIMER_CHECKBOX_LABEL}
            </span>
          </label>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleCancel}
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 transition-colors"
          >
            Cancel Download
          </button>
          <button
            type="button"
            disabled={!accepted}
            onClick={handleAcceptAndDownload}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
              accepted
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20 cursor-pointer'
                : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            Accept &amp; Download
          </button>
        </div>
      </div>
    </div>
  );
};
