(function (root) {
    const Amber = root.Amber = root.Amber || {};

    /*
     * The Usage tab's Chart.js charts: the 24-hour average day (displayAverageGraph) and one day
     * up close (displayDailyGraph), per channel (general, controlled load, feed-in) with Amber's
     * price and the compared plan's c/kWh in the tooltip, on local time and the real interval
     * length, with zoom and pan (chartjs-plugin-zoom). registerChartPlugins adds the cursor
     * tooltip and the hover highlight once.
     */

    Amber.registerChartPlugins = function () {
        if (!root.Chart || Amber._chartPluginsRegistered) return;
        root.Chart.Tooltip.positioners.cursor = function (items, eventPosition) {
            return eventPosition;
        };
        root.Chart.register({
            id: 'verticalHighlight',
            beforeDatasetsDraw: (chart) => {
                const activeElements = chart.tooltip && chart.tooltip.getActiveElements();
                if (activeElements && activeElements.length > 0) {
                    const ctx = chart.ctx;
                    const index = activeElements[0].index;
                    const xAxis = chart.scales.x;
                    if (xAxis && index !== undefined) {
                        const x = xAxis.getPixelForValue(index);
                        const categoryWidth = xAxis.getPixelForValue(1) - xAxis.getPixelForValue(0);
                        ctx.save();
                        ctx.fillStyle = 'rgba(220, 220, 220, 0.4)';
                        ctx.fillRect(x - categoryWidth / 2, chart.chartArea.top, categoryWidth, chart.chartArea.bottom - chart.chartArea.top);
                        ctx.restore();
                    }
                }
            }
        });
        Amber._chartPluginsRegistered = true;
    };

    function competitorTooltip(label, channelType, planConfig, state, dateStr, nemIso) {
        if (!planConfig) return '';
        let nem = nemIso;
        if (!nem) {
            const clean = String(label).replace(/\*$/, '');
            const [hh, mm] = clean.split(':');
            const day = dateStr || '2026-07-06'; // a winter Monday when no day is selected
            nem = Amber.localWallToNemIso(day, parseInt(hh, 10), parseInt(mm, 10), zoneFor(state));
        }
        const dummy = { nemTime: nem, processedTime: true };
        const rate = Amber.otherRateForItem(dummy, channelType, planConfig, state);
        return `Other plan: ${rate.toFixed(2)} c/kWh`;
    }

    function representativeWeekday(startDate, endDate) {
        if (!startDate || !endDate) return '2026-07-06';
        const days = Amber.inclusiveDayCount(startDate, endDate);
        const mid = Amber.addDays(startDate, Math.floor((days - 1) / 2));
        for (let off = 0; off <= 3; off++) {
            for (const dir of [0, 1, -1]) {
                if (off === 0 && dir !== 0) continue;
                const d = Amber.addDays(mid, off * dir);
                if (d < startDate || d > endDate) continue;
                const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
                if (wd >= 1 && wd <= 5) return d;
            }
        }
        return mid;
    }

    function zoneFor(state) {
        return Amber.STATE_TIMEZONES[state] || 'Australia/Sydney';
    }

    /** Add an interval's kWh (and duration-weighted price) into local-time slots. */
    function accumulate(slots, item, slotMinutes, timeZone, dateFilter, withPrice, planConfig, state) {
        const kwh = Amber.absKwh(item.kwh);
        const price = parseFloat(item.perKwh) || 0;
        const duration = parseFloat(item.duration) || 30;
        const otherBuy = withPrice && planConfig ? Amber.otherRateForItem(item, 'general', planConfig, state) : null;
        const otherSell = withPrice && planConfig ? Amber.otherRateForItem(item, 'feedIn', planConfig, state) : null;
        Amber.intervalLocalSlots(item, slotMinutes, timeZone).forEach((piece) => {
            if (dateFilter && piece.parts.dateStr !== dateFilter) return;
            const index = Math.floor((piece.parts.hours * 60 + piece.parts.minutes) / slotMinutes);
            const slot = slots[index];
            if (!slot) return;
            slot.kwh += kwh * piece.fraction;
            if (withPrice) {
                const w = duration * piece.fraction;
                slot.price = (slot.price || 0) + price * w;
                slot.count += w;
                if (otherBuy != null) slot.otherBuy = (slot.otherBuy || 0) + otherBuy * w;
                if (otherSell != null) slot.otherSell = (slot.otherSell || 0) + otherSell * w;
            }
        });
    }

    /** Number of distinct usage days (Amber's day) with data, for averaging. */
    function daysWithData(channel) {
        const days = new Set();
        (channel && channel.usageData || []).forEach((item) => days.add(Amber.usageDateStr(item)));
        days.delete('');
        return days.size;
    }

    function makeTooltipCallbacks(planConfig, state, dateStr, slotNems, avgOther) {
        return {
            label: function (context) {
                if (context.parsed.y === null) return '';
                if (context.dataset.yAxisID === 'yPrice') {
                    return `Amber price: ${parseFloat(context.parsed.y).toFixed(2)} c/kWh`;
                }
                return `Power: ${parseFloat(context.parsed.y).toFixed(2)} kW`;
            },
            afterBody: function (items) {
                if (!items.length || !planConfig) return [];
                const idx = items[0].dataIndex;
                const label = items[0].label;
                if (avgOther && avgOther.buy[idx] != null && avgOther.sell[idx] != null) {
                    return [
                        `Other plan: ${avgOther.buy[idx].toFixed(2)} c/kWh`,
                        `Other plan, solar: ${avgOther.sell[idx].toFixed(2)} c/kWh`
                    ];
                }
                const nem = slotNems && slotNems[idx];
                const extra = [competitorTooltip(label, 'general', planConfig, state, dateStr, nem)];
                extra.push(competitorTooltip(label, 'feedIn', planConfig, state, dateStr, nem).replace('Other plan', 'Other plan, solar'));
                return extra;
            }
        };
    }

    Amber.displayAverageGraph = function (ctx, channelData, options) {
        const generalChannel = Amber.mergedChannelOfType(channelData, 'general');
        const feedInChannel = Amber.mergedChannelOfType(channelData, 'feedIn');
        const controlledLoadChannel = Amber.mergedChannelOfType(channelData, 'controlledLoad');
        const timeZone = zoneFor(options.state);
        // Average over days that actually have data (failed or missing days would dilute it).
        const numDays = daysWithData(generalChannel) || daysWithData(feedInChannel) || options.numDays || 1;
        const newSlots = (n) => Array.from({ length: n }, () => ({ kwh: 0, price: 0, count: 0, otherBuy: 0, otherSell: 0 }));

        const intervals = newSlots(48);
        (generalChannel && generalChannel.usageData || []).forEach((item) => accumulate(intervals, item, 30, timeZone, null, true, options.planConfig, options.state));
        const feedInIntervals = newSlots(48);
        (feedInChannel && feedInChannel.usageData || []).forEach((item) => accumulate(feedInIntervals, item, 30, timeZone, null, true, options.planConfig, options.state));
        const controlledLoadIntervals = newSlots(48);
        (controlledLoadChannel && controlledLoadChannel.usageData || []).forEach((item) => accumulate(controlledLoadIntervals, item, 30, timeZone, null, false));

        const labels = [];
        for (let i = 0; i < 48; i++) {
            const hour = Math.floor(i / 2);
            const minute = (i % 2 === 0) ? '00' : '30';
            labels.push(`${hour.toString().padStart(2, '0')}:${minute}`);
        }

        const avgUsageData = intervals.map((i) => numDays > 0 ? (i.kwh / numDays) * 2 : 0);
        const avgFeedInData = feedInIntervals.map((i) => numDays > 0 ? (-i.kwh / numDays) * 2 : 0);
        const avgControlledLoadData = controlledLoadIntervals.map((i) => numDays > 0 ? (i.kwh / numDays) * 2 : 0);
        const avgPriceData = intervals.map((i) => i.count > 0 ? (i.price / i.count) : null);
        const avgFeedInPriceData = feedInIntervals.map((i) => i.count > 0 ? (-i.price / i.count) : null);
        const avgOther = options.planConfig ? {
            buy: intervals.map((i) => i.count > 0 ? (i.otherBuy / i.count) : null),
            sell: intervals.map((i, idx) => (feedInIntervals[idx].count > 0
                ? (feedInIntervals[idx].otherSell / feedInIntervals[idx].count)
                : (i.count > 0 ? (i.otherSell / i.count) : null)))
        } : null;
        const refDay = representativeWeekday(options.startDate, options.endDate);

        const avgDailyGeneralKwh = (generalChannel && generalChannel.totalKWh || 0) / numDays;
        const avgDailyFeedInKwh = (feedInChannel && feedInChannel.totalKWh || 0) / numDays;
        const avgDailyControlledLoadKwh = (controlledLoadChannel && controlledLoadChannel.totalKWh || 0) / numDays;
        const generalAvgPrice = (generalChannel && generalChannel.totalKWh > 0 ? ((((generalChannel.totalAmberCost || 0) - (generalChannel.amberExportCharge || 0)) * 100) / generalChannel.totalKWh) : 0).toFixed(2);
        const feedInAvgPrice = (feedInChannel && feedInChannel.totalKWh > 0 ? ((-feedInChannel.totalAmberCost * 100) / feedInChannel.totalKWh) : 0).toFixed(2);
        const controlledLoadAvgPrice = (controlledLoadChannel && controlledLoadChannel.totalKWh > 0 ? ((controlledLoadChannel.totalAmberCost * 100) / controlledLoadChannel.totalKWh) : 0).toFixed(2);

        const chartDatasets = [];
        if (controlledLoadChannel && (controlledLoadChannel.totalKWh || 0) > 0) {
            chartDatasets.push({
                label: `Hot water (kW): ${avgDailyControlledLoadKwh.toFixed(1)} kWh a day at ${controlledLoadAvgPrice} c/kWh`,
                data: avgControlledLoadData,
                backgroundColor: 'rgba(13, 110, 253, 0.6)',
                borderColor: 'rgba(13, 110, 253, 1)',
                yAxisID: 'yUsage',
                order: 2,
                barPercentage: 1.0,
                categoryPercentage: 1.0
            });
        }
        chartDatasets.push({
            label: `Bought from grid (kW): ${avgDailyGeneralKwh.toFixed(1)} kWh a day at ${generalAvgPrice} c/kWh`,
            data: avgUsageData,
            backgroundColor: 'rgba(54, 162, 235, 0.6)',
            borderColor: 'rgba(54, 162, 235, 1)',
            yAxisID: 'yUsage',
            order: 2,
            barPercentage: 1.0,
            categoryPercentage: 1.0
        });
        if (feedInChannel && (feedInChannel.totalKWh || 0) > 0) {
            chartDatasets.push({
                label: `Solar sent out (kW): ${avgDailyFeedInKwh.toFixed(1)} kWh a day at ${feedInAvgPrice} c/kWh`,
                data: avgFeedInData,
                backgroundColor: 'rgba(40, 167, 69, 0.6)',
                borderColor: 'rgba(40, 167, 69, 1)',
                yAxisID: 'yUsage',
                order: 2,
                barPercentage: 1.0,
                categoryPercentage: 1.0
            });
        }
        chartDatasets.push({
            label: 'Amber price to buy (c/kWh)',
            data: avgPriceData,
            type: 'line',
            borderColor: 'rgba(255, 99, 132, 1)',
            backgroundColor: 'rgba(255, 99, 132, 0.2)',
            fill: false,
            yAxisID: 'yPrice',
            order: 1,
            spanGaps: true
        });
        if (feedInChannel && (feedInChannel.totalKWh || 0) > 0) {
            chartDatasets.push({
                label: 'Amber price for solar (c/kWh)',
                data: avgFeedInPriceData,
                type: 'line',
                borderColor: 'rgba(40, 167, 69, 1)',
                backgroundColor: 'rgba(40, 167, 69, 0.2)',
                fill: false,
                yAxisID: 'yPrice',
                order: 1,
                spanGaps: true
            });
        }

        return new root.Chart(ctx, {
            type: 'bar',
            data: { labels, datasets: chartDatasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                interaction: { mode: 'index', intersect: false },
                scales: {
                    x: {
                        stacked: true,
                        ticks: {
                            callback: function (value, index, ticks) {
                                const label = this.getLabelForValue(value);
                                if (index % 4 === 0) return label;
                                const isZoomed = this.chart.getZoomLevel && this.chart.getZoomLevel() > 1;
                                if (index === ticks.length - 1 && !isZoomed) return '24:00';
                                return '';
                            },
                            autoSkip: false,
                            maxRotation: 45,
                            minRotation: 45
                        },
                        grid: {
                            color: function (context) {
                                return context.index % 2 === 0 ? 'rgba(0, 0, 0, 0.2)' : 'rgba(0, 0, 0, 0.05)';
                            }
                        }
                    },
                    yUsage: {
                        type: 'linear',
                        display: true,
                        position: 'left',
                        title: { display: true, text: 'Average power (kW)' },
                        stacked: true
                    },
                    yPrice: {
                        type: 'linear',
                        display: true,
                        position: 'right',
                        title: { display: true, text: 'Average Amber price (c/kWh)' },
                        grid: { drawOnChartArea: false }
                    }
                },
                plugins: {
                    title: {
                        display: true,
                        text: `Average day, ${Amber.formatDate(options.startDate)} to ${Amber.formatDate(options.endDate)}`
                    },
                    tooltip: {
                        position: 'cursor',
                        callbacks: makeTooltipCallbacks(options.planConfig, options.state, refDay, null, avgOther)
                    },
                    zoom: {
                        zoom: {
                            drag: { enabled: true },
                            mode: 'x',
                            onZoomComplete: ({ chart }) => {
                                if (options.onZoom && chart.getZoomLevel && chart.getZoomLevel() > 1) options.onZoom();
                            }
                        }
                    }
                }
            }
        });
    };

    Amber.displayDailyGraph = function (ctx, channelData, selectedDateStr, options) {
        const generalChannel = Amber.mergedChannelOfType(channelData, 'general');
        const feedInChannel = Amber.mergedChannelOfType(channelData, 'feedIn');
        const controlledLoadChannel = Amber.mergedChannelOfType(channelData, 'controlledLoad');

        // Plot the exact UTC 5-minute timeline of the local calendar day so 23h/25h DST transitions
        // never drop an hour or merge the repeated 2am fall-back hour into 2x power.
        const timeZone = zoneFor(options.state);
        const dayStartMs = Date.parse(Amber.localWallToNemIso(selectedDateStr, 0, 0, timeZone));
        const dayEndMs = Date.parse(Amber.localWallToNemIso(Amber.addDays(selectedDateStr, 1), 0, 0, timeZone));
        const numSlots = Math.max(1, Math.round((dayEndMs - dayStartMs) / 300000));
        const labels = [];
        const slotNems = [];
        const seenLabels = new Set();
        for (let i = 0; i < numSlots; i++) {
            const slotMs = dayStartMs + i * 300000;
            const nem = Amber.msToNemIso(slotMs + 1000);
            slotNems.push(nem);
            const p = Amber.getClockParts(nem, { clock: 'local', timeZone });
            const base = `${String(p.hours).padStart(2, '0')}:${String(p.minutes).padStart(2, '0')}`;
            labels.push(seenLabels.has(base) ? `${base}*` : base);
            seenLabels.add(base);
        }
        const itemSpanMs = (item) => {
            const dur = parseFloat(item.duration) || 30;
            const rawEnd = Date.parse(item.nemTime);
            const endMs = item.processedTime ? rawEnd + 1000 : rawEnd;
            return { startMs: endMs - dur * 60000, endMs, dur };
        };
        const onLocalDay = (item) => {
            const s = itemSpanMs(item);
            return s.endMs > dayStartMs && s.startMs < dayEndMs;
        };
        const newSlots = (n) => Array.from({ length: n }, () => ({ kwh: 0, price: 0, count: 0 }));
        const accumulateDay = (slots, item, withPrice) => {
            const { startMs, dur } = itemSpanMs(item);
            const kwh = Amber.absKwh(item.kwh);
            const price = parseFloat(item.perKwh) || 0;
            const nSub = Math.max(1, Math.round(dur / 5));
            const perSub = kwh / nSub;
            for (let k = 0; k < nSub; k++) {
                const idx = Math.round((startMs + k * 300000 - dayStartMs) / 300000);
                if (idx < 0 || idx >= numSlots) continue;
                slots[idx].kwh += perSub;
                if (withPrice) {
                    slots[idx].price += price * 5;
                    slots[idx].count += 5;
                }
            }
        };

        const dayData = (generalChannel && generalChannel.usageData || []).filter(onLocalDay);
        const intervals = newSlots(numSlots);
        dayData.forEach((item) => accumulateDay(intervals, item, true));

        const dayDataFeedIn = (feedInChannel && feedInChannel.usageData || []).filter(onLocalDay);
        const feedInIntervals = newSlots(numSlots);
        dayDataFeedIn.forEach((item) => accumulateDay(feedInIntervals, item, true));

        const dayDataControlled = (controlledLoadChannel && controlledLoadChannel.usageData || []).filter(onLocalDay);
        const controlledLoadIntervals = newSlots(numSlots);
        dayDataControlled.forEach((item) => accumulateDay(controlledLoadIntervals, item, false));

        const usageData = intervals.map((i) => i.kwh * 12);
        const feedInData = feedInIntervals.map((i) => -i.kwh * 12);
        const controlledLoadData = controlledLoadIntervals.map((i) => i.kwh * 12);
        const priceData = intervals.map((i) => i.count > 0 ? i.price / i.count : null);
        const feedInPriceData = feedInIntervals.map((i) => i.count > 0 ? -i.price / i.count : null);

        const dailyGeneralKwh = dayData.reduce((total, item) => total + Amber.absKwh(item.kwh), 0);
        const dailyGeneralCost = dayData.reduce((total, item) => total + ((parseFloat(item.perKwh) || 0) / 100) * Amber.absKwh(item.kwh), 0);
        const dailyGeneralAvgPrice = (dailyGeneralKwh > 0 ? (dailyGeneralCost / dailyGeneralKwh) * 100 : 0).toFixed(2);
        const dailyFeedInKwh = dayDataFeedIn.reduce((total, item) => total + Amber.absKwh(item.kwh), 0);
        const dailyFeedInCost = dayDataFeedIn.reduce((total, item) => total + (feedInChannel && typeof Amber.settledFeedInItemCost === 'function'
            ? Amber.settledFeedInItemCost(feedInChannel, item)
            : ((parseFloat(item.perKwh) || 0) / 100) * Amber.absKwh(item.kwh)), 0);
        const dailyFeedInAvgPrice = (dailyFeedInKwh > 0 ? ((-dailyFeedInCost) / dailyFeedInKwh) * 100 : 0).toFixed(2);
        const dailyControlledLoadKwh = dayDataControlled.reduce((total, item) => total + Amber.absKwh(item.kwh), 0);
        const dailyControlledLoadCost = dayDataControlled.reduce((total, item) => total + ((parseFloat(item.perKwh) || 0) / 100) * Amber.absKwh(item.kwh), 0);
        const dailyControlledLoadAvgPrice = (dailyControlledLoadKwh > 0 ? (dailyControlledLoadCost / dailyControlledLoadKwh) * 100 : 0).toFixed(2);

        const estimated = [...dayData, ...dayDataFeedIn, ...dayDataControlled].filter((i) => Amber.isEstimatedQuality(i.quality)).length;
        const renewableItems = [...dayData, ...dayDataFeedIn, ...dayDataControlled];
        let renewableWeighted = 0;
        let renewableKwh = 0;
        renewableItems.forEach((item) => {
            const kwh = Amber.absKwh(item.kwh);
            if (item.renewables != null && kwh) {
                renewableWeighted += (parseFloat(item.renewables) || 0) * kwh;
                renewableKwh += kwh;
            }
        });
        const avgRenew = renewableKwh > 0 ? (renewableWeighted / renewableKwh).toFixed(0) : null;
        const qualityNote = estimated > 0 ? ' · some estimated intervals' : '';
        const renewNote = avgRenew != null ? ` · ${avgRenew}% renewables` : '';

        const chartDatasets = [];
        if (controlledLoadChannel && dailyControlledLoadKwh > 0) {
            chartDatasets.push({
                label: `Hot water (kW): ${dailyControlledLoadKwh.toFixed(1)} kWh at ${dailyControlledLoadAvgPrice} c/kWh`,
                data: controlledLoadData,
                backgroundColor: 'rgba(13, 110, 253, 0.6)',
                borderColor: 'rgba(13, 110, 253, 1)',
                yAxisID: 'yUsage',
                order: 2,
                barPercentage: 1.0,
                categoryPercentage: 1.0
            });
        }
        chartDatasets.push({
            label: `Bought from grid (kW): ${dailyGeneralKwh.toFixed(1)} kWh at ${dailyGeneralAvgPrice} c/kWh`,
            data: usageData,
            backgroundColor: 'rgba(54, 162, 235, 0.6)',
            borderColor: 'rgba(54, 162, 235, 1)',
            yAxisID: 'yUsage',
            order: 2,
            barPercentage: 1.0,
            categoryPercentage: 1.0
        });
        if (feedInChannel) {
            chartDatasets.push({
                label: `Solar sent out (kW): ${dailyFeedInKwh.toFixed(1)} kWh at ${dailyFeedInAvgPrice} c/kWh`,
                data: feedInData,
                backgroundColor: 'rgba(40, 167, 69, 0.6)',
                borderColor: 'rgba(40, 167, 69, 1)',
                yAxisID: 'yUsage',
                order: 2,
                barPercentage: 1.0,
                categoryPercentage: 1.0
            });
        }
        chartDatasets.push({
            label: 'Amber price to buy (c/kWh)',
            data: priceData,
            type: 'line',
            borderColor: 'rgba(255, 99, 132, 1)',
            backgroundColor: 'rgba(255, 99, 132, 0.2)',
            pointRadius: 0,
            borderWidth: 2,
            fill: false,
            yAxisID: 'yPrice',
            order: 1,
            spanGaps: true
        });
        if (feedInChannel && dailyFeedInKwh > 0) {
            chartDatasets.push({
                label: 'Amber price for solar (c/kWh)',
                data: feedInPriceData,
                type: 'line',
                borderColor: 'rgba(40, 167, 69, 1)',
                backgroundColor: 'rgba(40, 167, 69, 0.2)',
                pointRadius: 0,
                borderWidth: 2,
                fill: false,
                yAxisID: 'yPrice',
                order: 1,
                spanGaps: true
            });
        }

        return new root.Chart(ctx, {
            type: 'bar',
            data: { labels, datasets: chartDatasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                interaction: { mode: 'index', intersect: false },
                scales: {
                    x: {
                        stacked: true,
                        ticks: {
                            callback: function (value, index, ticks) {
                                const label = this.getLabelForValue(value);
                                if (index % 24 === 0) return label;
                                const isZoomed = this.chart.getZoomLevel && this.chart.getZoomLevel() > 1;
                                if (index === ticks.length - 1 && !isZoomed) return '24:00';
                                return '';
                            },
                            autoSkip: false,
                            maxRotation: 45,
                            minRotation: 45
                        },
                        grid: {
                            color: function (context) {
                                if (context.index % 12 === 0) return 'rgba(0, 0, 0, 0.2)';
                                if (context.index % 6 === 0) return 'rgba(0, 0, 0, 0.05)';
                                return 'transparent';
                            }
                        }
                    },
                    yUsage: {
                        type: 'linear',
                        display: true,
                        position: 'left',
                        title: { display: true, text: 'Power (kW)' },
                        stacked: true
                    },
                    yPrice: {
                        type: 'linear',
                        display: true,
                        position: 'right',
                        title: { display: true, text: 'Amber price (c/kWh)' },
                        grid: { drawOnChartArea: false }
                    }
                },
                plugins: {
                    title: { display: true, text: `${Amber.formatDate(selectedDateStr, true)}: power and Amber's price${qualityNote}${renewNote}` },
                    tooltip: {
                        position: 'cursor',
                        callbacks: makeTooltipCallbacks(options.planConfig, options.state, selectedDateStr, slotNems)
                    },
                    zoom: {
                        zoom: {
                            drag: { enabled: true },
                            mode: 'x',
                            onZoomComplete: ({ chart }) => {
                                if (options.onZoom && chart.getZoomLevel && chart.getZoomLevel() > 1) options.onZoom();
                            }
                        }
                    }
                }
            }
        });
    };

    if (typeof module === 'object' && module.exports) module.exports = Amber;
})(typeof window !== 'undefined' ? window : globalThis);
