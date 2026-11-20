/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './App';
import AssistantOverlayApp from './src/components/voice/AssistantOverlayApp';
import { name as appName } from './app.json';

// 1. Normal full companion app (MainActivity)
AppRegistry.registerComponent(appName, () => App);

// 2. Dedicated transparent assistant surface (GentleeAssistantOverlayActivity)
AppRegistry.registerComponent('GentleeAssistantOverlay', () => AssistantOverlayApp);
