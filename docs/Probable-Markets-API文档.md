# Platform E Markets API 完整文档

> 本文档整理自 [Platform E Markets 开发者文档](https://developer.platform_e.markets)，包含所有 API 接口说明、SDK 使用指南及相关参考资料。
> 
> 文档中的 API 术语、参数名称、代码示例保留英文原文，说明文字尽可能使用中文。

---

## 目录

### 通用文档

- [API 概览 (API Overview)](#api-概览-api-overview)
- [Orderbook 完整指南 (Orderbook Complete Guide)](#orderbook-完整指南-orderbook-complete-guide)
- [Orderbook EOA 指南 (Orderbook EOA Guide)](#orderbook-eoa-指南-orderbook-eoa-guide)

### TypeScript SDK

- [概览 (Overview)](#概览-overview)
- [安装 (Installation)](#安装-installation)
- [快速开始 (Quick Start)](#快速开始-quick-start)
- [订单 (Orders)](#订单-orders)
- [费用 (Fees)](#费用-fees)
- [市场数据 (Market Data)](#市场数据-market-data)
- [持仓 (Positions)](#持仓-positions)
- [WebSocket](#websocket)
- [代理钱包 (Proxy Wallet)](#代理钱包-proxy-wallet)

### Market Public API (市场公开 API)

- [概览 (Overview)](#概览-overview)
- [事件 (Events)](#事件-events)
- [市场 (Markets)](#市场-markets)
- [搜索 (Search)](#搜索-search)
- [标签 (Tags)](#标签-tags)

### Orderbook API (订单簿 API)

- [概览 (Overview)](#概览-overview)
- [入门指南 (Getting Started)](#入门指南-getting-started)
- [代理钱包 (Proxy Wallet)](#代理钱包-proxy-wallet)
- [Token 授权 (Token Approvals)](#token-授权-token-approvals)
- [身份验证 (Authentication)](#身份验证-authentication)
- [API 密钥 (API Keys)](#api-密钥-api-keys)
- [订单 (Orders)](#订单-orders)
- [订单簿 (Orderbook)](#订单簿-orderbook)
- [交易 (Trades)](#交易-trades)
- [数据 (Data)](#数据-data)

---

# 第一部分: 通用文档

---

## API 概览 (API Overview)

# API Overview


Welcome to the Platform E API documentation. Our platform provides a comprehensive set of APIs for building prediction market applications.


## Available Services


### Market Public API


Public API for accessing market and event information. No authentication required for most endpoints.


**Base URL:** `https://market-api.platform_e.markets`

**Features:**

- Browse events and markets
- Search functionality
- Tag management


### Orderbook API


Comprehensive API for trading, authentication, and data access.


**Base URL:** `https://api.platform_e.markets`

**Features:**

- Authentication (L1, L2)
- API key management
- Order management
- Orderbook data (prices, order books, historical data)
- Trade history and user data


## Getting Started


- Choose the API service that fits your needs
- Review the authentication requirements
- Check the endpoint documentation
- Start building!


## Authentication


Different APIs use different authentication methods:


- **Market Public API**: All endpoints are public, no authentication required
- **Orderbook API**: Multi-level authentication (L1, L2) with API keys


See each API's documentation for detailed authentication instructions.

---

## Orderbook 完整指南 (Orderbook Complete Guide)

# Orderbook Complete Guide (Proxy Wallet)


This comprehensive guide walks you through the complete process of interacting with Platform E Markets orderbook using a proxy wallet (Gnosis Safe). This step-by-step tutorial covers all prerequisites, setup, and the complete order placement flow.


**Alternative Flow:** If you prefer to use your EOA wallet directly without creating a proxy wallet, see the [Orderbook EOA Guide](/api/orderbook-eoa-guide) for a simpler integration flow.


## Overview


This guide provides a complete walkthrough for integrating with Platform E Markets orderbook, starting from scratch with just an EOA wallet. You'll learn how to:


- **Create a Proxy Wallet** - Set up a Gnosis Safe smart contract wallet derived from your EOA
- **Approve Tokens** - Grant spending allowances for USDT and CTF tokens
- **Deposit USDT** - Transfer USDT to your proxy wallet
- **Create API Key** - Generate API credentials for authenticated requests
- **Create and Sign Order** - Build an EIP-712 signed order
- **Submit Order** - Send the order to the API with L2 authentication


**Note:** This guide references the implementation in `clob-examples`. For complete working code, see the [clob-examples repository](https://github.com/0xplatform_e/clob-examples).


---


## Prerequisites


- An EOA wallet with:

BNB for transaction fees
- USDT for trading (will be deposited to proxy wallet)


- Access to a BSC RPC endpoint
- Node.js/Bun environment with `viem` and `@safe-global/protocol-kit` installed


## Contract Addresses


```
const PROXY_FACTORY_ADDRESS = '0xB99159aBF0bF59a512970586F38292f8b9029924';
const USDT_ADDRESS = '0x55d398326f99059fF775485246999027B3197955';
const CTF_TOKEN_ADDRESS = '0x364d05055614B506e2b9A287E4ac34167204cA83';
const CTF_EXCHANGE_ADDRESS = '0xF99F5367ce708c66F0860B77B4331301A5597c86';
const CHAIN_ID = 56; // BSC Mainnet
```


---


## Step 1: Create Proxy Wallet


The proxy wallet is a Gnosis Safe smart contract wallet that acts as the `maker` for your orders. It's deterministically derived from your EOA address.


### 1.1 Check if Proxy Exists


First, check if a proxy wallet already exists for your EOA:


```
import { getContract } from 'viem';
import { PROXY_FACTORY_ADDRESS, PROXY_FACTORY_ABI } from './config';
 
async function checkProxyExists(userAddress: `0x${string}`) {
  const proxyFactory = getContract({
    address: PROXY_FACTORY_ADDRESS,
    abi: PROXY_FACTORY_ABI,
    client: publicClient,
  });
 
  const proxyAddress = await proxyFactory.read.computeProxyAddress([userAddress]);
  
  // Check if proxy is deployed
  const code = await publicClient.getBytecode({ address: proxyAddress });
  const exists = code !== undefined && code !== '0x';
 
  return { exists, address: proxyAddress };
}
```


### 1.2 Create Proxy Wallet


If the proxy doesn't exist, create it with an EIP-712 signature:


```
import { PROXY_FACTORY_ABI } from './config';
 
async function createProxyWallet(
  userAddress: `0x${string}`,
  walletClient: WalletClient
): Promise {
  const proxyFactory = getContract({
    address: PROXY_FACTORY_ADDRESS,
    abi: PROXY_FACTORY_ABI,
    client: { public: publicClient, wallet: walletClient },
  });
 
  // Get computed proxy address
  const proxyAddress = await proxyFactory.read.computeProxyAddress([userAddress]);
 
  // Generate EIP-712 signature for CreateProxy
  const paymentToken = '0x0000000000000000000000000000000000000000';
  const payment = 0n;
  const paymentReceiver = '0x0000000000000000000000000000000000000000';
 
  const domain = {
    name: 'Platform E Contract Proxy Factory',
    chainId: 56,
    verifyingContract: PROXY_FACTORY_ADDRESS,
  };
 
  const types = {
    CreateProxy: [
      { name: 'paymentToken', type: 'address' },
      { name: 'payment', type: 'uint256' },
      { name: 'paymentReceiver', type: 'address' },
    ],
  };
 
  const message = { paymentToken, payment, paymentReceiver };
  const signature = await walletClient.signTypedData({
    domain,
    types,
    primaryType: 'CreateProxy',
    message,
  });
 
  // Parse signature into v, r, s
  const r = `0x${signature.slice(2, 66)}` as `0x${string}`;
  const s = `0x${signature.slice(66, 130)}` as `0x${string}`;
  let v = parseInt(signature.slice(130, 132), 16);
  if (v  {
  const eoaAddress = walletClient.account.address;
  const MSG_TO_SIGN = "This message attests that I control the given wallet";
 
  const domain = {
    name: 'ClobAuthDomain',
    version: '1',
    chainId: chainId,
  };
 
  const types = {
    ClobAuth: [
      { name: 'address', type: 'address' },
      { name: 'timestamp', type: 'string' },
      { name: 'nonce', type: 'uint256' },
      { name: 'message', type: 'string' },
    ],
  };
 
  const message = {
    address: eoaAddress,
    timestamp: timestamp.toString(),
    nonce: nonce,
    message: MSG_TO_SIGN,
  };
 
  return await walletClient.signTypedData({
    domain,
    types,
    primaryType: 'ClobAuth',
    message,
  });
}
```


### 4.2 Get Nonce and Create API Key


```
import axios from 'axios';
 
async function createApiKey(walletClient: WalletClient): Promise {
  const eoaAddress = walletClient.account.address;
  const timestamp = Math.floor(Date.now() / 1000);
  
  // Get nonce (optional, can use 0)
  const nonce = 0;
  
  // Build signature
  const signature = await buildL1Signature(
    walletClient,
    CHAIN_ID,
    timestamp,
    nonce
  );
 
  // Create API key
  const response = await axios.post(
    `https://api.platform_e.markets/public/api/v1/auth/api-key/${CHAIN_ID}`,
    {},
    {
      headers: {
        prob_address: eoaAddress,
        prob_signature: signature,
        prob_timestamp: timestamp.toString(),
        prob_nonce: nonce.toString(),
      },
    }
  );
 
  return {
    key: response.data.apiKey,
    secret: response.data.secret,
    passphrase: response.data.passphrase,
  };
}
```


**Important:** Store the `secret` and `passphrase` securely. They cannot be retrieved later.


---


## Step 5: Create and Sign Order


Orders are created using EIP-712 typed data signing. The order structure includes maker (proxy wallet), signer (EOA), token ID, amounts, and other parameters.


### 5.1 Build Order Data


```
import { parseUnits } from 'viem';
 
interface UserOrder {
  tokenID: string;
  price: number;
  size: number;
  side: 0 | 1; // 0 = BUY, 1 = SELL
  feeRateBps?: number; // Max taker fee in basis points (175-1000)
  nonce?: number;
}
 
// Helper functions for rounding
function roundDown(num: number, decimals: number): number {
  if (decimalPlaces(num)  roundConfig.amount) {
      rawMakerAmt = roundUp(rawMakerAmt, roundConfig.amount + 4);
      if (decimalPlaces(rawMakerAmt) > roundConfig.amount) {
        rawMakerAmt = roundDown(rawMakerAmt, roundConfig.amount);
      }
    }
    
    return { rawMakerAmt, rawTakerAmt };
  } else { // SELL
    const rawMakerAmt = roundDown(size, roundConfig.size);
    let rawTakerAmt = rawMakerAmt * rawPrice;
    
    if (decimalPlaces(rawTakerAmt) > roundConfig.amount) {
      rawTakerAmt = roundUp(rawTakerAmt, roundConfig.amount + 4);
      if (decimalPlaces(rawTakerAmt) > roundConfig.amount) {
        rawTakerAmt = roundDown(rawTakerAmt, roundConfig.amount);
      }
    }
    
    return { rawMakerAmt, rawTakerAmt };
  }
}
 
function buildOrderData(
  userOrder: UserOrder,
  eoaAddress: string,
  proxyAddress: string,
  tickSize: '0.01' | '0.1' | '0.001' | '0.0001'
): {
  maker: string;
  signer: string;
  tokenId: string;
  makerAmount: string;
  takerAmount: string;
  side: number;
  feeRateBps: string;
  nonce: string;
  expiration: string;
  signatureType: number;
} {
  // Calculate raw amounts based on side
  const { rawMakerAmt, rawTakerAmt } = calculateOrderAmounts(
    userOrder.side,
    userOrder.size,
    userOrder.price,
    tickSize
  );
 
  const makerAmount = parseUnits(
    rawMakerAmt.toString(),
    18 // USDT decimals
  ).toString();
 
  const takerAmount = parseUnits(
    rawTakerAmt.toString(),
    18
  ).toString();
 
  const feeRateBps = userOrder.feeRateBps ?? 175;
  if (feeRateBps  1000) {
    throw new Error('feeRateBps must be between 175 and 1000 (inclusive)');
  }
 
  return {
    maker: proxyAddress, // Use proxy wallet as maker
    signer: eoaAddress,  // Use EOA as signer
    tokenId: userOrder.tokenID,
    makerAmount,
    takerAmount,
    side: userOrder.side,
    feeRateBps: feeRateBps.toString(),
    nonce: (userOrder.nonce || 0).toString(),
    expiration: '0', // 0 = no expiration
    signatureType: 1, // PROB_GNOSIS_SAFE
  };
}
```


### 5.2 Sign Order with EIP-712


```
async function signOrder(
  orderData: ReturnType,
  walletClient: WalletClient,
  salt: string
): Promise {
  const domain = {
    name: 'Platform E CTF Exchange',
    version: '1',
    chainId: CHAIN_ID,
    verifyingContract: CTF_EXCHANGE_ADDRESS,
  };
 
  const types = {
    Order: [
      { name: 'salt', type: 'uint256' },
      { name: 'maker', type: 'address' },
      { name: 'signer', type: 'address' },
      { name: 'taker', type: 'address' },
      { name: 'tokenId', type: 'uint256' },
      { name: 'makerAmount', type: 'uint256' },
      { name: 'takerAmount', type: 'uint256' },
      { name: 'expiration', type: 'uint256' },
      { name: 'nonce', type: 'uint256' },
      { name: 'feeRateBps', type: 'uint256' },
      { name: 'side', type: 'uint8' },
      { name: 'signatureType', type: 'uint8' },
    ],
  };
 
  const taker = '0x0000000000000000000000000000000000000000';
  const message = {
    salt: BigInt(salt),
    maker: orderData.maker as `0x${string}`,
    signer: orderData.signer as `0x${string}`,
    taker: taker as `0x${string}`,
    tokenId: BigInt(orderData.tokenId),
    makerAmount: BigInt(orderData.makerAmount),
    takerAmount: BigInt(orderData.takerAmount),
    expiration: BigInt(orderData.expiration),
    nonce: BigInt(orderData.nonce),
    feeRateBps: BigInt(orderData.feeRateBps),
    side: orderData.side,
    signatureType: orderData.signatureType,
  };
 
  return await walletClient.signTypedData({
    domain,
    types,
    primaryType: 'Order',
    message,
  });
}
```


---


## Step 6: Submit Order to API


Finally, submit the signed order to the API using L2 authentication (HMAC signature).


### 6.1 Build L2 HMAC Signature


```
import * as crypto from 'crypto';
 
function buildL2Signature(
  secret: string,
  timestamp: number,
  method: string,
  path: string,
  body: string
): string {
  const message = `${timestamp}${method}${path}${body}`;
  const base64Secret = Buffer.from(secret, 'base64');
  const hmac = crypto.createHmac('sha256', base64Secret);
  const sig = hmac.update(message).digest('base64');
  
  // URL-safe base64 encoding
  return sig.replace(/\+/g, '-').replace(/\//g, '_');
}
```


### 6.2 Submit Order


```
async function submitOrder(
  signedOrder: {
    salt: string;
    maker: string;
    signer: string;
    taker: string;
    tokenId: string;
    makerAmount: string;
    takerAmount: string;
    side: number;
    expiration: string;
    nonce: string;
    feeRateBps: string;
    signatureType: number;
    signature: string;
  },
  apiKey: string,
  secret: string,
  passphrase: string,
  eoaAddress: string
) {
  const requestBody = {
    deferExec: true,
    order: {
      salt: signedOrder.salt,
      maker: signedOrder.maker,
      signer: signedOrder.signer,
      taker: signedOrder.taker,
      tokenId: signedOrder.tokenId,
      makerAmount: signedOrder.makerAmount,
      takerAmount: signedOrder.takerAmount,
      side: signedOrder.side === 0 ? 'BUY' : 'SELL',
      expiration: signedOrder.expiration,
      nonce: signedOrder.nonce,
      feeRateBps: signedOrder.feeRateBps,
      signatureType: signedOrder.signatureType,
      signature: signedOrder.signature,
    },
    owner: signedOrder.maker, // Proxy wallet address
    orderType: 'GTC', // Good Till Cancel
  };
 
  const timestamp = Math.floor(Date.now() / 1000);
  const method = 'POST';
  const path = `/public/api/v1/order/${CHAIN_ID}`;
  const bodyString = JSON.stringify(requestBody);
 
  const signature = buildL2Signature(secret, timestamp, method, path, bodyString);
 
  const response = await axios.post(
    `https://api.platform_e.markets${path}`,
    requestBody,
    {
      headers: {
        'Content-Type': 'application/json',
        prob_address: eoaAddress, // Use EOA address for authentication
        prob_signature: signature,
        prob_timestamp: timestamp.toString(),
        prob_api_key: apiKey,
        prob_passphrase: passphrase,
      },
    }
  );
 
  return response.data;
}
```


---


## Complete Example


Here's a complete example that ties everything together:


```
async function placeOrderFromEOA(
  walletClient: WalletClient,
  tokenId: string,
  price: number,
  size: number,
  side: 0 | 1
) {
  const eoaAddress = walletClient.account.address;
 
  // Step 1: Create or get proxy wallet
  const { exists, address: proxyAddress } = await checkProxyExists(eoaAddress);
  if (!exists) {
    await createProxyWallet(eoaAddress, walletClient);
  }
 
  // Step 2: Approve tokens
  const approvals = await checkApprovals(proxyAddress);
  if (approvals.needsUSDTForCTFToken || 
      approvals.needsUSDTForExchange || 
      approvals.needsCTFTokenForExchange) {
    await approveTokens(proxyAddress, privateKey);
  }
 
  // Step 3: Ensure USDT balance (user should deposit manually)
  // Check balance and prompt user if needed
 
  // Step 4: Create API key
  const apiKey = await createApiKey(walletClient);
 
  // Step 5: Create and sign order
  const userOrder: UserOrder = {
    tokenID: tokenId,
    price,
    size,
    side,
    feeRateBps: 175,
    nonce: 0,
  };
 
  const orderData = buildOrderData(userOrder, eoaAddress, proxyAddress, '0.01');
  const salt = `${Math.round(Math.random() * Date.now())}`;
  const signature = await signOrder(orderData, walletClient, salt);
 
  const signedOrder = {
    ...orderData,
    salt,
    taker: '0x0000000000000000000000000000000000000000',
    signature,
  };
 
  // Step 6: Submit order
  const result = await submitOrder(
    signedOrder,
    apiKey.key,
    apiKey.secret,
    apiKey.passphrase,
    eoaAddress
  );
 
  console.log('Order placed:', result);
  return result;
}
```


---


## Key Points to Remember


- **Address Usage:**

**Authentication headers (`prob_address`)**: Always use your **EOA address**
- **Order `maker` field**: Use your **proxy wallet address**
- **Order `signer` field**: Use your **EOA address** (signs the order)
- **Order `owner` field**: Use your **proxy wallet address**


- **Signature Types:**

L1 authentication: EIP-712 signature with EOA
- Order signing: EIP-712 signature with EOA (signatureType = 1 for PROB_GNOSIS_SAFE)
- L2 API requests: HMAC-SHA256 signature with API secret


- **Token Approvals:**

All approvals are executed through the proxy wallet (Gnosis Safe)
- Approvals can be batched in a single Safe transaction


- **Order Parameters:**

`tickSize`: Determines price precision ('0.01', '0.1', '0.001', or '0.0001')
- `deferExec`: Set to `true` to defer execution
- `feeRateBps`: Max taker fee in basis points (175-1000)
- `orderType`: 'GTC' (Good Till Cancel) or 'IOC' (Immediate Or Cancel)


---


## Next Steps


- [Orderbook API Overview](/api/orderbook-api/overview) - Complete API reference
- [Orders API](/api/orderbook-api/orders) - Order management endpoints
- [Proxy Wallet Guide](/api/orderbook-api/proxy-wallet) - Detailed proxy wallet documentation
- [Authentication Guide](/api/orderbook-api/authentication) - Authentication details

---

## Orderbook EOA 指南 (Orderbook EOA Guide)

# Complete Guide: Orderbook Integration with EOA Wallet


This comprehensive guide walks you through the complete process of interacting with Platform E Markets orderbook using your EOA (Externally Owned Account) wallet directly, without creating a proxy wallet. This is a simpler flow that uses your wallet directly for all operations.


## Overview


This guide provides a complete walkthrough for integrating with Platform E Markets orderbook using your EOA wallet directly. You'll learn how to:


- **Approve Tokens** - Grant spending allowances for USDT and CTF tokens directly from your EOA
- **Check Balance** - Verify your EOA has sufficient USDT
- **Create API Key** - Generate API credentials for authenticated requests
- **Create and Sign Order** - Build an EIP-712 signed order with EOA signature
- **Submit Order** - Send the order to the API with L2 authentication


**Note:** This guide references the implementation in `clob-examples`. For complete working code, see the [clob-examples repository](https://github.com/0xplatform_e/clob-examples). Run `bun run index-eoa.ts` to execute the EOA flow.


---


## Prerequisites


- An EOA wallet with:

BNB for transaction fees
- USDT for trading (in your EOA wallet)


- Access to a BSC RPC endpoint
- Node.js/Bun environment with `viem` installed


**Key Difference:** Unlike the proxy wallet flow, this guide uses your EOA directly - no proxy wallet creation needed!


## Contract Addresses


```
const USDT_ADDRESS = '0x55d398326f99059fF775485246999027B3197955';
const CTF_TOKEN_ADDRESS = '0x364d05055614B506e2b9A287E4ac34167204cA83';
const CTF_EXCHANGE_ADDRESS = '0xF99F5367ce708c66F0860B77B4331301A5597c86';
const CHAIN_ID = 56; // BSC Mainnet
```


---


## Step 1: Approve Tokens


Unlike the proxy wallet flow, token approvals are done directly from your EOA using standard ERC20/ERC1155 transactions. You need three approvals:


- **USDT → CTF Token Contract** (for splitting/merging positions)
- **USDT → CTF Exchange** (for trading)
- **CTF Tokens → CTF Exchange** (for trading)


### 1.1 Check Existing Approvals


```
import { maxUint256 } from 'viem';
import { getContract } from 'viem';
import { ERC20_ABI, ERC1155_ABI } from './config';
 
async function checkAllApprovals(eoaAddress: `0x${string}`) {
  const results = await publicClient.multicall({
    contracts: [
      {
        address: USDT_ADDRESS,
        abi: ERC20_ABI,
        functionName: 'allowance',
        args: [eoaAddress, CTF_TOKEN_ADDRESS],
      },
      {
        address: USDT_ADDRESS,
        abi: ERC20_ABI,
        functionName: 'allowance',
        args: [eoaAddress, CTF_EXCHANGE_ADDRESS],
      },
      {
        address: CTF_TOKEN_ADDRESS,
        abi: ERC1155_ABI,
        functionName: 'isApprovedForAll',
        args: [eoaAddress, CTF_EXCHANGE_ADDRESS],
      },
    ],
  });
 
  return {
    needsUSDTForCTFToken: results[0].status === 'success' && results[0].result  {
  const eoaAddress = walletClient.account.address;
  const MSG_TO_SIGN = "This message attests that I control the given wallet";
 
  const domain = {
    name: 'ClobAuthDomain',
    version: '1',
    chainId: chainId,
  };
 
  const types = {
    ClobAuth: [
      { name: 'address', type: 'address' },
      { name: 'timestamp', type: 'string' },
      { name: 'nonce', type: 'uint256' },
      { name: 'message', type: 'string' },
    ],
  };
 
  const message = {
    address: eoaAddress,
    timestamp: timestamp.toString(),
    nonce: nonce,
    message: MSG_TO_SIGN,
  };
 
  return await walletClient.signTypedData({
    domain,
    types,
    primaryType: 'ClobAuth',
    message,
  });
}
```


### 3.2 Create API Key


```
import axios from 'axios';
 
async function createApiKey(walletClient: WalletClient): Promise {
  const eoaAddress = walletClient.account.address;
  const timestamp = Math.floor(Date.now() / 1000);
  const nonce = 0;
  
  const signature = await buildL1Signature(
    walletClient,
    CHAIN_ID,
    timestamp,
    nonce
  );
 
  const response = await axios.post(
    `https://api.platform_e.markets/public/api/v1/auth/api-key/${CHAIN_ID}`,
    {},
    {
      headers: {
        prob_address: eoaAddress,
        prob_signature: signature,
        prob_timestamp: timestamp.toString(),
        prob_nonce: nonce.toString(),
      },
    }
  );
 
  return {
    key: response.data.apiKey,
    secret: response.data.secret,
    passphrase: response.data.passphrase,
  };
}
```


---


## Step 4: Create and Sign Order


Orders are created using EIP-712 typed data signing. For EOA wallets, the key difference is:


- **Signature Type**: `SignatureType.EOA` (instead of `PROB_GNOSIS_SAFE`)
- **Maker**: Your EOA address (same as signer)
- **Signer**: Your EOA address


### 4.1 Build Order Data


```
import { parseUnits } from 'viem';
 
interface UserOrder {
  tokenID: string;
  price: number;
  size: number;
  side: 0 | 1; // 0 = BUY, 1 = SELL
  feeRateBps?: number; // Max taker fee in basis points (175-1000)
  nonce?: number;
}
 
function buildOrderData(
  userOrder: UserOrder,
  eoaAddress: string,
  tickSize: '0.01' | '0.1' | '0.001' | '0.0001'
): {
  maker: string;
  signer: string;
  tokenId: string;
  makerAmount: string;
  takerAmount: string;
  side: number;
  feeRateBps: string;
  nonce: string;
  expiration: string;
  signatureType: number;
} {
  // Calculate raw amounts (same as proxy wallet flow)
  const { rawMakerAmt, rawTakerAmt } = calculateOrderAmounts(
    userOrder.side,
    userOrder.size,
    userOrder.price,
    tickSize
  );
 
  const makerAmount = parseUnits(rawMakerAmt.toString(), 18).toString();
  const takerAmount = parseUnits(rawTakerAmt.toString(), 18).toString();
 
  const feeRateBps = userOrder.feeRateBps ?? 175;
  if (feeRateBps  1000) {
    throw new Error('feeRateBps must be between 175 and 1000 (inclusive)');
  }
 
  return {
    maker: eoaAddress, // EOA is both maker and signer
    signer: eoaAddress, // EOA signs the order
    tokenId: userOrder.tokenID,
    makerAmount,
    takerAmount,
    side: userOrder.side,
    feeRateBps: feeRateBps.toString(),
    nonce: (userOrder.nonce || 0).toString(),
    expiration: '0',
    signatureType: 0, // SignatureType.EOA
  };
}
```


### 4.2 Sign Order with EIP-712


```
async function signOrder(
  orderData: ReturnType,
  walletClient: WalletClient,
  salt: string
): Promise {
  const domain = {
    name: 'Platform E CTF Exchange',
    version: '1',
    chainId: CHAIN_ID,
    verifyingContract: CTF_EXCHANGE_ADDRESS,
  };
 
  const types = {
    Order: [
      { name: 'salt', type: 'uint256' },
      { name: 'maker', type: 'address' },
      { name: 'signer', type: 'address' },
      { name: 'taker', type: 'address' },
      { name: 'tokenId', type: 'uint256' },
      { name: 'makerAmount', type: 'uint256' },
      { name: 'takerAmount', type: 'uint256' },
      { name: 'expiration', type: 'uint256' },
      { name: 'nonce', type: 'uint256' },
      { name: 'feeRateBps', type: 'uint256' },
      { name: 'side', type: 'uint8' },
      { name: 'signatureType', type: 'uint8' },
    ],
  };
 
  const taker = '0x0000000000000000000000000000000000000000';
  const message = {
    salt: BigInt(salt),
    maker: orderData.maker as `0x${string}`,
    signer: orderData.signer as `0x${string}`,
    taker: taker as `0x${string}`,
    tokenId: BigInt(orderData.tokenId),
    makerAmount: BigInt(orderData.makerAmount),
    takerAmount: BigInt(orderData.takerAmount),
    expiration: BigInt(orderData.expiration),
    nonce: BigInt(orderData.nonce),
    feeRateBps: BigInt(orderData.feeRateBps),
    side: orderData.side,
    signatureType: orderData.signatureType,
  };
 
  return await walletClient.signTypedData({
    domain,
    types,
    primaryType: 'Order',
    message,
  });
}
```


---


## Step 5: Submit Order to API


Submit the signed order to the API using L2 authentication. The key difference is passing `accountType: 'eoa'` in the API request.


### 5.1 Build L2 HMAC Signature


```
import * as crypto from 'crypto';
 
function buildL2Signature(
  secret: string,
  timestamp: number,
  method: string,
  path: string,
  body: string
): string {
  const message = `${timestamp}${method}${path}${body}`;
  const base64Secret = Buffer.from(secret, 'base64');
  const hmac = crypto.createHmac('sha256', base64Secret);
  const sig = hmac.update(message).digest('base64');
  
  // URL-safe base64 encoding
  return sig.replace(/\+/g, '-').replace(/\//g, '_');
}
```


### 5.2 Submit Order


```
async function submitOrder(
  signedOrder: {
    salt: string;
    maker: string;
    signer: string;
    taker: string;
    tokenId: string;
    makerAmount: string;
    takerAmount: string;
    side: number;
    expiration: string;
    nonce: string;
    feeRateBps: string;
    signatureType: number;
    signature: string;
  },
  apiKey: string,
  secret: string,
  passphrase: string,
  eoaAddress: string
) {
  const requestBody = {
    deferExec: true,
    order: {
      salt: signedOrder.salt,
      maker: signedOrder.maker,
      signer: signedOrder.signer,
      taker: signedOrder.taker,
      tokenId: signedOrder.tokenId,
      makerAmount: signedOrder.makerAmount,
      takerAmount: signedOrder.takerAmount,
      side: signedOrder.side === 0 ? 'BUY' : 'SELL',
      expiration: signedOrder.expiration,
      nonce: signedOrder.nonce,
      feeRateBps: signedOrder.feeRateBps,
      signatureType: signedOrder.signatureType,
      signature: signedOrder.signature,
    },
    owner: signedOrder.maker, // EOA address
    orderType: 'GTC',
  };
 
  const timestamp = Math.floor(Date.now() / 1000);
  const method = 'POST';
  const path = `/public/api/v1/order/${CHAIN_ID}`;
  const bodyString = JSON.stringify(requestBody);
 
  const signature = buildL2Signature(secret, timestamp, method, path, bodyString);
 
  const response = await axios.post(
    `https://api.platform_e.markets${path}`,
    requestBody,
    {
      headers: {
        'Content-Type': 'application/json',
        prob_address: eoaAddress,
        prob_signature: signature,
        prob_timestamp: timestamp.toString(),
        prob_api_key: apiKey,
        prob_passphrase: passphrase,
        prob_account_type: 'eoa', // Important: specify EOA account type
      },
    }
  );
 
  return response.data;
}
```


---


## Complete Example


Here's a complete example that ties everything together:


```
async function placeOrderFromEOA(
  walletClient: WalletClient,
  tokenId: string,
  price: number,
  size: number,
  side: 0 | 1
) {
  const eoaAddress = walletClient.account.address;
 
  // Step 1: Approve tokens
  const approvals = await checkAllApprovals(eoaAddress);
  if (approvals.needsUSDTForCTFToken || 
      approvals.needsUSDTForExchange || 
      approvals.needsCTFTokenForExchange) {
    await approveTokensEOA(eoaAddress);
  }
 
  // Step 2: Check USDT balance
  await checkUSDTBalanceEOA(eoaAddress);
 
  // Step 3: Create API key
  const apiKey = await createApiKey(walletClient);
 
  // Step 4: Create and sign order
  const userOrder: UserOrder = {
    tokenID: tokenId,
    price,
    size,
    side,
    feeRateBps: 175,
    nonce: 0,
  };
 
  const orderData = buildOrderData(userOrder, eoaAddress, '0.01');
  const salt = `${Math.round(Math.random() * Date.now())}`;
  const signature = await signOrder(orderData, walletClient, salt);
 
  const signedOrder = {
    ...orderData,
    salt,
    taker: '0x0000000000000000000000000000000000000000',
    signature,
  };
 
  // Step 5: Submit order
  const result = await submitOrder(
    signedOrder,
    apiKey.key,
    apiKey.secret,
    apiKey.passphrase,
    eoaAddress
  );
 
  console.log('Order placed:', result);
  return result;
}
```


---


## Key Differences from Proxy Wallet Flow


| Aspect | Proxy Wallet Flow | EOA Flow |
| --- | --- | --- |
| **Wallet Setup** | Create Gnosis Safe proxy wallet | Use EOA directly |
| **Token Approvals** | Via Safe transactions (batched) | Direct ERC20/ERC1155 transactions |
| **Order Maker** | Proxy wallet address | EOA address |
| **Order Signer** | EOA address | EOA address |
| **Signature Type** | `PROB_GNOSIS_SAFE` (1) | `EOA` (0) |
| **API Account Type** | Not specified (defaults to proxy) | `'eoa'` |
| **USDT Location** | Proxy wallet | EOA wallet |
| **Complexity** | Higher (Safe SDK required) | Lower (standard transactions) |


---


## Advantages of EOA Flow


- **Simpler Setup** - No proxy wallet creation needed
- **Lower Gas Costs** - Direct transactions are cheaper than Safe transactions
- **Faster Execution** - No need to wait for proxy wallet deployment
- **Direct Control** - Full control over your funds in your EOA


## When to Use EOA Flow


- You want a simpler integration without proxy wallet complexity
- You're comfortable managing funds directly in your EOA
- You want lower gas costs
- You don't need the additional security features of a Safe wallet


---


## Next Steps


- [Orderbook Complete Guide (Proxy Wallet)](/api/orderbook-complete-guide) - Guide for proxy wallet flow with additional security features
- [Orderbook API Overview](/api/orderbook-api/overview) - Complete API reference
- [TypeScript SDK](/api/orderbook-api/typescript-sdk) - SDK documentation
- [Authentication Guide](/api/orderbook-api/authentication) - Authentication details


---


## Choosing Between EOA and Proxy Wallet Flow

**Use EOA Flow if:**

- You want a simpler setup without proxy wallet complexity
- You prefer lower gas costs
- You're comfortable managing funds directly in your EOA
- You don't need Safe wallet features

**Use Proxy Wallet Flow if:**

- You want additional security features (multi-sig, recovery, etc.)
- You prefer to separate trading funds from your main EOA
- You need advanced Safe wallet capabilities
- You want to batch multiple transactions together

---

# 第二部分: TypeScript SDK

---

## 概览 (Overview)

# TypeScript SDK


The Platform E Markets TypeScript SDK (`@prob/clob`) provides a convenient way to interact with Platform E’s prediction market APIs, including order placement, market data, positions, and authenticated endpoints.


## Packages


The SDK is published as a monorepo with three main packages:


- `@prob/clob` — main client for CLOB + market APIs
- `@prob/core` — core utilities (exchange configs, ABIs, token ops)
- `@prob/types` — shared TypeScript types


## What you can build


- Place and manage orders (limit/market, cancel, open orders)
- Query markets/events, orderbooks, prices, and price history
- Query and manage positions (split/merge/redeem)
- Use authenticated endpoints (L1 wallet signature + L2 API key)
- Subscribe to stream data over WebSocket


## Next steps


- [Installation](/api/typescript-sdk/installation)
- [Quick Start](/api/typescript-sdk/quickstart)
- [Orders](/api/typescript-sdk/orders)
- [Fees](/api/typescript-sdk/fees)
- [Market Data](/api/typescript-sdk/market-data)
- [Positions](/api/typescript-sdk/positions)
- [WebSocket](/api/typescript-sdk/websocket)
- [Proxy Wallet](/api/typescript-sdk/proxy-wallet)

---

## 安装 (Installation)

# Installation


Install the SDK in your project:


```
# pnpm
pnpm add @prob/clob
 
# npm
npm install @prob/clob
 
# yarn
yarn add @prob/clob
```


## Imports


Most examples use:


```
import { createClobClient } from "@prob/clob";
```

---

## 快速开始 (Quick Start)

# Quick Start


Create a wallet client, then create the CLOB client. For authenticated methods, generate an API key once per client (it will be stored in the client instance).


```
import { createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bscTestnet } from "viem/chains";
import { createClobClient } from "@prob/clob";
 
const account = privateKeyToAccount("0x..." as `0x${string}`);
const wallet = createWalletClient({
  chain: bscTestnet,
  transport: http(),
  account,
});
 
const client = createClobClient({
  baseUrl: "https://api.platform_e.markets/public/api/v1",
  chainId: bscTestnet.id,
  wallet,
});
 
await client.generateApiKey();
```


## Basic usage (public)


```
const markets = await client.getMarkets({ eventId: "162" });
const orderbook = await client.getOrderBook({ tokenId: "..." });
```


## Basic usage (authenticated)


```
const positions = await client.getCurrentPositions({ eventId: "162" });
```

---

## 订单 (Orders)

# Orders


## Create and submit a limit order


```
import { LimitTimeInForce, OrderSide } from "@prob/clob";
 
const order = await client.createLimitOrder({
  tokenId: "...",
  price: 0.6,
  size: 100,
  side: OrderSide.Buy,
  timeInForce: LimitTimeInForce.GTC,
});
 
// Optional: override feeRateBps (max taker fee), in basis points.
// Must be between 175 and 1000 (inclusive). The SDK uses bigint here.
order.feeRateBps = 175n;
 
const { orderId } = await client.postOrder(order);
```


## Create and submit a market order


```
const marketOrder = await client.createMarketOrder({
  tokenId: "...",
  size: 100,
  side: OrderSide.Buy,
});
 
// Optional: override feeRateBps (max taker fee), in basis points.
// Must be between 175 and 1000 (inclusive). The SDK uses bigint here.
marketOrder.feeRateBps = 175n;
 
const feeAmount = calculateFee(marketOrder)
 
await client.postOrder(marketOrder);
```


## Read and cancel orders


```
const openOrders = await client.getOpenOrders({ eventId: "162" });
await client.cancelAllOrders({ eventId: "162" });
```

---

## 费用 (Fees)

# Fees


Please read the [Fees](https://docs.platform_e.markets/trade-on-platform_e/fees) page for more information about fees calculation.


## Fees Calculation


```
import { calculateFee } from '@prob/clob'
 
const limitOrder = await client.createLimitOrder({...})
const marketOrder = await client.createMarketOrder({...})
 
const feeAmount1 = client.calculateFee(limitOrder)
const feeAmount2 = client.calculateFee(marketOrder, pricePerShare)
```

---

## 市场数据 (Market Data)

# Market Data


## Events and markets


```
const events = await client.getEvents({ limit: 10 });
const markets = await client.getMarkets({ eventId: "162" });
```


## Search


```
const results = await client.search({ query: "bitcoin" });
```


## Orderbook and prices


```
const orderbook = await client.getOrderBook({ tokenId: "..." });
 
const price = await client.getPrice({ tokenId: "..." });
const prices = await client.getPrices({ tokenIds: ["...", "..."] });
```


```
const priceHistory = await client.getPricesHistory({
  tokenId: "...",
  startTime: Date.now() - 86_400_000,
  endTime: Date.now(),
});
```


## Trade history


```
const activity = await client.getActivity({ eventId: "162" });
const pnl = await client.getPnL({ eventId: "162" });
const trades = await client.getTrades({ eventId: "162" });
```

---

## 持仓 (Positions)

# Positions


## Query positions


```
const current = await client.getCurrentPositions({ eventId: "162" });
const closed = await client.getClosedPositions({ eventId: "162" });
const pending = await client.getPendingPositions({ eventId: "162" });
const value = await client.getPositionValue({ eventId: "162" });
```


## Split, merge, redeem


```
const conditionId = "0x..." as const;
 
await client.splitPosition({ conditionId, formattedAmount: "1" });
await client.mergePosition({ conditionId, formattedAmount: "1" });
await client.redeemPosition({ conditionId });
```

---

## WebSocket

# WebSocket Stream Data


The SDK supports both:


- Private account streams (for example `executionReport`)
- Public market streams (for example `book:{tokenId}`)


BE WebSocket endpoint: `wss://ws.platform_e.markets/public/api/v1/ws?chainId={chainId}`


## Private Stream (Authenticated)


Create a client with `wsUrl`, generate an API key, then subscribe to private events.


```
type ExecutionReportEvent = {
  e: "executionReport";
  E: number;
  T: number;
  u: number;
  c: string;
  S: "BUY" | "SELL";
  o: "LIMIT" | "MARKET";
  f: "GTC" | "IOC" | "FOK";
  x: "NEW" | "CANCELED" | "REPLACED" | "REJECTED" | "TRADE" | "EXPIRED";
  X:
    | "NEW"
    | "PARTIALLY_FILLED"
    | "FILLED"
    | "CANCELED"
    | "PENDING_CANCEL"
    | "REJECTED"
    | "EXPIRED";
  i: number;
  t?: number;
  m: boolean;
  ot: string;
  O: number;
  ct: string;
};
 
const client = createClobClient({
  baseUrl: "https://api.platform_e.markets/public/api/v1",
  wsUrl: "wss://ws.platform_e.markets/public/api/v1",
  chainId: 56,
  wallet,
});
 
await client.generateApiKey();
 
const sub = client.subscribeStreamData("executionReport", (data: ExecutionReportEvent) => {
  console.log("Order ID:", data.i);
});
 
sub.on("ready", (data) => console.log("ready", data?.listenKey));
sub.on("error", (err) => console.error(err));
sub.on("close", () => console.log("closed"));
 
// Cleanup to prevent leaking WebSocket connections
sub.unsubscribe();
```


Type and fields (`ExecutionReportEvent`):


- `e`: Event type.
- `E`: Event timestamp.
- `T`: Transaction timestamp.
- `u`: Update sequence identifier from the stream.
- `c`: Client order ID.
- `S`: Side (`BUY` or `SELL`).
- `o`: Order type.
- `f`: Time-in-force.
- `x`: Execution type for this update.
- `X`: Current order status.
- `i`: Order ID.
- `t`: Trade ID (present when a trade is executed).
- `m`: Whether this fill/update is maker side.
- `ot`: Original order type.
- `O`: Order price.
- `ct`: CTF token ID.


## Public Orderbook Stream


Subscribe to realtime orderbook updates without API-key authentication.


```
type PublicOrderBookLevel = {
  price: string;
  size: string;
};
 
type PublicOrderBookUpdate = {
  market?: string;
  asset_id?: string;
  token_id?: string;
  timestamp?: string | number;
  hash?: string;
  bids: PublicOrderBookLevel[];
  asks: PublicOrderBookLevel[];
  min_order_size?: string;
  tick_size?: string;
  neg_risk?: boolean;
  topic?: string;
};
 
const client = createClobClient({
  baseUrl: "https://api.platform_e.markets/public/api/v1",
  wsUrl: "wss://ws.platform_e.markets/public/api/v1",
  chainId: 56,
});
 
const tokenId1 = "743...";
const tokenId2 = "668...";
 
const sub = client.subscribePublicStream(
  [`book:${tokenId1}`, `book:${tokenId2}`],
  (data: PublicOrderBookUpdate) => {
    console.log("Order book update:", data);
  }
);
 
// Cleanup to prevent leaking WebSocket connections
sub.unsubscribe();
```


Type and fields (`PublicOrderBookUpdate`):


- `prob-sdk` currently does not export a dedicated TS interface for `subscribePublicStream` payloads. The type above is the practical runtime shape for documentation.
- `bids`: Buy levels sorted by best price first (highest to lowest).
- `asks`: Sell levels sorted by best price first (lowest to highest).
- `price`: Price at this level.
- `size`: Available size at this level.
- `asset_id` / `token_id`: CTF token identifier for this book.
- `market`: Optional market label/symbol.
- `timestamp`: Server timestamp for the snapshot/update.
- `hash`: Optional book hash/version marker.
- `min_order_size`: Minimum order size.
- `tick_size`: Minimum price increment.
- `neg_risk`: Whether the market has negative-risk configuration.

---

## 代理钱包 (Proxy Wallet)

# Safe Proxy Wallet


The SDK includes helpers for Safe proxy wallet operations.


## Check if a proxy wallet exists


```
const exists = await client.checkSafeProxyWalletExists();
```


## Approve collateral


```
await client.proxyApproveCollateralIfNeeded();
await client.proxyApproveCollateral(BigInt(1000e6));
```


## Execute a transaction via proxy


```
const txHash = await client.proxyExecuteTx({
  to: "0x...",
  data: "0x...",
  value: BigInt(0),
});
```

---

# 第三部分: Market Public API (市场公开 API)

---

## 概览 (Overview)

# Market Public API


The Market Public API provides access to prediction market events, markets, and related information. Most endpoints are publicly accessible without authentication.


**Base URL:** `https://market-api.platform_e.markets`


**API Version:** 1.0.0


## Overview


This API allows you to:


- Browse and search events and markets
- Get detailed information about specific events and markets
- Filter by tags, status, and other criteria


## Authentication


All endpoints are public and do not require authentication.


## Rate Limiting


Results are cached using Redis:


- Event listings: 5 minutes
- Market listings: 3 minutes
- Individual events/markets: 2 minutes
- Search results: 3 minutes (when cache=true)


## Endpoints


### Events


- [List Events](/api/market-public/events) - Get paginated list of events
- [Get Event by ID](/api/market-public/events#get-by-id) - Get event details by numeric ID
- [Get Event by Slug](/api/market-public/events#get-by-slug) - Get event details by slug
- [Get Event Tags](/api/market-public/events#get-tags) - Get tags for an event


### Markets


- [List Markets](/api/market-public/markets) - Get paginated list of markets
- [Get Market by ID](/api/market-public/markets#get-by-id) - Get market details by ID
- [Get Market by Platform A ID](/api/market-public/markets#get-by-platform_a-id) - Get market by Platform A identifier
- [Get Market by BSC Question ID](/api/market-public/markets#get-by-bsc-id) - Get market by BSC question ID


### Tags


- [List Tags](/api/market-public/tags) - Get all available tags


### Search


- [Search Events and Markets](/api/market-public/search) - Full-text search with filtering


## Response Format


All endpoints return JSON responses. Paginated endpoints include a `pagination` object with metadata about the results.


## Next Steps


- [Browse Events](/api/market-public/events)
- [Search Markets](/api/market-public/search)

---

## 事件 (Events)

# Events API


Endpoints for retrieving prediction market events.


## List All Events


Get a paginated list of prediction market events with comprehensive filtering and sorting options.


**Endpoint:** `GET /public/api/v1/events/`


### Query Parameters


All parameters are optional.


#### Pagination


- `page` (integer, default: 1) - Page number using 1-based indexing
- `limit` (integer, default: 20, max: 100) - Results per page
- `offset` (integer) - Results to skip (0-based). Use instead of page for offset-based pagination


#### Filtering


- `status` (string) - Filter by status: `active`, `closed`, or `all` (default: all)
- `closed` (boolean) - Only closed events if true, only open if false
- `tag_id` (integer or array) - Filter by category tag ID(s)
- `exclude_tag_id` (integer or array) - Exclude events with these tag IDs
- `tag_slug` (string or array) - Filter by tag slug(s)
- `active` (boolean) - Filter by active status
- `recurrence` (string) - Filter by market structure: `daily`, `weekly`, or `monthly`
- `related_tags` (boolean, default: false) - Include events with related tags
- `start_date_min` (string) - Filter events starting after this date (ISO string)
- `start_date_max` (string) - Filter events starting before this date (ISO string)
- `end_date_min` (string) - Filter events ending after this date (ISO string)
- `end_date_max` (string) - Filter events ending before this date (ISO string)


#### Sorting


- `sort` (string) - Sort field: `created_at`, `volume`, or `market_count` (default: created_at)
- `order` (string) - Comma-separated list of fields to order by
- `ascending` (boolean, default: false) - Sort ascending instead of descending


### Example Request


```
curl "https://market-api.platform_e.markets/public/api/v1/events/?page=1&limit=20&status=active&tag_id=1"
```


### Example Response


```
{
  "events": [
    {
      "id": 1,
      "slug": "btc-usd-2025-11",
      "title": "Bitcoin Price Prediction",
      "image": "https://...",
      "icon": "https://...",
      "status": "active",
      "markets": [...],
      "volume": 1000000,
      "market_count": 5
    }
  ],
  "pagination": {
    "hasMore": true,
    "totalResults": 150,
    "page": 1,
    "limit": 20,
    "totalPages": 8,
    "hasPrevPage": false
  }
}
```


### Caching


Results are cached for 5 minutes. Cache key includes all parameters.


---


## Get Event by ID


Retrieve a complete event with all associated markets by its numeric ID.


**Endpoint:** `GET /public/api/v1/events/{id}`


### Path Parameters


- `id` (required, integer) - Numeric event identifier


### Example Request


```
curl "https://market-api.platform_e.markets/public/api/v1/events/123"
```


### Example Response


```
{
  "id": 123,
  "slug": "btc-usd-2025-11",
  "title": "Bitcoin Price Prediction",
  "description": "Predict the price of Bitcoin...",
  "image": "https://...",
  "icon": "https://...",
  "status": "active",
  "markets": [
    {
      "id": 456,
      "question": "Will BTC exceed $100k?",
      "market_slug": "btc-100k",
      "outcomes": ["Yes", "No"],
      "active": true,
      "closed": false
    }
  ],
  "volume": 1000000,
  "market_count": 5
}
```


### Caching


Results are cached for 2 minutes.


### Error Responses


- `400` - Invalid or malformed event ID
- `404` - Event not found
- `500` - Internal server error


---


## Get Event by Slug


Retrieve a complete event with all associated markets by its slug identifier.


**Endpoint:** `GET /public/api/v1/events/slug/{slug}`


### Path Parameters


- `slug` (required, string) - URL-friendly event identifier (e.g., "btc-usd-2025-11")


### Example Request


```
curl "https://market-api.platform_e.markets/public/api/v1/events/slug/btc-usd-2025-11"
```


### Example Response


Same structure as Get Event by ID.


### Caching


Results are cached for 2 minutes.


### Error Responses


- `404` - Event not found with provided slug
- `500` - Internal server error


---


## Get Tags for Event


Retrieve all tags associated with an event by its ID.


**Endpoint:** `GET /public/api/v1/events/{id}/tags`


### Path Parameters


- `id` (required, integer) - Numeric event identifier


### Example Request


```
curl "https://market-api.platform_e.markets/public/api/v1/events/123/tags"
```


### Example Response


```
[
  {
    "id": 1,
    "label": "Crypto",
    "slug": "crypto"
  },
  {
    "id": 2,
    "label": "Price Prediction",
    "slug": "price-prediction"
  }
]
```


### Notes


- Returns an empty array if the event has no tags or if the event does not exist

---

## 市场 (Markets)

# Markets API


Endpoints for retrieving prediction market information.


## List All Markets


Get a paginated list of prediction markets with comprehensive filtering options.


**Endpoint:** `GET /public/api/v1/markets/`


### Query Parameters


All parameters are optional.


#### Pagination


- `page` (integer, default: 1) - Page number using 1-based indexing
- `limit` (integer, default: 20, max: 100) - Results per page
- `offset` (integer) - Results to skip (0-based). Use instead of page for offset-based pagination


#### Filtering


- `status` (string) - Filter by market status (e.g., "new", "processing", "completed")
- `active` (boolean) - Only active markets if true
- `closed` (boolean) - Only closed markets if true
- `event_id` (integer) - Filter by event ID


### Example Request


```
curl "https://market-api.platform_e.markets/public/api/v1/markets/?page=1&limit=20&active=true"
```


### Example Response


```
{
  "markets": [
    {
      "id": 456,
      "condition_id": "0x123...",
      "question": "Will BTC exceed $100k?",
      "market_slug": "btc-100k",
      "outcomes": ["Yes", "No"],
      "clobTokenIds": ["0xabc...", "0xdef..."],
      "active": true,
      "closed": false
    }
  ],
  "pagination": {
    "hasMore": true,
    "totalResults": 500,
    "page": 1,
    "limit": 20,
    "totalPages": 25,
    "hasPrevPage": false
  }
}
```


### Market Fields


- `id` - Market identifier
- `condition_id` - CTF Conditional Token ID
- `question` - Market question/title
- `market_slug` - URL-friendly market identifier
- `outcomes` - Array of outcome names
- `clobTokenIds` - CTF token IDs for trading
- `active` - Boolean market status
- `closed` - Boolean closed status


### Caching


Results are cached for 3 minutes.


---


## Get Market by ID


Retrieve detailed information for a single market by its numeric ID, including outcomes and associated event.


**Endpoint:** `GET /public/api/v1/markets/{id}`


### Path Parameters


- `id` (required, integer) - Numeric market identifier


### Example Request


```
curl "https://market-api.platform_e.markets/public/api/v1/markets/456"
```


### Example Response


```
{
  "id": 456,
  "condition_id": "0x123...",
  "question": "Will BTC exceed $100k?",
  "description": "Predict if Bitcoin will reach $100,000...",
  "market_slug": "btc-100k",
  "outcomes": ["Yes", "No"],
  "clobTokenIds": ["0xabc...", "0xdef..."],
  "active": true,
  "closed": false,
  "archived": false,
  "event": {
    "id": 123,
    "slug": "btc-usd-2025-11",
    "title": "Bitcoin Price Prediction"
  },
  "volume": 500000,
  "liquidity": 100000
}
```


### Caching


Results are cached for 2 minutes.


### Error Responses


- `404` - Market not found with provided ID
- `500` - Internal server error


---


## Get Market by Platform A ID


Retrieve market details using the Platform A API identifier. Useful for cross-referencing with external Platform A data.


**Endpoint:** `GET /public/api/v1/markets/platform_a/{platform_aId}`


### Path Parameters


- `platform_aId` (required, string) - Platform A market identifier


### Example Request


```
curl "https://market-api.platform_e.markets/public/api/v1/markets/platform_a/pm-market-123"
```


### Example Response


Same structure as Get Market by ID.


### Caching


Results are cached for 2 minutes.


### Error Responses


- `404` - Market not found with provided Platform A ID
- `500` - Internal server error


---


## Get Market by BSC Question ID


Retrieve market details using the BSC (Binance Smart Chain) question ID. Useful for on-chain cross-referencing.


**Endpoint:** `GET /public/api/v1/markets/bsc/{bscQuestionId}`


### Path Parameters


- `bscQuestionId` (required, string) - BSC question identifier


### Example Request


```
curl "https://market-api.platform_e.markets/public/api/v1/markets/bsc/0xabc123..."
```


### Example Response


Same structure as Get Market by ID.


### Caching


Results are cached for 2 minutes.


### Error Responses


- `404` - Market not found with provided BSC question ID
- `500` - Internal server error

---

## 搜索 (Search)

# Search API


Full-text search across events and markets with comprehensive filtering, sorting, and caching options.


## Search Events and Markets


Search across event titles, market questions, and tags with advanced filtering capabilities.


**Endpoint:** `GET /public/api/v1/public-search/`


### Query Parameters


#### Search (Required)


- `q` (string, required) - Search query text - searches event titles, market questions, and tags


#### Pagination (Optional)


- `page` (integer, default: 1) - Page number using 1-based indexing
- `limit` (integer, default: 20, max: 100) - Results per page
- `cache` (boolean, default: false) - Use Redis cache for 3 minutes


#### Event Filtering (Optional)


- `events_status` (string, default: all) - Filter by `active`, `closed`, or `all`
- `events_tag` (string or array) - Filter by event type/category (e.g., crypto, sports, politics)
- `recurrence` (string) - Filter by market structure: `single`, `daily`, `weekly`, `monthly`
- `exclude_tag_id` (integer or array) - Exclude specific category IDs


#### Market Filtering (Optional)


- `keep_closed_markets` (0 or 1, default: 1) - Include (1) or exclude (0) closed markets


#### Sorting (Optional)


- `sort` (string, default: relevance) - Sort by `relevance`, `volume`, `created_at`, or `end_date`
- `ascending` (boolean, default: false) - Sort ascending instead of descending


#### Advanced (Optional)


- `search_tags` (boolean, default: true) - Include event types/categories in search
- `optimized` (boolean, default: false) - Return lightweight response without nested markets


### Example Requests


#### Basic Search


```
curl "https://market-api.platform_e.markets/public/api/v1/public-search/?q=bitcoin"
```


#### Filtered Search


```
curl "https://market-api.platform_e.markets/public/api/v1/public-search/?q=ethereum&events_tag=crypto&events_status=active"
```


#### Sorted Search


```
curl "https://market-api.platform_e.markets/public/api/v1/public-search/?q=ai&sort=created_at&ascending=true"
```


#### Cached Search


```
curl "https://market-api.platform_e.markets/public/api/v1/public-search/?q=trump&cache=true"
```


#### Lightweight Search


```
curl "https://market-api.platform_e.markets/public/api/v1/public-search/?q=sports&optimized=true"
```


### Example Response


```
{
  "events": [
    {
      "id": 123,
      "slug": "btc-usd-2025-11",
      "title": "Bitcoin Price Prediction",
      "markets": [
        {
          "id": 456,
          "question": "Will BTC exceed $100k?",
          "market_slug": "btc-100k"
        }
      ]
    }
  ],
  "tags": [
    {
      "id": 1,
      "label": "Crypto",
      "slug": "crypto"
    }
  ],
  "pagination": {
    "hasMore": true,
    "totalResults": 50,
    "page": 1,
    "limit": 20,
    "totalPages": 3,
    "hasPrevPage": false
  }
}
```


### Optimized Response


When `optimized=true`, the response excludes nested markets:


```
{
  "events": [
    {
      "id": 123,
      "slug": "btc-usd-2025-11",
      "title": "Bitcoin Price Prediction"
      // markets array is empty
    }
  ],
  "tags": [...],
  "pagination": {...}
}
```


### Caching


- Results cached for 3 minutes when `cache=true`
- Cache key includes all search parameters
- Use caching for frequently repeated searches


### Use Cases


- **Frontend Search Bars**: Real-time search as users type
- **Category Browsing**: Filter by tags and status
- **Trending Markets**: Sort by volume or creation date
- **Archived Content**: Include or exclude closed markets

---

## 标签 (Tags)

# Tags API


Endpoints for retrieving and managing tags used to categorize events and markets.


## List All Tags


Get a paginated list of all tags available in the system.


**Endpoint:** `GET /public/api/v1/tags/`


### Query Parameters


All parameters are optional.


- `page` (integer, default: 1) - Page number using 1-based indexing
- `limit` (integer, default: 20, max: 100) - Results per page
- `sort` (string, default: label) - Sort by field: `label`, `slug`, or `id`
- `order` (string, default: asc) - Sort order: `asc` or `desc`


### Example Request


```
curl "https://market-api.platform_e.markets/public/api/v1/tags/?page=1&limit=20&sort=label&order=asc"
```


### Example Response


```
{
  "tags": [
    {
      "id": 1,
      "label": "Sports",
      "slug": "sports"
    },
    {
      "id": 2,
      "label": "Crypto",
      "slug": "crypto"
    },
    {
      "id": 3,
      "label": "Politics",
      "slug": "politics"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "totalResults": 150,
    "totalPages": 8,
    "hasMore": true,
    "hasPrevPage": false
  }
}
```


### Use Case


Frontend can use this endpoint to populate tag selection dropdowns when creating events/markets or filtering content.


### Caching


Results are cached for 5 minutes.


### Error Responses


- `500` - Internal server error

---

# 第四部分: Orderbook API (订单簿 API)

---

## 概览 (Overview)

# Orderbook API


The Orderbook API provides comprehensive endpoints for trading, authentication, and data access.


**Base URL:** `https://api.platform_e.markets`


**API Version:** 1.0.0


## Overview


This API allows you to:


- Authenticate users with multi-level authentication (L1, L2)
- Manage API keys
- Place and manage orders
- Access orderbook data (prices, order books, historical data)
- Subscribe to realtime orderbook streams over WebSocket (`book:{tokenId}`)
- Retrieve trade history and user data


## Authentication


The API uses a multi-level authentication system:


- **L1 Authentication**: EIP-712 signature verification (for initial auth and API key generation)
- **L2 Authentication**: HMAC signature with API key (for orderbook write operations)

**All orderbook write operations require L2 authentication.**

## Documentation Structure


### Getting Started


- [Getting Started Guide](/api/orderbook-api/getting-started) - Complete walkthrough of L1/L2 authentication and submitting your first order


### API Reference


#### 1. Authentication


Endpoints for user authentication and API key management.


- [Authentication API](/api/orderbook-api/authentication) - Authentication endpoints reference
- [API Keys API](/api/orderbook-api/api-keys) - API key management endpoints reference


#### 2. Orderbook


Endpoints for order management and orderbook data access.


- [Orders API](/api/orderbook-api/orders) - Order management endpoints reference
- [Orderbook Data API](/api/orderbook-api/orderbook) - Prices, order books, historical data, and WebSocket orderbook subscriptions


#### 3. Data


Endpoints for retrieving trade history and user data.


- [Trades API](/api/orderbook-api/trades) - Trade history endpoints reference
- [User Data API](/api/orderbook-api/data) - User activity, positions, and P&L endpoints reference


## Quick Start


- **Start here:** [Getting Started Guide](/api/orderbook-api/getting-started) - Learn how to authenticate and submit orders
- **Then explore:** [API Reference](/api/orderbook-api/authentication) - Detailed endpoint documentation

---

## 入门指南 (Getting Started)

# Getting Started


This guide walks you through the complete setup process: creating a proxy wallet, authenticating with L1/L2, and submitting orders.


## Overview


All orderbook write operations (placing orders, canceling orders, etc.) require:


- **Proxy Wallet** - A smart contract wallet created from your EOA
- **L2 Authentication** - API credentials for authenticated requests

**Complete Flow:**

- **Create Proxy Wallet** - Set up a proxy wallet from your EOA (required for all users)
- **Approve Tokens** - Approve token spending allowances (required before trading)
- **L1 Authentication** - Get a nonce and authenticate with wallet signature
- **Generate API Key** - Use L1 credentials to generate L2 API key and secret
- **L2 Authentication** - Use API key and secret to sign requests with HMAC
- **Submit Orders** - Use L2 credentials to place and manage orders


**Important:**

- Before starting authentication, make sure you have created a proxy wallet. See the [Proxy Wallet Guide](/api/orderbook-api/proxy-wallet) for detailed instructions.
- Before placing orders, you must approve token spending. See the [Token Approvals Guide](/api/orderbook-api/token-approvals) for detailed instructions.


---


## Step 0: Create Proxy Wallet (Required)


Before authenticating, you must create a proxy wallet from your EOA. The proxy wallet address will be used as the `maker` in order creation.

**Quick Start:**

```
import { getOrCreateProxyWallet } from './proxy-wallet';
 
const eoaAddress = '0x...' as `0x${string}`;
const proxyWalletAddress = await getOrCreateProxyWallet(eoaAddress);
console.log('Proxy wallet:', proxyWalletAddress);
```


For detailed instructions, see the [Proxy Wallet Creation Guide](/api/orderbook-api/proxy-wallet).

**Important Address Usage:**

- **Authentication (`prob_address`)**: Always use your **EOA address**
- **Order `maker` field**: Use your **proxy wallet address**
- **Order `signer` field**: Use your **EOA address**


---


## Step 0.5: Approve Token Spending (Required)


After creating your proxy wallet, you must approve token spending allowances before you can place orders.

**Quick Start:**

```
import { approveAllTokens } from './token-approvals';
 
await approveAllTokens(eoaAddress, proxyWalletAddress, account);
```


For detailed instructions, see the [Token Approvals Guide](/api/orderbook-api/token-approvals).

**Required Approvals:**

- USDT → CTF Token contract (for splitting/merging)
- USDT → CTF Exchange (for trading)
- CTF Tokens → CTF Exchange (for trading)


---


## Step 1: L1 Authentication


L1 authentication uses EIP-712 signature verification with your wallet.


### 1.1 Get a Nonce


First, request a nonce from the API:


```
curl "https://api.platform_e.markets/public/api/v1/auth/nonce"
```

**Response:**

```
{
  "nonce": "abc123xyz",
  "issuedAt": "2025-01-15T10:30:00Z"
}
```


### 1.2 Sign the Authentication Message


Create an EIP-712 signature using your wallet. The message structure should include:


- Your wallet address
- The nonce from step 1.1
- Current timestamp
- Domain: `prob.vbgf.cc`

**Example (JavaScript with ethers.js):**

```
import { ethers } from 'ethers';
 
const domain = {
  name: 'Prob',
  version: '1',
  chainId: 56, // BSC mainnet
  verifyingContract: '0x...' // Your contract address
};
 
const types = {
  Message: [
    { name: 'account', type: 'address' },
    { name: 'namespace', type: 'string' },
    { name: 'chainId', type: 'string' },
    { name: 'address', type: 'address' }
  ]
};
 
const message = {
  account: eoaAddress, // Use EOA address for authentication
  namespace: 'default',
  chainId: '56',
  address: eoaAddress // Use EOA address
};
 
const signature = await signer._signTypedData(domain, types, message);
```


### 1.3 Login with Signature


Submit the login request with your signature:


```
curl -X POST "https://api.platform_e.markets/public/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{
    "identity": {
      "account": "0x1234...",
      "namespace": "default",
      "chainId": "56",
      "address": "0x1234..."
    },
    "message": "Sign in to Prob...",
    "signature": "0xabc123...",
    "nonce": "abc123xyz",
    "issuedAt": "2025-01-15T10:30:00Z",
    "domain": "prob.vbgf.cc"
  }'
```


---


## Step 2: Generate L2 API Key


Once you're authenticated with L1, you can generate an API key for L2 authentication.


### 2.1 Prepare L1 Headers


For L1-authenticated requests, you need these headers:


- `prob_address` - Your **EOA address** (signed by EOA)
- `prob_signature` - EIP-712 signature signed by EOA
- `prob_timestamp` - Current Unix timestamp
- `prob_nonce` - Nonce from step 1.1


### 2.2 Generate API Key


```
curl -X POST "https://api.platform_e.markets/public/api/v1/auth/api-key/56" \
  -H "prob_address: 0xEOA_ADDRESS..." \
  -H "prob_signature: 0xabc123..." \
  -H "prob_timestamp: 1705312200" \
  -H "prob_nonce: abc123xyz"
```


**Note:** Use your **EOA address** in `prob_address` for authentication. The signature must be signed by the EOA.


**Response:**

```
{
  "apiKey": "pk_live_abc123xyz",
  "secret": "sk_live_def456uvw",
  "passphrase": "my-passphrase"
}
```


⚠️ **Important:** Store the `secret` and `passphrase` securely. They cannot be retrieved later. You'll need these for all L2-authenticated requests.


---


## Step 3: L2 Authentication (HMAC Signing)


L2 authentication uses HMAC-SHA256 to sign requests with your API key and secret.


### 3.1 Create HMAC Signature


The signature is created by hashing a combination of:


- Timestamp
- HTTP method (GET, POST, etc.)
- Request path
- Request body (if any)

**Example (JavaScript):**

```
import crypto from 'crypto';
 
function createL2Signature(timestamp, method, path, body, secret, passphrase) {
  const message = `${timestamp}${method}${path}${body ? JSON.stringify(body) : ''}`;
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(message);
  return hmac.digest('hex');
}
 
const timestamp = Math.floor(Date.now() / 1000).toString();
const method = 'POST';
const path = '/public/api/v1/order/56';
const body = { /* your order data */ };
 
const signature = createL2Signature(
  timestamp,
  method,
  path,
  body,
  apiSecret,
  passphrase
);
```


### 3.2 Prepare L2 Headers


For L2-authenticated requests, include these headers:


- `prob_address` - Your **EOA address** (same as L1)
- `prob_signature` - HMAC signature (from step 3.1)
- `prob_timestamp` - Current Unix timestamp
- `prob_api_key` - Your API key
- `prob_passphrase` - Your passphrase


---


## Step 4: Submit an Order


Now you can use L2 credentials to place orders.


### 4.1 Prepare Order Data


```
{
  "deferExec": false,
  "order": {
    "salt": "1234567890",
    "maker": "0xPROXY_WALLET...",
    "signer": "0xEOA_ADDRESS...",
    "taker": "0x0000...",
    "tokenId": "0xabc123...",
    "makerAmount": "1000000000000000000",
    "takerAmount": "500000000000000000",
    "side": "BUY",
    "expiration": "1735689600",
    "nonce": "0",
    "feeRateBps": "175",
    "signatureType": 0,
    "signature": "0xdef456..."
  },
  "owner": "0xPROXY_WALLET...",
  "orderType": "GTC"
}
```


### 4.2 Create HMAC Signature


```
const timestamp = Math.floor(Date.now() / 1000).toString();
const method = 'POST';
const path = '/public/api/v1/order/56';
const body = JSON.stringify(orderData);
 
const signature = createL2Signature(
  timestamp,
  method,
  path,
  body,
  apiSecret,
  passphrase
);
```


### 4.3 Submit Order


```
curl -X POST "https://api.platform_e.markets/public/api/v1/order/56" \
  -H "Content-Type: application/json" \
  -H "prob_address: 0xEOA_ADDRESS..." \
  -H "prob_signature: 0xhmac_signature..." \
  -H "prob_timestamp: 1705312200" \
  -H "prob_api_key: pk_live_abc123xyz" \
  -H "prob_passphrase: my-passphrase" \
  -d '{
    "deferExec": false,
    "order": {
      "maker": "0xPROXY_WALLET...",
      "signer": "0xEOA_ADDRESS...",
      ...
    },
    "owner": "0xPROXY_WALLET...",
    "orderType": "GTC"
  }'
```


**Note:**

- `prob_address` header: Use your **EOA address**
- Order `maker` field: Use your **proxy wallet address**
- Order `signer` field: Use your **EOA address**
- Order `owner` field: Use your **proxy wallet address**


**Response:**

```
{
  "orderId": 12345,
  "symbol": "BTC-USD",
  "side": "BUY",
  "status": "NEW",
  ...
}
```


---


## Complete Example


Here's a complete example in JavaScript:


```
import crypto from 'crypto';
import axios from 'axios';
 
const BASE_URL = 'https://api.platform_e.markets';
const eoaAddress = '0x...'; // Your EOA address
const proxyWalletAddress = await getOrCreateProxyWallet(eoaAddress); // Get or create proxy wallet
const chainId = 56;
 
// Step 1: Get nonce
const { data: nonceData } = await axios.get(`${BASE_URL}/public/api/v1/auth/nonce`);
const nonce = nonceData.nonce;
 
// Step 2: Sign with wallet (using ethers.js)
const signature = await signer._signTypedData(domain, types, message);
 
// Step 3: Login (use EOA address for authentication)
await axios.post(`${BASE_URL}/public/api/v1/auth/login`, {
  identity: { account: eoaAddress, namespace: 'default', chainId: '56', address: eoaAddress },
  message: 'Sign in to Prob...',
  signature,
  nonce,
  issuedAt: new Date().toISOString(),
  domain: 'prob.vbgf.cc'
});
 
// Step 4: Generate API key (with L1 headers)
const timestamp = Math.floor(Date.now() / 1000).toString();
const { data: apiKeyData } = await axios.post(
  `${BASE_URL}/public/api/v1/auth/api-key/${chainId}`,
  {},
  {
    headers: {
      prob_address: eoaAddress, // Use EOA address for authentication
      prob_signature: signature,
      prob_timestamp: timestamp,
      prob_nonce: nonce
    }
  }
);
 
const { apiKey, secret, passphrase } = apiKeyData;
 
// Step 5: Create L2 signature function
function createL2Signature(timestamp, method, path, body, secret, passphrase) {
  const message = `${timestamp}${method}${path}${body ? JSON.stringify(body) : ''}`;
  return crypto.createHmac('sha256', secret).update(message).digest('hex');
}
 
// Step 6: Place order (with L2 headers)
const orderData = {
  deferExec: false,
  order: { 
    /* order details */
    maker: proxyWalletAddress, // Use proxy wallet address
    signer: eoaAddress, // Use EOA address (signs the order)
    // ... other order fields
  },
  owner: proxyWalletAddress, // Use proxy wallet address
  orderType: 'GTC'
};
 
const orderTimestamp = Math.floor(Date.now() / 1000).toString();
const orderPath = `/public/api/v1/order/${chainId}`;
const orderSignature = createL2Signature(
  orderTimestamp,
  'POST',
  orderPath,
  orderData,
  secret,
  passphrase
);
 
const { data: orderResponse } = await axios.post(
  `${BASE_URL}${orderPath}`,
  orderData,
  {
    headers: {
      'Content-Type': 'application/json',
      prob_address: eoaAddress, // Use EOA address for authentication
      prob_signature: orderSignature,
      prob_timestamp: orderTimestamp,
      prob_api_key: apiKey,
      prob_passphrase: passphrase
    }
  }
);
 
console.log('Order placed:', orderResponse);
```


---


## Next Steps


- [Proxy Wallet Guide](/api/orderbook-api/proxy-wallet) - Detailed proxy wallet creation guide
- [Authentication Reference](/api/orderbook-api/authentication) - Detailed authentication API specs
- [API Keys Reference](/api/orderbook-api/api-keys) - API key management endpoints
- [Orders Reference](/api/orderbook-api/orders) - Complete order management API

---

## 代理钱包 (Proxy Wallet)

# Creating a Proxy Wallet


Before interacting with the Orderbook API, users must create a proxy wallet from their Externally Owned Account (EOA). This guide shows you how to create a proxy wallet using TypeScript and Viem.


## Overview


The proxy wallet is a smart contract wallet that acts as an intermediary between your EOA and the Orderbook API. All API interactions should use the proxy wallet address, not your EOA address.

**Proxy Wallet Factory Contract:**

- **Address:** `0xB99159aBF0bF59a512970586F38292f8b9029924`
- **Network:** BSC (Binance Smart Chain)
- **Chain ID:** 56


## Prerequisites


Install the required dependencies:


```
npm install viem
```


## Step-by-Step Guide


### Step 1: Setup Viem Client


First, create a wallet client connected to BSC:


```
import { createWalletClient, http, custom } from 'viem';
import { bsc } from 'viem/chains';
 
// For browser environments (MetaMask, etc.)
const walletClient = createWalletClient({
  chain: bsc,
  transport: custom(window.ethereum),
});
 
// For Node.js environments with private key
import { privateKeyToAccount } from 'viem/accounts';
 
const account = privateKeyToAccount('0x...' as `0x${string}`);
const walletClient = createWalletClient({
  account,
  chain: bsc,
  transport: http(),
});
```


### Step 2: Get Your EOA Address


```
// For browser environments
const [address] = await walletClient.getAddresses();
console.log('EOA Address:', address);
 
// For Node.js with private key
const eoaAddress = account.address;
console.log('EOA Address:', eoaAddress);
```


### Step 3: Proxy Wallet Factory ABI


The proxy wallet factory contract uses the following interface:


```
const PROXY_WALLET_FACTORY_ABI = [
  {
    inputs: [{ internalType: 'address', name: 'user', type: 'address' }],
    name: 'computeProxyAddress',
    outputs: [{ internalType: 'address', name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      { internalType: 'address', name: 'paymentToken', type: 'address' },
      { internalType: 'uint256', name: 'payment', type: 'uint256' },
      { internalType: 'address payable', name: 'paymentReceiver', type: 'address' },
      {
        components: [
          { internalType: 'uint8', name: 'v', type: 'uint8' },
          { internalType: 'bytes32', name: 'r', type: 'bytes32' },
          { internalType: 'bytes32', name: 's', type: 'bytes32' },
        ],
        internalType: 'struct SafeProxyFactory.Sig',
        name: 'createSig',
        type: 'tuple',
      },
    ],
    name: 'createProxy',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [{ internalType: 'address', name: 'user', type: 'address' }],
    name: 'getSalt',
    outputs: [{ internalType: 'bytes32', name: '', type: 'bytes32' }],
    stateMutability: 'pure',
    type: 'function',
  },
] as const;
```


### Step 4: Compute and Check Proxy Wallet Address


The proxy wallet address is deterministically computed from your EOA address. First, compute the address and check if it already exists:


```
import { createPublicClient } from 'viem';
 
const publicClient = createPublicClient({
  chain: bsc,
  transport: http(),
});
 
const PROXY_WALLET_FACTORY_ADDRESS = '0xB99159aBF0bF59a512970586F38292f8b9029924' as const;
 
async function computeProxyAddress(eoaAddress: `0x${string}`): Promise {
  const proxyAddress = await publicClient.readContract({
    address: PROXY_WALLET_FACTORY_ADDRESS,
    abi: PROXY_WALLET_FACTORY_ABI,
    functionName: 'computeProxyAddress',
    args: [eoaAddress],
  });
  
  return proxyAddress;
}
 
async function proxyWalletExists(proxyAddress: `0x${string}`): Promise {
  try {
    const code = await publicClient.getBytecode({ address: proxyAddress });
    // If code exists and is not empty, the wallet is deployed
    return code !== undefined && code !== '0x' && code.length > 2;
  } catch (error) {
    return false;
  }
}
 
// Compute and check proxy wallet
const proxyAddress = await computeProxyAddress(eoaAddress);
const exists = await proxyWalletExists(proxyAddress);
 
if (exists) {
  console.log('Proxy wallet already exists:', proxyAddress);
  // Use existing wallet
} else {
  console.log('Proxy wallet not deployed yet:', proxyAddress);
  console.log('Creating proxy wallet...');
}
```


### Step 5: Create Proxy Wallet Signature


The `createProxy` function requires a signature. You need to sign an EIP-712 message. First, get the domain separator and create the signature:


```
import { encodeAbiParameters, keccak256, toBytes, recoverMessageAddress } from 'viem';
 
async function createProxySignature(
  eoaAddress: `0x${string}`,
  paymentToken: `0x${string}`,
  payment: bigint,
  paymentReceiver: `0x${string}`
): Promise {
  // Get domain separator from contract
  const domainSeparator = await publicClient.readContract({
    address: PROXY_WALLET_FACTORY_ADDRESS,
    abi: [
      {
        inputs: [],
        name: 'domainSeparator',
        outputs: [{ internalType: 'bytes32', name: '', type: 'bytes32' }],
        stateMutability: 'view',
        type: 'function',
      },
    ],
    functionName: 'domainSeparator',
  });
 
  // Get CREATE_PROXY_TYPEHASH
  const createProxyTypehash = await publicClient.readContract({
    address: PROXY_WALLET_FACTORY_ADDRESS,
    abi: [
      {
        inputs: [],
        name: 'CREATE_PROXY_TYPEHASH',
        outputs: [{ internalType: 'bytes32', name: '', type: 'bytes32' }],
        stateMutability: 'view',
        type: 'function',
      },
    ],
    functionName: 'CREATE_PROXY_TYPEHASH',
  });
 
  // Encode the struct hash
  // CREATE_PROXY_TYPEHASH = keccak256("CreateProxy(address user,address paymentToken,uint256 payment,address paymentReceiver)")
  // structHash = keccak256(abi.encode(CREATE_PROXY_TYPEHASH, user, paymentToken, payment, paymentReceiver))
  const structHash = keccak256(
    encodeAbiParameters(
      [
        { type: 'bytes32' }, // CREATE_PROXY_TYPEHASH
        { type: 'address' }, // user
        { type: 'address' }, // paymentToken
        { type: 'uint256' }, // payment
        { type: 'address' }, // paymentReceiver
      ],
      [createProxyTypehash, eoaAddress, paymentToken, payment, paymentReceiver]
    )
  );
 
  // Create the message to sign: keccak256(abi.encodePacked("\x19\x01", domainSeparator, structHash))
  const message = keccak256(
    encodeAbiParameters(
      [{ type: 'bytes32' }, { type: 'bytes32' }, { type: 'bytes32' }],
      [
        '0x1901' as `0x${string}`, // EIP-191 prefix
        domainSeparator,
        structHash,
      ]
    )
  );
 
  // Sign the message
  const signature = await walletClient.signMessage({
    message: { raw: toBytes(message) },
  });
 
  // Split signature into v, r, s
  const r = `0x${signature.slice(2, 66)}` as `0x${string}`;
  const s = `0x${signature.slice(66, 130)}` as `0x${string}`;
  const v = parseInt(signature.slice(130, 132), 16);
 
  return { v, r, s };
}
```


### Step 6: Create Proxy Wallet


Now create the proxy wallet with the signature:


```
async function createProxyWallet(
  eoaAddress: `0x${string}`,
  paymentToken: `0x${string}` = '0x0000000000000000000000000000000000000000', // Zero address for no payment
  payment: bigint = 0n,
  paymentReceiver: `0x${string}` = '0x0000000000000000000000000000000000000000' // Zero address for no payment
): Promise {
  // Compute the proxy address first
  const proxyAddress = await computeProxyAddress(eoaAddress);
  
  // Check if already exists
  if (await proxyWalletExists(proxyAddress)) {
    console.log('Proxy wallet already exists');
    return proxyAddress;
  }
 
  // Create signature
  const createSig = await createProxySignature(eoaAddress, paymentToken, payment, paymentReceiver);
 
  // Create the proxy
  const hash = await walletClient.writeContract({
    address: PROXY_WALLET_FACTORY_ADDRESS,
    abi: PROXY_WALLET_FACTORY_ABI,
    functionName: 'createProxy',
    args: [paymentToken, payment, paymentReceiver, createSig],
  });
 
  // Wait for transaction confirmation
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  console.log('Transaction confirmed:', receipt.transactionHash);
 
  // Verify the wallet was created
  const exists = await proxyWalletExists(proxyAddress);
  if (!exists) {
    throw new Error('Failed to create proxy wallet');
  }
 
  return proxyAddress;
}
 
// Create proxy wallet (no payment required)
const proxyWalletAddress = await createProxyWallet(eoaAddress);
console.log('Proxy wallet created:', proxyWalletAddress);
```


### Step 7: Complete Example


Here's a complete example that computes the address, checks if it exists, and creates it if needed:


```
import {
createWalletClient,
createPublicClient,
http,
custom,
encodeAbiParameters,
keccak256,
toBytes,
} from 'viem';
import { bsc } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';

const PROXY_WALLET_FACTORY_ADDRESS = '0xB99159aBF0bF59a512970586F38292f8b9029924' as const;

const PROXY_WALLET_FACTORY_ABI = [
{
inputs: [{ internalType: 'address', name: 'user', type: 'address' }],
name: 'computeProxyAddress',
outputs: [{ internalType: 'address', name: '', type: 'address' }],
stateMutability: 'view',
type: 'function',
},
{
inputs: [
{ internalType: 'address', name: 'paymentToken', type: 'address' },
{ internalType: 'uint256', name: 'payment', type: 'uint256' },
{ internalType: 'address payable', name: 'paymentReceiver', type: 'address' },
{
components: [
{ internalType: 'uint8', name: 'v', type: 'uint8' },
{ internalType: 'bytes32', name: 'r', type: 'bytes32' },
{ internalType: 'bytes32', name: 's', type: 'bytes32' },
],
internalType: 'struct SafeProxyFactory.Sig',
name: 'createSig',
type: 'tuple',
},
],
name: 'createProxy',
outputs: [],
stateMutability: 'nonpayable',
type: 'function',
},
{
inputs: [],
name: 'domainSeparator',
outputs: [{ internalType: 'bytes32', name: '', type: 'bytes32' }],
stateMutability: 'view',
type: 'function',
},
{
inputs: [],
name: 'CREATE_PROXY_TYPEHASH',
outputs: [{ internalType: 'bytes32', name: '', type: 'bytes32' }],
stateMutability: 'view',
type: 'function',
},
] as const;

async function getOrCreateProxyWallet(eoaAddress: `0x${string}`): Promise {
// Setup clients
const publicClient = createPublicClient({
chain: bsc,
transport: http(),
});

// For browser: use custom(window.ethereum)
// For Node.js: use privateKeyToAccount
const account = privateKeyToAccount('0x...' as `0x${string}`);
const walletClient = createWalletClient({
account,
chain: bsc,
transport: http(),
});

// Compute proxy address
const proxyAddress = await publicClient.readContract({
address: PROXY_WALLET_FACTORY_ADDRESS,
abi: PROXY_WALLET_FACTORY_ABI,
functionName: 'computeProxyAddress',
args: [eoaAddress],
});

// Check if wallet already exists
const code = await publicClient.getBytecode({ address: proxyAddress });
if (code && code !== '0x' && code.length > 2) {
console.log('Using existing proxy wallet:', proxyAddress);
return proxyAddress;
}

// Create new proxy wallet
console.log('Creating new proxy wallet...');

// Get domain separator and typehash
const [domainSeparator, createProxyTypehash] = await Promise.all([
publicClient.readContract({
address: PROXY_WALLET_FACTORY_ADDRESS,
abi: PROXY_WALLET_FACTORY_ABI,
functionName: 'domainSeparator',
}),
publicClient.readContract({
address: PROXY_WALLET_FACTORY_ADDRESS,
abi: PROXY_WALLET_FACTORY_ABI,
functionName: 'CREATE_PROXY_TYPEHASH',
}),
]);

// Prepare payment parameters (zero for no payment)
const paymentToken = '0x0000000000000000000000000000000000000000' as `0x${string}`;
const payment = 0n;
const paymentReceiver = '0x0000000000000000000000000000000000000000' as `0x${string}`;

// Create struct hash
const structHash = keccak256(
encodeAbiParameters(
[
{ type: 'bytes32' },
{ type: 'address' },
{ type: 'address' },
{ type: 'uint256' },
{ type: 'address' },
],
[createProxyTypehash, eoaAddress, paymentToken, payment, paymentReceiver]
)
);

// Create message hash
const message = keccak256(
encodeAbiParameters(
[{ type: 'bytes32' }, { type: 'bytes32' }, { type: 'bytes32' }],
['0x1901' as `0x${string}`, domainSeparator, structHash]
)
);

// Sign message
const signature = await walletClient.signMessage({
message: { raw: toBytes(message) },
});

// Split signature
const r = `0x${signature.slice(2, 66)}` as `0x${string}`;
const s = `0x${signature.slice(66, 130)}` as `0x${string}`;
const v = parseInt(signature.slice(130, 132), 16);

// Create proxy
const hash = await walletClient.writeContract({
address: PROXY_WALLET_FACTORY_ADDRESS,
abi: PROXY_WALLET_FACTORY_ABI,
functionName: 'createProxy',
args: [paymentToken, payment, paymentReceiver, { v, r, s }],
});

// Wait for confirmation
const receipt = await publicClient.waitForTransactionReceipt({ hash });
console.log('Proxy wallet created in transaction:', receipt.transactionHash);

// Verify creation
const newCode = await publicClient.getBytecode({ address: proxyAddress });
if (!newCode || newCode === '0x' || newCode.length
- **Deterministic Address**: The proxy wallet address is deterministically computed from your EOA address using `computeProxyAddress`. This means the address is predictable and can be computed before deployment.
- **Signature Required**: Creating a proxy wallet requires an EIP-712 signature from your EOA. The signature authorizes the creation of the proxy wallet.


## Next Steps


Once you have your proxy wallet address, proceed to the [Getting Started Guide](/api/orderbook-api/getting-started) to learn how to authenticate and interact with the Orderbook API.

---

## Token 授权 (Token Approvals)

# Token Approvals


After creating a proxy wallet, you need to approve token spending allowances to enable trading operations. This guide shows you how to approve the necessary tokens using TypeScript and Viem.


## Overview


To enable trading on the orderbook, you need to approve:


- **USDT (ERC20)** - Approve spending to:

CTF Token contract (for splitting/merging operations)
- CTF Exchange contract (for trading operations)


- **CTF Tokens (ERC1155)** - Approve spending to:

CTF Exchange contract (for trading operations)


## Contract Addresses

**BSC Mainnet:**

- USDT (ERC20): `0x364d05055614B506e2b9A287E4ac34167204cA83`
- CTF Token Contract (ERC1155): `0xc53a8b3bF7934fe94305Ed7f84a2ea8ce1028a12`
- CTF Exchange: `0xF99F5367ce708c66F0860B77B4331301A5597c86`


## Prerequisites


Install required dependencies:


```
npm install viem @safe-global/protocol-kit
```


**Note:** We'll use Safe Protocol Kit for creating Safe transactions, but all interactions will use viem. The Safe SDK can work with viem's transport adapter.


## Step 1: Setup Viem Clients


```
import { createWalletClient, createPublicClient, http, custom } from 'viem';
import { bsc } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';
import Safe, { MetaTransactionData, OperationType } from '@safe-global/protocol-kit';
 
// Setup account and clients
const account = privateKeyToAccount('0x...' as `0x${string}`);
const eoaAddress = account.address;
 
const publicClient = createPublicClient({
  chain: bsc,
  transport: http(),
});
 
const walletClient = createWalletClient({
  account,
  chain: bsc,
  transport: http(),
});
 
// Get proxy wallet address (from previous step)
const proxyWalletAddress = await computeProxyAddress(eoaAddress);
```


## Step 2: Initialize Safe Protocol Kit


Since the proxy wallet is a Gnosis Safe, you need to use the Safe Protocol Kit to create and sign transactions. The Safe SDK can work with viem's transport:


```
// Initialize Safe Protocol Kit with viem transport
const safeProtocolKit = await Safe.init({
  provider: walletClient.transport, // Use viem's transport
  signer: eoaAddress,
  safeAddress: proxyWalletAddress,
});
```


**Note:** Safe transactions will be created and executed directly using the Safe SDK's `executeTransaction` method.


## Step 3: Define Contract ABIs


```
import { parseAbi, encodeFunctionData, maxUint256 } from 'viem';
 
// ERC20 ABI for approve function
const erc20Abi = parseAbi([
  'function approve(address spender, uint256 amount) external returns (bool)',
  'function allowance(address owner, address spender) external view returns (uint256)',
]);
 
// ERC1155 ABI for setApprovalForAll function
const erc1155Abi = parseAbi([
  'function setApprovalForAll(address operator, bool approved) external',
  'function isApprovedForAll(address account, address operator) external view returns (bool)',
]);
```


## Step 4: Check Current Approvals


Before approving, check if approvals are already set:


```
const USDT_ADDRESS = '0x364d05055614B506e2b9A287E4ac34167204cA83' as const;
const CTF_TOKEN_ADDRESS = '0xc53a8b3bF7934fe94305Ed7f84a2ea8ce1028a12' as const;
const CTF_EXCHANGE_ADDRESS = '0xF99F5367ce708c66F0860B77B4331301A5597c86' as const;
 
async function checkApprovals(proxyWalletAddress: `0x${string}`) {
  // Check USDT approval to CTF Token contract
  const usdtToCtfAllowance = await publicClient.readContract({
    address: USDT_ADDRESS,
    abi: erc20Abi,
    functionName: 'allowance',
    args: [proxyWalletAddress, CTF_TOKEN_ADDRESS],
  });
 
  // Check USDT approval to CTF Exchange
  const usdtToExchangeAllowance = await publicClient.readContract({
    address: USDT_ADDRESS,
    abi: erc20Abi,
    functionName: 'allowance',
    args: [proxyWalletAddress, CTF_EXCHANGE_ADDRESS],
  });
 
  // Check CTF Token approval to CTF Exchange
  const ctfToExchangeApproved = await publicClient.readContract({
    address: CTF_TOKEN_ADDRESS,
    abi: erc1155Abi,
    functionName: 'isApprovedForAll',
    args: [proxyWalletAddress, CTF_EXCHANGE_ADDRESS],
  });
 
  return {
    usdtToCtf: usdtToCtfAllowance > 0n,
    usdtToExchange: usdtToExchangeAllowance > 0n,
    ctfToExchange: ctfToExchangeApproved,
  };
}
 
const approvals = await checkApprovals(proxyWalletAddress);
console.log('Current approvals:', approvals);
```


## Step 5: Create Approval Transactions


Create Safe transactions for the approvals:


```
async function createApprovalTransactions(
  proxyWalletAddress: `0x${string}`
): Promise {
  const transactions: MetaTransactionData[] = [];
 
  // Approve USDT to CTF Token contract
  transactions.push({
    to: USDT_ADDRESS,
    data: encodeFunctionData({
      abi: erc20Abi,
      functionName: 'approve',
      args: [CTF_TOKEN_ADDRESS, maxUint256],
    }),
    value: '0',
    operation: OperationType.Call,
  });
 
  // Approve USDT to CTF Exchange
  transactions.push({
    to: USDT_ADDRESS,
    data: encodeFunctionData({
      abi: erc20Abi,
      functionName: 'approve',
      args: [CTF_EXCHANGE_ADDRESS, maxUint256],
    }),
    value: '0',
    operation: OperationType.Call,
  });
 
  // Approve CTF Tokens to CTF Exchange (setApprovalForAll)
  transactions.push({
    to: CTF_TOKEN_ADDRESS,
    data: encodeFunctionData({
      abi: erc1155Abi,
      functionName: 'setApprovalForAll',
      args: [CTF_EXCHANGE_ADDRESS, true],
    }),
    value: '0',
    operation: OperationType.Call,
  });
 
  return transactions;
}
```


## Step 6: Execute Approvals


Create and execute the Safe transaction directly:


```
async function approveTokens(
  proxyWalletAddress: `0x${string}`
) {
  // Create transactions
  const transactions = await createApprovalTransactions(proxyWalletAddress);
 
  // Create Safe transaction
  const safeTransaction = await safeProtocolKit.createTransaction({
    transactions,
  });
 
  // Execute the transaction directly using the Safe SDK
  // The SDK will handle signing and execution
  const executeTxResponse = await safeProtocolKit.executeTransaction(safeTransaction);
 
  console.log('Transaction hash:', executeTxResponse.hash);
  
  // Wait for transaction confirmation using viem
  const receipt = await publicClient.waitForTransactionReceipt({
    hash: executeTxResponse.hash as `0x${string}`,
  });
  
  console.log('Transaction confirmed:', receipt.transactionHash);
  return receipt;
}
```


## Step 7: Verify Approvals


After execution, verify that approvals were set correctly:


```
async function verifyApprovals(proxyWalletAddress: `0x${string}`) {
  const approvals = await checkApprovals(proxyWalletAddress);
 
  if (!approvals.usdtToCtf) {
    throw new Error('USDT approval to CTF Token contract failed');
  }
  if (!approvals.usdtToExchange) {
    throw new Error('USDT approval to CTF Exchange failed');
  }
  if (!approvals.ctfToExchange) {
    throw new Error('CTF Token approval to CTF Exchange failed');
  }
 
  console.log('All approvals verified successfully');
}
 
await verifyApprovals(proxyWalletAddress);
```


## Complete Example


Here's a complete example that checks, creates, and executes approvals:


```
import { createWalletClient, createPublicClient, http, encodeFunctionData, maxUint256, parseAbi } from 'viem';
import { bsc } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';
import Safe, { MetaTransactionData, OperationType } from '@safe-global/protocol-kit';
 
// Contract addresses
const USDT_ADDRESS = '0x364d05055614B506e2b9A287E4ac34167204cA83' as const;
const CTF_TOKEN_ADDRESS = '0xc53a8b3bF7934fe94305Ed7f84a2ea8ce1028a12' as const;
const CTF_EXCHANGE_ADDRESS = '0xF99F5367ce708c66F0860B77B4331301A5597c86' as const;
 
// ABIs
const erc20Abi = parseAbi([
  'function approve(address spender, uint256 amount) external returns (bool)',
  'function allowance(address owner, address spender) external view returns (uint256)',
]);
 
const erc1155Abi = parseAbi([
  'function setApprovalForAll(address operator, bool approved) external',
  'function isApprovedForAll(address account, address operator) external view returns (bool)',
]);
 
async function approveAllTokens(
  eoaAddress: `0x${string}`,
  proxyWalletAddress: `0x${string}`,
  account: ReturnType
) {
  // Setup clients
  const publicClient = createPublicClient({
    chain: bsc,
    transport: http(),
  });
 
  const walletClient = createWalletClient({
    account,
    chain: bsc,
    transport: http(),
  });
 
  // Initialize Safe Protocol Kit with viem transport
  const safeProtocolKit = await Safe.init({
    provider: walletClient.transport,
    signer: eoaAddress,
    safeAddress: proxyWalletAddress,
  });
 
  // Check current approvals
  const [usdtToCtfAllowance, usdtToExchangeAllowance, ctfToExchangeApproved] = await Promise.all([
    publicClient.readContract({
      address: USDT_ADDRESS,
      abi: erc20Abi,
      functionName: 'allowance',
      args: [proxyWalletAddress, CTF_TOKEN_ADDRESS],
    }),
    publicClient.readContract({
      address: USDT_ADDRESS,
      abi: erc20Abi,
      functionName: 'allowance',
      args: [proxyWalletAddress, CTF_EXCHANGE_ADDRESS],
    }),
    publicClient.readContract({
      address: CTF_TOKEN_ADDRESS,
      abi: erc1155Abi,
      functionName: 'isApprovedForAll',
      args: [proxyWalletAddress, CTF_EXCHANGE_ADDRESS],
    }),
  ]);
 
  // Build transactions for missing approvals
  const transactions: MetaTransactionData[] = [];
 
  if (usdtToCtfAllowance === 0n) {
    transactions.push({
      to: USDT_ADDRESS,
      data: encodeFunctionData({
        abi: erc20Abi,
        functionName: 'approve',
        args: [CTF_TOKEN_ADDRESS, maxUint256],
      }),
      value: '0',
      operation: OperationType.Call,
    });
  }
 
  if (usdtToExchangeAllowance === 0n) {
    transactions.push({
      to: USDT_ADDRESS,
      data: encodeFunctionData({
        abi: erc20Abi,
        functionName: 'approve',
        args: [CTF_EXCHANGE_ADDRESS, maxUint256],
      }),
      value: '0',
      operation: OperationType.Call,
    });
  }
 
  if (!ctfToExchangeApproved) {
    transactions.push({
      to: CTF_TOKEN_ADDRESS,
      data: encodeFunctionData({
        abi: erc1155Abi,
        functionName: 'setApprovalForAll',
        args: [CTF_EXCHANGE_ADDRESS, true],
      }),
      value: '0',
      operation: OperationType.Call,
    });
  }
 
  // If all approvals are already set, return early
  if (transactions.length === 0) {
    console.log('All approvals already set');
    return;
  }
 
  // Create Safe transaction
  const safeTransaction = await safeProtocolKit.createTransaction({
    transactions,
  });
 
  // Execute the transaction directly using the Safe SDK
  // The SDK will handle signing and execution
  const executeTxResponse = await safeProtocolKit.executeTransaction(safeTransaction);
 
  console.log('Transaction hash:', executeTxResponse.hash);
 
  // Wait for confirmation using viem
  const receipt = await publicClient.waitForTransactionReceipt({
    hash: executeTxResponse.hash as `0x${string}`,
  });
  
  console.log('Token approvals executed:', receipt.transactionHash);
  return receipt;
}
 
// Usage
const account = privateKeyToAccount('0x...' as `0x${string}`);
const eoaAddress = account.address;
const proxyWalletAddress = await computeProxyAddress(eoaAddress);
 
await approveAllTokens(eoaAddress, proxyWalletAddress, account);
```


## Important Notes


- **Gas Fees**: Executing approvals requires BNB for gas fees on BSC.
- **Max Approval**: The example uses `maxUint256` for ERC20 approvals, which allows unlimited spending. This is standard practice but be aware of the implications.
- **ERC1155 Approval**: `setApprovalForAll` approves all token IDs for the operator. This is the standard approach for ERC1155 tokens.
- **Safe Transactions**: Since the proxy wallet is a Gnosis Safe, all transactions must be created and executed through the Safe Protocol Kit using the `executeTransaction` method.
- **Idempotent**: It's safe to run the approval function multiple times. The example checks existing approvals before creating new transactions.


## Next Steps


After approving tokens, you can proceed to:


- [Place Orders](/api/orderbook-api/orders) - Start trading on the orderbook
- [Get Started Guide](/api/orderbook-api/getting-started) - Complete authentication and trading setup

---

## 身份验证 (Authentication)

# Authentication API Reference


Complete reference documentation for authentication endpoints.


**New to authentication?** Start with the [Getting Started Guide](/api/orderbook-api/getting-started) for a step-by-step walkthrough.


## Authentication Levels


### L1 Authentication (EIP-712)


Used for initial authentication and API key generation. Requires wallet signature.

**Headers Required:**

- `prob_address` - **EOA address** (Externally Owned Account address)
- `prob_signature` - EIP-712 signature **signed by the EOA**
- `prob_timestamp` - Unix timestamp
- `prob_nonce` - Nonce from `/public/api/v1/auth/nonce`


**Important:** `prob_address` must be your EOA address, and the signature must be signed by that EOA.


### L2 Authentication (HMAC)


Used for authenticated API requests, including all orderbook write operations. Requires API key and secret.

**Headers Required:**

- `prob_address` - **EOA address** (same as used in L1 authentication)
- `prob_signature` - HMAC signature
- `prob_timestamp` - Unix timestamp
- `prob_api_key` - API key
- `prob_passphrase` - API passphrase


**Important:** `prob_address` must be your EOA address (not proxy wallet address).


## Generate Nonce


Get a nonce for L1 authentication.


**Endpoint:** `GET /public/api/v1/auth/nonce`


### Example Request


```
curl "https://api.platform_e.markets/public/api/v1/auth/nonce"
```


### Example Response


```
{
  "nonce": "abc123xyz",
  "issuedAt": "2025-01-15T10:30:00Z"
}
```


## Login


Authenticate a user with wallet signature.


**Endpoint:** `POST /public/api/v1/auth/login`


### Request Body


```
{
  "identity": {
    "account": "0x1234...",
    "namespace": "default",
    "chainId": "56",
    "address": "0x1234..."
  },
  "message": "Sign in to Prob...",
  "signature": "0xabc123...",
  "nonce": "abc123xyz",
  "issuedAt": "2025-01-15T10:30:00Z",
  "domain": "prob.vbgf.cc"
}
```


### Parameters


- `identity` (required, object) - User identity information

`account` (required, string) - Account address
- `namespace` (required, string) - Namespace
- `chainId` (required, string) - Chain ID
- `address` (required, string) - Wallet address


- `message` (required, string) - Login message
- `signature` (required, string) - Wallet signature (0x-prefixed hex)
- `nonce` (required, string) - Nonce from nonce endpoint
- `issuedAt` (required, string) - ISO timestamp
- `domain` (required, string) - Domain name


### Example Request


```
curl -X POST "https://api.platform_e.markets/public/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{
    "identity": {
      "account": "0x1234...",
      "namespace": "default",
      "chainId": "56",
      "address": "0x1234..."
    },
    "message": "Sign in to Prob...",
    "signature": "0xabc123...",
    "nonce": "abc123xyz",
    "issuedAt": "2025-01-15T10:30:00Z",
    "domain": "prob.vbgf.cc"
  }'
```


## Logout


Log out the current user.


**Endpoint:** `POST /public/api/v1/auth/logout`


### Example Request


```
curl -X POST "https://api.platform_e.markets/public/api/v1/auth/logout"
```


### Example Response


```
{
  "success": true
}
```


## Verify L1 Headers


Verify L1 authentication headers (EIP-712 signature).


**Endpoint:** `POST /public/api/v1/auth/verify/l1`


### Request Body


```
{
  "chainId": 56
}
```


### Headers


- `prob_address` - User address
- `prob_signature` - EIP-712 signature
- `prob_timestamp` - Unix timestamp
- `prob_nonce` - Nonce


### Example Response


```
{
  "valid": true,
  "address": "0x1234...",
  "chainId": 56,
  "message": "Verification successful"
}
```


## Verify L2 Headers


Verify L2 authentication headers (HMAC signature with API key).


**Endpoint:** `POST /public/api/v1/auth/verify/l2`


### Request Body


```
{
  "chainId": 56,
  "method": "POST",
  "path": "/public/api/v1/order/56",
  "body": {}
}
```


### Headers


- `prob_address` - User address
- `prob_signature` - HMAC signature
- `prob_timestamp` - Unix timestamp
- `prob_api_key` - API key
- `prob_passphrase` - API passphrase


### Example Response


```
{
  "valid": true,
  "address": "0x1234...",
  "chainId": 56,
  "message": "Verification successful"
}
```

---

## API 密钥 (API Keys)

# API Keys API Reference


Complete reference documentation for API key management endpoints.


**Prerequisites:** API key generation requires L1 authentication. See the [Getting Started Guide](/api/orderbook-api/getting-started) for the complete authentication flow.


## Generate API Key


Create a new API key for a specific chain.


**Endpoint:** `POST /public/api/v1/auth/api-key/{chainId}`


### Path Parameters


- `chainId` (required, number) - Chain ID


### Headers (L1 Authentication Required)


- `prob_address` - **EOA address** (Externally Owned Account address)
- `prob_signature` - EIP-712 signature **signed by the EOA**
- `prob_timestamp` - Unix timestamp
- `prob_nonce` - Nonce from nonce endpoint


### Example Request


```
curl -X POST "https://api.platform_e.markets/public/api/v1/auth/api-key/56" \
  -H "prob_address: 0x1234..." \
  -H "prob_signature: 0xabc123..." \
  -H "prob_timestamp: 1705312200" \
  -H "prob_nonce: abc123xyz"
```


### Example Response


```
{
  "apiKey": "pk_live_abc123xyz",
  "secret": "sk_live_def456uvw",
  "passphrase": "my-passphrase"
}
```


**Important:** Store the secret and passphrase securely. They cannot be retrieved later.


---


## Get API Key


Retrieve existing API key information.


**Endpoint:** `GET /public/api/v1/auth/api-key/{chainId}`


### Path Parameters


- `chainId` (required, number) - Chain ID


### Headers (L1 Authentication Required)


- `prob_address` - **EOA address** (same as used for API key generation)
- `prob_signature` - EIP-712 signature **signed by the EOA**
- `prob_timestamp` - Unix timestamp
- `prob_nonce` - Nonce


### Example Request


```
curl "https://api.platform_e.markets/public/api/v1/auth/api-key/56" \
  -H "prob_address: 0x1234..." \
  -H "prob_signature: 0xabc123..." \
  -H "prob_timestamp: 1705312200" \
  -H "prob_nonce: abc123xyz"
```


### Example Response


```
{
  "apiKey": "pk_live_abc123xyz",
  "secret": "sk_live_def456uvw",
  "passphrase": "my-passphrase"
}
```


---


## Delete API Key


Delete an API key.


**Endpoint:** `DELETE /public/api/v1/auth/api-key/{chainId}`


### Path Parameters


- `chainId` (required, number) - Chain ID


### Headers (L1 Authentication Required)


- `prob_address` - **EOA address** (same as used for API key generation)
- `prob_signature` - EIP-712 signature **signed by the EOA**
- `prob_timestamp` - Unix timestamp
- `prob_api_key` - API key to delete
- `prob_passphrase` - API passphrase


### Example Request


```
curl -X DELETE "https://api.platform_e.markets/public/api/v1/auth/api-key/56" \
  -H "prob_address: 0x1234..." \
  -H "prob_signature: 0xabc123..." \
  -H "prob_timestamp: 1705312200" \
  -H "prob_api_key: pk_live_abc123xyz" \
  -H "prob_passphrase: my-passphrase"
```


### Example Response


```
{
  "success": true,
  "message": "API key deleted successfully"
}
```


### Security Notes


- Deleting an API key immediately invalidates it
- All requests using the deleted key will fail
- Generate a new key if you need to continue using the API

---

## 订单 (Orders)

# Orders API Reference


Complete reference documentation for order management endpoints.


**Authentication Required:** All order write operations (place, cancel) require L2 authentication. See the [Getting Started Guide](/api/orderbook-api/getting-started) to learn how to set up L2 authentication.


## Place Order


Create a new order.


**Endpoint:** `POST /public/api/v1/order/{chainId}`


### Path Parameters


- `chainId` (required, number) - Chain ID


### Headers (L2 Authentication Required)


- `prob_address` - User address
- `prob_signature` - HMAC signature
- `prob_timestamp` - Unix timestamp
- `prob_api_key` - API key
- `prob_passphrase` - API passphrase


### Request Body


```
{
  "deferExec": true,
  "order": {
    "salt": "1234567890",
    "maker": "0xPROXY_WALLET...",
    "signer": "0xEOA_ADDRESS...",
    "taker": "0x0000...",
    "tokenId": "0xabc123...",
    "makerAmount": "1000000000000000000",
    "takerAmount": "500000000000000000",
    "side": "BUY",
    "expiration": "1735689600",
    "nonce": "0",
    "feeRateBps": "175",
    "signatureType": 0,
    "signature": "0xdef456..."
  },
  "owner": "0xPROXY_WALLET...",
  "orderType": "GTC"
}
```


**Address Usage:**

- `maker`: Use your **proxy wallet address**
- `signer`: Use your **EOA address** (signs the order)
- `owner`: Use your **proxy wallet address**


### Parameters


- `deferExec` (required, boolean) - Defer execution
- `order` (required, object) - Order details

`salt` (required, string) - Random salt
- `maker` (required, string) - **Proxy wallet address** (the wallet that will hold the position)
- `signer` (required, string) - **EOA address** (the address that signs the order)
- `taker` (required, string) - Taker address (0x0000... for open orders)
- `tokenId` (required, string) - CTF token ID
- `makerAmount` (required, string) - Maker amount in wei
- `takerAmount` (required, string) - Taker amount in wei
- `side` (required, string) - "BUY" or "SELL"
- `expiration` (required, string) - Expiration timestamp
- `nonce` (required, string) - Nonce
- `feeRateBps` (required, string) - Max taker fee in basis points (must be 175-1000)
- `signatureType` (required, number) - Signature type
- `signature` (required, string) - Order signature


- `owner` (required, string) - **Proxy wallet address** (owner of the order)
- `orderType` (required, string) - Order type: "GTC" or "IOC"


### Order Types


- **GTC** (Good Till Cancel) - Order remains active until canceled
- **IOC** (Immediate Or Cancel) - Execute immediately or cancel


### Example Request


```
curl -X POST "https://api.platform_e.markets/public/api/v1/order/56" \
  -H "Content-Type: application/json" \
  -H "prob_address: 0xEOA_ADDRESS..." \
  -H "prob_signature: 0xabc123..." \
  -H "prob_timestamp: 1705312200" \
  -H "prob_api_key: pk_live_abc123xyz" \
  -H "prob_passphrase: my-passphrase" \
  -d '{
    "deferExec": true,
    "order": {
      "salt": "1234567890",
      "maker": "0xPROXY_WALLET...",
      "signer": "0xEOA_ADDRESS...",
      "taker": "0x0000...",
      "tokenId": "0xabc123...",
      "makerAmount": "1000000000000000000",
      "takerAmount": "500000000000000000",
      "side": "BUY",
      "expiration": "1735689600",
      "nonce": "0",
      "feeRateBps": "175",
      "signatureType": 0,
      "signature": "0xdef456..."
    },
    "owner": "0xPROXY_WALLET...",
    "orderType": "GTC"
  }'
```


### Example Response


```
{
  "orderId": 12345,
  "clientOrderId": "my-order-123",
  "symbol": "BTC-USD",
  "side": "BUY",
  "type": "LIMIT",
  "timeInForce": "GTC",
  "price": "0.5",
  "origQty": "1.0",
  "executedQty": "0.0",
  "cumQuote": "0.0",
  "status": "NEW",
  "time": 1705312200000,
  "updateTime": 1705312200000,
  "avgPrice": "0.0",
  "origType": "LIMIT",
  "tokenId": "0xabc123...",
  "ctfTokenId": "0xabc123...",
  "stopPrice": "0.0",
  "orderListId": -1,
  "cumQty": "0.0"
}
```


---


## Get Order


Retrieve order details by order ID.


**Endpoint:** `GET /public/api/v1/orders/{chainId}/{orderId}`


### Path Parameters


- `chainId` (required, number) - Chain ID
- `orderId` (required, string) - Order ID


### Query Parameters


- `tokenId` (required, string) - CTF token ID (symbol)
- `origClientOrderId` (optional, string) - Client order ID
- `needOrigParam` (optional, boolean) - Need original request parameter


### Headers (L2 Authentication Required)


- `prob_address` - **EOA address** (signed by EOA)
- `prob_signature` - HMAC signature
- `prob_timestamp` - Unix timestamp
- `prob_api_key` - API key
- `prob_passphrase` - API passphrase


### Example Request


```
curl "https://api.platform_e.markets/public/api/v1/orders/56/12345?tokenId=0xabc123..." \
  -H "prob_address: 0xEOA_ADDRESS..." \
  -H "prob_signature: 0xabc123..." \
  -H "prob_timestamp: 1705312200" \
  -H "prob_api_key: pk_live_abc123xyz" \
  -H "prob_passphrase: my-passphrase"
```


### Example Response


Same structure as Place Order response.


---


## Cancel Order


Cancel an order by order ID.


**Endpoint:** `DELETE /public/api/v1/order/{chainId}/{orderId}`


### Path Parameters


- `chainId` (required, number) - Chain ID
- `orderId` (required, string) - Order ID


### Query Parameters


- `tokenId` (required, string) - CTF token ID (symbol)
- `origClientOrderId` (optional, string) - Client order ID
- `needOrigParam` (optional, boolean) - Need original request parameter


### Headers (L2 Authentication Required)


- `prob_address` - **EOA address** (signed by EOA)
- `prob_signature` - HMAC signature
- `prob_timestamp` - Unix timestamp
- `prob_api_key` - API key
- `prob_passphrase` - API passphrase


### Example Request


```
curl -X DELETE "https://api.platform_e.markets/public/api/v1/order/56/12345?tokenId=0xabc123..." \
  -H "prob_address: 0xEOA_ADDRESS..." \
  -H "prob_signature: 0xabc123..." \
  -H "prob_timestamp: 1705312200" \
  -H "prob_api_key: pk_live_abc123xyz" \
  -H "prob_passphrase: my-passphrase"
```


### Example Response


Same structure as Place Order response, with `status: "CANCELED"`.


---


## Get Open Orders


Retrieve all open orders for a user.


**Endpoint:** `GET /public/api/v1/orders/{chainId}/open`


### Path Parameters


- `chainId` (required, number) - Chain ID


### Query Parameters


- `eventId` (optional, string) - Filter by event ID
- `token_ids` (optional, array) - Filter by token IDs
- `page` (optional, number) - Page number
- `limit` (optional, number) - Results per page


### Headers (L2 Authentication Required)


- `prob_address` - **EOA address** (signed by EOA)
- `prob_signature` - HMAC signature
- `prob_timestamp` - Unix timestamp
- `prob_api_key` - API key
- `prob_passphrase` - API passphrase


### Example Request


```
curl "https://api.platform_e.markets/public/api/v1/orders/56/open?page=1&limit=20" \
  -H "prob_address: 0xEOA_ADDRESS..." \
  -H "prob_signature: 0xabc123..." \
  -H "prob_timestamp: 1705312200" \
  -H "prob_api_key: pk_live_abc123xyz" \
  -H "prob_passphrase: my-passphrase"
```


### Example Response


```
{
  "orders": [
    {
      "orderId": 12345,
      "symbol": "BTC-USD",
      "side": "BUY",
      "status": "NEW",
      ...
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 50
  }
}
```

---

## 订单簿 (Orderbook)

# Orderbook Data


Endpoints for accessing Central Limit Order Book data including prices, order books, and historical data.


## Get Price


Get the current price for a specific token.


**Endpoint:** `GET /public/api/v1/price`


### Query Parameters


- `token_id` (required, string) - CTF token ID
- `side` (required, string) - "BUY" or "SELL"


### Example Request


```
curl "https://api.platform_e.markets/public/api/v1/price?token_id=0xabc123...&side=BUY"
```


### Example Response


```
{
  "price": "0.65"
}
```


---


## Get Prices


Get prices for multiple tokens in a single request.


**Endpoint:** `POST /public/api/v1/prices`


### Request Body


```
[
  {
    "token_id": "0xabc123...",
    "side": "BUY"
  },
  {
    "token_id": "0xdef456...",
    "side": "SELL"
  }
]
```


### Example Request


```
curl -X POST "https://api.platform_e.markets/public/api/v1/prices" \
  -H "Content-Type: application/json" \
  -d '[
    {
      "token_id": "0xabc123...",
      "side": "BUY"
    },
    {
      "token_id": "0xdef456...",
      "side": "SELL"
    }
  ]'
```


### Example Response


```
{
  "0xabc123...": {
    "BUY": "0.65",
    "SELL": "0.60"
  },
  "0xdef456...": {
    "BUY": "0.45",
    "SELL": "0.40"
  }
}
```


---


## Get Midpoint


Get the midpoint price between bid and ask for a token.


**Endpoint:** `GET /public/api/v1/midpoint`


### Query Parameters


- `token_id` (required, string) - CTF token ID


### Example Request


```
curl "https://api.platform_e.markets/public/api/v1/midpoint?token_id=0xabc123..."
```


### Example Response


```
{
  "mid": "0.625"
}
```


---


## Get Order Book


Get the complete order book (bids and asks) for a token.


**Endpoint:** `GET /public/api/v1/book`


### Query Parameters


- `token_id` (required, string) - CTF token ID


### Example Request


```
curl "https://api.platform_e.markets/public/api/v1/book?token_id=0xabc123..."
```


### Example Response


```
{
  "market": "BTC-USD",
  "asset_id": "0xabc123...",
  "timestamp": "1705312200",
  "hash": "0xdef456...",
  "bids": [
    {
      "price": "0.65",
      "size": "1000"
    },
    {
      "price": "0.64",
      "size": "500"
    }
  ],
  "asks": [
    {
      "price": "0.66",
      "size": "800"
    },
    {
      "price": "0.67",
      "size": "1200"
    }
  ],
  "min_order_size": "0.01",
  "tick_size": "0.001",
  "neg_risk": false
}
```


---


## Subscribe to Order Book Updates (WebSocket)


Subscribe to real-time order book updates using WebSocket public streams.


**WebSocket URL:** `wss://ws.platform_e.markets/public/api/v1`


### Topic Format


- `book:{tokenId}` - Order book updates for a specific token


You can subscribe to multiple tokens in one call.


### TypeScript Example (prob-sdk)


```
import { createClobClient } from '@pancakeswap/prob-sdk';
 
const client = createClobClient({
  baseUrl: 'https://api.platform_e.markets/public/api/v1',
  wsUrl: 'wss://ws.platform_e.markets/public/api/v1',
  chainId: 56,
});
 
const tokenId1 = '743...';
const tokenId2 = '668...';
 
const sub = client.subscribePublicStream(
  [`book:${tokenId1}`, `book:${tokenId2}`],
  (data) => {
    console.log('Order book update:', data);
  }
);
 
// Later, unsubscribe when no longer needed.
sub.unsubscribe();
```


### Notes


- Use CTF token IDs as `tokenId`.
- The stream is public and does not require API-key authentication.
- Always call `sub.unsubscribe()` when a page/component unmounts to avoid leaking WebSocket connections.


---


## Price History


Get historical price data for a token.


**Endpoint:** `GET /public/api/v1/prices-history`


### Query Parameters


- `market` (required, string) - Market identifier (asset id)
- `startTs` (optional, number) - Start timestamp
- `endTs` (optional, number) - End timestamp
- `interval` (optional, string) - Time interval: "max", "1m", "1h", "6h", "1d", "1w"
- `fidelity` (optional, number) - Data fidelity level


### Example Request


```
curl "https://api.platform_e.markets/public/api/v1/prices-history?market=0xabc123...&interval=1h&startTs=1705312200&endTs=1705315800"
```


### Example Response


```
{
  "history": [
    {
      "t": 1705312200,
      "p": 0.65
    },
    {
      "t": 1705315800,
      "p": 0.66
    }
  ]
}
```


### Interval Options


- `max` - Maximum available data
- `1m` - 1 minute intervals
- `1h` - 1 hour intervals
- `6h` - 6 hour intervals
- `1d` - 1 day intervals
- `1w` - 1 week intervals

---

## 交易 (Trades)

# Trades API


Endpoints for retrieving trade history and information.


## Get Trades


Get trade history with cursor-based pagination.


**Endpoint:** `GET /public/api/v1/trade/{chainId}`


### Path Parameters


- `chainId` (required, number) - Chain ID


### Query Parameters


- `tokenId` (required, string) - CTF token ID (symbol)
- `before` (optional, string) - Encoded cursor for time filtering (get trades before this time)
- `after` (optional, string) - Encoded cursor for time filtering (get trades after this time)
- `next_cursor` (optional, string) - Encoded cursor for pagination (next page)
- `limit` (optional, number, default: 10) - Maximum number of trades to return


### Headers (L2 Authentication Required)


- `prob_address` - **EOA address** (signed by EOA)
- `prob_signature` - HMAC signature
- `prob_timestamp` - Unix timestamp
- `prob_api_key` - API key
- `prob_passphrase` - API passphrase


### Example Request


```
curl "https://api.platform_e.markets/public/api/v1/trade/56?tokenId=0xabc123...&limit=20" \
  -H "prob_address: 0x1234..." \
  -H "prob_signature: 0xabc123..." \
  -H "prob_timestamp: 1705312200" \
  -H "prob_api_key: pk_live_abc123xyz" \
  -H "prob_passphrase: my-passphrase"
```


### Example Response


```
{
  "trades": [
    {
      "id": 12345,
      "orderId": 67890,
      "symbol": "BTC-USD",
      "price": "0.65",
      "qty": "1.0",
      "quoteQty": "0.65",
      "commission": "0.001",
      "commissionAsset": "USDC",
      "time": 1705312200000,
      "buyer": true,
      "maker": false,
      "counterpartyId": 11111
    }
  ],
  "next_cursor": "eyJ0aW1lIjoxNzA1MzEyMjAwMDAwfQ=="
}
```


### Pagination


Use the `next_cursor` from the response to fetch the next page:


```
curl "https://api.platform_e.markets/public/api/v1/trade/56?tokenId=0xabc123...&next_cursor=eyJ0aW1lIjoxNzA1MzEyMjAwMDAwfQ=="
```


---


## Get Public Trades


Get public trade history (no authentication required).


**Endpoint:** `GET /public/api/v1/trades`


### Query Parameters


- `user` (optional, string) - User Profile Address (0x-prefixed, 40 hex chars)
- `limit` (optional, number, default: 100) - Maximum number of trades to return
- `offset` (optional, number, default: 0) - Offset for pagination
- `takerOnly` (optional, boolean, default: true) - Filter to taker trades only
- `filterType` (optional, string) - Filter type: "CASH" or "TOKENS" (must be provided with filterAmount)
- `filterAmount` (optional, number) - Filter amount (must be provided with filterType)
- `market` (optional, string or array) - Comma-separated list of condition IDs. Mutually exclusive with eventId
- `eventId` (optional, string or array) - Comma-separated list of event IDs. Mutually exclusive with market
- `side` (optional, string) - Trade side: "BUY" or "SELL"


### Example Request


```
curl "https://api.platform_e.markets/public/api/v1/trades?user=0x1234...&limit=50&side=BUY"
```


### Example Response


```
[
  {
    "proxyWallet": "0x1234...",
    "side": "BUY",
    "asset": "USDC",
    "conditionId": "0xabc123...",
    "size": 1.0,
    "price": 0.65,
    "timestamp": 1705312200000,
    "title": "Will BTC exceed $100k?",
    "slug": "btc-100k",
    "icon": "https://...",
    "eventSlug": "btc-usd-2025-11",
    "outcome": "Yes",
    "outcomeIndex": 0,
    "name": "John Doe",
    "pseudonym": "trader123",
    "bio": "Crypto trader",
    "profileImage": "https://...",
    "profileImageOptimized": "https://...",
    "transactionHash": "0xdef456..."
  }
]
```

---

## 数据 (Data)

# User Data


Endpoints for retrieving user activity, positions, and profit/loss data.


## User Activity


Get user activity feed with comprehensive filtering options.


**Endpoint:** `GET /public/api/v1/activity`


### Query Parameters


- `user` (required, string) - User address
- `limit` (optional, number) - Maximum number of results
- `offset` (optional, number) - Offset for pagination
- `market` (optional, string or array) - Comma-separated list of condition IDs. Mutually exclusive with eventId
- `eventId` (optional, number or array) - Comma-separated list of event IDs. Mutually exclusive with market
- `type` (optional, array) - Activity types: "TRADE", "SPLIT", "MERGE", "REDEEM", "REWARD", "CONVERSION"
- `start` (optional, number) - Start timestamp
- `end` (optional, number) - End timestamp
- `sortBy` (optional, string) - Sort by: "TIMESTAMP", "TOKENS", "CASH"
- `sortDirection` (optional, string) - Sort direction: "ASC" or "DESC"
- `side` (optional, string) - Trade side: "BUY" or "SELL"


### Example Request


```
curl "https://api.platform_e.markets/public/api/v1/activity?user=0x1234...&limit=100&offset=0&sortBy=TIMESTAMP&sortDirection=DESC"
```


### Example Response


```
[
  {
    "proxyWallet": "0x1234...",
    "timestamp": 1766021317660,
    "conditionId": "0x2019c8f7a5614febc00d175f1774ff9d9ffb0c5a6476fb277d64af3e2a90f9f6",
    "type": "TRADE",
    "size": 4.34,
    "usdcSize": 2.9946,
    "transactionHash": "0xfdb33dbfbe3dc88b43bfec4c18e484bd3a4bbd5602ef14bb5811a1ea82bfc0c0",
    "price": 0.69,
    "asset": "11800194545320447162805717721654917296903656967731164403423073642765210545273",
    "side": "BUY",
    "outcomeIndex": 1,
    "title": "Will the Grizzlies win against the Timberwolves?",
    "slug": "will-grizzlies-win-vs-timberwolves-2025-12-17",
    "icon": "",
    "eventSlug": "nba-grizzlies-vs-timberwolves-dec-17-2025",
    "outcome": "MIN",
    "name": "",
    "pseudonym": "",
    "bio": "",
    "profileImage": "",
    "profileImageOptimized": ""
  }
]
```


---


## Current Position


Get user's current positions.


**Endpoint:** `GET /public/api/v1/position/current`


### Query Parameters


- `user` (required, string) - User address
- `limit` (optional, number) - Maximum number of results
- `eventId` (optional, number) - Filter by event ID


### Example Request


```
curl "https://api.platform_e.markets/public/api/v1/position/current?user=0x1234...&limit=100"
```


Or filter by event ID:


```
curl "https://api.platform_e.markets/public/api/v1/position/current?eventId=115&user=0x1234..."
```


### Example Response


```
[
  {
    "asset": "11800194545320447162805717721654917296903656967731164403423073642765210545273",
    "conditionId": "0xd25e8f124e6b6577bd6a5731f33c2d327a0e5c320f2d22a5f6f5196688de88ed",
    "size": 4.34,
    "avgPrice": 0.69,
    "initialValue": 3.9744,
    "currentValue": 0,
    "cashPnl": -2.9946,
    "percentPnl": -100,
    "totalBought": 5.76,
    "realizedPnl": -2.4261999999999997,
    "percentRealizedPnl": -61.045692431561996,
    "curPrice": 0,
    "redeemable": true,
    "mergeable": false,
    "title": "Will the Grizzlies win against the Timberwolves?",
    "slug": "will-grizzlies-win-vs-timberwolves-2025-12-17",
    "icon": "",
    "eventSlug": "nba-grizzlies-vs-timberwolves-dec-17-2025",
    "outcome": "MIN",
    "outcomeIndex": 1,
    "oppositeOutcome": "MEM",
    "oppositeAsset": "106808096526227578757866083311477692286787530503432408976144301670100489402587",
    "endDate": "2025-12-17 21:00:00+00",
    "negativeRisk": false
  }
]
```


---


## Profit and Loss (P&L)


Get profit and loss data for a user.


**Endpoint:** `GET /public/api/v1/pnl`


### Query Parameters


- `user_address` (required, string) - User address


### Example Request


```
curl "https://api.platform_e.markets/public/api/v1/pnl?user_address=0x1234..."
```


### Example Response


```
[
  {
    "t": 1766407351099,
    "p": -2.1762
  },
  {
    "t": 1766410951099,
    "p": -2.1762
  },
  {
    "t": 1766414551099,
    "p": -2.1762
  }
]
```

---
