import type { AircraftEnrichedDetails, AircraftTelemetry } from '../../../shared/types';

export interface CockpitNearbyTarget {
  hex: string;
  callsign: string | null;
  lat: number;
  lon: number;
  relAltFt: number;
  distKm: number;
  isTcasAlert: boolean;
}

interface Props {
  aircraft: AircraftTelemetry;
  details: AircraftEnrichedDetails | null;
  nearbyTraffic?: CockpitNearbyTarget[];
  isCompactMobile: boolean;
}

/**
 * Vista realista do Cockpit (visão do piloto):
 * - Painel superior (Overhead) + pilares/moldura das janelas dianteiras + limpa para-brisas
 * - Glareshield (MCP: FD, A/T, IAS/MACH, HDG, ALT, V/S, AP1)
 * - Aviónica principal: PFD + EICAS/Motores + Navigation Display (ND com TCAS) + Pedestal/Manetes
 */
export default function CockpitPfdOverlay({
  aircraft,
  details,
  nearbyTraffic = [],
  isCompactMobile
}: Props) {
  const spdKt = typeof aircraft.speed === 'number' ? Math.round(aircraft.speed) : null;
  const altFt = typeof aircraft.altitude === 'number' ? Math.round(aircraft.altitude) : null;
  const hdgDeg = typeof aircraft.track === 'number' ? Math.round(aircraft.track) : null;
  const vsFpm = typeof aircraft.vert_rate === 'number' ? Math.round(aircraft.vert_rate) : 0;

  const pitchDeg = Math.max(-18, Math.min(18, vsFpm / 160));
  const pitchOffsetPx = pitchDeg * 1.8;
  const mach = spdKt !== null ? Math.max(0.05, Math.min(0.95, spdKt / 573)).toFixed(2) : '--';
  const flLabel = altFt !== null && altFt >= 10000 ? `FL${Math.round(altFt / 100).toString().padStart(3, '0')}` : 'ALT';
  const vsMode = Math.abs(vsFpm) > 250 ? (vsFpm > 0 ? 'CLB' : 'DES') : 'ALT HOLD';

  // Parâmetros estimados de motor e configuração aerodinâmica
  const n1Pct =
    spdKt !== null
      ? Math.min(98, Math.max(24, Math.round(32 + (spdKt / 500) * 52 + (vsFpm > 300 ? 8 : vsFpm < -300 ? -10 : 0))))
      : 78;
  const egtTemp = Math.round(410 + (n1Pct / 100) * 440);
  const gearDown = (altFt !== null && altFt < 2400) || (spdKt !== null && spdKt < 165);
  const flapsPos = altFt !== null && altFt < 2000 ? 'FULL' : altFt !== null && altFt < 6000 ? 'FLAPS 5' : 'UP';

  const spdStep = 20;
  const baseSpd = spdKt ?? 250;
  const spdTicks = [-2, -1, 0, 1, 2].map((i) => Math.max(0, Math.round(baseSpd / spdStep) * spdStep + i * spdStep));

  const altStep = 500;
  const baseAlt = altFt ?? 10000;
  const altTicks = [2, 1, 0, -1, -2].map((i) => Math.max(0, Math.round(baseAlt / altStep) * altStep + i * altStep));

  const acLat = aircraft.lat ?? 0;
  const acLon = aircraft.lon ?? 0;
  const hdgRad = ((hdgDeg ?? 0) * Math.PI) / 180;

  return (
    <div
      id="staer-sim3d-cockpit-hud"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 15,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        overflow: 'hidden'
      }}
    >
      {/* MOLDURA DAS JANELAS DO COCKPIT (SVG A-PILLARS + POSTE CENTRAL + LIMPA PARA-BRISAS) */}
      <svg
        viewBox="0 0 1200 720"
        preserveAspectRatio="none"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 1
        }}
      >
        <defs>
          <linearGradient id="cockpitFrameGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0f172a" stopOpacity="0.96" />
            <stop offset="50%" stopColor="#1e293b" stopOpacity="0.94" />
            <stop offset="100%" stopColor="#0b1120" stopOpacity="0.98" />
          </linearGradient>
        </defs>
        {/* Barra superior do para-brisas */}
        <polygon points="0,0 1200,0 1200,52 960,64 600,58 240,64 0,52" fill="url(#cockpitFrameGrad)" />
        {/* Pilar esquerdo (A-pillar) */}
        <polygon points="0,0 82,0 26,480 0,480" fill="url(#cockpitFrameGrad)" />
        {/* Pilar direito (A-pillar) */}
        <polygon points="1200,0 1118,0 1174,480 1200,480" fill="url(#cockpitFrameGrad)" />
        {/* Poste central do para-brisas (mais fino para preservar campo de visão) */}
        <polygon points="592,52 608,52 613,440 587,440" fill="url(#cockpitFrameGrad)" opacity="0.88" />
        {/* Limpa para-brisas esquerdo em repouso */}
        <line x1="588" y1="436" x2="438" y2="412" stroke="#090d16" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
        <line x1="612" y1="436" x2="762" y2="412" stroke="#090d16" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
      </svg>

      {/* PAINEL SUPERIOR (OVERHEAD SWITCHES) */}
      <div
        style={{
          position: 'relative',
          zIndex: 3,
          width: '100%',
          paddingTop: isCompactMobile ? 4 : 6,
          paddingBottom: 4,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          gap: isCompactMobile ? 6 : 12
        }}
      >
        {!isCompactMobile && (
          <div style={{ display: 'flex', gap: 6, fontFamily: 'monospace', fontSize: '0.58rem', color: '#94a3b8' }}>
            {['EXT LT', 'BCN', 'STROBE'].map((sw) => (
              <span
                key={sw}
                style={{
                  padding: '2px 6px',
                  borderRadius: 4,
                  backgroundColor: 'rgba(15, 23, 42, 0.9)',
                  border: '1px solid rgba(52, 211, 153, 0.45)',
                  color: '#4ade80'
                }}
              >
                {sw} ON
              </span>
            ))}
          </div>
        )}
        <div
          style={{
            padding: '2px 10px',
            borderRadius: 5,
            border: '1px solid rgba(56, 189, 248, 0.55)',
            backgroundColor: 'rgba(2, 6, 23, 0.85)',
            color: '#38bdf8',
            fontFamily: 'monospace',
            fontSize: isCompactMobile ? '0.62rem' : '0.7rem',
            fontWeight: 700,
            letterSpacing: 1
          }}
        >
          STBY COMPASS · {hdgDeg !== null ? `${hdgDeg.toString().padStart(3, '0')}°` : '---'} · {aircraft.callsign || aircraft.hex.toUpperCase()}
        </div>
        {!isCompactMobile && (
          <div style={{ display: 'flex', gap: 6, fontFamily: 'monospace', fontSize: '0.58rem' }}>
            {['PACK 1', 'PACK 2', 'A/ICE'].map((sw) => (
              <span
                key={sw}
                style={{
                  padding: '2px 6px',
                  borderRadius: 4,
                  backgroundColor: 'rgba(15, 23, 42, 0.9)',
                  border: '1px solid rgba(71, 85, 105, 0.8)',
                  color: '#cbd5e1'
                }}
              >
                {sw}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* TABLIER INFERIOR DO COCKPIT (GLARESHIELD MCP + PFD + EICAS + ND + PEDESTAL) */}
      <div
        style={{
          position: 'relative',
          zIndex: 3,
          width: '100%',
          background: 'linear-gradient(180deg, rgba(30, 41, 59, 0.92) 0%, rgba(15, 23, 42, 0.97) 26%, rgba(9, 13, 22, 0.99) 100%)',
          borderTop: '2px solid #475569',
          boxShadow: '0 -12px 32px rgba(0, 0, 0, 0.75)',
          padding: isCompactMobile ? '6px 8px calc(8px + env(safe-area-inset-bottom, 0px))' : '8px 18px 10px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: isCompactMobile ? 5 : 7,
          fontFamily: 'monospace',
          color: '#e2e8f0'
        }}
      >
        {/* GLARESHIELD / MCP (MODE CONTROL PANEL) */}
        <div
          style={{
            width: 'min(940px, 100%)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 6,
            padding: isCompactMobile ? '4px 8px' : '5px 12px',
            borderRadius: 8,
            backgroundColor: 'rgba(15, 23, 42, 0.95)',
            border: '1px solid #334155',
            fontSize: isCompactMobile ? '0.6rem' : '0.68rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ color: '#4ade80', fontWeight: 700, border: '1px solid rgba(74,222,128,0.45)', padding: '1px 5px', borderRadius: 4 }}>
              FD ON
            </span>
            <span style={{ color: '#4ade80', fontWeight: 700, border: '1px solid rgba(74,222,128,0.45)', padding: '1px 5px', borderRadius: 4 }}>
              A/T ARM
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: isCompactMobile ? 8 : 16, fontWeight: 700 }}>
            <span>
              IAS <strong style={{ color: '#fbbf24' }}>{spdKt ?? '---'}</strong>
            </span>
            <span>
              HDG <strong style={{ color: '#fbbf24' }}>{hdgDeg !== null ? `${hdgDeg.toString().padStart(3, '0')}°` : '---'}</strong>
            </span>
            <span>
              ALT <strong style={{ color: '#fbbf24' }}>{altFt !== null ? altFt.toLocaleString() : '---'}</strong>
            </span>
            {!isCompactMobile && (
              <span>
                V/S <strong style={{ color: vsFpm >= 0 ? '#4ade80' : '#fb923c' }}>{vsFpm > 0 ? `+${vsFpm}` : vsFpm}</strong>
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                backgroundColor: 'rgba(22, 163, 74, 0.28)',
                border: '1px solid #4ade80',
                color: '#4ade80',
                padding: '1px 7px',
                borderRadius: 4,
                fontWeight: 800
              }}
            >
              AP1
            </span>
            {!isCompactMobile && (
              <span style={{ border: '1px solid #475569', color: '#94a3b8', padding: '1px 7px', borderRadius: 4 }}>
                QNH 1013
              </span>
            )}
          </div>
        </div>

        {/* ECRÃS DE AVIÓNICA: PFD | EICAS/MOTORES | NAVIGATION DISPLAY (ND) */}
        <div
          style={{
            width: 'min(940px, 100%)',
            display: 'grid',
            gridTemplateColumns: isCompactMobile ? '1fr 124px' : '1.25fr 0.85fr 1.05fr',
            gap: isCompactMobile ? 6 : 10,
            alignItems: 'stretch'
          }}
        >
          {/* 1. PFD — PRIMARY FLIGHT DISPLAY */}
          <div
            style={{
              backgroundColor: '#020617',
              border: '2px solid #334155',
              borderRadius: 10,
              padding: isCompactMobile ? '5px 6px' : '7px 10px',
              display: 'flex',
              flexDirection: 'column',
              gap: 5
            }}
          >
            {/* FMA */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: 4,
                fontSize: isCompactMobile ? '0.56rem' : '0.62rem',
                fontWeight: 700,
                textAlign: 'center',
                borderBottom: '1px solid #1e293b',
                paddingBottom: 3
              }}
            >
              <span style={{ color: '#4ade80' }}>THR REF</span>
              <span style={{ color: '#4ade80' }}>HDG SEL</span>
              <span style={{ color: vsMode === 'ALT HOLD' ? '#4ade80' : '#38bdf8' }}>{vsMode}</span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isCompactMobile ? '54px 1fr 64px' : '68px 1fr 78px',
                gap: isCompactMobile ? 5 : 8,
                alignItems: 'center'
              }}
            >
              {/* Fita de Velocidade */}
              <div
                style={{
                  height: isCompactMobile ? 96 : 114,
                  borderRadius: 6,
                  border: '1px solid #334155',
                  backgroundColor: '#0f172a',
                  position: 'relative',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: '3px 4px',
                  fontSize: '0.58rem',
                  color: '#94a3b8'
                }}
              >
                {[...spdTicks].reverse().map((v) => (
                  <div key={v} style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{v}</span>
                    <span>-</span>
                  </div>
                ))}
                <div
                  style={{
                    position: 'absolute',
                    left: 2,
                    right: 2,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    backgroundColor: '#020617',
                    border: '1.5px solid #38bdf8',
                    borderRadius: 4,
                    padding: '2px 3px',
                    textAlign: 'center',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: isCompactMobile ? '0.66rem' : '0.72rem'
                  }}
                >
                  {spdKt ?? '---'}
                </div>
              </div>

              {/* Horizonte Artificial */}
              <div
                style={{
                  height: isCompactMobile ? 96 : 114,
                  borderRadius: 10,
                  border: '1.5px solid #475569',
                  position: 'relative',
                  overflow: 'hidden',
                  backgroundColor: '#0284c7'
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    inset: '-45%',
                    transform: `translateY(${pitchOffsetPx}px)`,
                    transition: 'transform 220ms linear'
                  }}
                >
                  <div style={{ height: '50%', background: 'linear-gradient(180deg, #1d4ed8 0%, #0ea5e9 100%)' }} />
                  <div style={{ height: 2, backgroundColor: '#ffffff' }} />
                  <div style={{ height: '50%', background: 'linear-gradient(180deg, #92400e 0%, #451a03 100%)' }} />
                </div>
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 12
                  }}
                >
                  <div style={{ width: 28, height: 1, backgroundColor: 'rgba(255,255,255,0.75)' }} />
                  <div style={{ width: 46, height: 1, backgroundColor: 'rgba(255,255,255,0.45)' }} />
                  <div style={{ width: 28, height: 1, backgroundColor: 'rgba(255,255,255,0.75)' }} />
                </div>
                <div
                  style={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <div style={{ width: 14, height: 2.5, backgroundColor: '#facc15', borderRadius: 2 }} />
                  <div style={{ width: 4, height: 4, backgroundColor: '#facc15', borderRadius: '50%' }} />
                  <div style={{ width: 14, height: 2.5, backgroundColor: '#facc15', borderRadius: 2 }} />
                </div>
                <div
                  style={{
                    position: 'absolute',
                    bottom: 3,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    backgroundColor: 'rgba(2, 6, 23, 0.82)',
                    border: '1px solid rgba(56, 189, 248, 0.55)',
                    borderRadius: 4,
                    padding: '1px 5px',
                    fontSize: '0.58rem',
                    fontWeight: 800,
                    color: '#38bdf8'
                  }}
                >
                  M {mach}
                </div>
              </div>

              {/* Fita de Altitude + VSI */}
              <div
                style={{
                  height: isCompactMobile ? 96 : 114,
                  borderRadius: 6,
                  border: '1px solid #334155',
                  backgroundColor: '#0f172a',
                  position: 'relative',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: '3px 9px 3px 4px',
                  fontSize: '0.56rem',
                  color: '#94a3b8'
                }}
              >
                {altTicks.map((v) => (
                  <div key={v} style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>-</span>
                    <span>{v}</span>
                  </div>
                ))}
                <div
                  style={{
                    position: 'absolute',
                    right: 2,
                    top: 6,
                    bottom: 6,
                    width: 4,
                    backgroundColor: '#1e293b',
                    borderRadius: 2
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      top: '50%',
                      height: `${Math.min(46, Math.abs(vsFpm) / 65)}%`,
                      transform: vsFpm >= 0 ? 'translateY(-100%)' : 'none',
                      backgroundColor: vsFpm >= 0 ? '#4ade80' : '#fb923c',
                      borderRadius: 2
                    }}
                  />
                </div>
                <div
                  style={{
                    position: 'absolute',
                    left: 2,
                    right: 7,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    backgroundColor: '#020617',
                    border: '1.5px solid #4ade80',
                    borderRadius: 4,
                    padding: '2px 3px',
                    textAlign: 'right',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: isCompactMobile ? '0.62rem' : '0.68rem'
                  }}
                >
                  {altFt !== null ? altFt.toLocaleString() : '---'}
                </div>
              </div>
            </div>
          </div>

          {/* 2. EICAS / MOTORES & SISTEMAS (DESKTOP) */}
          {!isCompactMobile && (
            <div
              style={{
                backgroundColor: '#020617',
                border: '2px solid #334155',
                borderRadius: 10,
                padding: '7px 10px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                fontSize: '0.62rem'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#38bdf8', fontWeight: 700, borderBottom: '1px solid #1e293b', paddingBottom: 3 }}>
                <span>EICAS · ENG</span>
                <span>{flLabel}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, textAlign: 'center', margin: '4px 0' }}>
                {[1, 2].map((eng) => (
                  <div key={eng} style={{ backgroundColor: '#0f172a', borderRadius: 6, padding: '4px 6px', border: '1px solid #1e293b' }}>
                    <div style={{ color: '#94a3b8', fontSize: '0.56rem' }}>N1 ENG {eng}</div>
                    <div style={{ color: '#4ade80', fontWeight: 800, fontSize: '0.78rem' }}>{n1Pct}.{(eng * 2) % 9}%</div>
                    <div style={{ height: 4, backgroundColor: '#1e293b', borderRadius: 2, marginTop: 3, overflow: 'hidden' }}>
                      <div style={{ width: `${n1Pct}%`, height: '100%', backgroundColor: '#4ade80' }} />
                    </div>
                    <div style={{ color: '#cbd5e1', fontSize: '0.56rem', marginTop: 3 }}>EGT {egtTemp}°C</div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #1e293b', paddingTop: 4 }}>
                <span>
                  GEAR <strong style={{ color: gearDown ? '#4ade80' : '#94a3b8' }}>{gearDown ? '3 GREEN' : 'UP'}</strong>
                </span>
                <span>
                  FLAPS <strong style={{ color: '#38bdf8' }}>{flapsPos}</strong>
                </span>
                <span>
                  SQK <strong style={{ color: '#facc15' }}>{aircraft.squawk || '----'}</strong>
                </span>
              </div>
            </div>
          )}

          {/* 3. ND — NAVIGATION DISPLAY (ROSA DOS VENTOS + ROTA + TCAS) */}
          <div
            style={{
              backgroundColor: '#020617',
              border: '2px solid #334155',
              borderRadius: 10,
              padding: isCompactMobile ? '5px 6px' : '7px 10px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}
          >
            <div
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: isCompactMobile ? '0.54rem' : '0.6rem',
                color: '#34d399',
                fontWeight: 700
              }}
            >
              <span>ND · 40NM</span>
              <span>
                {details?.route?.origin?.iata && details?.route?.destination?.iata
                  ? `${details.route.origin.iata}→${details.route.destination.iata}`
                  : 'TRK UP'}
              </span>
            </div>

            {/* Rosa radar SVG */}
            <svg viewBox="0 0 120 90" style={{ width: '100%', height: isCompactMobile ? 74 : 88 }}>
              <circle cx="60" cy="72" r="56" fill="none" stroke="rgba(148,163,184,0.28)" strokeWidth="1" strokeDasharray="3 3" />
              <circle cx="60" cy="72" r="28" fill="none" stroke="rgba(148,163,184,0.24)" strokeWidth="1" strokeDasharray="2 2" />
              <line x1="60" y1="72" x2="60" y2="10" stroke="#e879f9" strokeWidth="1.2" strokeDasharray="3 2" />
              {/* Alvos próximos TCAS no ND */}
              {nearbyTraffic.slice(0, 6).map((t) => {
                const dxKm = (t.lon - acLon) * 111.32 * Math.cos((acLat * Math.PI) / 180);
                const dyKm = (t.lat - acLat) * 111.32;
                // Roda para cima = proa do avião
                const rx = dxKm * Math.cos(hdgRad) - dyKm * Math.sin(hdgRad);
                const ry = dxKm * Math.sin(hdgRad) + dyKm * Math.cos(hdgRad);
                const px = 60 + Math.max(-48, Math.min(48, (rx / 74) * 52));
                const py = 72 - Math.max(-10, Math.min(60, (ry / 74) * 52));
                return (
                  <g key={t.hex}>
                    <rect
                      x={px - 2.5}
                      y={py - 2.5}
                      width="5"
                      height="5"
                      transform={`rotate(45 ${px} ${py})`}
                      fill={t.isTcasAlert ? '#ef4444' : '#38bdf8'}
                    />
                  </g>
                );
              })}
              {/* Triângulo da aeronave própria */}
              <polygon points="60,65 55,75 65,75" fill="#facc15" />
            </svg>

            <div style={{ fontSize: '0.56rem', color: '#94a3b8' }}>
              TCAS TA/RA · <strong style={{ color: '#4ade80' }}>{nearbyTraffic.length} TGT</strong>
            </div>
          </div>
        </div>

        {/* PEDESTAL COMPACTO (MANETES DE POTÊNCIA) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: isCompactMobile ? 10 : 18,
            fontSize: isCompactMobile ? '0.56rem' : '0.62rem',
            color: '#94a3b8'
          }}
        >
          <span>SPD BRK RET</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '2px 10px', borderRadius: 6, backgroundColor: '#1e293b', border: '1px solid #475569' }}>
            <span style={{ width: 10, height: 12, backgroundColor: '#cbd5e1', borderRadius: 2, display: 'inline-block' }} />
            <span style={{ color: '#e2e8f0', fontWeight: 700 }}>THR 1 · 2 ({n1Pct}%)</span>
            <span style={{ width: 10, height: 12, backgroundColor: '#cbd5e1', borderRadius: 2, display: 'inline-block' }} />
          </div>
          <span>PARK BRK OFF</span>
        </div>
      </div>
    </div>
  );
}
