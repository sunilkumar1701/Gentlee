import { StyleSheet } from 'react-native';
import COLORS from '../constants/colors';

const globalStyles = StyleSheet.create({
  flex1: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  screenBackground: { flex: 1, backgroundColor: COLORS.bgBottom },
});

export default globalStyles;
