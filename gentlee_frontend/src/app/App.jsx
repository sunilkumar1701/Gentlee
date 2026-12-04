import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import RootNavigator from '../navigation/RootNavigator';
import {VictusConnectionProvider} from '../services/connection/VictusConnectionContext';

/**
 * App — root component. Mounts the navigation tree wrapped in SafeAreaProvider.
 */
function App() {
  return (
    <SafeAreaProvider>
      <VictusConnectionProvider>
        <RootNavigator />
      </VictusConnectionProvider>
    </SafeAreaProvider>
  );
}

export default App;
