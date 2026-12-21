import React, { useState } from 'react';
import {
  addControlLoopsToDoc,
  addSafetyPsvSisToDoc,
  autoLayoutDoc,
  runSuperChartAi,
  SuperChartAiMessage,
  SuperChartAiMode,
} from '../engine/superChartAiEngine';
import { SuperChartDoc } from '../engine/superChartModel';
import { SolvedPlantModel } from '../engine/types';
import {
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Info,
  LayoutGrid,
  Lightbulb,
  Plus,
  ShieldCheck,
  Sliders,
  Sparkles,
  SquarePen,
  Workflow,
  X,
} from 'lucide-react';

interface SuperChartAiPanelProps {
  doc: SuperChartDoc;
  model: SolvedPlantModel;
  onApplyDoc: (next: SuperChartDoc) => void;
  onClose: () => void;
}

export const SuperChartAiPanel: React.FC<SuperChartAiPanelProps> = ({
  doc,
  model,
  onApplyDoc,
  onClose,
}) => {
  const [prompt, setPrompt] = useState('');
  const [selectedMode, setSelectedMode] = useState<SuperChartAiMode>('DESIGN_AGENTIC');
  const [showMore, setShowMore] = useState(false);
  const [messages, setMessages] = useState<SuperChartAiMessage[]>([]);

  const submitPrompt = (textOverride?: string, modeOverride?: SuperChartAiMode) => {
    const q = (textOverride ?? prompt).trim();
    if (!q) return;
    const mode = modeOverride ?? selectedMode;
    const userMsg: SuperChartAiMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: q,
      mode,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    const reply = runSuperChartAi(q, mode, doc, model);
    setMessages((prev) => [...prev, userMsg, reply]);
    if (!textOverride) setPrompt('');
  };

  const runDirectAgentAction = (kind: 'LOOPS' | 'SAFETY' | 'LAYOUT') => {
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (kind === 'LOOPS') {
      const res = addControlLoopsToDoc(doc);
      onApplyDoc(res.doc);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          mode: 'DESIGN_AGENTIC',
          text:
            res.addedCount > 0
              ? `Added **${res.addedCount} ISA-5.1 DCS control loops** (TIC/PIC/FIC/LIC) and wired 4–20 mA signals directly onto your canvas.`
              : 'All equipment units on the current canvas already have connected ISA-5.1 control loops.',
          appliedSummary: `+${res.addedCount} Control Loops applied`,
          timestamp: now,
        },
      ]);
    } else if (kind === 'SAFETY') {
      const res = addSafetyPsvSisToDoc(doc);
      onApplyDoc(res.doc);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          mode: 'DESIGN_AGENTIC',
          text:
            res.addedCount > 0
              ? `Added **${res.addedCount} API 520 PSV & SIL-2 PAHH interlocks** to all unprotected vessels, columns, and reactors on the canvas.`
              : 'All pressurized vessels/columns/reactors on the canvas already have PSV or SIL-2 protection.',
          appliedSummary: `+${res.addedCount} Safety Devices applied`,
          timestamp: now,
        },
      ]);
    } else {
      const laid = autoLayoutDoc(doc);
      onApplyDoc(laid);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          mode: 'DESIGN_AGENTIC',
          text: `Tidied and auto-aligned **${laid.nodes.length} nodes** left-to-right with ISA-5.1 instruments tethered above their parent equipment.`,
          appliedSummary: 'Auto-Layout applied',
          timestamp: now,
        },
      ]);
    }
  };

  return (
    <div className="w-80 shrink-0 bg-slate-900 border-r border-slate-800 flex flex-col overflow-hidden">
      {/* SuperChart AI Panel Header */}
      <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between bg-slate-900">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-cyan-400" />
          <span className="font-bold text-sm text-slate-100">SuperChart AI</span>
          <span
            title="SuperChart Agentic P&ID & Process Diagramming Assistant"
            className="text-slate-500 hover:text-slate-300 cursor-help"
          >
            <Info className="w-3.5 h-3.5" />
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              setMessages([]);
              setPrompt('');
            }}
            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100"
            title="New SuperChart AI session"
          >
            <SquarePen className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100"
            title="Close SuperChart AI"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Prompt Composer Box */}
      <div className="p-3 border-b border-slate-800/80">
        <div className="rounded-xl border border-slate-700 bg-slate-950 focus-within:border-cyan-500 transition-colors overflow-hidden">
          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submitPrompt();
              }
            }}
            placeholder="Create a high-level P&ID, design a CO₂ compression or distillation process, or audit this canvas..."
            className="w-full px-3 pt-2.5 pb-1 bg-transparent text-xs text-slate-100 placeholder:text-slate-500 resize-none focus:outline-none leading-relaxed"
          />
          <div className="px-2.5 py-2 flex items-center justify-between border-t border-slate-800/60">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPrompt((p) => (p ? `${p} with ISA-5.1 control loops & API 520 PSVs` : 'Design a complete CO₂ compression & dehydration P&ID with control loops & PSVs'))}
                className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-cyan-300"
                title="Insert engineering detail prompt"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300">
                {selectedMode === 'DESIGN_AGENTIC'
                  ? 'AGENTIC'
                  : selectedMode === 'BUILD'
                  ? 'DIAGRAM'
                  : selectedMode === 'ASK'
                  ? 'AUDIT'
                  : 'IDEAS'}
              </span>
            </div>
            <button
              onClick={() => submitPrompt()}
              disabled={!prompt.trim()}
              className="p-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-800 disabled:text-slate-500 text-white transition-colors"
              title="Send to SuperChart AI (Enter)"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Body: "Try these first" + Live Chat Thread */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* Quick-Start "Try these first" Action List */}
        <div className="space-y-1">
          <div className="text-[11px] font-medium text-slate-400 px-1 mb-1.5">Try these first</div>

          <button
            onClick={() => {
              setSelectedMode('BUILD');
              submitPrompt('Build a CO₂ compression, 3A drying & cryogenic CPU diagram', 'BUILD');
            }}
            className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-800/90 text-left flex items-center gap-2.5 text-xs text-slate-200 transition-colors"
          >
            <Workflow className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="flex-1 font-medium">Build a diagram</span>
          </button>

          <button
            onClick={() => {
              setSelectedMode('DESIGN_AGENTIC');
              submitPrompt(
                'Design a solid-sorbent TSA/TVSA CO₂ capture process with ISA-5.1 control loops and API 520 PSVs',
                'DESIGN_AGENTIC'
              );
            }}
            className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-800/90 text-left flex items-center gap-2.5 text-xs text-slate-200 transition-colors"
          >
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="flex-1 font-medium">Design a process</span>
            <span className="text-[9px] font-mono font-bold tracking-wider px-1.5 py-0.5 rounded border border-emerald-500/50 bg-emerald-500/15 text-emerald-300">
              AGENTIC
            </span>
          </button>

          <button
            onClick={() => {
              setSelectedMode('ASK');
              submitPrompt('Audit current SuperChart canvas for missing PSVs, orphan nodes & plant KPIs', 'ASK');
            }}
            className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-800/90 text-left flex items-center gap-2.5 text-xs text-slate-200 transition-colors"
          >
            <HelpCircle className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="flex-1 font-medium">Ask questions</span>
          </button>

          <button
            onClick={() => {
              setSelectedMode('BRAINSTORM');
              submitPrompt('Brainstorm process optimization, heat integration & CAPEX reduction ideas', 'BRAINSTORM');
            }}
            className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-800/90 text-left flex items-center gap-2.5 text-xs text-slate-200 transition-colors"
          >
            <Lightbulb className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="flex-1 font-medium">Brainstorm ideas</span>
          </button>

          <button
            onClick={() => setShowMore((s) => !s)}
            className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-800/60 text-left flex items-center gap-2.5 text-xs text-slate-400 hover:text-slate-200 transition-colors"
          >
            {showMore ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            <span>{showMore ? 'Show less' : 'Show more'}</span>
          </button>

          {showMore && (
            <div className="pt-1 pl-2 space-y-1 border-l border-slate-800 ml-3">
              <button
                onClick={() => runDirectAgentAction('LOOPS')}
                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-left flex items-center gap-2 text-[11px] text-cyan-200"
              >
                <Sliders className="w-3.5 h-3.5 text-cyan-400" /> Auto-Add ISA-5.1 Control Loops
              </button>
              <button
                onClick={() => runDirectAgentAction('SAFETY')}
                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-left flex items-center gap-2 text-[11px] text-rose-200"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-rose-400" /> Auto-Add API 520 PSV &amp; SIL-2
              </button>
              <button
                onClick={() => runDirectAgentAction('LAYOUT')}
                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-left flex items-center gap-2 text-[11px] text-emerald-200"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-emerald-400" /> Auto-Layout &amp; Tidy Canvas
              </button>
            </div>
          )}
        </div>

        {/* Conversation & Agentic Results */}
        {messages.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-slate-800">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-xl p-2.5 text-[11.5px] leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-blue-600/20 border border-blue-500/40 text-blue-100 ml-4'
                    : 'bg-slate-950/90 border border-slate-800 text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between text-[9.5px] font-mono text-slate-400 mb-1">
                  <span>{m.role === 'user' ? 'You' : 'SuperChart AI'}</span>
                  <span>{m.timestamp}</span>
                </div>

                {m.agentSteps && m.agentSteps.length > 0 && (
                  <div className="mb-2 space-y-1 bg-slate-900/90 border border-slate-800 rounded-lg p-2 text-[10.5px] text-emerald-300 font-mono">
                    {m.agentSteps.map((st, idx) => (
                      <div key={idx} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3 h-3 shrink-0 mt-0.5 text-emerald-400" />
                        <span>{st}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="whitespace-pre-wrap">{m.text}</div>

                {m.appliedSummary && (
                  <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-mono text-[10px]">
                    <CheckCircle2 className="w-3 h-3" /> {m.appliedSummary}
                  </div>
                )}

                {m.proposedDoc && (
                  <button
                    onClick={() => onApplyDoc(m.proposedDoc!)}
                    className="mt-2 w-full py-1.5 px-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Apply Diagram to Canvas ({m.proposedDoc.nodes.length} nodes)
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
