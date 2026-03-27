import { useEffect, useRef, useMemo } from 'react';
import * as echarts from 'echarts';
import { useLanguage } from '../i18n';

interface Trade {
  id: string;
  type: 'buy' | 'sell';
  outcome: string;
  price: number;
  amount: number;
  timestamp: number;
  whale?: boolean;
}

interface VolumeFlowChartProps {
  trades: Trade[];
  className?: string;
}

export default function VolumeFlowChart({ trades, className = '' }: VolumeFlowChartProps) {
  const { t } = useLanguage();
  const vf = t.marketDetail.volumeFlow;
  const mainChartRef = useRef<HTMLDivElement>(null);
  const donutChartRef = useRef<HTMLDivElement>(null);
  const miniChartRef = useRef<HTMLDivElement>(null);

  const mainChartInstance = useRef<echarts.ECharts | null>(null);
  const donutChartInstance = useRef<echarts.ECharts | null>(null);
  const miniChartInstance = useRef<echarts.ECharts | null>(null);

  // 计算统计数据
  const stats = useMemo(() => {
    const buyTrades = trades.filter(t => t.type === 'buy');
    const sellTrades = trades.filter(t => t.type === 'sell');
    const buyVolume = buyTrades.reduce((sum, t) => sum + (t.amount || 0), 0);
    const sellVolume = sellTrades.reduce((sum, t) => sum + (t.amount || 0), 0);
    const totalVolume = buyVolume + sellVolume;
    const netFlow = buyVolume - sellVolume;
    const buyPercent = totalVolume > 0 ? (buyVolume / totalVolume) * 100 : 50;
    const whaleTrades = trades.filter(t => t.whale || (t.amount && t.amount > 100));

    return {
      totalTrades: trades.length,
      buyCount: buyTrades.length,
      sellCount: sellTrades.length,
      buyVolume,
      sellVolume,
      totalVolume,
      netFlow,
      buyPercent,
      sellPercent: 100 - buyPercent,
      whaleCount: whaleTrades.length,
      avgTradeSize: trades.length > 0 ? totalVolume / trades.length : 0,
    };
  }, [trades]);

  // 准备图表数据
  const chartData = useMemo(() => {
    if (trades.length === 0) return { xData: [], volumeData: [], priceData: [] };

    const sorted = [...trades].sort((a, b) => a.timestamp - b.timestamp);
    const intervals = 12;
    const buckets: { buy: number; sell: number; time: string; price: number }[] = [];
    const bucketSize = Math.max(1, Math.ceil(sorted.length / intervals));

    for (let i = 0; i < intervals; i++) {
      const start = i * bucketSize;
      const end = Math.min(start + bucketSize, sorted.length);
      const bucketTrades = sorted.slice(start, end);

      if (bucketTrades.length === 0) continue;

      const buy = bucketTrades.filter(t => t.type === 'buy').reduce((s, t) => s + (t.amount || 0), 0);
      const sell = bucketTrades.filter(t => t.type === 'sell').reduce((s, t) => s + (t.amount || 0), 0);
      const avgPrice = bucketTrades.reduce((s, t) => s + (t.price || 0), 0) / bucketTrades.length;

      const firstTime = new Date(bucketTrades[0].timestamp);
      const timeStr = firstTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

      buckets.push({ buy, sell, time: timeStr, price: avgPrice });
    }

    return {
      xData: buckets.map(b => b.time),
      volumeData: buckets.map(b => ({ buy: b.buy, sell: b.sell })),
      priceData: buckets.map(b => b.price),
    };
  }, [trades]);

  // 主图表 - 白色风格
  useEffect(() => {
    if (!mainChartRef.current || chartData.xData.length === 0) return;

    if (!mainChartInstance.current) {
      mainChartInstance.current = echarts.init(mainChartRef.current);
    }

    const option: echarts.EChartsOption = {
      backgroundColor: 'transparent',
      animation: true,
      animationDuration: 800,
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        borderColor: '#e2e8f0',
        borderWidth: 1,
        padding: 12,
        textStyle: { color: '#334155', fontSize: 12 },
        axisPointer: {
          type: 'line',
          lineStyle: { color: '#cbd5e1', type: 'dashed' }
        },
        formatter: (params: unknown) => {
          const arr = params as { axisValue: string; data: number; seriesName: string }[];
          const time = arr[0]?.axisValue || '';
          let html = `<div style="font-size:10px;color:#64748b;margin-bottom:4px">${time}</div>`;
          arr.forEach(item => {
            if (item.seriesName === 'buy') {
              html += `<div style="display:flex;justify-content:space-between;gap:16px;font-size:12px"><span style="color:#10b981">${vf.buy}</span><span style="font-family:monospace">$${item.data.toLocaleString()}</span></div>`;
            } else if (item.seriesName === 'sell') {
              html += `<div style="display:flex;justify-content:space-between;gap:16px;font-size:12px"><span style="color:#f43f5e">${vf.sell}</span><span style="font-family:monospace">$${item.data.toLocaleString()}</span></div>`;
            }
          });
          return html;
        }
      },
      grid: {
        left: '3%',
        right: '4%',
        top: '8%',
        bottom: '12%',
        containLabel: true
      },
      xAxis: {
        type: 'category',
        data: chartData.xData,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: '#94a3b8', fontSize: 10, margin: 12 },
      },
      yAxis: {
        type: 'value',
        splitLine: {
          show: true,
          lineStyle: { color: '#f1f5f9', type: 'dashed' }
        },
        axisLabel: {
          color: '#94a3b8',
          fontSize: 10,
          formatter: (val: number) => val >= 1000 ? `$${(val / 1000).toFixed(0)}K` : `$${val}`
        }
      },
      series: [
        {
          name: 'buy',
          type: 'bar',
          stack: 'volume',
          barWidth: '55%',
          itemStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: '#34d399' },
              { offset: 1, color: '#10b981' }
            ]),
            borderRadius: [4, 4, 0, 0]
          },
          data: chartData.volumeData.map(d => d.buy)
        },
        {
          name: 'sell',
          type: 'bar',
          stack: 'volume',
          barWidth: '55%',
          itemStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: '#fb7185' },
              { offset: 1, color: '#f43f5e' }
            ]),
            borderRadius: [4, 4, 0, 0]
          },
          data: chartData.volumeData.map(d => d.sell)
        }
      ]
    };

    mainChartInstance.current.setOption(option);
  }, [chartData, vf]);

  // 环形图 - 白色风格
  useEffect(() => {
    if (!donutChartRef.current || trades.length === 0) return;

    if (!donutChartInstance.current) {
      donutChartInstance.current = echarts.init(donutChartRef.current);
    }

    const option: echarts.EChartsOption = {
      backgroundColor: 'transparent',
      animation: true,
      animationDuration: 1000,
      series: [
        {
          type: 'pie',
          radius: ['60%', '80%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: false,
          itemStyle: {
            borderRadius: 4,
            borderColor: '#fff',
            borderWidth: 2
          },
          label: { show: false },
          data: [
            { value: stats.buyPercent, name: 'Buy', itemStyle: { color: '#10b981' } },
            { value: stats.sellPercent, name: 'Sell', itemStyle: { color: '#f43f5e' } },
          ]
        }
      ],
      graphic: {
        elements: [
          {
            type: 'text',
            left: 'center',
            top: '40%',
            style: {
              text: `${stats.buyPercent.toFixed(0)}%`,
              fill: '#1e293b',
              fontSize: 18,
              fontWeight: 700,
            }
          },
          {
            type: 'text',
            left: 'center',
            top: '55%',
            style: {
              text: vf.buyPercent,
              fill: '#94a3b8',
              fontSize: 10,
            }
          }
        ]
      }
    };

    donutChartInstance.current.setOption(option);
  }, [stats, trades.length, vf]);

  // 迷你趋势图
  useEffect(() => {
    if (!miniChartRef.current || chartData.priceData.length === 0) return;

    if (!miniChartInstance.current) {
      miniChartInstance.current = echarts.init(miniChartRef.current);
    }

    const option: echarts.EChartsOption = {
      backgroundColor: 'transparent',
      grid: { left: 0, right: 0, top: 5, bottom: 5 },
      xAxis: { show: false, data: chartData.xData },
      yAxis: { show: false, min: 'dataMin' },
      series: [{
        type: 'line',
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 2, color: '#10b981' },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(16, 185, 129, 0.2)' },
            { offset: 1, color: 'rgba(16, 185, 129, 0)' }
          ])
        },
        data: chartData.priceData
      }]
    };

    miniChartInstance.current.setOption(option);
  }, [chartData]);

  // 响应式
  useEffect(() => {
    const handleResize = () => {
      mainChartInstance.current?.resize();
      donutChartInstance.current?.resize();
      miniChartInstance.current?.resize();
    };

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      mainChartInstance.current?.dispose();
      donutChartInstance.current?.dispose();
      miniChartInstance.current?.dispose();
    };
  }, []);

  const formatAmount = (val: number) => {
    if (val >= 1000000) return `$${(val / 1000000).toFixed(2)}M`;
    if (val >= 1000) return `$${(val / 1000).toFixed(1)}K`;
    return `$${val.toFixed(0)}`;
  };

  if (trades.length === 0) {
    return (
      <div className={`glass card-shadow rounded-2xl p-6 text-center ${className}`}>
        <div className="text-gray-500">{vf.noTradeData}</div>
      </div>
    );
  }

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Bento Grid - 白色风格 */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">

        {/* 左侧统计卡片 */}
        <div className="md:col-span-1 flex flex-col gap-3">
          {/* 总成交额卡片 */}
          <div className="glass card-shadow rounded-2xl p-4 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-start mb-3">
                <div className="p-2 rounded-lg bg-blue-500/20">
                  <svg className="w-5 h-5 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
                <span className={`text-xs font-medium px-2 py-1 rounded-full ${stats.netFlow >= 0 ? 'bg-emerald-500/20 text-emerald-600' : 'bg-rose-500/20 text-rose-600'}`}>
                  {stats.netFlow >= 0 ? '+' : ''}{((stats.netFlow / Math.max(stats.totalVolume, 1)) * 100).toFixed(1)}%
                </span>
              </div>
              <p className="text-gray-400 text-xs font-medium">{vf.totalVolume}</p>
              <h2 className="text-2xl font-bold text-white mt-1">{formatAmount(stats.totalVolume)}</h2>
            </div>
            <div ref={miniChartRef} className="h-10 w-full mt-2"></div>
          </div>

          {/* 净流入卡片 */}
          <div className="glass card-shadow rounded-2xl p-4 flex-1">
            <div className="flex justify-between items-center mb-3">
              <span className="text-gray-400 text-sm font-medium">{vf.buySellPressure}</span>
              <div className="flex items-center gap-1.5 text-xs text-gray-500">
                <span className="w-2 h-2 rounded-full bg-emerald-500/200 animate-pulse"></span>
                {vf.live}
              </div>
            </div>

            {/* 买卖压力条 */}
            <div className="relative h-3 bg-white/10 rounded-full overflow-hidden flex">
              <div
                className="h-full transition-all duration-700 rounded-l-full"
                style={{
                  width: `${stats.buyPercent}%`,
                  background: 'linear-gradient(90deg, #10b981, #34d399)'
                }}
              ></div>
              <div
                className="h-full flex-1 rounded-r-full"
                style={{ background: 'linear-gradient(90deg, #f43f5e, #fb7185)' }}
              ></div>
            </div>

            <div className="flex justify-between mt-2 text-xs">
              <div className="text-emerald-600">
                <span className="block text-gray-500 text-[10px] mb-0.5">{vf.buy}</span>
                <span className="font-semibold">{stats.buyPercent.toFixed(1)}%</span>
              </div>
              <div className="text-right text-rose-600">
                <span className="block text-gray-500 text-[10px] mb-0.5">{vf.sell}</span>
                <span className="font-semibold">{stats.sellPercent.toFixed(1)}%</span>
              </div>
            </div>
          </div>
        </div>

        {/* 主图表 */}
        <div className="md:col-span-3 glass card-shadow rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-white/10 flex justify-between items-center">
            <div>
              <h3 className="text-white font-semibold flex items-center gap-2">
                {vf.volumeTrend}
                <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-gray-400">
                  {stats.totalTrades} {vf.trades}
                </span>
              </h3>
            </div>
            <div className="flex items-center gap-4 text-xs text-gray-400">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/200"></span>
                {vf.buy}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500/200"></span>
                {vf.sell}
              </div>
            </div>
          </div>
          <div ref={mainChartRef} className="w-full h-56"></div>
        </div>
      </div>

      {/* 底部统计行 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {/* 环形图 */}
        <div className="glass card-shadow rounded-2xl p-3">
          <div className="text-xs font-medium text-gray-400 mb-1">{vf.buySellRatio}</div>
          <div ref={donutChartRef} className="h-24 w-full"></div>
        </div>

        {/* 买入金额 */}
        <div className="glass card-shadow rounded-2xl p-4 flex flex-col justify-center">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center">
              <svg className="w-4 h-4 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
              </svg>
            </div>
            <span className="text-xs text-gray-400">{vf.buyAmount}</span>
          </div>
          <div className="text-xl font-bold text-emerald-600">{formatAmount(stats.buyVolume)}</div>
          <div className="text-xs text-gray-500 mt-1">{stats.buyCount} {vf.tradesCount}</div>
        </div>

        {/* 卖出金额 */}
        <div className="glass card-shadow rounded-2xl p-4 flex flex-col justify-center">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-lg bg-rose-500/20 flex items-center justify-center">
              <svg className="w-4 h-4 text-rose-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
              </svg>
            </div>
            <span className="text-xs text-gray-400">{vf.sellAmount}</span>
          </div>
          <div className="text-xl font-bold text-rose-600">{formatAmount(stats.sellVolume)}</div>
          <div className="text-xs text-gray-500 mt-1">{stats.sellCount} {vf.tradesCount}</div>
        </div>

        {/* 大单统计 */}
        <div className="glass card-shadow rounded-2xl p-4 flex flex-col justify-center">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center">
              <svg className="w-4 h-4 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <span className="text-xs text-gray-400">{vf.whaleTrades}</span>
          </div>
          <div className="text-xl font-bold text-amber-600">{stats.whaleCount}</div>
          <div className="text-xs text-gray-500 mt-1">{vf.avgPrice}: {formatAmount(stats.avgTradeSize)}</div>
        </div>
      </div>
    </div>
  );
}
