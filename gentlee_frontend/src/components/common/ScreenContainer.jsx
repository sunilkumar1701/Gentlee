import React from 'react';
import { View, StyleSheet, StatusBar } from 'react-native';
import COLORS from '../../constants/colors';

/**
 * ScreenContainer — full-screen wrapper with consistent background.
 * Props:
 *   children: React.ReactNode
 *   style: additional style override
 */
function ScreenContainer({ children, style }) {
  return (
    <View style={[styles.container, style]}>
      <StatusBar barStyle="dark-content" />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bgBottom,
  },
});

export default ScreenContainer;
