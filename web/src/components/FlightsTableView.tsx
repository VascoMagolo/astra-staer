import { useState } from 'react';
import { ArrowUpDown, AlertTriangle } from 'lucide-react';
import { AircraftTelemetry } from '../../../shared/types';
import { ThemeTokens } from '../theme';

interface Props {
  aircraft: AircraftTelemetry[];
  selectedHex: string | null;
  theme: ThemeTokens;
  onSelectFlight: (ac: AircraftTelemetry) => void;
}

type SortKey = 'callsign' | 'altitude' | 'speed' | 'distance_nm' | 'source';

export default function FlightsTableView({ aircraft, selectedHex, theme, onSelectFlight }: Props): JSX.Element {
  const [sortKey, setSortKey] = useState<SortKey>('altitude');
  const [asc, setAsc] = useState<boolean>(false);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setAsc((a) => !a);
    else {
      setSortKey(key);
      setAsc(key === 'callsign');
    }
  };

  const sorted = [...aircraft]
    .filter((a) => typeof a.lat === 'number' && typeof a.lon === 'number')
    .sort((a, b) => {
      const dir = asc ? 1 : -1;
      if (sortKey === 'callsign') {
        return dir * (a.callsign || a.hex).localeCompare(b.callsign || b.hex);
      }
      if (sortKey === 'source') {
        return dir * (a.source || '').localeCompare(b.source || '');
      }
      const va = (a[sortKey] as number | null | undefined) ?? -99999;
      const vb = (b[sortKey] as number | null | undefined) ?? -99999;
      return dir * (va - vb);
    })
    .slice(0, 250);

  return (
    <div style={{ flex: 1, height: '100%', overflowY: 'auto', backgroundColor: theme.bgApp, padding: 20 }}>
      <div
        style={{
          maxWidth: 1180,
          margin: '0 auto',
          backgroundColor: theme.bgSurface,
          border: `1px solid ${theme.border}`,
          borderRadius: 12,
          overflow: 'hidden'
        }}
      >
        <div
          style={{
            padding: '14px 18px',
            borderBottom: `1px solid ${theme.border}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: theme.textPrimary }}>
              Tráfego Aéreo Filtrado
            </h2>
            <div style={{ fontSize: '0.78rem', color: theme.textSecondary, marginTop: 2 }}>
              A mostrar {sorted.length} de {aircraft.length} aeronaves ativas · Clique numa linha para abrir rota e fotografia no mapa
            </div>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ backgroundColor: theme.bgElevated, borderBottom: `1px solid ${theme.border}`, textAlign: 'left' }}>
                {[
                  { id: 'callsign' as SortKey, label: 'Voo / Callsign' },
                  { id: null, label: 'Aeronave Específica' },
                  { id: null, label: 'Matrícula / País' },
                  { id: 'altitude' as SortKey, label: 'Altitude' },
                  { id: 'speed' as SortKey, label: 'Velocidade' },
                  { id: null, label: 'Squawk' },
                  { id: 'distance_nm' as SortKey, label: 'Distância DEE' },
                  { id: 'source' as SortKey, label: 'Fonte' }
                ].map((col, idx) => (
                  <th
                    key={idx}
                    onClick={() => col.id && toggleSort(col.id)}
                    style={{
                      padding: '10px 14px',
                      color: theme.textSecondary,
                      fontWeight: 600,
                      fontSize: '0.74rem',
                      cursor: col.id ? 'pointer' : 'default',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      {col.label}
                      {col.id && <ArrowUpDown size={12} opacity={sortKey === col.id ? 1 : 0.35} />}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((ac) => {
                const isSelected = ac.hex === selectedHex;
                const isEmerg = Boolean(ac.squawk && ['7700', '7600', '7500'].includes(ac.squawk));
                return (
                  <tr
                    key={ac.hex}
                    onClick={() => onSelectFlight(ac)}
                    style={{
                      borderBottom: `1px solid ${theme.border}`,
                      backgroundColor: isSelected ? theme.accentSoft : 'transparent',
                      cursor: 'pointer'
                    }}
                  >
                    <td style={{ padding: '10px 14px', fontWeight: 700, fontFamily: 'monospace', color: isEmerg ? theme.danger : theme.textPrimary }}>
                      {isEmerg && <AlertTriangle size={12} style={{ marginRight: 5, verticalAlign: 'middle' }} />}
                      {ac.callsign || ac.hex.toUpperCase()}
                    </td>
                    <td style={{ padding: '10px 14px', color: theme.textPrimary }}>
                      {ac.type_code && (
                        <span
                          style={{
                            backgroundColor: theme.accentSoft,
                            color: theme.accent,
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            fontFamily: 'monospace',
                            padding: '2px 6px',
                            borderRadius: 4,
                            marginRight: 6
                          }}
                        >
                          {ac.type_code}
                        </span>
                      )}
                      <span style={{ color: ac.model ? theme.textPrimary : theme.textMuted }}>
                        {ac.model || (ac.type_code ? 'Ver modelo completo' : 'Clique para identificar')}
                      </span>
                    </td>
                    <td style={{ padding: '10px 14px', color: theme.textSecondary }}>
                      {ac.registration || ac.origin_country || '—'}
                    </td>
                    <td style={{ padding: '10px 14px', fontVariantNumeric: 'tabular-nums', color: theme.textPrimary }}>
                      {typeof ac.altitude === 'number' ? `${ac.altitude.toLocaleString()} ft` : '—'}
                    </td>
                    <td style={{ padding: '10px 14px', fontVariantNumeric: 'tabular-nums', color: theme.textPrimary }}>
                      {typeof ac.speed === 'number' ? `${ac.speed} kt` : '—'}
                    </td>
                    <td style={{ padding: '10px 14px', fontFamily: 'monospace', color: isEmerg ? theme.danger : theme.textSecondary, fontWeight: isEmerg ? 700 : 400 }}>
                      {ac.squawk || '—'}
                    </td>
                    <td style={{ padding: '10px 14px', fontVariantNumeric: 'tabular-nums', color: theme.textSecondary }}>
                      {ac.distance_nm ? `${ac.distance_nm} NM (${ac.rssi} dB)` : '—'}
                    </td>
                    <td style={{ padding: '10px 14px' }}>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: 9999,
                          backgroundColor: ac.source === 'rx_dee' ? 'rgba(52,168,83,0.16)' : theme.bgElevated,
                          color: ac.source === 'rx_dee' ? theme.success : theme.textSecondary
                        }}
                      >
                        {ac.source === 'rx_dee' ? 'DEE 1090' : ac.source === 'adsb_fi' ? 'ADSB.fi' : 'OpenSky'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
