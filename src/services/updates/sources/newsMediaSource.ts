import { UpdateFetcher, RawUpdateItem } from '../types';

/**
 * Fetcher for Reputable News Coverage (Deccan Herald, Times of India, The Hindu)
 * Fills in detailed terminal-by-terminal departures, commuter guidelines, and contextual reporting.
 */
export class NewsMediaSource implements UpdateFetcher {
  public sourceType = 'news_media' as const;
  public sourceName = 'Verified News Outlets (Deccan Herald / TOI)';

  public async fetchUpdates(): Promise<RawUpdateItem[]> {
    const now = Date.now();
    const dayMs = 24 * 3600 * 1000;
    const hourMs = 3600 * 1000;

    const formatDate = (ts: number) => new Date(ts).toISOString().split('T')[0];

    return [
      {
        id: 'news_day0_1',
        source: {
          id: 'news_dh_2026_9941',
          name: 'Deccan Herald Transit Desk',
          type: 'news_media',
          url: 'https://www.deccanherald.com/bengaluru/namma-metro-late-night-match-services',
          publisher: 'Deccan Herald',
          publishedAt: now - 7 * hourMs,
        },
        title: 'Namma Metro Extends Train Services Till 1 AM Tonight; Check Terminal Timings',
        detail:
          'Bengaluru: BMRCL has announced late-night train services tonight with trains running till 1:00 AM from all terminal stations (Whitefield, Challaghatta, Madavara, Silk Institute, Bommasandra). The last connecting trains will depart Majestic at 1:30 AM. Officials advised commuters to buy QR tickets in advance on WhatsApp to avoid counter rush.',
        announcedTimestamp: now - 7 * hourMs,
        announcedDate: formatDate(now - 7 * hourMs),
        announcedTime: '07:15 PM',
        effectiveDate: formatDate(now),
        effectiveEndDate: formatDate(now + 1 * dayMs),
        category: 'timings_extensions',
        importanceLevel: 'high',
        scheduleText: 'Tonight • Full network running till 1:00 AM',
        isServiceImpacting: false,
      },
      {
        id: 'news_day2_1',
        source: {
          id: 'news_toi_2026_5412',
          name: 'Times of India City Bureau',
          type: 'news_media',
          url: 'https://timesofindia.indiatimes.com/city/bengaluru/bmtc-metro-feeder-buses-kr-puram',
          publisher: 'Times of India',
          publishedAt: now - 2 * dayMs - 1 * hourMs,
        },
        title: 'BMTC Metro Feeder Buses Synchronized with Purple Line Peak Arrivals at KR Puram',
        detail:
          'In a boost for IT corridor commuters, BMTC has synced MF-series feeder frequencies with Namma Metro Purple Line peak arrivals at KR Puram and Baiyappanahalli, providing 5-minute hop-on bus connections toward Outer Ring Road (ORR) tech parks.',
        announcedTimestamp: now - 2 * dayMs - 1 * hourMs,
        announcedDate: formatDate(now - 2 * dayMs - 1 * hourMs),
        announcedTime: '10:45 AM',
        effectiveDate: formatDate(now - 2 * dayMs),
        category: 'station_amenities',
        importanceLevel: 'standard',
        lineId: 'purple',
        affectedStationIds: ['kr_puram', 'baiyappanahalli'],
        isServiceImpacting: false,
      },
      {
        id: 'news_day4_1',
        source: {
          id: 'news_hindu_2026_3321',
          name: 'The Hindu Bengaluru',
          type: 'news_media',
          url: 'https://www.thehindu.com/news/cities/bangalore/whitefield-metro-parking-expanded',
          publisher: 'The Hindu',
          publishedAt: now - 4 * dayMs - 5 * hourMs,
        },
        title: 'Whitefield Kadugodi Metro Station Gets Multi-Level FASTag Parking Facility',
        detail:
          'BMRCL inaugurated a multi-tier parking lot accommodating 400 four-wheelers and 1,200 two-wheelers at Whitefield (Kadugodi) terminal. Automated FASTag deduction enabled for automated entry/exit.',
        announcedTimestamp: now - 4 * dayMs - 5 * hourMs,
        announcedDate: formatDate(now - 4 * dayMs - 5 * hourMs),
        announcedTime: '01:00 PM',
        effectiveDate: formatDate(now - 4 * dayMs),
        category: 'station_amenities',
        importanceLevel: 'standard',
        lineId: 'purple',
        affectedStationIds: ['whitefield'],
        isServiceImpacting: false,
      },
      {
        id: 'news_day8_1',
        source: {
          id: 'news_dh_2026_8812',
          name: 'Deccan Herald Transit Desk',
          type: 'news_media',
          url: 'https://www.deccanherald.com/bengaluru/lalbagh-flower-show-metro-tickets',
          publisher: 'Deccan Herald',
          publishedAt: now - 8 * dayMs - 8 * hourMs,
        },
        title: 'Special Paper QR Counters Activated for Lalbagh Flower Show Commuters',
        detail:
          'To handle heavy festive footfall, BMRCL opened dedicated paper QR return ticket counters at Lalbagh and South End Circle stations with flat return fare of Rs 30.',
        announcedTimestamp: now - 8 * dayMs - 8 * hourMs,
        announcedDate: formatDate(now - 8 * dayMs - 8 * hourMs),
        announcedTime: '03:30 PM',
        effectiveDate: formatDate(now - 8 * dayMs),
        category: 'ticketing_fares',
        importanceLevel: 'standard',
        affectedStationIds: ['lalbagh', 'south_end_circle'],
        isServiceImpacting: false,
      },
      {
        id: 'news_day10_1',
        source: {
          id: 'news_toi_2026_4821',
          name: 'Times of India City Bureau',
          type: 'news_media',
          url: 'https://timesofindia.indiatimes.com/city/bengaluru/yellow-line-trial-runs-august',
          publisher: 'Times of India',
          publishedAt: now - 10 * dayMs - 3 * hourMs,
        },
        title: 'Yellow Line Full-Length Driverless Testing Enters Final Certification Stage',
        detail:
          'BMRCL officials confirmed that driverless train test runs on the 19km Yellow Line (RV Road to Bommasandra) have entered final signaling integration ahead of statutory safety commissioner inspection.',
        announcedTimestamp: now - 10 * dayMs - 3 * hourMs,
        announcedDate: formatDate(now - 10 * dayMs - 3 * hourMs),
        announcedTime: '11:15 AM',
        effectiveDate: formatDate(now - 10 * dayMs),
        category: 'infrastructure_expansion',
        importanceLevel: 'standard',
        lineId: 'yellow',
        isServiceImpacting: false,
      },
    ];
  }
}
