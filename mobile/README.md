# STAER Flight Radar — Aplicação Móvel Android (APK)
## React Native & TypeScript (Expo / Native CLI)

Esta aplicação móvel implementa o cliente Android exigido pela **Fase 3 do enunciado de STAER** e o requisito **F-08** ("Disponibilizar uma app Android com mapa, filtros e detalhe — APK instalável").

---

## 1. Funcionalidades da App Móvel
- **Mapa Mundial Interativo:** Baseado em `react-native-maps` com suporte a tema noturno de controlo aéreo.
- **GPS do Telemóvel (US05):** Usa o sensor de localização real do smartphone Android (`expo-location`) para calcular dinamicamente a distância oblíqua e azimute de cada avião face ao utilizador.
- **Anéis de Alcance Náutico:** Desenhados a 25 NM e 50 NM em torno da antena do DEE/ISEP.
- **Ícones Dinâmicos:** Aviões rodados pelo rumo (`track`) com cores proporcionais à altitude barométrica.
- **Painel Lateral de Detalhes:** Apresenta modelo, operador, altitude, velocidade, squawk, sinal RSSI e fotografia da aeronave.

---

## 2. Como Executar em Desenvolvimento (Emulador ou Dispositivo Real)

```bash
cd mobile

# 1. Instalar dependências (Node 25 / npm 11)
npm install

# 2. Iniciar o Metro Bundler
npx expo start

# Para abrir diretamente no emulador Android:
npm run android
```

*Nota para Emulador Android:* O emulador utiliza o endereço `10.0.2.2:8000` para aceder ao servidor Python FastAPI a correr no computador anfitrião (`localhost:8000`).

---

## 3. Como Gerar o Ficheiro APK Instalável para Android

Pode gerar o ficheiro `.apk` instalável de duas formas:

### Opção A: Geração de APK Local (Android Studio / Gradle)
```bash
cd mobile
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```
O ficheiro APK será gerado em:
`mobile/android/app/build/outputs/apk/release/app-release.apk`

### Opção B: Geração de APK através do EAS Build (Nuvem / Sem necessidade de Android SDK local)
```bash
cd mobile
npm install -g eas-cli
eas login
eas build -p android --profile preview
```
No final do processo, o comando fornece um link direto e um código QR para transferir e instalar o ficheiro `.apk` em qualquer dispositivo móvel Android.
