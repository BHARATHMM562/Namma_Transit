import { RawUpdateItem, UPDATE_CATEGORIES } from './types';
import { UnifiedUpdate, UpdateSourceInfo } from '../../types';
import { resolveActiveServiceWindow } from './windowResolver';

/**
 * Normalizes text to extract core semantic keyword tokens for fuzzy matching
 */
function extractTokens(text: string): Set<string> {
  const stopwords = new Set([
    'the', 'at', 'in', 'to', 'for', 'on', 'a', 'an', 'is', 'of', 'and', 'with', 'from', 'across', 'all',
    'by', 'be', 'has', 'have', 'been', 'will', 'this', 'that', 'our', 'your', 'its', 'nmc', 'bmrcl', 'metro'
  ]);

  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !stopwords.has(w))
  );
}

/**
 * Computes Jaccard similarity between two token sets (0.0 to 1.0)
 */
function computeTokenSimilarity(setA: Set<string>, setB: Set<string>): number {
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersectionCount = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      intersectionCount++;
    }
  }
  const unionCount = setA.size + setB.size - intersectionCount;
  return unionCount === 0 ? 0 : intersectionCount / unionCount;
}

/**
 * Checks if two items refer to the same real-world transit announcement
 */
function areItemsDuplicate(a: RawUpdateItem, b: RawUpdateItem): boolean {
  // Check effective dates (must match or be within 24 hours)
  if (a.effectiveDate !== b.effectiveDate) {
    const tsDiff = Math.abs(a.announcedTimestamp - b.announcedTimestamp);
    if (tsDiff > 36 * 3600 * 1000) {
      return false;
    }
  }

  // If line IDs are specified and different, they are not duplicates
  if (a.lineId && b.lineId && a.lineId !== b.lineId) {
    return false;
  }

  const tokensA = extractTokens(`${a.title} ${a.detail}`);
  const tokensB = extractTokens(`${b.title} ${b.detail}`);
  const similarity = computeTokenSimilarity(tokensA, tokensB);

  // Title-specific similarity
  const titleTokensA = extractTokens(a.title);
  const titleTokensB = extractTokens(b.title);
  const titleSimilarity = computeTokenSimilarity(titleTokensA, titleTokensB);

  return similarity >= 0.35 || titleSimilarity >= 0.45;
}

/**
 * Deduplicates raw updates from multiple sources and merges them into unified canonical update items.
 */
export function deduplicateAndNormalizeUpdates(rawItems: RawUpdateItem[]): UnifiedUpdate[] {
  const groups: RawUpdateItem[][] = [];

  for (const item of rawItems) {
    let matchedGroup: RawUpdateItem[] | null = null;

    for (const group of groups) {
      if (areItemsDuplicate(group[0], item)) {
        matchedGroup = group;
        break;
      }
    }

    if (matchedGroup) {
      matchedGroup.push(item);
    } else {
      groups.push([item]);
    }
  }

  const unifiedList: UnifiedUpdate[] = groups.map((group) => {
    // Sort group items so most authoritative/detailed source is preferred for primary text
    const priorityOrder: Record<string, number> = {
      bmrcl_press: 1,
      news_media: 2,
      bmrcl_twitter: 3,
      gtfs_service_alerts: 4,
      app_detected: 5,
    };

    group.sort((a, b) => {
      const pA = priorityOrder[a.source.type] || 10;
      const pB = priorityOrder[b.source.type] || 10;
      if (pA !== pB) return pA - pB;
      return b.detail.length - a.detail.length;
    });

    const primary = group[0];

    // Collect all unique sources
    const sourcesMap = new Map<string, UpdateSourceInfo>();
    for (const item of group) {
      if (!sourcesMap.has(item.source.name)) {
        sourcesMap.set(item.source.name, item.source);
      }
    }
    const sources = Array.from(sourcesMap.values());

    // Merge affected station IDs
    const affectedStationsSet = new Set<string>();
    for (const item of group) {
      if (item.affectedStationIds) {
        item.affectedStationIds.forEach((stn) => affectedStationsSet.add(stn));
      }
    }

    // Earliest announced timestamp among contributing reports
    const earliestTimestamp = Math.min(...group.map((g) => g.announcedTimestamp));

    // Determine category metadata
    const categoryMeta =
      UPDATE_CATEGORIES.find((c) => c.id === primary.category) || UPDATE_CATEGORIES[1];

    const effectiveStartDate = new Date(`${primary.effectiveDate}T00:00:00`);
    const effectiveEndDate = primary.effectiveEndDate
      ? new Date(`${primary.effectiveEndDate}T23:59:59`)
      : new Date(`${primary.effectiveDate}T23:59:59`);

    const isServiceImpacting = group.some((g) => g.isServiceImpacting === true);
    const serviceImpact = group.find((g) => g.serviceImpact && g.serviceImpact !== 'none')
      ?.serviceImpact || 'none';

    // Resolve active service window with midnight rollover
    const anchorDate = primary.effectiveDate || primary.announcedDate;
    const resolvedWindow = resolveActiveServiceWindow(
      `${primary.title} ${primary.detail} ${primary.scheduleText || ''}`,
      anchorDate,
      primary.category
    );

    return {
      id: `unified_${primary.id}`,
      title: primary.title,
      fullDetail: primary.detail,
      sources,
      announcedDate: primary.announcedDate,
      announcedTime: primary.announcedTime,
      announcedTimestamp: earliestTimestamp,
      effectiveDate: resolvedWindow.isExtendedService ? resolvedWindow.serviceDay : primary.effectiveDate,
      effectiveEndDate: resolvedWindow.isExtendedService ? resolvedWindow.endDay : primary.effectiveEndDate,
      effectiveStartEpoch: effectiveStartDate.getTime(),
      effectiveEndEpoch: effectiveEndDate.getTime(),
      activeWindowStart: resolvedWindow.activeWindowStart,
      activeWindowEnd: resolvedWindow.activeWindowEnd,
      isExtendedService: resolvedWindow.isExtendedService,
      category: primary.category,
      categoryLabel: categoryMeta.label,
      importanceLevel: primary.importanceLevel,
      lineId: primary.lineId,
      affectedStationIds:
        affectedStationsSet.size > 0 ? Array.from(affectedStationsSet) : undefined,
      scheduleText: primary.scheduleText || group.find((g) => g.scheduleText)?.scheduleText,
      headwayText: primary.headwayText || group.find((g) => g.headwayText)?.headwayText,
      isServiceImpacting,
      serviceImpact,
    };
  });

  // Default sorting: Newest to Oldest by announcedTimestamp
  unifiedList.sort((a, b) => b.announcedTimestamp - a.announcedTimestamp);

  return unifiedList;
}
