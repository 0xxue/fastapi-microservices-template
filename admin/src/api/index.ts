// API 基础路径
const SMART_MONEY_API = '/api/smart-money';
const MONITOR_API = '/api/monitor';
const ANALYZE_API = '/api/analyze';

// Types
export interface Trader {
  address: string;
  name: string;
  rank: number;
  volume: number;
  pnl: number;
  roi: number;
  win_rate: number;
  total_trades: number;
  last_trade_date: string;
  discovered_at: string;
  discovered_from: string;
  scan_mode: string;
  profile_image?: string;
  x_username?: string;
  verified?: boolean;
  notes?: string;
  tags?: string[];  // 自动标签
  primary_category?: string;  // 主要交易类型
  // Computed/mapped fields for display
  total_volume: number;
  total_pnl: number;
  scan_source: string;
}

export interface TraderListResponse {
  traders: Trader[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface ScanProgress {
  status: string;
  scan_mode: string;
  current_market: string;
  current_trader: string;
  current_event: string;
  leaderboard_checked: number;
  leaderboard_total: number;
  markets_scanned: number;
  markets_total: number;
  events_scanned: number;
  events_total: number;
  traders_checked: number;
  traders_found: number;
  new_traders_found: number;
  last_update: string;
  is_scanning: boolean;
}

export interface ScanStats {
  total_traders: number;
  total_markets_scanned: number;
  avg_win_rate: number;
  avg_roi: number;
  total_volume: number;
  total_pnl: number;
  by_scan_mode: {
    leaderboard: number;
    event_trades: number;
    market_holders: number;
  };
}

export interface ScanConfig {
  min_win_rate: number;
  min_settled_trades: number;
  min_pnl: number;
  min_roi: number;
  min_volume: number;
  active_days: number;
  concurrent_limit: number;
  batch_size: number;
  market_concurrent_limit: number;
  market_batch_size: number;
}

export interface Position {
  condition_id: string;
  asset: string;
  title: string;
  outcome: string;
  size: number;
  avg_price: number;
  current_price: number;
  initial_value: number;
  current_value: number;
  pnl: number;
  pnl_percent: number;
  is_active: boolean;
  slug: string;
  event_slug: string;
}

export interface PositionsResponse {
  positions: Position[];
  total: number;
  error?: string;
}

export interface UpdateCleanStatus {
  is_running: boolean;
  total: number;
  updated: number;
  removed: number;
  errors: number;
  kept: number;
  last_update: string;
}

// Monitor Types
export interface MonitorStatus {
  is_monitoring: boolean;
  watched_count: number;
  signals_count: number;
  last_check: string | null;
}

export interface WatchedTrader {
  address: string;
  name: string;
  tags: string[];
  notes: string;
  added_at: string;
  win_rate: number;
  roi: number;
  total_trades: number;
  pnl: number;
  volume: number;
  signals_generated: number;
  last_signal_time: string;
}

export interface TradingSignal {
  id: string;
  signal_type: string;
  timestamp: string;
  trader_address: string;
  trader_name: string;
  market_title: string;
  condition_id: string;
  outcome: string;
  size: number;
  size_change: number;
  avg_price: number;
  current_price: number;
  position_value: number;
  pnl: number;
  pnl_percent: number;
  confidence: number;
  alpha: number;
  risk_level: string;
  strength: number;
  trader_win_rate: number;
  trader_roi: number;
  trader_total_trades: number;
  market_url: string;
  is_read: boolean;
}

// API Functions
export const smartMoneyApi = {
  // Get traders list with pagination and filters
  async getTraders(params: {
    page?: number;
    page_size?: number;
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
    search?: string;
    min_win_rate?: number;
    max_win_rate?: number;
    min_volume?: number;
    min_pnl?: number;
    min_trades?: number;
    scan_source?: string;
  }): Promise<TraderListResponse> {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '') {
        searchParams.append(key, String(value));
      }
    });
    const response = await fetch(`${SMART_MONEY_API}/traders?${searchParams}`);
    if (!response.ok) throw new Error('Failed to fetch traders');
    const data = await response.json();
    // Map backend fields to frontend expected fields
    data.traders = data.traders.map((t: Trader) => ({
      ...t,
      total_volume: t.volume,
      total_pnl: t.pnl,
      scan_source: t.scan_mode,
    }));
    return data;
  },

  // Get single trader details
  async getTrader(address: string): Promise<Trader> {
    const response = await fetch(`${SMART_MONEY_API}/traders/${address}`);
    if (!response.ok) throw new Error('Failed to fetch trader');
    return response.json();
  },

  // Update trader (tags, notes)
  async updateTrader(address: string, data: { tags?: string[]; notes?: string }): Promise<Trader> {
    const response = await fetch(`${SMART_MONEY_API}/traders/${address}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to update trader');
    return response.json();
  },

  // Delete trader
  async deleteTrader(address: string): Promise<void> {
    const response = await fetch(`${SMART_MONEY_API}/traders/${address}`, {
      method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete trader');
  },

  // Add trader by username or address (手动添加聪明钱)
  async addTrader(username: string): Promise<{
    status: string;
    message: string;
    address?: string;
    trader?: {
      address: string;
      name: string;
      win_rate: number;
      roi: number;
      pnl: number;
      volume: number;
      total_trades: number;
    };
  }> {
    const response = await fetch(`${SMART_MONEY_API}/traders/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username }),
    });
    if (!response.ok) throw new Error('Failed to add trader');
    return response.json();
  },

  // Start refresh tags task (background)
  async refreshTags(): Promise<{
    status: string;
    message: string;
    total?: number;
    current?: number;
  }> {
    const response = await fetch(`${SMART_MONEY_API}/traders/refresh-tags`, {
      method: 'POST',
    });
    if (!response.ok) throw new Error('Failed to start refresh tags');
    return response.json();
  },

  // Get refresh tags task status
  async getRefreshTagsStatus(): Promise<{
    running: boolean;
    current: number;
    total: number;
    current_address: string;
    updated_count: number;
    failed_count: number;
    completed: boolean;
    message: string;
    progress: number;
  }> {
    const response = await fetch(`${SMART_MONEY_API}/traders/refresh-tags/status`);
    if (!response.ok) throw new Error('Failed to get refresh status');
    return response.json();
  },

  // Export traders to CSV
  async exportTraders(params?: {
    min_win_rate?: number;
    scan_source?: string;
  }): Promise<Blob> {
    const searchParams = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          searchParams.append(key, String(value));
        }
      });
    }
    const response = await fetch(`${SMART_MONEY_API}/traders/export?${searchParams}`);
    if (!response.ok) throw new Error('Failed to export traders');
    return response.blob();
  },

  // Get scan progress
  async getProgress(): Promise<ScanProgress> {
    const response = await fetch(`${SMART_MONEY_API}/progress`);
    if (!response.ok) throw new Error('Failed to fetch progress');
    return response.json();
  },

  // Get scan stats
  async getStats(): Promise<ScanStats> {
    const response = await fetch(`${SMART_MONEY_API}/stats`);
    if (!response.ok) throw new Error('Failed to fetch stats');
    return response.json();
  },

  // Start scan - 支持自定义筛选条件
  async startScan(mode?: string, minWinRate?: number, activeDays?: number, minPnl?: number, minTrades?: number, minRoi?: number): Promise<{ message: string; min_win_rate?: number; active_days?: number; min_pnl?: number; min_trades?: number; min_roi?: number }> {
    const params = new URLSearchParams();
    if (mode) params.append('scan_mode', mode);
    if (minWinRate !== undefined) params.append('min_win_rate', String(minWinRate));
    if (activeDays !== undefined) params.append('active_days', String(activeDays));
    if (minPnl !== undefined) params.append('min_pnl', String(minPnl));
    if (minTrades !== undefined) params.append('min_settled_trades', String(minTrades));
    if (minRoi !== undefined) params.append('min_roi', String(minRoi));
    params.append('max_events', '0'); // 0 表示扫描全部

    const response = await fetch(`${SMART_MONEY_API}/scan/start?${params}`, {
      method: 'POST',
    });
    if (!response.ok) throw new Error('Failed to start scan');
    return response.json();
  },

  // Stop scan
  async stopScan(): Promise<{ message: string }> {
    const response = await fetch(`${SMART_MONEY_API}/scan/stop`, {
      method: 'POST',
    });
    if (!response.ok) throw new Error('Failed to stop scan');
    return response.json();
  },

  // Get scan config
  async getConfig(): Promise<ScanConfig> {
    const response = await fetch(`${SMART_MONEY_API}/config`);
    if (!response.ok) throw new Error('Failed to fetch config');
    return response.json();
  },

  // Update scan config
  async updateConfig(config: Partial<ScanConfig>): Promise<ScanConfig> {
    const response = await fetch(`${SMART_MONEY_API}/config`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    if (!response.ok) throw new Error('Failed to update config');
    return response.json();
  },

  // Get trader positions
  async getPositions(address: string, activeOnly: boolean = true): Promise<PositionsResponse> {
    const params = new URLSearchParams();
    params.append('active_only', String(activeOnly));
    const response = await fetch(`${SMART_MONEY_API}/traders/${address}/positions?${params}`);
    if (!response.ok) throw new Error('Failed to fetch positions');
    return response.json();
  },

  // Get update-clean status (淘汰更新状态)
  async getUpdateCleanStatus(): Promise<UpdateCleanStatus> {
    const response = await fetch(`${SMART_MONEY_API}/update-clean/status`);
    if (!response.ok) throw new Error('Failed to fetch update-clean status');
    return response.json();
  },

  // Start update-clean (淘汰更新)
  async startUpdateClean(
    minWinRate?: number,
    activeDays?: number,
    minPnl?: number,
    minSettledTrades?: number,
    minRoi?: number
  ): Promise<{ status: string; message: string }> {
    const params = new URLSearchParams();
    if (minWinRate !== undefined) params.append('min_win_rate', String(minWinRate));
    if (activeDays !== undefined) params.append('active_days', String(activeDays));
    if (minPnl !== undefined) params.append('min_pnl', String(minPnl));
    if (minSettledTrades !== undefined) params.append('min_settled_trades', String(minSettledTrades));
    if (minRoi !== undefined) params.append('min_roi', String(minRoi));
    const response = await fetch(`${SMART_MONEY_API}/update-clean/start?${params}`, {
      method: 'POST',
    });
    if (!response.ok) throw new Error('Failed to start update-clean');
    return response.json();
  },

  // Stop update-clean (停止淘汰更新)
  async stopUpdateClean(): Promise<{ status: string; message: string }> {
    const response = await fetch(`${SMART_MONEY_API}/update-clean/stop`, {
      method: 'POST',
    });
    if (!response.ok) throw new Error('Failed to stop update-clean');
    return response.json();
  },
};

// Monitor API Functions
export const monitorApi = {
  // Get monitor status
  async getStatus(): Promise<MonitorStatus> {
    const response = await fetch(`${MONITOR_API}/status`);
    if (!response.ok) throw new Error('Failed to fetch monitor status');
    return response.json();
  },

  // Get watched traders
  async getWatched(): Promise<{ traders: WatchedTrader[] }> {
    const response = await fetch(`${MONITOR_API}/watched`);
    if (!response.ok) throw new Error('Failed to fetch watched traders');
    return response.json();
  },

  // Add trader to watch list
  async addWatched(address: string): Promise<{ success: boolean; message: string }> {
    const response = await fetch(`${MONITOR_API}/watched`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address }),
    });
    if (!response.ok) throw new Error('Failed to add trader');
    return response.json();
  },

  // Batch add traders to watch list
  async batchAddWatched(addresses: string[]): Promise<{ success: boolean; added: number; message: string }> {
    const response = await fetch(`${MONITOR_API}/watched/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(addresses),
    });
    if (!response.ok) throw new Error('Failed to batch add traders');
    return response.json();
  },

  // Update watched trader tags/notes
  async updateWatched(address: string, data: { tags?: string[]; notes?: string }): Promise<{ status: string; message: string }> {
    const response = await fetch(`${MONITOR_API}/watched/${address}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to update trader');
    return response.json();
  },

  // Remove trader from watch list
  async removeWatched(address: string): Promise<{ success: boolean; message: string }> {
    const response = await fetch(`${MONITOR_API}/watched/${address}`, {
      method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to remove trader');
    return response.json();
  },

  // Start monitoring
  async start(): Promise<{ success: boolean; message: string }> {
    const response = await fetch(`${MONITOR_API}/start`, {
      method: 'POST',
    });
    if (!response.ok) throw new Error('Failed to start monitoring');
    return response.json();
  },

  // Stop monitoring
  async stop(): Promise<{ success: boolean; message: string }> {
    const response = await fetch(`${MONITOR_API}/stop`, {
      method: 'POST',
    });
    if (!response.ok) throw new Error('Failed to stop monitoring');
    return response.json();
  },

  // Get signals
  async getSignals(limit: number = 50): Promise<{ signals: TradingSignal[] }> {
    const response = await fetch(`${MONITOR_API}/signals?limit=${limit}`);
    if (!response.ok) throw new Error('Failed to fetch signals');
    return response.json();
  },

  // Clear signals
  async clearSignals(): Promise<{ success: boolean; message: string }> {
    const response = await fetch(`${MONITOR_API}/signals`, {
      method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to clear signals');
    return response.json();
  },

  // Get SSE URL for real-time signals
  getSSEUrl(): string {
    return `${MONITOR_API}/sse`;
  },
};

// ==================== Wallet Analyzer API ====================

export interface WalletAnalysisResult {
  address: string;
  analyzed_at: string;
  total_trades: number;
  total_pnl: number;
  win_count: number;
  loss_count: number;
  win_rate: number;
  avg_profit_per_win: number;
  avg_loss_per_loss: number;
  avg_pnl_per_trade: number;
  top5_profit_pct: number;
  top10_profit_pct: number;
  top5_loss_pct: number;
  top10_loss_pct: number;
  category_distribution: Record<string, number>;
  primary_category: string;
  total_profit: number;
  total_loss: number;
  is_imported: boolean;
  notes: string;
  auto_tags?: string[];  // 自动生成的标签
}

export interface WalletAnalyzeBatchResponse {
  status: string;
  results: WalletAnalysisResult[];
  errors: { address: string; error: string }[];
  total_analyzed: number;
  total_errors: number;
}

export interface WalletSavedListResponse {
  wallets: WalletAnalysisResult[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export const walletAnalyzerApi = {
  // Batch analyze wallets
  async analyzeBatch(addresses: string[]): Promise<WalletAnalyzeBatchResponse> {
    const response = await fetch(`${ANALYZE_API}/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ addresses }),
    });
    if (!response.ok) throw new Error('Failed to analyze wallets');
    return response.json();
  },

  // Save analysis result
  async save(result: WalletAnalysisResult): Promise<{ status: string; message: string }> {
    const response = await fetch(`${ANALYZE_API}/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result),
    });
    if (!response.ok) throw new Error('Failed to save result');
    return response.json();
  },

  // Batch save results
  async saveBatch(results: WalletAnalysisResult[]): Promise<{ status: string; message: string; saved: number }> {
    const response = await fetch(`${ANALYZE_API}/save-batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(results),
    });
    if (!response.ok) throw new Error('Failed to save results');
    return response.json();
  },

  // Get saved analysis
  async getSaved(page: number = 1, pageSize: number = 20): Promise<WalletSavedListResponse> {
    const response = await fetch(`${ANALYZE_API}/saved?page=${page}&page_size=${pageSize}`);
    if (!response.ok) throw new Error('Failed to fetch saved analysis');
    return response.json();
  },

  // Delete saved analysis
  async delete(address: string): Promise<{ status: string; message: string }> {
    const response = await fetch(`${ANALYZE_API}/saved/${address}`, {
      method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete analysis');
    return response.json();
  },

  // Import to smart money
  async importToSmartMoney(address: string): Promise<{ status: string; message: string; trader?: unknown }> {
    const response = await fetch(`${ANALYZE_API}/import/${address}`, {
      method: 'POST',
    });
    if (!response.ok) throw new Error('Failed to import to smart money');
    return response.json();
  },
};
