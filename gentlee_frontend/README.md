# Gentlee Frontend

React Native CLI mobile application for Gentlee — an Android-first emotional wellness companion.

## Stack

- **Framework**: React Native Community CLI (bare React Native)
- **Language**: JavaScript + JSX (no TypeScript, no Expo)
- **Animation**: react-native-reanimated v3
- **SVG**: react-native-svg
- **Target**: Android — physical device via USB

## Folder Structure

```
gentlee_frontend/
├── android/                     # Android native project
├── assets/
│   ├── fonts/                   # Custom fonts (.ttf / .otf)
│   ├── images/                  # Raster images
│   └── icons/                   # Icon assets
├── src/
│   ├── app/
│   │   └── App.jsx              # Root component
│   ├── navigation/
│   │   └── RootNavigator.jsx    # State-based navigator (phase 1)
│   ├── screens/
│   │   ├── Splash/
│   │   │   └── SplashScreen.jsx # Splash + welcome animation
│   │   ├── Welcome/
│   │   │   └── WelcomeScreen.jsx
│   │   └── Auth/
│   │       ├── LoginScreen.jsx  # Placeholder — design reference needed
│   │       └── SignUpScreen.jsx # Placeholder — design reference needed
│   ├── components/
│   │   ├── common/
│   │   │   ├── AppText.jsx
│   │   │   ├── PrimaryButton.jsx
│   │   │   ├── Checkbox.jsx
│   │   │   └── ScreenContainer.jsx
│   │   └── illustrations/
│   │       └── CloudMascot.jsx  # SVG cloud mascot
│   ├── features/
│   │   └── onboarding/
│   │       ├── onboardingConstants.js
│   │       └── onboardingUtils.js
│   ├── constants/
│   │   ├── colors.js
│   │   ├── spacing.js
│   │   ├── typography.js
│   │   ├── layout.js
│   │   ├── animation.js
│   │   ├── app.js
│   │   └── index.js
│   ├── theme/
│   │   └── index.js
│   └── styles/
│       └── global.js
├── App.js                       # Thin entry-point wrapper
├── index.js                     # RN entry (registers App)
├── babel.config.js              # Reanimated plugin configured here
└── metro.config.js
```

## Prerequisites

| Tool | Required version |
|---|---|
| Node.js | 18 LTS or 20 LTS (v24 also works) |
| npm | 9+ |
| JDK | 17 recommended (JDK 25 installed — monitor for Gradle compatibility) |
| Android Studio | Latest stable |
| Android SDK | API 34+ |
| Android Platform Tools (`adb`) | In PATH |
| USB cable | Data-capable |

## Install

```powershell
cd "C:\Users\USER\OneDrive\Desktop\Gentlee\gentlee_frontend"
npm install
```

## Run on Physical Android Device

### 1. Phone setup
1. Settings → About phone → tap **Build number** 7 times → Developer Options unlocked.
2. Developer Options → enable **USB debugging**.
3. Connect phone with a data USB cable.
4. Unlock phone and accept "Allow USB debugging" prompt.

### 2. Verify device
```powershell
adb devices
# Expected: <serial>   device
```

### 3. Start Metro (Terminal 1)
```powershell
cd "C:\Users\USER\OneDrive\Desktop\Gentlee\gentlee_frontend"
npm start
```

### 4. Build and install (Terminal 2)
```powershell
cd "C:\Users\USER\OneDrive\Desktop\Gentlee\gentlee_frontend"
npm run android
```

### 5. If Metro cannot connect
```powershell
adb reverse tcp:8081 tcp:8081
```

## Troubleshooting

| Symptom | Fix |
|---|---|
| `adb: command not found` | Add Android Platform Tools to PATH, or install Android Studio |
| `unauthorized` | Unlock phone, accept USB debugging dialog |
| Device not listed | Check cable (data mode), USB debugging, Windows OEM driver |
| `offline` | `adb kill-server` then `adb start-server` |
| Metro not connecting | `adb reverse tcp:8081 tcp:8081` |
| Gradle build failure | Check JDK version, Android SDK path in `local.properties` |

## Android SDK Setup (Required Before Running)

Android SDK is not currently found in the environment. Install via:
1. Download and install **Android Studio**: https://developer.android.com/studio
2. Open Android Studio → SDK Manager → install **Android SDK 34+** and **Build Tools**.
3. Add to `android/local.properties`:
   ```
   sdk.dir=C\:\\Users\\USER\\AppData\\Local\\Android\\Sdk
   ```
4. Add to Windows PATH:
   ```
   C:\Users\USER\AppData\Local\Android\Sdk\platform-tools
   ```

## JDK Note

JDK 25 is installed. React Native's Gradle build is tested with JDK 17. If you encounter Gradle compatibility errors, install JDK 17 (Eclipse Temurin recommended) and set `JAVA_HOME` to point to it.

## Current Scope

✅ Implemented:
- Splash animation (cloud zoom, spin, glide, idle sway)
- Welcome screen (title, tagline, T&C + privacy checkboxes, Continue button)
- Reusable components: AppText, PrimaryButton, Checkbox, ScreenContainer, CloudMascot
- Constants: colors, spacing, typography, layout, animation, app text
- State-based navigation (Splash → Login placeholder)

🚧 Not implemented yet (requires design reference or later phase):
- Real login/signup UI
- Backend authentication
- Onboarding flow beyond splash/welcome
- Fonts (font files not yet provided)
- Local LLM / speech recognition
- Android assistant / VoiceInteractionService
- Power-button gesture
- App launching (e.g., "Open WhatsApp")

## Validation Commands

```powershell
# Check no Expo dependencies
npm ls | Select-String "expo"   # Should return nothing

# Confirm JS/JSX only (no .ts/.tsx in src/)
Get-ChildItem src -Recurse -Include "*.ts","*.tsx" | Select-Object Name

# Run lint (if configured)
npm run lint

# Android debug build
npm run android
```
