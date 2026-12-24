// 消耗品 mint 即時監聽:WebSocket 訂閱為主,連線 / 重連時用 eth_getLogs 補查漏掉的區塊
import { reactive } from 'vue'
import {
  CONSUME_CONTRACT, CONSUME_MINT_FILTER, HENESYS_RPC_URL, HENESYS_WS_URL,
  LOG_CHUNK_BLOCKS, SELECTOR_BURNED, SELECTOR_ON_CHAIN, decodeTransferItems, encodeTokenCall,
} from '../constants/mintChain.js'

const STORAGE_KEY = 'msucp.mintWatch.v1'
const DEFAULT_WATCH = [{ id: '2358026', mode: 'first' }]
const MAX_EVENTS = 200
const HISTORY_BLOCKS = 300 // 首次連線先載入的近期紀錄(不通知)
const OVERLAP_BLOCKS = 5 // 重連補查時往前重疊,靠去重避免漏接
const STALL_MS = 30000 // 平均約 2 秒一個區塊;超過此時間沒新區塊視為斷線
const RETRY_MAX_MS = 30000

const hex = (n) => '0x' + n.toString(16)

async function rpc(method, params) {
  const res = await fetch(HENESYS_RPC_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(20000),
  })
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`)
  const body = await res.json()
  if (body.error) throw new Error(body.error.message || 'RPC error')
  return body.result
}

/** 查詢 mint 數量;registered = false 表示合約上沒有這個 ID */
export async function queryMint(id, block = 'latest') {
  const read = (selector) =>
    rpc('eth_call', [{ to: CONSUME_CONTRACT, data: encodeTokenCall(selector, id) }, block])
  try {
    const [onChain, burned] = (await Promise.all([read(SELECTOR_ON_CHAIN), read(SELECTOR_BURNED)])).map(BigInt)
    return { id, registered: true, onChain, burned, total: onChain + burned }
  } catch (e) {
    if (/token is not exist/.test(e.message)) {
      return { id, registered: false, onChain: 0n, burned: 0n, total: 0n }
    }
    throw e
  }
}

function loadWatch() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (!Array.isArray(raw)) return DEFAULT_WATCH.map((w) => ({ ...w }))
    const seen = new Set()
    return raw
      .filter((w) => w && /^\d{1,10}$/.test(w.id) && !seen.has(w.id) && seen.add(w.id))
      .map((w) => ({ id: String(w.id), mode: w.mode === 'every' ? 'every' : 'first' }))
  } catch {
    return DEFAULT_WATCH.map((w) => ({ ...w }))
  }
}

const state = reactive({
  status: 'idle', // idle | connecting | live | retrying
  syncing: false,
  error: '',
  head: 0,
  watch: loadWatch(),
  events: [], // { key, id, amount, block, tx, to, history, first }  first: true | false | null(未判斷)
})

let ws = null
let running = false
let retryMs = 1000
let retryTimer = null
let stallTimer = null
let syncTimer = null
let session = 0 // start / stop 皆遞增,讓前一輪未完成的補查失效
let startHead = null // 開始監聽時的區塊;此區塊(含)以前視為歷史紀錄,不通知
let gapFrom = null // 尚未補查完成的起始區塊
let resync = false // 補查途中又重新連線 → 完成後再補一輪
let onMint = null
const seenLogs = new Set()
const firstNotified = new Set()

function saveWatch() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.watch))
  } catch { /* 無法寫入時僅本次有效 */ }
}

function addWatch(id, mode = 'first') {
  if (state.watch.some((w) => w.id === id)) return
  state.watch.push({ id, mode: mode === 'every' ? 'every' : 'first' })
  saveWatch()
}
function removeWatch(id) {
  state.watch = state.watch.filter((w) => w.id !== id)
  saveWatch()
}
function setWatchMode(id, mode) {
  const w = state.watch.find((x) => x.id === id)
  if (!w) return
  w.mode = mode === 'every' ? 'every' : 'first'
  saveWatch()
}

async function checkWatched(event) {
  // 前一個區塊淨 mint 為 0 → 視為首次(曾 mint 但全數 melt 的道具也會符合)
  try {
    event.first = (await queryMint(event.id, hex(event.block - 1))).total === 0n
  } catch {
    event.first = null
  }
  if (event.history) return
  const w = state.watch.find((x) => x.id === event.id)
  if (!w) return
  if (w.mode === 'first') {
    // 無法判斷時仍通知,寧可多報不漏報
    if (event.first === false || firstNotified.has(event.id)) return
    firstNotified.add(event.id)
  }
  onMint?.(event)
}

function ingest(log) {
  if (log.removed) return
  const logKey = `${log.transactionHash}:${log.logIndex}`
  if (seenLogs.has(logKey)) return
  seenLogs.add(logKey)
  const block = parseInt(log.blockNumber, 16)
  const history = startHead !== null && block <= startHead
  for (const { id, amount } of decodeTransferItems(log)) {
    const event = reactive({
      key: `${logKey}:${id}`, id, amount, block,
      tx: log.transactionHash, to: '0x' + log.topics[3].slice(26), history, first: null,
    })
    const at = state.events.findIndex((e) => e.block <= block)
    state.events.splice(at < 0 ? state.events.length : at, 0, event)
    if (state.watch.some((w) => w.id === id)) checkWatched(event)
  }
  if (state.events.length > MAX_EVENTS) state.events.length = MAX_EVENTS
}

/** 補查 gapFrom ~ 最新區塊;失敗保留進度稍後重試 */
async function syncGap() {
  if (state.syncing) {
    resync = true
    return
  }
  clearTimeout(syncTimer)
  const current = session
  state.syncing = true
  try {
    do {
      resync = false
      const head = parseInt(await rpc('eth_blockNumber', []), 16)
      if (current !== session) return
      state.head = Math.max(state.head, head)
      if (startHead === null) {
        startHead = head
        gapFrom = Math.max(0, head - HISTORY_BLOCKS)
      }
      while (gapFrom <= head) {
        const to = Math.min(gapFrom + LOG_CHUNK_BLOCKS - 1, head)
        const logs = await rpc('eth_getLogs', [
          { ...CONSUME_MINT_FILTER, fromBlock: hex(gapFrom), toBlock: hex(to) },
        ])
        if (current !== session) return
        logs.forEach(ingest)
        gapFrom = to + 1
      }
      if (resync) gapFrom = Math.max(0, head - OVERLAP_BLOCKS)
    } while (resync)
    gapFrom = null
    state.error = ''
  } catch (e) {
    if (current !== session) return
    state.error = e.message
    syncTimer = setTimeout(syncGap, 5000)
  } finally {
    if (current === session) state.syncing = false
  }
}

function armStallTimer(socket) {
  clearTimeout(stallTimer)
  stallTimer = setTimeout(() => dropped(socket), STALL_MS)
}

function dropped(socket) {
  if (socket !== ws) return
  ws = null
  clearTimeout(stallTimer)
  socket.close()
  if (!running) return
  if (startHead !== null && gapFrom === null) gapFrom = Math.max(0, state.head - OVERLAP_BLOCKS)
  state.status = 'retrying'
  retryTimer = setTimeout(connect, retryMs)
  retryMs = Math.min(retryMs * 2, RETRY_MAX_MS)
}

function connect() {
  const socket = new WebSocket(HENESYS_WS_URL)
  ws = socket
  armStallTimer(socket)
  socket.onopen = () => {
    if (socket !== ws) return
    const sub = (id, params) =>
      socket.send(JSON.stringify({ jsonrpc: '2.0', id, method: 'eth_subscribe', params }))
    sub(1, ['logs', CONSUME_MINT_FILTER])
    sub(2, ['newHeads'])
  }
  socket.onmessage = (msg) => {
    if (socket !== ws) return
    const body = JSON.parse(msg.data)
    if (body.error) {
      state.error = body.error.message
      dropped(socket)
      return
    }
    if (body.id === 1) {
      // 訂閱成立後才補查,兩者重疊、中間不會有空窗
      state.status = 'live'
      syncGap()
      return
    }
    const result = body.params?.result
    if (result?.topics) ingest(result)
    else if (result?.number) {
      state.head = Math.max(state.head, parseInt(result.number, 16))
      retryMs = 1000
      armStallTimer(socket)
    }
  }
  socket.onclose = () => dropped(socket)
}

function start(callback) {
  onMint = callback
  if (running) return
  running = true
  state.error = ''
  state.status = 'connecting'
  // 手動停止後再開始:停止期間的 mint 視為歷史紀錄,不通知
  session++
  state.head = 0
  startHead = null
  gapFrom = null
  retryMs = 1000
  connect()
}

function stop() {
  running = false
  session++
  state.syncing = false
  clearTimeout(retryTimer)
  clearTimeout(stallTimer)
  clearTimeout(syncTimer)
  const socket = ws
  ws = null
  socket?.close()
  state.status = 'idle'
}

export function useMintWatch() {
  return { state, start, stop, addWatch, removeWatch, setWatchMode, queryMint }
}
