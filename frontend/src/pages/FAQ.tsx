import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown,
  ChevronRight,
  ArrowLeft,
  HelpCircle,
  Wallet,
  Shield,
  Globe,
  AlertTriangle,
  CheckCircle,
  ExternalLink,
  BookOpen,
  Zap,
} from 'lucide-react';
import { useLanguage } from '../i18n';
import { cn } from '../lib/utils';

interface FAQItem {
  question: string;
  answer: React.ReactNode;
}

interface FAQSection {
  id: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  items: FAQItem[];
  color: string;
}

export default function FAQ() {
  const { language, t } = useLanguage();
  const [expandedSection, setExpandedSection] = useState<string | null>('platform_a-guide');
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());

  const toggleSection = (id: string) => {
    setExpandedSection(expandedSection === id ? null : id);
  };

  const toggleItem = (key: string) => {
    setExpandedItems(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const faqSections: FAQSection[] = language === 'zh' ? [
    {
      id: 'platform_a-guide',
      icon: <Globe className="w-5 h-5" />,
      title: 'Platform A 注册指南',
      description: '全球最大预测市场平台注册教程',
      color: 'from-purple-500 to-indigo-600',
      items: [
        {
          question: '什么是 Platform A？',
          answer: (
            <div className="space-y-3">
              <p>Platform A 是全球最大的预测市场平台，建立在 Polygon 区块链上。用户可以对各种现实世界事件的结果进行预测交易，包括政治选举、体育赛事、加密货币价格等。</p>
              <div className="bg-indigo-500/10 border border-indigo-500/30 rounded-lg p-4">
                <p className="text-indigo-400 font-medium">核心特点：</p>
                <ul className="mt-2 space-y-1 text-gray-300">
                  <li>- 基于 Polygon 链，交易费用低</li>
                  <li>- 使用 USDC 作为交易货币</li>
                  <li>- 流动性好，市场丰富</li>
                  <li>- 支持 API 交易</li>
                </ul>
              </div>
            </div>
          ),
        },
        {
          question: '如何注册 Platform A 账户？',
          answer: (
            <div className="space-y-4">
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-emerald-400 font-medium mb-2">第一步：访问官网</p>
                <p>访问 <a href="https://platform_a.com?via=predict-com-rx3b" target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline">platform_a.com</a>，点击右上角 <a href="https://platform_a.com?via=predict-com-rx3b" target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline">「Sign Up」</a> 按钮开始注册流程。</p>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-emerald-400 font-medium mb-2">第二步：选择登录方式</p>
                <p>Platform A 支持多种登录方式：</p>
                <ul className="mt-2 space-y-1 text-gray-300">
                  <li>- 邮箱登录（推荐新手）</li>
                  <li>- 钱包连接（MetaMask、Coinbase Wallet 等）</li>
                  <li>- Google 账号登录</li>
                </ul>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-emerald-400 font-medium mb-2">第三步：完成验证</p>
                <p>根据所在地区，可能需要完成 KYC 身份验证。美国用户必须完成完整的身份验证才能交易。</p>
              </div>
            </div>
          ),
        },
        {
          question: '如何充值 USDC 到 Platform A？',
          answer: (
            <div className="space-y-4">
              <p>Platform A 使用 Polygon 链上的 USDC 进行交易。有以下几种充值方式：</p>
              <div className="grid gap-3">
                <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                  <p className="text-purple-400 font-medium">方式一：银行卡/Apple Pay 直接购买</p>
                  <p className="text-gray-400 text-sm mt-1">点击 Deposit，选择「Buy with Card」，支持信用卡、借记卡和 Apple Pay。</p>
                </div>
                <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                  <p className="text-purple-400 font-medium">方式二：从其他钱包转入</p>
                  <p className="text-gray-400 text-sm mt-1">将 USDC 转入你的 Platform A 地址（Polygon 网络）。注意：必须是 Polygon 链上的 USDC！</p>
                </div>
                <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                  <p className="text-purple-400 font-medium">方式三：从交易所提币</p>
                  <p className="text-gray-400 text-sm mt-1">从 Coinbase、Binance 等交易所提取 USDC 到 Polygon 网络地址。</p>
                </div>
              </div>
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-amber-400 font-medium">重要提醒</p>
                  <p className="text-gray-300 text-sm mt-1">请确保转账使用 Polygon 网络，否则资金可能丢失！</p>
                </div>
              </div>
            </div>
          ),
        },
        {
          question: '为什么链上查询显示 USDC 余额为 0？',
          answer: (
            <div className="space-y-4">
              <p>这是一个常见的新手困惑。当你在 Platform A 充值 USDC 后，用 Polygon 链上钱包查询时可能显示 $0。这是正常的！</p>
              <div className="bg-indigo-500/10 border border-indigo-500/30 rounded-lg p-4">
                <p className="text-indigo-400 font-medium mb-2">原因解释：</p>
                <p className="text-gray-300">Platform A 采用三层账本结构：</p>
                <ul className="mt-2 space-y-2 text-gray-300">
                  <li><span className="text-white font-medium">1. Polygon EOA 钱包</span> - 链上显示 $0 是正常的</li>
                  <li><span className="text-white font-medium">2. Platform A 托管资金池</span> - 你的资金实际在这里</li>
                  <li><span className="text-white font-medium">3. 用户账户（API Key 绑定）</span> - 通过 API 查询余额</li>
                </ul>
              </div>
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4 flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-emerald-400 font-medium">正确查询方式</p>
                  <p className="text-gray-300 text-sm mt-1">通过 Platform A 官网或 API 查询余额，而不是链上钱包余额。</p>
                </div>
              </div>
            </div>
          ),
        },
        {
          question: '中国用户如何使用 Platform A？',
          answer: (
            <div className="space-y-4">
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-amber-400 font-medium">风险提示</p>
                  <p className="text-gray-300 text-sm mt-1">Platform A 在中国大陆地区不提供服务，使用需要科学上网工具。请遵守当地法律法规。</p>
                </div>
              </div>
              <p>如需访问，通常需要：</p>
              <ul className="space-y-2 text-gray-300">
                <li>- 稳定的 VPN 或代理工具</li>
                <li>- 海外手机号（部分验证需要）</li>
                <li>- 支持 Polygon 的钱包（如 MetaMask）</li>
                <li>- USDC 资金（可通过加密货币交易所获取）</li>
              </ul>
            </div>
          ),
        },
      ],
    },
    {
      id: 'platform_c-guide',
      icon: <Shield className="w-5 h-5" />,
      title: 'Platform C 注册指南',
      description: '美国 CFTC 监管的合规预测市场',
      color: 'from-emerald-500 to-teal-600',
      items: [
        {
          question: '什么是 Platform C？',
          answer: (
            <div className="space-y-3">
              <p>Platform C 是美国第一个受 CFTC（商品期货交易委员会）监管的合法预测市场交易所。它允许用户对各种事件结果进行交易，包括经济数据、天气、政治等。</p>
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4">
                <p className="text-emerald-400 font-medium">核心优势：</p>
                <ul className="mt-2 space-y-1 text-gray-300">
                  <li>- 美国 CFTC 正规监管</li>
                  <li>- 资金安全有保障</li>
                  <li>- 支持美元直接交易</li>
                  <li>- 无需加密货币知识</li>
                </ul>
              </div>
            </div>
          ),
        },
        {
          question: 'Platform C 的注册要求是什么？',
          answer: (
            <div className="space-y-4">
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-amber-400 font-medium">重要限制</p>
                  <p className="text-gray-300 text-sm mt-1">Platform C 仅对美国居民开放，非美国用户无法注册使用。</p>
                </div>
              </div>
              <p>注册要求：</p>
              <ul className="space-y-2 text-gray-300">
                <li>- 美国公民或永久居民</li>
                <li>- 年满 18 岁</li>
                <li>- 有效的社会安全号码 (SSN)</li>
                <li>- 美国地址</li>
                <li>- 美国银行账户</li>
              </ul>
            </div>
          ),
        },
        {
          question: '如何注册 Platform C 账户？',
          answer: (
            <div className="space-y-4">
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-emerald-400 font-medium mb-2">第一步：访问官网</p>
                <p>访问 <a href="https://platform_c.com" target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline">platform_c.com</a>，点击「Sign Up」开始注册。</p>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-emerald-400 font-medium mb-2">第二步：填写个人信息</p>
                <ul className="text-gray-300 space-y-1">
                  <li>- 姓名、出生日期</li>
                  <li>- 社会安全号码后四位</li>
                  <li>- 美国地址</li>
                  <li>- 手机号码</li>
                </ul>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-emerald-400 font-medium mb-2">第三步：身份验证</p>
                <p>上传身份证件（驾照或护照）进行验证，通常 1-2 个工作日内完成审核。</p>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-emerald-400 font-medium mb-2">第四步：关联银行账户</p>
                <p>通过 Plaid 连接美国银行账户，用于充值和提现。</p>
              </div>
            </div>
          ),
        },
        {
          question: 'Platform C 支持哪些市场类型？',
          answer: (
            <div className="space-y-3">
              <p>Platform C 提供多种类型的预测市场：</p>
              <div className="grid gap-3">
                <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                  <p className="text-white font-medium">经济指标</p>
                  <p className="text-gray-400 text-sm">CPI 通胀率、失业率、GDP 增长等</p>
                </div>
                <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                  <p className="text-white font-medium">金融市场</p>
                  <p className="text-gray-400 text-sm">美联储利率决议、股市表现等</p>
                </div>
                <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                  <p className="text-white font-medium">天气事件</p>
                  <p className="text-gray-400 text-sm">飓风、极端温度、降雨量等</p>
                </div>
                <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                  <p className="text-white font-medium">政治事件</p>
                  <p className="text-gray-400 text-sm">选举结果、政策决定等</p>
                </div>
              </div>
            </div>
          ),
        },
      ],
    },
    {
      id: 'platform_b-guide',
      icon: <Zap className="w-5 h-5" />,
      title: 'Platform B 注册指南',
      description: 'BNB Chain 上的 AI 预言机预测市场',
      color: 'from-blue-500 to-cyan-600',
      items: [
        {
          question: '什么是 Platform B？',
          answer: (
            <div className="space-y-3">
              <p>Platform B（Platform B.Trade）是建立在 BNB Chain（原币安智能链）上的预测市场平台，使用 AI 预言机（Oracle）来裁定市场结果。</p>
              <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4">
                <p className="text-blue-400 font-medium">核心特点：</p>
                <ul className="mt-2 space-y-1 text-gray-300">
                  <li>- 基于 BNB Chain，Gas 费用低</li>
                  <li>- AI Oracle 自动裁定结果</li>
                  <li>- 支持 USDT/USDC 等多种代币</li>
                  <li>- 有发币（Token Launch）功能</li>
                </ul>
              </div>
            </div>
          ),
        },
        {
          question: '如何注册 Platform B 账户？',
          answer: (
            <div className="space-y-4">
              <p>Platform B 采用 Web3 钱包登录方式，无需传统注册流程：</p>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-blue-400 font-medium mb-2">第一步：准备钱包</p>
                <p>安装 MetaMask 或其他支持 BNB Chain 的钱包，并添加 BNB Chain 网络。</p>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-blue-400 font-medium mb-2">第二步：连接钱包</p>
                <p>访问 <a href="https://platform_b.trade" target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline">platform_b.trade</a>，点击「Connect Wallet」连接你的钱包。</p>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-blue-400 font-medium mb-2">第三步：准备资金</p>
                <p>在钱包中准备 BNB（用于 Gas 费）和 USDT/USDC（用于交易）。</p>
              </div>
            </div>
          ),
        },
        {
          question: '如何在 Platform B 上交易？',
          answer: (
            <div className="space-y-4">
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-blue-400 font-medium mb-2">选择市场</p>
                <p>浏览平台上的预测市场，选择你感兴趣的话题。</p>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-blue-400 font-medium mb-2">下单交易</p>
                <p>选择 Yes 或 No 方向，输入金额后确认交易。交易会在链上执行。</p>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-blue-400 font-medium mb-2">等待结算</p>
                <p>市场结束后，AI Oracle 会自动裁定结果。如果你预测正确，收益会自动发放到钱包。</p>
              </div>
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4 flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-emerald-400 font-medium">小贴士</p>
                  <p className="text-gray-300 text-sm mt-1">Platform B 的代币发行（Token Launch）功能允许用户为市场创建代币，可以获得额外收益。</p>
                </div>
              </div>
            </div>
          ),
        },
      ],
    },
    {
      id: 'common-questions',
      icon: <HelpCircle className="w-5 h-5" />,
      title: '常见问题',
      description: '预测市场交易常见疑问解答',
      color: 'from-amber-500 to-orange-600',
      items: [
        {
          question: '预测市场是什么？',
          answer: (
            <div className="space-y-3">
              <p>预测市场是一种允许用户对未来事件结果进行交易的平台。用户可以买卖「是」或「否」的合约，价格反映了市场对事件发生概率的集体判断。</p>
              <p>例如：「2024年某候选人会当选总统吗？」这个市场中：</p>
              <ul className="space-y-1 text-gray-300">
                <li>- 如果你认为会，买入 Yes 合约</li>
                <li>- 如果你认为不会，买入 No 合约</li>
                <li>- 结果揭晓后，正确方获得 $1/股，错误方归零</li>
              </ul>
            </div>
          ),
        },
        {
          question: '预测市场和传统博彩有什么区别？',
          answer: (
            <div className="space-y-3">
              <p>虽然都涉及对未来事件的预测，但有本质区别：</p>
              <div className="grid gap-3">
                <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                  <p className="text-white font-medium">定价机制</p>
                  <p className="text-gray-400 text-sm">预测市场由供需决定价格，传统博彩由庄家设定赔率</p>
                </div>
                <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                  <p className="text-white font-medium">交易灵活性</p>
                  <p className="text-gray-400 text-sm">预测市场可随时买卖持仓，传统博彩通常无法提前退出</p>
                </div>
                <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                  <p className="text-white font-medium">信息聚合</p>
                  <p className="text-gray-400 text-sm">预测市场价格反映集体智慧，常被用作概率预测工具</p>
                </div>
              </div>
            </div>
          ),
        },
        {
          question: '如何判断哪个预测市场平台适合我？',
          answer: (
            <div className="space-y-3">
              <p>根据你的情况选择：</p>
              <div className="space-y-3">
                <div className="bg-purple-500/10 border border-purple-500/30 rounded-lg p-4">
                  <p className="text-purple-400 font-medium">Platform A</p>
                  <p className="text-gray-300 text-sm">适合熟悉加密货币、想要最大流动性和最多市场选择的用户</p>
                </div>
                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4">
                  <p className="text-emerald-400 font-medium">Platform C</p>
                  <p className="text-gray-300 text-sm">适合美国用户、追求合规监管保障、不想接触加密货币的用户</p>
                </div>
                <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4">
                  <p className="text-blue-400 font-medium">Platform B</p>
                  <p className="text-gray-300 text-sm">适合熟悉 BNB Chain、想要低 Gas 费、对 Token Launch 感兴趣的用户</p>
                </div>
                <div className="bg-orange-500/10 border border-orange-500/30 rounded-lg p-4">
                  <p className="text-orange-400 font-medium">Platform D</p>
                  <p className="text-gray-300 text-sm">新兴平台，适合想尝试新事物、寻找套利机会的用户</p>
                </div>
              </div>
            </div>
          ),
        },
        {
          question: '预测市场交易有哪些风险？',
          answer: (
            <div className="space-y-3">
              <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                <p className="text-red-400 font-medium mb-2">主要风险：</p>
                <ul className="space-y-2 text-gray-300">
                  <li><span className="text-white">市场风险</span> - 预测错误会导致本金损失</li>
                  <li><span className="text-white">流动性风险</span> - 小众市场可能难以按预期价格成交</li>
                  <li><span className="text-white">平台风险</span> - 非监管平台存在跑路风险</li>
                  <li><span className="text-white">智能合约风险</span> - 区块链平台可能存在技术漏洞</li>
                  <li><span className="text-white">结算争议</span> - 部分市场结果可能存在争议</li>
                </ul>
              </div>
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-amber-400 font-medium">投资建议</p>
                  <p className="text-gray-300 text-sm mt-1">只投入你能承受损失的资金，做好研究，分散投资。</p>
                </div>
              </div>
            </div>
          ),
        },
        {
          question: 'POLY520 是什么？如何使用？',
          answer: (
            <div className="space-y-3">
              <p>POLY520 是一个预测市场聚合工具，帮助你：</p>
              <ul className="space-y-2 text-gray-300">
                <li>- <span className="text-white">聚合多平台市场</span> - 一站式浏览 Platform A、Platform C、Platform B、Platform D</li>
                <li>- <span className="text-white">跨平台比价</span> - 发现同一事件在不同平台的价差</li>
                <li>- <span className="text-white">聪明钱追踪</span> - 监控大额交易和鲸鱼动向</li>
                <li>- <span className="text-white">套利雷达</span> - 自动发现套利机会</li>
                <li>- <span className="text-white">模拟交易</span> - 无需真金白银，练习交易策略</li>
              </ul>
              <div className="bg-indigo-500/10 border border-indigo-500/30 rounded-lg p-4 flex items-start gap-3">
                <BookOpen className="w-5 h-5 text-indigo-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-indigo-400 font-medium">开始使用</p>
                  <p className="text-gray-300 text-sm mt-1">无需注册即可浏览市场数据。如需使用模拟交易功能，可以通过钱包登录或注册账号。</p>
                </div>
              </div>
            </div>
          ),
        },
      ],
    },
  ] : [
    // English version
    {
      id: 'platform_a-guide',
      icon: <Globe className="w-5 h-5" />,
      title: 'Platform A Registration Guide',
      description: 'How to register on the world\'s largest prediction market',
      color: 'from-purple-500 to-indigo-600',
      items: [
        {
          question: 'What is Platform A?',
          answer: (
            <div className="space-y-3">
              <p>Platform A is the world's largest prediction market platform, built on the Polygon blockchain. Users can trade on the outcomes of various real-world events, including political elections, sports, cryptocurrency prices, and more.</p>
              <div className="bg-indigo-500/10 border border-indigo-500/30 rounded-lg p-4">
                <p className="text-indigo-400 font-medium">Key Features:</p>
                <ul className="mt-2 space-y-1 text-gray-300">
                  <li>- Built on Polygon, low transaction fees</li>
                  <li>- Uses USDC as the trading currency</li>
                  <li>- High liquidity, diverse markets</li>
                  <li>- Supports API trading</li>
                </ul>
              </div>
            </div>
          ),
        },
        {
          question: 'How do I register a Platform A account?',
          answer: (
            <div className="space-y-4">
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-emerald-400 font-medium mb-2">Step 1: Visit the Website</p>
                <p>Go to <a href="https://platform_a.com?via=predict-com-rx3b" target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline">platform_a.com</a> and click the <a href="https://platform_a.com?via=predict-com-rx3b" target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline">"Sign Up"</a> button in the top right corner.</p>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-emerald-400 font-medium mb-2">Step 2: Choose Login Method</p>
                <p>Platform A supports multiple login methods:</p>
                <ul className="mt-2 space-y-1 text-gray-300">
                  <li>- Email login (recommended for beginners)</li>
                  <li>- Wallet connection (MetaMask, Coinbase Wallet, etc.)</li>
                  <li>- Google account login</li>
                </ul>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-emerald-400 font-medium mb-2">Step 3: Complete Verification</p>
                <p>Depending on your location, you may need to complete KYC verification. US users must complete full identity verification to trade.</p>
              </div>
            </div>
          ),
        },
        {
          question: 'How do I deposit USDC to Platform A?',
          answer: (
            <div className="space-y-4">
              <p>Platform A uses USDC on the Polygon network for trading. Here are several deposit methods:</p>
              <div className="grid gap-3">
                <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                  <p className="text-purple-400 font-medium">Option 1: Buy with Card/Apple Pay</p>
                  <p className="text-gray-400 text-sm mt-1">Click Deposit, select "Buy with Card", supports credit cards, debit cards, and Apple Pay.</p>
                </div>
                <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                  <p className="text-purple-400 font-medium">Option 2: Transfer from Another Wallet</p>
                  <p className="text-gray-400 text-sm mt-1">Send USDC to your Platform A address (Polygon network). Note: Must be USDC on Polygon!</p>
                </div>
                <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                  <p className="text-purple-400 font-medium">Option 3: Withdraw from Exchange</p>
                  <p className="text-gray-400 text-sm mt-1">Withdraw USDC from Coinbase, Binance, etc. to your Polygon network address.</p>
                </div>
              </div>
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-amber-400 font-medium">Important</p>
                  <p className="text-gray-300 text-sm mt-1">Make sure to use the Polygon network for transfers, otherwise funds may be lost!</p>
                </div>
              </div>
            </div>
          ),
        },
        {
          question: 'Why does my on-chain USDC balance show $0?',
          answer: (
            <div className="space-y-4">
              <p>This is a common confusion for newcomers. After depositing USDC to Platform A, checking your Polygon wallet balance may show $0. This is normal!</p>
              <div className="bg-indigo-500/10 border border-indigo-500/30 rounded-lg p-4">
                <p className="text-indigo-400 font-medium mb-2">Explanation:</p>
                <p className="text-gray-300">Platform A uses a three-layer account structure:</p>
                <ul className="mt-2 space-y-2 text-gray-300">
                  <li><span className="text-white font-medium">1. Polygon EOA Wallet</span> - Showing $0 on-chain is normal</li>
                  <li><span className="text-white font-medium">2. Platform A Custody Pool</span> - Your funds are actually here</li>
                  <li><span className="text-white font-medium">3. User Account (API Key bound)</span> - Check balance via API</li>
                </ul>
              </div>
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4 flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-emerald-400 font-medium">Correct Way to Check</p>
                  <p className="text-gray-300 text-sm mt-1">Check your balance through the Platform A website or API, not your on-chain wallet balance.</p>
                </div>
              </div>
            </div>
          ),
        },
      ],
    },
    {
      id: 'platform_c-guide',
      icon: <Shield className="w-5 h-5" />,
      title: 'Platform C Registration Guide',
      description: 'US CFTC-regulated prediction market',
      color: 'from-emerald-500 to-teal-600',
      items: [
        {
          question: 'What is Platform C?',
          answer: (
            <div className="space-y-3">
              <p>Platform C is the first CFTC (Commodity Futures Trading Commission) regulated legal prediction market exchange in the United States. Users can trade on outcomes of various events including economic data, weather, politics, and more.</p>
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4">
                <p className="text-emerald-400 font-medium">Key Advantages:</p>
                <ul className="mt-2 space-y-1 text-gray-300">
                  <li>- US CFTC regulated</li>
                  <li>- Funds are secure and protected</li>
                  <li>- Supports direct USD trading</li>
                  <li>- No crypto knowledge required</li>
                </ul>
              </div>
            </div>
          ),
        },
        {
          question: 'What are the registration requirements for Platform C?',
          answer: (
            <div className="space-y-4">
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-amber-400 font-medium">Important Restriction</p>
                  <p className="text-gray-300 text-sm mt-1">Platform C is only available to US residents. Non-US users cannot register.</p>
                </div>
              </div>
              <p>Registration requirements:</p>
              <ul className="space-y-2 text-gray-300">
                <li>- US citizen or permanent resident</li>
                <li>- At least 18 years old</li>
                <li>- Valid Social Security Number (SSN)</li>
                <li>- US address</li>
                <li>- US bank account</li>
              </ul>
            </div>
          ),
        },
        {
          question: 'How do I register a Platform C account?',
          answer: (
            <div className="space-y-4">
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-emerald-400 font-medium mb-2">Step 1: Visit the Website</p>
                <p>Go to <a href="https://platform_c.com" target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline">platform_c.com</a> and click "Sign Up".</p>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-emerald-400 font-medium mb-2">Step 2: Fill in Personal Information</p>
                <ul className="text-gray-300 space-y-1">
                  <li>- Name, date of birth</li>
                  <li>- Last 4 digits of SSN</li>
                  <li>- US address</li>
                  <li>- Phone number</li>
                </ul>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-emerald-400 font-medium mb-2">Step 3: Identity Verification</p>
                <p>Upload ID documents (driver's license or passport) for verification. Usually completed within 1-2 business days.</p>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-emerald-400 font-medium mb-2">Step 4: Link Bank Account</p>
                <p>Connect your US bank account via Plaid for deposits and withdrawals.</p>
              </div>
            </div>
          ),
        },
      ],
    },
    {
      id: 'platform_b-guide',
      icon: <Zap className="w-5 h-5" />,
      title: 'Platform B Registration Guide',
      description: 'AI Oracle prediction market on BNB Chain',
      color: 'from-blue-500 to-cyan-600',
      items: [
        {
          question: 'What is Platform B?',
          answer: (
            <div className="space-y-3">
              <p>Platform B (Platform B.Trade) is a prediction market platform built on BNB Chain (formerly Binance Smart Chain), using an AI Oracle to determine market outcomes.</p>
              <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4">
                <p className="text-blue-400 font-medium">Key Features:</p>
                <ul className="mt-2 space-y-1 text-gray-300">
                  <li>- Built on BNB Chain, low gas fees</li>
                  <li>- AI Oracle for automatic result determination</li>
                  <li>- Supports USDT/USDC and other tokens</li>
                  <li>- Has Token Launch feature</li>
                </ul>
              </div>
            </div>
          ),
        },
        {
          question: 'How do I register an Platform B account?',
          answer: (
            <div className="space-y-4">
              <p>Platform B uses Web3 wallet login, no traditional registration required:</p>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-blue-400 font-medium mb-2">Step 1: Prepare Your Wallet</p>
                <p>Install MetaMask or another wallet that supports BNB Chain, and add the BNB Chain network.</p>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-blue-400 font-medium mb-2">Step 2: Connect Wallet</p>
                <p>Visit <a href="https://platform_b.trade" target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline">platform_b.trade</a> and click "Connect Wallet".</p>
              </div>
              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-blue-400 font-medium mb-2">Step 3: Prepare Funds</p>
                <p>Have BNB (for gas fees) and USDT/USDC (for trading) in your wallet.</p>
              </div>
            </div>
          ),
        },
      ],
    },
    {
      id: 'common-questions',
      icon: <HelpCircle className="w-5 h-5" />,
      title: 'Common Questions',
      description: 'Frequently asked questions about prediction markets',
      color: 'from-amber-500 to-orange-600',
      items: [
        {
          question: 'What is a prediction market?',
          answer: (
            <div className="space-y-3">
              <p>A prediction market is a platform that allows users to trade on the outcomes of future events. Users can buy and sell "Yes" or "No" contracts, with prices reflecting the market's collective judgment on the probability of an event occurring.</p>
              <p>For example, in a market about "Will Candidate X win the election?":</p>
              <ul className="space-y-1 text-gray-300">
                <li>- If you think yes, buy Yes contracts</li>
                <li>- If you think no, buy No contracts</li>
                <li>- When the result is revealed, correct bets receive $1/share, wrong bets go to $0</li>
              </ul>
            </div>
          ),
        },
        {
          question: 'What are the risks of prediction market trading?',
          answer: (
            <div className="space-y-3">
              <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                <p className="text-red-400 font-medium mb-2">Main Risks:</p>
                <ul className="space-y-2 text-gray-300">
                  <li><span className="text-white">Market Risk</span> - Wrong predictions result in loss of principal</li>
                  <li><span className="text-white">Liquidity Risk</span> - Niche markets may have difficulty trading at expected prices</li>
                  <li><span className="text-white">Platform Risk</span> - Unregulated platforms may have exit scam risks</li>
                  <li><span className="text-white">Smart Contract Risk</span> - Blockchain platforms may have technical vulnerabilities</li>
                </ul>
              </div>
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-amber-400 font-medium">Investment Advice</p>
                  <p className="text-gray-300 text-sm mt-1">Only invest what you can afford to lose, do your research, and diversify.</p>
                </div>
              </div>
            </div>
          ),
        },
        {
          question: 'What is POLY520? How do I use it?',
          answer: (
            <div className="space-y-3">
              <p>POLY520 is a prediction market aggregation tool that helps you:</p>
              <ul className="space-y-2 text-gray-300">
                <li>- <span className="text-white">Aggregate Multiple Platforms</span> - Browse Platform A, Platform C, Platform B, Platform D in one place</li>
                <li>- <span className="text-white">Cross-Platform Comparison</span> - Discover price differences for the same event</li>
                <li>- <span className="text-white">Smart Money Tracking</span> - Monitor large trades and whale movements</li>
                <li>- <span className="text-white">Arbitrage Radar</span> - Automatically find arbitrage opportunities</li>
                <li>- <span className="text-white">Sim Trading</span> - Practice trading strategies without real money</li>
              </ul>
              <div className="bg-indigo-500/10 border border-indigo-500/30 rounded-lg p-4 flex items-start gap-3">
                <BookOpen className="w-5 h-5 text-indigo-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-indigo-400 font-medium">Getting Started</p>
                  <p className="text-gray-300 text-sm mt-1">No registration required to browse market data. To use sim trading, login with wallet or register an account.</p>
                </div>
              </div>
            </div>
          ),
        },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-[#0A0A0F]">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#0A0A0F]/95 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link
              to="/markets"
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="text-xl font-bold text-white">{t.nav.faq || 'FAQ'}</h1>
              <p className="text-sm text-gray-500">
                {language === 'zh' ? '常见问题与平台指南' : 'Frequently Asked Questions & Platform Guides'}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-5xl mx-auto px-4 py-8">
        {/* Intro */}
        <div className="mb-8 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 mb-4">
            <HelpCircle className="w-8 h-8 text-white" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">
            {language === 'zh' ? '预测市场入门指南' : 'Prediction Market Getting Started Guide'}
          </h2>
          <p className="text-gray-400 max-w-2xl mx-auto">
            {language === 'zh'
              ? '了解如何在各大预测市场平台注册、充值和交易。无论你是新手还是有经验的交易者，这里都有你需要的信息。'
              : 'Learn how to register, deposit, and trade on major prediction market platforms. Whether you\'re a beginner or experienced trader, find the information you need here.'}
          </p>
        </div>

        {/* FAQ Sections */}
        <div className="space-y-4">
          {faqSections.map((section) => (
            <div
              key={section.id}
              className="bg-white/5 rounded-2xl border border-white/10 overflow-hidden"
            >
              {/* Section Header */}
              <button
                onClick={() => toggleSection(section.id)}
                className="w-full px-6 py-5 flex items-center gap-4 hover:bg-white/5 transition-colors"
              >
                <div className={cn(
                  'w-12 h-12 rounded-xl flex items-center justify-center bg-gradient-to-br',
                  section.color
                )}>
                  {section.icon}
                </div>
                <div className="flex-1 text-left">
                  <h3 className="text-lg font-semibold text-white">{section.title}</h3>
                  <p className="text-sm text-gray-400">{section.description}</p>
                </div>
                <div className="text-gray-400">
                  {expandedSection === section.id ? (
                    <ChevronDown className="w-5 h-5" />
                  ) : (
                    <ChevronRight className="w-5 h-5" />
                  )}
                </div>
              </button>

              {/* Section Content */}
              <AnimatePresence>
                {expandedSection === section.id && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="px-6 pb-6 space-y-3">
                      {section.items.map((item, index) => {
                        const itemKey = `${section.id}-${index}`;
                        const isExpanded = expandedItems.has(itemKey);

                        return (
                          <div
                            key={index}
                            className="bg-white/5 rounded-xl border border-white/10 overflow-hidden"
                          >
                            <button
                              onClick={() => toggleItem(itemKey)}
                              className="w-full px-5 py-4 flex items-center justify-between hover:bg-white/5 transition-colors"
                            >
                              <span className="text-white font-medium text-left pr-4">
                                {item.question}
                              </span>
                              <ChevronDown
                                className={cn(
                                  'w-5 h-5 text-gray-400 transition-transform flex-shrink-0',
                                  isExpanded && 'rotate-180'
                                )}
                              />
                            </button>
                            <AnimatePresence>
                              {isExpanded && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.2 }}
                                  className="overflow-hidden"
                                >
                                  <div className="px-5 pb-5 text-gray-300 text-sm leading-relaxed">
                                    {item.answer}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>

        {/* Bottom CTA */}
        <div className="mt-12 text-center">
          <p className="text-gray-400 mb-4">
            {language === 'zh'
              ? '还有其他问题？欢迎在社区中提问'
              : 'Have other questions? Feel free to ask in our community'}
          </p>
          <div className="flex items-center justify-center gap-4">
            <Link
              to="/markets"
              className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl transition-colors flex items-center gap-2"
            >
              <Wallet className="w-4 h-4" />
              {language === 'zh' ? '开始探索市场' : 'Explore Markets'}
            </Link>
            <span
              className="px-6 py-3 bg-white/10 text-white font-medium rounded-xl flex items-center gap-2 cursor-default"
            >
              <ExternalLink className="w-4 h-4" />
              {language === 'zh' ? '加入社区' : 'Join Community'}
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
