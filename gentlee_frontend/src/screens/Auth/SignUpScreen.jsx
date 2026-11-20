import React from 'react';
import { StyleSheet } from 'react-native';
import ScreenContainer from '../../components/common/ScreenContainer';
import AppText from '../../components/common/AppText';

/**
 * SignUpScreen — placeholder. Full design reference required before implementation.
 */
function SignUpScreen() {
  return (
    <ScreenContainer>
      <AppText variant="title" style={styles.title}>
        Sign Up
      </AppText>
      <AppText variant="subtitle" style={styles.subtitle}>
        Design reference needed.
      </AppText>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  title: {
    textAlign: 'center',
    marginTop: 100,
  },
  subtitle: {
    textAlign: 'center',
    marginTop: 12,
  },
});

export default SignUpScreen;
