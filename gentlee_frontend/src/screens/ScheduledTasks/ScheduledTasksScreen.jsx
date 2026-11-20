import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Switch,
  StyleSheet,
} from 'react-native';
import Icon from '../../components/common/Icon';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';
import TYPOGRAPHY from '../../constants/typography';
import { sampleScheduledTasks } from '../../data/companionData';

/**
 * Scheduled Tasks Screen for Gentlee.
 * Replicates Runable Companion's Scheduled Tasks visual styling with
 * gentle sky-blue accents and calm status switches.
 */
export default function ScheduledTasksScreen({ onBack }) {
  const [tasks, setTasks] = useState(sampleScheduledTasks);

  const toggleTask = id => {
    setTasks(prev =>
      prev.map(t => (t.id === id ? { ...t, active: !t.active } : t))
    );
  };

  return (
    <View style={styles.container}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          activeOpacity={0.7}
          style={styles.circleBtn}
          onPress={onBack}
          accessibilityLabel="Go back"
        >
          <Icon name="chevron-left" size={18} color={COLORS.textPrimary} />
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.secondaryBtn}
          onPress={() => {}}
        >
          <Icon name="plus" size={13} color={COLORS.textPrimary} strokeWidth={2.4} />
          <Text style={styles.secondaryBtnText}>New Task</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Text */}
        <View style={styles.headerTextWrap}>
          <Text style={styles.title}>Scheduled tasks</Text>
          <Text style={styles.subtitle}>
            Mindful background reminders and reflections that run on your gentle cadence.
          </Text>
        </View>

        {/* Tasks List */}
        <View style={styles.tasksList}>
          {tasks.map(task => (
            <View key={task.id} style={styles.taskCard}>
              <View style={styles.cardTop}>
                <View style={styles.iconWrap}>
                  <Icon name="clock" size={16} color={COLORS.primary} />
                </View>

                <View style={styles.taskInfo}>
                  <View style={styles.titleRow}>
                    <Text style={styles.taskTitle}>{task.title}</Text>
                    <Text style={styles.taskCadence}>{task.cadence}</Text>
                  </View>
                  <Text style={styles.taskDesc}>{task.description}</Text>
                </View>

                <Switch
                  value={task.active}
                  onValueChange={() => toggleTask(task.id)}
                  trackColor={{ false: COLORS.borderLight, true: COLORS.primaryLight }}
                  thumbColor={task.active ? COLORS.primary : COLORS.disabled}
                />
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.panelBg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...LAYOUT.cardElevation,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: LAYOUT.radiusMd,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  headerTextWrap: {
    marginBottom: 20,
  },
  title: {
    fontSize: TYPOGRAPHY.h1Size,
    fontWeight: TYPOGRAPHY.h1Weight,
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  tasksList: {
    gap: 12,
  },
  taskCard: {
    backgroundColor: COLORS.surface,
    borderRadius: LAYOUT.radiusLg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    ...LAYOUT.cardElevation,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  taskInfo: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    gap: 2,
  },
  taskTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  taskCadence: {
    fontSize: 11,
    color: COLORS.primary,
    fontWeight: '500',
  },
  taskDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
});

