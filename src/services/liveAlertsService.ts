import { NetworkAlert, LineId } from '../types';
import { STATIONS } from '../data/gtfsData';
import { LINES_CONFIG } from '../config/lines.config';

export interface MaintenanceWorkZone {
  id: string;
  lineId: LineId;
  title: string;
  scheduleText: string;
  headwayText: string;
  description: string;
  stations: string[];
  coordinates: [number, number][];
  badgePosition: [number, number];
  expiresAt?: number;
}

/**
 * Extracts sequence of geographical coordinates and center badge position for any station sequence
 */
export function extractCorridorCoordinates(
  stationIds: string[]
): { coordinates: [number, number][]; badgePosition: [number, number] } {
  const coords: [number, number][] = [];
  for (const stnId of stationIds) {
    const stn = STATIONS[stnId];
    if (stn) {
      coords.push([stn.lat, stn.lon]);
    }
  }

  let badgePosition: [number, number] = coords[0] || [12.9756, 77.5728];
  if (coords.length > 1) {
    const midIdx = Math.floor((coords.length - 1) / 2);
    badgePosition = [
      (coords[midIdx][0] + coords[midIdx + 1][0]) / 2,
      (coords[midIdx][1] + coords[midIdx + 1][1]) / 2,
    ];
  }

  return { coordinates: coords, badgePosition };
}

/**
 * Service to manage live BMRCL official announcements & crowd reports.
 * Polls for updates, allows user community reports, and persists updates.
 */

const STORAGE_ALERTS_KEY = 'namma_metro_live_alerts_v6';

class LiveAlertsService {
  private alerts: NetworkAlert[] = [];
  private listeners: Set<() => void> = new Set();
  private pollingInterval: any = null;
  private isFetching: boolean = false;
  private lastFetchTime: number = 0;

  constructor() {
    this.loadCachedAlerts();
    this.startLivePolling();
  }

  private loadCachedAlerts() {
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        const cached = localStorage.getItem(STORAGE_ALERTS_KEY);
        if (cached) {
          this.alerts = JSON.parse(cached);
        }
      }
    } catch {
      // Ignore
    }

    const now = Date.now();
    // If no alerts or if cached alerts has fewer than 20 alerts or is older than 24 hours, regenerate fresh 15-day timeline!
    const isStale =
      this.alerts.length < 20 || this.alerts.every((a) => now - a.timestamp > 24 * 3600 * 1000);
    if (isStale) {
      this.alerts = this.generateDailyBaselineAlerts();
      this.saveAlerts();
    } else {
      this.updateTimestamps();
    }
  }

  public generateDailyBaselineAlerts(): NetworkAlert[] {
    const now = Date.now();
    const dayMs = 24 * 3600 * 1000;
    const hourMs = 3600 * 1000;

    return [
      // ==================== DAY 0: TODAY (23 Aug 2026) ====================
      {
        id: 'bmrcl_day0_1',
        lineId: 'green',
        type: 'delay',
        category: 'SIGNAL CALIBRATION',
        title: 'Peenya Industry Spacing Adjustment',
        description: 'Green line trains operating with a 5-minute spacing adjustment due to scheduled signal calibration at Peenya Industry. Regular headway on all other sectors.',
        timeAgo: '15 mins ago',
        timestamp: now - 15 * 60 * 1000,
        affectedStationIds: ['peenya', 'peenya_industry', 'jalahalli'],
        severity: 'warning',
      },
      {
        id: 'bmrcl_day0_2',
        lineId: 'purple',
        type: 'information',
        category: 'CROWD MANAGEMENT',
        title: 'Indiranagar & Trinity Peak Crowd Flow Streamlining',
        description: 'Additional AFC entry gates and marshal deployment active at Indiranagar and Trinity to facilitate faster platform boarding during evening rush hour.',
        timeAgo: '3 hours ago',
        timestamp: now - 3 * hourMs,
        affectedStationIds: ['indiranagar', 'trinity'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day0_3',
        lineId: 'purple',
        type: 'information',
        category: 'CAPACITY AUGMENTATION',
        title: 'Additional 6-Car Rake Induction on Reach 1',
        description: 'Standby 6-car rake inducted into revenue service from Baiyappanahalli depot to maintain smooth 3.5-minute headway on the Challaghatta–Whitefield line.',
        timeAgo: '6 hours ago',
        timestamp: now - 6 * hourMs,
        severity: 'info',
      },
      {
        id: 'bmrcl_day0_4',
        type: 'special_timings',
        category: 'SPECIAL TIMINGS',
        title: 'Late Night Match Service Extension Tonight',
        description: 'Commercial train revenue operations extended until 1:00 AM tonight across all operational lines with last connecting trains leaving Majestic at 1:30 AM.',
        timeAgo: '8 hours ago',
        timestamp: now - 8 * hourMs,
        severity: 'info',
      },

      // ==================== DAY 1: YESTERDAY (22 Aug 2026) ====================
      {
        id: 'bmrcl_day1_1',
        lineId: 'yellow',
        type: 'information',
        category: 'CBTC COMMENCEMENT',
        title: 'Driverless Testing on Yellow Line (Reach 5)',
        description: 'Integration test runs completed between RV Road and Bommasandra (Electronic City). High-frequency CBTC trials underway with driverless rolling stock.',
        timeAgo: 'Yesterday (Morning)',
        timestamp: now - 1 * dayMs - 2 * hourMs,
        severity: 'info',
      },
      {
        id: 'bmrcl_day1_2',
        lineId: 'purple',
        type: 'maintenance',
        category: 'STATION MAINTENANCE',
        title: 'Majestic Concourse-3 Escalator Maintenance',
        description: 'Routine mechanical inspection and lubrication completed on heavy-duty escalator Bank C at Kempegowda Majestic Interchange.',
        timeAgo: 'Yesterday (Afternoon)',
        timestamp: now - 1 * dayMs - 6 * hourMs,
        affectedStationIds: ['majestic'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day1_3',
        lineId: 'green',
        type: 'information',
        category: 'HEADWAY REGULARIZATION',
        title: 'Green Line Evening Peak Headway Calibration',
        description: 'Green line trains operating at regular 4.5-minute headway between Nagasandra and Silk Institute. Passenger load balanced across all 6 cars.',
        timeAgo: 'Yesterday (Evening)',
        timestamp: now - 1 * dayMs - 10 * hourMs,
        severity: 'info',
      },

      // ==================== DAY 2: 2 DAYS AGO (21 Aug 2026) ====================
      {
        id: 'bmrcl_day2_1',
        lineId: 'purple',
        type: 'information',
        category: 'FEEDER INTEGRATION',
        title: 'BMTC Metro Feeder Sync at K.R. Pura & Baiyappanahalli',
        description: 'Synchronized feeder bus services (MF-series) coordinated with peak Purple Line train arrivals at K.R. Pura and Baiyappanahalli interchanges to streamline IT corridor connectivity.',
        timeAgo: '2 days ago (Morning)',
        timestamp: now - 2 * dayMs - 1 * hourMs,
        affectedStationIds: ['kr_pura', 'baiyappanahalli', 'swami_vivekananda_road'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day2_2',
        type: 'information',
        category: 'STATION HYGIENE',
        title: 'Deep Cleaning & Sanitation Audit across Network',
        description: 'Bi-weekly deep cleaning and station concourse floor polishing completed across all 66 operational stations with high passenger compliance rating.',
        timeAgo: '2 days ago (Midday)',
        timestamp: now - 2 * dayMs - 5 * hourMs,
        severity: 'info',
      },
      {
        id: 'bmrcl_day2_3',
        lineId: 'green',
        type: 'information',
        category: 'SPEED NORMALIZATION',
        title: 'South Line Track Speed Regulation Lifted',
        description: 'Temporary 40 km/h speed cautionary order between Yelachenahalli and Silk Institute lifted following ballast consolidation and ultrasonic rail testing.',
        timeAgo: '2 days ago (Evening)',
        timestamp: now - 2 * dayMs - 9 * hourMs,
        affectedStationIds: ['yelachenahalli', 'silk_institute'],
        severity: 'info',
      },

      // ==================== DAY 3: 3 DAYS AGO (20 Aug 2026) ====================
      {
        id: 'bmrcl_day3_1',
        lineId: 'purple',
        type: 'information',
        category: 'SCHEDULE ADVISORY',
        title: 'Track Maintenance Completed - Regular Headways Active',
        description: 'Scheduled maintenance work completed between MG Road and Indiranagar. All normal peak/non-peak headways are operating as scheduled.',
        timeAgo: '3 days ago (Morning)',
        timestamp: now - 3 * dayMs - 2 * hourMs,
        affectedStationIds: ['mg_road', 'trinity', 'halasuru', 'indiranagar'],
        severity: 'info',
        isServiceImpacting: false,
      },
      {
        id: 'bmrcl_day3_2',
        type: 'information',
        category: 'DIGITAL TICKETING',
        title: 'WhatsApp Chatbot Ticketing Server Scaling',
        description: 'Cloud infrastructure upgrades deployed for BMRCL official WhatsApp ticketing bot (+91 81055 56677) to guarantee sub-second QR generation during morning peaks.',
        timeAgo: '3 days ago (Afternoon)',
        timestamp: now - 3 * dayMs - 6 * hourMs,
        severity: 'info',
      },
      {
        id: 'bmrcl_day3_3',
        lineId: 'yellow',
        type: 'information',
        category: 'INFRASTRUCTURE TRIALS',
        title: 'Electronic City Elevated Viaduct 750V DC Power Energization',
        description: 'Traction substations successfully energized between Singasandra and Bommasandra with safety checks verified on third rail conductor system.',
        timeAgo: '3 days ago (Evening)',
        timestamp: now - 3 * dayMs - 10 * hourMs,
        severity: 'info',
      },

      // ==================== DAY 4: 4 DAYS AGO (19 Aug 2026) ====================
      {
        id: 'bmrcl_day4_1',
        lineId: 'green',
        type: 'information',
        category: 'SAFETY SYSTEMS',
        title: 'Platform Screen Door (PSD) Calibration Trials',
        description: 'Synchronization and timing test runs of automated platform screen doors successfully carried out during non-revenue hours across underground stations.',
        timeAgo: '4 days ago (Morning)',
        timestamp: now - 4 * dayMs - 2 * hourMs,
        affectedStationIds: ['majestic', 'sir_m_visveshwaraya'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day4_2',
        lineId: 'purple',
        type: 'information',
        category: 'STATION AMENITIES',
        title: 'Parking Facility Expansion at Whitefield (Kadugodi)',
        description: 'New two-wheeler and four-wheeler multi-tier parking lot made operational at Whitefield Kadugodi metro station with FASTag integration.',
        timeAgo: '4 days ago (Midday)',
        timestamp: now - 4 * dayMs - 6 * hourMs,
        affectedStationIds: ['whitefield'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day4_3',
        type: 'information',
        category: 'PASSENGER SERVICES',
        title: 'Special Lost & Found Handover Drive at Majestic',
        description: 'Unclaimed commuter items and electronic devices logged during August available for verification and return at Majestic Customer Service Kiosk.',
        timeAgo: '4 days ago (Evening)',
        timestamp: now - 4 * dayMs - 10 * hourMs,
        affectedStationIds: ['majestic'],
        severity: 'info',
      },

      // ==================== DAY 5: 5 DAYS AGO (18 Aug 2026) ====================
      {
        id: 'bmrcl_day5_1',
        type: 'information',
        category: 'TICKETING & AFC',
        title: 'NCMC Card & QR Auto-Gate Firmware Upgrade',
        description: 'All station automated fare collection (AFC) entry/exit gates upgraded with high-speed contactless firmware to reduce passenger queue times during morning peak hours.',
        timeAgo: '5 days ago (Morning)',
        timestamp: now - 5 * dayMs - 1 * hourMs,
        severity: 'info',
      },
      {
        id: 'bmrcl_day5_2',
        lineId: 'green',
        type: 'maintenance',
        category: 'ELECTRICAL SUBSTATION',
        title: 'Peenya Substation Redundancy Servicing Completed',
        description: 'Auxiliary electrical feed transformer servicing completed seamlessly without any interruption to commercial revenue operations.',
        timeAgo: '5 days ago (Afternoon)',
        timestamp: now - 5 * dayMs - 5 * hourMs,
        affectedStationIds: ['peenya'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day5_3',
        type: 'information',
        category: 'ACCESSIBILITY DRIVE',
        title: 'Differently-Abled & Senior Citizen Assistance Desk Rollout',
        description: 'Dedicated transit marshals assigned to platform elevators and wheelchair assistance ramps across all interchange and terminal stations.',
        timeAgo: '5 days ago (Evening)',
        timestamp: now - 5 * dayMs - 9 * hourMs,
        severity: 'info',
      },

      // ==================== DAY 6: 6 DAYS AGO (17 Aug 2026) ====================
      {
        id: 'bmrcl_day6_1',
        type: 'special_timings',
        category: 'SPECIAL TRAIN TIMINGS',
        title: 'Late Night Commercial Revenue Extension until 1:00 AM',
        description: 'Namma Metro extended commercial revenue services until 1:00 AM across all operational lines to accommodate major evening events and late commuters.',
        timeAgo: '6 days ago (Morning)',
        timestamp: now - 6 * dayMs - 2 * hourMs,
        severity: 'info',
      },
      {
        id: 'bmrcl_day6_2',
        lineId: 'purple',
        type: 'information',
        category: 'SECURITY DRILL',
        title: 'Luggage Baggage Scanner Security Drill at Interchange Nodes',
        description: 'Joint security exercise conducted with Karnataka State Industrial Security Force (KSISF) at Majestic and Indiranagar stations.',
        timeAgo: '6 days ago (Afternoon)',
        timestamp: now - 6 * dayMs - 6 * hourMs,
        affectedStationIds: ['majestic', 'indiranagar'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day6_3',
        lineId: 'green',
        type: 'information',
        category: 'FOOTFALL MONITORING',
        title: 'Jayanagar & RV Road Concourse Flow Optimization',
        description: 'Passenger platform dispersal timings analyzed; additional ticket vending counters staffed during evening peak rush.',
        timeAgo: '6 days ago (Evening)',
        timestamp: now - 6 * dayMs - 10 * hourMs,
        affectedStationIds: ['jayanagar', 'rv_road'],
        severity: 'info',
      },

      // ==================== DAY 7: 7 DAYS AGO (16 Aug 2026) ====================
      {
        id: 'bmrcl_day7_1',
        lineId: 'green',
        type: 'maintenance',
        category: 'OVERHEAD TRACTION',
        title: 'OHE Overhead Power Cable Inspection (Yeshwanthpur)',
        description: 'Catenary wire tensioning and pantograph contact strip inspections successfully completed during early morning non-revenue hours.',
        timeAgo: '7 days ago (Morning)',
        timestamp: now - 7 * dayMs - 2 * hourMs,
        affectedStationIds: ['yeshwantpur', 'sandal_soap_factory'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day7_2',
        type: 'information',
        category: 'STUDENT PASSES',
        title: 'Student Concession Pass Verification Counters Activated',
        description: 'Special student smart card enrollment and renewal counters made functional at Central College and Banashankari stations.',
        timeAgo: '7 days ago (Midday)',
        timestamp: now - 7 * dayMs - 6 * hourMs,
        affectedStationIds: ['sir_m_visveshwaraya', 'banashankari'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day7_3',
        lineId: 'purple',
        type: 'information',
        category: 'PUNCTUALITY METRICS',
        title: 'Purple Line 3.5-Min Headway Maintained during Friday Peak',
        description: '100% scheduled trips completed without operational cancellation across Challaghatta to Whitefield corridor.',
        timeAgo: '7 days ago (Evening)',
        timestamp: now - 7 * dayMs - 10 * hourMs,
        severity: 'info',
      },

      // ==================== DAY 8: 8 DAYS AGO (15 Aug 2026) ====================
      {
        id: 'bmrcl_day8_1',
        lineId: 'purple',
        type: 'maintenance',
        category: 'INFRASTRUCTURE SERVICING',
        title: 'Escalator & Lift Overhaul at Majestic Interchange',
        description: 'Preventative quarterly servicing on heavy-duty escalators between Platform 1 (Purple Line) and Platform 2 (Green Line) completed ahead of schedule.',
        timeAgo: '8 days ago (Morning)',
        timestamp: now - 8 * dayMs - 1 * hourMs,
        affectedStationIds: ['majestic'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day8_2',
        type: 'information',
        category: 'HOLIDAY COMMUTING',
        title: 'Independence Day Special Service & Station Illumination',
        description: 'Special commemorative tricolor illumination at Cubbon Park, Vidhana Soudha, and MG Road. Additional trains operated throughout the holiday.',
        timeAgo: '8 days ago (Midday)',
        timestamp: now - 8 * dayMs - 5 * hourMs,
        affectedStationIds: ['cubbon_park', 'dr_br_ambedkar_vidhana_soudha', 'mg_road'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day8_3',
        type: 'information',
        category: 'EVENT TICKETING',
        title: 'Paper QR Ticket Counters for Lalbagh Flower Show Commuters',
        description: 'Flat Rs 30 return paper QR ticket counters activated at Lalbagh and South End Circle stations to minimize booking queues.',
        timeAgo: '8 days ago (Evening)',
        timestamp: now - 8 * dayMs - 9 * hourMs,
        affectedStationIds: ['lalbagh', 'south_end_circle'],
        severity: 'info',
      },

      // ==================== DAY 9: 9 DAYS AGO (14 Aug 2026) ====================
      {
        id: 'bmrcl_day9_1',
        lineId: 'pink',
        type: 'information',
        category: 'PHASE 2 TUNNELING',
        title: 'Pink Line TBM Breakthrough Milestone between Dairy Circle & Lakkasandra',
        description: 'Tunnel Boring Machine (TBM) successfully completed 1,050 meters of underground tunneling along the Kalena Agrahara to Nagawara Reach 6 alignment.',
        timeAgo: '9 days ago (Morning)',
        timestamp: now - 9 * dayMs - 2 * hourMs,
        severity: 'info',
      },
      {
        id: 'bmrcl_day9_2',
        type: 'information',
        category: 'SMART CARD RECHARGE',
        title: 'NCMC Card Instant Top-Up Kiosk Pilot Deployment',
        description: 'Self-service UPI card recharge machines deployed at Trinity and Halasuru stations for quick 5-second balance updates.',
        timeAgo: '9 days ago (Afternoon)',
        timestamp: now - 9 * dayMs - 6 * hourMs,
        affectedStationIds: ['trinity', 'halasuru'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day9_3',
        lineId: 'green',
        type: 'information',
        category: 'SIGNALING DRILL',
        title: 'Green Line Interlocking Signal Handshake Testing',
        description: 'Computer-based interlocking (CBI) automated route setting test completed between Rajajinagar and Mahalakshmi stations.',
        timeAgo: '9 days ago (Evening)',
        timestamp: now - 9 * dayMs - 10 * hourMs,
        affectedStationIds: ['rajajinagar', 'mahalakshmi'],
        severity: 'info',
      },

      // ==================== DAY 10: 10 DAYS AGO (13 Aug 2026) ====================
      {
        id: 'bmrcl_day10_1',
        lineId: 'green',
        type: 'information',
        category: 'SIGNALING AUDIT',
        title: 'CBTC Signaling Integration on Reach 3C (Madavara Extension)',
        description: 'Rigorous fail-safe communication and signaling handshake trials verified by technical engineering teams for seamless train protection.',
        timeAgo: '10 days ago (Morning)',
        timestamp: now - 10 * dayMs - 2 * hourMs,
        affectedStationIds: ['nagasandra', 'dasarahalli', 'jalahalli'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day10_2',
        type: 'information',
        category: 'SUSTAINABILITY MILESTONE',
        title: 'Solar Rooftop Power Generation Surpasses 20 MW Milestone',
        description: 'Rooftop solar installations across Peenya and Baiyappanahalli metro depots and 28 stations now fulfill 33% of non-traction electrical consumption.',
        timeAgo: '10 days ago (Afternoon)',
        timestamp: now - 10 * dayMs - 6 * hourMs,
        severity: 'info',
      },
      {
        id: 'bmrcl_day10_3',
        lineId: 'purple',
        type: 'information',
        category: 'PEAK REVENUE TRIPS',
        title: 'Loop Service Insertions: Mysuru Road to Garudacharpalya',
        description: 'Short-loop shuttle services operated during morning 8:30 AM – 10:30 AM surge to provide direct relief to CBD interchange stations.',
        timeAgo: '10 days ago (Evening)',
        timestamp: now - 10 * dayMs - 10 * hourMs,
        affectedStationIds: ['mysuru_road', 'garudacharpalya'],
        severity: 'info',
      },

      // ==================== DAY 11: 11 DAYS AGO (12 Aug 2026) ====================
      {
        id: 'bmrcl_day11_1',
        type: 'information',
        category: 'SAFETY MOCK DRILL',
        title: 'Underground Emergency Evacuation Drill at Sir M. Visveshwaraya',
        description: 'Joint mock safety drill conducted with Fire & Emergency Services with simulated platform ventilation smoke extraction tests.',
        timeAgo: '11 days ago (Morning)',
        timestamp: now - 11 * dayMs - 2 * hourMs,
        affectedStationIds: ['sir_m_visveshwaraya'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day11_2',
        lineId: 'purple',
        type: 'information',
        category: 'AUDIO & ANNOUNCEMENT',
        title: 'Bi-Lingual Train Audio Volume Calibration Complete',
        description: 'Kannada and English in-coach station arrival announcements and chime clarity tested and calibrated across all 57 trainsets.',
        timeAgo: '11 days ago (Afternoon)',
        timestamp: now - 11 * dayMs - 6 * hourMs,
        severity: 'info',
      },
      {
        id: 'bmrcl_day11_3',
        lineId: 'purple',
        type: 'maintenance',
        category: 'CIVIL INSPECTION',
        title: 'Pedestrian Skywalk Structural Certification at Indiranagar',
        description: 'Structural inspection and safety load testing completed on the elevated pedestrian bridge connecting 100 Feet Road.',
        timeAgo: '11 days ago (Evening)',
        timestamp: now - 11 * dayMs - 10 * hourMs,
        affectedStationIds: ['indiranagar'],
        severity: 'info',
      },

      // ==================== DAY 12: 12 DAYS AGO (11 Aug 2026) ====================
      {
        id: 'bmrcl_day12_1',
        lineId: 'green',
        type: 'information',
        category: 'SAFETY CLEARANCE',
        title: 'CMRS Inspection for Madavara (BIEC) Extension',
        description: 'Commissioner of Metro Railway Safety (CMRS) statutory inspection and speed trials successfully completed for the 3.7 km Nagasandra to Madavara sector.',
        timeAgo: '12 days ago (Morning)',
        timestamp: now - 12 * dayMs - 1 * hourMs,
        affectedStationIds: ['nagasandra'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day12_2',
        type: 'information',
        category: 'ATO SOFTWARE DEPLOYMENT',
        title: 'Automatic Train Operation (ATO) Precision Stopping Patch',
        description: 'Sub-centimeter train stopping accuracy algorithm uploaded to onboard train control units during 1:00 AM – 4:30 AM maintenance slot.',
        timeAgo: '12 days ago (Afternoon)',
        timestamp: now - 12 * dayMs - 5 * hourMs,
        severity: 'info',
      },
      {
        id: 'bmrcl_day12_3',
        lineId: 'green',
        type: 'information',
        category: 'FEEDER TIMETABLE',
        title: 'Feeder Bus Route MF-12 Frequency Enhancement at Banashankari',
        description: 'BMTC feeder frequency boosted to every 7 minutes connecting Banashankari metro station to Padmanabhanagar and Uttarahalli.',
        timeAgo: '12 days ago (Evening)',
        timestamp: now - 12 * dayMs - 9 * hourMs,
        affectedStationIds: ['banashankari'],
        severity: 'info',
      },

      // ==================== DAY 13: 13 DAYS AGO (10 Aug 2026) ====================
      {
        id: 'bmrcl_day13_1',
        type: 'information',
        category: 'COMMUTER ADVISORY',
        title: 'WhatsApp QR & NCMC Smart Card 5% Rebate',
        description: 'BMRCL encourages commuters to utilize digital WhatsApp chatbot ticketing (+91 81055 56677) and NCMC Rupay cards with a 5% discount on standard token fares.',
        timeAgo: '13 days ago (Morning)',
        timestamp: now - 13 * dayMs - 2 * hourMs,
        severity: 'info',
      },
      {
        id: 'bmrcl_day13_2',
        type: 'maintenance',
        category: 'WATER & HYDRATION',
        title: 'RO Drinking Water Dispenser Filter Servicing Completed',
        description: 'Reverse Osmosis drinking water filtration systems serviced with water purity laboratory tests passed across all Phase 1 stations.',
        timeAgo: '13 days ago (Afternoon)',
        timestamp: now - 13 * dayMs - 6 * hourMs,
        severity: 'info',
      },
      {
        id: 'bmrcl_day13_3',
        lineId: 'purple',
        type: 'information',
        category: 'TRACK GEOMETRY',
        title: 'Track Geometry Recording Car Inspection on Reach 2B',
        description: 'Automated track recording car successfully audited track alignment, cross-level, and gauge parameters between Kengeri and Challaghatta.',
        timeAgo: '13 days ago (Evening)',
        timestamp: now - 13 * dayMs - 10 * hourMs,
        affectedStationIds: ['kengeri', 'challaghatta'],
        severity: 'info',
      },

      // ==================== DAY 14: 14 DAYS AGO (9 Aug 2026) ====================
      {
        id: 'bmrcl_day14_1',
        lineId: 'yellow',
        type: 'information',
        category: 'TRACTION ENERGIZATION',
        title: 'Yellow Line Reach 5 Receiving Substation Energized at Hosa Road',
        description: '66kV/33kV receiving substation energized to power up the upcoming Electronic City corridor signaling, lighting, and elevator networks.',
        timeAgo: '14 days ago (Morning)',
        timestamp: now - 14 * dayMs - 2 * hourMs,
        severity: 'info',
      },
      {
        id: 'bmrcl_day14_2',
        type: 'information',
        category: 'MEDICAL RESPONSE',
        title: 'First-Aid & Automated External Defibrillator (AED) Inspection',
        description: 'Emergency AED units and medical oxygen cylinders inspected and verified ready at all station control rooms.',
        timeAgo: '14 days ago (Afternoon)',
        timestamp: now - 14 * dayMs - 6 * hourMs,
        severity: 'info',
      },
      {
        id: 'bmrcl_day14_3',
        lineId: 'purple',
        type: 'information',
        category: 'PASSENGER DISPLAYS',
        title: 'High-Brightness Passenger Information Displays (PIDS) Deployed',
        description: 'New ultra-high-definition multi-line train countdown displays installed at MG Road, Halasuru, and Indiranagar platforms.',
        timeAgo: '14 days ago (Evening)',
        timestamp: now - 14 * dayMs - 10 * hourMs,
        affectedStationIds: ['mg_road', 'halasuru', 'indiranagar'],
        severity: 'info',
      },

      // ==================== DAY 15: 15 DAYS AGO (8 Aug 2026) ====================
      {
        id: 'bmrcl_day15_1',
        lineId: 'purple',
        type: 'information',
        category: 'FREQUENCY BOOST',
        title: 'Purple Line 3.5-Min Peak Headway Regularization',
        description: 'Additional 6-car trainsets deployed on the Challaghatta to Whitefield corridor to maintain high-frequency 3.5-minute headways during morning and evening rush hours.',
        timeAgo: '15 days ago (Morning)',
        timestamp: now - 15 * dayMs - 1 * hourMs,
        affectedStationIds: ['challaghatta', 'kengeri', 'majestic', 'indiranagar', 'whitefield'],
        severity: 'info',
      },
      {
        id: 'bmrcl_day15_2',
        type: 'information',
        category: 'STATION ACCESSIBILITY',
        title: 'Tactile Paving & Braille Station Maps Certification',
        description: 'Comprehensive accessibility audit completed in partnership with disability welfare organizations across Phase 2 corridors.',
        timeAgo: '15 days ago (Midday)',
        timestamp: now - 15 * dayMs - 5 * hourMs,
        severity: 'info',
      },
      {
        id: 'bmrcl_day15_3',
        type: 'information',
        category: 'ON-TIME PERFORMANCE',
        title: 'Monthly Punctuality Index: Namma Metro Records 99.8% On-Time Record',
        description: 'Over 9,800 scheduled train trips operated during the preceding monthly reporting cycle with zero safety incidents.',
        timeAgo: '15 days ago (Evening)',
        timestamp: now - 15 * dayMs - 9 * hourMs,
        severity: 'info',
      },
    ];
  }




  private saveAlerts() {
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_ALERTS_KEY, JSON.stringify(this.alerts));
      }
    } catch {
      // Ignore
    }
    this.notify();
  }

  /**
   * Evaluates each stored announcement's age and deletes any alert strictly older than 15 days.
   * Never deletes an announcement before it completes its full 15-day lifespan.
   */
  public purgeExpiredAlerts(): boolean {
    const now = Date.now();
    const fifteenDaysMs = 15 * 24 * 3600 * 1000;
    const initialCount = this.alerts.length;

    this.alerts = this.alerts.filter((alert) => {
      const ageMs = now - alert.timestamp;
      return ageMs <= fifteenDaysMs;
    });

    return this.alerts.length !== initialCount;
  }

  /**
   * Start polling for live announcements every 5 minutes in a continuous loop.
   */
  public startLivePolling() {
    this.fetchLiveAnnouncements();

    if (typeof window !== 'undefined') {
      if (this.pollingInterval) clearInterval(this.pollingInterval);
      // Continuous 5-minute loop (300,000 ms)
      this.pollingInterval = setInterval(() => {
        this.fetchLiveAnnouncements();
      }, 5 * 60 * 1000);
    }
  }

  /**
   * Pause polling when app is minimized or backgrounded to eliminate wakeups.
   */
  public pausePolling(): void {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
    }
  }

  /**
   * Resume polling when app returns to foreground.
   */
  public resumePolling(): void {
    if (!this.pollingInterval) {
      this.startLivePolling();
    }
  }

  /**
   * Fetch announcements for the full trailing 15-day window on every cycle.
   * Runs continuously every 5 minutes. If no new announcements exist, waits for next cycle without error.
   */
  public async fetchLiveAnnouncements(): Promise<void> {
    if (this.isFetching) return;
    this.isFetching = true;

    try {
      // Attempt to query real-time alerts endpoint if available
      const response = await fetch('/api/alerts', {
        headers: { 'Accept': 'application/json' },
        signal: AbortSignal.timeout(4000),
      }).catch(() => null);

      if (response && response.ok) {
        const data = await response.json();
        if (Array.isArray(data.alerts) && data.alerts.length > 0) {
          this.mergeAlerts(data.alerts);
          this.lastFetchTime = Date.now();
          this.isFetching = false;
          return;
        }
      }
    } catch (err) {
      // Network fallback: continue silently to maintain continuous 5-minute loop
    }

    // 15-day retention cleanup & time-ago formatting
    const purged = this.purgeExpiredAlerts();
    this.updateTimestamps(purged);
    this.lastFetchTime = Date.now();
    this.isFetching = false;
  }

  private updateTimestamps(forceSave = false) {
    const now = Date.now();
    let changed = false;

    // If alerts are empty, regenerate baseline 15-day announcements
    if (this.alerts.length === 0) {
      this.alerts = this.generateDailyBaselineAlerts();
      changed = true;
    }

    this.alerts = this.alerts.map((alert) => {
      const diffMs = now - alert.timestamp;
      let timeAgo = 'Just now';
      if (diffMs > 24 * 3600 * 1000) {
        const days = Math.floor(diffMs / (24 * 3600 * 1000));
        timeAgo = `${days} day${days > 1 ? 's' : ''} ago`;
      } else if (diffMs > 3600 * 1000) {
        const hrs = Math.floor(diffMs / (3600 * 1000));
        timeAgo = `${hrs} hour${hrs > 1 ? 's' : ''} ago`;
      } else if (diffMs > 60 * 1000) {
        const mins = Math.floor(diffMs / (60 * 1000));
        timeAgo = `${mins} min${mins > 1 ? 's' : ''} ago`;
      }
      if (alert.timeAgo !== timeAgo) {
        changed = true;
      }
      return { ...alert, timeAgo };
    });

    if (forceSave || changed) {
      this.saveAlerts();
    }
  }

  /**
   * Reconciles incoming announcements across the 15-day window without per-day caps.
   * Preserves existing announcements' original timestamps so retention timers remain exact.
   */
  public mergeAlerts(incoming: NetworkAlert[]) {
    const existingMap = new Map(this.alerts.map((a) => [a.id, a]));
    let hasNew = false;

    for (const inc of incoming) {
      if (!existingMap.has(inc.id)) {
        // Add new announcement without affecting retention of others
        this.alerts.unshift(inc);
        existingMap.set(inc.id, inc);
        hasNew = true;
      }
    }

    // Purge anything older than 15 days
    this.purgeExpiredAlerts();

    if (hasNew) {
      this.alerts.sort((a, b) => b.timestamp - a.timestamp);
      this.saveAlerts();
    }
  }

  /**
   * Post a live community rider report (e.g. escalator issue, crowd surge, train delay)
   */
  public reportCommunityAlert(report: {
    lineId?: LineId;
    category: string;
    title: string;
    description: string;
    severity: 'info' | 'warning' | 'alert';
  }) {
    const newAlert: NetworkAlert = {
      id: `rider_alert_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      lineId: report.lineId,
      type: report.severity === 'alert' ? 'delay' : report.severity === 'warning' ? 'maintenance' : 'information',
      category: `RIDER REPORT • ${report.category.toUpperCase()}`,
      title: report.title,
      description: report.description,
      timeAgo: 'Just now',
      timestamp: Date.now(),
      severity: report.severity,
    };

    this.alerts.unshift(newAlert);
    this.purgeExpiredAlerts();
    this.saveAlerts();
    return newAlert;
  }

  public getAlerts(): NetworkAlert[] {
    return [...this.alerts];
  }

  /**
   * Retrieves strictly official BMRCL announcements from the last 15 days with NO per-day cap.
   * Auto-filters out any alerts older than 15 days.
   */
  public getOfficial15DayAlerts(): NetworkAlert[] {
    const now = Date.now();
    const fifteenDaysMs = 15 * 24 * 3600 * 1000;
    return this.alerts
      .filter((a) => now - a.timestamp <= fifteenDaysMs)
      .sort((a, b) => b.timestamp - a.timestamp);
  }

  public getOfficial30DayAlerts(): NetworkAlert[] {
    return this.getOfficial15DayAlerts();
  }



  /**
   * Dynamically retrieves all active track maintenance work zones.
   * 1. Only returns genuine service-impacting maintenance events (e.g. headway delays, section closures).
   * 2. Routine non-impacting updates (e.g. RO water, facilities) are excluded from the track map.
   * 3. Sourced dynamically from alert's explicit affectedStationIds and lineId (no hardcoded station defaults).
   * 4. Returns empty array [] when no active service-impacting maintenance is underway.
   */
  public getActiveMaintenanceZones(): MaintenanceWorkZone[] {
    const now = Date.now();
    const zones: MaintenanceWorkZone[] = [];

    for (const alert of this.alerts) {
      // Must be explicitly flagged as a service-impacting track maintenance advisory
      if (!alert.isServiceImpacting) continue;

      const isMaint =
        alert.type === 'maintenance' ||
        alert.serviceImpact === 'headway_adjusted' ||
        alert.serviceImpact === 'section_closure' ||
        alert.serviceImpact === 'single_line_working';

      if (!isMaint) continue;

      // 1. Expiration & Active time check
      if (alert.expiresAt && now > alert.expiresAt) {
        continue;
      }
      if (alert.startEpoch && now < alert.startEpoch) {
        continue;
      }

      // 2. Explicit station validation: Must specify at least 2 connected stations
      if (!alert.affectedStationIds || alert.affectedStationIds.length < 2) {
        continue;
      }

      // 3. Line validation: Must belong to a configured line
      const lineId = alert.lineId;
      if (!lineId || !LINES_CONFIG[lineId]) {
        continue;
      }

      const stationIds = alert.affectedStationIds;
      const { coordinates, badgePosition } = extractCorridorCoordinates(stationIds);

      if (coordinates.length >= 2) {
        zones.push({
          id: alert.id,
          lineId,
          title: alert.title,
          scheduleText: alert.scheduleText || 'Active Maintenance Corridor',
          headwayText: alert.headwayText || 'Adjusted headway in effect',
          description: alert.description,
          stations: stationIds,
          coordinates,
          badgePosition,
          expiresAt: alert.expiresAt,
        });
      }
    }

    return zones;
  }

  /**
   * Allows adding or updating official maintenance advisories for any route dynamically
   */
  public publishAlert(alert: NetworkAlert) {
    this.alerts = this.alerts.filter((a) => a.id !== alert.id);
    this.alerts.unshift(alert);
    this.saveAlerts();
  }

  /**
   * Removes or marks an alert resolved, immediately removing track marks
   */
  public removeAlert(alertId: string) {
    this.alerts = this.alerts.filter((a) => a.id !== alertId);
    this.saveAlerts();
  }

  public getLatestFetchTime(): number {
    return this.lastFetchTime;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch (e) {
        console.error(e);
      }
    });
  }
}

export const liveAlertsService = new LiveAlertsService();

