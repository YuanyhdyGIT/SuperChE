/**
 * SuperChE Drawing Canvas Background Themes (Black / Navy / Gray / White)
 * Shared across PFD, P&ID, PFD-AI, PID-AI, and 2D CAD Drawings.
 * Persists in localStorage and syncs live across all views.
 */

import { useEffect, useState } from 'react';

export type DrawingThemeId = 'BLACK' | 'NAVY' | 'GRAY' | 'WHITE';

export interface DrawingTheme {
  id: DrawingThemeId;
  label: string;
  swatch: string;
  isLight: boolean;
  outerBg: string;
  canvasBg: string;
  gridColor: string;
  borderColor: string;
  innerBorderColor: string;
  equipFill: string;
  equipStrokeDefault: string;
  tagColor: string;
  subTextColor: string;
  mutedTextColor: string;
  pillBg: string;
  pillStroke: string;
  pipeDefault: string;
  arrowFill: string;
  selectedStroke: string;
  bubbleFill: string;
  bubbleStroke: string;
  bubbleText: string;
  bubbleSubText: string;
  dutyFill: string;
  dutyStroke: string;
  dutyText: string;
  psvFill: string;
  psvStroke: string;
  psvText: string;
  titleBlockBg: string;
  titleHeaderBg: string;
}

export const DRAWING_THEMES: Record<DrawingThemeId, DrawingTheme> = {
  BLACK: {
    id: 'BLACK',
    label: 'Black',
    swatch: '#000000',
    isLight: false,
    outerBg: '#000000',
    canvasBg: '#000000',
    gridColor: '#18181b',
    borderColor: '#52525b',
    innerBorderColor: '#27272a',
    equipFill: '#09090b',
    equipStrokeDefault: '#f4f4f5',
    tagColor: '#ffffff',
    subTextColor: '#a1a1aa',
    mutedTextColor: '#71717a',
    pillBg: '#09090b',
    pillStroke: '#3f3f46',
    pipeDefault: '#38bdf8',
    arrowFill: '#a1a1aa',
    selectedStroke: '#fbbf24',
    bubbleFill: '#09090b',
    bubbleStroke: '#38bdf8',
    bubbleText: '#e0f2fe',
    bubbleSubText: '#7dd3fc',
    dutyFill: '#1e1b4b',
    dutyStroke: '#818cf8',
    dutyText: '#c7d2fe',
    psvFill: '#450a0a',
    psvStroke: '#ef4444',
    psvText: '#fca5a5',
    titleBlockBg: '#09090b',
    titleHeaderBg: '#18181b',
  },
  NAVY: {
    id: 'NAVY',
    label: 'Navy',
    swatch: '#070d19',
    isLight: false,
    outerBg: '#050a14',
    canvasBg: '#070d19',
    gridColor: '#1e293b',
    borderColor: '#64748b',
    innerBorderColor: '#334155',
    equipFill: '#0f172a',
    equipStrokeDefault: '#e2e8f0',
    tagColor: '#f8fafc',
    subTextColor: '#94a3b8',
    mutedTextColor: '#64748b',
    pillBg: '#070d19',
    pillStroke: '#334155',
    pipeDefault: '#38bdf8',
    arrowFill: '#94a3b8',
    selectedStroke: '#fbbf24',
    bubbleFill: '#0f172a',
    bubbleStroke: '#38bdf8',
    bubbleText: '#e0f2fe',
    bubbleSubText: '#7dd3fc',
    dutyFill: '#1e1b4b',
    dutyStroke: '#818cf8',
    dutyText: '#c7d2fe',
    psvFill: '#450a0a',
    psvStroke: '#ef4444',
    psvText: '#fca5a5',
    titleBlockBg: '#0f172a',
    titleHeaderBg: '#1e293b',
  },
  GRAY: {
    id: 'GRAY',
    label: 'Gray',
    swatch: '#cbd5e1',
    isLight: true,
    outerBg: '#94a3b8',
    canvasBg: '#dde3ea',
    gridColor: '#c4cdd8',
    borderColor: '#475569',
    innerBorderColor: '#64748b',
    equipFill: '#f1f5f9',
    equipStrokeDefault: '#0f172a',
    tagColor: '#0f172a',
    subTextColor: '#334155',
    mutedTextColor: '#475569',
    pillBg: '#f1f5f9',
    pillStroke: '#94a3b8',
    pipeDefault: '#0369a1',
    arrowFill: '#334155',
    selectedStroke: '#d97706',
    bubbleFill: '#ffffff',
    bubbleStroke: '#0284c7',
    bubbleText: '#0c4a6e',
    bubbleSubText: '#0369a1',
    dutyFill: '#eef2ff',
    dutyStroke: '#4f46e5',
    dutyText: '#312e81',
    psvFill: '#fef2f2',
    psvStroke: '#dc2626',
    psvText: '#991b1b',
    titleBlockBg: '#f1f5f9',
    titleHeaderBg: '#cbd5e1',
  },
  WHITE: {
    id: 'WHITE',
    label: 'White',
    swatch: '#ffffff',
    isLight: true,
    outerBg: '#e2e8f0',
    canvasBg: '#ffffff',
    gridColor: '#e5e7eb',
    borderColor: '#334155',
    innerBorderColor: '#94a3b8',
    equipFill: '#ffffff',
    equipStrokeDefault: '#0f172a',
    tagColor: '#0f172a',
    subTextColor: '#334155',
    mutedTextColor: '#475569',
    pillBg: '#ffffff',
    pillStroke: '#94a3b8',
    pipeDefault: '#0369a1',
    arrowFill: '#1e293b',
    selectedStroke: '#d97706',
    bubbleFill: '#ffffff',
    bubbleStroke: '#0284c7',
    bubbleText: '#0c4a6e',
    bubbleSubText: '#0369a1',
    dutyFill: '#eef2ff',
    dutyStroke: '#4f46e5',
    dutyText: '#312e81',
    psvFill: '#fef2f2',
    psvStroke: '#dc2626',
    psvText: '#991b1b',
    titleBlockBg: '#f8fafc',
    titleHeaderBg: '#e2e8f0',
  },
};

export const DRAWING_THEME_LIST: DrawingTheme[] = [
  DRAWING_THEMES.BLACK,
  DRAWING_THEMES.NAVY,
  DRAWING_THEMES.GRAY,
  DRAWING_THEMES.WHITE,
];

const STORAGE_KEY = 'superche_drawing_theme_v1';
const EVENT_NAME = 'superche-drawing-theme-change';

function readStoredTheme(): DrawingThemeId {
  try {
    const v = localStorage.getItem(STORAGE_KEY) as DrawingThemeId | null;
    if (v && v in DRAWING_THEMES) return v;
  } catch {
    // ignore
  }
  return 'NAVY';
}

export function useDrawingTheme(): [DrawingTheme, (id: DrawingThemeId) => void] {
  const [themeId, setThemeId] = useState<DrawingThemeId>(readStoredTheme);

  useEffect(() => {
    const onSync = () => setThemeId(readStoredTheme());
    window.addEventListener(EVENT_NAME, onSync);
    return () => window.removeEventListener(EVENT_NAME, onSync);
  }, []);

  const setTheme = (id: DrawingThemeId) => {
    setThemeId(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event(EVENT_NAME));
  };

  return [DRAWING_THEMES[themeId], setTheme];
}
