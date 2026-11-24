import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Modal,
  Image,
  TextInput,
  ActivityIndicator,
  SafeAreaView,
  StatusBar
} from 'react-native';
import MapView, { Marker, Circle } from 'react-native-maps';
import * as Location from 'expo-location';
import { AircraftTelemetry, AircraftEnrichedDetails } from '../shared/types';
import { STATION_COORDINATES, haversineDistanceKm, kmToNauticalMiles } from '../shared/radioMath';

// No emulador Android, 10.0.2.2 aponta para o localhost do computador
const API_URL = 'http://10.0.2.2:8000';

export default function App(): JSX.Element {
  const [aircraft, setAircraft] = useState<AircraftTelemetry[]>([]);
  const [userLocation, setUserLocation] = useState<Location.LocationObjectCoords | null>(null);
  const [selectedHex, setSelectedHex] = useState<string | null>(null);
  const [selectedDetails, setSelectedDetails] = useState<AircraftEnrichedDetails | null>(null);
  const [search, setSearch] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);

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

  // 2. Polling de telemetria a cada 3 segundos
  useEffect(() => {
    const fetchTraffic = async () => {
      try {
        const res = await fetch(`${API_URL}/api/live-traffic`);
        if (res.ok) {
          const data = await res.json();
          setAircraft(data.aircraft || []);
          setLoading(false);
        }
      } catch (err) {
        // Fallback para teste em modo isolado
        setLoading(false);
      }
    };

    fetchTraffic();
    const timer = setInterval(fetchTraffic, 3000);
    return () => clearInterval(timer);
  }, []);

  // 3. Consulta de detalhes enriquecidos ao selecionar aeronave
  const onSelectAircraft = async (hex: string) => {
    setSelectedHex(hex);
    try {
      const res = await fetch(`${API_URL}/api/aircraft/${hex}`);
      if (res.ok) {
        const details = await res.json();
        setSelectedDetails(details);
      }
    } catch (e) {
      // Ignora erro de rede em offline
    }
  };

  const selectedPlane = aircraft.find((a) => a.hex === selectedHex);

  // Distância relativa ao Observador (GPS do Telemóvel)
  let distToObserverNm: number | null = null;
  if (userLocation && selectedPlane && selectedPlane.lat && selectedPlane.lon) {
    const km = haversineDistanceKm(userLocation.latitude, userLocation.longitude, selectedPlane.lat, selectedPlane.lon);
    distToObserverNm = Math.round(kmToNauticalMiles(km) * 10) / 10;
  }

  const filtered = aircraft.filter((a) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (a.callsign && a.callsign.toLowerCase().includes(q)) || a.hex.toLowerCase().includes(q);
  });

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0b0f19" />

      {/* HEADER SUPERIOR */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>✈️ STAER Flight Radar</Text>
          <Text style={styles.headerSubtitle}>Antena DEE / ISEP (1090 MHz)</Text>
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{filtered.length} Aviões</Text>
        </View>
      </View>

      {/* CAMPO DE PESQUISA */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Pesquisar voo, hex, TAP..."
          placeholderTextColor="#94a3b8"
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {/* MAPA MUNDIAL NATIVO ANDROID (REACT NATIVE MAPS) */}
      <MapView
        style={styles.map}
        initialRegion={{
          latitude: STATION_COORDINATES.lat,
          longitude: STATION_COORDINATES.lon,
          latitudeDelta: 1.8,
          longitudeDelta: 1.8
        }}
        userInterfaceStyle="dark"
      >
        {/* Marcador da Antena do DEE / ISEP */}
        <Marker
          coordinate={{ latitude: STATION_COORDINATES.lat, longitude: STATION_COORDINATES.lon }}
          title="Antena SSR DEE / ISEP"
          description="Estação de Terra Modo S"
          pinColor="#38bdf8"
        />

        {/* Anéis de Alcance Rádio (25 NM, 50 NM) */}
        <Circle
          center={{ latitude: STATION_COORDINATES.lat, longitude: STATION_COORDINATES.lon }}
          radius={25 * 1852}
          strokeColor="rgba(2, 132, 199, 0.6)"
          fillColor="transparent"
          strokeWidth={1.5}
        />
        <Circle
          center={{ latitude: STATION_COORDINATES.lat, longitude: STATION_COORDINATES.lon }}
          radius={50 * 1852}
          strokeColor="rgba(2, 132, 199, 0.4)"
          fillColor="transparent"
          strokeWidth={1}
        />

        {/* Posição GPS do Observador (US05) */}
        {userLocation && (
          <Marker
            coordinate={{ latitude: userLocation.latitude, longitude: userLocation.longitude }}
            title="A Minha Posição (GPS)"
            pinColor="#22c55e"
          />
        )}

        {/* Marcadores de Aeronaves com Rotação */}
        {filtered.map((ac) => {
          if (!ac.lat || !ac.lon) return null;
          const altColor = (ac.altitude ?? 0) < 10000 ? '#22c55e' : (ac.altitude ?? 0) < 25000 ? '#06b6d4' : '#38bdf8';

          return (
            <Marker
              key={ac.hex}
              coordinate={{ latitude: ac.lat, longitude: ac.lon }}
              rotation={ac.track ?? 0}
              onPress={() => onSelectAircraft(ac.hex)}
            >
              <View style={[styles.planeIconContainer, { borderColor: altColor }]}>
                <Text style={styles.planeIconText}>✈</Text>
              </View>
            </Marker>
          );
        })}
      </MapView>

      {/* MODAL COM DETALHES DE VOO (ESTILO FLIGHTRADAR24) */}
      <Modal visible={!!selectedHex} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            {selectedDetails?.photo && (
              <Image source={{ uri: selectedDetails.photo.image_url }} style={styles.planePhoto} />
            )}

            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalCallsign}>{selectedPlane?.callsign || selectedHex?.toUpperCase()}</Text>
                <Text style={styles.modalModel}>
                  {selectedDetails?.metadata?.model || 'Aeronave'} · {selectedDetails?.metadata?.operator || ''}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedHex(null)} style={styles.closeBtn}>
                <Text style={styles.closeBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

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
                <Text style={styles.gridLabel}>Distância a Mim (GPS)</Text>
                <Text style={styles.gridVal}>{distToObserverNm ? `${distToObserverNm} NM` : 'N/D'}</Text>
              </View>
              <View style={styles.gridBox}>
                <Text style={styles.gridLabel}>Sinal RSSI</Text>
                <Text style={styles.gridVal}>{selectedPlane?.rssi ? `${selectedPlane.rssi} dBFS` : 'N/D'}</Text>
              </View>
              <View style={styles.gridBox}>
                <Text style={styles.gridLabel}>Squawk</Text>
                <Text style={styles.gridVal}>{selectedPlane?.squawk || 'N/D'}</Text>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0b0f19' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#0f172a',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(56, 189, 248, 0.2)'
  },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#38bdf8' },
  headerSubtitle: { fontSize: 12, color: '#94a3b8' },
  badge: { backgroundColor: '#0284c7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  searchContainer: { paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#0f172a' },
  searchInput: {
    backgroundColor: '#1e293b',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 14
  },
  map: { flex: 1 },
  planeIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center'
  },
  planeIconText: { fontSize: 18, color: '#fff' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalContent: {
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)'
  },
  planePhoto: { width: '100%', height: 160, borderRadius: 8, marginBottom: 12 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalCallsign: { fontSize: 22, fontWeight: 'bold', color: '#38bdf8' },
  modalModel: { fontSize: 13, color: '#94a3b8', marginTop: 2 },
  closeBtn: { padding: 8, backgroundColor: '#1e293b', borderRadius: 16 },
  closeBtnText: { color: '#fff', fontSize: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  gridBox: { width: '48%', backgroundColor: '#1e293b', padding: 10, borderRadius: 8, marginBottom: 10 },
  gridLabel: { fontSize: 11, color: '#94a3b8', textTransform: 'uppercase' },
  gridVal: { fontSize: 16, fontWeight: 'bold', color: '#38bdf8', marginTop: 4 }
});
