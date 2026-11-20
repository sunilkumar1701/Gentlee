import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import Icon from '../../components/common/Icon';
import COLORS from '../../constants/colors';
import LAYOUT from '../../constants/layout';
import TYPOGRAPHY from '../../constants/typography';
import { sampleArtifacts } from '../../data/companionData';

/**
 * Artifacts Screen for Gentlee.
 * Replicates Runable Companion's Artifacts subpage visual layout:
 * - Top bar with circular back button and '+ Create' pill
 * - Title and subtitle header
 * - Search bar and filter chips
 * - Artifact cards list with category badges
 */
export default function ArtifactsScreen({ onBack }) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const categories = ['All', 'Documents', 'Designs', 'Code'];

  const filtered = useMemo(() => {
    return sampleArtifacts.filter(art => {
      const matchCat = selectedCategory === 'All' || art.category === selectedCategory;
      const matchSearch =
        !search.trim() ||
        art.title.toLowerCase().includes(search.toLowerCase()) ||
        art.snippet.toLowerCase().includes(search.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [search, selectedCategory]);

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
          style={styles.primaryPill}
          onPress={() => {}}
        >
          <Icon name="plus" size={14} color={COLORS.white} strokeWidth={2.4} />
          <Text style={styles.primaryPillText}>Create</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Text */}
        <View style={styles.headerTextWrap}>
          <Text style={styles.title}>Artifacts</Text>
          <Text style={styles.subtitle}>
            All mindful summaries, plans, and templates generated across your sessions.
          </Text>
        </View>

        {/* Search Bar */}
        <View style={styles.searchWrap}>
          <Icon name="search" size={16} color={COLORS.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search artifacts..."
            placeholderTextColor={COLORS.textMuted}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Icon name="close" size={14} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipsScroll}
          contentContainerStyle={styles.chipsContainer}
        >
          {categories.map(cat => {
            const active = selectedCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                activeOpacity={0.7}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setSelectedCategory(cat)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {cat}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Artifacts Cards */}
        <View style={styles.cardsList}>
          {filtered.length > 0 ? (
            filtered.map(art => (
              <View key={art.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.cardTitleWrap}>
                    <Text style={styles.cardTitle}>{art.title}</Text>
                    <Text style={styles.cardDate}>{art.date}</Text>
                  </View>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{art.type}</Text>
                  </View>
                </View>
                <Text style={styles.cardSnippet}>{art.snippet}</Text>
              </View>
            ))
          ) : (
            <View style={styles.emptyState}>
              <Icon name="box" size={32} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>No artifacts found</Text>
              <Text style={styles.emptyDesc}>
                Try adjusting your search query or filter category.
              </Text>
            </View>
          )}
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
  primaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: LAYOUT.radiusFull,
    backgroundColor: COLORS.accentDark,
  },
  primaryPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.white,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  headerTextWrap: {
    marginBottom: 16,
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
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: LAYOUT.radiusMd,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    height: 40,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textPrimary,
    paddingVertical: 0,
  },
  chipsScroll: {
    marginBottom: 14,
  },
  chipsContainer: {
    gap: 8,
  },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: LAYOUT.radiusFull,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: {
    backgroundColor: COLORS.surfaceActive,
    borderColor: COLORS.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  chipTextActive: {
    color: COLORS.primary,
    fontWeight: '600',
  },
  cardsList: {
    gap: 12,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: LAYOUT.radiusLg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    ...LAYOUT.cardElevation,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  cardTitleWrap: {
    flex: 1,
    marginRight: 8,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: 2,
  },
  cardDate: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  badge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: COLORS.surfaceSoft,
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.primary,
  },
  cardSnippet: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  emptyDesc: {
    fontSize: 12.5,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
});

