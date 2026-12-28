(function (root) {
    const Amber = root.Amber = root.Amber || {};

    /*
     * Built-in plans to compare with, by state: default offers (DMO, VDO), market offers, free-window
     * plans and the Solar Sharer Offer, each with the date its prices are as at. The shape of a plan
     * is in docs/ARCHITECTURE.md (Plan configs). ACT/NSW/QLD/SA/TAS/VIC CDR market offers and
     * WA/NT regulated offers between each state's BEGIN/END markers are refreshed monthly by
     * scripts/update-plans.js; default offers and other plans are typed in by hand.
     */

    const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0];
    const WEEKDAYS = [1, 2, 3, 4, 5];
    const WEEKENDS = [6, 0];
    const AUSGRID_SEASONS = [11, 12, 1, 2, 3, 6, 7, 8];
    const AS_AT = '2026-07-01';
    // Solar Sharer Offer price caps for the other networks (AER 2026-27, checked against retailer fact sheets).
    const SSO_AS_AT = '2026-10-20';

    // Consumption, daily, demand and controlled-load figures are GST-inclusive (inc GST).
    // Feed-in is the published c/kWh (household FIT is typically GST-free).
    // DMO/VDO: AER / ESC 2026-27, locked 1 July 2026 – 30 June 2027.
    // Market offers: AER Energy Made Easy CDR Product Reference Data (ACT/NSW/QLD/SA/TAS/VIC refreshed monthly by scripts/update-plans.js).
    Amber.supplierTemplates = {
        ACT: {
            'ActewAGL Home (Flat)': {
                rateType: 'flat', daily: 134.20, flat: 36.95, feedIn: 2.7, cl: 27.77,
                demand: { e: false }, asAt: '2026-11-11'
            },
            'ActewAGL Home (TOU)': {
                rateType: 'tou', daily: 134.20, feedIn: 2.7, cl: 27.77, clock: 'nem',
                tou: {
                    peak: {
                        rate: 49.72,
                        windows: [
                            { start: '07:00', end: '09:00', days: ALL_DAYS },
                            { start: '17:00', end: '20:00', days: ALL_DAYS }
                        ]
                    },
                    shoulder: {
                        rate: 33.57,
                        windows: [
                            { start: '09:00', end: '17:00', days: ALL_DAYS },
                            { start: '20:00', end: '22:00', days: ALL_DAYS }
                        ]
                    },
                    offpeak: { rate: 29.92 }
                },
                demand: { e: false }, asAt: '2026-11-11'
            },
            // BEGIN CDR-MANAGED ACT PLANS (updated monthly by scripts/update-plans.js)
            'ActewAGL Battery Saver (Evoenergy, Flat)': {
                rateType: 'flat', daily: 134.2, flat: 36.95, feedIn: 3.5, cl: 27.78, clock: 'local',
                feedInWindows: [{ rate: 6, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 10, overRate: 3.5 }],
                demand: { e: false }, asAt: '2026-11-11'
            },
            'ActewAGL Certain Saver plan (Evoenergy, Flat)': {
                rateType: 'flat', daily: 114.4, flat: 32.74, feedIn: 3, cl: 24.42,
                demand: { e: false }, asAt: '2026-11-11'
            },
            'ActewAGL Home time-of-use (Evoenergy, TOU)': {
                rateType: 'tou', daily: 134.2, feedIn: 2.7, cl: 27.78, clock: 'local',
                tou: {
                    peak: { rate: 49.72, windows: [
                        { start: '07:00', end: '09:00', days: ALL_DAYS },
                        { start: '17:00', end: '20:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 33.57, windows: [
                        { start: '09:00', end: '17:00', days: ALL_DAYS },
                        { start: '20:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 29.92 }
                },
                demand: { e: false }, asAt: '2026-11-11'
            },
            'ActewAGL Plus plan (Evoenergy, Flat)': {
                rateType: 'flat', daily: 99, flat: 28.26, feedIn: 4, cl: 21.1,
                demand: { e: false }, asAt: '2026-11-11'
            },
            'ActewAGL Power On plan (Evoenergy, Flat)': {
                rateType: 'flat', daily: 122.98, flat: 34.05, feedIn: 2.5, cl: 25.52,
                demand: { e: false }, asAt: '2026-11-11'
            },
            'ActewAGL Solar Saver - single (Evoenergy, Flat)': {
                rateType: 'flat', daily: 134.2, flat: 36.95, feedIn: 3, cl: 27.78, clock: 'local',
                feedInWindows: [{ rate: 5, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 15, overRate: 3 }],
                demand: { e: false }, asAt: '2026-11-11'
            },
            'ActewAGL Standard Home plan (Evoenergy, Flat)': {
                rateType: 'flat', daily: 134.2, flat: 36.95, feedIn: 2.7, cl: 0,
                demand: { e: false }, asAt: '2026-11-11'
            },
            'ActewAGL TOU (Evoenergy, TOU)': {
                rateType: 'tou', daily: 100.65, feedIn: 2.7, cl: 20.83, clock: 'local',
                tou: {
                    peak: { rate: 37.29, windows: [
                        { start: '07:00', end: '09:00', days: ALL_DAYS },
                        { start: '17:00', end: '20:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 25.17, windows: [
                        { start: '09:00', end: '17:00', days: ALL_DAYS },
                        { start: '20:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 22.44 }
                },
                demand: { e: false }, asAt: '2026-11-11'
            },
            'ActewAGL TOU daytime (Evoenergy, TOU)': {
                rateType: 'tou', daily: 100.65, feedIn: 2.7, cl: 20.83, clock: 'local',
                tou: {
                    peak: { rate: 37.46, windows: [
                        { start: '07:00', end: '09:00', days: ALL_DAYS },
                        { start: '17:00', end: '21:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 24.71, windows: [
                        { start: '21:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '07:00', days: ALL_DAYS },
                        { start: '09:00', end: '11:00', days: ALL_DAYS },
                        { start: '15:00', end: '17:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 13.2 }
                },
                demand: { e: false }, asAt: '2026-11-11'
            },
            'Energy Locals Home Choice (Evoenergy, Flat)': {
                rateType: 'flat', daily: 132.85, flat: 36.58, feedIn: 1, cl: 27.49, clock: 'local',
                feedInWindows: [{ rate: 3, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 5, overRate: 1 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Energy Locals Home Choice (Evoenergy, TOU)': {
                rateType: 'tou', daily: 132.85, feedIn: 3.5, cl: 27.49, clock: 'local',
                tou: {
                    peak: { rate: 49.22, windows: [
                        { start: '07:00', end: '09:00', days: ALL_DAYS },
                        { start: '17:00', end: '20:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 33.23, windows: [
                        { start: '09:00', end: '17:00', days: ALL_DAYS },
                        { start: '20:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 29.62 }
                },
                feedInWindows: [
                    { rate: 10, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 1.5, start: '10:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Balance Plan (Evoenergy, Flat)': {
                rateType: 'flat', daily: 133.67, flat: 36.08, feedIn: 3, cl: 27.23,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Balance Plan (Evoenergy, TOU)': {
                rateType: 'tou', daily: 133.67, feedIn: 3, cl: 27.23, clock: 'local',
                tou: {
                    peak: { rate: 48.06, windows: [
                        { start: '07:00', end: '09:00', days: ALL_DAYS },
                        { start: '17:00', end: '20:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 34.6, windows: [
                        { start: '09:00', end: '17:00', days: ALL_DAYS },
                        { start: '20:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 27.48 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Flexi Plan (Evoenergy, Flat)': {
                rateType: 'flat', daily: 128.22, flat: 34.61, feedIn: 3, cl: 26.12,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Flexi Plan (Evoenergy, TOU)': {
                rateType: 'tou', daily: 128.22, feedIn: 3, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 46.09, windows: [
                        { start: '07:00', end: '09:00', days: ALL_DAYS },
                        { start: '17:00', end: '20:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 33.19, windows: [
                        { start: '09:00', end: '17:00', days: ALL_DAYS },
                        { start: '20:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 26.36 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Rate Fix (Evoenergy, Flat)': {
                rateType: 'flat', daily: 132.31, flat: 35.71, feedIn: 3, cl: 26.95,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Rate Fix (Evoenergy, TOU)': {
                rateType: 'tou', daily: 132.31, feedIn: 3, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 47.57, windows: [
                        { start: '07:00', end: '09:00', days: ALL_DAYS },
                        { start: '17:00', end: '20:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 34.25, windows: [
                        { start: '09:00', end: '17:00', days: ALL_DAYS },
                        { start: '20:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 27.2 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Solar Max (Evoenergy, Flat)': {
                rateType: 'flat', daily: 136.4, flat: 36.82, feedIn: 3, cl: 27.79, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 10, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Solar Max (Evoenergy, TOU)': {
                rateType: 'tou', daily: 136.4, feedIn: 3, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 49.04, windows: [
                        { start: '07:00', end: '09:00', days: ALL_DAYS },
                        { start: '17:00', end: '20:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 35.31, windows: [
                        { start: '09:00', end: '17:00', days: ALL_DAYS },
                        { start: '20:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 28.04 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 10, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Basic (Evoenergy, Flat)': {
                rateType: 'flat', daily: 153.31, flat: 35.79, feedIn: 5, cl: 27.84,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Basic (Evoenergy, TOU)': {
                rateType: 'tou', daily: 153.02, feedIn: 5, cl: 27.84, clock: 'local',
                tou: {
                    peak: { rate: 47.67, windows: [
                        { start: '07:00', end: '09:00', days: ALL_DAYS },
                        { start: '17:00', end: '20:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 34.47, windows: [
                        { start: '09:00', end: '17:00', days: ALL_DAYS },
                        { start: '20:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 27.12 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Battery Charge (Evoenergy, TOU)': {
                rateType: 'tou', daily: 126.52, feedIn: 5, cl: 27.83, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 43.5, windows: [
                        { start: '16:00', end: '22:00', days: ALL_DAYS },
                        { start: '06:00', end: '09:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 35.94, windows: [
                        { start: '09:00', end: '11:00', days: ALL_DAYS },
                        { start: '15:00', end: '16:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 39.71 }
                },
                feedInWindows: [{ rate: 11, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 10, overRate: 5 }],
                demand: { e: false }, asAt: '2026-12-03'
            },
            'Origin Battery Earner (Evoenergy, TOU)': {
                rateType: 'tou', daily: 111.98, feedIn: 5, cl: 27.84, clock: 'local',
                tou: {
                    peak: { rate: 47.96, windows: [{ start: '17:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.97 }
                },
                feedInWindows: [{ rate: 15, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-12-03'
            },
            'Origin Everyday Rewards (Evoenergy, Flat)': {
                rateType: 'flat', daily: 122.65, flat: 28.63, feedIn: 5, cl: 22.28,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Everyday Rewards (Evoenergy, TOU)': {
                rateType: 'tou', daily: 122.42, feedIn: 5, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 38.14, windows: [
                        { start: '07:00', end: '09:00', days: ALL_DAYS },
                        { start: '17:00', end: '20:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 27.58, windows: [
                        { start: '09:00', end: '17:00', days: ALL_DAYS },
                        { start: '20:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 21.69 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (Evoenergy, Flat)': {
                rateType: 'flat', daily: 116.51, flat: 27.2, feedIn: 5, cl: 21.16,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (Evoenergy, TOU)': {
                rateType: 'tou', daily: 116.29, feedIn: 5, cl: 21.16, clock: 'local',
                tou: {
                    peak: { rate: 36.23, windows: [
                        { start: '07:00', end: '09:00', days: ALL_DAYS },
                        { start: '17:00', end: '20:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 26.2, windows: [
                        { start: '09:00', end: '17:00', days: ALL_DAYS },
                        { start: '20:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 20.6 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Night Shift (Evoenergy, TOU)': {
                rateType: 'tou', daily: 105.71, feedIn: 5, cl: 21.25, clock: 'local',
                tou: {
                    superOffpeak: { rate: 8, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.67 }
                },
                demand: { e: false }, asAt: '2026-12-07'
            },
            'Origin Solar Boost Variable (Evoenergy, Flat)': {
                rateType: 'flat', daily: 153.31, flat: 35.79, feedIn: 5, cl: 27.84, clock: 'local',
                feedInWindows: [{ rate: 10, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 5 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Boost Variable (Evoenergy, TOU)': {
                rateType: 'tou', daily: 153.02, feedIn: 5, cl: 27.84, clock: 'local',
                tou: {
                    peak: { rate: 47.67, windows: [
                        { start: '07:00', end: '09:00', days: ALL_DAYS },
                        { start: '17:00', end: '20:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 34.47, windows: [
                        { start: '09:00', end: '17:00', days: ALL_DAYS },
                        { start: '20:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 27.12 }
                },
                feedInWindows: [{ rate: 10, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 5 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Partner Plus (Evoenergy, Flat)': {
                rateType: 'flat', daily: 153.31, flat: 35.79, feedIn: 5, cl: 27.84, clock: 'local',
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 5 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Partner Plus (Evoenergy, TOU)': {
                rateType: 'tou', daily: 153.02, feedIn: 5, cl: 27.84, clock: 'local',
                tou: {
                    peak: { rate: 47.67, windows: [
                        { start: '07:00', end: '09:00', days: ALL_DAYS },
                        { start: '17:00', end: '20:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 34.47, windows: [
                        { start: '09:00', end: '17:00', days: ALL_DAYS },
                        { start: '20:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 27.12 }
                },
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 5 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Weekday Shift (Evoenergy, TOU)': {
                rateType: 'tou', daily: 105.71, feedIn: 5, cl: 20.44, clock: 'local',
                tou: {
                    superOffpeak: { rate: 14.77, windows: [{ start: '09:00', end: '17:00', days: WEEKDAYS }] },
                    offpeak: { rate: 29.59 }
                },
                demand: { e: false }, asAt: '2026-12-07'
            },
            'Origin Weekend Shift (Evoenergy, TOU)': {
                rateType: 'tou', daily: 105.71, feedIn: 5, cl: 20.9, clock: 'local',
                tou: {
                    peak: { rate: 32.01, windows: [{ start: '00:00', end: '23:59', days: WEEKDAYS }] },
                    offpeak: { rate: 15.98 }
                },
                demand: { e: false }, asAt: '2026-12-01'
            },
            'Red Energy Living Energy (010) (Evoenergy, Flat)': {
                rateType: 'flat', daily: 122.45, flat: 30.1, feedIn: 2.5, cl: 20.68,
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Red Energy Living Energy Saver (Evoenergy, TOU)': {
                rateType: 'tou', daily: 122.45, feedIn: 2.5, cl: 20.68, clock: 'local',
                tou: {
                    peak: { rate: 39.37, windows: [
                        { start: '07:00', end: '09:00', days: ALL_DAYS },
                        { start: '17:00', end: '20:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 29.73, windows: [
                        { start: '09:00', end: '17:00', days: ALL_DAYS },
                        { start: '20:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 25.01 }
                },
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Red Energy Wildlife (SunSoak) (Evoenergy, TOU)': {
                rateType: 'tou', daily: 122.45, feedIn: 2.5, cl: 20.68, clock: 'local',
                tou: {
                    peak: { rate: 41.79, windows: [
                        { start: '07:00', end: '09:00', days: ALL_DAYS },
                        { start: '17:00', end: '21:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 23.38, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    offpeak: { rate: 27.91 }
                },
                demand: { e: false }, asAt: '2026-12-15'
            }
            // END CDR-MANAGED ACT PLANS
        },
        NSW: {
            '2026-27 DMO (Ausgrid, Flat)': {
                rateType: 'flat', daily: 166.00, flat: 33.14, feedIn: 5.0, cl: 19.31,
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 DMO (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.00, feedIn: 5.0, cl: 19.31, clock: 'local',
                tou: {
                    peak: { rate: 60.20, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.04 }
                },
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 DMO (Endeavour, Flat)': {
                rateType: 'flat', daily: 185.00, flat: 33.73, feedIn: 5.0, cl: 20.64,
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 DMO (Endeavour, TOU)': {
                rateType: 'tou', daily: 185.00, feedIn: 5.0, cl: 20.64, clock: 'local',
                tou: {
                    peak: { rate: 46.57, windows: [{ start: '16:00', end: '20:00', days: ALL_DAYS }] },
                    shoulder: {
                        rate: 35.69,
                        windows: [
                            { start: '20:00', end: '10:00', days: ALL_DAYS },
                            { start: '14:00', end: '16:00', days: ALL_DAYS }
                        ]
                    },
                    offpeak: { rate: 12.35 }
                },
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 DMO (Essential Energy, Flat)': {
                rateType: 'flat', daily: 272.00, flat: 35.01, feedIn: 5.0, cl: 20.64,
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 DMO (Essential Energy, TOU)': {
                rateType: 'tou', daily: 272.00, feedIn: 5.0, cl: 20.64, clock: 'local',
                tou: {
                    peak: {
                        rate: 42.12,
                        windows: [
                            { start: '07:00', end: '10:00', days: ALL_DAYS },
                            { start: '15:00', end: '22:00', days: ALL_DAYS }
                        ]
                    },
                    offpeak: { rate: 24.15 }
                },
                demand: { e: false }, asAt: AS_AT
            },
            'AGL Night Saver EV (Ausgrid, TOU)': {
                rateType: 'tou', daily: 158.63, feedIn: 3.0, cl: 0, clock: 'local',
                tou: {
                    superOffpeak: { rate: 8.0, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    peak: { rate: 58.97, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 23.55 }
                },
                demand: { e: false }, asAt: '2026-12-28'
            },
            'AGL Battery Rewards Plan (Ausgrid, TOU)': {
                rateType: 'tou', daily: 167.44, feedIn: 3.0, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 57.18, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 22.84 }
                },
                feedInWindows: [{ rate: 28.0, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-12-28'
            },
            'Solar Sharer Offer (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.41, feedIn: 0, cl: 19.31, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 63.72, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 27.56 }
                },
                demand: { e: false }, asAt: AS_AT
            },
            'Solar Sharer Offer (Endeavour, TOU)': {
                rateType: 'tou', daily: 185.14, feedIn: 0, cl: 20.64, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 48.75, windows: [{ start: '16:00', end: '20:00', days: ALL_DAYS }] },
                    shoulder: {
                        rate: 37.53,
                        windows: [
                            { start: '20:00', end: '10:00', days: ALL_DAYS },
                            { start: '14:00', end: '16:00', days: ALL_DAYS }
                        ]
                    },
                    offpeak: { rate: 14.19 }
                },
                demand: { e: false }, asAt: SSO_AS_AT
            },
            'Solar Sharer Offer (Essential Energy, TOU)': {
                rateType: 'tou', daily: 272.22, feedIn: 0, cl: 20.64, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: {
                        rate: 45.57,
                        windows: [
                            { start: '07:00', end: '10:00', days: ALL_DAYS },
                            { start: '15:00', end: '22:00', days: ALL_DAYS }
                        ]
                    },
                    offpeak: { rate: 27.60 }
                },
                demand: { e: false }, asAt: SSO_AS_AT
            },
            // BEGIN CDR-MANAGED NSW PLANS (updated monthly by scripts/update-plans.js)
            '1st Energy 1st Home - Single (Ausgrid, Flat)': {
                rateType: 'flat', daily: 157.85, flat: 31.46, feedIn: 0.1, cl: 18.26, clock: 'local',
                feedInWindows: [{ rate: 1, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 5, overRate: 0.1 }],
                demand: { e: false }, asAt: '2026-10-14'
            },
            '1st Energy 1st Home - Single (Endeavour, Flat)': {
                rateType: 'flat', daily: 175.78, flat: 32.01, feedIn: 0.1, cl: 19.58, clock: 'local',
                feedInWindows: [{ rate: 1, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 5, overRate: 0.1 }],
                demand: { e: false }, asAt: '2026-10-14'
            },
            '1st Energy 1st Home - Single (Essential Energy, Flat)': {
                rateType: 'flat', daily: 258.5, flat: 33.22, feedIn: 0.1, cl: 18.81, clock: 'local',
                feedInWindows: [{ rate: 1, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 5, overRate: 0.1 }],
                demand: { e: false }, asAt: '2026-10-14'
            },
            '1st Energy 1st Quartz - Single (Ausgrid, Flat)': {
                rateType: 'flat', daily: 132.88, flat: 26.4, feedIn: 0.1, cl: 15.4, clock: 'local',
                feedInWindows: [{ rate: 1, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 5, overRate: 0.1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            '1st Energy 1st Quartz - Single (Endeavour, Flat)': {
                rateType: 'flat', daily: 148.06, flat: 26.95, feedIn: 0.1, cl: 16.5, clock: 'local',
                feedInWindows: [{ rate: 1, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 5, overRate: 0.1 }],
                demand: { e: false }, asAt: '2026-07-01'
            },
            '1st Energy 1st Quartz - Single (Essential Energy, Flat)': {
                rateType: 'flat', daily: 220.44, flat: 28.27, feedIn: 0.1, cl: 16.06, clock: 'local',
                feedInWindows: [{ rate: 1, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 5, overRate: 0.1 }],
                demand: { e: false }, asAt: '2026-07-01'
            },
            'ActewAGL Battery Saver (Endeavour, Flat)': {
                rateType: 'flat', daily: 185.13, flat: 33.73, feedIn: 4, cl: 20.64, clock: 'local',
                feedInWindows: [{ rate: 6, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 10, overRate: 4 }],
                demand: { e: false }, asAt: '2026-11-03'
            },
            'ActewAGL Battery Saver (Essential Energy, Flat)': {
                rateType: 'flat', daily: 272.22, flat: 35.01, feedIn: 4, cl: 19.89, clock: 'local',
                feedInWindows: [{ rate: 6, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 10, overRate: 4 }],
                demand: { e: false }, asAt: '2026-11-05'
            },
            'ActewAGL Home plan (Endeavour, Flat)': {
                rateType: 'flat', daily: 185.13, flat: 33.73, feedIn: 2.5, cl: 20.64,
                demand: { e: false }, asAt: '2026-11-03'
            },
            'ActewAGL Home plan (Essential Energy, Flat)': {
                rateType: 'flat', daily: 272.22, flat: 35.01, feedIn: 2.5, cl: 19.89,
                demand: { e: false }, asAt: '2026-11-05'
            },
            'ActewAGL My Connect-seasonal (Endeavour, TOU)': {
                rateType: 'tou', daily: 157.36, feedIn: 2.5, cl: 17.55, clock: 'local',
                tou: {
                    peak: { rate: 39.59, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 30.34, windows: [
                        { start: '14:00', end: '16:00', days: WEEKDAYS },
                        { start: '20:00', end: '00:00', days: WEEKDAYS },
                        { start: '00:00', end: '10:00', days: ALL_DAYS },
                        { start: '14:00', end: '00:00', days: WEEKENDS }
                    ] },
                    offpeak: { rate: 10.5 }
                },
                demand: { e: false }, asAt: '2026-11-03'
            },
            'ActewAGL Rewards - seasonal (Endeavour, TOU)': {
                rateType: 'tou', daily: 174.03, feedIn: 2.5, cl: 19.41, clock: 'local',
                tou: {
                    peak: { rate: 43.78, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 33.55, windows: [
                        { start: '14:00', end: '16:00', days: WEEKDAYS },
                        { start: '20:00', end: '00:00', days: WEEKDAYS },
                        { start: '00:00', end: '10:00', days: ALL_DAYS },
                        { start: '14:00', end: '00:00', days: WEEKENDS }
                    ] },
                    offpeak: { rate: 11.61 }
                },
                demand: { e: false }, asAt: '2026-11-03'
            },
            'ActewAGL Simple Saver (Endeavour, Flat)': {
                rateType: 'flat', daily: 132.55, flat: 32.89, feedIn: 2.5, cl: 18.58,
                demand: { e: false }, asAt: '2026-11-03'
            },
            'ActewAGL Solar Saver - single (Endeavour, Flat)': {
                rateType: 'flat', daily: 185.13, flat: 33.73, feedIn: 2, cl: 20.64, clock: 'local',
                feedInWindows: [{ rate: 5, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 15, overRate: 2 }],
                demand: { e: false }, asAt: '2026-11-03'
            },
            'AGL Netflix Plan (Ausgrid, Flat)': {
                rateType: 'flat', daily: 154.1, flat: 29.82, feedIn: 3, cl: 17.37,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Netflix Plan (Ausgrid, TOU)': {
                rateType: 'tou', daily: 163.44, feedIn: 3, cl: 17.37, clock: 'local',
                tou: {
                    peak: { rate: 54.18, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 21.63 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Netflix Plan (Endeavour, Flat)': {
                rateType: 'flat', daily: 171, flat: 30.35, feedIn: 3, cl: 18.58,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Netflix Plan (Endeavour, TOU)': {
                rateType: 'tou', daily: 171.12, feedIn: 3, cl: 18.58, clock: 'local',
                tou: {
                    peak: { rate: 41.91, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 11.11, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.12 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Netflix Plan (Essential Energy, Flat)': {
                rateType: 'flat', daily: 260.5, flat: 32.9, feedIn: 3, cl: 18.69,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Netflix Plan (Essential Energy, TOU)': {
                rateType: 'tou', daily: 260.5, feedIn: 3, cl: 18.69, clock: 'local',
                tou: {
                    peak: { rate: 39.59, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 22.69 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Seniors (Ausgrid, Flat)': {
                rateType: 'flat', daily: 142.91, flat: 28.49, feedIn: 3, cl: 16.6,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Seniors (Ausgrid, TOU)': {
                rateType: 'tou', daily: 151.58, feedIn: 3, cl: 16.6, clock: 'local',
                tou: {
                    peak: { rate: 51.77, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 20.67 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Seniors (Endeavour, Flat)': {
                rateType: 'flat', daily: 159.1, flat: 29, feedIn: 3, cl: 17.74,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Seniors (Endeavour, TOU)': {
                rateType: 'tou', daily: 159.21, feedIn: 3, cl: 17.74, clock: 'local',
                tou: {
                    peak: { rate: 40.05, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 10.62, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 30.69 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Seniors (Essential Energy, Flat)': {
                rateType: 'flat', daily: 244.99, flat: 31.5, feedIn: 3, cl: 17.9,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Seniors (Essential Energy, TOU)': {
                rateType: 'tou', daily: 244.99, feedIn: 3, cl: 17.9, clock: 'local',
                tou: {
                    peak: { rate: 37.91, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 21.73 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Smart Saver (Ausgrid, Flat)': {
                rateType: 'flat', daily: 149.57, flat: 29.82, feedIn: 3, cl: 17.37,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Smart Saver (Ausgrid, TOU)': {
                rateType: 'tou', daily: 158.63, feedIn: 3, cl: 17.37, clock: 'local',
                tou: {
                    peak: { rate: 54.18, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 21.63 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Smart Saver (Endeavour, Flat)': {
                rateType: 'flat', daily: 166.5, flat: 30.35, feedIn: 3, cl: 18.58,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Smart Saver (Endeavour, TOU)': {
                rateType: 'tou', daily: 166.62, feedIn: 3, cl: 18.58, clock: 'local',
                tou: {
                    peak: { rate: 41.91, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 11.11, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.12 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Smart Saver (Essential Energy, Flat)': {
                rateType: 'flat', daily: 255.88, flat: 32.9, feedIn: 3, cl: 18.69,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Smart Saver (Essential Energy, TOU)': {
                rateType: 'tou', daily: 255.88, feedIn: 3, cl: 18.69, clock: 'local',
                tou: {
                    peak: { rate: 39.59, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 22.69 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Solar Savers (Ausgrid, Flat)': {
                rateType: 'flat', daily: 166.18, flat: 33.13, feedIn: 3, cl: 19.31, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Solar Savers (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.26, feedIn: 3, cl: 19.31, clock: 'local',
                tou: {
                    peak: { rate: 60.19, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 24.04 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Solar Savers (Endeavour, Flat)': {
                rateType: 'flat', daily: 185, flat: 33.73, feedIn: 3, cl: 20.64, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Solar Savers (Endeavour, TOU)': {
                rateType: 'tou', daily: 185.13, feedIn: 3, cl: 20.64, clock: 'local',
                tou: {
                    peak: { rate: 46.56, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 12.34, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 35.68 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Solar Savers (Essential Energy, Flat)': {
                rateType: 'flat', daily: 272.21, flat: 35, feedIn: 3, cl: 19.89, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Solar Savers (Essential Energy, TOU)': {
                rateType: 'tou', daily: 272.21, feedIn: 3, cl: 19.89, clock: 'local',
                tou: {
                    peak: { rate: 42.11, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 24.13 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Solar Sharer (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.24, feedIn: 0, cl: 19.31, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 63.72, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 27.56 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Solar Sharer (Endeavour, TOU)': {
                rateType: 'tou', daily: 185.12, feedIn: 0, cl: 20.64, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 48.75, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    offpeak: { rate: 14.19 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Solar Sharer (Essential Energy, TOU)': {
                rateType: 'tou', daily: 272.22, feedIn: 0, cl: 19.89, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 45.57, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 27.6 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Standing Offer (Ausgrid, Flat)': {
                rateType: 'flat', daily: 166.19, flat: 33.14, feedIn: 0, cl: 19.31,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Standing Offer (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.26, feedIn: 0, cl: 19.31, clock: 'local',
                tou: {
                    peak: { rate: 60.2, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 24.04 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Standing Offer (Endeavour, Flat)': {
                rateType: 'flat', daily: 185, flat: 33.73, feedIn: 0, cl: 20.64,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Standing Offer (Endeavour, TOU)': {
                rateType: 'tou', daily: 185.13, feedIn: 0, cl: 20.64, clock: 'local',
                tou: {
                    peak: { rate: 46.57, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 12.35, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 35.69 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Standing Offer (Essential Energy, Flat)': {
                rateType: 'flat', daily: 272.22, flat: 35.01, feedIn: 0, cl: 19.89,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Standing Offer (Essential Energy, TOU)': {
                rateType: 'tou', daily: 272.22, feedIn: 0, cl: 19.89, clock: 'local',
                tou: {
                    peak: { rate: 42.12, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 24.14 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Three for Free (Ausgrid, TOU)': {
                rateType: 'tou', daily: 174.47, feedIn: 0, cl: 19.31, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 63.71, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 27.56 }
                },
                feedInWindows: [{ rate: 15, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Three for Free (Endeavour, TOU)': {
                rateType: 'tou', daily: 183.26, feedIn: 0, cl: 20.64, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 48.74, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    offpeak: { rate: 14.18 }
                },
                feedInWindows: [{ rate: 15, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Three for Free (Essential Energy, TOU)': {
                rateType: 'tou', daily: 269.49, feedIn: 0, cl: 19.89, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 45.56, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 27.59 }
                },
                feedInWindows: [{ rate: 15, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-12-09'
            },
            'CovaU Freedom (Ausgrid, Flat)': {
                rateType: 'flat', daily: 146.27, flat: 30.25, feedIn: 3, cl: 19.8,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU Freedom (Ausgrid, TOU)': {
                rateType: 'tou', daily: 145.73, feedIn: 3, cl: 19.8, clock: 'local',
                tou: {
                    peak: { rate: 54.61, windows: [{ start: '14:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 26.95, windows: [
                        { start: '07:00', end: '14:00', days: WEEKDAYS },
                        { start: '20:00', end: '22:00', days: WEEKDAYS },
                        { start: '07:00', end: '22:00', days: WEEKENDS }
                    ] },
                    offpeak: { rate: 22.96 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU Freedom (Endeavour, Flat)': {
                rateType: 'flat', daily: 163.2, flat: 30.8, feedIn: 3, cl: 24.2,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU Freedom (Essential Energy, Flat)': {
                rateType: 'flat', daily: 266.2, flat: 34.78, feedIn: 3, cl: 20.9,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU Freedom (Essential Energy, TOU)': {
                rateType: 'tou', daily: 262.9, feedIn: 3, cl: 20.9, clock: 'local',
                tou: {
                    peak: { rate: 42.11, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 23.69 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU SolarMax (Ausgrid, TOU)': {
                rateType: 'tou', daily: 152, feedIn: 5, cl: 0, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 50, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    superOffpeak: { rate: 16.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    peak: { rate: 61.39, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 28.02 }
                },
                feedInWindows: [{ rate: 15, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 30, overRate: 5 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU SolarMax (Endeavour, TOU)': {
                rateType: 'tou', daily: 167.99, feedIn: 5, cl: 0, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 50, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    superOffpeak: { rate: 16.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    peak: { rate: 46.31, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 38.53 }
                },
                feedInWindows: [{ rate: 15, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 30, overRate: 5 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU SolarMax (Essential Energy, TOU)': {
                rateType: 'tou', daily: 230, feedIn: 5, cl: 0, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 50, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    superOffpeak: { rate: 16.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    peak: { rate: 45.33, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 27.48 }
                },
                feedInWindows: [{ rate: 15, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 30, overRate: 5 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Balance Plan (Ausgrid, Flat)': {
                rateType: 'flat', daily: 159.58, flat: 31.81, feedIn: 3, cl: 18.54,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Balance Plan (Ausgrid, TOU)': {
                rateType: 'tou', daily: 169.35, feedIn: 3, cl: 18.54, clock: 'local',
                tou: {
                    peak: { rate: 56.74, windows: [
                        { start: '14:00', end: '20:00', days: WEEKDAYS, months: [1, 2, 3, 11, 12] },
                        { start: '17:00', end: '21:00', days: WEEKDAYS, months: [6, 7, 8] }
                    ] },
                    shoulder: { rate: 28.13, windows: [
                        { start: '07:00', end: '14:00', days: WEEKDAYS, months: [1, 2, 3, 11, 12] },
                        { start: '20:00', end: '22:00', days: WEEKDAYS, months: [1, 2, 3, 11, 12] },
                        { start: '07:00', end: '22:00', days: WEEKENDS, months: AUSGRID_SEASONS },
                        { start: '07:00', end: '22:00', days: ALL_DAYS, months: [4, 5, 9, 10] },
                        { start: '07:00', end: '17:00', days: WEEKDAYS, months: [6, 7, 8] },
                        { start: '21:00', end: '22:00', days: WEEKDAYS, months: [6, 7, 8] }
                    ] },
                    offpeak: { rate: 24.03 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Balance Plan (Endeavour, Flat)': {
                rateType: 'flat', daily: 177.73, flat: 32.37, feedIn: 3, cl: 19.82,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Balance Plan (Endeavour, TOU)': {
                rateType: 'tou', daily: 177.73, feedIn: 3, cl: 19.82, clock: 'local',
                tou: {
                    peak: { rate: 44.71, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 11.85, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 34.26 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Balance Plan (Essential Energy, Flat)': {
                rateType: 'flat', daily: 261.33, flat: 33.61, feedIn: 3, cl: 19.09,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Balance Plan (Essential Energy, TOU)': {
                rateType: 'tou', daily: 261.33, feedIn: 3, cl: 19.09, clock: 'local',
                tou: {
                    peak: { rate: 40.43, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 23.18 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Flexi Plan (Ausgrid, Flat)': {
                rateType: 'flat', daily: 136.31, flat: 27.17, feedIn: 3, cl: 15.83,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Flexi Plan (Ausgrid, TOU)': {
                rateType: 'tou', daily: 144.66, feedIn: 3, cl: 15.83, clock: 'local',
                tou: {
                    peak: { rate: 48.46, windows: [
                        { start: '14:00', end: '20:00', days: WEEKDAYS, months: [1, 2, 3, 11, 12] },
                        { start: '17:00', end: '21:00', days: WEEKDAYS, months: [6, 7, 8] }
                    ] },
                    shoulder: { rate: 24.03, windows: [
                        { start: '07:00', end: '14:00', days: WEEKDAYS, months: [1, 2, 3, 11, 12] },
                        { start: '20:00', end: '22:00', days: WEEKDAYS, months: [1, 2, 3, 11, 12] },
                        { start: '07:00', end: '22:00', days: WEEKENDS, months: AUSGRID_SEASONS },
                        { start: '07:00', end: '22:00', days: ALL_DAYS, months: [4, 5, 9, 10] },
                        { start: '07:00', end: '17:00', days: WEEKDAYS, months: [6, 7, 8] },
                        { start: '21:00', end: '22:00', days: WEEKDAYS, months: [6, 7, 8] }
                    ] },
                    offpeak: { rate: 20.53 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Flexi Plan (Endeavour, Flat)': {
                rateType: 'flat', daily: 151.81, flat: 27.65, feedIn: 3, cl: 16.93,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Flexi Plan (Endeavour, TOU)': {
                rateType: 'tou', daily: 151.81, feedIn: 3, cl: 16.93, clock: 'local',
                tou: {
                    peak: { rate: 38.19, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 10.12, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 29.27 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Flexi Plan (Essential Energy, Flat)': {
                rateType: 'flat', daily: 223.22, flat: 28.7, feedIn: 3, cl: 16.31,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia NSW Seniors (Ausgrid, Flat)': {
                rateType: 'flat', daily: 132.98, flat: 26.51, feedIn: 3, cl: 15.45,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia NSW Seniors (Ausgrid, TOU)': {
                rateType: 'tou', daily: 141.13, feedIn: 3, cl: 15.45, clock: 'local',
                tou: {
                    peak: { rate: 47.28, windows: [
                        { start: '14:00', end: '20:00', days: WEEKDAYS, months: [1, 2, 3, 11, 12] },
                        { start: '17:00', end: '21:00', days: WEEKDAYS, months: [6, 7, 8] }
                    ] },
                    shoulder: { rate: 23.44, windows: [
                        { start: '07:00', end: '14:00', days: WEEKDAYS, months: [1, 2, 3, 11, 12] },
                        { start: '20:00', end: '22:00', days: WEEKDAYS, months: [1, 2, 3, 11, 12] },
                        { start: '07:00', end: '22:00', days: WEEKENDS, months: AUSGRID_SEASONS },
                        { start: '07:00', end: '22:00', days: ALL_DAYS, months: [4, 5, 9, 10] },
                        { start: '07:00', end: '17:00', days: WEEKDAYS, months: [6, 7, 8] },
                        { start: '21:00', end: '22:00', days: WEEKDAYS, months: [6, 7, 8] }
                    ] },
                    offpeak: { rate: 20.02 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia NSW Seniors (Endeavour, Flat)': {
                rateType: 'flat', daily: 148.11, flat: 26.98, feedIn: 3, cl: 16.51,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia NSW Seniors (Endeavour, TOU)': {
                rateType: 'tou', daily: 148.11, feedIn: 3, cl: 16.51, clock: 'local',
                tou: {
                    peak: { rate: 37.26, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 9.88, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 28.55 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia NSW Seniors (Essential Energy, Flat)': {
                rateType: 'flat', daily: 217.77, flat: 28, feedIn: 3, cl: 15.91,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Rate Fix (Ausgrid, Flat)': {
                rateType: 'flat', daily: 151.27, flat: 30.15, feedIn: 3, cl: 17.57,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Rate Fix (Ausgrid, TOU)': {
                rateType: 'tou', daily: 160.53, feedIn: 3, cl: 17.57, clock: 'local',
                tou: {
                    peak: { rate: 53.78, windows: [
                        { start: '14:00', end: '20:00', days: WEEKDAYS, months: [1, 2, 3, 11, 12] },
                        { start: '17:00', end: '21:00', days: WEEKDAYS, months: [6, 7, 8] }
                    ] },
                    shoulder: { rate: 26.66, windows: [
                        { start: '07:00', end: '14:00', days: WEEKDAYS, months: [1, 2, 3, 11, 12] },
                        { start: '20:00', end: '22:00', days: WEEKDAYS, months: [1, 2, 3, 11, 12] },
                        { start: '07:00', end: '22:00', days: WEEKENDS, months: AUSGRID_SEASONS },
                        { start: '07:00', end: '22:00', days: ALL_DAYS, months: [4, 5, 9, 10] },
                        { start: '07:00', end: '17:00', days: WEEKDAYS, months: [6, 7, 8] },
                        { start: '21:00', end: '22:00', days: WEEKDAYS, months: [6, 7, 8] }
                    ] },
                    offpeak: { rate: 22.78 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Rate Fix (Endeavour, Flat)': {
                rateType: 'flat', daily: 168.47, flat: 30.68, feedIn: 3, cl: 18.79,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Rate Fix (Endeavour, TOU)': {
                rateType: 'tou', daily: 168.47, feedIn: 3, cl: 18.79, clock: 'local',
                tou: {
                    peak: { rate: 42.38, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 11.24, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.48 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Rate Fix (Essential Energy, Flat)': {
                rateType: 'flat', daily: 247.72, flat: 31.85, feedIn: 3, cl: 18.1,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Solar Max (Ausgrid, Flat)': {
                rateType: 'flat', daily: 166.23, flat: 33.13, feedIn: 3, cl: 19.31, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 10, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Solar Max (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.41, feedIn: 3, cl: 19.31, clock: 'local',
                tou: {
                    peak: { rate: 59.1, windows: [
                        { start: '14:00', end: '20:00', days: WEEKDAYS, months: [1, 2, 3, 11, 12] },
                        { start: '17:00', end: '21:00', days: WEEKDAYS, months: [6, 7, 8] }
                    ] },
                    shoulder: { rate: 29.3, windows: [
                        { start: '07:00', end: '14:00', days: WEEKDAYS, months: [1, 2, 3, 11, 12] },
                        { start: '20:00', end: '22:00', days: WEEKDAYS, months: [1, 2, 3, 11, 12] },
                        { start: '07:00', end: '22:00', days: WEEKENDS, months: AUSGRID_SEASONS },
                        { start: '07:00', end: '22:00', days: ALL_DAYS, months: [4, 5, 9, 10] },
                        { start: '07:00', end: '17:00', days: WEEKDAYS, months: [6, 7, 8] },
                        { start: '21:00', end: '22:00', days: WEEKDAYS, months: [6, 7, 8] }
                    ] },
                    offpeak: { rate: 25.03 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 10, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Solar Max (Endeavour, Flat)': {
                rateType: 'flat', daily: 185.13, flat: 33.72, feedIn: 3, cl: 20.64, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 10, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Solar Max (Endeavour, TOU)': {
                rateType: 'tou', daily: 185.13, feedIn: 3, cl: 20.64, clock: 'local',
                tou: {
                    peak: { rate: 46.57, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 12.35, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 35.69 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 10, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Solar Max (Essential Energy, Flat)': {
                rateType: 'flat', daily: 272.22, flat: 35.01, feedIn: 3, cl: 19.89, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 10, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Engie Everyday Elec (Ausgrid, Flat)': {
                rateType: 'flat', daily: 134.64, flat: 26.84, feedIn: 3, cl: 15.63,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Everyday Elec (Ausgrid, TOU)': {
                rateType: 'tou', daily: 142.89, feedIn: 3, cl: 15.63, clock: 'local',
                tou: {
                    peak: { rate: 48.76, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 19.47 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Everyday Elec (Endeavour, Flat)': {
                rateType: 'flat', daily: 149.96, flat: 27.32, feedIn: 3, cl: 16.72,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Everyday Elec (Endeavour, TOU)': {
                rateType: 'tou', daily: 149.96, feedIn: 3, cl: 16.72, clock: 'local',
                tou: {
                    peak: { rate: 34.41, windows: [{ start: '13:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 27.92, windows: [
                        { start: '07:00', end: '13:00', days: WEEKDAYS },
                        { start: '20:00', end: '22:00', days: WEEKDAYS }
                    ] },
                    offpeak: { rate: 22.58 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Everyday Elec (Essential Energy, Flat)': {
                rateType: 'flat', daily: 220.49, flat: 28.35, feedIn: 3, cl: 16.11,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Everyday Elec (Essential Energy, TOU)': {
                rateType: 'tou', daily: 220.49, feedIn: 3, cl: 16.11, clock: 'local',
                tou: {
                    peak: { rate: 34.11, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 19.55 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Movers Elec (Ausgrid, Flat)': {
                rateType: 'flat', daily: 152.92, flat: 30.48, feedIn: 3, cl: 17.75,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Movers Elec (Ausgrid, TOU)': {
                rateType: 'tou', daily: 162.29, feedIn: 3, cl: 17.75, clock: 'local',
                tou: {
                    peak: { rate: 55.38, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 22.11 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Movers Elec (Endeavour, Flat)': {
                rateType: 'flat', daily: 170.32, flat: 31.03, feedIn: 3, cl: 18.99,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Movers Elec (Endeavour, TOU)': {
                rateType: 'tou', daily: 170.32, feedIn: 3, cl: 18.99, clock: 'local',
                tou: {
                    peak: { rate: 39.08, windows: [{ start: '13:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 31.72, windows: [
                        { start: '07:00', end: '13:00', days: WEEKDAYS },
                        { start: '20:00', end: '22:00', days: WEEKDAYS }
                    ] },
                    offpeak: { rate: 25.64 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Movers Elec (Essential Energy, Flat)': {
                rateType: 'flat', daily: 250.43, flat: 32.2, feedIn: 3, cl: 18.3,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Movers Elec (Essential Energy, TOU)': {
                rateType: 'tou', daily: 250.43, feedIn: 3, cl: 18.3, clock: 'local',
                tou: {
                    peak: { rate: 38.74, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 22.2 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Seniors Elec (Ausgrid, Flat)': {
                rateType: 'flat', daily: 132.98, flat: 26.51, feedIn: 3, cl: 15.44,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Seniors Elec (Ausgrid, TOU)': {
                rateType: 'tou', daily: 141.13, feedIn: 3, cl: 15.44, clock: 'local',
                tou: {
                    peak: { rate: 48.15, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 19.23 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Seniors Elec (Endeavour, Flat)': {
                rateType: 'flat', daily: 148.1, flat: 26.98, feedIn: 3, cl: 16.51,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Seniors Elec (Endeavour, TOU)': {
                rateType: 'tou', daily: 148.1, feedIn: 3, cl: 16.51, clock: 'local',
                tou: {
                    peak: { rate: 33.99, windows: [{ start: '13:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 27.58, windows: [
                        { start: '07:00', end: '13:00', days: WEEKDAYS },
                        { start: '20:00', end: '22:00', days: WEEKDAYS }
                    ] },
                    offpeak: { rate: 22.3 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Seniors Elec (Essential Energy, Flat)': {
                rateType: 'flat', daily: 217.76, flat: 28, feedIn: 3, cl: 15.91,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Seniors Elec (Essential Energy, TOU)': {
                rateType: 'tou', daily: 217.76, feedIn: 3, cl: 15.91, clock: 'local',
                tou: {
                    peak: { rate: 33.69, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 19.31 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Solar Elec (Ausgrid, Flat)': {
                rateType: 'flat', daily: 166.22, flat: 33.13, feedIn: 3, cl: 19.29, clock: 'local',
                feedInWindows: [{ rate: 10, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Solar Elec (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.41, feedIn: 3, cl: 19.29, clock: 'local',
                tou: {
                    peak: { rate: 60.19, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 24.04 }
                },
                feedInWindows: [{ rate: 10, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Solar Elec (Endeavour, Flat)': {
                rateType: 'flat', daily: 185.13, flat: 33.73, feedIn: 3, cl: 20.64, clock: 'local',
                feedInWindows: [{ rate: 10, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Solar Elec (Endeavour, TOU)': {
                rateType: 'tou', daily: 185.13, feedIn: 3, cl: 20.64, clock: 'local',
                tou: {
                    peak: { rate: 42.48, windows: [{ start: '13:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 34.47, windows: [
                        { start: '07:00', end: '13:00', days: WEEKDAYS },
                        { start: '20:00', end: '22:00', days: WEEKDAYS }
                    ] },
                    offpeak: { rate: 27.87 }
                },
                feedInWindows: [{ rate: 10, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Solar Elec (Essential Energy, Flat)': {
                rateType: 'flat', daily: 272.21, flat: 35, feedIn: 3, cl: 19.89, clock: 'local',
                feedInWindows: [{ rate: 10, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Solar Elec (Essential Energy, TOU)': {
                rateType: 'tou', daily: 272.21, feedIn: 3, cl: 19.89, clock: 'local',
                tou: {
                    peak: { rate: 42.11, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 24.13 }
                },
                feedInWindows: [{ rate: 10, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Flipped Energy Anytime (Ausgrid, Flat)': {
                rateType: 'flat', daily: 121, flat: 29.15, feedIn: 2, cl: 0,
                demand: { e: false }, asAt: '2026-12-10'
            },
            'Flipped Energy Anytime (Endeavour, Flat)': {
                rateType: 'flat', daily: 126.5, flat: 27.72, feedIn: 2, cl: 18.7,
                demand: { e: false }, asAt: '2026-09-15'
            },
            'Flipped Energy Anytime (Essential Energy, Flat)': {
                rateType: 'flat', daily: 179.2, flat: 33.9, feedIn: 2, cl: 21.7,
                demand: { e: false }, asAt: '2026-09-15'
            },
            'Flipped Energy Freedom (Ausgrid, TOU)': {
                rateType: 'tou', daily: 119.9, feedIn: 2, cl: 18.15, clock: 'local',
                tou: {
                    peak: { rate: 50.7, windows: [{ start: '16:00', end: '20:00', days: ALL_DAYS }] },
                    shoulder: { rate: 27.06, windows: [{ start: '20:00', end: '08:00', days: ALL_DAYS }] },
                    offpeak: { rate: 18.7 }
                },
                demand: { e: false }, asAt: '2026-12-10'
            },
            'Flipped Energy Freedom (Endeavour, TOU)': {
                rateType: 'tou', daily: 110, feedIn: 2, cl: 22, clock: 'local',
                tou: {
                    peak: { rate: 40.7, windows: [{ start: '16:00', end: '20:00', days: ALL_DAYS }] },
                    shoulder: { rate: 30.8, windows: [{ start: '20:00', end: '08:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.8 }
                },
                demand: { e: false }, asAt: '2026-11-25'
            },
            'Flipped Energy Freedom (Essential Energy, TOU)': {
                rateType: 'tou', daily: 179.2, feedIn: 2, cl: 21.55, clock: 'local',
                tou: {
                    peak: { rate: 54.51, windows: [{ start: '16:00', end: '20:00', days: ALL_DAYS }] },
                    shoulder: { rate: 31.67, windows: [{ start: '20:00', end: '08:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.28 }
                },
                demand: { e: false }, asAt: '2026-09-15'
            },
            'GEE Energy Flat (Ausgrid, Flat)': {
                rateType: 'flat', daily: 121.9, flat: 29.9, feedIn: 0, cl: 17.9, clock: 'local',
                feedInWindows: [{ rate: 2.9, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 0 }],
                demand: { e: false }, asAt: '2026-12-18'
            },
            'GEE Energy Flat (Endeavour, Flat)': {
                rateType: 'flat', daily: 114.9, flat: 30.9, feedIn: 0, cl: 17.9, clock: 'local',
                feedInWindows: [{ rate: 2.9, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 0 }],
                demand: { e: false }, asAt: '2026-12-18'
            },
            'GEE Energy Flat (Essential Energy, Flat)': {
                rateType: 'flat', daily: 162.9, flat: 33.9, feedIn: 0, cl: 17.9, clock: 'local',
                feedInWindows: [{ rate: 2.9, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 0 }],
                demand: { e: false }, asAt: '2026-12-18'
            },
            'GEE Energy Flex (Ausgrid, TOU)': {
                rateType: 'tou', daily: 132.9, feedIn: 0, cl: 17.9, clock: 'local',
                tou: {
                    peak: { rate: 54.9, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 19.9 }
                },
                feedInWindows: [{ rate: 2.9, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 0 }],
                demand: { e: false }, asAt: '2026-12-18'
            },
            'GEE Energy Flex (Endeavour, TOU)': {
                rateType: 'tou', daily: 135.9, feedIn: 0, cl: 17.9, clock: 'local',
                tou: {
                    peak: { rate: 44.9, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    offpeak: { rate: 25.9 }
                },
                feedInWindows: [{ rate: 2.9, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 0 }],
                demand: { e: false }, asAt: '2026-12-18'
            },
            'GEE Energy Flex (Essential Energy, TOU)': {
                rateType: 'tou', daily: 192.9, feedIn: 0, cl: 17.9, clock: 'local',
                tou: {
                    peak: { rate: 39.9, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 19.9 }
                },
                feedInWindows: [{ rate: 2.9, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 0 }],
                demand: { e: false }, asAt: '2026-12-18'
            },
            'GEE Energy Soak (Ausgrid, TOU)': {
                rateType: 'tou', daily: 228.9, feedIn: 0, cl: 17.9, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 54.9, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 22.9 }
                },
                feedInWindows: [{ rate: 2.9, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 0 }],
                demand: { e: false }, asAt: '2026-12-18'
            },
            'GEE Energy Soak (Endeavour, TOU)': {
                rateType: 'tou', daily: 251.9, feedIn: 0, cl: 17.9, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 44.9, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    offpeak: { rate: 29.9 }
                },
                feedInWindows: [{ rate: 2.9, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 0 }],
                demand: { e: false }, asAt: '2026-12-18'
            },
            'GEE Energy Soak (Essential Energy, TOU)': {
                rateType: 'tou', daily: 317.9, feedIn: 0, cl: 17.9, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 39.9, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 25.9 }
                },
                feedInWindows: [{ rate: 2.9, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 0 }],
                demand: { e: false }, asAt: '2026-12-18'
            },
            'GloBird Four4Free (Ausgrid, TOU)': {
                rateType: 'tou', daily: 198, feedIn: 0, cl: 28.6, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 30, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 56.1, windows: [{ start: '16:00', end: '23:00', days: ALL_DAYS }] },
                    shoulder: { rate: 37.4, windows: [
                        { start: '15:00', end: '16:00', days: ALL_DAYS },
                        { start: '23:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '11:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 22 }
                },
                feedInWindows: [{ rate: 8, start: '16:00', end: '23:00', days: ALL_DAYS, capKwh: 30, overRate: 5 }],
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird Four4Free (Endeavour, TOU)': {
                rateType: 'tou', daily: 220, feedIn: 0, cl: 30.8, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 30, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 53.9, windows: [{ start: '16:00', end: '23:00', days: ALL_DAYS }] },
                    shoulder: { rate: 38.5, windows: [
                        { start: '15:00', end: '16:00', days: ALL_DAYS },
                        { start: '23:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '11:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 22 }
                },
                feedInWindows: [{ rate: 10, start: '16:00', end: '23:00', days: ALL_DAYS, capKwh: 30, overRate: 6 }],
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird Four4Free (Essential Energy, TOU)': {
                rateType: 'tou', daily: 297, feedIn: 0, cl: 30.8, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 30, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 59.4, windows: [{ start: '16:00', end: '23:00', days: ALL_DAYS }] },
                    shoulder: { rate: 41.8, windows: [
                        { start: '15:00', end: '16:00', days: ALL_DAYS },
                        { start: '23:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '11:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 22 }
                },
                feedInWindows: [{ rate: 10, start: '16:00', end: '23:00', days: ALL_DAYS, capKwh: 30, overRate: 6 }],
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird FreeLunch (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.41, feedIn: 0, cl: 19.31, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 63.72, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 27.56 }
                },
                demand: { e: false }, asAt: '2026-12-15'
            },
            'GloBird FreeLunch (Flexible) (Endeavour, TOU)': {
                rateType: 'tou', daily: 185.13, feedIn: 0, cl: 0, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 48.75, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    offpeak: { rate: 14.19 }
                },
                demand: { e: false }, asAt: '2026-12-15'
            },
            'GloBird FreeLunch (Flexible) (Essential Energy, TOU)': {
                rateType: 'tou', daily: 272.22, feedIn: 0, cl: 0, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 45.57, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 27.6 }
                },
                demand: { e: false }, asAt: '2026-12-15'
            },
            'GloBird FullHouse (Ausgrid, TOU)': {
                rateType: 'tou', daily: 149.6, feedIn: 3, cl: 19.25, clock: 'local',
                tou: {
                    peak: { rate: 50.6, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 26.73 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird FullHouse (Endeavour, TOU)': {
                rateType: 'tou', daily: 165, feedIn: 3, cl: 21.78, clock: 'local',
                tou: {
                    peak: { rate: 48.95, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    offpeak: { rate: 32.34 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird FullHouse (Essential Energy, TOU)': {
                rateType: 'tou', daily: 236.5, feedIn: 3, cl: 21.23, clock: 'local',
                tou: {
                    peak: { rate: 45.65, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 26.51 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird GloHome (Ausgrid, TOU)': {
                rateType: 'tou', daily: 149.6, feedIn: 3, cl: 19.58, clock: 'local',
                tou: {
                    peak: { rate: 52.8, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 27.06 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird GloHome (Endeavour, TOU)': {
                rateType: 'tou', daily: 165, feedIn: 3, cl: 22.44, clock: 'local',
                tou: {
                    peak: { rate: 51.7, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    offpeak: { rate: 32.89 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird GloHome (Essential Energy, TOU)': {
                rateType: 'tou', daily: 237.6, feedIn: 3, cl: 21.67, clock: 'local',
                tou: {
                    peak: { rate: 47.3, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 26.95 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird SolarPlus (Ausgrid, TOU)': {
                rateType: 'tou', daily: 156.2, feedIn: 3, cl: 26.18, clock: 'local',
                tou: {
                    peak: { rate: 59.4, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 33.66 }
                },
                feedInWindows: [{ rate: 10, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird SolarPlus (Endeavour, TOU)': {
                rateType: 'tou', daily: 171.6, feedIn: 3, cl: 29.04, clock: 'local',
                tou: {
                    peak: { rate: 58.3, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    offpeak: { rate: 39.49 }
                },
                feedInWindows: [{ rate: 10, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird SolarPlus (Essential Energy, TOU)': {
                rateType: 'tou', daily: 244.2, feedIn: 3, cl: 28.27, clock: 'local',
                tou: {
                    peak: { rate: 53.9, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 33.55 }
                },
                feedInWindows: [{ rate: 10, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird UltraEasy (Ausgrid, TOU)': {
                rateType: 'tou', daily: 152.9, feedIn: 3, cl: 20.68, clock: 'local',
                tou: {
                    peak: { rate: 53.9, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 28.16 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird UltraEasy (Endeavour, TOU)': {
                rateType: 'tou', daily: 168.3, feedIn: 3, cl: 23.54, clock: 'local',
                tou: {
                    peak: { rate: 52.8, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    offpeak: { rate: 33.99 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird UltraEasy (Essential Energy, TOU)': {
                rateType: 'tou', daily: 240.9, feedIn: 3, cl: 22.77, clock: 'local',
                tou: {
                    peak: { rate: 48.4, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 28.05 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            },
            'Kogan Basic (Ausgrid, Flat)': {
                rateType: 'flat', daily: 166.23, flat: 33.14, feedIn: 1, cl: 19.31,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan Basic (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.41, feedIn: 1, cl: 19.31, clock: 'local',
                tou: {
                    peak: { rate: 60.2, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 24.04 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan Basic (Endeavour, Flat)': {
                rateType: 'flat', daily: 185.13, flat: 33.73, feedIn: 1, cl: 20.64,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan Basic (Endeavour, TOU)': {
                rateType: 'tou', daily: 185.13, feedIn: 1, cl: 20.64, clock: 'local',
                tou: {
                    peak: { rate: 46.57, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 12.35, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 35.69 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan Basic (Essential Energy, Flat)': {
                rateType: 'flat', daily: 272.22, flat: 35.01, feedIn: 1, cl: 19.89,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan Basic (Essential Energy, TOU)': {
                rateType: 'tou', daily: 198.08, feedIn: 1, cl: 19.89, clock: 'local',
                tou: {
                    peak: { rate: 52.01, windows: [{ start: '17:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 47.86, windows: [
                        { start: '07:00', end: '17:00', days: WEEKDAYS },
                        { start: '20:00', end: '22:00', days: WEEKDAYS }
                    ] },
                    offpeak: { rate: 28.82 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan Solar Sharer (Ausgrid, TOU)': {
                rateType: 'tou', daily: 170.71, feedIn: 1, cl: 19.31, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 63.72, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 27.56 }
                },
                demand: { e: false }, asAt: '2026-12-10'
            },
            'Kogan Solar Sharer (Endeavour, TOU)': {
                rateType: 'tou', daily: 179.63, feedIn: 1, cl: 20.64, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 48.75, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    offpeak: { rate: 14.19 }
                },
                demand: { e: false }, asAt: '2026-12-10'
            },
            'Kogan Solar Sharer (Essential Energy, TOU)': {
                rateType: 'tou', daily: 266.72, feedIn: 1, cl: 19.89, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 45.57, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 27.6 }
                },
                demand: { e: false }, asAt: '2026-12-10'
            },
            'Kogan with free FIRST (Ausgrid, Flat)': {
                rateType: 'flat', daily: 98.8, flat: 31.56, feedIn: 1, cl: 16.18,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan with free FIRST (Ausgrid, TOU)': {
                rateType: 'tou', daily: 109.19, feedIn: 1, cl: 16.18, clock: 'local',
                tou: {
                    peak: { rate: 57.24, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 22.86 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan with free FIRST (Endeavour, Flat)': {
                rateType: 'flat', daily: 105.12, flat: 32.24, feedIn: 1, cl: 17.41,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan with free FIRST (Endeavour, TOU)': {
                rateType: 'tou', daily: 105.42, feedIn: 1, cl: 17.41, clock: 'local',
                tou: {
                    peak: { rate: 44.51, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 11.8, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 34.11 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan with free FIRST (Essential Energy, Flat)': {
                rateType: 'flat', daily: 198.6, flat: 33.54, feedIn: 1, cl: 17.32,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan with free FIRST (Essential Energy, TOU)': {
                rateType: 'tou', daily: 172.66, feedIn: 1, cl: 17.32, clock: 'local',
                tou: {
                    peak: { rate: 48.69, windows: [
                        { start: '07:00', end: '09:00', days: WEEKDAYS },
                        { start: '17:00', end: '20:00', days: WEEKDAYS }
                    ] },
                    shoulder: { rate: 41.72, windows: [
                        { start: '09:00', end: '17:00', days: WEEKDAYS },
                        { start: '20:00', end: '22:00', days: WEEKDAYS }
                    ] },
                    offpeak: { rate: 25.35 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Basic (Ausgrid, Flat)': {
                rateType: 'flat', daily: 166.21, flat: 33.14, feedIn: 3, cl: 19.29,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Basic (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.33, feedIn: 3, cl: 19.29, clock: 'local',
                tou: {
                    peak: { rate: 60.14, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 24.04 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Basic (Endeavour, Flat)': {
                rateType: 'flat', daily: 185.13, flat: 33.72, feedIn: 3, cl: 20.64,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Basic (Endeavour, TOU)': {
                rateType: 'tou', daily: 185.13, feedIn: 3, cl: 20.64, clock: 'local',
                tou: {
                    peak: { rate: 46.57, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 12.35, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 35.69 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Basic (Essential Energy, Flat)': {
                rateType: 'flat', daily: 272.22, flat: 35.01, feedIn: 3, cl: 19.89,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Basic (Essential Energy, TOU)': {
                rateType: 'tou', daily: 272.22, feedIn: 3, cl: 19.89, clock: 'local',
                tou: {
                    peak: { rate: 42.12, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 24.14 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Battery Charge (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.41, feedIn: 3, cl: 20.73, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 49.4, windows: [
                        { start: '16:00', end: '22:00', days: ALL_DAYS },
                        { start: '06:00', end: '09:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 33.21, windows: [
                        { start: '09:00', end: '11:00', days: ALL_DAYS },
                        { start: '15:00', end: '16:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 36.3 }
                },
                feedInWindows: [{ rate: 11, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 10, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-27'
            },
            'Origin Battery Charge (Endeavour, TOU)': {
                rateType: 'tou', daily: 185.14, feedIn: 3, cl: 22.19, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 52.25, windows: [
                        { start: '16:00', end: '22:00', days: ALL_DAYS },
                        { start: '06:00', end: '09:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 33.93, windows: [
                        { start: '09:00', end: '11:00', days: ALL_DAYS },
                        { start: '15:00', end: '16:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 36.9 }
                },
                feedInWindows: [{ rate: 11, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 10, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-27'
            },
            'Origin Battery Charge (Essential Energy, TOU)': {
                rateType: 'tou', daily: 272.22, feedIn: 3, cl: 21.38, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 52.73, windows: [
                        { start: '16:00', end: '22:00', days: ALL_DAYS },
                        { start: '06:00', end: '09:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 31.77, windows: [
                        { start: '09:00', end: '11:00', days: ALL_DAYS },
                        { start: '15:00', end: '16:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 37.6 }
                },
                feedInWindows: [{ rate: 11, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 10, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-27'
            },
            'Origin Battery Earner (Ausgrid, TOU)': {
                rateType: 'tou', daily: 139.04, feedIn: 3, cl: 19.29, clock: 'local',
                tou: {
                    peak: { rate: 54.01, windows: [{ start: '17:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 29.81 }
                },
                feedInWindows: [{ rate: 29, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-10-27'
            },
            'Origin Battery Earner (Endeavour, TOU)': {
                rateType: 'tou', daily: 146.96, feedIn: 3, cl: 20.64, clock: 'local',
                tou: {
                    peak: { rate: 55.44, windows: [{ start: '17:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 30.36 }
                },
                feedInWindows: [{ rate: 29, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-10-27'
            },
            'Origin Battery Earner (Essential Energy, TOU)': {
                rateType: 'tou', daily: 234.96, feedIn: 3, cl: 19.89, clock: 'local',
                tou: {
                    peak: { rate: 56.76, windows: [{ start: '17:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 29.92 }
                },
                feedInWindows: [{ rate: 29, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-10-27'
            },
            'Origin Everyday Rewards (Ausgrid, Flat)': {
                rateType: 'flat', daily: 156.23, flat: 31.15, feedIn: 3, cl: 18.13,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Everyday Rewards (Ausgrid, TOU)': {
                rateType: 'tou', daily: 165.75, feedIn: 3, cl: 18.13, clock: 'local',
                tou: {
                    peak: { rate: 56.53, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 22.59 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Everyday Rewards (Endeavour, Flat)': {
                rateType: 'flat', daily: 177.73, flat: 32.37, feedIn: 3, cl: 19.82,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Everyday Rewards (Endeavour, TOU)': {
                rateType: 'tou', daily: 177.73, feedIn: 3, cl: 19.82, clock: 'local',
                tou: {
                    peak: { rate: 44.7, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 11.86, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 34.27 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Everyday Rewards (Essential Energy, Flat)': {
                rateType: 'flat', daily: 261.33, flat: 33.6, feedIn: 3, cl: 19.1,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Everyday Rewards (Essential Energy, TOU)': {
                rateType: 'tou', daily: 261.33, feedIn: 3, cl: 19.1, clock: 'local',
                tou: {
                    peak: { rate: 40.44, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 23.18 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (Ausgrid, Flat)': {
                rateType: 'flat', daily: 149.59, flat: 29.82, feedIn: 3, cl: 17.36,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (Ausgrid, TOU)': {
                rateType: 'tou', daily: 158.7, feedIn: 3, cl: 17.36, clock: 'local',
                tou: {
                    peak: { rate: 54.12, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 21.64 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (Endeavour, Flat)': {
                rateType: 'flat', daily: 170.32, flat: 31.02, feedIn: 3, cl: 19,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (Endeavour, TOU)': {
                rateType: 'tou', daily: 170.32, feedIn: 3, cl: 19, clock: 'local',
                tou: {
                    peak: { rate: 42.85, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 11.36, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.84 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (Essential Energy, Flat)': {
                rateType: 'flat', daily: 250.44, flat: 32.21, feedIn: 3, cl: 18.29,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (Essential Energy, TOU)': {
                rateType: 'tou', daily: 250.44, feedIn: 3, cl: 18.29, clock: 'local',
                tou: {
                    peak: { rate: 38.75, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 22.21 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Night Shift (Ausgrid, TOU)': {
                rateType: 'tou', daily: 158.73, feedIn: 3, cl: 17.42, clock: 'local',
                tou: {
                    superOffpeak: { rate: 8, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 33.11 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Night Shift (Endeavour, TOU)': {
                rateType: 'tou', daily: 170.28, feedIn: 3, cl: 19.06, clock: 'local',
                tou: {
                    superOffpeak: { rate: 8, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 35.2 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Night Shift (Essential Energy, TOU)': {
                rateType: 'tou', daily: 250.47, feedIn: 3, cl: 18.38, clock: 'local',
                tou: {
                    superOffpeak: { rate: 8, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 35.53 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Boost Variable (Ausgrid, Flat)': {
                rateType: 'flat', daily: 166.21, flat: 33.14, feedIn: 3, cl: 19.29, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Boost Variable (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.33, feedIn: 3, cl: 19.29, clock: 'local',
                tou: {
                    peak: { rate: 60.14, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 24.04 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Boost Variable (Endeavour, Flat)': {
                rateType: 'flat', daily: 185.13, flat: 33.72, feedIn: 3, cl: 20.64, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Boost Variable (Endeavour, TOU)': {
                rateType: 'tou', daily: 185.13, feedIn: 3, cl: 20.64, clock: 'local',
                tou: {
                    peak: { rate: 46.57, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 12.35, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 35.69 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Boost Variable (Essential Energy, Flat)': {
                rateType: 'flat', daily: 272.22, flat: 35.01, feedIn: 3, cl: 19.89, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Boost Variable (Essential Energy, TOU)': {
                rateType: 'tou', daily: 272.22, feedIn: 3, cl: 19.89, clock: 'local',
                tou: {
                    peak: { rate: 42.12, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 24.14 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Partner Plus (Ausgrid, Flat)': {
                rateType: 'flat', daily: 166.21, flat: 33.14, feedIn: 3, cl: 19.29, clock: 'local',
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Partner Plus (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.33, feedIn: 3, cl: 19.29, clock: 'local',
                tou: {
                    peak: { rate: 60.14, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 24.04 }
                },
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Partner Plus (Endeavour, Flat)': {
                rateType: 'flat', daily: 185.13, flat: 33.72, feedIn: 3, cl: 20.64, clock: 'local',
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Partner Plus (Endeavour, TOU)': {
                rateType: 'tou', daily: 185.13, feedIn: 3, cl: 20.64, clock: 'local',
                tou: {
                    peak: { rate: 46.57, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 12.35, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 35.69 }
                },
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Partner Plus (Essential Energy, Flat)': {
                rateType: 'flat', daily: 272.22, flat: 35.01, feedIn: 3, cl: 19.89, clock: 'local',
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Partner Plus (Essential Energy, TOU)': {
                rateType: 'tou', daily: 272.22, feedIn: 3, cl: 19.89, clock: 'local',
                tou: {
                    peak: { rate: 42.12, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 24.14 }
                },
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Weekday Shift (Ausgrid, TOU)': {
                rateType: 'tou', daily: 158.73, feedIn: 3, cl: 16.79, clock: 'local',
                tou: {
                    superOffpeak: { rate: 15.67, windows: [{ start: '09:00', end: '17:00', days: WEEKDAYS }] },
                    offpeak: { rate: 31.35 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Weekday Shift (Endeavour, TOU)': {
                rateType: 'tou', daily: 170.28, feedIn: 3, cl: 18.42, clock: 'local',
                tou: {
                    superOffpeak: { rate: 16.98, windows: [{ start: '09:00', end: '17:00', days: WEEKDAYS }] },
                    offpeak: { rate: 33.99 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Weekday Shift (Essential Energy, TOU)': {
                rateType: 'tou', daily: 250.47, feedIn: 3, cl: 17.55, clock: 'local',
                tou: {
                    superOffpeak: { rate: 16.39, windows: [{ start: '09:00', end: '17:00', days: WEEKDAYS }] },
                    offpeak: { rate: 32.78 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Weekend Shift (Ausgrid, TOU)': {
                rateType: 'tou', daily: 158.73, feedIn: 3, cl: 17.22, clock: 'local',
                tou: {
                    peak: { rate: 33.22, windows: [{ start: '00:00', end: '23:59', days: WEEKDAYS }] },
                    offpeak: { rate: 16.61 }
                },
                demand: { e: false }, asAt: '2026-12-01'
            },
            'Origin Weekend Shift (Endeavour, TOU)': {
                rateType: 'tou', daily: 170.28, feedIn: 3, cl: 19.06, clock: 'local',
                tou: {
                    peak: { rate: 36.19, windows: [{ start: '00:00', end: '23:59', days: WEEKDAYS }] },
                    offpeak: { rate: 18.08 }
                },
                demand: { e: false }, asAt: '2026-12-01'
            },
            'Origin Weekend Shift (Essential Energy, TOU)': {
                rateType: 'tou', daily: 250.47, feedIn: 3, cl: 18.1, clock: 'local',
                tou: {
                    peak: { rate: 35.2, windows: [{ start: '00:00', end: '23:59', days: WEEKDAYS }] },
                    offpeak: { rate: 17.6 }
                },
                demand: { e: false }, asAt: '2026-12-01'
            },
            'OVO The EV Plan (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.32, feedIn: 1, cl: 19.31, clock: 'local',
                tou: {
                    superOffpeak: { rate: 4.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    peak: { rate: 60.19, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 24.04 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The EV Plan (Endeavour, TOU)': {
                rateType: 'tou', daily: 194.27, feedIn: 1, cl: 21.67, clock: 'local',
                tou: {
                    superOffpeak: { rate: 4.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 35.41 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The EV Plan (Essential Energy, TOU)': {
                rateType: 'tou', daily: 272.21, feedIn: 1, cl: 19.89, clock: 'local',
                tou: {
                    superOffpeak: { rate: 4.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    peak: { rate: 42.11, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 24.13 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The Free 4 Plan (Ausgrid, TOU)': {
                rateType: 'tou', daily: 206.29, feedIn: 1, cl: 19.31, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 63.21, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 25.23 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The Free 4 Plan (Endeavour, TOU)': {
                rateType: 'tou', daily: 216.47, feedIn: 1, cl: 20.64, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 36.42, windows: [
                        { start: '00:00', end: '11:00', days: ALL_DAYS },
                        { start: '15:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 36.42 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The Free 4 Plan (Essential Energy, TOU)': {
                rateType: 'tou', daily: 318.48, feedIn: 1, cl: 19.89, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 42.11, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 24.13 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The One Plan (Ausgrid, Flat)': {
                rateType: 'flat', daily: 132.96, flat: 29.49, feedIn: 3, cl: 19.31,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The One Plan (Ausgrid, TOU)': {
                rateType: 'tou', daily: 141.05, feedIn: 3, cl: 19.31, clock: 'local',
                tou: {
                    peak: { rate: 53.57, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 21.38 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The One Plan (Endeavour, Flat)': {
                rateType: 'flat', daily: 148.02, flat: 30.69, feedIn: 3, cl: 20.64,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The One Plan (Endeavour, TOU)': {
                rateType: 'tou', daily: 148.1, feedIn: 3, cl: 20.64, clock: 'local',
                tou: {
                    peak: { rate: 42.37, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 11.23, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.47 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The One Plan (Essential Energy, Flat)': {
                rateType: 'flat', daily: 217.77, flat: 30.8, feedIn: 3, cl: 19.89,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The One Plan (Essential Energy, TOU)': {
                rateType: 'tou', daily: 217.77, feedIn: 3, cl: 19.89, clock: 'local',
                tou: {
                    peak: { rate: 37.06, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 21.24 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Power House (Ausgrid, Flat)': {
                rateType: 'flat', daily: 98.8, flat: 31.56, feedIn: 1, cl: 16.18,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Power House (Ausgrid, TOU)': {
                rateType: 'tou', daily: 109.19, feedIn: 1, cl: 16.18, clock: 'local',
                tou: {
                    peak: { rate: 57.24, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 22.86 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Power House (Endeavour, Flat)': {
                rateType: 'flat', daily: 105.12, flat: 32.24, feedIn: 1, cl: 17.41,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Power House (Endeavour, TOU)': {
                rateType: 'tou', daily: 105.42, feedIn: 1, cl: 17.41, clock: 'local',
                tou: {
                    peak: { rate: 44.51, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 11.8, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 34.11 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Power House (Essential Energy, Flat)': {
                rateType: 'flat', daily: 198.6, flat: 33.54, feedIn: 1, cl: 17.32,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Power House (Essential Energy, TOU)': {
                rateType: 'tou', daily: 172.66, feedIn: 1, cl: 17.32, clock: 'local',
                tou: {
                    peak: { rate: 48.69, windows: [
                        { start: '07:00', end: '09:00', days: WEEKDAYS },
                        { start: '17:00', end: '20:00', days: WEEKDAYS }
                    ] },
                    shoulder: { rate: 41.72, windows: [
                        { start: '09:00', end: '17:00', days: WEEKDAYS },
                        { start: '20:00', end: '22:00', days: WEEKDAYS }
                    ] },
                    offpeak: { rate: 25.35 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Solar Sharer (Ausgrid, TOU)': {
                rateType: 'tou', daily: 170.71, feedIn: 1, cl: 19.31, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 63.72, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 27.56 }
                },
                demand: { e: false }, asAt: '2026-12-10'
            },
            'Powershop Solar Sharer (Endeavour, TOU)': {
                rateType: 'tou', daily: 179.63, feedIn: 1, cl: 20.64, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 48.75, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    offpeak: { rate: 14.19 }
                },
                demand: { e: false }, asAt: '2026-12-10'
            },
            'Powershop Solar Sharer (Essential Energy, TOU)': {
                rateType: 'tou', daily: 266.72, feedIn: 1, cl: 19.89, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 45.57, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 27.6 }
                },
                demand: { e: false }, asAt: '2026-12-10'
            },
            'Powershop Switch Saver (Ausgrid, Flat)': {
                rateType: 'flat', daily: 111.21, flat: 35.53, feedIn: 1, cl: 16.18,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Switch Saver (Ausgrid, TOU)': {
                rateType: 'tou', daily: 122.96, feedIn: 1, cl: 16.18, clock: 'local',
                tou: {
                    peak: { rate: 64.46, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 25.74 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Switch Saver (Endeavour, Flat)': {
                rateType: 'flat', daily: 115.83, flat: 35.52, feedIn: 1, cl: 17.41,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Switch Saver (Endeavour, TOU)': {
                rateType: 'tou', daily: 116.2, feedIn: 1, cl: 17.41, clock: 'local',
                tou: {
                    peak: { rate: 49.06, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 13.01, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 37.6 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Switch Saver (Essential Energy, Flat)': {
                rateType: 'flat', daily: 216.11, flat: 36.5, feedIn: 1, cl: 17.32,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Switch Saver (Essential Energy, TOU)': {
                rateType: 'tou', daily: 188.34, feedIn: 1, cl: 17.32, clock: 'local',
                tou: {
                    peak: { rate: 53.11, windows: [
                        { start: '07:00', end: '09:00', days: WEEKDAYS },
                        { start: '17:00', end: '20:00', days: WEEKDAYS }
                    ] },
                    shoulder: { rate: 45.51, windows: [
                        { start: '09:00', end: '17:00', days: WEEKDAYS },
                        { start: '20:00', end: '22:00', days: WEEKDAYS }
                    ] },
                    offpeak: { rate: 27.65 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Red Energy Living Energy Saver (Ausgrid, Flat)': {
                rateType: 'flat', daily: 134.75, flat: 28.12, feedIn: 2.5, cl: 17.33,
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Red Energy Living Energy Saver (Ausgrid, TOU)': {
                rateType: 'tou', daily: 128.15, feedIn: 2.5, cl: 17.33, clock: 'local',
                tou: {
                    peak: { rate: 46.99, windows: [{ start: '14:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 30.7, windows: [
                        { start: '07:00', end: '14:00', days: WEEKDAYS },
                        { start: '20:00', end: '22:00', days: WEEKDAYS },
                        { start: '07:00', end: '22:00', days: WEEKENDS }
                    ] },
                    offpeak: { rate: 21.05 }
                },
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Red Energy Living Energy Saver (Endeavour, Flat)': {
                rateType: 'flat', daily: 154.8, flat: 29.55, feedIn: 2.5, cl: 20.02,
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Red Energy Living Energy Saver (Endeavour, TOU)': {
                rateType: 'tou', daily: 129.03, feedIn: 2.5, cl: 20.02, clock: 'local',
                tou: {
                    peak: { rate: 40.28, windows: [{ start: '13:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 30.4, windows: [
                        { start: '07:00', end: '13:00', days: WEEKDAYS },
                        { start: '20:00', end: '22:00', days: WEEKDAYS },
                        { start: '07:00', end: '22:00', days: WEEKENDS }
                    ] },
                    offpeak: { rate: 25.65 }
                },
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Red Energy Living Energy Saver (Essential Energy, Flat)': {
                rateType: 'flat', daily: 213.4, flat: 28.91, feedIn: 2.5, cl: 18.43,
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Red Energy Living Energy Saver (Essential Energy, TOU)': {
                rateType: 'tou', daily: 214.5, feedIn: 2.5, cl: 18.43, clock: 'local',
                tou: {
                    peak: { rate: 43.71, windows: [
                        { start: '07:00', end: '09:00', days: WEEKDAYS },
                        { start: '17:00', end: '20:00', days: WEEKDAYS }
                    ] },
                    shoulder: { rate: 26.48, windows: [
                        { start: '09:00', end: '17:00', days: WEEKDAYS },
                        { start: '20:00', end: '22:00', days: WEEKDAYS }
                    ] },
                    offpeak: { rate: 22.51 }
                },
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Red Energy Wildlife (SunSoak) (Essential Energy, TOU)': {
                rateType: 'tou', daily: 214.5, feedIn: 15.4, cl: 18.43, clock: 'local',
                tou: {
                    peak: { rate: 39.64, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 17.49 }
                },
                feedInWindows: [
                    { rate: 2.5, start: '15:00', end: '17:00', days: ALL_DAYS },
                    { rate: 2.5, start: '20:00', end: '10:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Sumo Static (Ausgrid, Flat)': {
                rateType: 'flat', daily: 157.91, flat: 31.47, feedIn: 0, cl: 18.34, clock: 'local',
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-11-19'
            },
            'Sumo Static (Ausgrid, TOU)': {
                rateType: 'tou', daily: 167.59, feedIn: 0, cl: 18.34, clock: 'local',
                tou: {
                    peak: { rate: 57.18, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 22.84 }
                },
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-11-19'
            },
            'Sumo Static (Endeavour, Flat)': {
                rateType: 'flat', daily: 175.87, flat: 32.04, feedIn: 0, cl: 19.6, clock: 'local',
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-11-19'
            },
            'Sumo Static (Endeavour, TOU)': {
                rateType: 'tou', daily: 175.87, feedIn: 0, cl: 19.6, clock: 'local',
                tou: {
                    peak: { rate: 44.23, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 11.73, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 33.9 }
                },
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-11-19'
            },
            'Sumo Static (Essential Energy, Flat)': {
                rateType: 'flat', daily: 258.6, flat: 33.25, feedIn: 0, cl: 18.9, clock: 'local',
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-11-19'
            },
            'Sumo Static (Essential Energy, TOU)': {
                rateType: 'tou', daily: 258.6, feedIn: 0, cl: 18.9, clock: 'local',
                tou: {
                    peak: { rate: 40.01, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 22.92 }
                },
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-11-19'
            },
            'Sumo Summer Saver (Ausgrid, Flat)': {
                rateType: 'flat', daily: 86.31, flat: 27.98, feedIn: 0, cl: 14.95,
                demand: { e: false }, asAt: '2026-12-16'
            },
            'Sumo Summer Saver (Ausgrid, TOU)': {
                rateType: 'tou', daily: 89.75, feedIn: 0, cl: 14.95, clock: 'local',
                tou: {
                    peak: { rate: 42.47, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 23.1 }
                },
                demand: { e: false }, asAt: '2026-12-16'
            },
            'Sumo Summer Saver (Endeavour, Flat)': {
                rateType: 'flat', daily: 101.76, flat: 27.94, feedIn: 0, cl: 17.02,
                demand: { e: false }, asAt: '2026-12-16'
            },
            'Sumo Summer Saver (Endeavour, TOU)': {
                rateType: 'tou', daily: 115.17, feedIn: 0, cl: 17.02, clock: 'local',
                tou: {
                    peak: { rate: 33.68, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 28.61, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 26.87 }
                },
                demand: { e: false }, asAt: '2026-12-16'
            },
            'Sumo Summer Saver (Essential Energy, Flat)': {
                rateType: 'flat', daily: 151.9, flat: 30.98, feedIn: 0, cl: 15.96,
                demand: { e: false }, asAt: '2026-12-16'
            },
            'Sumo Summer Saver (Essential Energy, TOU)': {
                rateType: 'tou', daily: 173.51, feedIn: 0, cl: 15.96, clock: 'local',
                tou: {
                    peak: { rate: 22.64, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 36.07 }
                },
                demand: { e: false }, asAt: '2026-12-16'
            },
            'Sumo Winter Saver Plus (Ausgrid, Flat)': {
                rateType: 'flat', daily: 91.82, flat: 29.46, feedIn: 0, cl: 15.73,
                demand: { e: false }, asAt: '2026-11-30'
            },
            'Sumo Winter Saver Plus (Ausgrid, TOU)': {
                rateType: 'tou', daily: 95.48, feedIn: 0, cl: 15.73, clock: 'local',
                tou: {
                    peak: { rate: 44.7, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 24.32 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            },
            'Sumo Winter Saver Plus (Endeavour, Flat)': {
                rateType: 'flat', daily: 106, flat: 29.11, feedIn: 0, cl: 17.72,
                demand: { e: false }, asAt: '2026-11-30'
            },
            'Sumo Winter Saver Plus (Endeavour, TOU)': {
                rateType: 'tou', daily: 115.17, feedIn: 0, cl: 17.72, clock: 'local',
                tou: {
                    peak: { rate: 33.68, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 28.61, windows: [{ start: '10:00', end: '14:00', days: ALL_DAYS }] },
                    offpeak: { rate: 26.87 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            },
            'Sumo Winter Saver Plus (Essential Energy, Flat)': {
                rateType: 'flat', daily: 159.9, flat: 32.26, feedIn: 0, cl: 16.62,
                demand: { e: false }, asAt: '2026-11-30'
            },
            'Sumo Winter Saver Plus (Essential Energy, TOU)': {
                rateType: 'tou', daily: 178.88, feedIn: 0, cl: 16.62, clock: 'local',
                tou: {
                    peak: { rate: 37.58, windows: [
                        { start: '07:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '22:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 23.58 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            }
            // END CDR-MANAGED NSW PLANS
        },
        NT: {
            // BEGIN REGULATED NT PLANS (updated monthly by scripts/update-plans.js)
            'Jacana Energy (Flat)': {
                rateType: 'flat', daily: 62.45, flat: 31.6788, feedIn: 9.33, cl: 18.9,
                demand: { e: false }, asAt: '2026-07-01'
            },
            'Jacana Energy (TOU)': {
                rateType: 'tou', daily: 62.45, feedIn: 9.33, cl: 18.9, clock: 'local',
                tou: {
                    shoulder: { rate: 25.8294, windows: [{ start: '09:00', end: '15:00', days: ALL_DAYS }] },
                    offpeak: { rate: 33.2165 }
                },
                feedInWindows: [{ rate: 18.66, start: '15:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-07-01'
            }
            // END REGULATED NT PLANS
        },
        QLD: {
            'Solar Sharer Offer (Energex, TOU)': {
                rateType: 'tou', daily: 177.85, feedIn: 0, cl: 19.0, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 48.90, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 8.10, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 26.41 }
                },
                demand: { e: false }, asAt: SSO_AS_AT
            },
            '2026-27 DMO (Energex, Flat)': {
                rateType: 'flat', daily: 192.00, flat: 27.97, feedIn: 5.0, cl: 19.0,
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 DMO (Energex, TOU)': {
                rateType: 'tou', daily: 178.00, feedIn: 5.0, cl: 19.0, clock: 'local',
                tou: {
                    peak: { rate: 47.79, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 6.98, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 25.30 }
                },
                demand: { e: false }, asAt: AS_AT
            },
            // BEGIN CDR-MANAGED QLD PLANS (updated monthly by scripts/update-plans.js)
            '1st Energy 1st Quartz - Single (Energex, Flat)': {
                rateType: 'flat', daily: 188.1, flat: 27.39, feedIn: 0.1, cl: 16.06, clock: 'local',
                feedInWindows: [{ rate: 1, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 5, overRate: 0.1 }],
                demand: { e: false }, asAt: '2026-07-01'
            },
            'AGL Netflix Plan (Energex, Flat)': {
                rateType: 'flat', daily: 187.65, flat: 26.57, feedIn: 3, cl: 15.59,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Netflix Plan (Energex, TOU)': {
                rateType: 'tou', daily: 173.81, feedIn: 3, cl: 15.59, clock: 'local',
                tou: {
                    peak: { rate: 45.39, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 24.02, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.63 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Seniors (Energex, Flat)': {
                rateType: 'flat', daily: 174.72, flat: 25.45, feedIn: 3, cl: 14.94,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Seniors (Energex, TOU)': {
                rateType: 'tou', daily: 161.84, feedIn: 3, cl: 14.94, clock: 'local',
                tou: {
                    peak: { rate: 43.48, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 23.01, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.35 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Smart Saver (Energex, Flat)': {
                rateType: 'flat', daily: 182.41, flat: 26.57, feedIn: 3, cl: 15.59,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Smart Saver (Energex, TOU)': {
                rateType: 'tou', daily: 168.96, feedIn: 3, cl: 15.59, clock: 'local',
                tou: {
                    peak: { rate: 45.39, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 24.02, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.63 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Solar Savers (Energex, Flat)': {
                rateType: 'flat', daily: 192.01, flat: 27.97, feedIn: 3, cl: 16.41, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Solar Savers (Energex, TOU)': {
                rateType: 'tou', daily: 177.85, feedIn: 3, cl: 16.41, clock: 'local',
                tou: {
                    peak: { rate: 47.78, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 25.29, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.97 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Solar Sharer (Energex, TOU)': {
                rateType: 'tou', daily: 177.85, feedIn: 0, cl: 16.42, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 48.9, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 26.41, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 8.1 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Standing Offer (Energex, Flat)': {
                rateType: 'flat', daily: 192.02, flat: 27.97, feedIn: 0, cl: 16.42,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Standing Offer (Energex, TOU)': {
                rateType: 'tou', daily: 177.85, feedIn: 0, cl: 16.42, clock: 'local',
                tou: {
                    peak: { rate: 47.79, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 25.3, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.98 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Three for Free (Energex, TOU)': {
                rateType: 'tou', daily: 176.07, feedIn: 0, cl: 16.41, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 48.9, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 26.41, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 8.1 }
                },
                feedInWindows: [{ rate: 15, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-12-09'
            },
            'CovaU Freedom (Energex, Flat)': {
                rateType: 'flat', daily: 185.97, flat: 26.45, feedIn: 3, cl: 16.98,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU Freedom (Energex, TOU)': {
                rateType: 'tou', daily: 171.6, feedIn: 3, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 41.38, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 23.34, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 12.74 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU SolarMax (Energex, TOU)': {
                rateType: 'tou', daily: 152, feedIn: 5, cl: 0, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 50, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    superOffpeak: { rate: 16.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    peak: { rate: 49.56, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 26.91 }
                },
                feedInWindows: [{ rate: 15, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 30, overRate: 5 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Balance Plan (Energex, Flat)': {
                rateType: 'flat', daily: 192.01, flat: 27.97, feedIn: 4, cl: 16.43,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Balance Plan (Energex, TOU)': {
                rateType: 'tou', daily: 177.85, feedIn: 4, cl: 16.43, clock: 'local',
                tou: {
                    peak: { rate: 47.79, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 25.3, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.98 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Flexi Plan (Energex, Flat)': {
                rateType: 'flat', daily: 161.29, flat: 23.5, feedIn: 4, cl: 13.8,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Rate Fix (Energex, Flat)': {
                rateType: 'flat', daily: 176.65, flat: 25.74, feedIn: 4, cl: 15.12,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Seniors (Energex, Flat)': {
                rateType: 'flat', daily: 157.45, flat: 22.94, feedIn: 4, cl: 13.47,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Solar Max (Energex, Flat)': {
                rateType: 'flat', daily: 192.01, flat: 27.97, feedIn: 4, cl: 16.43, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 10, overRate: 4 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Engie _ ENGIE Essentials Elec (Energex, Flat)': {
                rateType: 'flat', daily: 192.01, flat: 27.97, feedIn: 1, cl: 16.42,
                demand: { e: false }, asAt: '2026-07-01'
            },
            'Engie _ ENGIE Essentials Elec (Energex, TOU)': {
                rateType: 'tou', daily: 177.85, feedIn: 1, cl: 16.42, clock: 'local',
                tou: {
                    peak: { rate: 47.78, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 25.29, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.97 }
                },
                demand: { e: false }, asAt: '2026-07-01'
            },
            'Engie Everyday Elec (Energex, Flat)': {
                rateType: 'flat', daily: 165.12, flat: 24.06, feedIn: 1, cl: 14.12,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Everyday Elec (Energex, TOU)': {
                rateType: 'tou', daily: 152.95, feedIn: 1, cl: 14.12, clock: 'local',
                tou: {
                    peak: { rate: 41.09, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 21.75, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Movers Elec (Energex, Flat)': {
                rateType: 'flat', daily: 172.8, flat: 25.18, feedIn: 1, cl: 14.78,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Movers Elec (Energex, TOU)': {
                rateType: 'tou', daily: 160.06, feedIn: 1, cl: 14.78, clock: 'local',
                tou: {
                    peak: { rate: 43.01, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 22.76, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.28 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Seniors Elec (Energex, Flat)': {
                rateType: 'flat', daily: 163.2, flat: 23.78, feedIn: 1, cl: 13.96,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Seniors Elec (Energex, TOU)': {
                rateType: 'tou', daily: 151.17, feedIn: 1, cl: 13.96, clock: 'local',
                tou: {
                    peak: { rate: 40.62, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 21.5, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 5.93 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Solar Elec (Energex, Flat)': {
                rateType: 'flat', daily: 192.01, flat: 27.97, feedIn: 1, cl: 16.42, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Solar Elec (Energex, TOU)': {
                rateType: 'tou', daily: 177.85, feedIn: 1, cl: 16.42, clock: 'local',
                tou: {
                    peak: { rate: 47.78, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 25.29, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.97 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Flipped Energy Anytime (Energex, Flat)': {
                rateType: 'flat', daily: 118.6, flat: 27.32, feedIn: 2, cl: 18.2,
                demand: { e: false }, asAt: '2026-09-15'
            },
            'Flipped Energy Freedom (Energex, TOU)': {
                rateType: 'tou', daily: 132, feedIn: 2, cl: 15.4, clock: 'local',
                tou: {
                    peak: { rate: 47.3, windows: [{ start: '16:00', end: '20:00', days: ALL_DAYS }] },
                    shoulder: { rate: 26.4, windows: [{ start: '20:00', end: '08:00', days: ALL_DAYS }] },
                    offpeak: { rate: 7.7 }
                },
                demand: { e: false }, asAt: '2026-09-22'
            },
            'GloBird Four4Free (Energex, TOU)': {
                rateType: 'tou', daily: 181.5, feedIn: 0, cl: 27.5, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 30, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 49.5, windows: [{ start: '16:00', end: '23:00', days: ALL_DAYS }] },
                    shoulder: { rate: 33, windows: [
                        { start: '15:00', end: '16:00', days: ALL_DAYS },
                        { start: '23:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '11:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 11 }
                },
                feedInWindows: [{ rate: 10, start: '16:00', end: '23:00', days: ALL_DAYS, capKwh: 30, overRate: 6 }],
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird FreeLunch (Energex, TOU)': {
                rateType: 'tou', daily: 177.85, feedIn: 0, cl: 16.43, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 48.9, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 26.41, windows: [
                        { start: '21:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '11:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 8.1 }
                },
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Kogan Basic (Energex, Flat)': {
                rateType: 'flat', daily: 192.02, flat: 27.97, feedIn: 1, cl: 16.43,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan Basic (Energex, TOU)': {
                rateType: 'tou', daily: 177.85, feedIn: 1, cl: 16.43, clock: 'local',
                tou: {
                    peak: { rate: 47.79, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 25.3, windows: [
                        { start: '21:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '11:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 6.98 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan Solar Sharer (Energex, TOU)': {
                rateType: 'tou', daily: 172.35, feedIn: 1, cl: 16.43, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 48.9, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 26.41, windows: [
                        { start: '21:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '11:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 8.1 }
                },
                demand: { e: false }, asAt: '2026-12-10'
            },
            'Kogan with free FIRST (Energex, Flat)': {
                rateType: 'flat', daily: 135.04, flat: 26.84, feedIn: 1, cl: 14.28,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan with free FIRST (Energex, TOU)': {
                rateType: 'tou', daily: 122.99, feedIn: 1, cl: 14.28, clock: 'local',
                tou: {
                    peak: { rate: 45.89, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 24.29, windows: [
                        { start: '21:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '11:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 6.71 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Basic (Energex, Flat)': {
                rateType: 'flat', daily: 192.01, flat: 27.97, feedIn: 3, cl: 16.4,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Basic (Energex, TOU)': {
                rateType: 'tou', daily: 177.83, feedIn: 3, cl: 16.4, clock: 'local',
                tou: {
                    peak: { rate: 47.79, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 25.3, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.98 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Battery Charge (Energex, TOU)': {
                rateType: 'tou', daily: 177.85, feedIn: 3, cl: 17.63, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 43.61, windows: [
                        { start: '16:00', end: '22:00', days: ALL_DAYS },
                        { start: '06:00', end: '09:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 28.26, windows: [
                        { start: '09:00', end: '11:00', days: ALL_DAYS },
                        { start: '15:00', end: '16:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 31.2 }
                },
                feedInWindows: [{ rate: 11, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 10, overRate: 3 }],
                demand: { e: false }, asAt: '2026-12-21'
            },
            'Origin Battery Earner (Energex, TOU)': {
                rateType: 'tou', daily: 149.05, feedIn: 3, cl: 16.4, clock: 'local',
                tou: {
                    peak: { rate: 32.89, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 28.49 }
                },
                feedInWindows: [{ rate: 28, start: '16:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-12-21'
            },
            'Origin Go Variable (Energex, Flat)': {
                rateType: 'flat', daily: 184.34, flat: 26.85, feedIn: 3, cl: 15.74,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (Energex, TOU)': {
                rateType: 'tou', daily: 170.71, feedIn: 3, cl: 15.74, clock: 'local',
                tou: {
                    peak: { rate: 45.87, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 24.29, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.71 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Night Shift (Energex, TOU)': {
                rateType: 'tou', daily: 170.72, feedIn: 3, cl: 15.81, clock: 'local',
                tou: {
                    superOffpeak: { rate: 8, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 29.92 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Boost Variable (Energex, Flat)': {
                rateType: 'flat', daily: 192.01, flat: 27.97, feedIn: 3, cl: 16.4, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Boost Variable (Energex, TOU)': {
                rateType: 'tou', daily: 177.83, feedIn: 3, cl: 16.4, clock: 'local',
                tou: {
                    peak: { rate: 47.79, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 25.3, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.98 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Partner Plus (Energex, Flat)': {
                rateType: 'flat', daily: 192.01, flat: 27.97, feedIn: 3, cl: 16.4, clock: 'local',
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Partner Plus (Energex, TOU)': {
                rateType: 'tou', daily: 177.83, feedIn: 3, cl: 16.4, clock: 'local',
                tou: {
                    peak: { rate: 47.79, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 25.3, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.98 }
                },
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Weekday Shift (Energex, TOU)': {
                rateType: 'tou', daily: 170.72, feedIn: 3, cl: 15.25, clock: 'local',
                tou: {
                    superOffpeak: { rate: 14.52, windows: [{ start: '09:00', end: '17:00', days: WEEKDAYS }] },
                    offpeak: { rate: 29.04 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Weekend Shift (Energex, TOU)': {
                rateType: 'tou', daily: 170.72, feedIn: 3, cl: 15.83, clock: 'local',
                tou: {
                    peak: { rate: 31.02, windows: [{ start: '00:00', end: '23:59', days: WEEKDAYS }] },
                    offpeak: { rate: 15.51 }
                },
                demand: { e: false }, asAt: '2026-12-01'
            },
            'OVO The EV Plan (Energex, TOU)': {
                rateType: 'tou', daily: 192.01, feedIn: 1, cl: 16.42, clock: 'local',
                tou: {
                    superOffpeak: { rate: 4.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 27.97 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The Free 4 Plan (Energex, TOU)': {
                rateType: 'tou', daily: 151.17, feedIn: 1, cl: 16.42, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 47.78, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 25.29, windows: [
                        { start: '00:00', end: '11:00', days: ALL_DAYS },
                        { start: '21:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 6.97 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The One Plan (Energex, Flat)': {
                rateType: 'flat', daily: 151.69, flat: 27.13, feedIn: 2, cl: 16.42,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The One Plan (Energex, TOU)': {
                rateType: 'tou', daily: 140.5, feedIn: 2, cl: 16.42, clock: 'local',
                tou: {
                    peak: { rate: 46.34, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 24.53, windows: [
                        { start: '00:00', end: '11:00', days: ALL_DAYS },
                        { start: '21:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 6.77 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Power House (Energex, Flat)': {
                rateType: 'flat', daily: 135.04, flat: 26.84, feedIn: 1, cl: 14.28,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Power House (Energex, TOU)': {
                rateType: 'tou', daily: 122.99, feedIn: 1, cl: 14.28, clock: 'local',
                tou: {
                    peak: { rate: 45.89, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 24.29, windows: [
                        { start: '21:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '11:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 6.71 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Solar Sharer (Energex, TOU)': {
                rateType: 'tou', daily: 172.35, feedIn: 1, cl: 16.43, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 48.9, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 26.41, windows: [
                        { start: '21:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '11:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 8.1 }
                },
                demand: { e: false }, asAt: '2026-12-10'
            },
            'Powershop Switch Saver (Energex, Flat)': {
                rateType: 'flat', daily: 150.67, flat: 29.95, feedIn: 1, cl: 14.28,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Switch Saver (Energex, TOU)': {
                rateType: 'tou', daily: 137.77, feedIn: 1, cl: 14.28, clock: 'local',
                tou: {
                    peak: { rate: 51.41, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 27.21, windows: [
                        { start: '21:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '11:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 7.51 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Red Energy Living Energy Saver (Energex, Flat)': {
                rateType: 'flat', daily: 165, flat: 27.67, feedIn: 1, cl: 16.43,
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Red Energy Living Energy Saver (Energex, TOU)': {
                rateType: 'tou', daily: 192.01, feedIn: 1, cl: 16.43, clock: 'local',
                tou: {
                    peak: { rate: 45.1, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 26.84, windows: [
                        { start: '07:00', end: '22:00', days: WEEKENDS },
                        { start: '07:00', end: '16:00', days: WEEKDAYS },
                        { start: '20:00', end: '22:00', days: WEEKDAYS }
                    ] },
                    offpeak: { rate: 13.04 }
                },
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Red Energy Living Energy Solar (Energex, Flat)': {
                rateType: 'flat', daily: 192.01, flat: 27.97, feedIn: 5, cl: 16.43,
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Red Energy Living Energy Solar (Energex, TOU)': {
                rateType: 'tou', daily: 192.01, feedIn: 5, cl: 16.43, clock: 'local',
                tou: {
                    peak: { rate: 45.1, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: { rate: 26.84, windows: [
                        { start: '07:00', end: '22:00', days: WEEKENDS },
                        { start: '07:00', end: '16:00', days: WEEKDAYS },
                        { start: '20:00', end: '22:00', days: WEEKDAYS }
                    ] },
                    offpeak: { rate: 13.04 }
                },
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Sumo Static (Energex, Flat)': {
                rateType: 'flat', daily: 182.4, flat: 26.58, feedIn: 0, cl: 15.6, clock: 'local',
                feedInWindows: [{ rate: 8.8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 0 }],
                demand: { e: false }, asAt: '2026-11-18'
            },
            'Sumo Static (Energex, TOU)': {
                rateType: 'tou', daily: 168.96, feedIn: 0, cl: 15.6, clock: 'local',
                tou: {
                    peak: { rate: 45.4, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 24.02, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.62 }
                },
                feedInWindows: [{ rate: 8.8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 0 }],
                demand: { e: false }, asAt: '2026-11-18'
            },
            'Sumo Summer Saver (Energex, Flat)': {
                rateType: 'flat', daily: 104.29, flat: 25.43, feedIn: 0, cl: 16.02,
                demand: { e: false }, asAt: '2026-12-16'
            },
            'Sumo Summer Saver (Energex, TOU)': {
                rateType: 'tou', daily: 105.66, feedIn: 0, cl: 16.02, clock: 'local',
                tou: {
                    peak: { rate: 33.21, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 22.11, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.73 }
                },
                demand: { e: false }, asAt: '2026-12-16'
            },
            'Sumo Sunshine Saver (Energex, Flat)': {
                rateType: 'flat', daily: 112.15, flat: 27.64, feedIn: 0, cl: 17.41,
                demand: { e: false }, asAt: '2026-11-30'
            },
            'Sumo Sunshine Saver (Energex, TOU)': {
                rateType: 'tou', daily: 112.4, feedIn: 0, cl: 17.41, clock: 'local',
                tou: {
                    peak: { rate: 34.96, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 23.28, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.87 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            }
            // END CDR-MANAGED QLD PLANS
        },
        SA: {
            'Solar Sharer Offer (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 180.05, feedIn: 0, cl: 22.24, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '12:00', end: '15:00', days: ALL_DAYS }] },
                    peak: {
                        rate: 58.84,
                        windows: [
                            { start: '06:00', end: '10:00', days: ALL_DAYS },
                            { start: '16:00', end: '00:00', days: ALL_DAYS }
                        ]
                    },
                    shoulder: { rate: 19.66, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 35.17 }
                },
                demand: { e: false }, asAt: SSO_AS_AT
            },
            '2026-27 DMO (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 180.00, flat: 41.91, feedIn: 5.0, cl: 23.0,
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 DMO (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 180.00, feedIn: 5.0, cl: 23.0, clock: 'local',
                tou: {
                    peak: {
                        rate: 56.22,
                        windows: [
                            { start: '06:00', end: '10:00', days: ALL_DAYS },
                            { start: '16:00', end: '00:00', days: ALL_DAYS }
                        ]
                    },
                    shoulder: { rate: 17.04, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.55 }
                },
                demand: { e: false }, asAt: AS_AT
            },
            // BEGIN CDR-MANAGED SA PLANS (updated monthly by scripts/update-plans.js)
            '1st Energy 1st Quartz - Single (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 170.94, flat: 39.71, feedIn: 0.1, cl: 21.45, clock: 'local',
                feedInWindows: [{ rate: 1, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 5, overRate: 0.1 }],
                demand: { e: false }, asAt: '2026-08-25'
            },
            'AGL Netflix Plan - No Exit Fee (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 177.28, flat: 39.81, feedIn: 1, cl: 21.1,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Netflix Plan - No Exit Fee (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 177.28, feedIn: 1, cl: 13.24, clock: 'local',
                tou: {
                    peak: { rate: 53.41, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 16.18, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 30.92 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Seniors (No Exit Fee) (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 163.85, flat: 38.14, feedIn: 1, cl: 20.21,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Seniors (No Exit Fee) (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 163.85, feedIn: 1, cl: 12.68, clock: 'local',
                tou: {
                    peak: { rate: 51.16, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 15.5, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 29.61 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Smart Saver (No Exit Fee) (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 171.04, flat: 39.81, feedIn: 1, cl: 21.1,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Smart Saver (No Exit Fee) (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 171.04, feedIn: 1, cl: 13.24, clock: 'local',
                tou: {
                    peak: { rate: 53.41, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 16.18, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 30.92 }
                },
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Solar Savers (No Exit Fee) (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 180.05, flat: 41.91, feedIn: 1, cl: 22.21, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Solar Savers (No Exit Fee) (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 180.05, feedIn: 1, cl: 13.94, clock: 'local',
                tou: {
                    peak: { rate: 56.22, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 17.04, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.55 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-09'
            },
            'CovaU Freedom (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 167.74, flat: 39.81, feedIn: 3, cl: 26.4,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU Freedom Flexible (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 156.2, feedIn: 3, cl: 26.4, clock: 'local',
                tou: {
                    peak: { rate: 48.4, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '01:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 22, windows: [{ start: '10:00', end: '15:00', days: ALL_DAYS }] },
                    offpeak: { rate: 35.2 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU SolarMax SA (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 172, feedIn: 5, cl: 0, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 50, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    superOffpeak: { rate: 16.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    peak: { rate: 58.78, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 35.17 }
                },
                feedInWindows: [{ rate: 15, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 30, overRate: 5 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Balance Plan (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 180.05, flat: 41.91, feedIn: 3, cl: 22.24,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Balance Plan (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 180.05, feedIn: 3, cl: 13.95, clock: 'local',
                tou: {
                    peak: { rate: 56.22, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 17.04, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.55 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Flexi Plan (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 153.04, flat: 35.62, feedIn: 3, cl: 18.91,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Flexi Plan (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 153.04, feedIn: 3, cl: 11.86, clock: 'local',
                tou: {
                    peak: { rate: 47.79, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 14.49, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 27.67 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Rate Fix (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 165.65, flat: 38.56, feedIn: 3, cl: 20.46,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Rate Fix (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 165.65, feedIn: 3, cl: 12.83, clock: 'local',
                tou: {
                    peak: { rate: 51.72, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 15.68, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 29.95 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'EnergyAustralia Solar Max (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 180.05, flat: 41.91, feedIn: 3, cl: 22.24, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 10, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Solar Max (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 180.05, feedIn: 3, cl: 13.95, clock: 'local',
                tou: {
                    peak: { rate: 56.22, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 17.04, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.55 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 10, overRate: 3 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Engie Everyday Elec (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 151.24, flat: 35.2, feedIn: 1, cl: 18.68,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Everyday Elec (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 151.24, feedIn: 1, cl: 10.99, clock: 'local',
                tou: {
                    peak: { rate: 47.23, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 14.31, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 27.34 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Everyday Plus Elec (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 160.24, flat: 37.3, feedIn: 1, cl: 19.8,
                demand: { e: false }, asAt: '2026-10-27'
            },
            'Engie Everyday Plus Elec (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 160.24, feedIn: 1, cl: 11.64, clock: 'local',
                tou: {
                    peak: { rate: 50.04, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 15.16, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 28.97 }
                },
                demand: { e: false }, asAt: '2026-10-27'
            },
            'Engie Movers Elec (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 165.64, flat: 38.56, feedIn: 1, cl: 20.46,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Movers Elec (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 165.64, feedIn: 1, cl: 12.03, clock: 'local',
                tou: {
                    peak: { rate: 51.72, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 15.68, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 29.95 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Seniors Elec (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 149.44, flat: 34.79, feedIn: 1, cl: 18.46,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Seniors Elec (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 149.44, feedIn: 1, cl: 10.86, clock: 'local',
                tou: {
                    peak: { rate: 46.66, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 14.14, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 27.02 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Solar Elec (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 180.05, flat: 41.91, feedIn: 1, cl: 22.24, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Solar Elec (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 180.05, feedIn: 1, cl: 13.08, clock: 'local',
                tou: {
                    peak: { rate: 56.22, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 17.04, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.55 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Flipped Energy Anytime (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 130.58, flat: 37.68, feedIn: 2, cl: 28.67,
                demand: { e: false }, asAt: '2026-09-15'
            },
            'Flipped Energy Freedom (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 126.5, feedIn: 2, cl: 27.81, clock: 'local',
                tou: {
                    peak: { rate: 58.3, windows: [{ start: '17:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 40.7, windows: [{ start: '21:00', end: '09:00', days: ALL_DAYS }] },
                    offpeak: { rate: 14.3 }
                },
                demand: { e: false }, asAt: '2026-11-25'
            },
            'GloBird Four4Free (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 198, feedIn: 0, cl: 29.7, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 30, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 63.8, windows: [{ start: '16:00', end: '23:00', days: ALL_DAYS }] },
                    shoulder: { rate: 36.3, windows: [
                        { start: '15:00', end: '16:00', days: ALL_DAYS },
                        { start: '23:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '11:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 22 }
                },
                feedInWindows: [{ rate: 10, start: '16:00', end: '23:00', days: ALL_DAYS, capKwh: 30, overRate: 6 }],
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird FreeLunch (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 180.05, feedIn: 0, cl: 0, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '12:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 58.84, windows: [
                        { start: '16:00', end: '00:00', days: ALL_DAYS },
                        { start: '06:00', end: '10:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 19.66 }
                },
                demand: { e: false }, asAt: '2026-12-15'
            },
            'GloBird FullHouse (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 166.1, feedIn: 1, cl: 22.44, clock: 'local',
                tou: {
                    peak: { rate: 49.06, windows: [
                        { start: '15:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '01:00', days: ALL_DAYS },
                        { start: '06:00', end: '10:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 30.8 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird GloHome (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 167.2, feedIn: 1, cl: 22.88, clock: 'local',
                tou: {
                    peak: { rate: 50.82, windows: [
                        { start: '15:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '01:00', days: ALL_DAYS },
                        { start: '06:00', end: '10:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 30.8 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird UltraEasy (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 170.5, feedIn: 1, cl: 23.98, clock: 'local',
                tou: {
                    peak: { rate: 51.92, windows: [
                        { start: '15:00', end: '00:00', days: ALL_DAYS },
                        { start: '00:00', end: '01:00', days: ALL_DAYS },
                        { start: '06:00', end: '10:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 31.9 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            },
            'Kogan Basic (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 180.05, flat: 41.91, feedIn: 1, cl: 22.25,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan Solar Sharer (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 174.55, feedIn: 1, cl: 22.25, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '12:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 58.84, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 19.66 }
                },
                demand: { e: false }, asAt: '2026-12-10'
            },
            'Kogan with free FIRST (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 96.17, flat: 40, feedIn: 1, cl: 18.6,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan with free FIRST (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 103.05, feedIn: 1, cl: 16.25, clock: 'local',
                tou: {
                    peak: { rate: 53.61, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 16.25, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 31.04 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Basic (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 180.05, flat: 41.91, feedIn: 2, cl: 22.19,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Basic (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 180.05, feedIn: 2, cl: 13.95, clock: 'local',
                tou: {
                    peak: { rate: 56.22, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 17.04, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.55 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Battery Charge (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 180.05, feedIn: 2, cl: 23.85, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 60.7, windows: [
                        { start: '16:00', end: '22:00', days: ALL_DAYS },
                        { start: '06:00', end: '09:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 44, windows: [
                        { start: '09:00', end: '11:00', days: ALL_DAYS },
                        { start: '15:00', end: '16:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 50.9 }
                },
                feedInWindows: [{ rate: 11, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 10, overRate: 2 }],
                demand: { e: false }, asAt: '2026-10-27'
            },
            'Origin Battery Earner (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 184.03, feedIn: 2, cl: 13.95, clock: 'local',
                tou: {
                    peak: { rate: 58.96, windows: [{ start: '17:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 33 }
                },
                feedInWindows: [{ rate: 27, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-10-27'
            },
            'Origin Everyday Rewards (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 178.26, flat: 41.49, feedIn: 2, cl: 21.97,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Everyday Rewards (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 178.26, feedIn: 2, cl: 13.81, clock: 'local',
                tou: {
                    peak: { rate: 55.66, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 16.87, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.23 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 171.05, flat: 39.82, feedIn: 2, cl: 21.08,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 171.05, feedIn: 2, cl: 13.26, clock: 'local',
                tou: {
                    peak: { rate: 53.41, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 16.19, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 30.92 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Night Shift (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 171.05, feedIn: 2, cl: 21.18, clock: 'local',
                tou: {
                    superOffpeak: { rate: 8, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 46.97 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Boost Variable (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 180.05, flat: 41.91, feedIn: 2, cl: 22.19, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 2 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Boost Variable (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 180.05, feedIn: 2, cl: 13.95, clock: 'local',
                tou: {
                    peak: { rate: 56.22, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 17.04, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.55 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 2 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Partner Plus (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 180.05, flat: 41.91, feedIn: 2, cl: 22.19, clock: 'local',
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 2 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Partner Plus (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 180.05, feedIn: 2, cl: 13.95, clock: 'local',
                tou: {
                    peak: { rate: 56.22, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 17.04, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.55 }
                },
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 2 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Weekday Shift (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 171.05, feedIn: 2, cl: 21.15, clock: 'local',
                tou: {
                    peak: { rate: 44.22, windows: [
                        { start: '17:00', end: '00:00', days: WEEKDAYS },
                        { start: '00:00', end: '09:00', days: WEEKDAYS },
                        { start: '00:00', end: '23:59', days: WEEKENDS }
                    ] },
                    offpeak: { rate: 22.11 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Weekend Shift (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 171.05, feedIn: 2, cl: 22.01, clock: 'local',
                tou: {
                    peak: { rate: 47.63, windows: [{ start: '00:00', end: '23:59', days: WEEKDAYS }] },
                    offpeak: { rate: 23.79 }
                },
                demand: { e: false }, asAt: '2026-12-01'
            },
            'OVO The EV Plan (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 194.45, feedIn: 1, cl: 24.02, clock: 'local',
                tou: {
                    peak: { rate: 60.71, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 18.4, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 4.5 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The Free 4 Plan (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 207.05, feedIn: 1, cl: 22.24, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 56.22, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 17.04, windows: [
                        { start: '10:00', end: '11:00', days: ALL_DAYS },
                        { start: '15:00', end: '16:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 32.55 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The One Plan (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 169.25, flat: 41.91, feedIn: 1, cl: 22.24,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The One Plan (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 169.25, feedIn: 1, cl: 22.24, clock: 'local',
                tou: {
                    peak: { rate: 56.22, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 17.04, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.55 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Power House (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 96.17, flat: 40, feedIn: 1, cl: 18.6,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Power House (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 103.05, feedIn: 1, cl: 16.25, clock: 'local',
                tou: {
                    peak: { rate: 53.61, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 16.25, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 31.04 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Solar Sharer (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 174.55, feedIn: 1, cl: 22.25, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '12:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 58.84, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 19.66 }
                },
                demand: { e: false }, asAt: '2026-12-10'
            },
            'Powershop Switch Saver (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 106.03, flat: 44.1, feedIn: 1, cl: 18.6,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Switch Saver (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 113.78, feedIn: 1, cl: 17.94, clock: 'local',
                tou: {
                    peak: { rate: 59.19, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 17.94, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 34.27 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Red Energy Living Energy Saver (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 121, flat: 41.69, feedIn: 2, cl: 22.25,
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Red Energy Living Energy Saver (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 119.35, feedIn: 2, cl: 19.03, clock: 'local',
                tou: {
                    peak: { rate: 52.8, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '15:00', end: '01:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 23.08, windows: [{ start: '10:00', end: '15:00', days: ALL_DAYS }] },
                    offpeak: { rate: 29.28 }
                },
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Red Energy Wildlife (TOUCL) (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 121, flat: 41.69, feedIn: 2, cl: 19.03,
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Sumo Stobie (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 156.64, flat: 35.63, feedIn: 0, cl: 18.91,
                demand: { e: false }, asAt: '2026-11-30'
            },
            'Sumo Stobie (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 169.25, feedIn: 0, cl: 13.1, clock: 'local',
                tou: {
                    peak: { rate: 52.84, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 16.02, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 30.59 }
                },
                demand: { e: false }, asAt: '2026-11-30'
            },
            'Sumo Summer Saver (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 147.25, flat: 33.13, feedIn: 0, cl: 17.59,
                demand: { e: false }, asAt: '2026-12-16'
            },
            'Sumo Summer Saver (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 143.86, feedIn: 0, cl: 11, clock: 'local',
                tou: {
                    peak: { rate: 44.39, windows: [
                        { start: '06:00', end: '10:00', days: ALL_DAYS },
                        { start: '16:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    shoulder: { rate: 13.45, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 25.7 }
                },
                demand: { e: false }, asAt: '2026-12-16'
            }
            // END CDR-MANAGED SA PLANS
        },
        TAS: {
            'Aurora Peak and Off-Peak (Tariff 93, TOU)': {
                rateType: 'tou', daily: 172.3469, feedIn: 9.276, cl: 14.02, clock: 'nem',
                tou: {
                    peak: {
                        rate: 36.1878,
                        windows: [
                            { start: '07:00', end: '10:00', days: WEEKDAYS },
                            { start: '16:00', end: '21:00', days: WEEKDAYS }
                        ]
                    },
                    offpeak: { rate: 17.02 }
                },
                demand: { e: false }, asAt: AS_AT
            },
            'Aurora Single Rate (Tariff 32, Flat)': {
                rateType: 'flat', daily: 182.00, flat: 24.75, feedIn: 9.276, cl: 14.02,
                demand: { e: false }, asAt: AS_AT
            },
            'Aurora Lights and Power (Tariff 31, Flat)': {
                rateType: 'flat', daily: 167.6815, flat: 27.9538, feedIn: 9.276, cl: 21.1193,
                demand: { e: false }, asAt: AS_AT
            },
            // BEGIN CDR-MANAGED TAS PLANS (updated monthly by scripts/update-plans.js)
            'Aurora Flat Rate (TasNetworks, Flat)': {
                rateType: 'flat', daily: 167.68, flat: 27.95, feedIn: 9.28, cl: 21.12,
                demand: { e: false }, asAt: '2026-11-11'
            },
            'Aurora Peak and Off-Peak (TasNetworks, TOU)': {
                rateType: 'tou', daily: 172.35, feedIn: 9.28, cl: 0, clock: 'nem',
                tou: {
                    peak: { rate: 36.19, windows: [
                        { start: '07:00', end: '10:00', days: WEEKDAYS },
                        { start: '16:00', end: '21:00', days: WEEKDAYS }
                    ] },
                    offpeak: { rate: 17.02 }
                },
                demand: { e: false }, asAt: '2026-11-11'
            },
            'Aurora Single Rate (TasNetworks, Flat)': {
                rateType: 'flat', daily: 182, flat: 24.75, feedIn: 9.28, cl: 0,
                demand: { e: false }, asAt: '2026-11-11'
            },
            'CovaU Freedom (TasNetworks, TOU)': {
                rateType: 'tou', daily: 134.98, feedIn: 10.87, cl: 0, clock: 'nem',
                tou: {
                    peak: { rate: 44.5, windows: [
                        { start: '07:00', end: '10:00', days: WEEKDAYS },
                        { start: '16:00', end: '21:00', days: WEEKDAYS }
                    ] },
                    offpeak: { rate: 18.99 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU Freedom Anytime (TasNetworks, Flat)': {
                rateType: 'flat', daily: 121.51, flat: 31.3, feedIn: 10.87, cl: 17,
                demand: { e: false }, asAt: '2026-10-01'
            }
            // END CDR-MANAGED TAS PLANS
        },
        VIC: {
            '2026-27 VDO (AusNet Services, Flat)': {
                rateType: 'flat', daily: 128.24, flat: 31.98, feedIn: 4.9, cl: 22.11,
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 VDO (AusNet Services, TOU)': {
                rateType: 'tou', daily: 128.24, feedIn: 4.9, cl: 22.11, clock: 'local',
                tou: {
                    peak: { rate: 47.64, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.59, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.60 }
                },
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 VDO (CitiPower, Flat)': {
                rateType: 'flat', daily: 121.14, flat: 25.96, feedIn: 4.9, cl: 16.59,
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 VDO (CitiPower, TOU)': {
                rateType: 'tou', daily: 121.14, feedIn: 4.9, cl: 16.59, clock: 'local',
                tou: {
                    peak: { rate: 38.31, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.17 }
                },
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 VDO (Jemena, Flat)': {
                rateType: 'flat', daily: 127.13, flat: 27.47, feedIn: 4.9, cl: 21.41,
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 VDO (Jemena, TOU)': {
                rateType: 'tou', daily: 127.13, feedIn: 4.9, cl: 21.41, clock: 'local',
                tou: {
                    peak: { rate: 37.57, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.76 }
                },
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 VDO (Powercor, Flat)': {
                rateType: 'flat', daily: 138.05, flat: 28.22, feedIn: 4.9, cl: 17.26,
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 VDO (Powercor, TOU)': {
                rateType: 'tou', daily: 138.05, feedIn: 4.9, cl: 17.26, clock: 'local',
                tou: {
                    peak: { rate: 41.67, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.49 }
                },
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 VDO (United Energy, Flat)': {
                rateType: 'flat', daily: 119.12, flat: 27.35, feedIn: 4.9, cl: 17.26,
                demand: { e: false }, asAt: AS_AT
            },
            '2026-27 VDO (United Energy, TOU)': {
                rateType: 'tou', daily: 119.12, feedIn: 4.9, cl: 17.26, clock: 'local',
                tou: {
                    peak: { rate: 40.32, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.14 }
                },
                demand: { e: false }, asAt: AS_AT
            },
            // BEGIN CDR-MANAGED VIC PLANS (updated monthly by scripts/update-plans.js)
            '1st Energy 1st Home - Anytime (AusNet Services, Flat)': {
                rateType: 'flat', daily: 121.77, flat: 30.36, feedIn: 0.5, cl: 20.9,
                demand: { e: false }, asAt: '2026-10-13'
            },
            '1st Energy 1st Home - Anytime (CitiPower, Flat)': {
                rateType: 'flat', daily: 115.06, flat: 24.64, feedIn: 0.5, cl: 15.73,
                demand: { e: false }, asAt: '2026-10-13'
            },
            '1st Energy 1st Home - Anytime (Jemena, Flat)': {
                rateType: 'flat', daily: 120.67, flat: 26.07, feedIn: 0.5, cl: 20.24,
                demand: { e: false }, asAt: '2026-10-13'
            },
            '1st Energy 1st Home - Anytime (Powercor, Flat)': {
                rateType: 'flat', daily: 131.12, flat: 26.73, feedIn: 0.5, cl: 16.39,
                demand: { e: false }, asAt: '2026-10-13'
            },
            '1st Energy 1st Home - Anytime (United Energy, Flat)': {
                rateType: 'flat', daily: 113.08, flat: 25.96, feedIn: 0.5, cl: 16.39,
                demand: { e: false }, asAt: '2026-10-13'
            },
            'AGL Netflix Plan (AusNet Services, Flat)': {
                rateType: 'flat', daily: 119.46, flat: 28.78, feedIn: 0.5, cl: 19.9,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Netflix Plan (AusNet Services, TOU)': {
                rateType: 'tou', daily: 119.46, feedIn: 0.5, cl: 19.9, clock: 'local',
                tou: {
                    peak: { rate: 42.61, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.96 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Netflix Plan (CitiPower, Flat)': {
                rateType: 'flat', daily: 108.22, flat: 22.32, feedIn: 0.5, cl: 14.27,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Netflix Plan (CitiPower, TOU)': {
                rateType: 'tou', daily: 108.23, feedIn: 0.5, cl: 14.27, clock: 'local',
                tou: {
                    peak: { rate: 30.58, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 18.24 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Netflix Plan (Jemena, Flat)': {
                rateType: 'flat', daily: 118.47, flat: 24.72, feedIn: 0.5, cl: 19.26,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Netflix Plan (Jemena, TOU)': {
                rateType: 'tou', daily: 118.46, feedIn: 0.5, cl: 19.26, clock: 'local',
                tou: {
                    peak: { rate: 33.17, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.53 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Netflix Plan (Powercor, Flat)': {
                rateType: 'flat', daily: 122.76, flat: 24.27, feedIn: 0.5, cl: 14.84,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Netflix Plan (Powercor, TOU)': {
                rateType: 'tou', daily: 122.76, feedIn: 0.5, cl: 14.84, clock: 'local',
                tou: {
                    peak: { rate: 33.97, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.46 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Netflix Plan (United Energy, Flat)': {
                rateType: 'flat', daily: 106.49, flat: 23.52, feedIn: 0.5, cl: 14.84,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Netflix Plan (United Energy, TOU)': {
                rateType: 'tou', daily: 106.49, feedIn: 0.5, cl: 14.84, clock: 'local',
                tou: {
                    peak: { rate: 32.5, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.05 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Seniors (AusNet Services, Flat)': {
                rateType: 'flat', daily: 110.29, flat: 27.5, feedIn: 0.5, cl: 19.01,
                demand: { e: false }, asAt: '2026-10-19'
            },
            'AGL Seniors (AusNet Services, TOU)': {
                rateType: 'tou', daily: 110.28, feedIn: 0.5, cl: 19.01, clock: 'local',
                tou: {
                    peak: { rate: 40.73, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.98 }
                },
                demand: { e: false }, asAt: '2026-10-19'
            },
            'AGL Seniors (CitiPower, Flat)': {
                rateType: 'flat', daily: 101.75, flat: 21.8, feedIn: 0.5, cl: 13.93,
                demand: { e: false }, asAt: '2026-10-19'
            },
            'AGL Seniors (CitiPower, TOU)': {
                rateType: 'tou', daily: 101.75, feedIn: 0.5, cl: 13.93, clock: 'local',
                tou: {
                    peak: { rate: 29.87, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.81 }
                },
                demand: { e: false }, asAt: '2026-10-19'
            },
            'AGL Seniors (Jemena, Flat)': {
                rateType: 'flat', daily: 109.33, flat: 23.62, feedIn: 0.5, cl: 18.41,
                demand: { e: false }, asAt: '2026-10-19'
            },
            'AGL Seniors (Jemena, TOU)': {
                rateType: 'tou', daily: 109.32, feedIn: 0.5, cl: 18.41, clock: 'local',
                tou: {
                    peak: { rate: 31.7, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.61 }
                },
                demand: { e: false }, asAt: '2026-10-19'
            },
            'AGL Seniors (Powercor, Flat)': {
                rateType: 'flat', daily: 115.96, flat: 23.69, feedIn: 0.5, cl: 14.5,
                demand: { e: false }, asAt: '2026-10-19'
            },
            'AGL Seniors (Powercor, TOU)': {
                rateType: 'tou', daily: 115.96, feedIn: 0.5, cl: 14.5, clock: 'local',
                tou: {
                    peak: { rate: 33.18, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.01 }
                },
                demand: { e: false }, asAt: '2026-10-19'
            },
            'AGL Seniors (United Energy, Flat)': {
                rateType: 'flat', daily: 100.06, flat: 22.97, feedIn: 0.5, cl: 14.5,
                demand: { e: false }, asAt: '2026-10-19'
            },
            'AGL Seniors (United Energy, TOU)': {
                rateType: 'tou', daily: 100.06, feedIn: 0.5, cl: 14.5, clock: 'local',
                tou: {
                    peak: { rate: 31.76, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 18.61 }
                },
                demand: { e: false }, asAt: '2026-10-19'
            },
            'AGL Smart Saver (AusNet Services, Flat)': {
                rateType: 'flat', daily: 115.42, flat: 28.78, feedIn: 0.5, cl: 19.9,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Smart Saver (AusNet Services, TOU)': {
                rateType: 'tou', daily: 115.41, feedIn: 0.5, cl: 19.9, clock: 'local',
                tou: {
                    peak: { rate: 42.62, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.96 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Smart Saver (CitiPower, Flat)': {
                rateType: 'flat', daily: 104.17, flat: 22.32, feedIn: 0.5, cl: 14.27,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Smart Saver (CitiPower, TOU)': {
                rateType: 'tou', daily: 104.18, feedIn: 0.5, cl: 14.27, clock: 'local',
                tou: {
                    peak: { rate: 30.58, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 18.24 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Smart Saver (Jemena, Flat)': {
                rateType: 'flat', daily: 114.42, flat: 24.72, feedIn: 0.5, cl: 19.27,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Smart Saver (Jemena, TOU)': {
                rateType: 'tou', daily: 114.4, feedIn: 0.5, cl: 19.27, clock: 'local',
                tou: {
                    peak: { rate: 33.17, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.53 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Smart Saver (Powercor, Flat)': {
                rateType: 'flat', daily: 118.72, flat: 24.27, feedIn: 0.5, cl: 14.84,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Smart Saver (Powercor, TOU)': {
                rateType: 'tou', daily: 118.72, feedIn: 0.5, cl: 14.84, clock: 'local',
                tou: {
                    peak: { rate: 33.97, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.46 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Smart Saver (United Energy, Flat)': {
                rateType: 'flat', daily: 102.44, flat: 23.52, feedIn: 0.5, cl: 14.84,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Smart Saver (United Energy, TOU)': {
                rateType: 'tou', daily: 102.43, feedIn: 0.5, cl: 14.84, clock: 'local',
                tou: {
                    peak: { rate: 32.5, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.05 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'AGL Solar Savers (AusNet Services, Flat)': {
                rateType: 'flat', daily: 128.24, flat: 31.98, feedIn: 0.5, cl: 22.11,
                demand: { e: false }, asAt: '2026-12-08'
            },
            'AGL Solar Savers (AusNet Services, TOU)': {
                rateType: 'tou', daily: 128.24, feedIn: 0.5, cl: 22.11, clock: 'local',
                tou: {
                    peak: { rate: 47.36, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.4 }
                },
                demand: { e: false }, asAt: '2026-12-08'
            },
            'AGL Solar Savers (CitiPower, Flat)': {
                rateType: 'flat', daily: 121.13, flat: 25.96, feedIn: 0.5, cl: 16.59,
                demand: { e: false }, asAt: '2026-12-08'
            },
            'AGL Solar Savers (CitiPower, TOU)': {
                rateType: 'tou', daily: 121.14, feedIn: 0.5, cl: 16.59, clock: 'local',
                tou: {
                    peak: { rate: 35.56, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.21 }
                },
                demand: { e: false }, asAt: '2026-12-08'
            },
            'AGL Solar Savers (Jemena, Flat)': {
                rateType: 'flat', daily: 127.13, flat: 27.47, feedIn: 0.5, cl: 21.41,
                demand: { e: false }, asAt: '2026-12-08'
            },
            'AGL Solar Savers (Jemena, TOU)': {
                rateType: 'tou', daily: 127.12, feedIn: 0.5, cl: 21.41, clock: 'local',
                tou: {
                    peak: { rate: 36.86, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.81 }
                },
                demand: { e: false }, asAt: '2026-12-08'
            },
            'AGL Solar Savers (Powercor, Flat)': {
                rateType: 'flat', daily: 138.05, flat: 28.22, feedIn: 0.5, cl: 17.26,
                demand: { e: false }, asAt: '2026-12-08'
            },
            'AGL Solar Savers (Powercor, TOU)': {
                rateType: 'tou', daily: 138.05, feedIn: 0.5, cl: 17.26, clock: 'local',
                tou: {
                    peak: { rate: 39.5, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.64 }
                },
                demand: { e: false }, asAt: '2026-12-08'
            },
            'AGL Solar Savers (United Energy, Flat)': {
                rateType: 'flat', daily: 119.12, flat: 27.35, feedIn: 0.5, cl: 17.26,
                demand: { e: false }, asAt: '2026-12-08'
            },
            'AGL Solar Savers (United Energy, TOU)': {
                rateType: 'tou', daily: 119.12, feedIn: 0.5, cl: 17.26, clock: 'local',
                tou: {
                    peak: { rate: 37.81, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.17 }
                },
                demand: { e: false }, asAt: '2026-12-08'
            },
            'AGL Standing Offer (AusNet Services, Flat)': {
                rateType: 'flat', daily: 128.24, flat: 31.98, feedIn: 0, cl: 22.11,
                demand: { e: false }, asAt: '2026-11-23'
            },
            'AGL Standing Offer (AusNet Services, TOU)': {
                rateType: 'tou', daily: 128.24, feedIn: 0, cl: 22.11, clock: 'local',
                tou: {
                    peak: { rate: 47.64, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.59, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.6 }
                },
                demand: { e: false }, asAt: '2026-11-23'
            },
            'AGL Standing Offer (CitiPower, Flat)': {
                rateType: 'flat', daily: 121.14, flat: 25.96, feedIn: 0, cl: 16.59,
                demand: { e: false }, asAt: '2026-11-23'
            },
            'AGL Standing Offer (CitiPower, TOU)': {
                rateType: 'tou', daily: 121.14, feedIn: 0, cl: 16.59, clock: 'local',
                tou: {
                    peak: { rate: 38.31, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.59, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.17 }
                },
                demand: { e: false }, asAt: '2026-11-23'
            },
            'AGL Standing Offer (Jemena, Flat)': {
                rateType: 'flat', daily: 127.13, flat: 27.47, feedIn: 0, cl: 21.41,
                demand: { e: false }, asAt: '2026-11-23'
            },
            'AGL Standing Offer (Jemena, TOU)': {
                rateType: 'tou', daily: 127.12, feedIn: 0, cl: 21.41, clock: 'local',
                tou: {
                    peak: { rate: 37.57, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.65, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.76 }
                },
                demand: { e: false }, asAt: '2026-11-23'
            },
            'AGL Standing Offer (Powercor, Flat)': {
                rateType: 'flat', daily: 138.05, flat: 28.22, feedIn: 0, cl: 17.26,
                demand: { e: false }, asAt: '2026-11-23'
            },
            'AGL Standing Offer (Powercor, TOU)': {
                rateType: 'tou', daily: 138.05, feedIn: 0, cl: 17.26, clock: 'local',
                tou: {
                    peak: { rate: 41.67, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.26, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.49 }
                },
                demand: { e: false }, asAt: '2026-11-23'
            },
            'AGL Standing Offer (United Energy, Flat)': {
                rateType: 'flat', daily: 119.12, flat: 27.35, feedIn: 0, cl: 17.26,
                demand: { e: false }, asAt: '2026-11-23'
            },
            'AGL Standing Offer (United Energy, TOU)': {
                rateType: 'tou', daily: 119.12, feedIn: 0, cl: 17.26, clock: 'local',
                tou: {
                    peak: { rate: 40.32, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.26, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.14 }
                },
                demand: { e: false }, asAt: '2026-11-23'
            },
            'CovaU Super Saver (AusNet Services, Flat)': {
                rateType: 'flat', daily: 115.41, flat: 30.29, feedIn: 1, cl: 19.8,
                demand: { e: false }, asAt: '2026-07-31'
            },
            'CovaU Super Saver (CitiPower, Flat)': {
                rateType: 'flat', daily: 109.03, flat: 24.59, feedIn: 1, cl: 18.7,
                demand: { e: false }, asAt: '2026-07-31'
            },
            'CovaU Super Saver (CitiPower, TOU)': {
                rateType: 'tou', daily: 109.03, feedIn: 1, cl: 18.7, clock: 'local',
                tou: {
                    peak: { rate: 33.69, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.1 }
                },
                demand: { e: false }, asAt: '2026-07-31'
            },
            'CovaU Super Saver (Jemena, Flat)': {
                rateType: 'flat', daily: 114.42, flat: 24.72, feedIn: 1, cl: 20.9,
                demand: { e: false }, asAt: '2026-07-31'
            },
            'CovaU Super Saver (Jemena, TOU)': {
                rateType: 'tou', daily: 114.42, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 34.91, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.62 }
                },
                demand: { e: false }, asAt: '2026-07-31'
            },
            'CovaU Super Saver (Powercor, Flat)': {
                rateType: 'flat', daily: 124.24, flat: 25.4, feedIn: 1, cl: 19.8,
                demand: { e: false }, asAt: '2026-07-31'
            },
            'CovaU Super Saver (Powercor, TOU)': {
                rateType: 'tou', daily: 124.24, feedIn: 1, cl: 19.8, clock: 'local',
                tou: {
                    peak: { rate: 37.42, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.44 }
                },
                demand: { e: false }, asAt: '2026-07-31'
            },
            'CovaU Super Saver (United Energy, Flat)': {
                rateType: 'flat', daily: 107.21, flat: 25.9, feedIn: 1, cl: 19.8,
                demand: { e: false }, asAt: '2026-07-31'
            },
            'CovaU Super Saver (United Energy, TOU)': {
                rateType: 'tou', daily: 107.21, feedIn: 1, cl: 19.8, clock: 'local',
                tou: {
                    peak: { rate: 35.82, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21 }
                },
                demand: { e: false }, asAt: '2026-07-31'
            },
            'CovaU Super Saver Two Rate (AusNet Services, TOU)': {
                rateType: 'tou', daily: 115.41, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 39.36, windows: [{ start: '08:00', end: '20:00', days: WEEKDAYS }] },
                    offpeak: { rate: 19.84 }
                },
                demand: { e: false }, asAt: '2026-07-31'
            },
            'Engie _ ENGIE Essentials Elec (AusNet Services, Flat)': {
                rateType: 'flat', daily: 128.24, flat: 31.98, feedIn: 1, cl: 22.11,
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Essentials Elec (AusNet Services, TOU)': {
                rateType: 'tou', daily: 128.24, feedIn: 1, cl: 22.11, clock: 'local',
                tou: {
                    peak: { rate: 47.63, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.59, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.59 }
                },
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Essentials Elec (CitiPower, Flat)': {
                rateType: 'flat', daily: 121.13, flat: 25.96, feedIn: 1, cl: 16.59,
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Essentials Elec (CitiPower, TOU)': {
                rateType: 'tou', daily: 121.13, feedIn: 1, cl: 16.59, clock: 'local',
                tou: {
                    peak: { rate: 38.3, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.59, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.16 }
                },
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Essentials Elec (Jemena, Flat)': {
                rateType: 'flat', daily: 127.13, flat: 27.47, feedIn: 1, cl: 21.41,
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Essentials Elec (Jemena, TOU)': {
                rateType: 'tou', daily: 127.12, feedIn: 1, cl: 21.41, clock: 'local',
                tou: {
                    peak: { rate: 37.57, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.64, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.76 }
                },
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Essentials Elec (Powercor, Flat)': {
                rateType: 'flat', daily: 138.05, flat: 28.22, feedIn: 1, cl: 17.26,
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Essentials Elec (Powercor, TOU)': {
                rateType: 'tou', daily: 138.05, feedIn: 1, cl: 17.26, clock: 'local',
                tou: {
                    peak: { rate: 41.67, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.26, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.48 }
                },
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Essentials Elec (United Energy, Flat)': {
                rateType: 'flat', daily: 119.12, flat: 27.35, feedIn: 1, cl: 17.26,
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Essentials Elec (United Energy, TOU)': {
                rateType: 'tou', daily: 119.12, feedIn: 1, cl: 17.26, clock: 'local',
                tou: {
                    peak: { rate: 40.32, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.26, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.13 }
                },
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Movers Elec (AusNet Services, Flat)': {
                rateType: 'flat', daily: 124.39, flat: 31.02, feedIn: 1, cl: 21.45,
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Movers Elec (AusNet Services, TOU)': {
                rateType: 'tou', daily: 124.39, feedIn: 1, cl: 21.45, clock: 'local',
                tou: {
                    peak: { rate: 46.2, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.06, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.92 }
                },
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Movers Elec (CitiPower, Flat)': {
                rateType: 'flat', daily: 117.5, flat: 25.18, feedIn: 1, cl: 16.09,
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Movers Elec (CitiPower, TOU)': {
                rateType: 'tou', daily: 117.5, feedIn: 1, cl: 16.09, clock: 'local',
                tou: {
                    peak: { rate: 37.15, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.09, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.53 }
                },
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Movers Elec (Jemena, Flat)': {
                rateType: 'flat', daily: 123.31, flat: 26.64, feedIn: 1, cl: 20.76,
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Movers Elec (Jemena, TOU)': {
                rateType: 'tou', daily: 123.3, feedIn: 1, cl: 20.76, clock: 'local',
                tou: {
                    peak: { rate: 36.44, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.11, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.11 }
                },
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Movers Elec (Powercor, Flat)': {
                rateType: 'flat', daily: 133.91, flat: 27.37, feedIn: 1, cl: 16.74,
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Movers Elec (Powercor, TOU)': {
                rateType: 'tou', daily: 133.91, feedIn: 1, cl: 16.74, clock: 'local',
                tou: {
                    peak: { rate: 40.42, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.74, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.81 }
                },
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Movers Elec (United Energy, Flat)': {
                rateType: 'flat', daily: 115.55, flat: 26.53, feedIn: 1, cl: 16.74,
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ ENGIE Movers Elec (United Energy, TOU)': {
                rateType: 'tou', daily: 115.55, feedIn: 1, cl: 16.74, clock: 'local',
                tou: {
                    peak: { rate: 39.11, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.74, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.47 }
                },
                demand: { e: false }, asAt: '2026-06-30'
            },
            'Engie _ Everyday Elec (AusNet Services, Flat)': {
                rateType: 'flat', daily: 112.85, flat: 28.14, feedIn: 1, cl: 19.46,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ Everyday Elec (AusNet Services, TOU)': {
                rateType: 'tou', daily: 112.85, feedIn: 1, cl: 19.46, clock: 'local',
                tou: {
                    peak: { rate: 41.91, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 15.48, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.88 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ Everyday Elec (CitiPower, Flat)': {
                rateType: 'flat', daily: 106.6, flat: 22.84, feedIn: 1, cl: 14.6,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ Everyday Elec (CitiPower, TOU)': {
                rateType: 'tou', daily: 106.6, feedIn: 1, cl: 14.6, clock: 'local',
                tou: {
                    peak: { rate: 33.71, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 14.6, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 18.62 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ Everyday Elec (Jemena, Flat)': {
                rateType: 'flat', daily: 111.87, flat: 24.17, feedIn: 1, cl: 18.84,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ Everyday Elec (Jemena, TOU)': {
                rateType: 'tou', daily: 111.86, feedIn: 1, cl: 18.84, clock: 'local',
                tou: {
                    peak: { rate: 33.06, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 15.53, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.15 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ Everyday Elec (Powercor, Flat)': {
                rateType: 'flat', daily: 121.48, flat: 24.83, feedIn: 1, cl: 15.19,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ Everyday Elec (Powercor, TOU)': {
                rateType: 'tou', daily: 121.48, feedIn: 1, cl: 15.19, clock: 'local',
                tou: {
                    peak: { rate: 36.67, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 15.19, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.79 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ Everyday Elec (United Energy, Flat)': {
                rateType: 'flat', daily: 104.82, flat: 24.06, feedIn: 1, cl: 15.19,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ Everyday Elec (United Energy, TOU)': {
                rateType: 'tou', daily: 104.82, feedIn: 1, cl: 15.19, clock: 'local',
                tou: {
                    peak: { rate: 35.48, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 15.19, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.48 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ENGIE Seniors Elec (AusNet Services, Flat)': {
                rateType: 'flat', daily: 111.57, flat: 27.82, feedIn: 1, cl: 19.24,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ENGIE Seniors Elec (AusNet Services, TOU)': {
                rateType: 'tou', daily: 111.57, feedIn: 1, cl: 19.24, clock: 'local',
                tou: {
                    peak: { rate: 41.44, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 15.3, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.66 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ENGIE Seniors Elec (CitiPower, Flat)': {
                rateType: 'flat', daily: 105.38, flat: 22.59, feedIn: 1, cl: 14.43,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ENGIE Seniors Elec (CitiPower, TOU)': {
                rateType: 'tou', daily: 105.38, feedIn: 1, cl: 14.43, clock: 'local',
                tou: {
                    peak: { rate: 33.32, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 14.43, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 18.41 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ENGIE Seniors Elec (Jemena, Flat)': {
                rateType: 'flat', daily: 110.6, flat: 23.9, feedIn: 1, cl: 18.62,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ENGIE Seniors Elec (Jemena, TOU)': {
                rateType: 'tou', daily: 110.59, feedIn: 1, cl: 18.62, clock: 'local',
                tou: {
                    peak: { rate: 32.68, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 15.35, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 18.93 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ENGIE Seniors Elec (Powercor, Flat)': {
                rateType: 'flat', daily: 120.1, flat: 24.55, feedIn: 1, cl: 15.02,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ENGIE Seniors Elec (Powercor, TOU)': {
                rateType: 'tou', daily: 120.1, feedIn: 1, cl: 15.02, clock: 'local',
                tou: {
                    peak: { rate: 36.25, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 15.02, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.56 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ENGIE Seniors Elec (United Energy, Flat)': {
                rateType: 'flat', daily: 103.63, flat: 23.79, feedIn: 1, cl: 15.02,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie _ENGIE Seniors Elec (United Energy, TOU)': {
                rateType: 'tou', daily: 103.63, feedIn: 1, cl: 15.02, clock: 'local',
                tou: {
                    peak: { rate: 35.07, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 15.02, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.25 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Movers Elec (AusNet Services, Flat)': {
                rateType: 'flat', daily: 116.7, flat: 29.1, feedIn: 1, cl: 20.12,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Movers Elec (AusNet Services, TOU)': {
                rateType: 'tou', daily: 116.7, feedIn: 1, cl: 20.12, clock: 'local',
                tou: {
                    peak: { rate: 43.34, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.01, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.56 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Movers Elec (CitiPower, Flat)': {
                rateType: 'flat', daily: 110.23, flat: 23.62, feedIn: 1, cl: 15.1,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Movers Elec (CitiPower, TOU)': {
                rateType: 'tou', daily: 110.23, feedIn: 1, cl: 15.1, clock: 'local',
                tou: {
                    peak: { rate: 34.85, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 15.1, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.26 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Movers Elec (Jemena, Flat)': {
                rateType: 'flat', daily: 115.69, flat: 24.99, feedIn: 1, cl: 19.48,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Movers Elec (Jemena, TOU)': {
                rateType: 'tou', daily: 115.68, feedIn: 1, cl: 19.48, clock: 'local',
                tou: {
                    peak: { rate: 34.18, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.06, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.8 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Movers Elec (Powercor, Flat)': {
                rateType: 'flat', daily: 125.63, flat: 25.68, feedIn: 1, cl: 15.71,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Movers Elec (Powercor, TOU)': {
                rateType: 'tou', daily: 125.63, feedIn: 1, cl: 15.71, clock: 'local',
                tou: {
                    peak: { rate: 37.92, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 15.71, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.46 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Movers Elec (United Energy, Flat)': {
                rateType: 'flat', daily: 108.4, flat: 24.88, feedIn: 1, cl: 15.71,
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Movers Elec (United Energy, TOU)': {
                rateType: 'tou', daily: 108.4, feedIn: 1, cl: 15.71, clock: 'local',
                tou: {
                    peak: { rate: 36.69, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 15.71, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.14 }
                },
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Solar Elec (AusNet Services, Flat)': {
                rateType: 'flat', daily: 128.24, flat: 31.98, feedIn: 1, cl: 22.11, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Solar Elec (AusNet Services, TOU)': {
                rateType: 'tou', daily: 128.24, feedIn: 1, cl: 22.11, clock: 'local',
                tou: {
                    peak: { rate: 47.63, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.59, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.59 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Solar Elec (CitiPower, Flat)': {
                rateType: 'flat', daily: 121.13, flat: 25.96, feedIn: 1, cl: 16.59, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Solar Elec (CitiPower, TOU)': {
                rateType: 'tou', daily: 121.13, feedIn: 1, cl: 16.59, clock: 'local',
                tou: {
                    peak: { rate: 38.3, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.59, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.16 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Solar Elec (Jemena, Flat)': {
                rateType: 'flat', daily: 127.13, flat: 27.47, feedIn: 1, cl: 21.41, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Solar Elec (Jemena, TOU)': {
                rateType: 'tou', daily: 127.12, feedIn: 1, cl: 21.41, clock: 'local',
                tou: {
                    peak: { rate: 37.57, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.64, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.76 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Solar Elec (Powercor, Flat)': {
                rateType: 'flat', daily: 138.05, flat: 28.22, feedIn: 1, cl: 17.26, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Solar Elec (Powercor, TOU)': {
                rateType: 'tou', daily: 138.05, feedIn: 1, cl: 17.26, clock: 'local',
                tou: {
                    peak: { rate: 41.67, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.26, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.48 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Solar Elec (United Energy, Flat)': {
                rateType: 'flat', daily: 119.12, flat: 27.35, feedIn: 1, cl: 17.26, clock: 'local',
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Engie Solar Elec (United Energy, TOU)': {
                rateType: 'tou', daily: 119.12, feedIn: 1, cl: 17.26, clock: 'local',
                tou: {
                    peak: { rate: 40.32, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.26, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.13 }
                },
                feedInWindows: [{ rate: 8, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-12-22'
            },
            'Flipped Energy Freedom (AusNet Services, TOU)': {
                rateType: 'tou', daily: 86.64, feedIn: 0, cl: 17.68, clock: 'local',
                tou: {
                    peak: { rate: 59.03, windows: [{ start: '17:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 18.24, windows: [{ start: '09:00', end: '17:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.89 }
                },
                demand: { e: false }, asAt: '2026-03-31'
            },
            'Flipped Energy Freedom (CitiPower, TOU)': {
                rateType: 'tou', daily: 78.27, feedIn: 0, cl: 15.42, clock: 'local',
                tou: {
                    peak: { rate: 49.35, windows: [{ start: '17:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 13.9, windows: [{ start: '09:00', end: '17:00', days: ALL_DAYS }] },
                    offpeak: { rate: 16.39 }
                },
                demand: { e: false }, asAt: '2026-05-31'
            },
            'Flipped Energy Freedom (Jemena, TOU)': {
                rateType: 'tou', daily: 80.07, feedIn: 0, cl: 17.16, clock: 'local',
                tou: {
                    peak: { rate: 50.04, windows: [{ start: '17:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 14.93, windows: [{ start: '09:00', end: '17:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.6 }
                },
                demand: { e: false }, asAt: '2026-03-31'
            },
            'Flipped Energy Freedom (Powercor, TOU)': {
                rateType: 'tou', daily: 88.43, feedIn: 0, cl: 16.93, clock: 'local',
                tou: {
                    peak: { rate: 52.7, windows: [{ start: '17:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.19, windows: [{ start: '09:00', end: '17:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.55 }
                },
                demand: { e: false }, asAt: '2026-05-31'
            },
            'Flipped Energy Freedom (United Energy, TOU)': {
                rateType: 'tou', daily: 78.65, feedIn: 0, cl: 16.66, clock: 'local',
                tou: {
                    peak: { rate: 50.89, windows: [{ start: '17:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 14.44, windows: [{ start: '09:00', end: '17:00', days: ALL_DAYS }] },
                    offpeak: { rate: 16.48 }
                },
                demand: { e: false }, asAt: '2026-05-31'
            },
            'GloBird CLASSIC AusNet Services (AusNet Services, TOU)': {
                rateType: 'tou', daily: 128.24, feedIn: 0, cl: 22.11, clock: 'local',
                tou: {
                    peak: { rate: 47.64, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.59, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.6 }
                },
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird CLASSIC Citipower (CitiPower, TOU)': {
                rateType: 'tou', daily: 121.14, feedIn: 0, cl: 16.59, clock: 'local',
                tou: {
                    peak: { rate: 38.31, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.59, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.17 }
                },
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird CLASSIC Flat Rate (AusNet Services, Flat)': {
                rateType: 'flat', daily: 128.24, flat: 31.98, feedIn: 0, cl: 22.11, clock: 'local',
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird CLASSIC Flat Rate (CitiPower, Flat)': {
                rateType: 'flat', daily: 121.14, flat: 25.96, feedIn: 0, cl: 16.59, clock: 'local',
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird CLASSIC Flat Rate (Jemena, Flat)': {
                rateType: 'flat', daily: 127.13, flat: 27.47, feedIn: 0, cl: 21.41, clock: 'local',
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird CLASSIC Flat Rate (Powercor, Flat)': {
                rateType: 'flat', daily: 138.05, flat: 28.22, feedIn: 0, cl: 17.26, clock: 'local',
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird CLASSIC Flat Rate (United Energy, Flat)': {
                rateType: 'flat', daily: 119.12, flat: 27.35, feedIn: 0, cl: 17.26, clock: 'local',
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird CLASSIC Jemena (Jemena, TOU)': {
                rateType: 'tou', daily: 127.12, feedIn: 0, cl: 21.41, clock: 'local',
                tou: {
                    peak: { rate: 37.57, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.65, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.76 }
                },
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird CLASSIC Powercor (Powercor, TOU)': {
                rateType: 'tou', daily: 138.05, feedIn: 0, cl: 17.26, clock: 'local',
                tou: {
                    peak: { rate: 41.67, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.26, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.49 }
                },
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird CLASSIC United Energy (United Energy, TOU)': {
                rateType: 'tou', daily: 119.12, feedIn: 0, cl: 17.26, clock: 'local',
                tou: {
                    peak: { rate: 40.32, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.26, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.14 }
                },
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird FullHouse Citipower (CitiPower, TOU)': {
                rateType: 'tou', daily: 110, feedIn: 0, cl: 17.05, clock: 'local',
                tou: {
                    peak: { rate: 40.7, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.38, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.67 }
                },
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird FullHouse Jemena (Jemena, TOU)': {
                rateType: 'tou', daily: 113.3, feedIn: 0, cl: 21.89, clock: 'local',
                tou: {
                    peak: { rate: 40.7, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 18.15, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.33 }
                },
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird FullHouse Powercor (Powercor, TOU)': {
                rateType: 'tou', daily: 125.4, feedIn: 0, cl: 17.71, clock: 'local',
                tou: {
                    peak: { rate: 44, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 18.48, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 23.1 }
                },
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird FullHouse United Energy (United Energy, TOU)': {
                rateType: 'tou', daily: 110, feedIn: 0, cl: 17.82, clock: 'local',
                tou: {
                    peak: { rate: 42.9, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.6, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.33 }
                },
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird GloHome AusNet Services (AusNet Services, TOU)': {
                rateType: 'tou', daily: 119.9, feedIn: 0, cl: 23.76, clock: 'local',
                tou: {
                    peak: { rate: 51.7, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 19.25, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.97 }
                },
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird GloHome Citipower (CitiPower, TOU)': {
                rateType: 'tou', daily: 108.9, feedIn: 0, cl: 17.93, clock: 'local',
                tou: {
                    peak: { rate: 42.02, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 18.15, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 23.98 }
                },
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird GloHome Jemena (Jemena, TOU)': {
                rateType: 'tou', daily: 113.3, feedIn: 0, cl: 22.99, clock: 'local',
                tou: {
                    peak: { rate: 42.02, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 19.03, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.53 }
                },
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird GloHome Powercor (Powercor, TOU)': {
                rateType: 'tou', daily: 126.5, feedIn: 0, cl: 18.7, clock: 'local',
                tou: {
                    peak: { rate: 45.76, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 18.92, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 25.3 }
                },
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'GloBird GloHome United Energy (United Energy, TOU)': {
                rateType: 'tou', daily: 105.6, feedIn: 0, cl: 18.7, clock: 'local',
                tou: {
                    peak: { rate: 44.88, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 18.7, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.97 }
                },
                feedInWindows: [
                    { rate: 3, start: '16:00', end: '21:00', days: ALL_DAYS },
                    { rate: 0.1, start: '21:00', end: '00:00', days: ALL_DAYS },
                    { rate: 0.1, start: '00:00', end: '10:00', days: ALL_DAYS },
                    { rate: 0.1, start: '14:00', end: '16:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-12-19'
            },
            'Kogan Basic (AusNet Services, Flat)': {
                rateType: 'flat', daily: 128.24, flat: 31.98, feedIn: 1, cl: 22.11,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan Basic (AusNet Services, TOU)': {
                rateType: 'tou', daily: 128.24, feedIn: 1, cl: 22.11, clock: 'local',
                tou: {
                    peak: { rate: 47.64, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.59, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.6 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan Basic (CitiPower, Flat)': {
                rateType: 'flat', daily: 121.14, flat: 25.96, feedIn: 1, cl: 16.59,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan Basic (CitiPower, TOU)': {
                rateType: 'tou', daily: 121.14, feedIn: 1, cl: 16.59, clock: 'local',
                tou: {
                    peak: { rate: 38.31, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.59, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.17 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan Basic (Jemena, Flat)': {
                rateType: 'flat', daily: 127.13, flat: 27.47, feedIn: 1, cl: 21.41,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan Basic (Jemena, TOU)': {
                rateType: 'tou', daily: 127.12, feedIn: 1, cl: 21.41, clock: 'local',
                tou: {
                    peak: { rate: 37.57, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.65, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.76 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan Basic (Powercor, Flat)': {
                rateType: 'flat', daily: 138.05, flat: 28.22, feedIn: 1, cl: 17.26,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan Basic (Powercor, TOU)': {
                rateType: 'tou', daily: 138.05, feedIn: 1, cl: 17.26, clock: 'local',
                tou: {
                    peak: { rate: 41.67, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.26, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.49 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan Basic (United Energy, Flat)': {
                rateType: 'flat', daily: 119.12, flat: 27.35, feedIn: 1, cl: 17.26,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan Basic (United Energy, TOU)': {
                rateType: 'tou', daily: 119.12, feedIn: 1, cl: 17.26, clock: 'local',
                tou: {
                    peak: { rate: 40.32, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.26, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.14 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan Shift (AusNet Services, TOU)': {
                rateType: 'tou', daily: 122.76, feedIn: 0, cl: 22.11, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 49.82, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 19.76, windows: [{ start: '14:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.78 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan Shift (CitiPower, TOU)': {
                rateType: 'tou', daily: 115.66, feedIn: 0, cl: 16.59, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 40.36, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 18.64, windows: [{ start: '14:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 23.22 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan Shift (Jemena, TOU)': {
                rateType: 'tou', daily: 121.64, feedIn: 0, cl: 21.41, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 39.75, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 19.83, windows: [{ start: '14:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 23.94 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan Shift (Powercor, TOU)': {
                rateType: 'tou', daily: 132.57, feedIn: 0, cl: 17.26, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 43.81, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 19.39, windows: [{ start: '14:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.62 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan Shift (United Energy, TOU)': {
                rateType: 'tou', daily: 113.64, feedIn: 0, cl: 17.26, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 42.45, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 19.39, windows: [{ start: '14:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.27 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan with free FIRST (AusNet Services, Flat)': {
                rateType: 'flat', daily: 106.01, flat: 26.44, feedIn: 2, cl: 18.28,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan with free FIRST (AusNet Services, TOU)': {
                rateType: 'tou', daily: 106.01, feedIn: 2, cl: 18.28, clock: 'local',
                tou: {
                    peak: { rate: 39.38, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 14.54, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 18.68 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan with free FIRST (CitiPower, Flat)': {
                rateType: 'flat', daily: 100.61, flat: 21.56, feedIn: 2, cl: 13.78,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan with free FIRST (CitiPower, TOU)': {
                rateType: 'tou', daily: 100.61, feedIn: 2, cl: 13.78, clock: 'local',
                tou: {
                    peak: { rate: 31.82, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 13.78, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.58 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan with free FIRST (Jemena, Flat)': {
                rateType: 'flat', daily: 104.11, flat: 22.5, feedIn: 2, cl: 17.53,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan with free FIRST (Jemena, TOU)': {
                rateType: 'tou', daily: 104.1, feedIn: 2, cl: 17.53, clock: 'local',
                tou: {
                    peak: { rate: 30.77, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 14.45, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.82 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan with free FIRST (Powercor, Flat)': {
                rateType: 'flat', daily: 114.17, flat: 23.34, feedIn: 2, cl: 14.27,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan with free FIRST (Powercor, TOU)': {
                rateType: 'tou', daily: 114.17, feedIn: 2, cl: 14.27, clock: 'local',
                tou: {
                    peak: { rate: 34.46, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 14.27, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 18.6 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan with free FIRST (United Energy, Flat)': {
                rateType: 'flat', daily: 96.61, flat: 22.18, feedIn: 2, cl: 14,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Kogan with free FIRST (United Energy, TOU)': {
                rateType: 'tou', daily: 96.61, feedIn: 2, cl: 14, clock: 'local',
                tou: {
                    peak: { rate: 32.7, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 14, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.96 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Basic (AusNet Services, Flat)': {
                rateType: 'flat', daily: 128.24, flat: 31.98, feedIn: 1, cl: 22.11,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Basic (CitiPower, Flat)': {
                rateType: 'flat', daily: 121.14, flat: 25.96, feedIn: 1, cl: 16.59,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Basic (Jemena, Flat)': {
                rateType: 'flat', daily: 127.13, flat: 27.47, feedIn: 1, cl: 21.41,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Basic (Powercor, Flat)': {
                rateType: 'flat', daily: 138.05, flat: 28.22, feedIn: 1, cl: 17.26,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Basic (Time of Use) (AusNet Services, TOU)': {
                rateType: 'tou', daily: 128.24, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 47.64, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.59, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.6 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Basic (Time of Use) (CitiPower, TOU)': {
                rateType: 'tou', daily: 121.14, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 38.31, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.59, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.17 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Basic (Time of Use) (Jemena, TOU)': {
                rateType: 'tou', daily: 127.12, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 37.57, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.65, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.76 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Basic (Time of Use) (Powercor, TOU)': {
                rateType: 'tou', daily: 138.05, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 41.67, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.26, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.49 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Basic (Time of Use) (United Energy, TOU)': {
                rateType: 'tou', daily: 119.12, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 40.32, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 17.26, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.14 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Basic (TOU 5 Day) (AusNet Services, TOU)': {
                rateType: 'tou', daily: 133.08, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 41.34, windows: [{ start: '07:00', end: '23:00', days: WEEKDAYS }] },
                    offpeak: { rate: 20.91 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Basic (TOU 5 Day) (CitiPower, TOU)': {
                rateType: 'tou', daily: 130.5, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 29.51, windows: [{ start: '07:00', end: '23:00', days: WEEKDAYS }] },
                    offpeak: { rate: 20.31 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Basic (TOU 5 Day) (Jemena, TOU)': {
                rateType: 'tou', daily: 129.77, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 34.39, windows: [{ start: '07:00', end: '23:00', days: WEEKDAYS }] },
                    offpeak: { rate: 19.43 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Basic (TOU 5 Day) (Powercor, TOU)': {
                rateType: 'tou', daily: 146.32, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 33.32, windows: [{ start: '07:00', end: '23:00', days: WEEKDAYS }] },
                    offpeak: { rate: 21.08 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Basic (TOU 5 Day) (United Energy, TOU)': {
                rateType: 'tou', daily: 115.64, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 36.16, windows: [{ start: '07:00', end: '23:00', days: WEEKDAYS }] },
                    offpeak: { rate: 18.44 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Basic (United Energy, Flat)': {
                rateType: 'flat', daily: 119.12, flat: 27.35, feedIn: 1, cl: 17.26,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Everyday Rewards (AusNet Services, Flat)': {
                rateType: 'flat', daily: 124.39, flat: 31.02, feedIn: 1, cl: 21.45,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Everyday Rewards (CitiPower, Flat)': {
                rateType: 'flat', daily: 117.5, flat: 25.18, feedIn: 1, cl: 16.09,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Everyday Rewards (Jemena, Flat)': {
                rateType: 'flat', daily: 123.31, flat: 26.64, feedIn: 1, cl: 20.77,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Everyday Rewards (Powercor, Flat)': {
                rateType: 'flat', daily: 133.91, flat: 27.37, feedIn: 1, cl: 16.74,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Everyday Rewards (United Energy, Flat)': {
                rateType: 'flat', daily: 115.54, flat: 26.53, feedIn: 1, cl: 16.74,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Go Variable (AusNet Services, Flat)': {
                rateType: 'flat', daily: 119.26, flat: 29.74, feedIn: 1, cl: 20.56,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Go Variable (CitiPower, Flat)': {
                rateType: 'flat', daily: 112.66, flat: 24.15, feedIn: 1, cl: 15.43,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Go Variable (Jemena, Flat)': {
                rateType: 'flat', daily: 118.23, flat: 25.54, feedIn: 1, cl: 19.91,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Go Variable (Powercor, Flat)': {
                rateType: 'flat', daily: 128.39, flat: 26.25, feedIn: 1, cl: 16.05,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Go Variable (TOU 5 Day) (AusNet Services, TOU)': {
                rateType: 'tou', daily: 123.76, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 38.45, windows: [{ start: '07:00', end: '23:00', days: WEEKDAYS }] },
                    offpeak: { rate: 19.44 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Go Variable (TOU 5 Day) (CitiPower, TOU)': {
                rateType: 'tou', daily: 121.36, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 27.45, windows: [{ start: '07:00', end: '23:00', days: WEEKDAYS }] },
                    offpeak: { rate: 18.89 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Go Variable (TOU 5 Day) (Jemena, TOU)': {
                rateType: 'tou', daily: 120.69, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 31.99, windows: [{ start: '07:00', end: '23:00', days: WEEKDAYS }] },
                    offpeak: { rate: 18.06 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Go Variable (TOU 5 Day) (Powercor, TOU)': {
                rateType: 'tou', daily: 136.08, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 30.99, windows: [{ start: '07:00', end: '23:00', days: WEEKDAYS }] },
                    offpeak: { rate: 19.6 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Go Variable (TOU 5 Day) (United Energy, TOU)': {
                rateType: 'tou', daily: 107.55, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 33.63, windows: [{ start: '07:00', end: '23:00', days: WEEKDAYS }] },
                    offpeak: { rate: 17.15 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Go Variable (United Energy, Flat)': {
                rateType: 'flat', daily: 110.78, flat: 25.43, feedIn: 1, cl: 16.05,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Solar Boost (AusNet Services, Flat)': {
                rateType: 'flat', daily: 128.24, flat: 31.98, feedIn: 1, cl: 22.11, clock: 'local',
                feedInWindows: [{ rate: 5, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Solar Boost (CitiPower, Flat)': {
                rateType: 'flat', daily: 121.14, flat: 25.96, feedIn: 1, cl: 16.59, clock: 'local',
                feedInWindows: [{ rate: 5, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Solar Boost (Jemena, Flat)': {
                rateType: 'flat', daily: 127.13, flat: 27.47, feedIn: 1, cl: 21.41, clock: 'local',
                feedInWindows: [{ rate: 5, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Solar Boost (Powercor, Flat)': {
                rateType: 'flat', daily: 138.05, flat: 28.22, feedIn: 1, cl: 17.26, clock: 'local',
                feedInWindows: [{ rate: 5, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Solar Boost (TOU 5 Day) (AusNet Services, TOU)': {
                rateType: 'tou', daily: 133.08, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 41.34, windows: [{ start: '07:00', end: '23:00', days: WEEKDAYS }] },
                    offpeak: { rate: 20.91 }
                },
                feedInWindows: [{ rate: 5, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Solar Boost (TOU 5 Day) (CitiPower, TOU)': {
                rateType: 'tou', daily: 130.5, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 29.51, windows: [{ start: '07:00', end: '23:00', days: WEEKDAYS }] },
                    offpeak: { rate: 20.31 }
                },
                feedInWindows: [{ rate: 5, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Solar Boost (TOU 5 Day) (Jemena, TOU)': {
                rateType: 'tou', daily: 129.77, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 34.39, windows: [{ start: '07:00', end: '23:00', days: WEEKDAYS }] },
                    offpeak: { rate: 19.43 }
                },
                feedInWindows: [{ rate: 5, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Solar Boost (TOU 5 Day) (Powercor, TOU)': {
                rateType: 'tou', daily: 146.32, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 33.32, windows: [{ start: '07:00', end: '23:00', days: WEEKDAYS }] },
                    offpeak: { rate: 21.08 }
                },
                feedInWindows: [{ rate: 5, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Solar Boost (TOU 5 Day) (United Energy, TOU)': {
                rateType: 'tou', daily: 115.64, feedIn: 1, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 36.16, windows: [{ start: '07:00', end: '23:00', days: WEEKDAYS }] },
                    offpeak: { rate: 18.44 }
                },
                feedInWindows: [{ rate: 5, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Solar Boost (United Energy, Flat)': {
                rateType: 'flat', daily: 119.12, flat: 27.35, feedIn: 1, cl: 17.26, clock: 'local',
                feedInWindows: [{ rate: 5, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Solar Partner Plus (AusNet Services, Flat)': {
                rateType: 'flat', daily: 128.24, flat: 31.98, feedIn: 1, cl: 22.11, clock: 'local',
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Solar Partner Plus (CitiPower, Flat)': {
                rateType: 'flat', daily: 121.14, flat: 25.96, feedIn: 1, cl: 16.59, clock: 'local',
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Solar Partner Plus (Jemena, Flat)': {
                rateType: 'flat', daily: 127.13, flat: 27.47, feedIn: 1, cl: 21.41, clock: 'local',
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Solar Partner Plus (Powercor, Flat)': {
                rateType: 'flat', daily: 138.05, flat: 28.22, feedIn: 1, cl: 17.26, clock: 'local',
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Origin Solar Partner Plus (United Energy, Flat)': {
                rateType: 'flat', daily: 119.12, flat: 27.35, feedIn: 1, cl: 17.26, clock: 'local',
                feedInWindows: [{ rate: 12, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 1 }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'OVO The EV Plan (AusNet Services, TOU)': {
                rateType: 'tou', daily: 143.08, feedIn: 0.5, cl: 22.77, clock: 'local',
                tou: {
                    superOffpeak: { rate: 4.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 32.93 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'OVO The EV Plan (CitiPower, TOU)': {
                rateType: 'tou', daily: 136.98, feedIn: 0.5, cl: 17.25, clock: 'local',
                tou: {
                    superOffpeak: { rate: 4.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 26.99 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'OVO The EV Plan (Jemena, TOU)': {
                rateType: 'tou', daily: 140.67, feedIn: 0.5, cl: 21.84, clock: 'local',
                tou: {
                    superOffpeak: { rate: 4.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 28.02 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'OVO The EV Plan (Powercor, TOU)': {
                rateType: 'tou', daily: 153.19, feedIn: 0.5, cl: 17.78, clock: 'local',
                tou: {
                    superOffpeak: { rate: 4.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 29.06 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'OVO The EV Plan (United Energy, TOU)': {
                rateType: 'tou', daily: 132.49, feedIn: 0.5, cl: 17.6, clock: 'local',
                tou: {
                    superOffpeak: { rate: 4.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 27.62 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'OVO The Free 4 Plan (AusNet Services, TOU)': {
                rateType: 'tou', daily: 132.08, feedIn: 0.5, cl: 22.77, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 49.06, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 23.28 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'OVO The Free 4 Plan (CitiPower, TOU)': {
                rateType: 'tou', daily: 125.98, feedIn: 0.5, cl: 17.25, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 39.07, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.59 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'OVO The Free 4 Plan (Jemena, TOU)': {
                rateType: 'tou', daily: 129.66, feedIn: 0.5, cl: 21.84, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 38.69, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.41 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'OVO The Free 4 Plan (Powercor, TOU)': {
                rateType: 'tou', daily: 142.19, feedIn: 0.5, cl: 17.78, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    shoulder: { rate: 29.06, windows: [
                        { start: '00:00', end: '11:00', days: ALL_DAYS },
                        { start: '15:00', end: '00:00', days: ALL_DAYS }
                    ] },
                    offpeak: { rate: 29.06 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'OVO The Free 4 Plan (United Energy, TOU)': {
                rateType: 'tou', daily: 120.31, feedIn: 0.5, cl: 17.6, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 41.12, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 22.57 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'OVO The One Plan (AusNet Services, Flat)': {
                rateType: 'flat', daily: 100.02, flat: 24.94, feedIn: 1.4, cl: 17.24,
                demand: { e: false }, asAt: '2026-10-29'
            },
            'OVO The One Plan (AusNet Services, TOU)': {
                rateType: 'tou', daily: 102.59, feedIn: 1.4, cl: 17.69, clock: 'local',
                tou: {
                    peak: { rate: 38.1, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 9.9, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 18.07 }
                },
                demand: { e: false }, asAt: '2026-10-29'
            },
            'OVO The One Plan (CitiPower, Flat)': {
                rateType: 'flat', daily: 92.06, flat: 19.72, feedIn: 1.4, cl: 12.61,
                demand: { e: false }, asAt: '2026-10-29'
            },
            'OVO The One Plan (CitiPower, TOU)': {
                rateType: 'tou', daily: 94.48, feedIn: 1.4, cl: 12.94, clock: 'local',
                tou: {
                    peak: { rate: 29.88, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 9.9, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 16.51 }
                },
                demand: { e: false }, asAt: '2026-10-29'
            },
            'OVO The One Plan (Jemena, Flat)': {
                rateType: 'flat', daily: 97.89, flat: 21.14, feedIn: 1.4, cl: 16.48,
                demand: { e: false }, asAt: '2026-10-29'
            },
            'OVO The One Plan (Jemena, TOU)': {
                rateType: 'tou', daily: 100.42, feedIn: 1.4, cl: 16.91, clock: 'local',
                tou: {
                    peak: { rate: 29.68, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 9.9, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.18 }
                },
                demand: { e: false }, asAt: '2026-10-29'
            },
            'OVO The One Plan (Powercor, Flat)': {
                rateType: 'flat', daily: 104.92, flat: 21.73, feedIn: 1.4, cl: 13.29,
                demand: { e: false }, asAt: '2026-10-29'
            },
            'OVO The One Plan (Powercor, TOU)': {
                rateType: 'tou', daily: 107.68, feedIn: 1.4, cl: 13.45, clock: 'local',
                tou: {
                    peak: { rate: 32.49, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 9.9, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.53 }
                },
                demand: { e: false }, asAt: '2026-10-29'
            },
            'OVO The One Plan (United Energy, Flat)': {
                rateType: 'flat', daily: 90.53, flat: 20.5, feedIn: 1.4, cl: 12.94,
                demand: { e: false }, asAt: '2026-10-29'
            },
            'OVO The One Plan (United Energy, TOU)': {
                rateType: 'tou', daily: 91.72, feedIn: 1.4, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 31.04, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 9.9, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.04 }
                },
                demand: { e: false }, asAt: '2026-10-29'
            },
            'Powershop Power House (AusNet Services, Flat)': {
                rateType: 'flat', daily: 106.01, flat: 26.44, feedIn: 2, cl: 18.28,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Power House (AusNet Services, TOU)': {
                rateType: 'tou', daily: 106.01, feedIn: 2, cl: 18.28, clock: 'local',
                tou: {
                    peak: { rate: 39.38, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 14.54, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 18.68 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Power House (CitiPower, Flat)': {
                rateType: 'flat', daily: 100.61, flat: 21.56, feedIn: 2, cl: 13.78,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Power House (CitiPower, TOU)': {
                rateType: 'tou', daily: 100.61, feedIn: 2, cl: 13.78, clock: 'local',
                tou: {
                    peak: { rate: 31.82, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 13.78, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.58 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Power House (Jemena, Flat)': {
                rateType: 'flat', daily: 104.11, flat: 22.5, feedIn: 2, cl: 17.53,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Power House (Jemena, TOU)': {
                rateType: 'tou', daily: 104.1, feedIn: 2, cl: 17.53, clock: 'local',
                tou: {
                    peak: { rate: 30.77, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 14.45, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.82 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Power House (Powercor, Flat)': {
                rateType: 'flat', daily: 114.17, flat: 23.34, feedIn: 2, cl: 14.27,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Power House (Powercor, TOU)': {
                rateType: 'tou', daily: 114.17, feedIn: 2, cl: 14.27, clock: 'local',
                tou: {
                    peak: { rate: 34.46, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 14.27, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 18.6 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Power House (United Energy, Flat)': {
                rateType: 'flat', daily: 96.61, flat: 22.18, feedIn: 2, cl: 14,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Power House (United Energy, TOU)': {
                rateType: 'tou', daily: 96.61, feedIn: 2, cl: 14, clock: 'local',
                tou: {
                    peak: { rate: 32.7, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 14, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.96 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Power Shift (AusNet Services, TOU)': {
                rateType: 'tou', daily: 122.76, feedIn: 0, cl: 22.11, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 49.82, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 19.76, windows: [{ start: '14:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.78 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Power Shift (CitiPower, TOU)': {
                rateType: 'tou', daily: 115.66, feedIn: 0, cl: 16.59, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 40.36, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 18.64, windows: [{ start: '14:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 23.22 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Power Shift (Jemena, TOU)': {
                rateType: 'tou', daily: 121.64, feedIn: 0, cl: 21.41, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 39.75, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 19.83, windows: [{ start: '14:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 23.94 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Power Shift (Powercor, TOU)': {
                rateType: 'tou', daily: 132.57, feedIn: 0, cl: 17.26, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 43.81, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 19.39, windows: [{ start: '14:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.62 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Power Shift (United Energy, TOU)': {
                rateType: 'tou', daily: 113.64, feedIn: 0, cl: 17.26, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 42.45, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 19.39, windows: [{ start: '14:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.27 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Switch Saver (AusNet Services, Flat)': {
                rateType: 'flat', daily: 120.69, flat: 30.1, feedIn: 2, cl: 18.28,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Switch Saver (AusNet Services, TOU)': {
                rateType: 'tou', daily: 121.8, feedIn: 2, cl: 18.28, clock: 'local',
                tou: {
                    peak: { rate: 45.25, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.71, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.46 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Switch Saver (CitiPower, Flat)': {
                rateType: 'flat', daily: 116.97, flat: 25.07, feedIn: 2, cl: 13.78,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Switch Saver (CitiPower, TOU)': {
                rateType: 'tou', daily: 117.28, feedIn: 2, cl: 13.78, clock: 'local',
                tou: {
                    peak: { rate: 37.09, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.06, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.5 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Switch Saver (Jemena, Flat)': {
                rateType: 'flat', daily: 120.38, flat: 26.01, feedIn: 2, cl: 17.53,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Switch Saver (Jemena, TOU)': {
                rateType: 'tou', daily: 121.21, feedIn: 2, cl: 17.53, clock: 'local',
                tou: {
                    peak: { rate: 35.82, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.83, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.75 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Switch Saver (Powercor, Flat)': {
                rateType: 'flat', daily: 131.08, flat: 26.79, feedIn: 2, cl: 14.27,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Switch Saver (Powercor, TOU)': {
                rateType: 'tou', daily: 131.57, feedIn: 2, cl: 14.27, clock: 'local',
                tou: {
                    peak: { rate: 39.72, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.45, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.43 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Switch Saver (United Energy, Flat)': {
                rateType: 'flat', daily: 112.19, flat: 25.76, feedIn: 2, cl: 14,
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Powershop Switch Saver (United Energy, TOU)': {
                rateType: 'tou', daily: 112.55, feedIn: 2, cl: 14, clock: 'local',
                tou: {
                    peak: { rate: 38.1, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.31, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.92 }
                },
                demand: { e: false }, asAt: '2026-09-30'
            },
            'Red Energy Living Energy Saver (AusNet Services, Flat)': {
                rateType: 'flat', daily: 126.48, flat: 25.85, feedIn: 1, cl: 21.57,
                demand: { e: false }, asAt: '2026-12-14'
            },
            'Red Energy Living Energy Saver (AusNet Services, TOU)': {
                rateType: 'tou', daily: 119.26, feedIn: 1, cl: 21.57, clock: 'local',
                tou: {
                    peak: { rate: 44.31, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.36, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.02 }
                },
                demand: { e: false }, asAt: '2026-12-14'
            },
            'Red Energy Living Energy Saver (CitiPower, Flat)': {
                rateType: 'flat', daily: 109.78, flat: 23.71, feedIn: 1, cl: 18.11,
                demand: { e: false }, asAt: '2026-12-14'
            },
            'Red Energy Living Energy Saver (CitiPower, TOU)': {
                rateType: 'tou', daily: 112.65, feedIn: 1, cl: 18.11, clock: 'local',
                tou: {
                    peak: { rate: 35.63, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 15.43, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.69 }
                },
                demand: { e: false }, asAt: '2026-12-14'
            },
            'Red Energy Living Energy Saver (Jemena, Flat)': {
                rateType: 'flat', daily: 109.84, flat: 23.6, feedIn: 1, cl: 20.81,
                demand: { e: false }, asAt: '2026-12-14'
            },
            'Red Energy Living Energy Saver (Jemena, TOU)': {
                rateType: 'tou', daily: 118.22, feedIn: 1, cl: 20.81, clock: 'local',
                tou: {
                    peak: { rate: 34.94, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.41, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.24 }
                },
                demand: { e: false }, asAt: '2026-12-14'
            },
            'Red Energy Living Energy Saver (Powercor, Flat)': {
                rateType: 'flat', daily: 118.8, flat: 23.98, feedIn: 1, cl: 19.1,
                demand: { e: false }, asAt: '2026-12-14'
            },
            'Red Energy Living Energy Saver (Powercor, TOU)': {
                rateType: 'tou', daily: 128.39, feedIn: 1, cl: 19.1, clock: 'local',
                tou: {
                    peak: { rate: 38.75, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.05, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.91 }
                },
                demand: { e: false }, asAt: '2026-12-14'
            },
            'Red Energy Living Energy Saver (United Energy, Flat)': {
                rateType: 'flat', daily: 104.28, flat: 23.57, feedIn: 1, cl: 18.94,
                demand: { e: false }, asAt: '2026-12-14'
            },
            'Red Energy Living Energy Saver (United Energy, TOU)': {
                rateType: 'tou', daily: 110.78, feedIn: 1, cl: 18.94, clock: 'local',
                tou: {
                    peak: { rate: 37.5, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.05, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.59 }
                },
                demand: { e: false }, asAt: '2026-12-14'
            },
            'Sumo Online Saver (AusNet Services, Flat)': {
                rateType: 'flat', daily: 119.08, flat: 24.28, feedIn: 0, cl: 17.64,
                demand: { e: false }, asAt: '2026-10-19'
            },
            'Sumo Online Saver (AusNet Services, TOU)': {
                rateType: 'tou', daily: 103.55, feedIn: 0, cl: 17.64, clock: 'local',
                tou: {
                    peak: { rate: 38, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 14.04, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 18.03 }
                },
                demand: { e: false }, asAt: '2026-10-19'
            },
            'Sumo Online Saver (CitiPower, Flat)': {
                rateType: 'flat', daily: 97.2, flat: 18.91, feedIn: 0, cl: 13.24,
                demand: { e: false }, asAt: '2026-10-19'
            },
            'Sumo Online Saver (CitiPower, TOU)': {
                rateType: 'tou', daily: 97.81, feedIn: 0, cl: 13.24, clock: 'local',
                tou: {
                    peak: { rate: 30.57, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 13.24, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 16.9 }
                },
                demand: { e: false }, asAt: '2026-10-19'
            },
            'Sumo Online Saver (Jemena, Flat)': {
                rateType: 'flat', daily: 99.87, flat: 20.64, feedIn: 0, cl: 17.08,
                demand: { e: false }, asAt: '2026-10-19'
            },
            'Sumo Online Saver (Jemena, TOU)': {
                rateType: 'tou', daily: 102.64, feedIn: 0, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 29.98, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 14.08, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.36 }
                },
                demand: { e: false }, asAt: '2026-10-19'
            },
            'Sumo Online Saver (Powercor, Flat)': {
                rateType: 'flat', daily: 108.89, flat: 21.04, feedIn: 0, cl: 13.77,
                demand: { e: false }, asAt: '2026-10-19'
            },
            'Sumo Online Saver (Powercor, TOU)': {
                rateType: 'tou', daily: 111.47, feedIn: 0, cl: 13.77, clock: 'local',
                tou: {
                    peak: { rate: 33.25, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 13.77, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.94 }
                },
                demand: { e: false }, asAt: '2026-10-19'
            },
            'Sumo Online Saver (United Energy, Flat)': {
                rateType: 'flat', daily: 87.9, flat: 20.12, feedIn: 0, cl: 13.77,
                demand: { e: false }, asAt: '2026-10-19'
            },
            'Sumo Online Saver (United Energy, TOU)': {
                rateType: 'tou', daily: 96.2, feedIn: 0, cl: 13.77, clock: 'local',
                tou: {
                    peak: { rate: 32.17, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 13.77, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 17.66 }
                },
                demand: { e: false }, asAt: '2026-10-19'
            },
            'Sumo Static (AusNet Services, Flat)': {
                rateType: 'flat', daily: 121.82, flat: 30.38, feedIn: 0, cl: 21, clock: 'local',
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '00:00', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-10-20'
            },
            'Sumo Static (AusNet Services, TOU)': {
                rateType: 'tou', daily: 121.82, feedIn: 0, cl: 21, clock: 'local',
                tou: {
                    peak: { rate: 45.24, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.71, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.46 }
                },
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '00:00', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-10-20'
            },
            'Sumo Static (CitiPower, Flat)': {
                rateType: 'flat', daily: 115.05, flat: 24.66, feedIn: 0, cl: 15.76, clock: 'local',
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '00:00', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-10-20'
            },
            'Sumo Static (CitiPower, TOU)': {
                rateType: 'tou', daily: 115.07, feedIn: 0, cl: 15.76, clock: 'local',
                tou: {
                    peak: { rate: 36.39, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 15.76, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.11 }
                },
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '00:00', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-10-20'
            },
            'Sumo Static (Jemena, Flat)': {
                rateType: 'flat', daily: 120.77, flat: 26.09, feedIn: 0, cl: 20.34, clock: 'local',
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '00:00', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-10-20'
            },
            'Sumo Static (Jemena, TOU)': {
                rateType: 'tou', daily: 120.76, feedIn: 0, cl: 20.34, clock: 'local',
                tou: {
                    peak: { rate: 35.68, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.76, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 20.67 }
                },
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '00:00', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-10-20'
            },
            'Sumo Static (Powercor, Flat)': {
                rateType: 'flat', daily: 131.14, flat: 26.81, feedIn: 0, cl: 16.4, clock: 'local',
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '00:00', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-10-20'
            },
            'Sumo Static (Powercor, TOU)': {
                rateType: 'tou', daily: 131.14, feedIn: 0, cl: 16.4, clock: 'local',
                tou: {
                    peak: { rate: 39.59, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.4, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.36 }
                },
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '00:00', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-10-20'
            },
            'Sumo Static (United Energy, Flat)': {
                rateType: 'flat', daily: 113.17, flat: 25.98, feedIn: 0, cl: 16.4, clock: 'local',
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '00:00', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-10-20'
            },
            'Sumo Static (United Energy, TOU)': {
                rateType: 'tou', daily: 113.17, feedIn: 0, cl: 16.4, clock: 'local',
                tou: {
                    peak: { rate: 38.3, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.4, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 21.02 }
                },
                feedInWindows: [{ rate: 3.3, start: '00:00', end: '00:00', days: ALL_DAYS, capKwh: 9, overRate: 0 }],
                demand: { e: false }, asAt: '2026-10-20'
            }
            // END CDR-MANAGED VIC PLANS
        },
        WA: {
            // BEGIN REGULATED WA PLANS (updated monthly by scripts/update-plans.js)
            'Synergy Home Plan A1 (Flat)': {
                rateType: 'flat', daily: 119.2419, flat: 33.2621, feedIn: 2, cl: 0, clock: 'local',
                feedInWindows: [{ rate: 10, start: '15:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-07-01'
            },
            'Synergy Midday Saver (TOU)': {
                rateType: 'tou', daily: 132.7806, feedIn: 2, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 55.3253, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 8.852, windows: [{ start: '09:00', end: '15:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.3431 }
                },
                feedInWindows: [{ rate: 10, start: '15:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-07-01'
            },
            'Synergy EV Add On (TOU)': {
                rateType: 'tou', daily: 132.7806, feedIn: 2, cl: 0, clock: 'local',
                tou: {
                    superOffpeak: { rate: 8.852, windows: [{ start: '09:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 55.3253, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 19.9172, windows: [{ start: '23:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.3431 }
                },
                feedInWindows: [{ rate: 10, start: '15:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-07-01'
            }
            // END REGULATED WA PLANS
        }
    };

    Amber.cloneTemplates = function () {
        return JSON.parse(JSON.stringify(Amber.supplierTemplates));
    };

    /**
     * A short fingerprint of a plan's prices and times. The plan form remembers the fingerprint
     * of the built-in plan it was filled from, so a later version of the app with new prices for
     * that plan can tell the saved form is out of date (app-plan-form.js loadAllSettings).
     */
    Amber.templateSignature = function (plan) {
        const text = JSON.stringify(plan || null);
        let hash = 5381;
        for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
        return `${text.length}.${hash.toString(36)}`;
    };

    Amber.templateAsAt = function (plan) {
        if (plan && plan.asAt) return plan.asAt;
        return Amber.TEMPLATES_AS_AT;
    };

    const CDR_DAY_MAP = {
        SUN: 0, SUNDAY: 0,
        MON: 1, MONDAY: 1,
        TUE: 2, TUESDAY: 2,
        WED: 3, WEDNESDAY: 3,
        THU: 4, THURSDAY: 4,
        FRI: 5, FRIDAY: 5,
        SAT: 6, SATURDAY: 6
    };

    function cdrDays(daysArr) {
        if (!Array.isArray(daysArr) || !daysArr.length) return ALL_DAYS.slice();
        const out = [];
        daysArr.forEach((d) => {
            const key = String(d || '').trim().toUpperCase();
            if (key === 'ALL') ALL_DAYS.forEach((n) => { if (!out.includes(n)) out.push(n); });
            else if (key === 'WEEKDAYS') [1, 2, 3, 4, 5].forEach((n) => { if (!out.includes(n)) out.push(n); });
            else if (key === 'WEEKENDS') [0, 6].forEach((n) => { if (!out.includes(n)) out.push(n); });
            else if (CDR_DAY_MAP[key] != null && !out.includes(CDR_DAY_MAP[key])) out.push(CDR_DAY_MAP[key]);
        });
        return out;
    }

    function cdrPeriodMonths(startDate, endDate) {
        if (!startDate || !endDate) return null;
        const smMatch = String(startDate).match(/(?:\d{4}-)?(\d{1,2})-\d{1,2}/);
        const emMatch = String(endDate).match(/(?:\d{4}-)?(\d{1,2})-\d{1,2}/);
        if (!smMatch || !emMatch) return null;
        const sm = parseInt(smMatch[1], 10);
        const em = parseInt(emMatch[1], 10);
        if (!(sm >= 1 && sm <= 12 && em >= 1 && em <= 12)) return null;
        const out = [];
        let cur = sm;
        for (let guard = 0; guard < 12; guard++) {
            out.push(cur);
            if (cur === em) break;
            cur = cur === 12 ? 1 : cur + 1;
        }
        return out.length && out.length < 12 ? out : null;
    }

    function cdrTime(t) {
        if (!t) return '00:00';
        const m = String(t).trim().match(/^(\d{1,2}):(\d{2})/);
        if (!m) return '00:00';
        const hh = parseInt(m[1], 10);
        const mm = parseInt(m[2], 10);
        if ((hh === 23 && mm === 59) || (hh === 24 && mm === 0)) return '23:59';
        return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    }

    function cdrCents(amount, withGst, dollarsOnly) {
        const v = parseFloat(amount);
        if (!Number.isFinite(v)) return 0;
        // CDR unitPrice / dailySupplyCharge are in dollars ($/kWh or $/day) when < 5, or already cents when larger;
        // demandCharges in AER CDR are always in dollars (e.g. $7.00-$15.00/kW/month), so dollarsOnly skips the < 5 guess.
        const cents = (dollarsOnly || Math.abs(v) < 5) ? v * 100 : v;
        return Math.round(cents * (withGst ? 1.1 : 1) * 10000) / 10000;
    }

    /**
     * Parse an Energy Made Easy / AER Consumer Data Right (CDR) plan JSON (or a saved Amber Compare
     * plan JSON) into `{ ok, name, state, plan }`. CDR unit prices are ex-GST dollars, so 10% GST
     * is added to supply, usage, controlled load and demand (solar feed-in has no GST).
     */
    Amber.parseCdrPlan = function (input) {
        let raw = input;
        if (typeof input === 'string') {
            try {
                raw = JSON.parse(input);
            } catch (e) {
                return { ok: false, error: 'That does not look like valid JSON.' };
            }
        }
        if (!raw || typeof raw !== 'object') return { ok: false, error: 'Empty plan JSON.' };

        const data = (raw.data && typeof raw.data === 'object' ? raw.data : raw);
        const inner = (data.planData && typeof data.planData === 'object' ? data.planData : data);

        // 1. Direct Amber Compare plan format: { name, state, plan: { rateType, ... } } or { rateType, ... }
        const directPlan = (inner.plan && (inner.plan.rateType === 'flat' || inner.plan.rateType === 'tou'))
            ? inner.plan
            : ((inner.rateType === 'flat' || inner.rateType === 'tou') ? inner : null);
        if (directPlan) {
            const state = String(inner.state || data.state || '').toUpperCase();
            return {
                ok: true,
                name: String(inner.name || data.displayName || data.name || 'Imported plan').trim(),
                state: Amber.STATE_TIMEZONES[state] ? state : null,
                plan: JSON.parse(JSON.stringify(directPlan))
            };
        }

        // 2. AER CDR Energy Plan format (electricityContract)
        const contract = inner.electricityContract || data.electricityContract;
        if (!contract || typeof contract !== 'object') {
            return { ok: false, error: 'Could not find an electricityContract or plan rates in that JSON.' };
        }

        const brand = String(inner.brandName || data.brandName || inner.brand || data.brand || '').trim();
        const display = String(inner.displayName || data.displayName || inner.planName || data.name || '').trim();
        const distList = (inner.geography && Array.isArray(inner.geography.distributors) && inner.geography.distributors)
            || (data.geography && Array.isArray(data.geography.distributors) && data.geography.distributors) || [];
        const dist = distList[0] ? String(distList[0]).trim() : '';
        const netInfo = dist && typeof Amber.networkInfo === 'function' ? Amber.networkInfo(dist) : null;
        let state = netInfo ? netInfo.state : null;
        if (!state) {
            const states = (inner.geography && inner.geography.states) || (data.geography && data.geography.states) || [];
            if (Array.isArray(states) && states[0] && Amber.STATE_TIMEZONES[String(states[0]).toUpperCase()]) {
                state = String(states[0]).toUpperCase();
            }
        }

        const rawPeriods = Array.isArray(contract.tariffPeriod) ? contract.tariffPeriod : [];
        const periods = rawPeriods.length ? rawPeriods : [contract];
        const p0 = periods[0];
        const dailyPeriod = periods.find((p) => p.dailySupplyCharge != null || p.dailySupplyCharges != null) || p0;
        const dailyRaw = dailyPeriod.dailySupplyCharge != null ? dailyPeriod.dailySupplyCharge
            : (Array.isArray(dailyPeriod.dailySupplyCharges) ? dailyPeriod.dailySupplyCharges[0]
                : (dailyPeriod.dailySupplyCharges != null ? dailyPeriod.dailySupplyCharges : contract.dailySupplyCharge));
        const daily = cdrCents(dailyRaw, true, true);

        let cl = 0;
        const clArr = Array.isArray(contract.controlledLoad) ? contract.controlledLoad : [];
        if (clArr.length) {
            const cl0 = clArr[0];
            const clRate = (cl0.singleRate && Array.isArray(cl0.singleRate.rates) && cl0.singleRate.rates[0] && cl0.singleRate.rates[0].unitPrice)
                || (Array.isArray(cl0.timeOfUseRates) && cl0.timeOfUseRates[0] && Array.isArray(cl0.timeOfUseRates[0].rates) && cl0.timeOfUseRates[0].rates[0] && cl0.timeOfUseRates[0].rates[0].unitPrice);
            if (clRate != null) cl = cdrCents(clRate, true, true);
        }

        let feedIn = 0;
        const feedInWindows = [];
        const fitArr = Array.isArray(contract.solarFeedInTariff) ? contract.solarFeedInTariff : [];
        const retailerFits = fitArr.filter((fit) => String((fit && fit.payerType) || '').toUpperCase() === 'RETAILER');
        const activeFits = retailerFits.length ? retailerFits : fitArr;
        const addVaryingFit = (band) => {
            if (!band || typeof band !== 'object') return;
            const rates = Array.isArray(band.rates) ? band.rates : [];
            const rawRate = (rates[0] && rates[0].unitPrice != null)
                ? rates[0].unitPrice : (band.amount != null ? band.amount : 0);
            const r = cdrCents(rawRate, false, true);
            const capVol = rates.length >= 2 && Number(rates[0] && rates[0].volume) > 0 ? Number(rates[0].volume) : null;
            const overRate = capVol && rates[1] && rates[1].unitPrice != null ? cdrCents(rates[1].unitPrice, false, true) : null;
            const tvs = Array.isArray(band.timeVariations) ? band.timeVariations : [];
            if (!tvs.length) {
                if (capVol) {
                    const win = { start: '00:00', end: '23:59', days: ALL_DAYS.slice(), rate: r, capKwh: capVol };
                    if (overRate != null) { win.overRate = overRate; feedIn = overRate; }
                    feedInWindows.push(win);
                } else {
                    feedIn = r;
                }
                return;
            }
            tvs.forEach((tv) => {
                if (tv && tv.startTime && tv.endTime) {
                    const days = cdrDays(tv.days);
                    if (!days.length) return;
                    const win = { start: cdrTime(tv.startTime), end: cdrTime(tv.endTime), days, rate: r };
                    if (capVol) {
                        win.capKwh = capVol;
                        if (overRate != null) win.overRate = overRate;
                    }
                    feedInWindows.push(win);
                } else {
                    feedIn = r;
                }
            });
        };
        activeFits.forEach((fit) => {
            if (!fit || typeof fit !== 'object') return;
            if (fit.singleTariff && Array.isArray(fit.singleTariff.rates) && fit.singleTariff.rates[0]) {
                const stRates = fit.singleTariff.rates;
                const firstRate = cdrCents(stRates[0].unitPrice, false, true);
                const capVol = stRates.length >= 2 && Number(stRates[0].volume) > 0 ? Number(stRates[0].volume) : null;
                if (capVol && stRates[1] && stRates[1].unitPrice != null) {
                    const over = cdrCents(stRates[1].unitPrice, false, true);
                    feedIn = over;
                    feedInWindows.push({ start: '00:00', end: '23:59', days: ALL_DAYS.slice(), rate: firstRate, capKwh: capVol, overRate: over });
                } else {
                    feedIn = firstRate;
                }
            } else if (fit.singleTariff && fit.singleTariff.amount != null) {
                feedIn = cdrCents(fit.singleTariff.amount, false, true);
            } else if (Array.isArray(fit.timeVaryingTariffs)) {
                fit.timeVaryingTariffs.forEach(addVaryingFit);
            } else if (fit.timeVaryingTariffs && typeof fit.timeVaryingTariffs === 'object') {
                addVaryingFit(fit.timeVaryingTariffs);
            } else if (Array.isArray(fit.timeVariations) && fit.timeVariations.length) {
                addVaryingFit(fit);
            }
        });

        const demand = { e: false };
        const demPeriod = periods.find((p) => Array.isArray(p.demandCharges) && p.demandCharges.length);
        const demArr = (demPeriod && demPeriod.demandCharges) || (Array.isArray(contract.demandCharges) && contract.demandCharges) || [];
        if (demArr.length) {
            const d0 = demArr[0];
            let dRate = cdrCents(d0.amount != null ? d0.amount : d0.unitPrice, true, true);
            if (String(d0.measureUnit || '').toUpperCase() === 'MONTH' || String(d0.chargePeriod || '').toUpperCase() === 'MONTH') {
                dRate = Math.round((dRate / 30.4375) * 10000) / 10000;
            }
            const demDays = cdrDays(d0.days);
            demand.e = dRate > 0;
            demand.r = dRate;
            demand.s = cdrTime(d0.startTime || '16:00');
            demand.f = cdrTime(d0.endTime || '21:00');
            demand.days = demDays.length ? demDays : ALL_DAYS.slice();
        }

        const isTou = periods.some((p) => String(p.rateBlockUType || '').toLowerCase() === 'timeofuserates'
            || (Array.isArray(p.timeOfUseRates) && p.timeOfUseRates.length > 0));
        const clock = 'local';
        const timeZone = Amber.STATE_TIMEZONES[state || 'NSW'];

        if (!isTou) {
            const sr = p0.singleRate || contract.singleRate || {};
            const r0 = (Array.isArray(sr.rates) && sr.rates[0] && sr.rates[0].unitPrice) != null ? sr.rates[0].unitPrice : sr.generalUnitPrice;
            const flat = cdrCents(r0, true, true);
            const suffix = dist ? `(${dist}, Flat)` : '(Flat)';
            const name = [brand, display, suffix].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
            return {
                ok: true,
                name: name || 'Imported CDR Plan (Flat)',
                state,
                plan: { rateType: 'flat', daily, flat, cl, feedIn, feedInWindows, demand, clock, timeZone }
            };
        }

        const tou = {
            peak: { rate: 0, windows: [] },
            shoulder: { rate: 0, windows: [] },
            offpeak: { rate: 0 }
        };
        const offpeakBands = [];
        periods.forEach((p) => {
            const pMonths = periods.length > 1 ? cdrPeriodMonths(p.startDate, p.endDate) : null;
            const touRates = Array.isArray(p.timeOfUseRates) ? p.timeOfUseRates : [];
            if (!touRates.length) {
                const sr = p.singleRate;
                const r0 = sr && ((Array.isArray(sr.rates) && sr.rates[0] && sr.rates[0].unitPrice) != null ? sr.rates[0].unitPrice : sr.generalUnitPrice);
                if (r0 != null) {
                    const flatSeasonRate = cdrCents(r0, true, true);
                    offpeakBands.push({ rate: flatSeasonRate, wins: [] });
                }
                return;
            }
            touRates.forEach((tr) => {
                const type = String(tr.type || '').toUpperCase();
                const rateObj = Array.isArray(tr.rates) && tr.rates[0] ? tr.rates[0] : null;
                const rate = cdrCents(rateObj ? rateObj.unitPrice : tr.unitPrice, true, true);
                const wins = [];
                const tvList = Array.isArray(tr.timeVariations) ? tr.timeVariations : (Array.isArray(tr.timeOfUse) ? tr.timeOfUse : []);
                tvList.forEach((tv) => {
                    if (tv.startTime && tv.endTime) {
                        const days = cdrDays(tv.days);
                        if (!days.length) return;
                        const win = { start: cdrTime(tv.startTime), end: cdrTime(tv.endTime), days };
                        if (pMonths) win.months = pMonths.slice();
                        wins.push(win);
                    }
                });
                if (rate === 0 && wins.length) {
                    if (!tou.free) tou.free = { rate: 0, windows: [] };
                    if (rateObj && Number(rateObj.volume) > 0 && !tou.free.capKwh) tou.free.capKwh = Number(rateObj.volume);
                    tou.free.windows.push(...wins);
                } else if (type === 'PEAK') {
                    if (rate > tou.peak.rate) tou.peak.rate = rate;
                    tou.peak.windows.push(...wins);
                } else if (type === 'SHOULDER') {
                    if (rate > tou.shoulder.rate) tou.shoulder.rate = rate;
                    tou.shoulder.windows.push(...wins);
                } else if (type === 'OFF_PEAK' || type === 'OFFPEAK') {
                    offpeakBands.push({ rate, wins });
                } else if (wins.length) {
                    if (!tou.shoulder.rate) {
                        tou.shoulder.rate = rate;
                        tou.shoulder.windows.push(...wins);
                    }
                }
            });
        });
        if (offpeakBands.length) {
            // Base off-peak is the unwindowed band (if any), else the highest-rate off-peak band;
            // any cheaper windowed off-peak band becomes superOffpeak regardless of JSON order.
            const base = offpeakBands.find((b) => !b.wins.length)
                || offpeakBands.reduce((a, b) => (b.rate > a.rate ? b : a));
            tou.offpeak.rate = base.rate;
            const cheaper = offpeakBands
                .filter((b) => b !== base && b.wins.length && b.rate < base.rate)
                .sort((a, b) => a.rate - b.rate);
            if (cheaper.length) {
                tou.superOffpeak = { rate: cheaper[0].rate, windows: cheaper[0].wins.slice() };
            }
        }
        if (!tou.shoulder.windows.length && !tou.shoulder.rate) delete tou.shoulder;
        const suffix = dist ? `(${dist}, TOU)` : '(TOU)';
        const name = [brand, display, suffix].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
        return {
            ok: true,
            name: name || 'Imported CDR Plan (TOU)',
            state,
            plan: { rateType: 'tou', daily, feedIn, cl, feedInWindows, tou, demand, clock, timeZone }
        };
    };

    if (typeof module === 'object' && module.exports) module.exports = Amber;
})(typeof window !== 'undefined' ? window : globalThis);
