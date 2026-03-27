/**
 * Reown AppKit 配置
 * 钱包登录支持 BSC 链
 */
import { createAppKit } from '@reown/appkit/react';
import { EthersAdapter } from '@reown/appkit-adapter-ethers';
import { defineChain } from '@reown/appkit/networks';

// BSC Mainnet definition
const bscMainnet = defineChain({
  id: 56,
  caipNetworkId: 'eip155:56',
  chainNamespace: 'eip155',
  name: 'BNB Smart Chain',
  nativeCurrency: {
    decimals: 18,
    name: 'BNB',
    symbol: 'BNB',
  },
  rpcUrls: {
    default: {
      http: ['https://bsc-dataseed.binance.org/'],
    },
  },
  blockExplorers: {
    default: { name: 'BscScan', url: 'https://bscscan.com' },
  },
});

// Reown Project ID
const projectId = 'ff0ff3c6373af8a09c7cb958e6312eac';

// 元数据
const metadata = {
  name: 'POLY520',
  description: '预测市场聚合平台',
  url: 'https://demo.example.com',
  icons: ['https://demo.example.com/logo.png'],
};

// 创建 AppKit 实例
createAppKit({
  adapters: [new EthersAdapter()],
  networks: [bscMainnet],
  metadata,
  projectId,
  features: {
    analytics: false,
  },
  // 强制显示钱包选择界面，不自动连接到检测到的单一钱包
  allWallets: 'SHOW',
  featuredWalletIds: [
    'c57ca95b47569778a828d19178114f4db188b89b763c899ba0be274e97267d96', // MetaMask
    '4622a2b2d6af1c9844944291e5e7351a6aa24cd7b23099efac1b2fd875da31a0', // Trust Wallet
    '8a0ee50d1f22f6651afcae7eb4253e52a3310b90af5daef78a8c4929a9bb99d4', // Binance Web3 Wallet
  ],
  themeMode: 'dark',
  themeVariables: {
    '--w3m-accent': '#6366f1',
    '--w3m-color-mix': '#6366f1',
    '--w3m-color-mix-strength': 20,
    '--w3m-border-radius-master': '8px',
    '--w3m-z-index': 100,
  },
});

export { bscMainnet };
