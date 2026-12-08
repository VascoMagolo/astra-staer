import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Modal,
  Image,
  TextInput,
  SafeAreaView,
  StatusBar,
  ScrollView
} from 'react-native';
import MapView, { Marker, Circle, Polyline } from 'react-native-maps';
import * as Location from 'expo-location';
import {
  AircraftTelemetry,
  AircraftEnrichedDetails,
  TrafficScope,
  WeatherLayerMode,
  WeatherGridResponse
} from '../shared/types';
import {
  STATION_COORDINATES,
  haversineDistanceKm,
  kmToNauticalMiles,
  buildGreatCircleArc
} from '../shared/radioMath';

// No emulador Android, 10.0.2.2 aponta para o localhost do computador.
// Para uso em produção na nuvem, aponte para o seu Cloudflare Worker (ex.: https://staer-edge-worker.<subdominio>.workers.dev)
const API_URL = 'http://10.0.2.2:8000';

export default function App(): JSX.Element {
  const [aircraft, setAircraft] = useState<AircraftTelemetry[]>([]);
  const [scope, setScope] = useState<TrafficScope>('global');
  const [weatherMode, setWeatherMode] = useState<WeatherLayerMode>('none');
  const [weatherGrid, setWeatherGrid] = useState<WeatherGridResponse | null>(null);
  const [userLocation, setUserLocation] = useState<Location.LocationObjectCoords | null>(null);
  const [region, setRegion] = useState({
    latitude: STATION_COORDINATES.lat,
    longitude: STATION_COORDINATES.lon,
    latitudeDelta: 3.5,
    longitudeDelta: 3.5
  });

  const [selectedHex, setSelectedHex] = useState<string | null>(null);
  const [selectedDetails, setSelectedDetails] = useState<AircraftEnrichedDetails | null>(null);
  const [search, setSearch] = useState<string>('');

  // 1. Obter GPS do telemóvel (US05)
  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({});
        setUserLocation(loc.coords);
      }
    })();
  }, []);

  // 2. Polling de telemetria (Global + Regional + DEE)
  useEffect(() => {
    const fetchTraffic = async () => {
      try {
        const url = `${API_URL}/api/live-traffic?scope=${scope}&lat=${region.latitude.toFixed(3)}&lon=${region.longitude.toFixed(3)}&dist=250`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          setAircraft(data.aircraft || []);
        }
      } catch {
        // Fallback silencioso offline
      }
    };

    fetchTraffic();
    const timer = setInterval(fetchTraffic, scope === 'global' ? 6000 : 3000);
    return () => clearInterval(timer);
  }, [scope, Math.round(region.latitude), Math.round(region.longitude)]);

  // 3. Meteorologia (Open-Meteo: Vento, Temperatura, Humidade)
  useEffect(() => {
    if (weatherMode === 'none') {
      setWeatherGrid(null);
      return;
    }
    const south = region.latitude - region.latitudeDelta / 2;
    const north = region.latitude + region.latitudeDelta / 2;
    const west = region.longitude - region.longitudeDelta / 2;
    const east = region.longitude + region.longitudeDelta / 2;

    fetch(`${API_URL}/api/weather-grid?south=${south}&north=${north}&west=${west}&east=${east}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setWeatherGrid(data);
      })
      .catch(() => {});
  }, [weatherMode, Math.round(region.latitude), Math.round(region.longitude)]);

  // 4. Consulta de detalhes enriquecidos (foto real, modelo específico e rota)
  const onSelectAircraft = async (ac: AircraftTelemetry) => {
    setSelectedHex(ac.hex);
    setSelectedDetails(null);
    try {
      const qs = ac.callsign ? `?callsign=${encodeURIComponent(ac.callsign)}` : '';
      const res = await fetch(`${API_URL}/api/aircraft/${ac.hex}${qs}`);
      if (res.ok) {
        const details = await res.json();
        setSelectedDetails(details);
      }
    } catch {
      // Ignora erro em offline
    }
  };

  const selectedPlane = aircraft.find((a) => a.hex === selectedHex);

  let distToObserverNm: number | null = null;
  if (userLocation && selectedPlane && selectedPlane.lat && selectedPlane.lon) {
    const km = haversineDistanceKm(userLocation.latitude, userLocation.longitude, selectedPlane.lat, selectedPlane.lon);
    distToObserverNm = Math.round(kmToNauticalMiles(km) * 10) / 10;
  }

  const filtered = aircraft.filter((a) => {
    if (!a || typeof a.lat !== 'number' || typeof a.lon !== 'number') return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (a.callsign && a.callsign.toLowerCase().includes(q)) ||
      a.hex.toLowerCase().includes(q) ||
      (a.model && a.model.toLowerCase().includes(q)) ||
      (a.type_code && a.type_code.toLowerCase().includes(q))
    );
  });

  // Limita marcadores dentro da região visível para fluidez em Android
  const visibleMarkers = filtered
    .filter(
      (a) =>
        a.lat! >= region.latitude - region.latitudeDelta &&
        a.lat! <= region.latitude + region.latitudeDelta &&
        a.lon! >= region.longitude - region.longitudeDelta &&
        a.lon! <= region.longitude + region.longitudeDelta
    )
    .slice(0, 120);

  // Arcos da rota selecionada
  const originWp = selectedDetails?.route?.origin;
  const destWp = selectedDetails?.route?.destination;
  const arcFlown =
    originWp && selectedPlane?.lat && selectedPlane?.lon
      ? buildGreatCircleArc(originWp.lat, originWp.lon, selectedPlane.lat, selectedPlane.lon, 28).map(
          ([latitude, longitude]) => ({ latitude, longitude })
        )
      : [];
  const arcRemain =
    destWp && selectedPlane?.lat && selectedPlane?.lon
      ? buildGreatCircleArc(selectedPlane.lat, selectedPlane.lon, destWp.lat, destWp.lon, 28).map(
          ([latitude, longitude]) => ({ latitude, longitude })
        )
      : [];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#090c15" />

      {/* HEADER SUPERIOR */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>STAER Flight Radar</Text>
          <Text style={styles.headerSubtitle}>Modo S 1090 MHz + Cobertura Global</Text>
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{filtered.length} Voos</Text>
        </View>
      </View>

      {/* PESQUISA + FILTROS DE COBERTURA E CLIMA */}
      <View style={styles.controlsBar}>
        <TextInput
          style={styles.searchInput}
          placeholder="Pesquisar voo, modelo, matrícula, hex..."
          placeholderTextColor="#6b7280"
          value={search}
          onChangeText={setSearch}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
          {(['global', 'region', 'dee'] as TrafficScope[]).map((s) => (
            <TouchableOpacity
              key={s}
              onPress={() => setScope(s)}
              style={[styles.chip, scope === s && styles.chipActive]}
            >
              <Text style={[styles.chipText, scope === s && styles.chipTextActive]}>
                {s === 'global' ? 'Mundo' : s === 'region' ? 'Regional' : 'DEE Porto'}
              </Text>
            </TouchableOpacity>
          ))}
          {(['none', 'wind', 'temperature', 'humidity'] as WeatherLayerMode[]).map((w) => (
            <TouchableOpacity
              key={w}
              onPress={() => setWeatherMode(w)}
              style={[styles.chip, weatherMode === w && styles.chipWeatherActive]}
            >
              <Text style={[styles.chipText, weatherMode === w && styles.chipTextActive]}>
                {w === 'none' ? 'Sem Clima' : w === 'wind' ? 'Vento' : w === 'temperature' ? 'Temp' : 'Humidade'}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* MAPA MUNDIAL NATIVO ANDROID */}
      <MapView
        style={styles.map}
        initialRegion={region}
        onRegionChangeComplete={(reg) => setRegion(reg)}
        userInterfaceStyle="dark"
      >
        <Marker
          coordinate={{ latitude: STATION_COORDINATES.lat, longitude: STATION_COORDINATES.lon }}
          title="Antena SSR DEE / ISEP"
          description="Estação de Terra Modo S"
          pinColor="#38bdf8"
        />

        <Circle
          center={{ latitude: STATION_COORDINATES.lat, longitude: STATION_COORDINATES.lon }}
          radius={25 * 1852}
          strokeColor="rgba(2, 132, 199, 0.55)"
          fillColor="transparent"
          strokeWidth={1.2}
        />
        <Circle
          center={{ latitude: STATION_COORDINATES.lat, longitude: STATION_COORDINATES.lon }}
          radius={50 * 1852}
          strokeColor="rgba(2, 132, 199, 0.35)"
          fillColor="transparent"
          strokeWidth={1}
        />

        {userLocation && (
          <Marker
            coordinate={{ latitude: userLocation.latitude, longitude: userLocation.longitude }}
            title="A Minha Posição (GPS)"
            pinColor="#22c55e"
          />
        )}

        {/* PONTOS METEOROLÓGICOS (VENTO, TEMPERATURA, HUMIDADE) */}
        {weatherMode !== 'none' &&
          weatherGrid?.points?.map((pt, idx) => (
            <Marker key={`wx-${idx}`} coordinate={{ latitude: pt.lat, longitude: pt.lon }}>
              <View style={styles.weatherBadge}>
                <Text style={styles.weatherBadgeText}>
                  {weatherMode === 'wind'
                    ? `${Math.round(pt.wind_speed_kmh)} km/h`
                    : weatherMode === 'temperature'
                    ? `${Math.round(pt.temp_c)}°C`
                    : `${Math.round(pt.humidity_pct)}%`}
                </Text>
              </View>
            </Marker>
          ))}

        {/* ROTA DA AERONAVE SELECIONADA */}
        {arcFlown.length >= 2 && (
          <Polyline coordinates={arcFlown} strokeColor="#38bdf8" strokeWidth={2.5} />
        )}
        {arcRemain.length >= 2 && (
          <Polyline coordinates={arcRemain} strokeColor="#f59e0b" strokeWidth={2.2} lineDashPattern={[6, 6]} />
        )}
        {originWp && (
          <Marker
            coordinate={{ latitude: originWp.lat, longitude: originWp.lon }}
            title={`Origem: ${originWp.iata || originWp.icao}`}
            pinColor="#38bdf8"
          />
        )}
        {destWp && (
          <Marker
            coordinate={{ latitude: destWp.lat, longitude: destWp.lon }}
            title={`Destino: ${destWp.iata || destWp.icao}`}
            pinColor="#f59e0b"
          />
        )}

        {/* MARCADORES DE AERONAVES */}
        {visibleMarkers.map((ac) => {
          const isSelected = ac.hex === selectedHex;
          const altColor = isSelected
            ? '#f59e0b'
            : (ac.altitude ?? 0) < 10000
            ? '#22c55e'
            : (ac.altitude ?? 0) < 25000
            ? '#06b6d4'
            : '#38bdf8';

          return (
            <Marker
              key={ac.hex}
              coordinate={{ latitude: ac.lat!, longitude: ac.lon! }}
              rotation={ac.track ?? 0}
              onPress={() => onSelectAircraft(ac)}
            >
              <View style={[styles.planeIconContainer, { borderColor: altColor }]}>
                <Text style={styles.planeIconText}>✈</Text>
              </View>
            </Marker>
          );
        })}
      </MapView>

      {/* MODAL DE DETALHES COM FOTO REAL, MODELO ESPECÍFICO E ROTA */}
      <Modal visible={!!selectedHex} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            {selectedDetails?.photo ? (
              <Image source={{ uri: selectedDetails.photo.image_url }} style={styles.planePhoto} />
            ) : (
              <View style={styles.noPhotoBox}>
                <Text style={styles.noPhotoText}>
                  {selectedDetails ? 'Sem fotografia pública para esta aeronave' : 'A obter fotografia real...'}
                </Text>
              </View>
            )}

            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalCallsign}>
                  {selectedPlane?.callsign || selectedHex?.toUpperCase()}
                  {selectedDetails?.metadata?.registration ? ` · ${selectedDetails.metadata.registration}` : ''}
                </Text>
                <Text style={styles.modalModel}>
                  {selectedDetails?.metadata?.manufacturer
                    ? `${selectedDetails.metadata.manufacturer} ${selectedDetails.metadata.model || ''}`
                    : selectedPlane?.model || selectedDetails?.metadata?.model || 'A identificar modelo...'}
                </Text>
                <Text style={styles.modalSub}>
                  {selectedDetails?.metadata?.operator || selectedPlane?.operator || 'Operador N/D'}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedHex(null)} style={styles.closeBtn}>
                <Text style={styles.closeBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            {originWp && destWp && (
              <View style={styles.routeCard}>
                <Text style={styles.routeCode}>{originWp.iata || originWp.icao}</Text>
                <Text style={styles.routeArrow}>─── ✈ ───</Text>
                <Text style={[styles.routeCode, { color: '#f59e0b' }]}>{destWp.iata || destWp.icao}</Text>
              </View>
            )}

            <View style={styles.grid}>
              <View style={styles.gridBox}>
                <Text style={styles.gridLabel}>Altitude</Text>
                <Text style={styles.gridVal}>
                  {selectedPlane?.altitude ? `${selectedPlane.altitude.toLocaleString()} ft` : 'N/D'}
                </Text>
              </View>
              <View style={styles.gridBox}>
                <Text style={styles.gridLabel}>Velocidade</Text>
                <Text style={styles.gridVal}>{selectedPlane?.speed ? `${selectedPlane.speed} kt` : 'N/D'}</Text>
              </View>
              <View style={styles.gridBox}>
                <Text style={styles.gridLabel}>Distância Antena</Text>
                <Text style={styles.gridVal}>{selectedPlane?.distance_nm ? `${selectedPlane.distance_nm} NM` : 'N/D'}</Text>
              </View>
              <View style={styles.gridBox}>
                <Text style={styles.gridLabel}>Distância GPS</Text>
                <Text style={styles.gridVal}>{distToObserverNm ? `${distToObserverNm} NM` : 'N/D'}</Text>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#090c15' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#0d111c',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)'
  },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#f4f4f6' },
  headerSubtitle: { fontSize: 11, color: '#9da3ae' },
  badge: { backgroundColor: 'rgba(56, 189, 248, 0.16)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgeText: { color: '#38bdf8', fontSize: 12, fontWeight: '700' },
  controlsBar: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#0d111c' },
  searchInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    color: '#f4f4f6',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    fontSize: 13
  },
  chipsRow: { marginTop: 8, flexDirection: 'row' },
  chip: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginRight: 6
  },
  chipActive: { backgroundColor: 'rgba(56, 189, 248, 0.22)' },
  chipWeatherActive: { backgroundColor: 'rgba(34, 197, 94, 0.22)' },
  chipText: { color: '#9da3ae', fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#f4f4f6' },
  map: { flex: 1 },
  weatherBadge: {
    backgroundColor: 'rgba(9, 12, 21, 0.82)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.4)'
  },
  weatherBadgeText: { color: '#f4f4f6', fontSize: 10, fontWeight: '700' },
  planeIconContainer: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(13, 17, 28, 0.88)',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  },
  planeIconText: { fontSize: 16, color: '#fff' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' },
  modalContent: {
    backgroundColor: '#0d111c',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)'
  },
  planePhoto: { width: '100%', height: 155, borderRadius: 10, marginBottom: 12 },
  noPhotoBox: {
    width: '100%',
    height: 90,
    borderRadius: 10,
    backgroundColor: '#090c15',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12
  },
  noPhotoText: { color: '#9da3ae', fontSize: 12 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  modalCallsign: { fontSize: 20, fontWeight: '700', color: '#f4f4f6' },
  modalModel: { fontSize: 13, fontWeight: '600', color: '#38bdf8', marginTop: 2 },
  modalSub: { fontSize: 12, color: '#9da3ae', marginTop: 2 },
  closeBtn: { padding: 8, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 16 },
  closeBtnText: { color: '#fff', fontSize: 14 },
  routeCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
    padding: 10,
    borderRadius: 10,
    marginBottom: 12
  },
  routeCode: { fontSize: 18, fontWeight: '700', color: '#38bdf8' },
  routeArrow: { color: '#6b7280', fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  gridBox: { width: '48%', backgroundColor: 'rgba(255,255,255,0.03)', padding: 10, borderRadius: 8, marginBottom: 8 },
  gridLabel: { fontSize: 11, color: '#9da3ae', textTransform: 'uppercase' },
  gridVal: { fontSize: 15, fontWeight: '700', color: '#f4f4f6', marginTop: 3 }
});
