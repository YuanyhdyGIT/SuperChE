import React from 'react';
import { DRAWING_THEME_LIST, DrawingThemeId } from '../engine/drawingThemes';

interface DrawingThemeSelectorProps {
  activeThemeId: DrawingThemeId;
  onChange: (id: DrawingThemeId) => void;
}

export const DrawingThemeSelector: React.FC<DrawingThemeSelectorProps> = ({
  activeThemeId,
  onChange,
}) => {
  return (
    <div
      className="flex items-center gap-0.5 bg-slate-950 border border-slate-700/80 rounded-md p-0.5 text-[10px] font-mono"
      title="Select Drawing Canvas Background Style (Black / Navy / Gray / White)"
    >
      <span className="text-slate-500 px-1 hidden xl:inline">BG:</span>
      {DRAWING_THEME_LIST.map((t) => {
        const active = activeThemeId === t.id;
        return (
          <button
            key={t.id}
            onClick={() => onChange(t.id)}
            className={`px-1.5 py-0.5 rounded flex items-center gap-1 transition-colors ${
              active
                ? 'bg-cyan-600/30 border border-cyan-400/70 text-white font-bold'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800 border border-transparent'
            }`}
          >
            <span
              className="w-2.5 h-2.5 rounded-full border border-slate-500 shrink-0"
              style={{ backgroundColor: t.swatch }}
            />
            <span>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
};
