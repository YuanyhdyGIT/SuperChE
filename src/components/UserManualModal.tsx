import React, { useEffect } from 'react';
import { BookOpen, Download, FileCode2, X } from 'lucide-react';
import userManualMd from '../../USER_MANUAL.md?raw';
import { buildStandaloneHtmlDocument, MarkdownHtmlView } from './MarkdownHtmlView';

interface UserManualModalProps {
  onClose: () => void;
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const UserManualModal: React.FC<UserManualModalProps> = ({ onClose }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleDownloadMd = () => {
    triggerDownload('SuperChE_USER_MANUAL.md', userManualMd, 'text/markdown;charset=utf-8');
  };

  const handleDownloadHtml = () => {
    const html = buildStandaloneHtmlDocument('SuperChE User Manual', userManualMd);
    triggerDownload('SuperChE_USER_MANUAL.html', html, 'text/html;charset=utf-8');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="SuperChE User Manual"
    >
      <div
        className="w-full max-w-6xl h-[88vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 px-5 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-100 truncate">SuperChE User Manual</h2>
              <p className="text-[11px] font-mono text-slate-400 truncate">
                USER_MANUAL.md · Guide to all 16 workspace tabs, exports &amp; verification governance
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleDownloadMd}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 flex items-center gap-1.5 transition-colors"
              title="Download User Manual as Markdown"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" /> .MD
            </button>
            <button
              onClick={handleDownloadHtml}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-xs font-medium text-emerald-200 flex items-center gap-1.5 transition-colors"
              title="Download Standalone Printable HTML Manual"
            >
              <FileCode2 className="w-3.5 h-3.5 text-emerald-400" /> Printable .HTML
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition-colors"
              title="Close Manual (Esc)"
              aria-label="Close Manual"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-hidden bg-slate-900/95 [&>div]:max-h-full [&>div]:h-full">
          <MarkdownHtmlView markdown={userManualMd} />
        </div>
      </div>
    </div>
  );
};
