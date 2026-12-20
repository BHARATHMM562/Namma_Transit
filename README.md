# Namma Transit - Bangalore Metro Live Tracker & Android App

A real-time transit tracker, ETA prediction system, multi-line route planner, and live network status hub for Bangalore's Namma Metro.

Built with **React 19**, **Vite**, **TypeScript**, **Tailwind CSS**, and **Capacitor Android Native Bridge**.

---

## 🚀 Running the Web App Locally

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Start Dev Server**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000/` in your browser.

3. **Production Web Build**:
   ```bash
   npm run build
   ```

---

## 📱 Native Android App

The project is configured as a native Android app using **Capacitor** with native GPS Geolocation, Android hardware back-button navigation, dark status bar styling, splash screen, and offline asset bundling.

### Android Package Information
- **Package Name**: `com.nammatransit.metrotracker`
- **App Name**: `Namma Transit`
- **Native Project Folder**: `./android/`

### How to Build & Run on Android

1. **Build web bundle and sync native assets to Android**:
   ```bash
   npm run cap:sync
   ```

2. **Open in Android Studio**:
   ```bash
   npm run android:open
   ```
   *In Android Studio, click **Run** (Green Play button) to launch the app on your Android device or emulator.*

3. **Build APK via Gradle**:
   ```bash
   cd android
   ./gradlew assembleDebug
   ```
   The debug APK will be generated at:
   `android/app/build/outputs/apk/debug/app-debug.apk`

---

## ✨ Features

- 🗺️ **Live Bangalore Metro Map**: Interactive MapLibre GL vector map with real-time train positions across all operational corridors (Purple, Green, Yellow) and upcoming lines.
- ⚡ **Hybrid GTFS Engine**: Merges Static GTFS schedules with Realtime (GTFS-RT) delay updates and platform assignments.
- 📍 **Hardware-Level GPS Geolocation**: Fast native Android GPS tracking with nearest station calculation.
- 🛰️ **On-Board Crowdsourced Radar**: Exact GPS location pulse when active riders broadcast position.
- 🧭 **Multi-Modal Route Planner**: Intelligent pathfinding with transfer instructions, walking times, and fare calculation.
- 🎨 **Theme Engine & Display Toggles**: System Default (auto device dark/light detection), Dark Mode, and Light Mode with granular UI toggles.
- ⭐ **Frequent Stations**: Save and manage quick-access station chips.

Version control configured through Android Studio.