(function (root) {
    const Amber = root.Amber = root.Amber || {};

    /*
     * Built-in plans to compare with, by state: default offers (DMO, VDO), market offers, free-window
     * plans and the Solar Sharer Offer, each with the date its prices are as at. The shape of a plan
     * is in docs/ARCHITECTURE.md (Plan configs). Prices are typed in by hand from published fact
     * sheets: update each 1 July (default offers) and when retailers change their offers.
     */

    const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0];
    const WEEKDAYS = [1, 2, 3, 4, 5];
    const AS_AT = '2026-07-01';
    const MARKET = '2026-09-23';
    // Solar Sharer Offer price caps for the other networks (AER 2026-27, checked against retailer fact sheets).
    const SSO_AS_AT = '2026-10-20';

    // Consumption, daily, demand and controlled-load figures are GST-inclusive (inc GST).
    // Feed-in is the published c/kWh (household FIT is typically GST-free).
    // DMO/VDO: AER / ESC 2026-27, locked 1 July 2026 – 30 June 2027.
    // Market offers: Energy Made Easy / CDR current as at MARKET.
    Amber.supplierTemplates = {
        ACT: {
            'ActewAGL Home (Flat)': {
                rateType: 'flat', daily: 122.00, flat: 33.59, feedIn: 4.4, cl: 18.65,
                demand: { e: false }, asAt: MARKET
            },
            'ActewAGL Home (TOU)': {
                rateType: 'tou', daily: 122.00, feedIn: 4.4, cl: 18.65, clock: 'local',
                tou: {
                    peak: {
                        rate: 45.20,
                        windows: [
                            { start: '07:00', end: '09:00', days: ALL_DAYS },
                            { start: '17:00', end: '20:00', days: ALL_DAYS }
                        ]
                    },
                    offpeak: { rate: 27.20 }
                },
                demand: { e: false }, asAt: MARKET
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
            'Origin Go Variable (Ausgrid, Flat)': {
                rateType: 'flat', daily: 135.99, flat: 27.11, feedIn: 3.0, cl: 15.78,
                demand: { e: false }, asAt: '2026-09-13'
            },
            'Origin Go Variable (Ausgrid, TOU)': {
                rateType: 'tou', daily: 144.27, feedIn: 3.0, cl: 15.78, clock: 'local',
                tou: {
                    peak: { rate: 49.20, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.67 }
                },
                demand: { e: false }, asAt: '2026-09-13'
            },
            'EnergyAustralia Flexi Plan (Ausgrid, Flat)': {
                rateType: 'flat', daily: 151.12, flat: 30.12, feedIn: 3.0, cl: 17.55,
                demand: { e: false }, asAt: '2026-09-14'
            },
            'EnergyAustralia Flexi Plan (Ausgrid, TOU)': {
                rateType: 'tou', daily: 160.37, feedIn: 3.0, cl: 17.55, clock: 'local',
                tou: {
                    peak: { rate: 53.73, windows: [{ start: '14:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: {
                        rate: 26.64,
                        windows: [
                            { start: '07:00', end: '14:00', days: WEEKDAYS },
                            { start: '20:00', end: '22:00', days: WEEKDAYS },
                            { start: '07:00', end: '22:00', days: [6, 0] }
                        ]
                    },
                    offpeak: { rate: 22.76 }
                },
                demand: { e: false }, asAt: '2026-09-14'
            },
            'Red Energy Living Energy Saver (Ausgrid, Flat)': {
                rateType: 'flat', daily: 122.50, flat: 28.00, feedIn: 2.5, cl: 15.75,
                demand: { e: false }, asAt: '2026-09-08'
            },
            'Red Energy Living Energy Saver (Ausgrid, TOU)': {
                rateType: 'tou', daily: 116.50, feedIn: 2.5, cl: 15.75, clock: 'nem',
                tou: {
                    peak: { rate: 44.00, windows: [{ start: '14:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: {
                        rate: 30.51,
                        windows: [
                            { start: '07:00', end: '14:00', days: WEEKDAYS },
                            { start: '20:00', end: '22:00', days: WEEKDAYS },
                            { start: '07:00', end: '22:00', days: [6, 0] }
                        ]
                    },
                    offpeak: { rate: 22.51 }
                },
                demand: { e: false }, asAt: '2026-09-08'
            },
            'Red Energy Living Energy Saver (Endeavour, Flat)': {
                rateType: 'flat', daily: 140.73, flat: 29.46, feedIn: 2.5, cl: 18.20,
                demand: { e: false }, asAt: '2026-09-08'
            },
            'Red Energy Living Energy Saver (Endeavour, TOU)': {
                rateType: 'tou', daily: 117.30, feedIn: 2.5, cl: 18.20, clock: 'nem',
                tou: {
                    peak: { rate: 38.80, windows: [{ start: '13:00', end: '20:00', days: WEEKDAYS }] },
                    shoulder: {
                        rate: 29.82,
                        windows: [
                            { start: '07:00', end: '13:00', days: WEEKDAYS },
                            { start: '20:00', end: '22:00', days: WEEKDAYS },
                            { start: '07:00', end: '22:00', days: [6, 0] }
                        ]
                    },
                    offpeak: { rate: 25.50 }
                },
                demand: { e: false }, asAt: '2026-09-08'
            },
            'OVO The One Plan (Ausgrid, Flat)': {
                rateType: 'flat', daily: 120.87, flat: 26.81, feedIn: 3.0, cl: 17.55,
                demand: { e: false }, asAt: MARKET
            },
            'OVO The One Plan (Ausgrid, TOU)': {
                rateType: 'tou', daily: 128.23, feedIn: 3.0, cl: 17.55, clock: 'local',
                tou: {
                    peak: { rate: 48.70, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 19.44 }
                },
                demand: { e: false }, asAt: MARKET
            },
            // Free-window plans. Usage over a free window's daily cap is charged at the rate
            // that would otherwise apply. Check each retailer's Basic Plan Information Document.
            // CovaU SolarMax (Ausgrid card, July 2026): free 11am–2pm to 50 kWh/day, 16.5c 12am–6am,
            // 15c FIT 6–9pm for the first 30 kWh/day then 5c. No controlled-load version.
            'CovaU SolarMax (Ausgrid, TOU)': {
                rateType: 'tou', daily: 152.00, feedIn: 5.0, cl: 28.02, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 50, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    superOffpeak: { rate: 16.50, windows: [{ start: '00:00', end: '06:00', days: ALL_DAYS }] },
                    peak: { rate: 61.39, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 28.02 }
                },
                feedInWindows: [{ rate: 15.0, start: '18:00', end: '21:00', days: ALL_DAYS, capKwh: 30, overRate: 5.0 }],
                demand: { e: false }, asAt: '2026-07-07'
            },
            // GloBird Four4Free (EA025, WATTever 15 Oct 2026): free 11am–3pm to 50 kWh/day,
            // 8c FIT 4–11pm only. Peak assumed 3–9pm (Ausgrid EA025 peak).
            'GloBird Four4Free (Ausgrid, TOU)': {
                rateType: 'tou', daily: 181.39, feedIn: 0, cl: 23.47, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 50, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 49.08, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 24.54 }
                },
                feedInWindows: [{ rate: 8.0, start: '16:00', end: '23:00', days: ALL_DAYS }],
                demand: { e: false }, asAt: '2026-10-15'
            },
            // OVO The Free 4 Plan: free 11am–3pm with no cap, 1c FIT.
            'OVO The Free 4 Plan (Ausgrid, TOU)': {
                rateType: 'tou', daily: 193.95, feedIn: 1.0, cl: 19.31, clock: 'local',
                tou: {
                    free: { rate: 0, windows: [{ start: '11:00', end: '15:00', days: ALL_DAYS }] },
                    peak: { rate: 63.21, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS }] },
                    offpeak: { rate: 25.23 }
                },
                demand: { e: false }, asAt: '2026-10-15'
            },
            // Solar Sharer Offer, AER 2026-27 maximum (Ausgrid): free 11am–2pm to 24 kWh/day,
            // peak 3–9pm in Nov–Mar and Jun–Aug only, no feed-in tariff.
            'Solar Sharer Offer (Ausgrid, TOU)': {
                rateType: 'tou', daily: 176.41, feedIn: 0, cl: 19.31, clock: 'local',
                tou: {
                    free: { rate: 0, capKwh: 24, windows: [{ start: '11:00', end: '14:00', days: ALL_DAYS }] },
                    peak: { rate: 63.72, windows: [{ start: '15:00', end: '21:00', days: ALL_DAYS, months: [11, 12, 1, 2, 3, 6, 7, 8] }] },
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
            }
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
            'EnergyAustralia Flexi Plan (Energex, Flat)': {
                rateType: 'flat', daily: 174.56, flat: 25.43, feedIn: 4.0, cl: 14.94,
                demand: { e: false }, asAt: '2026-09-13'
            },
            'Origin Go Variable (Energex, Flat)': {
                rateType: 'flat', daily: 167.58, flat: 24.41, feedIn: 3.0, cl: 14.31,
                demand: { e: false }, asAt: '2026-09-13'
            },
            'Origin Go Variable (Energex, TOU)': {
                rateType: 'tou', daily: 155.19, feedIn: 3.0, cl: 14.31, clock: 'local',
                tou: {
                    peak: { rate: 41.70, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 22.08, windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }] },
                    offpeak: { rate: 6.10 }
                },
                demand: { e: false }, asAt: '2026-09-13'
            },
            'OVO The One Plan (Energex, Flat)': {
                rateType: 'flat', daily: 137.90, flat: 24.66, feedIn: 2.0, cl: 14.93,
                demand: { e: false }, asAt: MARKET
            },
            'OVO The One Plan (Energex, TOU)': {
                rateType: 'tou', daily: 127.73, feedIn: 2.0, cl: 14.93, clock: 'local',
                tou: {
                    peak: { rate: 42.13, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: {
                        rate: 22.30,
                        windows: [{ start: '21:00', end: '11:00', days: ALL_DAYS }]
                    },
                    offpeak: { rate: 6.15 }
                },
                demand: { e: false }, asAt: MARKET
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
            'EnergyAustralia Flexi Plan (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 163.68, flat: 38.10, feedIn: 3.0, cl: 20.22,
                demand: { e: false }, asAt: '2026-09-14'
            },
            'EnergyAustralia Flexi Plan (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 163.68, feedIn: 3.0, cl: 20.22, clock: 'local',
                tou: {
                    peak: {
                        rate: 51.11,
                        windows: [
                            { start: '06:00', end: '10:00', days: ALL_DAYS },
                            { start: '16:00', end: '00:00', days: ALL_DAYS }
                        ]
                    },
                    shoulder: { rate: 15.49, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 29.59 }
                },
                demand: { e: false }, asAt: '2026-09-14'
            },
            'Origin Go Variable (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 155.50, flat: 36.20, feedIn: 4.4, cl: 19.16,
                demand: { e: false }, asAt: '2026-09-13'
            },
            'Origin Go Variable (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 155.50, feedIn: 4.4, cl: 19.16, clock: 'local',
                tou: {
                    peak: {
                        rate: 48.55,
                        windows: [
                            { start: '06:00', end: '10:00', days: ALL_DAYS },
                            { start: '16:00', end: '00:00', days: ALL_DAYS }
                        ]
                    },
                    shoulder: { rate: 14.72, windows: [{ start: '10:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 28.11 }
                },
                demand: { e: false }, asAt: '2026-09-13'
            },
            'Red Energy Living Energy Saver (SA Power Networks, Flat)': {
                rateType: 'flat', daily: 110.00, flat: 37.90, feedIn: 2.0, cl: 20.23,
                demand: { e: false }, asAt: AS_AT
            },
            'Red Energy Living Energy Saver (SA Power Networks, TOU)': {
                rateType: 'tou', daily: 108.50, feedIn: 2.0, cl: 20.23, clock: 'local',
                tou: {
                    peak: {
                        rate: 48.00,
                        windows: [
                            { start: '06:00', end: '10:00', days: ALL_DAYS },
                            { start: '15:00', end: '01:00', days: ALL_DAYS }
                        ]
                    },
                    shoulder: { rate: 20.98, windows: [{ start: '10:00', end: '15:00', days: ALL_DAYS }] },
                    offpeak: { rate: 26.62 }
                },
                demand: { e: false }, asAt: AS_AT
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
            'OVO The One Plan (CitiPower, Flat)': {
                rateType: 'flat', daily: 90.30, flat: 19.35, feedIn: 1.0, cl: 12.36,
                demand: { e: false }, asAt: '2026-08-07'
            },
            'OVO The One Plan (CitiPower, TOU)': {
                rateType: 'tou', daily: 92.50, feedIn: 1.0, cl: 12.36, clock: 'local',
                tou: {
                    peak: { rate: 29.25, windows: [{ start: '16:00', end: '21:00', days: ALL_DAYS }] },
                    shoulder: { rate: 9.00, windows: [{ start: '11:00', end: '16:00', days: ALL_DAYS }] },
                    offpeak: { rate: 16.16 }
                },
                demand: { e: false }, asAt: '2026-08-07'
            },
            'Red Energy Living Energy Saver (CitiPower, Flat)': {
                rateType: 'flat', daily: 99.80, flat: 21.98, feedIn: 1.0, cl: 12.36,
                demand: { e: false }, asAt: MARKET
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
            if (key === 'WEEKDAYS') [1, 2, 3, 4, 5].forEach((n) => { if (!out.includes(n)) out.push(n); });
            else if (key === 'WEEKENDS') [0, 6].forEach((n) => { if (!out.includes(n)) out.push(n); });
            else if (CDR_DAY_MAP[key] != null && !out.includes(CDR_DAY_MAP[key])) out.push(CDR_DAY_MAP[key]);
        });
        return out.length ? out : ALL_DAYS.slice();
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

        const periods = Array.isArray(contract.tariffPeriod) ? contract.tariffPeriod : [];
        const p0 = periods[0] || contract;
        const dailyRaw = p0.dailySupplyCharge != null ? p0.dailySupplyCharge
            : (Array.isArray(p0.dailySupplyCharges) ? p0.dailySupplyCharges[0] : (p0.dailySupplyCharges != null ? p0.dailySupplyCharges : contract.dailySupplyCharge));
        const daily = cdrCents(dailyRaw, true);

        let cl = 0;
        const clArr = Array.isArray(contract.controlledLoad) ? contract.controlledLoad : [];
        if (clArr.length) {
            const cl0 = clArr[0];
            const clRate = (cl0.singleRate && Array.isArray(cl0.singleRate.rates) && cl0.singleRate.rates[0] && cl0.singleRate.rates[0].unitPrice)
                || (Array.isArray(cl0.timeOfUseRates) && cl0.timeOfUseRates[0] && Array.isArray(cl0.timeOfUseRates[0].rates) && cl0.timeOfUseRates[0].rates[0] && cl0.timeOfUseRates[0].rates[0].unitPrice);
            if (clRate != null) cl = cdrCents(clRate, true);
        }

        let feedIn = 0;
        const feedInWindows = [];
        const fitArr = Array.isArray(contract.solarFeedInTariff) ? contract.solarFeedInTariff : [];
        const retailerFits = fitArr.filter((fit) => String((fit && fit.payerType) || '').toUpperCase() === 'RETAILER');
        const activeFits = retailerFits.length ? retailerFits : fitArr;
        const addVaryingFit = (band) => {
            if (!band || typeof band !== 'object') return;
            const rawRate = (Array.isArray(band.rates) && band.rates[0] && band.rates[0].unitPrice != null)
                ? band.rates[0].unitPrice : (band.amount != null ? band.amount : 0);
            const r = cdrCents(rawRate, false);
            const tvs = Array.isArray(band.timeVariations) ? band.timeVariations : [];
            if (!tvs.length) {
                feedIn = r;
                return;
            }
            tvs.forEach((tv) => {
                if (tv && tv.startTime && tv.endTime) {
                    feedInWindows.push({ start: cdrTime(tv.startTime), end: cdrTime(tv.endTime), days: cdrDays(tv.days), rate: r });
                } else {
                    feedIn = r;
                }
            });
        };
        activeFits.forEach((fit) => {
            if (!fit || typeof fit !== 'object') return;
            if (fit.singleTariff && Array.isArray(fit.singleTariff.rates) && fit.singleTariff.rates[0]) {
                feedIn = cdrCents(fit.singleTariff.rates[0].unitPrice, false);
            } else if (fit.singleTariff && fit.singleTariff.amount != null) {
                feedIn = cdrCents(fit.singleTariff.amount, false);
            } else if (Array.isArray(fit.timeVaryingTariffs)) {
                fit.timeVaryingTariffs.forEach(addVaryingFit);
            } else if (fit.timeVaryingTariffs && typeof fit.timeVaryingTariffs === 'object') {
                addVaryingFit(fit.timeVaryingTariffs);
            } else if (Array.isArray(fit.timeVariations) && fit.timeVariations.length) {
                addVaryingFit(fit);
            }
        });

        const demand = { e: false };
        const demArr = (Array.isArray(p0.demandCharges) && p0.demandCharges) || (Array.isArray(contract.demandCharges) && contract.demandCharges) || [];
        if (demArr.length) {
            const d0 = demArr[0];
            let dRate = cdrCents(d0.amount != null ? d0.amount : d0.unitPrice, true, true);
            if (String(d0.measureUnit || '').toUpperCase() === 'MONTH' || String(d0.chargePeriod || '').toUpperCase() === 'MONTH') {
                dRate = Math.round((dRate / 30.4375) * 10000) / 10000;
            }
            demand.e = dRate > 0;
            demand.r = dRate;
            demand.s = cdrTime(d0.startTime || '16:00');
            demand.f = cdrTime(d0.endTime || '21:00');
            demand.days = cdrDays(d0.days);
        }

        const touRates = Array.isArray(p0.timeOfUseRates) ? p0.timeOfUseRates : [];
        const blockModel = String(p0.rateBlockUType || '').toLowerCase();
        const isTou = blockModel === 'timeofuserates' || touRates.length > 0;
        const clock = 'local';
        const timeZone = Amber.STATE_TIMEZONES[state || 'NSW'];

        if (!isTou) {
            const sr = p0.singleRate || contract.singleRate || {};
            const r0 = (Array.isArray(sr.rates) && sr.rates[0] && sr.rates[0].unitPrice) != null ? sr.rates[0].unitPrice : sr.generalUnitPrice;
            const flat = cdrCents(r0, true);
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
        touRates.forEach((tr) => {
            const type = String(tr.type || '').toUpperCase();
            const rate = cdrCents(Array.isArray(tr.rates) && tr.rates[0] ? tr.rates[0].unitPrice : tr.unitPrice, true);
            const wins = [];
            const tvList = Array.isArray(tr.timeVariations) ? tr.timeVariations : (Array.isArray(tr.timeOfUse) ? tr.timeOfUse : []);
            tvList.forEach((tv) => {
                if (tv.startTime && tv.endTime) {
                    wins.push({ start: cdrTime(tv.startTime), end: cdrTime(tv.endTime), days: cdrDays(tv.days) });
                }
            });
            if (rate === 0 && wins.length) {
                if (!tou.free) tou.free = { rate: 0, windows: [] };
                tou.free.windows.push(...wins);
            } else if (type === 'PEAK') {
                tou.peak.rate = rate;
                tou.peak.windows.push(...wins);
            } else if (type === 'SHOULDER') {
                tou.shoulder.rate = rate;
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
