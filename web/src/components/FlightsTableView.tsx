import { useState, useMemo } from 'react';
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

  const validList = useMemo(
    () => aircraft.filter((a) => typeof a.lat === 'number' && typeof a.lon === 'number'),
    [aircraft]
  );

  const fleetStats = useMemo(() => {
    const airlines = new Map<string, number>();
    const models = new Map<string, number>();
    let highest: AircraftTelemetry | null = null;
    let fastest: AircraftTelemetry | null = null;
    let farthestDee: AircraftTelemetry | null = null;
    let climb = 0;
    let cruise = 0;
    let descent = 0;

    for (const a of validList) {
      if (a.callsign && a.callsign.length >= 3) {
        const pfx = a.callsign.slice(0, 3).toUpperCase();
        if (/^[A-Z]{3}$/.test(pfx)) airlines.set(pfx, (airlines.get(pfx) || 0) + 1);
      }
      if (a.type_code) {
        models.set(a.type_code, (models.get(a.type_code) || 0) + 1);
      }
      if (typeof a.altitude === 'number') {
        if (!highest || a.altitude > (highest.altitude ?? -1)) highest = a;
      }
      if (typeof a.speed === 'number') {
        if (!fastest || a.speed > (fastest.speed ?? -1)) fastest = a;
      }
      if (a.source === 'rx_dee' && typeof a.distance_km === 'number') {
        if (!farthestDee || a.distance_km > (farthestDee.distance_km ?? -1)) farthestDee = a;
      }
      if (typeof a.vert_rate === 'number') {
        if (a.vert_rate > 250) climb += 1;
        else if (a.vert_rate < -250) descent += 1;
        else cruise += 1;
      } else if ((a.altitude ?? 0) > 100) {
        cruise += 1;
      }
    }
    const topAirlines = Array.from(airlines.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const topModels = Array.from(models.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
    return { topAirlines, topModels, highest, fastest, farthestDee, climb, cruise, descent };
  }, [validList]);

  const sorted = [...validList]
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
      <div style={{ maxWidth: 1180, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* ESTATÍSTICAS DE FROTA & RECORDES EM TEMPO REAL */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
          <div style={{ backgroundColor: theme.bgSurface, border: `1px solid ${theme.border}`, borderRadius: 10, padding: '10px 14px' }}>
            <div style={{ fontSize: '0.7rem', color: theme.textMuted, fontWeight: 600 }}>Top Prefixos / Modelos</div>
            <div style={{ fontSize: '0.76rem', color: theme.textPrimary, marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {fleetStats.topAirlines.map(([k, n]) => (
                <span key={k} style={{ backgroundColor: theme.bgElevated, padding: '2px 6px', borderRadius: 5, fontFamily: 'monospace' }}>
                  {k} <strong>{n}</strong>
                </span>
              ))}
            </div>
            <div style={{ fontSize: '0.71rem', color: theme.textSecondary, marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {fleetStats.topModels.map(([k, n]) => (
                <span key={k}>{k} ({n})</span>
              ))}
            </div>
          </div>

          <button
            disabled={!fleetStats.highest}
            onClick={() => fleetStats.highest && onSelectFlight(fleetStats.highest)}
            style={{
              textAlign: 'left',
              backgroundColor: theme.bgSurface,
              border: `1px solid ${theme.border}`,
              borderRadius: 10,
              padding: '10px 14px',
              cursor: fleetStats.highest ? 'pointer' : 'default'
            }}
          >
            <div style={{ fontSize: '0.7rem', color: theme.textMuted, fontWeight: 600 }}>Recorde Altitude</div>
            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: theme.accent, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
              {fleetStats.highest?.altitude ? `${fleetStats.highest.altitude.toLocaleString()} ft` : '—'}
            </div>
            <div style={{ fontSize: '0.72rem', color: theme.textSecondary }}>
              {fleetStats.highest ? `${fleetStats.highest.callsign || fleetStats.highest.hex.toUpperCase()} · ${fleetStats.highest.type_code || ''}` : '—'}
            </div>
          </button>

          <button
            disabled={!fleetStats.fastest}
            onClick={() => fleetStats.fastest && onSelectFlight(fleetStats.fastest)}
            style={{
              textAlign: 'left',
              backgroundColor: theme.bgSurface,
              border: `1px solid ${theme.border}`,
              borderRadius: 10,
              padding: '10px 14px',
              cursor: fleetStats.fastest ? 'pointer' : 'default'
            }}
          >
            <div style={{ fontSize: '0.7rem', color: theme.textMuted, fontWeight: 600 }}>Recorde Velocidade (GS)</div>
            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: theme.warning, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
              {fleetStats.fastest?.speed ? `${fleetStats.fastest.speed} kt` : '—'}
            </div>
            <div style={{ fontSize: '0.72rem', color: theme.textSecondary }}>
              {fleetStats.fastest ? `${fleetStats.fastest.callsign || fleetStats.fastest.hex.toUpperCase()} · ${fleetStats.fastest.type_code || ''}` : '—'}
            </div>
          </button>

          <div style={{ backgroundColor: theme.bgSurface, border: `1px solid ${theme.border}`, borderRadius: 10, padding: '10px 14px' }}>
            <div style={{ fontSize: '0.7rem', color: theme.textMuted, fontWeight: 600 }}>Fases & Alcance Antena DEE</div>
            <div style={{ fontSize: '0.76rem', color: theme.textPrimary, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ color: theme.success }}>↑ {fleetStats.climb}</span> ·{' '}
              <span style={{ color: theme.accent }}>→ {fleetStats.cruise}</span> ·{' '}
              <span style={{ color: theme.warning }}>↓ {fleetStats.descent}</span>
            </div>
            <div style={{ fontSize: '0.72rem', color: theme.textSecondary, marginTop: 4 }}>
              {fleetStats.farthestDee ? (
                <button
                  onClick={() => onSelectFlight(fleetStats.farthestDee!)}
                  style={{ border: 'none', background: 'none', padding: 0, color: theme.success, fontWeight: 600, cursor: 'pointer', fontSize: '0.72rem' }}
                >
                  Máx DEE: {fleetStats.farthestDee.callsign || fleetStats.farthestDee.hex.toUpperCase()} ({fleetStats.farthestDee.distance_km?.toFixed(1)} km)
                </button>
              ) : (
                'Sem contactos DEE no filtro'
              )}
            </div>
          </div>
        </div>

        <div
          style={{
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
                        {ac.source === 'rx_dee'
                          ? 'DEE 1090'
                          : ac.source === 'adsb_lol'
                            ? 'ADSB.lol'
                            : ac.source === 'adsb_fi'
                              ? 'ADSB.fi'
                              : 'OpenSky'}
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
    </div>
  );
}
