"use client";

import React, { useState, useRef, useEffect } from "react";
import { Send, Loader2, Sparkles, ArrowDown, RefreshCw } from "lucide-react";
import { ChatMessage, ChatResponse } from "@/types";
import { apiClient } from "@/lib/apiClient";
import { MessageItem } from "./MessageItem";

interface ConsoleViewProps {
  symbol: string;
  interval: string;
  onOpenReport?: (symbol: string) => void;
  onSelectSymbol?: (symbol: string) => void;
}

export function ConsoleView({ onOpenReport, onSelectSymbol, symbol, interval }: ConsoleViewProps) {
  const [conversationId, setConversationId] = useState(() => crypto.randomUUID());
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "initial-welcome",
      role: "assistant",
      content: "Soy tu copiloto de mercados. Consulta el estado de los servicios en la cabecera; cada respuesta indica el proveedor utilizado.",
      timestamp: "Sistema Listo",
      provenance: "ROUTER_GUARD",
      latency_ms: 0,
    },
  ]);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [nearBottom, setNearBottom] = useState(true);
  const stickToBottom = useRef(true);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    if (stickToBottom.current) scrollToBottom();
  }, [messages, loading]);

  useEffect(() => {
    const field = textareaRef.current;
    if (field) { field.style.height = "auto"; field.style.height = `${Math.min(field.scrollHeight, 144)}px`; }
  }, [input]);

  const handleSubmit = async (textToSend?: string) => {
    const query = (textToSend || input).trim();
    if (!query || loading) return;

    stickToBottom.current = true;
    setError(null);
    setInput("");

    const userMessage: ChatMessage = {
      id: "user-" + Date.now(),
      role: "user",
      content: query,
      timestamp: new Date().toLocaleTimeString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setLoading(true);

    try {
      const response: ChatResponse = await apiClient.sendChatMessage(query, conversationId, symbol, interval);

      const assistantMessage: ChatMessage = {
          provider: response.provider,
          model: response.model,
        id: "arca-" + Date.now(),
        role: "assistant",
        content: response.answer || response.reply || "Sin respuesta del agente.",
        timestamp: new Date().toLocaleTimeString(),
        chart: response.chart,
        provenance: response.provenance,
        latency_ms: response.latency_ms,
        sources: response.sources,
      };

      setMessages((prev) => [...prev, assistantMessage]);

      // If user queried about a symbol and got a chart, update selected symbol
      if (response.chart?.symbol) {
        onSelectSymbol?.(response.chart.symbol);
      }
    } catch (err: any) {
      setError(err.message || "Error al conectar con el servidor del backend");
      const errorMessage: ChatMessage = {
        id: "err-" + Date.now(),
        role: "assistant",
        content: `**Error de conexión con el backend:** ${err.message || "Fallo inesperado"}.\n\nVerifica que el servicio FastAPI en el puerto 8001 esté activo.`,
        timestamp: new Date().toLocaleTimeString(),
        provenance: "ROUTER_GUARD",
        latency_ms: 0,
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setLoading(false);
    }
  };

  const suggestions = [
    { label: "Precio y volumen", query: `Resume el precio y volumen de ${symbol} en 24h` },
    { label: "Ver las velas", query: `Muestra el grafico de ${symbol} en ${interval}` },
    { label: "Generar informe", query: `Genera un reporte de ${symbol} en 24h` },
  ];

  return (
    <div className="chat-panel flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#10141c] shadow-xl">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/5 px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="rounded-xl bg-cyan-400/10 p-2.5 text-cyan-300"><Sparkles size={19} /></div>
          <div><h2 className="text-sm font-semibold text-slate-100">Copiloto de mercado</h2>
            <p className="mt-0.5 text-xs text-slate-500">{symbol} <span className="mx-1">/</span> {interval}</p></div>
        </div>
        <button type="button" disabled={loading} aria-label="Nueva conversacion" title="Nueva conversacion"
          onClick={() => { setConversationId(crypto.randomUUID()); setMessages([]); setError(null); stickToBottom.current = true; }}
          className="rounded-lg p-2 text-slate-400 transition hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-30">
          <RefreshCw size={16} />
        </button>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div ref={scrollRef} role="log" aria-label="Mensajes de la conversacion" aria-live="polite"
          onScroll={() => { const el = scrollRef.current; if (el) { const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80; stickToBottom.current = near; setNearBottom(near); } }}
          className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-6 sm:px-6">
          {messages.length <= 1 && <div className="px-2 pb-5 pt-6">
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-400">Tu espacio de analisis</span>
            <h3 className="mt-3 text-2xl font-medium tracking-tight text-slate-100">Entiende el mercado.<br /><span className="text-slate-500">Una pregunta a la vez.</span></h3>
            <p className="mt-3 max-w-sm text-sm leading-6 text-slate-400">Consulta precios, explora las velas o pide un resumen del activo seleccionado.</p>
          </div>}
          {messages.filter(msg => msg.id !== "initial-welcome").map(msg => <MessageItem key={msg.id} message={msg} />)}
          {loading && <div role="status" className="flex items-center gap-3 px-2 text-sm text-slate-400"><Loader2 size={16} className="animate-spin text-cyan-300" />Consultando datos de mercado...</div>}
        </div>
        {!nearBottom && <button type="button" aria-label="Ir al ultimo mensaje" onClick={() => { stickToBottom.current = true; scrollToBottom(); }}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-white/10 bg-slate-800 p-2 text-white shadow-lg hover:bg-slate-700"><ArrowDown size={16} /></button>}
      </div>

      <div className="shrink-0 bg-[#10141c] px-3 pb-3 pt-2 sm:px-4">
        {messages.length <= 1 && <div className="mb-3 flex flex-wrap gap-2">{suggestions.map(sug =>
          <button key={sug.label} type="button" disabled={loading} onClick={() => handleSubmit(sug.query)}
            className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-400 transition hover:border-cyan-400/40 hover:text-cyan-200 disabled:opacity-40">{sug.label}</button>
        )}</div>}
        {error && <p role="alert" className="mb-2 text-xs text-rose-300">No se pudo completar la consulta. Puedes volver a intentarlo.</p>}
        <form onSubmit={e => { e.preventDefault(); handleSubmit(); }}
          className="flex items-end gap-2 rounded-2xl border border-white/10 bg-[#1a202b] p-2 shadow-sm transition focus-within:border-cyan-400/50 focus-within:ring-2 focus-within:ring-cyan-400/5">
          <textarea ref={textareaRef} rows={1} maxLength={4000} aria-label="Escribe tu pregunta" value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); handleSubmit(); } }}
            placeholder={`Pregunta sobre ${symbol}...`}
            className="max-h-36 min-h-11 w-full min-w-0 resize-none bg-transparent px-3 py-3 text-sm leading-5 text-slate-100 outline-none placeholder:text-slate-500" />
          <button type="submit" aria-label="Enviar mensaje" disabled={!input.trim() || loading}
            className="mb-1 mr-1 shrink-0 rounded-xl bg-cyan-300 p-2.5 text-slate-950 transition hover:bg-cyan-200 disabled:bg-white/5 disabled:text-slate-600">
            {loading ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
          </button>
        </form>
        <p className="mt-2 text-center text-[10px] text-slate-500">Enter para enviar · Shift + Enter para otra linea. Verifica los datos importantes.</p>
      </div>
    </div>
  );
}
