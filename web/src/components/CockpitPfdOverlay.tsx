import type { AircraftEnrichedDetails, AircraftTelemetry } from '../../../shared/types';

interface Props {
  aircraft: AircraftTelemetry;
  details: AircraftEnrichedDetails | null;
  isCompactMobile: boolean;
}

/**
 * Painel de Instrumentos de Voo (Glass Cockpit PFD + FMA + Barra de Navegação)
 */
export default function CockpitPfdOverlay({ aircraft, details, isCompactMobile }: Props) {
  const spdKt = typeof aircraft.speed === 'number' ? Math.round(aircraft.speed) : null;
  const altFt = typeof aircraft.altitude === 'number' ? Math.round(aircraft.altitude) : null;
  const hdgDeg = typeof aircraft.track === 'number' ? Math.round(aircraft.track) : null;
  const vsFpm = typeof aircraft.vert_rate === 'number' ? Math.round(aircraft.vert_rate) : 0;

  // Ângulo de pitch estimado pela razão de subida/descida (clamped ±18°)
  const pitchDeg = Math.max(-18, Math.min(18, vsFpm / 160));
  const pitchOffsetPx = pitchDeg * 1.9;
  const mach = spdKt !== null ? Math.max(0.05, Math.min(0.95, spdKt / 573)).toFixed(2) : '--';
  const flLabel = altFt !== null && altFt >= 10000 ? `FL${Math.round(altFt / 100).toString().padStart(3, '0')}` : 'ALT';
  const vsMode = Math.abs(vsFpm) > 250 ? (vsFpm > 0 ? 'CLB' : 'DES') : 'ALT HOLD';

  const spdStep = 20;
  const baseSpd = spdKt ?? 250;
  const spdTicks = [-2, -1, 0, 1, 2].map((i) => Math.max(0, Math.round(baseSpd / spdStep) * spdStep + i * spdStep));

  const altStep = 500;
  const baseAlt = altFt ?? 10000;
  const altTicks = [2, 1, 0, -1, -2].map((i) => Math.max(0, Math.round(baseAlt / altStep) * altStep + i * altStep));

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
        alignItems: 'center',
        background:
          'radial-gradient(circle at 50% 45%, transparent 48%, rgba(2, 6, 23, 0.36) 86%, rgba(2, 6, 23, 0.72) 100%)'
      }}
    >
      {/* Moldura superior do para-brisas + Bússola HUD */}
      <div
        style={{
          width: '100%',
          height: isCompactMobile ? 46 : 54,
          background: 'linear-gradient(180deg, rgba(15,23,42,0.82) 0%, rgba(15,23,42,0) 100%)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'flex-end',
          paddingBottom: 4
        }}
      >
        <div
          style={{
            padding: '2px 12px',
            borderRadius: 6,
            border: '1px solid rgba(52, 211, 153, 0.5)',
            backgroundColor: 'rgba(2, 20, 14, 0.55)',
            color: '#34d399',
            fontFamily: 'monospace',
            fontSize: isCompactMobile ? '0.68rem' : '0.75rem',
            fontWeight: 700,
            letterSpacing: 1.4
          }}
        >
          TRK {hdgDeg !== null ? `${hdgDeg.toString().padStart(3, '0')}°` : '---'} · {aircraft.callsign || aircraft.hex.toUpperCase()}
        </div>
      </div>

      {/* Glareshield + Primary Flight Display (PFD) */}
      <div
        style={{
          marginBottom: isCompactMobile ? 196 : 164,
          width: isCompactMobile ? 'min(360px, 94vw)' : 'min(480px, 90vw)',
          padding: isCompactMobile ? '8px 10px' : '10px 14px',
          borderRadius: 14,
          border: '1.5px solid rgba(71, 85, 105, 0.85)',
          background: 'linear-gradient(180deg, rgba(15, 23, 42, 0.86) 0%, rgba(9, 14, 26, 0.92) 100%)',
          boxShadow: '0 14px 36px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(148, 163, 184, 0.2)',
          backdropFilter: 'blur(6px)',
          fontFamily: 'monospace',
          color: '#e2e8f0'
        }}
      >
        {/* FMA — Flight Mode Annunciator */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr 1fr',
            gap: 4,
            marginBottom: 8,
            paddingBottom: 5,
            borderBottom: '1px solid rgba(51, 65, 85, 0.9)',
            fontSize: isCompactMobile ? '0.62rem' : '0.68rem',
            fontWeight: 700,
            textAlign: 'center'
          }}
        >
          <span style={{ color: '#4ade80' }}>THR REF</span>
          <span style={{ color: '#4ade80' }}>HDG SEL</span>
          <span style={{ color: vsMode === 'ALT HOLD' ? '#4ade80' : '#38bdf8' }}>{vsMode} · AP1</span>
        </div>

        {/* Instrumentos principais: Velocidade | Horizonte Artificial | Altitude + VSI */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isCompactMobile ? '68px 1fr 78px' : '82px 1fr 96px',
            gap: isCompactMobile ? 6 : 10,
            alignItems: 'center'
          }}
        >
          {/* Fita de Velocidade (IAS/GS) */}
          <div
            style={{
              height: isCompactMobile ? 112 : 132,
              borderRadius: 8,
              border: '1px solid rgba(71, 85, 105, 0.8)',
              backgroundColor: 'rgba(15, 23, 42, 0.9)',
              position: 'relative',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: '4px 5px',
              fontSize: '0.64rem',
              color: '#cbd5e1'
            }}
          >
            {[...spdTicks].reverse().map((v) => (
              <div key={v} style={{ display: 'flex', justifyContent: 'space-between', opacity: 0.72 }}>
                <span>{v}</span>
                <span>—</span>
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
                padding: '2px 4px',
                textAlign: 'center',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: isCompactMobile ? '0.72rem' : '0.78rem'
              }}
            >
              {spdKt ?? '---'} <span style={{ fontSize: '0.56rem', color: '#38bdf8' }}>KT</span>
            </div>
          </div>

          {/* Horizonte Artificial (Attitude Indicator) */}
          <div
            style={{
              height: isCompactMobile ? 112 : 132,
              borderRadius: 12,
              border: '1.5px solid rgba(100, 116, 139, 0.85)',
              position: 'relative',
              overflow: 'hidden',
              backgroundColor: '#0284c7'
            }}
          >
            {/* Céu & Solo dinâmicos */}
            <div
              style={{
                position: 'absolute',
                inset: '-45%',
                transform: `translateY(${pitchOffsetPx}px)`,
                transition: 'transform 220ms linear'
              }}
            >
              <div
                style={{
                  height: '50%',
                  background: 'linear-gradient(180deg, #1d4ed8 0%, #0ea5e9 100%)'
                }}
              />
              <div style={{ height: 2, backgroundColor: '#ffffff' }} />
              <div
                style={{
                  height: '50%',
                  background: 'linear-gradient(180deg, #92400e 0%, #451a03 100%)'
                }}
              />
            </div>

            {/* Escala de Pitch */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 14,
                pointerEvents: 'none'
              }}
            >
              <div style={{ width: 34, height: 1, backgroundColor: 'rgba(255,255,255,0.75)' }} />
              <div style={{ width: 52, height: 1, backgroundColor: 'rgba(255,255,255,0.45)' }} />
              <div style={{ width: 34, height: 1, backgroundColor: 'rgba(255,255,255,0.75)' }} />
            </div>

            {/* Símbolo fixo do avião (Boresight) */}
            <div
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                display: 'flex',
                alignItems: 'center',
                gap: 10
              }}
            >
              <div style={{ width: 18, height: 3, backgroundColor: '#facc15', borderRadius: 2 }} />
              <div style={{ width: 5, height: 5, backgroundColor: '#facc15', borderRadius: '50%' }} />
              <div style={{ width: 18, height: 3, backgroundColor: '#facc15', borderRadius: 2 }} />
            </div>

            {/* HDG na base do horizonte */}
            <div
              style={{
                position: 'absolute',
                bottom: 4,
                left: '50%',
                transform: 'translateX(-50%)',
                backgroundColor: 'rgba(2, 6, 23, 0.78)',
                border: '1px solid rgba(56, 189, 248, 0.6)',
                borderRadius: 4,
                padding: '1px 7px',
                fontSize: '0.66rem',
                fontWeight: 800,
                color: '#38bdf8'
              }}
            >
              HDG {hdgDeg !== null ? `${hdgDeg.toString().padStart(3, '0')}°` : '---'}
            </div>
          </div>

          {/* Fita de Altitude + VSI */}
          <div
            style={{
              height: isCompactMobile ? 112 : 132,
              borderRadius: 8,
              border: '1px solid rgba(71, 85, 105, 0.8)',
              backgroundColor: 'rgba(15, 23, 42, 0.9)',
              position: 'relative',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: '4px 12px 4px 5px',
              fontSize: '0.6rem',
              color: '#cbd5e1'
            }}
          >
            {altTicks.map((v) => (
              <div key={v} style={{ display: 'flex', justifyContent: 'space-between', opacity: 0.72 }}>
                <span>—</span>
                <span>{v}</span>
              </div>
            ))}
            {/* Barra VSI lateral */}
            <div
              style={{
                position: 'absolute',
                right: 2,
                top: 8,
                bottom: 8,
                width: 4,
                backgroundColor: 'rgba(51, 65, 85, 0.8)',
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
                right: 8,
                top: '50%',
                transform: 'translateY(-50%)',
                backgroundColor: '#020617',
                border: '1.5px solid #4ade80',
                borderRadius: 4,
                padding: '2px 4px',
                textAlign: 'right',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: isCompactMobile ? '0.68rem' : '0.74rem'
              }}
            >
              {altFt !== null ? altFt.toLocaleString() : '---'}
            </div>
          </div>
        </div>

        {/* Barra inferior de instrumentos secundários (Mach, V/S, QNH, Squawk, Rota) */}
        <div
          style={{
            marginTop: 8,
            paddingTop: 6,
            borderTop: '1px solid rgba(51, 65, 85, 0.9)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: 6,
            fontSize: isCompactMobile ? '0.6rem' : '0.66rem',
            color: '#94a3b8'
          }}
        >
          <span>
            MACH <strong style={{ color: '#38bdf8' }}>{mach}</strong>
          </span>
          <span>
            V/S{' '}
            <strong style={{ color: vsFpm >= 0 ? '#4ade80' : '#fb923c' }}>
              {vsFpm > 0 ? `+${vsFpm}` : vsFpm} FPM
            </strong>
          </span>
          <span>
            {flLabel} · <strong style={{ color: '#e2e8f0' }}>QNH 1013</strong>
          </span>
          <span>
            SQK <strong style={{ color: aircraft.squawk === '7700' ? '#ef4444' : '#facc15' }}>{aircraft.squawk || '----'}</strong>
          </span>
          {details?.route?.origin?.iata && details?.route?.destination?.iata && (
            <span>
              RTE{' '}
              <strong style={{ color: '#e2e8f0' }}>
                {details.route.origin.iata}→{details.route.destination.iata}
              </strong>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
