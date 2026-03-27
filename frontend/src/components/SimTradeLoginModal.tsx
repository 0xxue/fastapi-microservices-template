import { useState } from 'react';
import { X, Users, KeyRound } from 'lucide-react';
import { useTranslation, useLanguage } from '../i18n';
import { simTradeApi } from '../api';

interface SimTradeLoginModalProps {
  onComplete: () => void;
  onClose?: () => void;
}

export default function SimTradeLoginModal({ onComplete, onClose }: SimTradeLoginModalProps) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const [mode, setMode] = useState<'choose' | 'login' | 'register' | 'set-password'>('choose');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // 密码登录
  const handleLogin = async () => {
    if (!nickname.trim()) {
      setError(t.airFollow.errorEnterNickname);
      return;
    }
    if (!password) {
      setError(t.airFollow.errorEnterPassword || '请输入密码');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const result = await simTradeApi.login(nickname.trim(), password);
      if ('need_set_password' in result && result.need_set_password) {
        setMode('set-password');
        setPassword('');
        setConfirmPassword('');
        setError('');
        return;
      }
      onComplete();
    } catch (err: any) {
      setError(err.message || t.airFollow.errorLoginFailed);
    } finally {
      setLoading(false);
    }
  };

  // 设置密码
  const handleSetPassword = async () => {
    if (!password || password.length < 6) {
      setError(t.airFollow.errorPasswordLength || '密码至少需要6个字符');
      return;
    }
    if (password !== confirmPassword) {
      setError(t.airFollow.errorPasswordMismatch || '两次密码输入不一致');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await simTradeApi.setPassword(nickname.trim(), password);
      onComplete();
    } catch (err: any) {
      setError(err.message || '设置密码失败');
    } finally {
      setLoading(false);
    }
  };

  // 注册新用户
  const handleRegister = async () => {
    if (!nickname.trim()) {
      setError(t.airFollow.errorEnterNickname);
      return;
    }
    if (nickname.trim().length < 2 || nickname.trim().length > 20) {
      setError('昵称长度需要2-20个字符');
      return;
    }
    if (!password || password.length < 6) {
      setError(t.airFollow.errorPasswordLength || '密码至少需要6个字符');
      return;
    }
    if (password !== confirmPassword) {
      setError(t.airFollow.errorPasswordMismatch || '两次密码输入不一致');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await simTradeApi.register({
        nickname: nickname.trim(),
        password: password
      });
      onComplete();
    } catch (err: any) {
      setError(err.message || '注册失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-[#0f0f14] rounded-xl p-6 max-w-sm w-full mx-4 border border-white/10 relative">
        {onClose && (
          <button
            onClick={onClose}
            className="absolute top-3 right-3 text-gray-500 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center">
            <Users className="w-4 h-4 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">{t.airFollow.title}</h2>
            <p className="text-gray-500 text-xs">{t.airFollow.subtitle}</p>
          </div>
        </div>

        {/* 选择登录方式 */}
        {mode === 'choose' && (
          <div className="space-y-3">
            <p className="text-gray-400 text-sm mb-3">
              {t.airFollow.description}
            </p>

            {/* 密码登录 */}
            <button
              onClick={() => setMode('login')}
              className="w-full py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-500 transition flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4" />
              {t.airFollow.passwordLogin || '密码登录'}
            </button>

            {/* 注册 */}
            <button
              onClick={() => setMode('register')}
              className="w-full py-2.5 bg-white/5 border border-white/10 text-gray-300 rounded-lg text-sm font-medium hover:bg-white/10 transition flex items-center justify-center gap-2"
            >
              <Users className="w-4 h-4" />
              {t.airFollow.register || '注册新账户'}
            </button>

            {error && <p className="text-red-400 text-xs text-center mt-2">{error}</p>}

            <p className="text-gray-500 text-xs text-center mt-3">
              {language === 'zh' ? '钱包登录请使用顶部「连接钱包」按钮' : 'For wallet login, use the "Connect Wallet" button above'}
            </p>
          </div>
        )}

        {/* 密码登录表单 */}
        {mode === 'login' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-gray-400 mb-1.5">{t.airFollow.nickname}</label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder={t.airFollow.nicknamePlaceholder}
                className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-sm placeholder-gray-500 focus:border-indigo-500 focus:outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1.5">{t.airFollow.password || '密码'}</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.airFollow.passwordPlaceholder || '请输入密码'}
                className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-sm placeholder-gray-500 focus:border-indigo-500 focus:outline-none transition"
              />
            </div>

            {error && <p className="text-red-400 text-xs">{error}</p>}

            <button
              onClick={handleLogin}
              disabled={loading}
              className="w-full py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-500 transition disabled:opacity-50"
            >
              {loading ? t.airFollow.loggingIn : t.airFollow.login}
            </button>

            <div className="flex items-center justify-between mt-2">
              <button
                onClick={() => setMode('choose')}
                className="text-gray-500 text-xs hover:text-gray-300 transition"
              >
                {t.airFollow.back}
              </button>
              <button
                onClick={() => {
                  setMode('register');
                  setPassword('');
                  setConfirmPassword('');
                  setError('');
                }}
                className="text-indigo-400 text-xs hover:text-indigo-300 transition"
              >
                {t.airFollow.noAccount || '没有账户？注册'}
              </button>
            </div>
          </div>
        )}

        {/* 注册新用户 */}
        {mode === 'register' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-gray-400 mb-1.5">{t.airFollow.nickname}</label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder={t.airFollow.nicknamePlaceholder}
                className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-sm placeholder-gray-500 focus:border-indigo-500 focus:outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1.5">{t.airFollow.password || '密码'}</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.airFollow.passwordPlaceholder || '请输入密码（至少6位）'}
                className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-sm placeholder-gray-500 focus:border-indigo-500 focus:outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1.5">{t.airFollow.confirmPassword || '确认密码'}</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t.airFollow.confirmPasswordPlaceholder || '请再次输入密码'}
                className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-sm placeholder-gray-500 focus:border-indigo-500 focus:outline-none transition"
              />
            </div>

            {error && <p className="text-red-400 text-xs">{error}</p>}

            <button
              onClick={handleRegister}
              disabled={loading}
              className="w-full py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-500 transition disabled:opacity-50"
            >
              {loading ? '注册中...' : (t.airFollow.register || '注册')}
            </button>

            <div className="flex items-center justify-between mt-2">
              <button
                onClick={() => setMode('choose')}
                className="text-gray-500 text-xs hover:text-gray-300 transition"
              >
                {t.airFollow.back}
              </button>
              <button
                onClick={() => {
                  setMode('login');
                  setPassword('');
                  setConfirmPassword('');
                  setError('');
                }}
                className="text-indigo-400 text-xs hover:text-indigo-300 transition"
              >
                {t.airFollow.hasAccount || '已有账户？登录'}
              </button>
            </div>
          </div>
        )}

        {/* 设置密码（老用户首次登录） */}
        {mode === 'set-password' && (
          <div className="space-y-3">
            <div className="text-center mb-3">
              <p className="text-gray-400 text-sm">
                {t.airFollow.setPasswordHint || `欢迎回来，${nickname}！请设置您的登录密码。`}
              </p>
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1.5">{t.airFollow.newPassword || '新密码'}</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.airFollow.passwordPlaceholder || '请输入新密码（至少6位）'}
                className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-sm placeholder-gray-500 focus:border-indigo-500 focus:outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1.5">{t.airFollow.confirmPassword || '确认密码'}</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t.airFollow.confirmPasswordPlaceholder || '请再次输入密码'}
                className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-sm placeholder-gray-500 focus:border-indigo-500 focus:outline-none transition"
              />
            </div>

            {error && <p className="text-red-400 text-xs">{error}</p>}

            <button
              onClick={handleSetPassword}
              disabled={loading}
              className="w-full py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-500 transition disabled:opacity-50"
            >
              {loading ? t.airFollow.setting || '设置中...' : t.airFollow.setPassword || '设置密码'}
            </button>
            <button
              onClick={() => {
                setMode('login');
                setPassword('');
                setConfirmPassword('');
                setError('');
              }}
              className="w-full py-1.5 text-gray-500 text-xs hover:text-gray-300 transition"
            >
              {t.airFollow.back}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
