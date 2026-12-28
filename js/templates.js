(function (root) {
    const Amber = root.Amber = root.Amber || {};

    /*
     * Built-in plans to compare with, by state: default offers (DMO, VDO), market offers, free-window
     * plans and the Solar Sharer Offer, each with the date its prices are as at. The shape of a plan
     * is in docs/ARCHITECTURE.md (Plan configs). NSW Ausgrid CDR market offers between the BEGIN/END
     * markers are refreshed monthly by scripts/update-plans.js; other plans are typed in by hand.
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
    // Market offers: AER Energy Made Easy / VEC CDR Product Reference Data (NSW Ausgrid refreshed monthly by scripts/update-plans.js).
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
            }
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
            // AGL Residential Smart Saver (Endeavour & Essential Energy).
            'AGL Smart Saver (Endeavour, Flat)': {
                rateType: 'flat', daily: 166.50, flat: 30.35, feedIn: 3.0, cl: 18.58,
                demand: { e: false }, asAt: '2026-10-01'
            },
            // Endeavour seasonal peak is 41.91c (Nov–Mar) / 42.42c (Apr–Oct).
            'AGL Smart Saver (Endeavour, TOU)': {
                rateType: 'tou', daily: 166.62, feedIn: 3.0, cl: 18.58, clock: 'local',
                tou: {
                    peak: { rate: 41.91, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: {
                        rate: 32.12,
                        windows: [
                            { start: '20:00', end: '10:00', days: ALL_DAYS },
                            { start: '14:00', end: '16:00', days: ALL_DAYS },
                            { start: '16:00', end: '20:00', days: WEEKENDS }
                        ]
                    },
                    offpeak: { rate: 11.11 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'AGL Smart Saver (Essential Energy, Flat)': {
                rateType: 'flat', daily: 255.88, flat: 32.90, feedIn: 3.0, cl: 18.69,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'AGL Smart Saver (Essential Energy, TOU)': {
                rateType: 'tou', daily: 255.88, feedIn: 3.0, cl: 18.69, clock: 'local',
                tou: {
                    peak: {
                        rate: 39.59,
                        windows: [
                            { start: '07:00', end: '10:00', days: ALL_DAYS },
                            { start: '15:00', end: '22:00', days: ALL_DAYS }
                        ]
                    },
                    offpeak: { rate: 22.69 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            // AGL Residential Solar Savers (Endeavour & Essential Energy): 8c/kWh FiT for the first 8 kWh/day, then 3c/kWh.
            'AGL Solar Savers (Endeavour, Flat)': {
                rateType: 'flat', daily: 185.00, flat: 33.73, feedIn: 3.0, cl: 20.64, clock: 'local',
                feedInWindows: [{ rate: 8.0, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3.0 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'AGL Solar Savers (Endeavour, TOU)': {
                rateType: 'tou', daily: 185.13, feedIn: 3.0, cl: 20.64, clock: 'local',
                tou: {
                    peak: { rate: 46.57, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: {
                        rate: 35.69,
                        windows: [
                            { start: '20:00', end: '10:00', days: ALL_DAYS },
                            { start: '14:00', end: '16:00', days: ALL_DAYS },
                            { start: '16:00', end: '20:00', days: WEEKENDS }
                        ]
                    },
                    offpeak: { rate: 12.35 }
                },
                feedInWindows: [{ rate: 8.0, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3.0 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'AGL Solar Savers (Essential Energy, Flat)': {
                rateType: 'flat', daily: 272.21, flat: 35.00, feedIn: 3.0, cl: 19.89, clock: 'local',
                feedInWindows: [{ rate: 8.0, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3.0 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'AGL Solar Savers (Essential Energy, TOU)': {
                rateType: 'tou', daily: 272.21, feedIn: 3.0, cl: 19.89, clock: 'local',
                tou: {
                    peak: {
                        rate: 42.11,
                        windows: [
                            { start: '07:00', end: '10:00', days: ALL_DAYS },
                            { start: '15:00', end: '22:00', days: ALL_DAYS }
                        ]
                    },
                    offpeak: { rate: 24.13 }
                },
                feedInWindows: [{ rate: 8.0, start: '00:00', end: '23:59', days: ALL_DAYS, capKwh: 8, overRate: 3.0 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            // AGL Night Saver EV (agl.com.au, verified 28 Dec 2026): 8c/kWh 12am–6am; smart meter & EV required;
            // CL rate not published separately on agl.com.au so cl: 0 falls back to off-peak.
            'AGL Night Saver EV (Ausgrid, TOU)': {
                rateType: 'tou', daily: 158.63, feedIn: 3.0, cl: 0, clock: 'local',
                tou: {
                    superOffpeak: { rate: 8.0, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    peak: { rate: 58.97, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 23.55 }
                },
                demand: { e: false }, asAt: '2026-12-28'
            },
            // AGL Battery Rewards Plan (agl.com.au, verified 28 Dec 2026): 28c/kWh evening FiT 5–9pm, 3c other times;
            // smart meter & home battery required; CL rate not published separately so cl: 0 falls back to off-peak.
            'AGL Battery Rewards Plan (Ausgrid, TOU)': {
                rateType: 'tou', daily: 167.44, feedIn: 3.0, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 57.18, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 22.84 }
                },
                feedInWindows: [{ rate: 28.0, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-12-28'
            },
            // Origin Go Variable Ongoing (Endeavour & Essential Energy).
            'Origin Go Variable (Endeavour, Flat)': {
                rateType: 'flat', daily: 170.32, flat: 31.02, feedIn: 3.0, cl: 19.00,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (Endeavour, TOU)': {
                rateType: 'tou', daily: 170.32, feedIn: 3.0, cl: 19.00, clock: 'local',
                tou: {
                    peak: { rate: 42.84, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: {
                        rate: 32.84,
                        windows: [
                            { start: '20:00', end: '10:00', days: ALL_DAYS },
                            { start: '14:00', end: '16:00', days: ALL_DAYS },
                            { start: '16:00', end: '20:00', days: WEEKENDS }
                        ]
                    },
                    offpeak: { rate: 11.36 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (Essential Energy, Flat)': {
                rateType: 'flat', daily: 250.44, flat: 32.21, feedIn: 3.0, cl: 18.29,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (Essential Energy, TOU)': {
                rateType: 'tou', daily: 250.44, feedIn: 3.0, cl: 18.29, clock: 'local',
                tou: {
                    peak: {
                        rate: 38.75,
                        windows: [
                            { start: '07:00', end: '10:00', days: ALL_DAYS },
                            { start: '15:00', end: '22:00', days: ALL_DAYS }
                        ]
                    },
                    offpeak: { rate: 22.21 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            // EnergyAustralia Flexi Plan (Endeavour & Essential Energy, 25 Nov 2026 net of 12%).
            'EnergyAustralia Flexi Plan (Endeavour, Flat)': {
                rateType: 'flat', daily: 162.92, flat: 29.67, feedIn: 3.0, cl: 18.17,
                demand: { e: false }, asAt: '2026-11-25'
            },
            'EnergyAustralia Flexi Plan (Endeavour, TOU)': {
                rateType: 'tou', daily: 162.92, feedIn: 3.0, cl: 18.17, clock: 'local',
                tou: {
                    peak: { rate: 40.98, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: {
                        rate: 31.41,
                        windows: [
                            { start: '20:00', end: '10:00', days: ALL_DAYS },
                            { start: '14:00', end: '16:00', days: ALL_DAYS },
                            { start: '16:00', end: '20:00', days: WEEKENDS }
                        ]
                    },
                    offpeak: { rate: 10.87 }
                },
                demand: { e: false }, asAt: '2026-11-25'
            },
            'EnergyAustralia Flexi Plan (Essential Energy, Flat)': {
                rateType: 'flat', daily: 239.55, flat: 30.80, feedIn: 3.0, cl: 17.50,
                demand: { e: false }, asAt: '2026-11-25'
            },
            // Red Energy Living Energy Saver (Endeavour & Essential Energy, effective 14 Oct 2026).
            'Red Energy Living Energy Saver (Endeavour, Flat)': {
                rateType: 'flat', daily: 154.80, flat: 29.55, feedIn: 2.5, cl: 20.02,
                demand: { e: false }, asAt: '2026-10-14'
            },
            'Red Energy Living Energy Saver (Endeavour, TOU)': {
                rateType: 'tou', daily: 129.03, feedIn: 2.5, cl: 20.02, clock: 'local',
                tou: {
                    peak: { rate: 40.28, windows: [{ start: '13:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: {
                        rate: 30.40,
                        windows: [
                            { start: '07:00', end: '13:00', days: WEEKDAYS },
                            { start: '20:00', end: '22:00', days: WEEKDAYS },
                            { start: '07:00', end: '22:00', days: WEEKENDS }
                        ]
                    },
                    offpeak: { rate: 25.65 }
                },
                demand: { e: false }, asAt: '2026-10-14'
            },
            'Red Energy Living Energy Saver (Essential Energy, Flat)': {
                rateType: 'flat', daily: 213.40, flat: 28.91, feedIn: 2.5, cl: 18.43,
                demand: { e: false }, asAt: '2026-10-14'
            },
            'Red Energy Living Energy Saver (Essential Energy, TOU)': {
                rateType: 'tou', daily: 214.50, feedIn: 2.5, cl: 18.43, clock: 'local',
                tou: {
                    peak: {
                        rate: 43.71,
                        windows: [
                            { start: '07:00', end: '09:00', days: WEEKDAYS },
                            { start: '17:00', end: '20:00', days: WEEKDAYS }
                        ]
                    },
                    shoulder: {
                        rate: 26.48,
                        windows: [
                            { start: '09:00', end: '17:00', days: WEEKDAYS },
                            { start: '20:00', end: '22:00', days: WEEKDAYS }
                        ]
                    },
                    offpeak: { rate: 22.51 }
                },
                demand: { e: false }, asAt: '2026-10-14'
            },
            // OVO The One Plan (Endeavour & Essential Energy, effective 1 Oct 2026).
            'OVO The One Plan (Endeavour, Flat)': {
                rateType: 'flat', daily: 148.02, flat: 30.69, feedIn: 3.0, cl: 20.64,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The One Plan (Endeavour, TOU)': {
                rateType: 'tou', daily: 148.10, feedIn: 3.0, cl: 20.64, clock: 'local',
                tou: {
                    peak: { rate: 42.37, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: {
                        rate: 32.47,
                        windows: [
                            { start: '20:00', end: '10:00', days: ALL_DAYS },
                            { start: '14:00', end: '16:00', days: ALL_DAYS },
                            { start: '16:00', end: '20:00', days: WEEKENDS }
                        ]
                    },
                    offpeak: { rate: 11.23 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The One Plan (Essential Energy, Flat)': {
                rateType: 'flat', daily: 217.77, flat: 30.80, feedIn: 3.0, cl: 19.89,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The One Plan (Essential Energy, TOU)': {
                rateType: 'tou', daily: 217.77, feedIn: 3.0, cl: 19.89, clock: 'local',
                tou: {
                    peak: {
                        rate: 37.06,
                        windows: [
                            { start: '07:00', end: '10:00', days: ALL_DAYS },
                            { start: '15:00', end: '22:00', days: ALL_DAYS }
                        ]
                    },
                    offpeak: { rate: 21.24 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            // Free-window plans. Usage over a free window's daily cap is charged at the rate
            // that would otherwise apply. Check each retailer's Basic Plan Information Document.
            // AGL Three for Free (Endeavour & Essential Energy).
            'AGL Three for Free (Endeavour, TOU)': {
                rateType: 'tou', daily: 183.26, feedIn: 0, cl: 20.64, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 48.74, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: {
                        rate: 37.52,
                        windows: [
                            { start: '20:00', end: '10:00', days: ALL_DAYS },
                            { start: '14:00', end: '16:00', days: ALL_DAYS },
                            { start: '16:00', end: '20:00', days: WEEKENDS }
                        ]
                    },
                    offpeak: { rate: 14.18 }
                },
                feedInWindows: [{ rate: 15.0, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'AGL Three for Free (Essential Energy, TOU)': {
                rateType: 'tou', daily: 269.49, feedIn: 0, cl: 19.89, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: {
                        rate: 45.56,
                        windows: [
                            { start: '07:00', end: '10:00', days: ALL_DAYS },
                            { start: '15:00', end: '22:00', days: ALL_DAYS }
                        ]
                    },
                    offpeak: { rate: 27.59 }
                },
                feedInWindows: [{ rate: 15.0, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            // CovaU SolarMax (Endeavour & Essential Energy).
            'CovaU SolarMax (Endeavour, TOU)': {
                rateType: 'tou', daily: 167.99, feedIn: 5.0, cl: 28.47, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 50, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    superOffpeak: { rate: 16.50, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    peak: { rate: 46.31, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 38.53 }
                },
                feedInWindows: [{ rate: 15.0, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 30, overRate: 5.0 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU SolarMax (Essential Energy, TOU)': {
                rateType: 'tou', daily: 230.00, feedIn: 5.0, cl: 24.59, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 50, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    superOffpeak: { rate: 16.50, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    peak: { rate: 45.33, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 27.48 }
                },
                feedInWindows: [{ rate: 15.0, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 30, overRate: 5.0 }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            // GloBird Four4Free (Endeavour & Essential Energy).
            'GloBird Four4Free (Endeavour, TOU)': {
                rateType: 'tou', daily: 220.00, feedIn: 0, cl: 30.80, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 30, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 53.90, windows: [{ start: '16:00', end: '23:00', days: ALL_DAYS }] },
                    shoulder: {
                        rate: 38.50,
                        windows: [
                            { start: '15:00', end: '16:00', days: ALL_DAYS },
                            { start: '23:00', end: '11:00', days: ALL_DAYS }
                        ]
                    },
                    offpeak: { rate: 22.00 }
                },
                feedInWindows: [{ rate: 10.0, start: '16:00', end: '23:00', days: ALL_DAYS, capKwh: 30, overRate: 6.0 }],
                demand: { e: false }, asAt: '2026-11-30'
            },
            'GloBird Four4Free (Essential Energy, TOU)': {
                rateType: 'tou', daily: 297.00, feedIn: 0, cl: 30.80, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 30, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 59.40, windows: [{ start: '16:00', end: '23:00', days: ALL_DAYS }] },
                    shoulder: {
                        rate: 41.80,
                        windows: [
                            { start: '15:00', end: '16:00', days: ALL_DAYS },
                            { start: '23:00', end: '11:00', days: ALL_DAYS }
                        ]
                    },
                    offpeak: { rate: 22.00 }
                },
                feedInWindows: [{ rate: 10.0, start: '16:00', end: '23:00', days: ALL_DAYS, capKwh: 30, overRate: 6.0 }],
                demand: { e: false }, asAt: '2026-11-30'
            },
            // OVO The Free 4 Plan (Endeavour & Essential Energy): free 11am–3pm with no cap, 1c FIT.
            'OVO The Free 4 Plan (Endeavour, TOU)': {
                rateType: 'tou', daily: 216.60, feedIn: 1.0, cl: 20.64, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 50.29, windows: [{ start: '16:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: {
                        rate: 38.54,
                        windows: [
                            { start: '20:00', end: '10:00', days: ALL_DAYS },
                            { start: '15:00', end: '16:00', days: ALL_DAYS },
                            { start: '16:00', end: '20:00', days: WEEKENDS }
                        ]
                    },
                    offpeak: { rate: 13.33 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The Free 4 Plan (Essential Energy, TOU)': {
                rateType: 'tou', daily: 318.48, feedIn: 1.0, cl: 19.89, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: {
                        rate: 42.11,
                        windows: [
                            { start: '07:00', end: '10:00', days: ALL_DAYS },
                            { start: '15:00', end: '22:00', days: ALL_DAYS }
                        ]
                    },
                    offpeak: { rate: 24.13 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            // Solar Sharer Offer, AER 2026-27 maximum (Ausgrid): free 11am–2pm to 24 kWh/day,
            // peak 3–9pm in Nov–Mar and Jun–Aug only, no feed-in tariff.
            'Solar Sharer Offer (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.41, feedIn: 0, cl: 19.31, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 63.72, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 27.56 }
                },
                demand: { e: false }, asAt: AS_AT
            },
            // Above the 24 kWh allowance, 11am–2pm is charged at the 10am–2pm solar soak rate.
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
            // BEGIN CDR-MANAGED AUSGRID PLANS (updated monthly by scripts/update-plans.js)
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
            'AGL Solar Savers (Ausgrid, Flat)': {
                rateType: 'flat', daily: 166.18, flat: 33.13, feedIn: 8, cl: 19.31,
                demand: { e: false }, asAt: '2026-12-09'
            },
            'AGL Solar Savers (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.26, feedIn: 8, cl: 19.31, clock: 'local',
                tou: {
                    peak: { rate: 60.19, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 24.04 }
                },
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
            'CovaU Freedom (Ausgrid, TOU)': {
                rateType: 'tou', daily: 145.73, feedIn: 3, cl: 0, clock: 'local',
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
            'CovaU Freedom Single (Ausgrid, Flat)': {
                rateType: 'flat', daily: 146.27, flat: 30.25, feedIn: 3, cl: 0,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU Freedom Single + CL 1 (Ausgrid, Flat)': {
                rateType: 'flat', daily: 146.27, flat: 30.25, feedIn: 3, cl: 19.8,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU Freedom Single + CL 2 (Ausgrid, Flat)': {
                rateType: 'flat', daily: 146.27, flat: 30.25, feedIn: 3, cl: 23.1,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'CovaU Freedom TOU (Ausgrid, TOU)': {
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
            'CovaU SolarMax (Ausgrid, TOU)': {
                rateType: 'tou', daily: 152, feedIn: 0, cl: 0, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 50, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 61.39, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 16.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 28.02 }
                },
                feedInWindows: [
                    { rate: 15, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 30, overRate: 5 },
                    { rate: 5, start: '21:00', end: '18:00', days: ALL_DAYS }
                ],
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
            'EnergyAustralia Solar Max (Ausgrid, Flat)': {
                rateType: 'flat', daily: 166.23, flat: 33.13, feedIn: 8, cl: 19.31,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Solar Max (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.41, feedIn: 8, cl: 19.31, clock: 'local',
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
            'Engie Solar Elec (Ausgrid, Flat)': {
                rateType: 'flat', daily: 166.22, flat: 33.13, feedIn: 10, cl: 19.29,
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Engie Solar Elec (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.41, feedIn: 10, cl: 19.29, clock: 'local',
                tou: {
                    peak: { rate: 60.19, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 24.04 }
                },
                demand: { e: false }, asAt: '2026-12-23'
            },
            'Flipped Energy Anytime (Ausgrid, Flat)': {
                rateType: 'flat', daily: 121, flat: 29.15, feedIn: 2, cl: 0,
                demand: { e: false }, asAt: '2026-12-10'
            },
            'Flipped Energy Freedom (Ausgrid, TOU)': {
                rateType: 'tou', daily: 119.9, feedIn: 2, cl: 0, clock: 'local',
                tou: {
                    peak: { rate: 50.7, windows: [{ start: '16:00', end: '20:00', days: ALL_DAYS }] },
                    shoulder: { rate: 27.06, windows: [{ start: '20:00', end: '08:00', days: ALL_DAYS }] },
                    offpeak: { rate: 18.7 }
                },
                demand: { e: false }, asAt: '2026-12-10'
            },
            'GEE Energy Flat (Ausgrid, Flat)': {
                rateType: 'flat', daily: 121.9, flat: 29.9, feedIn: 2.9, cl: 17.9,
                demand: { e: false }, asAt: '2026-12-18'
            },
            'GEE Energy Flex (Ausgrid, TOU)': {
                rateType: 'tou', daily: 132.9, feedIn: 2.9, cl: 17.9, clock: 'local',
                tou: {
                    peak: { rate: 54.9, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 19.9 }
                },
                demand: { e: false }, asAt: '2026-12-18'
            },
            'GEE Energy Soak (Ausgrid, TOU)': {
                rateType: 'tou', daily: 228.9, feedIn: 2.9, cl: 17.9, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 54.9, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 22.9 }
                },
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
                    offpeak: { rate: 37.4 }
                },
                feedInWindows: [{ rate: 8, start: '16:00', end: '23:00', days: ALL_DAYS, capKwh: 30, overRate: 5 }],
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
            'GloBird FullHouse (Ausgrid, TOU)': {
                rateType: 'tou', daily: 149.6, feedIn: 3, cl: 19.25, clock: 'local',
                tou: {
                    peak: { rate: 50.6, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 26.73 }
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
            'GloBird SolarPlus (Ausgrid, TOU)': {
                rateType: 'tou', daily: 156.2, feedIn: 10, cl: 26.18, clock: 'local',
                tou: {
                    peak: { rate: 59.4, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 33.66 }
                },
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
            'Kogan Energy Basic (Ausgrid, Flat)': {
                rateType: 'flat', daily: 166.23, flat: 33.14, feedIn: 1, cl: 19.31,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan Energy Basic (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.41, feedIn: 1, cl: 19.31, clock: 'local',
                tou: {
                    peak: { rate: 60.2, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 24.04 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan Energy with free FIRST (Ausgrid, Flat)': {
                rateType: 'flat', daily: 98.8, flat: 31.56, feedIn: 1, cl: 16.18,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan Energy with free FIRST (Ausgrid, TOU)': {
                rateType: 'tou', daily: 109.19, feedIn: 1, cl: 16.18, clock: 'local',
                tou: {
                    peak: { rate: 57.24, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 22.86 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Kogan Solar Sharer (Ausgrid, TOU)': {
                rateType: 'tou', daily: 170.71, feedIn: 1, cl: 19.31, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 63.72, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    shoulder: { rate: 27.56, windows: [
                        { start: '21:00', end: '00:00', days: ALL_DAYS, months: [6, 7, 8] },
                        { start: '00:00', end: '11:00', days: ALL_DAYS, months: [6, 7, 8] },
                        { start: '14:00', end: '15:00', days: ALL_DAYS, months: AUSGRID_SEASONS },
                        { start: '14:00', end: '11:00', days: ALL_DAYS, months: [4, 5, 9, 10] },
                        { start: '21:00', end: '11:00', days: ALL_DAYS, months: [1, 2, 3, 11, 12] }
                    ] },
                    offpeak: { rate: 27.56 }
                },
                demand: { e: false }, asAt: '2026-12-10'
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
            'Origin Battery Charge (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.41, feedIn: 0, cl: 20.73, clock: 'local',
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
                feedInWindows: [
                    { rate: 11, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 10, overRate: 0 },
                    { rate: 3, start: '21:00', end: '18:00', days: ALL_DAYS }
                ],
                demand: { e: false }, asAt: '2026-10-27'
            },
            'Origin Battery Earner (Ausgrid, TOU)': {
                rateType: 'tou', daily: 139.04, feedIn: 0, cl: 19.29, clock: 'local',
                tou: {
                    peak: { rate: 54.01, windows: [{ start: '17:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 29.81 }
                },
                feedInWindows: [
                    { rate: 29, start: '17:00', end: '21:00', days: ALL_DAYS },
                    { rate: 3, start: '21:00', end: '17:00', days: ALL_DAYS }
                ],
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
            'Origin Night Shift (Ausgrid, TOU)': {
                rateType: 'tou', daily: 158.73, feedIn: 3, cl: 17.42, clock: 'local',
                tou: {
                    peak: { rate: 33.11, windows: [{ start: '06:00', end: '00:00', days: ALL_DAYS }] },
                    offpeak: { rate: 8 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Boost Variable (Ausgrid, Flat)': {
                rateType: 'flat', daily: 166.21, flat: 33.14, feedIn: 8, cl: 19.29,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Boost Variable (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.33, feedIn: 8, cl: 19.29, clock: 'local',
                tou: {
                    peak: { rate: 60.14, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 24.04 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Partner Plus (Ausgrid, Flat)': {
                rateType: 'flat', daily: 166.21, flat: 33.14, feedIn: 12, cl: 19.29,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Solar Partner Plus (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.33, feedIn: 12, cl: 19.29, clock: 'local',
                tou: {
                    peak: { rate: 60.14, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 24.04 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Weekday Shift (Ausgrid, TOU)': {
                rateType: 'tou', daily: 158.73, feedIn: 3, cl: 16.79, clock: 'local',
                tou: {
                    peak: { rate: 31.35, windows: [
                        { start: '17:00', end: '00:00', days: WEEKDAYS },
                        { start: '00:00', end: '09:00', days: WEEKDAYS },
                        { start: '00:00', end: '23:59', days: WEEKENDS }
                    ] },
                    offpeak: { rate: 15.67 }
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
            'OVO The EV Plan (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.32, feedIn: 1, cl: 19.31, clock: 'local',
                tou: {
                    peak: { rate: 60.19, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    shoulder: { rate: 4.5, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.04 }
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
            'Powershop Power House (Ausgrid, Flat)': {
                rateType: 'flat', daily: 98.8, flat: 31.56, feedIn: 1, cl: 16.18,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Power House (Ausgrid, TOU)': {
                rateType: 'tou', daily: 109.19, feedIn: 1, cl: 16.18, clock: 'local',
                tou: {
                    peak: { rate: 57.24, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    shoulder: { rate: 22.86, windows: [{ start: '23:00', end: '00:00', days: ALL_DAYS, months: [4, 5, 9, 10] }] },
                    offpeak: { rate: 22.86 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Powershop Solar Sharer (Ausgrid, TOU)': {
                rateType: 'tou', daily: 170.71, feedIn: 1, cl: 19.31, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 63.72, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    shoulder: { rate: 27.56, windows: [
                        { start: '21:00', end: '00:00', days: ALL_DAYS, months: [6, 7, 8] },
                        { start: '00:00', end: '11:00', days: ALL_DAYS, months: [6, 7, 8] },
                        { start: '14:00', end: '15:00', days: ALL_DAYS, months: AUSGRID_SEASONS },
                        { start: '14:00', end: '11:00', days: ALL_DAYS, months: [4, 5, 9, 10] },
                        { start: '21:00', end: '11:00', days: ALL_DAYS, months: [1, 2, 3, 11, 12] }
                    ] },
                    offpeak: { rate: 27.56 }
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
                    shoulder: { rate: 25.74, windows: [{ start: '23:00', end: '00:00', days: ALL_DAYS, months: [4, 5, 9, 10] }] },
                    offpeak: { rate: 25.74 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Red Energy Wildlife (Ausgrid, Flat)': {
                rateType: 'flat', daily: 134.75, flat: 28.12, feedIn: 2.5, cl: 17.33,
                demand: { e: false }, asAt: '2026-12-15'
            },
            'Red Energy Wildlife (Ausgrid, TOU)': {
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
            'Sumo Static (Ausgrid, Flat)': {
                rateType: 'flat', daily: 157.91, flat: 31.47, feedIn: 3.3, cl: 18.34,
                demand: { e: false }, asAt: '2026-11-19'
            },
            'Sumo Static (Ausgrid, TOU)': {
                rateType: 'tou', daily: 167.59, feedIn: 3.3, cl: 18.34, clock: 'local',
                tou: {
                    peak: { rate: 57.18, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: AUSGRID_SEASONS }] },
                    offpeak: { rate: 22.84 }
                },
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
            }
            // END CDR-MANAGED AUSGRID PLANS
        },
        NT: {
            'Jacana Energy (Flat)': {
                rateType: 'flat', daily: 62.45, flat: 31.6788, feedIn: 8.86, cl: 18.9,
                demand: { e: false }, asAt: AS_AT
            },
            'Jacana Energy (TOU)': {
                rateType: 'tou', daily: 62.45, feedIn: 8.86, cl: 18.9, clock: 'local',
                tou: {
                    shoulder: { rate: 25.8294, windows: [{ start: '09:00', end: '15:00', days: ALL_DAYS }] },
                    offpeak: { rate: 33.2165 }
                },
                demand: { e: false }, asAt: AS_AT
            }
        },
        QLD: {
            // Above the 24 kWh allowance, 11am–2pm is charged at the 11am–4pm rate.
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
            'AGL Smart Saver (Energex, Flat)': {
                rateType: 'flat', daily: 182.41, flat: 26.56, feedIn: 3.0, cl: 15.59,
                demand: { e: false }, asAt: '2026-11-10'
            },
            'AGL Smart Saver (Energex, TOU)': {
                rateType: 'tou', daily: 168.96, feedIn: 3.0, cl: 15.59, clock: 'local',
                tou: {
                    peak: { rate: 45.39, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 24.02, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.63 }
                },
                demand: { e: false }, asAt: '2026-11-10'
            },
            'AGL Three for Free (Energex, TOU)': {
                rateType: 'tou', daily: 176.07, feedIn: 0, cl: 16.41, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 48.90, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 26.41, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 8.10 }
                },
                feedInWindows: [{ rate: 15.0, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-10-01'
            },
            // EnergyAustralia Flexi Plan (AER CDR, effective 5 Nov 2026; net of 6% guaranteed discount).
            'EnergyAustralia Flexi Plan (Energex, Flat)': {
                rateType: 'flat', daily: 180.49, flat: 26.30, feedIn: 4.0, cl: 15.45,
                demand: { e: false }, asAt: '2026-11-05'
            },
            'Origin Go Variable (Energex, Flat)': {
                rateType: 'flat', daily: 184.34, flat: 26.85, feedIn: 3.0, cl: 15.74,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (Energex, TOU)': {
                rateType: 'tou', daily: 170.71, feedIn: 3.0, cl: 15.74, clock: 'local',
                tou: {
                    peak: { rate: 45.87, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 24.29, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.71 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The One Plan (Energex, Flat)': {
                rateType: 'flat', daily: 151.69, flat: 27.13, feedIn: 2.0, cl: 16.42,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'OVO The One Plan (Energex, TOU)': {
                rateType: 'tou', daily: 140.50, feedIn: 2.0, cl: 16.42, clock: 'local',
                tou: {
                    peak: { rate: 46.34, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: {
                        rate: 24.53,
                        windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }]
                    },
                    offpeak: { rate: 6.76 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            }
        },
        SA: {
            // Free noon–3pm; above the 24 kWh allowance it is charged at the 10am–4pm solar soak rate.
            // Off-peak is midnight–6am. (SAPN's bands can vary by season and workday; check the BPID.)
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
            'AGL Smart Saver (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 171.04, flat: 39.81, feedIn: 1.0, cl: 21.10,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'AGL Smart Saver (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 171.04, feedIn: 1.0, cl: 21.10, clock: 'local',
                tou: {
                    peak: {
                        rate: 53.41,
                        windows: [
                            { start: '06:00', end: '10:00', days: ALL_DAYS },
                            { start: '16:00', end: '00:00', days: ALL_DAYS }
                        ]
                    },
                    shoulder: { rate: 16.18, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 30.92 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'AGL Three for Free (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 178.24, feedIn: 0, cl: 22.21, clock: 'local',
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
                feedInWindows: [{ rate: 15.0, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-10-19'
            },
            // EnergyAustralia Flexi Plan (AER CDR, effective 1 Oct 2026; net of 7% guaranteed discount).
            'EnergyAustralia Flexi Plan (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 167.45, flat: 38.98, feedIn: 3.0, cl: 20.69,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'EnergyAustralia Flexi Plan (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 167.45, feedIn: 3.0, cl: 20.69, clock: 'local',
                tou: {
                    peak: {
                        rate: 52.29,
                        windows: [
                            { start: '06:00', end: '10:00', days: ALL_DAYS },
                            { start: '16:00', end: '00:00', days: ALL_DAYS }
                        ]
                    },
                    shoulder: { rate: 15.85, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 30.27 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 171.05, flat: 39.82, feedIn: 2.0, cl: 21.08,
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Origin Go Variable (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 171.05, feedIn: 2.0, cl: 21.08, clock: 'local',
                tou: {
                    peak: {
                        rate: 53.41,
                        windows: [
                            { start: '06:00', end: '10:00', days: ALL_DAYS },
                            { start: '16:00', end: '00:00', days: ALL_DAYS }
                        ]
                    },
                    shoulder: { rate: 16.19, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 30.92 }
                },
                demand: { e: false }, asAt: '2026-10-01'
            },
            'Red Energy Living Energy Saver (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 121.00, flat: 41.69, feedIn: 2.0, cl: 22.25,
                demand: { e: false }, asAt: AS_AT
            },
            'Red Energy Living Energy Saver (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 119.35, feedIn: 2.0, cl: 22.25, clock: 'local',
                tou: {
                    peak: {
                        rate: 52.80,
                        windows: [
                            { start: '06:00', end: '10:00', days: ALL_DAYS },
                            { start: '15:00', end: '01:00', days: ALL_DAYS }
                        ]
                    },
                    shoulder: { rate: 23.08, windows: [{ start: '10:00', end: '15:00', days: ALL_DAYS }] },
                    offpeak: { rate: 29.28 }
                },
                demand: { e: false }, asAt: '2026-11-17'
            }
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
            }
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
            'AGL Three for Free (CitiPower, TOU)': {
                rateType: 'tou', daily: 119.92, feedIn: 0, cl: 16.59, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 40.36, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 23.21, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 18.63 }
                },
                feedInWindows: [{ rate: 15.0, start: '17:00', end: '21:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-09-30'
            },
            'OVO The One Plan (CitiPower, Flat)': {
                rateType: 'flat', daily: 92.06, flat: 19.72, feedIn: 1.4, cl: 12.61,
                demand: { e: false }, asAt: '2026-10-29'
            },
            'OVO The One Plan (CitiPower, TOU)': {
                rateType: 'tou', daily: 94.48, feedIn: 1.4, cl: 12.94, clock: 'local',
                tou: {
                    peak: { rate: 29.88, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 9.90, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 16.51 }
                },
                demand: { e: false }, asAt: '2026-10-29'
            },
            'Red Energy Living Energy Saver (CitiPower, Flat)': {
                rateType: 'flat', daily: 109.78, flat: 23.70, feedIn: 1.0, cl: 18.11,
                demand: { e: false }, asAt: '2026-10-13'
            }
        },
        WA: {
            'Synergy Home Plan A1 (Flat)': {
                rateType: 'flat', daily: 119.2419, flat: 33.2621, feedIn: 2.0, cl: 0,
                feedInWindows: [{ rate: 10, start: '15:00', end: '21:00', days: ALL_DAYS }],
                clock: 'local',
                demand: { e: false }, asAt: AS_AT
            },
            'Synergy Midday Saver (TOU)': {
                rateType: 'tou', daily: 132.7806, feedIn: 2.0, cl: 0, clock: 'local',
                feedInWindows: [{ rate: 10, start: '15:00', end: '21:00', days: ALL_DAYS }],
                tou: {
                    peak: { rate: 55.3253, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 8.8520, windows: [{ start: '09:00', end: '15:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.3431 }
                },
                demand: { e: false }, asAt: AS_AT
            }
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
