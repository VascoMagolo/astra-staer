import { AircraftTelemetry } from '../../../shared/types';

interface Props {
  aircraft: AircraftTelemetry[];
  selectedHex: string | null;
  onSelectFlight: (ac: AircraftTelemetry) => void;
  onClose: () => void;
}

export default function FlightListPanel({ aircraft, selectedHex, onSelectFlight, onClose }: Props): JSX.Element {
  const rows = aircraft
    .filter((a) => typeof a.lat === 'number' && typeof a.lon === 'number')
    .slice(0, 80);

  return (
    <aside
      style={{
        position: 'absolute',
        top: 122,
        right: 14,
        width: 340,
        maxHeight: 'calc(100vh - 190px)',
        zIndex: 990,
        background: 'rgba(13, 17, 28, 0.88)',
        backdropFilter: 'blur(18px) saturate(110%)',
        WebkitBackdropFilter: 'blur(18px) saturate(110%)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: 14,
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.5)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}
    >
      <div
        style={{
          padding: '10px 14px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <div>
          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#f4f4f6' }}>Tráfego e Aeronaves</div>
          <div style={{ fontSize: '0.7rem', color: '#9da3ae' }}>
            A mostrar {rows.length} de {aircraft.length} voos filtrados
          </div>
        </div>
        <button
          onClick={onClose}
          style={{
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.1)',
            color: '#9da3ae',
            borderRadius: 6,
            padding: '3px 8px',
            fontSize: '0.75rem',
            cursor: 'pointer'
          }}
        >
          Fechar
        </button>
      </div>

      <div style={{ overflowY: 'auto', padding: '6px 8px', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {rows.map((ac) => {
          const isSelected = ac.hex === selectedHex;
          const badge = ac.source === 'rx_dee' ? 'DEE' : ac.source === 'adsb_fi' ? 'ADSB' : 'GLB';
          const badgeColor =
            ac.source === 'rx_dee' ? '#22c55e' : ac.source === 'adsb_fi' ? '#38bdf8' : '#9da3ae';
          return (
            <button
              key={ac.hex}
              onClick={() => onSelectFlight(ac)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                textAlign: 'left',
                padding: '8px 10px',
                borderRadius: 8,
                border: isSelected ? '1px solid rgba(245, 158, 11, 0.6)' : '1px solid rgba(255, 255, 255, 0.05)',
                background: isSelected ? 'rgba(245, 158, 11, 0.12)' : 'rgba(255, 255, 255, 0.025)',
                cursor: 'pointer',
                width: '100%'
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#f4f4f6', fontFamily: 'monospace' }}>
                    {ac.callsign || ac.hex.toUpperCase()}
                  </span>
                  {ac.type_code && (
                    <span
                      style={{
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        fontFamily: 'monospace',
                        color: '#090c15',
                        background: '#38bdf8',
                        padding: '1px 5px',
                        borderRadius: 4
                      }}
                    >
                      {ac.type_code}
                    </span>
                  )}
                  <span style={{ fontSize: '0.62rem', color: badgeColor, fontWeight: 600 }}>{badge}</span>
                </div>
                <div
                  style={{
                    fontSize: '0.71rem',
                    color: '#9da3ae',
                    marginTop: 2,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {ac.model || ac.origin_country || 'Clique para identificar modelo'}
                  {ac.registration ? ` · ${ac.registration}` : ''}
                </div>
              </div>

              <div style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', marginLeft: 8, flexShrink: 0 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#f4f4f6' }}>
                  {typeof ac.altitude === 'number' ? `${ac.altitude.toLocaleString()} ft` : '—'}
                </div>
                <div style={{ fontSize: '0.7rem', color: '#6b7280' }}>
                  {typeof ac.speed === 'number' ? `${ac.speed} kt` : '—'}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
