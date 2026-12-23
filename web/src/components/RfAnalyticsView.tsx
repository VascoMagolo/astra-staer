import { useMemo } from 'react';
import { Download, Radio } from 'lucide-react';
import { AircraftTelemetry } from '../../../shared/types';
import { calculateFsplDb } from '../../../shared/radioMath';
import { ThemeTokens } from '../theme';

interface Props {
  aircraft: AircraftTelemetry[];
  historySamples?: AircraftTelemetry[];
  theme: ThemeTokens;
  onSelectFlight?: (ac: AircraftTelemetry) => void;
  onClearHistory?: () => void;
}

export default function RfAnalyticsView({
  aircraft,
  historySamples = [],
  theme,
  onSelectFlight,
  onClearHistory
}: Props): JSX.Element {
  // Aeronaves instantâneas captadas diretamente pela antena do DEE / ISEP (com RSSI e Azimute reais)
  const deeSamples = useMemo(
    () =>
      aircraft.filter(
        (a) =>
          a.source === 'rx_dee' &&
          typeof a.distance_km === 'number' &&
          typeof a.azimuth === 'number' &&
          typeof a.rssi === 'number'
      ),
    [aircraft]
  );

  const combinedHistory = useMemo(
    () => (historySamples.length > deeSamples.length ? historySamples : deeSamples),
    [historySamples, deeSamples]
  );

  // 24 setores de 15° para Diagrama Polar (Instantâneo + Envolvente Acumulada 24h)
  const sectors = useMemo(() => {
    const bins = Array.from({ length: 24 }, (_, idx) => ({
      deg: idx * 15,
      maxDistKm: 0,
      histMaxDistKm: 0,
      count: 0,
      histCount: 0,
      avgPNorm: 0,
      histAvgPNorm: 0,
      minElevDeg: 90
    }));

    deeSamples.forEach((a) => {
      const idx = Math.floor(((a.azimuth! % 360) + 360) % 360 / 15) % 24;
      bins[idx].count += 1;
      if (a.distance_km! > bins[idx].maxDistKm) bins[idx].maxDistKm = a.distance_km!;
      if (typeof a.p_norm === 'number') bins[idx].avgPNorm += a.p_norm;
    });

    combinedHistory.forEach((a) => {
      if (typeof a.distance_km !== 'number' || typeof a.azimuth !== 'number') return;
      const idx = Math.floor(((a.azimuth % 360) + 360) % 360 / 15) % 24;
      bins[idx].histCount += 1;
      if (a.distance_km > bins[idx].histMaxDistKm) bins[idx].histMaxDistKm = a.distance_km;
      if (typeof a.p_norm === 'number') bins[idx].histAvgPNorm += a.p_norm;
      if (typeof a.elevation === 'number' && a.elevation < bins[idx].minElevDeg) {
        bins[idx].minElevDeg = a.elevation;
      }
    });

    bins.forEach((b) => {
      if (b.count > 0) b.avgPNorm = Math.round((b.avgPNorm / b.count) * 10) / 10;
      if (b.histCount > 0) b.histAvgPNorm = Math.round((b.histAvgPNorm / b.histCount) * 10) / 10;
    });
    return bins;
  }, [deeSamples, combinedHistory]);

  const maxRangeKm = combinedHistory.length
    ? Math.max(...combinedHistory.map((a) => a.distance_km || 0))
    : deeSamples.length
    ? Math.max(...deeSamples.map((a) => a.distance_km!))
    : 0;
  const maxRangeAc =
    combinedHistory.find((a) => a.distance_km === maxRangeKm) ||
    deeSamples.find((a) => a.distance_km === maxRangeKm);
  const avgPNorm =
    deeSamples.length && deeSamples.some((a) => typeof a.p_norm === 'number')
      ? Math.round(
          (deeSamples.reduce((acc, a) => acc + (a.p_norm ?? 0), 0) / deeSamples.length) * 10
        ) / 10
      : null;

  // Polígonos SVG do diagrama polar (Envolvente Histórica + Instantâneo)
  const maxPlotKm = Math.max(150, Math.ceil(maxRangeKm / 50) * 50);
  const polarPoints = sectors
    .map((s) => {
      const r = (s.maxDistKm / maxPlotKm) * 125;
      const rad = ((s.deg - 90) * Math.PI) / 180;
      return `${(160 + r * Math.cos(rad)).toFixed(1)},${(160 + r * Math.sin(rad)).toFixed(1)}`;
    })
    .join(' ');
  const histPolarPoints = sectors
    .map((s) => {
      const r = (Math.max(s.histMaxDistKm, s.maxDistKm) / maxPlotKm) * 125;
      const rad = ((s.deg - 90) * Math.PI) / 180;
      return `${(160 + r * Math.cos(rad)).toFixed(1)},${(160 + r * Math.sin(rad)).toFixed(1)}`;
    })
    .join(' ');

  // Curva teórica FSPL normalizada para comparação no gráfico RSSI vs Distância
  const fsplCurve = useMemo(() => {
    const pts: string[] = [];
    const baseFspl = calculateFsplDb(10, 1090);
    for (let d = 10; d <= 320; d += 15) {
      const fsplDiff = calculateFsplDb(d, 1090) - baseFspl;
      const rssiPred = -6 - fsplDiff * 0.55;
      const x = 45 + (d / 320) * 390;
      const y = 20 + ((-rssiPred) / 45) * 200;
      pts.push(`${pts.length === 0 ? 'M' : 'L'}${x.toFixed(1)},${Math.min(220, Math.max(15, y)).toFixed(1)}`);
    }
    return pts.join(' ');
  }, []);

  const exportCsv = () => {
    const header = 'hex,callsign,model,lat,lon,alt_ft,distance_km,azimuth_deg,elevation_deg,rssi_dbfs,p_norm,fspl_1090_db\n';
    const rows = deeSamples
      .map((a) =>
        [
          a.hex,
          a.callsign || '',
          a.model || a.type_code || '',
          a.lat ?? '',
          a.lon ?? '',
          a.altitude ?? '',
          a.distance_km ?? '',
          a.azimuth ?? '',
          a.elevation ?? '',
          a.rssi,
          a.p_norm ?? '',
          a.distance_km ? calculateFsplDb(a.distance_km, 1090).toFixed(2) : ''
        ].join(',')
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `staer_rf_dee_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ flex: 1, height: '100%', overflowY: 'auto', backgroundColor: theme.bgApp, padding: 20 }}>
      <div style={{ maxWidth: 1180, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* CABEÇALHO + EXPORTAÇÃO */}
        <div
          style={{
            backgroundColor: theme.bgSurface,
            border: `1px solid ${theme.border}`,
            borderRadius: 12,
            padding: '16px 20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: theme.textPrimary, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Radio size={18} color={theme.accent} /> Análise de Cobertura Rádio & Atenuação (US08 — DEE / ISEP 1090 MHz)
            </h2>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: theme.textSecondary }}>
              Avaliação em tempo real de alcance máximo por azimute, sombra de edifícios e perda em espaço livre (FSPL).
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {onClearHistory && combinedHistory.length > deeSamples.length && (
              <button
                onClick={onClearHistory}
                style={{
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: `1px solid ${theme.border}`,
                  backgroundColor: theme.bgElevated,
                  color: theme.textSecondary,
                  fontWeight: 600,
                  fontSize: '0.78rem',
                  cursor: 'pointer'
                }}
              >
                Limpar 24h ({combinedHistory.length})
              </button>
            )}
            <button
              onClick={exportCsv}
              disabled={!deeSamples.length}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 8,
              border: 'none',
              backgroundColor: theme.accent,
              color: theme.accentText,
              fontWeight: 600,
              fontSize: '0.8rem',
              cursor: deeSamples.length ? 'pointer' : 'not-allowed',
              opacity: deeSamples.length ? 1 : 0.5
            }}
          >
            <Download size={15} /> Exportar CSV para Relatório ({deeSamples.length})
          </button>
          </div>
        </div>

        {/* KPI CARDS */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          {[
            { label: 'Aeronaves na Antena DEE', val: String(deeSamples.length), sub: 'Recetor dump1090 ISEP' },
            {
              label: 'Alcance Máximo Atual',
              val: `${maxRangeKm.toFixed(1)} km`,
              sub: maxRangeAc ? `${maxRangeAc.callsign || maxRangeAc.hex.toUpperCase()} (${(maxRangeKm * 0.54).toFixed(1)} NM)` : 'Sem contactos'
            },
            { label: 'Potência Normalizada Média', val: avgPNorm !== null ? `${avgPNorm} dB` : '—', sub: 'P_norm = RSSI + 20·log10(d)' },
            { label: 'FSPL a 100 km (1090 MHz)', val: `${calculateFsplDb(100, 1090).toFixed(1)} dB`, sub: 'Referência espaço livre' }
          ].map((k) => (
            <div
              key={k.label}
              style={{
                backgroundColor: theme.bgSurface,
                border: `1px solid ${theme.border}`,
                borderRadius: 12,
                padding: '14px 16px'
              }}
            >
              <div style={{ fontSize: '0.73rem', color: theme.textSecondary, fontWeight: 600 }}>{k.label}</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 700, color: theme.textPrimary, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
                {k.val}
              </div>
              <div style={{ fontSize: '0.72rem', color: theme.textMuted, marginTop: 2 }}>{k.sub}</div>
            </div>
          ))}
        </div>

        {/* DIAGRAMA POLAR + SCATTER RSSI VS DISTÂNCIA */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 16 }}>
          <div
            style={{
              backgroundColor: theme.bgSurface,
              border: `1px solid ${theme.border}`,
              borderRadius: 12,
              padding: 18
            }}
          >
            <h3 style={{ margin: '0 0 10px 0', fontSize: '0.92rem', color: theme.textPrimary }}>
              Diagrama Polar de Cobertura (Azimute 0°–360°, máx {maxPlotKm} km)
            </h3>
            <svg viewBox="0 0 320 320" style={{ width: '100%', maxWidth: 340, display: 'block', margin: '0 auto' }}>
              {[0.33, 0.66, 1].map((frac) => (
                <circle key={frac} cx="160" cy="160" r={125 * frac} fill="none" stroke={theme.border} strokeDasharray="3 3" />
              ))}
              <line x1="160" y1="25" x2="160" y2="295" stroke={theme.border} />
              <line x1="25" y1="160" x2="295" y2="160" stroke={theme.border} />
              <text x="160" y="18" textAnchor="middle" fill={theme.textSecondary} fontSize="10" fontWeight="600">N (0°)</text>
              <text x="304" y="164" textAnchor="start" fill={theme.textSecondary} fontSize="10" fontWeight="600">E</text>
              <text x="160" y="310" textAnchor="middle" fill={theme.textSecondary} fontSize="10" fontWeight="600">S</text>
              <text x="16" y="164" textAnchor="end" fill={theme.textSecondary} fontSize="10" fontWeight="600">W</text>
              {combinedHistory.length > 0 && (
                <polygon
                  points={histPolarPoints}
                  fill="rgba(251, 188, 4, 0.14)"
                  stroke={theme.warning}
                  strokeWidth="1.6"
                  strokeDasharray="4 3"
                />
              )}
              {deeSamples.length > 0 && (
                <polygon points={polarPoints} fill={theme.accentSoft} stroke={theme.accent} strokeWidth="2" />
              )}
              <circle cx="160" cy="160" r="4" fill={theme.success} />
            </svg>
            <div style={{ fontSize: '0.7rem', color: theme.textSecondary, marginTop: 6, textAlign: 'center' }}>
              Âmbar tracejado: envolvente acumulada ({combinedHistory.length} amostras) · Azul: instantâneo ({deeSamples.length})
            </div>
          </div>

          <div
            style={{
              backgroundColor: theme.bgSurface,
              border: `1px solid ${theme.border}`,
              borderRadius: 12,
              padding: 18
            }}
          >
            <h3 style={{ margin: '0 0 10px 0', fontSize: '0.92rem', color: theme.textPrimary }}>
              Sinal RSSI (dBFS) vs. Distância (km) + Tendência FSPL
            </h3>
            <svg viewBox="0 0 460 260" style={{ width: '100%', display: 'block' }}>
              <line x1="45" y1="15" x2="45" y2="220" stroke={theme.border} />
              <line x1="45" y1="220" x2="440" y2="220" stroke={theme.border} />
              <text x="45" y="238" fill={theme.textMuted} fontSize="10">0 km</text>
              <text x="235" y="238" fill={theme.textMuted} fontSize="10">160 km</text>
              <text x="410" y="238" fill={theme.textMuted} fontSize="10">320 km</text>
              <text x="8" y="24" fill={theme.textMuted} fontSize="10">0 dB</text>
              <text x="8" y="220" fill={theme.textMuted} fontSize="10">-45 dB</text>

              <path d={fsplCurve} fill="none" stroke={theme.warning} strokeWidth="1.8" strokeDasharray="5 4" />
              {deeSamples.map((a) => {
                const x = 45 + (Math.min(320, a.distance_km!) / 320) * 390;
                const y = 20 + (Math.min(45, Math.max(0, -a.rssi)) / 45) * 200;
                return (
                  <circle
                    key={a.hex}
                    cx={x}
                    cy={y}
                    r="4.2"
                    fill={theme.accent}
                    opacity="0.88"
                    style={{ cursor: onSelectFlight ? 'pointer' : 'default' }}
                    onClick={() => onSelectFlight?.(a)}
                  >
                    <title>{`${a.callsign || a.hex}: ${a.distance_km} km, ${a.rssi} dBFS (clique para ver no mapa)`}</title>
                  </circle>
                );
              })}
            </svg>
            <div style={{ fontSize: '0.72rem', color: theme.textSecondary, marginTop: 6 }}>
              Pontos azuis: leituras reais da antena DEE · Linha tracejada âmbar: decaimento teórico proporcional ao espaço livre.
            </div>
          </div>
        </div>

        {/* TABELA DE SETORES E SOMBRA ELETROMAGNÉTICA (ΔL) */}
        {sectors.some((s) => s.histCount > 0 || s.count > 0) && (
          <div
            style={{
              backgroundColor: theme.bgSurface,
              border: `1px solid ${theme.border}`,
              borderRadius: 12,
              padding: 18
            }}
          >
            <h3 style={{ margin: '0 0 10px 0', fontSize: '0.92rem', color: theme.textPrimary }}>
              Análise por Setor Azimutal (Deteção de Sombra de Edifícios em torno do ISEP)
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(156px, 1fr))', gap: 8 }}>
              {sectors
                .filter((s) => s.histCount > 0 || s.count > 0)
                .map((s) => {
                  const effCount = s.histCount > 0 ? s.histCount : s.count;
                  const effMax = Math.max(s.histMaxDistKm, s.maxDistKm);
                  const effPNorm = s.histCount > 0 ? s.histAvgPNorm : s.avgPNorm;
                  const hasShadow = avgPNorm !== null && effPNorm < avgPNorm - 8;
                  return (
                    <div
                      key={s.deg}
                      style={{
                        backgroundColor: theme.bgElevated,
                        border: `1px solid ${hasShadow ? theme.warning : theme.border}`,
                        borderRadius: 8,
                        padding: '8px 10px',
                        fontSize: '0.75rem'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 700, color: theme.accent }}>
                          {s.deg}°–{s.deg + 15}°
                        </span>
                        {hasShadow && (
                          <span style={{ fontSize: '0.62rem', fontWeight: 700, color: theme.warning }}>
                            ΔL {Math.round((avgPNorm! - effPNorm) * 10) / 10} dB
                          </span>
                        )}
                      </div>
                      <div style={{ color: theme.textPrimary, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                        Máx: <strong>{effMax.toFixed(0)} km</strong>
                        {s.minElevDeg < 90 && (
                          <span style={{ color: theme.textMuted, fontSize: '0.68rem', whiteSpace: 'nowrap' }}> · Elev mín {s.minElevDeg.toFixed(1)}°</span>
                        )}
                      </div>
                      <div
                        style={{
                          color: theme.textSecondary,
                          fontSize: '0.7rem',
                          fontVariantNumeric: 'tabular-nums',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        P_norm: {effPNorm} dB ({effCount})
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* LISTA CLICÁVEL DE CONTACTOS ATIVOS NA ANTENA DEE */}
        {deeSamples.length > 0 && (
          <div
            style={{
              backgroundColor: theme.bgSurface,
              border: `1px solid ${theme.border}`,
              borderRadius: 12,
              padding: 18
            }}
          >
            <h3 style={{ margin: '0 0 10px 0', fontSize: '0.92rem', color: theme.textPrimary }}>
              Aeronaves em Escuta Direta DEE 1090 MHz (clique para abrir no mapa)
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 8 }}>
              {[...deeSamples]
                .sort((a, b) => (b.distance_km || 0) - (a.distance_km || 0))
                .map((a) => (
                  <button
                    key={a.hex}
                    onClick={() => onSelectFlight?.(a)}
                    style={{
                      textAlign: 'left',
                      backgroundColor: theme.bgElevated,
                      border: `1px solid ${theme.border}`,
                      borderRadius: 8,
                      padding: '8px 10px',
                      cursor: onSelectFlight ? 'pointer' : 'default',
                      color: theme.textPrimary,
                      fontSize: '0.74rem'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                      <span>{a.callsign || a.hex.toUpperCase()}</span>
                      <span style={{ color: theme.accent }}>{a.distance_km?.toFixed(1)} km</span>
                    </div>
                    <div style={{ color: theme.textSecondary, fontSize: '0.68rem', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                      Az {a.azimuth}° · {a.rssi} dBFS{typeof a.p_norm === 'number' ? ` · P_n ${a.p_norm}` : ''}
                    </div>
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
