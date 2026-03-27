import React, { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts';

interface PricePoint {
  timestamp: number;
  price: number;
}

interface MultiSeriesItem {
  name: string;
  data: PricePoint[];
  color: string;
}

interface PriceChartProps {
  priceHistory: PricePoint[];
  timeframe: string;
  onTimeframeChange: (tf: string) => void;
  multiSeries?: MultiSeriesItem[];
}

const PriceChart: React.FC<PriceChartProps> = ({ priceHistory, timeframe, onTimeframeChange, multiSeries }) => {
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<echarts.ECharts | null>(null);
  const [showVolume, setShowVolume] = useState(true);

  const timeframes = ['1H', '6H', '1D', '1W', '1M', 'ALL'];

  // Determine if we're in multi-series mode
  const isMultiSeries = multiSeries && multiSeries.length > 1;

  useEffect(() => {
    if (!chartRef.current) return;

    // Initialize chart
    if (!chartInstance.current) {
      chartInstance.current = echarts.init(chartRef.current);
    }

    const chart = chartInstance.current;

    if (isMultiSeries) {
      // ==================== Multi-Series Mode ====================
      // Build a unified time axis from all series
      const allTimestamps = new Set<number>();
      multiSeries!.forEach(s => s.data.forEach(p => allTimestamps.add(p.timestamp)));
      const sortedTimestamps = Array.from(allTimestamps).sort((a, b) => a - b);

      const xData = sortedTimestamps.map(ts => {
        const date = new Date(ts * 1000);
        if (timeframe === '1H' || timeframe === '6H' || timeframe === '1D') {
          return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        }
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      });

      // Build series data aligned to the unified time axis
      const seriesConfigs = multiSeries!.map((s) => {
        const priceMap = new Map(s.data.map(p => [p.timestamp, p.price]));
        const data = sortedTimestamps.map(ts => {
          const price = priceMap.get(ts);
          return price !== undefined ? (price * 100).toFixed(1) : null;
        });
        // Get the last known price for the legend
        const lastPrice = s.data.length > 0 ? s.data[s.data.length - 1].price : 0;
        return {
          name: s.name,
          type: 'line' as const,
          smooth: true,
          symbol: 'none',
          connectNulls: true,
          lineStyle: {
            width: 2,
            color: s.color,
          },
          data,
          lastPrice,
        };
      });

      const option: echarts.EChartsOption = {
        backgroundColor: 'transparent',
        animation: true,
        tooltip: {
          trigger: 'axis',
          backgroundColor: 'rgba(255, 255, 255, 0.95)',
          borderColor: '#e2e8f0',
          borderWidth: 1,
          padding: [12, 16],
          textStyle: {
            color: '#334155',
            fontSize: 12,
            fontFamily: 'Inter, sans-serif'
          },
          formatter: (params: any) => {
            const time = params[0]?.axisValue || '';
            let html = `<div style="font-size:11px;color:#94a3b8;margin-bottom:8px;">${time}</div>`;
            params.forEach((item: any) => {
              if (item.value === null || item.value === undefined) return;
              const color = item.color || '#94a3b8';
              html += `<div style="display:flex;justify-content:space-between;gap:24px;margin:4px 0;">
                <span style="display:flex;align-items:center;gap:6px;">
                  <span style="width:8px;height:8px;border-radius:50%;background:${color};"></span>
                  <span style="color:#64748b;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${item.seriesName}</span>
                </span>
                <span style="font-weight:600;color:#1e293b;font-family:monospace;">${item.value}%</span>
              </div>`;
            });
            return html;
          },
          axisPointer: {
            type: 'line',
            lineStyle: { color: '#cbd5e1', type: 'dashed' }
          }
        },
        legend: { show: false },
        grid: {
          left: '3%',
          right: '4%',
          top: '8%',
          bottom: '10%',
          containLabel: true
        },
        xAxis: {
          type: 'category',
          data: xData,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: {
            color: '#94a3b8',
            fontSize: 10,
            margin: 12,
            interval: Math.floor(xData.length / 6)
          },
          splitLine: { show: false }
        },
        yAxis: {
          type: 'value',
          position: 'right',
          min: 0,
          max: 100,
          splitNumber: 4,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: {
            color: '#94a3b8',
            fontSize: 10,
            formatter: '{value}%'
          },
          splitLine: {
            show: true,
            lineStyle: { color: '#e2e8f0', type: 'dashed' }
          }
        },
        series: seriesConfigs,
      };

      chart.setOption(option, true);
    } else {
      // ==================== Standard Yes/No Mode ====================
      const xData = priceHistory.map(p => {
        const date = new Date(p.timestamp * 1000);
        if (timeframe === '1H' || timeframe === '6H' || timeframe === '1D') {
          return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        }
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      });

      const yesData = priceHistory.map(p => (p.price * 100).toFixed(1));
      const noData = priceHistory.map(p => ((1 - p.price) * 100).toFixed(1));

      // Generate mock volume data (since we don't have real volume per price point)
      const volumeData = priceHistory.map((p, i) => {
        const vol = Math.floor(Math.random() * 500) + 100;
        const isBuy = i > 0 ? p.price > priceHistory[i - 1].price : true;
        return {
          value: vol,
          itemStyle: {
            color: isBuy ? 'rgba(16, 185, 129, 0.6)' : 'rgba(244, 63, 94, 0.6)'
          }
        };
      });

      const option: echarts.EChartsOption = {
        backgroundColor: 'transparent',
        animation: true,
        tooltip: {
          trigger: 'axis',
          backgroundColor: 'rgba(255, 255, 255, 0.95)',
          borderColor: '#e2e8f0',
          borderWidth: 1,
          padding: [12, 16],
          textStyle: {
            color: '#334155',
            fontSize: 12,
            fontFamily: 'Inter, sans-serif'
          },
          formatter: (params: any) => {
            const time = params[0]?.axisValue || '';
            let html = `<div style="font-size:11px;color:#94a3b8;margin-bottom:8px;">${time}</div>`;
            params.forEach((item: any) => {
              if (item.seriesName === 'Volume') return;
              const color = item.seriesName === 'Yes' ? '#10b981' : '#f43f5e';
              html += `<div style="display:flex;justify-content:space-between;gap:24px;margin:4px 0;">
                <span style="display:flex;align-items:center;gap:6px;">
                  <span style="width:8px;height:8px;border-radius:50%;background:${color};"></span>
                  <span style="color:#64748b;">${item.seriesName}</span>
                </span>
                <span style="font-weight:600;color:#1e293b;font-family:monospace;">${item.value}%</span>
              </div>`;
            });
            return html;
          },
          axisPointer: {
            type: 'line',
            lineStyle: { color: '#cbd5e1', type: 'dashed' }
          }
        },
        legend: { show: false },
        grid: {
          left: '3%',
          right: '4%',
          top: '8%',
          bottom: showVolume ? '25%' : '10%',
          containLabel: true
        },
        xAxis: {
          type: 'category',
          data: xData,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: {
            color: '#94a3b8',
            fontSize: 10,
            margin: 12,
            interval: Math.floor(xData.length / 6)
          },
          splitLine: { show: false }
        },
        yAxis: [
          {
            type: 'value',
            position: 'right',
            min: 0,
            max: 100,
            splitNumber: 4,
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: {
              color: '#94a3b8',
              fontSize: 10,
              formatter: '{value}%'
            },
            splitLine: {
              show: true,
              lineStyle: { color: '#e2e8f0', type: 'dashed' }
            }
          },
          {
            type: 'value',
            show: false,
            max: (value) => value.max * 4
          }
        ],
        series: [
          {
            name: 'Yes',
            type: 'line',
            smooth: true,
            symbol: 'none',
            lineStyle: {
              width: 2.5,
              color: '#10b981',
              shadowColor: 'rgba(16, 185, 129, 0.4)',
              shadowBlur: 8,
              shadowOffsetY: 4
            },
            areaStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: 'rgba(16, 185, 129, 0.25)' },
                { offset: 0.5, color: 'rgba(16, 185, 129, 0.08)' },
                { offset: 1, color: 'rgba(16, 185, 129, 0)' }
              ])
            },
            data: yesData
          },
          {
            name: 'No',
            type: 'line',
            smooth: true,
            symbol: 'none',
            lineStyle: {
              width: 2.5,
              color: '#f43f5e',
              shadowColor: 'rgba(244, 63, 94, 0.4)',
              shadowBlur: 8,
              shadowOffsetY: 4
            },
            areaStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: 'rgba(244, 63, 94, 0.15)' },
                { offset: 0.5, color: 'rgba(244, 63, 94, 0.05)' },
                { offset: 1, color: 'rgba(244, 63, 94, 0)' }
              ])
            },
            data: noData
          },
          ...(showVolume ? [{
            name: 'Volume',
            type: 'bar' as const,
            yAxisIndex: 1,
            barWidth: '60%',
            itemStyle: {
              borderRadius: [2, 2, 0, 0]
            },
            data: volumeData
          }] : [])
        ]
      };

      chart.setOption(option, true);
    }

    // Handle resize
    const handleResize = () => chart.resize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [priceHistory, timeframe, showVolume, multiSeries, isMultiSeries]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (chartInstance.current) {
        chartInstance.current.dispose();
        chartInstance.current = null;
      }
    };
  }, []);

  if (priceHistory.length === 0 && (!multiSeries || multiSeries.length === 0)) {
    return (
      <div className="glass card-shadow rounded-2xl p-5">
        <div className="h-72 flex items-center justify-center text-gray-400">
          No price history available
        </div>
      </div>
    );
  }

  return (
    <div className="glass card-shadow rounded-2xl p-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <h3 className="font-semibold text-white">Price History</h3>
          {/* Legend */}
          {isMultiSeries ? (
            <div className="flex items-center gap-3 text-xs text-gray-400 flex-wrap">
              {multiSeries!.map(s => {
                const lastPrice = s.data.length > 0 ? s.data[s.data.length - 1].price : 0;
                return (
                  <span key={s.name} className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: s.color }}></span>
                    <span className="truncate max-w-[120px]" title={s.name}>{s.name}</span>
                    <span className="font-semibold text-white">{(lastPrice * 100).toFixed(1)}%</span>
                  </span>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-3 text-xs text-gray-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                Yes
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                No
              </span>
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Volume Toggle - only for standard mode */}
          {!isMultiSeries && (
            <button
              onClick={() => setShowVolume(!showVolume)}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-all ${
                showVolume
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white/10 text-gray-400 hover:bg-white/20'
              }`}
            >
              <span className="flex items-center gap-1">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
                Vol
              </span>
            </button>
          )}

          {/* Timeframe Selector */}
          <div className="flex flex-wrap bg-white/10 p-0.5 rounded-lg">
            {timeframes.map(tf => (
              <button
                key={tf}
                onClick={() => onTimeframeChange(tf)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all ${
                  timeframe === tf
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chart */}
      <div ref={chartRef} className="h-72 w-full" />
    </div>
  );
};

export default PriceChart;
