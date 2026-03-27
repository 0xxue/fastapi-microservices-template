import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from '../i18n';
import { Copy, Check, ExternalLink, Users, Wallet, TrendingUp, Settings, LogOut, Plus, X, ChevronDown, ChevronUp, AlertTriangle, Loader2 } from 'lucide-react';
import {
  simTradeApi,
  getPlatform AUrl,
  type SimTradeUser,
  type SimTradeFollow,
  type SimTradePosition,
  type SimTradeStats,
  type SimTradeRecommendedTrader,
  type SimTradeLeaderboardItem,
  type SimTradeHistoryItem,
} from '../api';
import SimTradeLoginModal from '../components/SimTradeLoginModal';

// 时间格式化工具函数
const formatTime = (timestamp: string | number): string => {
  if (!timestamp || timestamp === '') {
    return '-';
  }

  let date: Date;

  // 处理不同的时间格式
  if (typeof timestamp === 'string') {
    // 如果是 ISO 8601 格式（包含 'T' 或 '-'）
    if (timestamp.includes('T') || timestamp.includes('-')) {
      date = new Date(timestamp);
    } else {
      // 如果是字符串格式的 Unix 时间戳
      const ts = parseInt(timestamp);
      if (isNaN(ts)) {
        return '-';
      }
      date = new Date(ts * 1000);
    }
  } else {
    // 数字格式的 Unix 时间戳
    date = new Date(timestamp * 1000);
  }

  // 检查日期是否有效
  if (isNaN(date.getTime())) {
    return '-';
  }

  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
};

// 可复制地址组件
const CopyableAddress: React.FC<{
  address: string;
  short?: boolean;
  className?: string;
}> = ({ address, short = true, className = '' }) => {
  const [copied, setCopied] = useState(false);

  const displayAddress = short
    ? `${address.slice(0, 6)}...${address.slice(-4)}`
    : `${address.slice(0, 10)}...${address.slice(-6)}`;

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Copy failed:', err);
    }
  };

  return (
    <span
      className={`inline-flex items-center gap-1 font-mono cursor-pointer hover:text-indigo-400 transition group ${className}`}
      onClick={handleCopy}
      title={address}
    >
      {displayAddress}
      {copied ? (
        <Check className="w-3 h-3 text-emerald-400" />
      ) : (
        <Copy className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
      )}
    </span>
  );
};

// 添加跟单弹窗
const AddFollowModal: React.FC<{
  onClose: () => void;
  onSuccess: () => void;
  recommendedTraders: SimTradeRecommendedTrader[];
}> = ({ onClose, onSuccess, recommendedTraders }) => {
  const { t } = useTranslation();
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleAddFollow = async (traderAddress: string) => {
    setLoading(true);
    setError('');
    try {
      await simTradeApi.addFollow(traderAddress);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || t.airFollow.errorAddFailed);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-[#0A0A0F] rounded-2xl p-6 max-w-md w-full mx-4 shadow-2xl border border-white/10">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-bold text-white">{t.airFollow.addFollow}</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm text-gray-400 mb-2">{t.airFollow.smartMoneyAddress}</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="0x..."
              className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder-gray-500 focus:border-indigo-500 focus:outline-none font-mono text-sm transition"
            />
          </div>

          {error && <p className="text-red-400 text-sm">{error}</p>}

          <button
            onClick={() => handleAddFollow(address)}
            disabled={loading || !address}
            className="w-full py-3 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-xl font-medium hover:from-indigo-600 hover:to-purple-700 transition disabled:opacity-50 shadow-lg shadow-indigo-500/30"
          >
            {loading ? t.airFollow.adding : t.airFollow.addFollow}
          </button>

          <div className="border-t border-white/10 pt-4">
            <p className="text-sm text-gray-500 mb-3">{t.airFollow.orSelectRecommended}</p>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {recommendedTraders.map((trader) => (
                <button
                  key={trader.address}
                  onClick={() => handleAddFollow(trader.address)}
                  disabled={loading}
                  className="w-full p-3 text-left rounded-xl bg-white/5 border border-white/10 hover:border-indigo-500/50 hover:bg-white/[0.07] transition"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-medium text-white">{trader.name}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{trader.description}</p>
                    </div>
                    <span className="text-sm text-emerald-400 font-medium">
                      {(trader.win_rate * 100).toFixed(0)}%
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    <CopyableAddress address={trader.address} short={false} />
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// 持仓卡片组件
const PositionCard: React.FC<{
  position: SimTradePosition;
  isNew?: boolean;
}> = ({ position, isNew }) => {
  const { t } = useTranslation();
  const pnlPercent = position.entry_price > 0
    ? ((position.current_price - position.entry_price) / position.entry_price * 100)
    : 0;
  const isProfit = pnlPercent >= 0;

  return (
    <div
      className={`rounded-xl p-5 border transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${
        isNew
          ? 'bg-indigo-500/10 border-indigo-500/30 shadow-lg shadow-indigo-500/10'
          : 'bg-white/5 border-white/10 hover:bg-white/[0.07]'
      }`}
    >
      <div className="flex justify-between items-start mb-3">
        <span className={`text-xs font-medium ${isNew ? 'text-indigo-400' : 'text-gray-500'}`}>
          {isNew ? t.airFollow.justOpened : t.airFollow.following}
        </span>
        <span className="bg-white/10 px-2 py-1 rounded-lg text-xs text-gray-400">
          <CopyableAddress address={position.trader_address} short={true} />
        </span>
      </div>

      <div className="mb-3">
        <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium mr-2 ${
          position.outcome === 'Yes' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'
        }`}>
          {position.outcome}
        </span>
      </div>

      {position.market_url ? (
        <a
          href={position.market_url.includes('platform_a.com') ? getPlatform AUrl(position.market_url) : position.market_url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-semibold text-white line-clamp-2 h-10 mb-4 hover:text-indigo-400 transition-colors cursor-pointer flex items-start gap-1 group"
        >
          <span className="line-clamp-2">{position.market_title}</span>
          <ExternalLink className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity text-indigo-400" />
        </a>
      ) : (
        <h4 className="text-sm font-semibold text-white line-clamp-2 h-10 mb-4">
          {position.market_title}
        </h4>
      )}

      <hr className="border-white/10 mb-4" />

      <div className="flex justify-between items-end">
        <div>
          <p className="text-xs text-gray-500">{t.airFollow.entryPrice}</p>
          <p className="text-base font-medium text-white">{(position.entry_price * 100).toFixed(1)}¢</p>
        </div>
        <div className={`px-3 py-1.5 rounded-lg font-bold text-sm ${
          isProfit ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'
        }`}>
          {isProfit ? '+' : ''}{pnlPercent.toFixed(1)}%
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-white/10 flex justify-between text-xs text-gray-500">
        <span>{t.airFollow.followedBy}: {position.user_nickname}</span>
        <span>{t.airFollow.amount}: ${position.amount.toFixed(0)}</span>
        <span>{formatTime(position.entry_time)}</span>
      </div>
    </div>
  );
};

// 跟单卡片组件（带标签编辑）
const FollowCard: React.FC<{
  follow: SimTradeFollow;
  traderCount: number;
  myCount: number;
  onRemove: () => void;
  onLabelUpdate: () => void;
}> = ({ follow, traderCount, myCount, onRemove, onLabelUpdate }) => {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(follow.label || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSaveLabel = async () => {
    setSaving(true);
    setError('');
    try {
      await simTradeApi.updateFollowLabel(follow.id, label);
      setEditing(false);
      onLabelUpdate();
    } catch (err: any) {
      console.error('Save label failed:', err);
      setError(err.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white/5 rounded-xl p-5 border border-white/10 min-w-[280px] hover:bg-white/[0.07] transition">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-lg font-bold shadow-lg shadow-indigo-500/30">
            {follow.trader_address.slice(2, 4).toUpperCase()}
          </div>
          <div>
            {editing ? (
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder={t.airFollow.enterLabel}
                    className="px-2 py-1 text-sm bg-white/5 border border-white/20 rounded-lg w-24 text-white focus:outline-none focus:border-indigo-400"
                    maxLength={20}
                    autoFocus
                  />
                  <button
                    onClick={handleSaveLabel}
                    disabled={saving}
                    className="text-indigo-400 text-sm font-medium"
                  >
                    {saving ? '...' : t.airFollow.save}
                  </button>
                  <button
                    onClick={() => { setEditing(false); setLabel(follow.label || ''); setError(''); }}
                    className="text-gray-500 text-sm"
                  >
                    {t.airFollow.cancel}
                  </button>
                </div>
                {error && <p className="text-red-400 text-xs">{error}</p>}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                {follow.label ? (
                  <span className="text-base font-semibold text-white">{follow.label}</span>
                ) : (
                  <span className="text-sm text-gray-500">{t.airFollow.noLabel}</span>
                )}
                <button
                  onClick={() => setEditing(true)}
                  className="text-gray-500 hover:text-indigo-400 text-xs transition"
                >
                  ✏️
                </button>
              </div>
            )}
            <p className="text-sm text-gray-500 mt-0.5">
              <CopyableAddress address={follow.trader_address} short={false} />
            </p>
          </div>
        </div>
        <button
          onClick={onRemove}
          className="text-red-400 hover:text-red-300 text-sm font-medium transition"
        >
          {t.airFollow.unfollow}
        </button>
      </div>

      <div className="flex items-center gap-4 text-sm">
        <div className="flex items-center gap-2">
          <span className="text-gray-500">{t.airFollow.traderPositions}</span>
          <span className="bg-purple-500/20 text-purple-400 px-2 py-1 rounded-lg font-bold">{traderCount}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-gray-500">{t.airFollow.myFollows}</span>
          <span className="bg-emerald-500/20 text-emerald-400 px-2 py-1 rounded-lg font-bold">{myCount}</span>
        </div>
      </div>

      {/* 活跃状态标识 */}
      {follow.activity_status && follow.activity_status !== 'unknown' && (
        <div className={`mt-3 pt-3 border-t border-white/10 flex items-center gap-2 text-xs ${
          follow.activity_status === 'active' ? 'text-emerald-400' :
          follow.activity_status === 'recent' ? 'text-amber-400' : 'text-red-400'
        }`}>
          <span className={`w-2 h-2 rounded-full ${
            follow.activity_status === 'active' ? 'bg-emerald-500' :
            follow.activity_status === 'recent' ? 'bg-amber-500' : 'bg-red-500'
          }`}></span>
          <span>
            {follow.activity_status === 'active' ? t.airFollow.activeToday :
             follow.activity_status === 'recent' ? `${Math.floor(follow.activity_days_ago || 0)}${t.airFollow.daysAgoActive}` :
             `${Math.floor(follow.activity_days_ago || 0)}${t.airFollow.daysNoTrade}`}
          </span>
          {follow.activity_status === 'inactive' && (
            <span className="ml-auto text-red-400 font-medium">{t.airFollow.inactiveWarning}</span>
          )}
        </div>
      )}
    </div>
  );
};

// 个人面板组件
const PersonalPanel: React.FC<{
  user: SimTradeUser | null;
  follows: SimTradeFollow[];
  onAddFollow: () => void;
  onRemoveFollow: (followId: string) => void;
  onLogout: () => void;
  onDataRefresh: () => void;
}> = ({ user, follows, onAddFollow, onRemoveFollow, onLogout, onDataRefresh }) => {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [tradeMode, setTradeMode] = useState(user?.trade_mode || 'fixed');
  const [tradeAmount, setTradeAmount] = useState(user?.trade_amount || 100);
  const [tradeRatio, setTradeRatio] = useState(user?.trade_ratio || 0.1);
  const [saving, setSaving] = useState(false);
  const [showResetBalance, setShowResetBalance] = useState(false);
  const [newBalance, setNewBalance] = useState(10000);
  const [resetting, setResetting] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      await simTradeApi.updateSettings({
        trade_mode: tradeMode,
        trade_amount: tradeAmount,
        trade_ratio: tradeRatio,
      });
      setShowSettings(false);
      onDataRefresh();
    } catch (err) {
      console.error('Save settings failed:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleResetBalance = () => {
    setShowResetConfirm(true);
  };

  const confirmResetBalance = async () => {
    setResetting(true);
    try {
      await simTradeApi.resetBalance(newBalance);
      setShowResetConfirm(false);
      setShowResetBalance(false);
      onDataRefresh();
    } catch (err) {
      console.error('Reset balance failed:', err);
    } finally {
      setResetting(false);
    }
  };

  if (!user) return null;

  const winRate = user.win_count + user.loss_count > 0
    ? (user.win_count / (user.win_count + user.loss_count) * 100).toFixed(1)
    : '0.0';

  return (
    <div className="fixed bottom-6 right-6 w-96 bg-[#0A0A0F] rounded-2xl shadow-2xl border border-white/10 overflow-hidden z-40">
      {/* 收缩状态只显示头部 */}
      <div
        className="p-4 flex justify-between items-center cursor-pointer hover:bg-white/5 transition"
        onClick={() => setCollapsed(!collapsed)}
      >
        <div className="flex items-center gap-2">
          <Wallet className="w-5 h-5 text-indigo-400" />
          <span className="font-bold text-lg text-white">{t.airFollow.myAccount}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-emerald-400">
            ${user?.current_balance.toLocaleString()}
          </span>
          {collapsed ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
        </div>
      </div>

      {!collapsed && (
      <div className="px-5 pb-5">
        <div className="flex justify-between items-center mb-4">
          <div className="flex gap-2">
            <button
              onClick={(e) => { e.stopPropagation(); setShowSettings(!showSettings); setShowResetBalance(false); }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                showSettings ? 'bg-indigo-500/20 text-indigo-400' : 'bg-white/5 text-gray-400 hover:bg-white/10'
              }`}
            >
              <Settings className="w-4 h-4" />
              {t.airFollow.settings}
            </button>
            <button
              onClick={onLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-gray-500 hover:text-red-400 hover:bg-red-500/10 transition"
            >
              <LogOut className="w-4 h-4" />
              {t.airFollow.logout}
            </button>
          </div>
        </div>

        <div className="mb-4">
          <p className="text-xs text-gray-500">{t.airFollow.nickname}</p>
          <p className="text-lg font-bold text-white">{user.nickname}</p>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="bg-white/5 rounded-xl p-3 border border-white/10">
            <p className="text-xs text-gray-500">{t.airFollow.balance}</p>
            <p className="text-lg font-bold text-white">${user.current_balance.toLocaleString()}</p>
          </div>
          <div className={`rounded-xl p-3 border ${user.total_pnl >= 0 ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-red-500/10 border-red-500/30'}`}>
            <p className="text-xs text-gray-500">{t.airFollow.totalPnl}</p>
            <p className={`text-lg font-bold ${user.total_pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
              {user.total_pnl >= 0 ? '+' : ''}${user.total_pnl.toFixed(2)}
            </p>
          </div>
        </div>

        <div className="flex justify-between text-sm text-gray-500 mb-4">
          <span>{t.airFollow.winRate}: {winRate}%</span>
          <span>{t.airFollow.winLoss}: {user.win_count}/{user.loss_count}</span>
        </div>

        {showSettings && (
          <div className="border-t border-white/10 pt-4 mb-4 space-y-4">
            {/* 跟单模式设置 */}
            <div>
              <p className="text-sm font-medium text-gray-300 mb-2">{t.airFollow.tradeMode}</p>
              <div className="flex gap-2 mb-2">
                <button
                  onClick={() => setTradeMode('fixed')}
                  className={`flex-1 py-2 rounded-lg text-xs font-medium transition ${
                    tradeMode === 'fixed'
                      ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                      : 'bg-white/5 text-gray-400 border border-white/10'
                  }`}
                >
                  {t.airFollow.fixedAmount}
                </button>
                <button
                  onClick={() => setTradeMode('ratio')}
                  className={`flex-1 py-2 rounded-lg text-xs font-medium transition ${
                    tradeMode === 'ratio'
                      ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                      : 'bg-white/5 text-gray-400 border border-white/10'
                  }`}
                >
                  {t.airFollow.ratioMode}
                </button>
              </div>
              {tradeMode === 'fixed' ? (
                <div>
                  <label className="text-xs text-gray-500">{t.airFollow.tradeAmountLabel}</label>
                  <input
                    type="number"
                    value={tradeAmount}
                    onChange={(e) => setTradeAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-sm mt-1 focus:border-indigo-500 focus:outline-none"
                    min={1}
                    max={10000}
                  />
                </div>
              ) : (
                <div>
                  <label className="text-xs text-gray-500">{t.airFollow.tradeRatioPerFollow}: {(tradeRatio * 100).toFixed(0)}%</label>
                  <input
                    type="range"
                    value={tradeRatio * 100}
                    onChange={(e) => setTradeRatio(Number(e.target.value) / 100)}
                    className="w-full mt-1 accent-indigo-500"
                    min={1}
                    max={50}
                  />
                </div>
              )}
              <button
                onClick={handleSaveSettings}
                disabled={saving}
                className="w-full py-2 mt-2 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-lg text-sm font-medium disabled:opacity-50 shadow-lg shadow-indigo-500/20"
              >
                {saving ? t.airFollow.saving : t.airFollow.saveSettings}
              </button>
            </div>

            {/* 重置余额 */}
            <div className="border-t border-white/10 pt-4">
              <div className="flex justify-between items-center mb-2">
                <p className="text-sm font-medium text-gray-300">{t.airFollow.resetBalance}</p>
                <button
                  onClick={() => setShowResetBalance(!showResetBalance)}
                  className="text-xs text-indigo-400 hover:text-indigo-300 transition"
                >
                  {showResetBalance ? t.airFollow.collapse : t.airFollow.expand}
                </button>
              </div>
              {showResetBalance && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3">
                  <p className="text-xs text-red-400 mb-2">
                    {t.airFollow.resetBalanceWarning}
                  </p>
                  <label className="text-xs text-gray-400">{t.airFollow.newBalance}</label>
                  <div className="flex gap-2 mt-1">
                    {[1000, 5000, 10000, 50000].map((v) => (
                      <button
                        key={v}
                        onClick={() => setNewBalance(v)}
                        className={`flex-1 py-1 rounded text-xs font-medium transition ${
                          newBalance === v
                            ? 'bg-red-500 text-white'
                            : 'bg-white/5 text-gray-400 border border-white/10'
                        }`}
                      >
                        ${(v / 1000).toFixed(0)}k
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={handleResetBalance}
                    disabled={resetting}
                    className="w-full py-2 mt-3 bg-red-500 text-white rounded-lg text-sm font-medium hover:bg-red-600 disabled:opacity-50 transition"
                  >
                    {resetting ? t.airFollow.resetting : `${t.airFollow.resetTo} $${newBalance.toLocaleString()}`}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="border-t border-white/10 pt-4">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-medium text-gray-300">{t.airFollow.myFollowsCount} ({follows.length}/5)</span>
            <button
              onClick={onAddFollow}
              disabled={follows.length >= 5}
              className="flex items-center gap-1 text-indigo-400 text-sm font-medium disabled:text-gray-600 transition"
            >
              <Plus className="w-4 h-4" />
              {t.airFollow.add}
            </button>
          </div>
          {follows.length === 0 ? (
            <p className="text-xs text-gray-500 text-center py-2">{t.airFollow.noFollows}</p>
          ) : (
            <div className="space-y-2">
              {follows.map((follow) => (
                <div
                  key={follow.id}
                  className="flex justify-between items-center bg-white/5 rounded-lg px-3 py-2 border border-white/10"
                >
                  <span className="text-xs text-gray-400">
                    <CopyableAddress address={follow.trader_address} short={true} />
                  </span>
                  <button
                    onClick={() => onRemoveFollow(follow.id)}
                    className="text-red-400 hover:text-red-300 text-xs transition"
                  >
                    {t.airFollow.cancel}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      )}

      {/* 重置余额确认弹窗 */}
      {showResetConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-[#0f0f14] rounded-xl p-6 max-w-sm w-full mx-4 border border-white/10">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-red-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-white">{t.airFollow.confirmReset || '确认重置'}</h3>
                <p className="text-gray-500 text-xs">{t.airFollow.actionCannotUndo || '此操作无法撤销'}</p>
              </div>
            </div>

            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 mb-4">
              <p className="text-sm text-gray-300 mb-2">
                {t.airFollow.resetConfirmMessage || '您确定要重置余额吗？这将：'}
              </p>
              <ul className="text-xs text-gray-400 space-y-1 ml-4 list-disc">
                <li>{t.airFollow.resetWillClearFollows || '清除所有跟单记录'}</li>
                <li>{t.airFollow.resetWillClosePositions || '平仓所有持仓'}</li>
                <li>{t.airFollow.resetWillSetBalance || '将余额重置为'} <span className="text-white font-medium">${newBalance.toLocaleString()}</span></li>
              </ul>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setShowResetConfirm(false)}
                disabled={resetting}
                className="flex-1 py-2.5 bg-white/10 text-gray-300 rounded-lg text-sm font-medium hover:bg-white/20 transition disabled:opacity-50"
              >
                {t.airFollow.cancel || '取消'}
              </button>
              <button
                onClick={confirmResetBalance}
                disabled={resetting}
                className="flex-1 py-2.5 bg-red-500 text-white rounded-lg text-sm font-medium hover:bg-red-600 transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {resetting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t.airFollow.resetting || '重置中...'}
                  </>
                ) : (
                  t.airFollow.confirmResetBtn || '确认重置'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// 主页面组件
const SimTrade: React.FC = () => {
  const { t, language } = useTranslation();
  const [isLoggedIn, setIsLoggedIn] = useState(simTradeApi.isLoggedIn());
  const [showWelcome, setShowWelcome] = useState(!isLoggedIn);
  const [showAddFollow, setShowAddFollow] = useState(false);

  const [user, setUser] = useState<SimTradeUser | null>(null);
  const [follows, setFollows] = useState<SimTradeFollow[]>([]);
  const [myPositions, setMyPositions] = useState<SimTradePosition[]>([]);
  const [allPositions, setAllPositions] = useState<SimTradePosition[]>([]);
  const [stats, setStats] = useState<SimTradeStats | null>(null);
  const [recommendedTraders, setRecommendedTraders] = useState<SimTradeRecommendedTrader[]>([]);
  const [leaderboard, setLeaderboard] = useState<SimTradeLeaderboardItem[]>([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(true);
  const [loadingPositions, setLoadingPositions] = useState(true);
  const [loadingStats, setLoadingStats] = useState(true);
  const [mainTab, setMainTab] = useState<'all' | 'mine' | 'history'>('all');
  const [history, setHistory] = useState<SimTradeHistoryItem[]>([]);
  const [historyStats, setHistoryStats] = useState<{ total_trades: number; total_pnl: number; win_rate: number } | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const [historyPageSize] = useState(20);

  // 广场持仓分页
  const [positionsPage, setPositionsPage] = useState(1);
  const [positionsTotalPages, setPositionsTotalPages] = useState(1);
  const [positionsTotal, setPositionsTotal] = useState(0);
  const [positionsPageSize] = useState(20);

  // 获取广场持仓（分页）
  const fetchPositions = useCallback(async (page: number = 1) => {
    try {
      const positionsRes = await simTradeApi.getPositions(page, positionsPageSize);
      setAllPositions(positionsRes.positions);
      setPositionsPage(positionsRes.page);
      setPositionsTotalPages(positionsRes.total_pages);
      setPositionsTotal(positionsRes.total_positions);
    } catch (err) {
      console.error('Fetch positions failed:', err);
    }
  }, [positionsPageSize]);

  const fetchData = useCallback(async () => {
    // 渐进式加载：每个数据块独立加载，先到先显示

    // 1. 排行榜 - 通常最快
    simTradeApi.getLeaderboard(10)
      .then(res => {
        setLeaderboard(res.leaderboard);
        setLoadingLeaderboard(false);
      })
      .catch(e => {
        console.error('Failed to fetch leaderboard:', e);
        setLoadingLeaderboard(false);
      });

    // 2. 统计数据
    simTradeApi.getStats()
      .then(res => {
        setStats(res);
        setLoadingStats(false);
      })
      .catch(e => {
        console.error('Failed to fetch stats:', e);
        setLoadingStats(false);
      });

    // 3. 广场持仓
    simTradeApi.getPositions(positionsPage, positionsPageSize)
      .then(res => {
        setAllPositions(res.positions);
        setPositionsPage(res.page);
        setPositionsTotalPages(res.total_pages);
        setPositionsTotal(res.total_positions);
        setLoadingPositions(false);
      })
      .catch(e => {
        console.error('Failed to fetch positions:', e);
        setLoadingPositions(false);
      });

    // 4. 推荐交易员
    simTradeApi.getRecommendedTraders()
      .then(res => {
        setRecommendedTraders(res.traders);
      })
      .catch(e => {
        console.error('Failed to fetch traders:', e);
      });

    // 5. 检查登录状态并获取个人数据
    if (simTradeApi.isLoggedIn()) {
      try {
        const meRes = await simTradeApi.getMe();
        setUser(meRes.user);
        setFollows(meRes.follows);
        setMyPositions(meRes.positions);
        setIsLoggedIn(true);
      } catch (err) {
        console.error('Token expired:', err);
        setIsLoggedIn(false);
        setShowWelcome(true);
      }
    } else {
      setIsLoggedIn(false);
      setShowWelcome(true);
    }
  }, []);

  useEffect(() => {
    fetchData();

    // 每 30 秒刷新一次
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [fetchData]);

  // 监听登录状态变化（例如在侧边栏登出）
  useEffect(() => {
    const handleLoginChange = () => {
      const loggedIn = simTradeApi.isLoggedIn();
      setIsLoggedIn(loggedIn);
      if (!loggedIn) {
        // 登出时显示登录模态框
        setShowWelcome(true);
        setUser(null);
        setFollows([]);
        setMyPositions([]);
      } else {
        // 登录时刷新数据
        fetchData();
      }
    };
    window.addEventListener('simTradeLoginChanged', handleLoginChange);
    return () => {
      window.removeEventListener('simTradeLoginChanged', handleLoginChange);
    };
  }, [fetchData]);

  // 获取历史记录（分页）
  const fetchHistory = useCallback(async (page: number = 1) => {
    if (!simTradeApi.isLoggedIn()) return;
    setLoadingHistory(true);
    try {
      const res = await simTradeApi.getHistory(page, historyPageSize);
      setHistory(res.history);
      setHistoryStats(res.stats);
      setHistoryPage(res.pagination.page);
      setHistoryTotalPages(res.pagination.total_pages);
    } catch (err) {
      console.error('Fetch history failed:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, [historyPageSize]);

  // 切换到历史tab时加载数据
  useEffect(() => {
    if (mainTab === 'history' && isLoggedIn) {
      fetchHistory();
    }
  }, [mainTab, isLoggedIn, fetchHistory]);

  // 清除历史
  const handleClearHistory = async () => {
    if (!confirm(t.airFollow.confirmClearHistory)) return;
    try {
      await simTradeApi.clearHistory();
      setHistory([]);
      setHistoryStats(null);
      fetchData(); // 刷新用户数据
    } catch (err) {
      console.error('Clear history failed:', err);
    }
  };

  const handleLoginComplete = () => {
    setShowWelcome(false);
    setIsLoggedIn(true);
    fetchData();
  };

  const handleLogout = async () => {
    // 检查是否有跟单
    if (follows.length > 0) {
      const confirmMsg = t.airFollow.confirmLogoutWithFollows
        .replace('{follows}', String(follows.length))
        .replace('{positions}', String(myPositions.length));
      const confirmed = confirm(confirmMsg);
      if (!confirmed) return;

      // 取消所有跟单
      for (const follow of follows) {
        try {
          await simTradeApi.removeFollow(follow.id);
        } catch (err) {
          console.error('Remove follow failed:', err);
        }
      }
    } else {
      const confirmed = confirm(t.airFollow.confirmLogout);
      if (!confirmed) return;
    }

    simTradeApi.logout();
    setIsLoggedIn(false);
    setUser(null);
    setFollows([]);
    setMyPositions([]);
    setShowWelcome(true);
  };

  const handleRemoveFollow = async (followId: string) => {
    try {
      await simTradeApi.removeFollow(followId);
      fetchData();
    } catch (err) {
      console.error('Remove follow failed:', err);
    }
  };

  // 排行榜骨架屏
  const LeaderboardSkeleton = () => (
    <div className="flex gap-3 overflow-x-auto pb-3">
      {[1, 2, 3, 4, 5].map(i => (
        <div key={i} className="flex-shrink-0 bg-white/5 rounded-xl px-4 py-3 border border-white/10 w-36 animate-pulse">
          <div className="flex items-center gap-3">
            <div className="w-6 h-6 rounded-full bg-white/10"></div>
            <div className="space-y-1">
              <div className="h-4 w-16 bg-white/10 rounded"></div>
              <div className="h-3 w-12 bg-white/5 rounded"></div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );

  // 持仓卡片骨架屏
  const PositionsSkeleton = () => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
        <div key={i} className="bg-white/5 rounded-xl p-5 border border-white/10 animate-pulse">
          <div className="flex justify-between mb-3">
            <div className="h-4 w-16 bg-white/10 rounded"></div>
            <div className="h-4 w-20 bg-white/5 rounded"></div>
          </div>
          <div className="h-5 w-12 bg-white/10 rounded mb-3"></div>
          <div className="h-10 bg-white/5 rounded mb-4"></div>
          <hr className="border-white/10 mb-4" />
          <div className="flex justify-between">
            <div className="space-y-1">
              <div className="h-3 w-12 bg-white/5 rounded"></div>
              <div className="h-5 w-16 bg-white/10 rounded"></div>
            </div>
            <div className="h-8 w-16 bg-white/10 rounded-lg"></div>
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-6 pb-32">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
            <Users className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">
              {t.airFollow.title}
            </h1>
            <p className="text-gray-400 mt-1">{t.airFollow.subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {/* 系统席位 */}
          <div className="bg-white/5 rounded-xl px-4 py-2.5 border border-white/10 flex items-center gap-4">
            <div className="flex flex-col">
              <span className="text-xs text-gray-500">{t.airFollow.systemSeats}</span>
              <div className="flex items-baseline gap-1">
                {loadingStats ? (
                  <span className="text-lg font-bold text-indigo-400">...</span>
                ) : (
                  <>
                    <span className="text-lg font-bold text-indigo-400">{stats?.total_follows || 0}</span>
                    <span className="text-xs text-gray-500">/</span>
                    <span className="text-sm font-semibold text-gray-400">{stats?.max_follows !== undefined ? stats.max_follows : '...'}</span>
                  </>
                )}
              </div>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-xs text-gray-500">可用</span>
              <span className="text-sm font-bold text-emerald-400">{loadingStats ? '...' : (stats?.available_slots || 0)}</span>
            </div>
          </div>

          {/* 我的余额 */}
          {user && (
            <div className="bg-white/5 rounded-xl px-4 py-2.5 border border-white/10">
              <p className="text-xs text-gray-500">{t.airFollow.myBalance}</p>
              <p className="text-lg font-bold text-white">
                ${user.current_balance.toLocaleString()}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 排行榜 */}
      <div>
        <h2 className="text-base font-semibold text-white mb-3 flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-amber-400" />
          {t.airFollow.profitLeaderboard}
        </h2>
        {loadingLeaderboard ? (
          <LeaderboardSkeleton />
        ) : leaderboard.length > 0 ? (
          <div className="flex gap-3 overflow-x-auto pb-3 custom-scrollbar">
            {leaderboard.slice(0, 10).map((item) => (
              <div
                key={item.nickname}
                className="flex-shrink-0 bg-white/5 rounded-xl px-4 py-3 border border-white/10 hover:bg-white/[0.07] transition"
              >
                <div className="flex items-center gap-3">
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    item.rank === 1 ? 'bg-amber-500 text-white shadow-lg shadow-amber-500/30' :
                    item.rank === 2 ? 'bg-gray-400 text-white' :
                    item.rank === 3 ? 'bg-orange-500 text-white' :
                    'bg-white/10 text-gray-400'
                  }`}>
                    {item.rank}
                  </span>
                  <div>
                    <p className="font-medium text-white">{item.nickname}</p>
                    <p className={`text-sm font-bold ${(item.pnl_rate || 0) >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {(item.pnl_rate || 0) >= 0 ? '+' : ''}{(item.pnl_rate || 0).toFixed(1)}%
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500 text-sm">{language === 'zh' ? '暂无排行数据' : 'No leaderboard data'}</p>
        )}
      </div>

      {/* 标签切换 */}
      <div className="flex gap-2">
        <button
          onClick={() => setMainTab('all')}
          className={`px-4 py-2 rounded-xl font-medium transition ${
            mainTab === 'all'
              ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/30'
              : 'bg-white/5 text-gray-400 hover:bg-white/10 border border-white/10'
          }`}
        >
          {t.airFollow.publicPositions} ({loadingPositions ? '...' : positionsTotal})
        </button>
        {isLoggedIn && (
          <>
            <button
              onClick={() => setMainTab('mine')}
              className={`px-4 py-2 rounded-xl font-medium transition ${
                mainTab === 'mine'
                  ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/30'
                  : 'bg-white/5 text-gray-400 hover:bg-white/10 border border-white/10'
              }`}
            >
              {t.airFollow.myPositions} ({myPositions.length})
            </button>
            <button
              onClick={() => setMainTab('history')}
              className={`px-4 py-2 rounded-xl font-medium transition ${
                mainTab === 'history'
                  ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/30'
                  : 'bg-white/5 text-gray-400 hover:bg-white/10 border border-white/10'
              }`}
            >
              {t.airFollow.historyRecords}
            </button>
          </>
        )}
      </div>

      {/* 广场持仓 */}
      {mainTab === 'all' && (
        <>
          {loadingPositions ? (
            <PositionsSkeleton />
          ) : allPositions.length === 0 ? (
            <div className="text-center py-20 bg-white/5 rounded-xl border border-white/10">
              <p className="text-gray-500 mb-4">{t.airFollow.noPositions}</p>
              {isLoggedIn && (
                <button
                  onClick={() => setShowAddFollow(true)}
                  className="px-6 py-3 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-xl font-medium hover:from-indigo-600 hover:to-purple-700 transition shadow-lg shadow-indigo-500/30"
                >
                  {t.airFollow.addFollow}
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {allPositions.map((position, index) => (
                  <PositionCard
                    key={position.id}
                    position={position}
                    isNew={index < 2}
                  />
                ))}
              </div>

              {/* 分页 */}
              {positionsTotalPages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-6">
                  <button
                    onClick={() => fetchPositions(positionsPage - 1)}
                    disabled={positionsPage <= 1}
                    className="px-4 py-2 text-sm bg-white/5 border border-white/10 text-gray-400 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed hover:bg-white/10 transition-colors"
                  >
                    {language === 'zh' ? '上一页' : 'Previous'}
                  </button>
                  <span className="px-4 py-2 text-sm text-gray-500">
                    {positionsPage} / {positionsTotalPages}
                  </span>
                  <button
                    onClick={() => fetchPositions(positionsPage + 1)}
                    disabled={positionsPage >= positionsTotalPages}
                    className="px-4 py-2 text-sm bg-white/5 border border-white/10 text-gray-400 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed hover:bg-white/10 transition-colors"
                  >
                    {language === 'zh' ? '下一页' : 'Next'}
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* 我的持仓 */}
      {mainTab === 'mine' && (
        <>
          {/* 我的跟单列表 */}
          {follows.length > 0 && (
            <div className="mb-6">
              <h3 className="text-sm font-semibold text-gray-300 mb-4">{t.airFollow.currentlyFollowing} ({follows.length}/5)</h3>
              <div className="flex flex-wrap gap-4">
                {follows.map((follow) => {
                  // 计算我跟单同步到的持仓数量 (忽略大小写)
                  const myCount = myPositions.filter(p => p.trader_address.toLowerCase() === follow.trader_address.toLowerCase()).length;
                  // 大佬的实际持仓数量
                  const traderCount = follow.trader_position_count || 0;
                  return (
                    <FollowCard
                      key={follow.id}
                      follow={follow}
                      traderCount={traderCount}
                      myCount={myCount}
                      onRemove={() => handleRemoveFollow(follow.id)}
                      onLabelUpdate={fetchData}
                    />
                  );
                })}
                {follows.length < 2 && (
                  <button
                    onClick={() => setShowAddFollow(true)}
                    className="bg-white/5 rounded-xl p-5 border-2 border-dashed border-white/20 flex items-center justify-center gap-3 hover:border-indigo-500/50 hover:bg-indigo-500/5 transition min-w-[280px] min-h-[120px]"
                  >
                    <Plus className="w-6 h-6 text-gray-500" />
                    <span className="text-base text-gray-400 font-medium">{t.airFollow.addFollow}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 我的持仓 */}
          <h3 className="text-sm font-medium text-gray-500 mb-3">{t.airFollow.myPositions} ({myPositions.length})</h3>
          {myPositions.length === 0 ? (
            <div className="text-center py-12 bg-white/5 rounded-xl border border-white/10">
              <p className="text-gray-500 mb-2">{t.airFollow.noPositions}</p>
              <p className="text-xs text-gray-600">
                {follows.length > 0
                  ? t.airFollow.waitingForSmartMoney
                  : t.airFollow.addFollowToStart}
              </p>
              {follows.length === 0 && (
                <button
                  onClick={() => setShowAddFollow(true)}
                  className="mt-4 px-6 py-2 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-xl font-medium hover:from-indigo-600 hover:to-purple-700 transition text-sm shadow-lg shadow-indigo-500/30"
                >
                  {t.airFollow.addFollow}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {myPositions.map((position, index) => (
                <PositionCard
                  key={position.id}
                  position={position}
                  isNew={index < 2}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* 历史记录 */}
      {mainTab === 'history' && (
        <>
          {/* 历史统计 */}
          {historyStats && (
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                <p className="text-xs text-gray-500">{t.airFollow.totalTrades}</p>
                <p className="text-xl font-bold text-white">{historyStats.total_trades}</p>
              </div>
              <div className={`rounded-xl p-4 border ${historyStats.total_pnl >= 0 ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-red-500/10 border-red-500/30'}`}>
                <p className="text-xs text-gray-500">{t.airFollow.totalPnlLabel}</p>
                <p className={`text-xl font-bold ${historyStats.total_pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {historyStats.total_pnl >= 0 ? '+' : ''}${historyStats.total_pnl.toFixed(2)}
                </p>
              </div>
              <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                <p className="text-xs text-gray-500">{t.airFollow.winRate}</p>
                <p className="text-xl font-bold text-white">{(historyStats.win_rate * 100).toFixed(1)}%</p>
              </div>
            </div>
          )}

          {/* 清除按钮 */}
          {history.length > 0 && (
            <div className="flex justify-end mb-4">
              <button
                onClick={handleClearHistory}
                className="text-red-400 text-sm font-medium hover:text-red-300 transition"
              >
                {t.airFollow.clearHistory}
              </button>
            </div>
          )}

          {loadingHistory ? (
            <div className="text-center py-20">
              <div className="animate-spin rounded-full h-8 w-8 border-4 border-indigo-500 border-t-transparent mx-auto mb-2"></div>
              <p className="text-gray-500">{t.airFollow.loading}</p>
            </div>
          ) : history.length === 0 ? (
            <div className="text-center py-20 bg-white/5 rounded-xl border border-white/10">
              <p className="text-gray-500">{t.airFollow.noHistory}</p>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white/5 rounded-xl p-4 border border-white/10 flex items-center justify-between hover:bg-white/[0.07] transition"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-xs px-2 py-0.5 rounded ${
                          item.outcome === 'Yes' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'
                        }`}>
                          {item.outcome}
                        </span>
                        <span className="text-xs text-gray-500">
                          <CopyableAddress address={item.trader_address} short={true} />
                        </span>
                      </div>
                      <p className="text-sm text-white font-medium line-clamp-1">{item.market_title}</p>
                      <div className="flex gap-4 mt-1 text-xs text-gray-500">
                        <span>{t.airFollow.buyPrice}: {(item.entry_price * 100).toFixed(1)}¢</span>
                        <span>{t.airFollow.sellPrice}: {(item.exit_price * 100).toFixed(1)}¢</span>
                        <span>{t.airFollow.amount}: ${item.amount.toFixed(0)}</span>
                        <span>{formatTime(item.entry_time)}</span>
                      </div>
                    </div>
                    <div className="text-right ml-4">
                      <p className={`text-lg font-bold ${item.pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        {item.pnl >= 0 ? '+' : ''}${item.pnl.toFixed(2)}
                      </p>
                      <p className={`text-xs ${item.pnl_percent >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                        {item.pnl_percent >= 0 ? '+' : ''}{item.pnl_percent.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* 分页 */}
              {historyTotalPages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-6">
                  <button
                    onClick={() => fetchHistory(historyPage - 1)}
                    disabled={historyPage <= 1 || loadingHistory}
                    className="px-4 py-2 text-sm bg-white/5 border border-white/10 text-gray-400 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed hover:bg-white/10 transition-colors"
                  >
                    {language === 'zh' ? '上一页' : 'Previous'}
                  </button>
                  <span className="px-4 py-2 text-sm text-gray-500">
                    {historyPage} / {historyTotalPages}
                  </span>
                  <button
                    onClick={() => fetchHistory(historyPage + 1)}
                    disabled={historyPage >= historyTotalPages || loadingHistory}
                    className="px-4 py-2 text-sm bg-white/5 border border-white/10 text-gray-400 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed hover:bg-white/10 transition-colors"
                  >
                    {language === 'zh' ? '下一页' : 'Next'}
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* 欢迎弹窗 */}
      {showWelcome && (
        <SimTradeLoginModal
          onComplete={handleLoginComplete}
          onClose={() => setShowWelcome(false)}
        />
      )}

      {/* 添加跟单弹窗 */}
      {showAddFollow && (
        <AddFollowModal
          onClose={() => setShowAddFollow(false)}
          onSuccess={fetchData}
          recommendedTraders={recommendedTraders}
        />
      )}

      {/* 个人面板 */}
      {isLoggedIn && (
        <PersonalPanel
          user={user}
          follows={follows}
          onAddFollow={() => setShowAddFollow(true)}
          onRemoveFollow={handleRemoveFollow}
          onLogout={handleLogout}
          onDataRefresh={fetchData}
        />
      )}
    </div>
  );
};

export default SimTrade;
