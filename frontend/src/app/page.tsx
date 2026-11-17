"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import { Header } from "@/components/layout/Header";
import { AssetBar } from "@/components/layout/AssetBar";
import { ConsoleView } from "@/components/chat/ConsoleView";
import { ReportModal } from "@/components/reports/ReportModal";
import { TradingViewHero } from "@/components/market/TradingViewHero";
import { TechnicalSummary } from "@/components/market/TechnicalSummary";
import { ChatChart, MarketReport, TechnicalSummary as TechnicalSummaryType } from "@/types";
import { apiClient } from "@/lib/apiClient";
import {
  ShieldAlert,
  Loader2,
  RefreshCw,
} from "lucide-react";

// Dynamically import InteractiveChart with SSR disabled to prevent hydration/canvas errors
const InteractiveChart = dynamic(
  () => import("@/components/charts/InteractiveChart").then((mod) => mod.InteractiveChart),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[460px] bg-[#0d1322] border border-[#1e293b] rounded-xl flex items-center justify-center text-xs text-slate-500 font-mono-numbers animate-pulse">
        <Loader2 className="w-5 h-5 animate-spin text-cyan-500 mr-2" />
        Inicializando lienzo de trading TradingView...
      </div>
    ),
  }
);

export default function DashboardPage() {
  const [selectedSymbol, setSelectedSymbol] = useState("BTCUSDT");
  const [selectedInterval, setSelectedInterval] = useState("15m");
  const [selectedHorizon, setSelectedHorizon] = useState("24h");
  
  const [chartData, setChartData] = useState<ChatChart | null>(null);
  const [chartLoading, setChartLoading] = useState(true);

  const [technicalSummary, setTechnicalSummary] = useState<TechnicalSummaryType | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);

  const [activeReport, setActiveReport] = useState<MarketReport | null>(null);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);

  // Referencias para evitar condiciones de carrera (respuestas lentas fuera de orden)
  const chartReqIdRef = useRef(0);
  const summaryReqIdRef = useRef(0);

  // Fetch chart data
  const loadChart = useCallback(async (symbol: string, interval: string) => {
    const currentReq = ++chartReqIdRef.current;
    setChartLoading(true);
    try {
      const limit = { "24h": 96, "7d": 168, "30d": 180, "90d": 90, "1y": 365 }[selectedHorizon] || 96;
      const data = await apiClient.getMarketChart(symbol, interval, limit);
      // Evitar race condition: solo actualizar si sigue siendo la petición más reciente y coincide el símbolo
      if (currentReq === chartReqIdRef.current && data.symbol === symbol) {
        setChartData(data);
      }
    } catch (err) {
      if (currentReq === chartReqIdRef.current) {
        setChartData(null);
        console.error("Error al cargar gráfico:", err);
      }
    } finally {
      if (currentReq === chartReqIdRef.current) {
        setChartLoading(false);
      }
    }
  }, [selectedHorizon]);

  // Fetch technical summary
  const loadTechnicalSummary = useCallback(async (symbol: string) => {
    const currentReq = ++summaryReqIdRef.current;
    setSummaryLoading(true);
    try {
      const summary = await apiClient.getTechnicalSummary(symbol);
      // Evitar race condition: solo actualizar si sigue siendo la petición más reciente y coincide el símbolo
      if (currentReq === summaryReqIdRef.current && summary.symbol === symbol) {
        setTechnicalSummary(summary);
      }
    } catch (err) {
      if (currentReq === summaryReqIdRef.current) {
        setTechnicalSummary(null);
        console.error("Error al cargar resumen técnico:", err);
      }
    } finally {
      if (currentReq === summaryReqIdRef.current) {
        setSummaryLoading(false);
      }
    }
  }, []);

  const handleSelectSymbol = (sym: string) => {
    if (sym === selectedSymbol) return;
    // Limpiar inmediatamente datos del activo anterior para evitar mostrarlos durante la carga o tras fallo
    setChartData(null);
    setTechnicalSummary(null);
    setSelectedSymbol(sym);
  };

  // Sync data when symbol or interval changes
  useEffect(() => {
    loadChart(selectedSymbol, selectedInterval);
    loadTechnicalSummary(selectedSymbol);
  }, [selectedSymbol, selectedInterval, loadChart, loadTechnicalSummary]);

  // Periodic refresh every 30 seconds for live market tickers
  useEffect(() => {
    const timer = setInterval(() => {
      loadTechnicalSummary(selectedSymbol);
    }, 30000);
    return () => clearInterval(timer);
  }, [selectedSymbol, loadTechnicalSummary]);

  const handleSelectHorizon = (horizon: string) => {
    setSelectedHorizon(horizon);
    if (horizon === "24h") setSelectedInterval("15m");
    else if (horizon === "7d") setSelectedInterval("1h");
    else if (horizon === "30d") setSelectedInterval("4h");
    else if (horizon === "90d" || horizon === "1y") setSelectedInterval("1d");
  };

  const handleOpenReport = async (symbol?: string) => {
    const sym = symbol || selectedSymbol;
    setReportLoading(true);
    try {
      const report = await apiClient.getMarketReport(sym);
      setActiveReport(report);
      setIsReportModalOpen(true);
    } catch (err) {
      console.error("Error al obtener reporte cuantitativo:", err);
    } finally {
      setReportLoading(false);
    }
  };

  const handleManualRefresh = () => {
    loadChart(selectedSymbol, selectedInterval);
    loadTechnicalSummary(selectedSymbol);
  };

  // Prevenir que se renderice un gráfico o resumen del activo anterior si no coincide
  const validChartData = chartData && chartData.symbol === selectedSymbol ? chartData : null;
  const validSummary = technicalSummary && technicalSummary.symbol === selectedSymbol ? technicalSummary : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#080c14] text-slate-100">
      {/* System Header */}
      <Header onOpenReportModal={() => handleOpenReport()} />

      {/* Real Market Asset Bar */}
      <AssetBar
        selectedSymbol={selectedSymbol}
        onSelectSymbol={handleSelectSymbol}
      />

      {/* Main Workspace Grid */}
      <main className="flex-1 p-3 lg:p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 max-w-[1920px] w-full mx-auto">
        {/* Left Workbench (TradingView Hero + Interactive Chart + Technical Summary) */}
        <section className="lg:col-span-7 flex flex-col gap-4">
          {/* TradingView Hero (Live Price, 24h Change Pill, Horizon Strip, Exchange Badges) */}
          <TradingViewHero
            summary={validSummary}
            selectedSymbol={selectedSymbol}
            selectedHorizon={selectedHorizon}
            onSelectHorizon={handleSelectHorizon}
          />

          {/* Interactive TradingView Candlestick Chart */}
          <div className="relative">
            {validChartData ? (
              <InteractiveChart
                chartData={validChartData}
                height={460}
                selectedInterval={selectedInterval}
                onIntervalChange={(tf) => setSelectedInterval(tf)}
              />
            ) : (
              <div className="w-full h-[460px] bg-[#0d1322] border border-[#1e293b] rounded-xl flex items-center justify-center text-xs text-slate-400 font-mono-numbers">
                {chartLoading ? (
                  <div className="flex items-center gap-2">
                    <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
                    <span>Cargando datos OHLCV desde Binance Spot / MinIO S3...</span>
                  </div>
                ) : (
                  <span>No hay datos de velas disponibles para {selectedSymbol}</span>
                )}
              </div>
            )}
          </div>

          {/* Technical Summary (Consensus Gauge, 24h & 52w Range Sliders, RSI, SMA, EMA) */}
          <TechnicalSummary
            summary={validSummary}
            loading={summaryLoading}
          />

          {/* Anti-Hallucination & Provenance Footer Notice */}
          <div className="p-3 bg-[#0d1322]/60 border border-[#1e293b] rounded-xl flex items-center justify-between text-xs font-mono-numbers text-slate-400">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-cyan-400" />
              <span>Verificación Factual Estricta: Cotizaciones en tiempo real reconciliadas con Binance Spot y MinIO S3.</span>
            </div>
            <button
              type="button"
              onClick={handleManualRefresh}
              className="p-1 hover:text-slate-200 transition-colors"
              title="Recargar gráfico y métricas"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Right Workbench (Market Copilot Conversational Console) */}
        <section className="lg:col-span-5 order-first lg:order-last flex min-w-0 flex-col h-[calc(100dvh-12rem)] min-h-[320px] max-h-[900px] lg:sticky lg:top-4 lg:self-start">
          <ConsoleView
            symbol={selectedSymbol}
            interval={selectedInterval}
            onOpenReport={(sym) => handleOpenReport(sym)}
            onSelectSymbol={handleSelectSymbol}
          />
        </section>
      </main>

      {/* Quantitative Report Modal */}
      <ReportModal
        report={activeReport}
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
      />
    </div>
  );
}
