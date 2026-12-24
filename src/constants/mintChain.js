// Henesys 鏈 (Avalanche L1, chain ID 68414) 消耗品 mint 查詢 — 直接讀合約,不經官方 API
export const HENESYS_RPC_URL = 'https://henesys-rpc.msu.io'
export const HENESYS_WS_URL = 'wss://henesys-rpc.msu.io/ws'

// MaplestoryConsume (ERC-1155);token ID = 道具 ID
export const CONSUME_CONTRACT = '0x3413d3b37a05e3c20c8fb93f54d55539966a9997'

export const TOPIC_TRANSFER_SINGLE = '0xc3d58168c5ae7397731d063d5bbf3d657854427343f4c083240f7aacaa2d0f62'
export const TOPIC_TRANSFER_BATCH = '0x4a39dc06d4c0dbc64b70af90fd698a233a518aa5d07e595d983b8c0526c8f7fb'
const ZERO_TOPIC = '0x' + '0'.repeat(64)

// from = 零地址 → mint
export const CONSUME_MINT_FILTER = {
  address: CONSUME_CONTRACT,
  topics: [[TOPIC_TRANSFER_SINGLE, TOPIC_TRANSFER_BATCH], null, ZERO_TOPIC],
}

// getTokenIssuedAmount 對已流通道具也回 0,不可用;淨 mint = 鏈上現存 + 已銷毀
// 送回遊戲內 (melt) 只減少鏈上現存、不計入已銷毀(已用事件對帳)→ 淨 mint 會下降,0 不代表從未 mint
export const SELECTOR_ON_CHAIN = '0xc8d35b88' // getTokenOnChainAmount(uint256)
export const SELECTOR_BURNED = '0xfdd08a74' // getTokenOnChainBurnedAmount(uint256)

// RPC 單次 eth_getLogs 範圍過大會回 500(5,000 可、100,000 不可)
export const LOG_CHUNK_BLOCKS = 2000

const ID_RE = /^\d{1,10}$/

/** 道具 ID 或 explorer 連結 → 道具 ID 字串;無法辨識(含其他合約的連結)回 null */
export function parseTokenId(input) {
  const text = String(input ?? '').trim()
  if (ID_RE.test(text)) return String(Number(text))
  const m = text.match(/\/nfts\/erc1155\/(0x[0-9a-f]{40})\/(\d{1,10})(?:[/?#]|$)/i)
  return m && m[1].toLowerCase() === CONSUME_CONTRACT ? String(Number(m[2])) : null
}

export function encodeTokenCall(selector, id) {
  return selector + BigInt(id).toString(16).padStart(64, '0')
}

/** TransferSingle / TransferBatch 的 data → [{ id, amount }](同 ID 合併) */
export function decodeTransferItems(log) {
  const words = (log.data.slice(2).match(/.{64}/g) || []).map((w) => BigInt('0x' + w))
  if (log.topics[0] === TOPIC_TRANSFER_SINGLE) {
    return [{ id: String(words[0]), amount: words[1] }]
  }
  const idsAt = Number(words[0] / 32n)
  const amountsAt = Number(words[1] / 32n)
  const totals = new Map()
  for (let i = 1; i <= Number(words[idsAt]); i++) {
    const id = String(words[idsAt + i])
    totals.set(id, (totals.get(id) || 0n) + words[amountsAt + i])
  }
  return [...totals].map(([id, amount]) => ({ id, amount }))
}

export function explorerTokenUrl(id) {
  return `https://msu-explorer.xangle.io/nfts/erc1155/${CONSUME_CONTRACT}/${id}/transfers`
}

export function marketInventoryUrl(address) {
  return `https://msu.io/marketplace/inventory/${address}`
}
