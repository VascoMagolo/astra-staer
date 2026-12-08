import { useState, useEffect } from 'react';
import { AircraftTelemetry, AircraftEnrichedDetails } from '../../../shared/types';

interface Props {
  hex: string;
  aircraft?: AircraftTelemetry;
  details: AircraftEnrichedDetails | null;
  loading: boolean;
  onClose: () => void;
  onFocusRoute?: () => void;
}

export default function FlightDrawer({
  hex,
  aircraft,
  details,
  loading,
  onClose,
  onFocusRoute
}: Props): JSX.Element {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [hex, details?.photo?.image_url]);

  const meta = details?.metadata;
  const registration = meta?.registration || aircraft?.registration || '';
  const typeCode = meta?.type_code || aircraft?.type_code || '';
  const manufacturer = meta?.manufacturer || '';
  const rawModel = meta?.model || aircraft?.model || '';
  const specificAircraft =
    manufacturer && rawModel && !rawModel.toLowerCase().includes(manufacturer.toLowerCase())
      ? `${manufacturer} ${rawModel}`
      : rawModel || (typeCode ? `Tipo ICAO ${typeCode}` : 'A identificar aeronave...');
  const operator =
    meta?.operator || details?.route?.airline_name || aircraft?.operator || aircraft?.origin_country || 'Operador privado / N/D';

  const origin = details?.route?.origin;
  const dest = details?.route?.destination;
  const hasRoute = Boolean(origin && dest);

  const photoUrl = !imgFailed ? details?.photo?.image_url : null;

  return (
    <aside
      style={{
        position: 'absolute',
        top: 76,
        left: 14,
        width: 356,
        maxHeight: 'calc(100vh - 96px)',
        zIndex: 1000,
        background: 'rgba(13, 17, 28, 0.88)',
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
      {/* FOTOGRAFIA REAL DA AERONAVE (SEM FOTOS ERRADAS DE STOCK) */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: 175,
          backgroundColor: '#0c101d',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          flexShrink: 0
        }}
      >
        {loading && !photoUrl ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, color: '#6b7280', fontSize: '0.76rem' }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" style={{ opacity: 0.45 }}>
              <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
            </svg>
            <span>A procurar registo fotográfico real...</span>
          </div>
        ) : photoUrl ? (
          <img
            src={photoUrl}
            alt={`${aircraft?.callsign || hex} - ${specificAircraft}`}
            onError={() => setImgFailed(true)}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: 16,
              textAlign: 'center',
              background: 'radial-gradient(circle at center, rgba(56,189,248,0.08) 0%, rgba(12,16,29,1) 75%)',
              width: '100%',
              height: '100%'
            }}
          >
            <svg width="42" height="42" viewBox="0 0 24 24" fill="#38bdf8" style={{ opacity: 0.55 }}>
              <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
            </svg>
            <span style={{ fontSize: '0.74rem', color: '#9da3ae' }}>
              Sem fotografia pública registada para {registration || hex.toUpperCase()}
            </span>
          </div>
        )}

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
            border: '1px solid rgba(255,255,255,0.14)',
            background: 'rgba(9, 12, 21, 0.72)',
            color: '#fff',
            fontSize: '0.82rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          ✕
        </button>

        {photoUrl && details?.photo && (
          <div
            style={{
              position: 'absolute',
              bottom: 6,
              left: 8,
              fontSize: '0.65rem',
              color: 'rgba(255, 255, 255, 0.85)',
              background: 'rgba(9, 12, 21, 0.72)',
              padding: '2px 7px',
              borderRadius: 4
            }}
          >
            Foto: {details.photo.photographer} ({details.photo.source || 'Planespotters'})
          </div>
        )}

        {typeCode && (
          <div
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              fontSize: '0.7rem',
              fontWeight: 700,
              fontFamily: 'monospace',
              color: '#090c15',
              background: '#38bdf8',
              padding: '2px 7px',
              borderRadius: 5
            }}
          >
            {typeCode}
          </div>
        )}
      </div>

      {/* METADADOS DA AERONAVE ESPECÍFICA E ROTA */}
      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 13 }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <h2 style={{ margin: 0, color: '#f4f4f6', fontSize: '1.3rem', fontWeight: 700, letterSpacing: '-0.03em' }}>
              {aircraft?.callsign || hex.toUpperCase()}
            </h2>
            {registration && (
              <span
                style={{
                  color: '#38bdf8',
                  fontSize: '0.78rem',
                  fontFamily: 'monospace',
                  fontWeight: 600,
                  background: 'rgba(56, 189, 248, 0.1)',
                  border: '1px solid rgba(56, 189, 248, 0.25)',
                  padding: '2px 6px',
                  borderRadius: 5
                }}
              >
                {registration}
              </span>
            )}
          </div>

          <div style={{ color: '#e5e7eb', fontSize: '0.86rem', fontWeight: 600, marginTop: 4 }}>
            {specificAircraft}
          </div>
          <div style={{ color: '#9da3ae', fontSize: '0.76rem', marginTop: 2 }}>
            {operator}
            {meta?.country ? ` · ${meta.country}` : ''}
          </div>
        </div>

        {/* CARTÃO DE ROTA DINÂMICA */}
        <div
          style={{
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: 10,
            padding: '12px 14px'
          }}
        >
          {hasRoute ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', flexDirection: 'column', maxWidth: '38%' }}>
                  <span style={{ fontSize: '1.15rem', fontWeight: 700, color: '#38bdf8', letterSpacing: '0.02em' }}>
                    {origin?.iata || origin?.icao || 'ORIG'}
                  </span>
                  <span style={{ fontSize: '0.7rem', color: '#9da3ae', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {origin?.municipality || origin?.name || origin?.icao}
                  </span>
                </div>

                <div style={{ fontSize: '0.75rem', color: '#6b7280', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span>───</span>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="#f59e0b">
                    <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
                  </svg>
                  <span>───</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'right', maxWidth: '38%' }}>
                  <span style={{ fontSize: '1.15rem', fontWeight: 700, color: '#f59e0b', letterSpacing: '0.02em' }}>
                    {dest?.iata || dest?.icao || 'DEST'}
                  </span>
                  <span style={{ fontSize: '0.7rem', color: '#9da3ae', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {dest?.municipality || dest?.name || dest?.icao}
                  </span>
                </div>
              </div>

              {onFocusRoute && (
                <button
                  onClick={onFocusRoute}
                  style={{
                    marginTop: 10,
                    width: '100%',
                    padding: '6px 10px',
                    borderRadius: 7,
                    border: '1px solid rgba(56, 189, 248, 0.3)',
                    background: 'rgba(56, 189, 248, 0.1)',
                    color: '#38bdf8',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Enquadrar Rota Completa no Mapa
                </button>
              )}
            </>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', color: '#9da3ae' }}>
              <span>{loading ? 'A consultar plano de voo...' : 'Rota comercial não publicada'}</span>
              <span style={{ color: '#22c55e', fontSize: '0.7rem' }}>
                Trajeto ativo no mapa
              </span>
            </div>
          )}
        </div>

        {/* TELEMETRIA ATMOSFÉRICA EM ALTITUDE (QUANDO DISPONÍVEL VIA ADS-B) */}
        {(aircraft?.oat_c !== null && aircraft?.oat_c !== undefined) ||
        (aircraft?.wind_speed_kt !== null && aircraft?.wind_speed_kt !== undefined) ||
        (aircraft?.mach !== null && aircraft?.mach !== undefined) ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
            <div style={{ background: 'rgba(56, 189, 248, 0.05)', border: '1px solid rgba(56, 189, 248, 0.15)', borderRadius: 6, padding: '6px 8px' }}>
              <div style={{ fontSize: '0.62rem', textTransform: 'uppercase', color: '#9da3ae' }}>Vento Voo</div>
              <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#f4f4f6', fontVariantNumeric: 'tabular-nums' }}>
                {aircraft?.wind_speed_kt !== null && aircraft?.wind_speed_kt !== undefined ? `${aircraft.wind_speed_kt} kt` : '—'}
              </div>
            </div>
            <div style={{ background: 'rgba(56, 189, 248, 0.05)', border: '1px solid rgba(56, 189, 248, 0.15)', borderRadius: 6, padding: '6px 8px' }}>
              <div style={{ fontSize: '0.62rem', textTransform: 'uppercase', color: '#9da3ae' }}>Temp. Ext.</div>
              <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#f4f4f6', fontVariantNumeric: 'tabular-nums' }}>
                {aircraft?.oat_c !== null && aircraft?.oat_c !== undefined ? `${aircraft.oat_c}°C` : '—'}
              </div>
            </div>
            <div style={{ background: 'rgba(56, 189, 248, 0.05)', border: '1px solid rgba(56, 189, 248, 0.15)', borderRadius: 6, padding: '6px 8px' }}>
              <div style={{ fontSize: '0.62rem', textTransform: 'uppercase', color: '#9da3ae' }}>Mach</div>
              <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#f4f4f6', fontVariantNumeric: 'tabular-nums' }}>
                {aircraft?.mach !== null && aircraft?.mach !== undefined ? `M ${aircraft.mach}` : '—'}
              </div>
            </div>
          </div>
        ) : null}

        {/* GRELHA TABULAR DE TELEMETRIA */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div style={{ background: 'rgba(255, 255, 255, 0.025)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 6, padding: '8px 10px' }}>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#6b7280', fontWeight: 500 }}>Altitude</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#f4f4f6', fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
              {typeof aircraft?.altitude === 'number' ? `${aircraft.altitude.toLocaleString()} ft` : '—'}
            </div>
          </div>

          <div style={{ background: 'rgba(255, 255, 255, 0.025)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 6, padding: '8px 10px' }}>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#6b7280', fontWeight: 500 }}>Velocidade Solo</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#f4f4f6', fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
              {typeof aircraft?.speed === 'number' ? `${aircraft.speed} kt` : '—'}
            </div>
          </div>

          <div style={{ background: 'rgba(255, 255, 255, 0.025)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 6, padding: '8px 10px' }}>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#6b7280', fontWeight: 500 }}>Rumo Verdadeiro</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#f4f4f6', fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
              {typeof aircraft?.track === 'number' ? `${aircraft.track}°` : '—'}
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
              {aircraft?.distance_nm ? `${aircraft.distance_nm} NM` : 'Fora cobertura DEE'}
            </div>
          </div>

          <div style={{ background: 'rgba(255, 255, 255, 0.025)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 6, padding: '8px 10px' }}>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#6b7280', fontWeight: 500 }}>Sinal RSSI</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#f4f4f6', fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
              {aircraft?.source === 'rx_dee' ? `${aircraft.rssi} dBFS` : aircraft?.source || '—'}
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
