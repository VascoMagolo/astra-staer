import { useEffect, useState } from 'react';
import { AircraftTelemetry, AircraftEnrichedDetails } from '../../../shared/types';
import { staerApi } from '../../../shared/api';

interface Props {
  hex: string;
  aircraft?: AircraftTelemetry;
  onClose: () => void;
}

export default function FlightDrawer({ hex, aircraft, onClose }: Props): JSX.Element {
  const [details, setDetails] = useState<AircraftEnrichedDetails | null>(null);

  useEffect(() => {
    staerApi.getAircraftDetails(hex).then(setDetails).catch(() => {});
  }, [hex]);

  return (
    <aside
      style={{
        position: 'absolute',
        top: 76,
        left: 14,
        width: 350,
        maxHeight: 'calc(100vh - 96px)',
        zIndex: 1000,
        background: 'rgba(13, 17, 28, 0.85)',
        backdropFilter: 'blur(20px) saturate(110%)',
        WebkitBackdropFilter: 'blur(20px) saturate(110%)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: 14,
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.55)',
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto'
      }}
    >
      {/* FOTOGRAFIA DA AERONAVE */}
      <div style={{ position: 'relative', width: '100%', height: 160, backgroundColor: '#0c101d', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <img
          src={
            details?.photo?.image_url ||
            'https://images.unsplash.com/photo-1542296332-2e4473faf563?w=800&auto=format&fit=crop&q=80'
          }
          alt="Aeronave"
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
        <button
          onClick={onClose}
          aria-label="Fechar"
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            width: 26,
            height: 26,
            borderRadius: '50%',
            border: 'none',
            background: 'rgba(0, 0, 0, 0.55)',
            color: '#fff',
            fontSize: '0.85rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          ✕
        </button>
        {details?.photo && (
          <div
            style={{
              position: 'absolute',
              bottom: 6,
              left: 8,
              fontSize: '0.65rem',
              color: 'rgba(255, 255, 255, 0.7)',
              background: 'rgba(0, 0, 0, 0.6)',
              padding: '2px 6px',
              borderRadius: 4
            }}
          >
            Foto: {details.photo.photographer}
          </div>
        )}
      </div>

      {/* METADADOS E TELEMETRIA TABULAR */}
      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h2 style={{ margin: 0, color: '#f4f4f6', fontSize: '1.35rem', fontWeight: 700, letterSpacing: '-0.03em' }}>
              {aircraft?.callsign || hex.toUpperCase()}
            </h2>
            <span style={{ color: '#9da3ae', fontSize: '0.82rem', fontFamily: 'monospace', fontWeight: 500 }}>
              {details?.metadata?.registration || ''}
            </span>
          </div>
          <div style={{ color: '#6b7280', fontSize: '0.8rem', marginTop: 2 }}>
            {details?.metadata?.model || details?.metadata?.type_code || 'Aeronave'} · {details?.metadata?.operator || 'Operador'}
          </div>
        </div>

        {/* CARTÃO DE ROTA */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: 10,
            padding: '12px 16px'
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '1.15rem', fontWeight: 700, color: '#f4f4f6', letterSpacing: '0.02em' }}>OPO</span>
            <span style={{ fontSize: '0.72rem', color: '#6b7280', marginTop: 1 }}>Porto (LPPR)</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: '#6b7280', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>─────</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
              <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>
            </svg>
            <span>─────</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'right' }}>
            <span style={{ fontSize: '1.15rem', fontWeight: 700, color: '#f4f4f6', letterSpacing: '0.02em' }}>LIS</span>
            <span style={{ fontSize: '0.72rem', color: '#6b7280', marginTop: 1 }}>Lisboa (LPPT)</span>
          </div>
        </div>

        {/* GRELHA TABULAR DE TELEMETRIA */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div style={{ background: 'rgba(255, 255, 255, 0.025)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 6, padding: '8px 10px' }}>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#6b7280', fontWeight: 500 }}>Altitude</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#f4f4f6', fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
              {aircraft?.altitude ? `${aircraft.altitude.toLocaleString()} ft` : '—'}
            </div>
          </div>

          <div style={{ background: 'rgba(255, 255, 255, 0.025)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 6, padding: '8px 10px' }}>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#6b7280', fontWeight: 500 }}>Velocidade Solo</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#f4f4f6', fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
              {aircraft?.speed ? `${aircraft.speed} kt` : '—'}
            </div>
          </div>

          <div style={{ background: 'rgba(255, 255, 255, 0.025)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 6, padding: '8px 10px' }}>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#6b7280', fontWeight: 500 }}>Rumo Verdadeiro</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#f4f4f6', fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
              {aircraft?.track ? `${aircraft.track}°` : '—'}
            </div>
          </div>

          <div style={{ background: 'rgba(255, 255, 255, 0.025)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 6, padding: '8px 10px' }}>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#6b7280', fontWeight: 500 }}>Taxa Vertical</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#f4f4f6', fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
              {aircraft?.vert_rate ? `${aircraft.vert_rate > 0 ? '+' : ''}${aircraft.vert_rate} ft/m` : '0 ft/m'}
            </div>
          </div>

          <div style={{ background: 'rgba(255, 255, 255, 0.025)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 6, padding: '8px 10px' }}>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#6b7280', fontWeight: 500 }}>Distância Antena</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#f4f4f6', fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
              {aircraft?.distance_nm ? `${aircraft.distance_nm} NM` : '—'}
            </div>
          </div>

          <div style={{ background: 'rgba(255, 255, 255, 0.025)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 6, padding: '8px 10px' }}>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#6b7280', fontWeight: 500 }}>Sinal RSSI</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#f4f4f6', fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
              {aircraft?.rssi ? `${aircraft.rssi} dBFS` : '—'}
            </div>
          </div>

          <div style={{ background: 'rgba(255, 255, 255, 0.025)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 6, padding: '8px 10px' }}>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#6b7280', fontWeight: 500 }}>Squawk SSR</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#f4f4f6', fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
              {aircraft?.squawk || '—'}
            </div>
          </div>

          <div style={{ background: 'rgba(255, 255, 255, 0.025)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 6, padding: '8px 10px' }}>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#6b7280', fontWeight: 500 }}>Endereço ICAO</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#f4f4f6', fontFamily: 'monospace', marginTop: 2 }}>
              {hex.toUpperCase()}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
