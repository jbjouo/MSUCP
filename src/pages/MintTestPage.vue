<script setup>
// 消耗品 mint 測試頁(不在選單,只能打網址 /mint-test 進入)— 直接讀 Henesys 鏈上合約
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMintWatch } from '../composables/useMintWatch.js'
import { explorerTokenUrl, marketInventoryUrl, parseTokenId } from '../constants/mintChain.js'

const { t } = useI18n()
const { state, start, stop, addWatch, removeWatch, setWatchMode, queryMint } = useMintWatch()

const input = ref('2358026')
const querying = ref(false)
const result = ref(null)
const queryError = ref('')
const onlyWatched = ref(false)
const alerts = ref([])
const permission = ref('Notification' in window ? Notification.permission : 'unsupported')

const watchedIds = computed(() => new Set(state.watch.map((w) => w.id)))
const shownEvents = computed(() =>
  onlyWatched.value ? state.events.filter((e) => watchedIds.value.has(e.id)) : state.events,
)
const verdict = computed(() => {
  if (!result.value) return ''
  if (!result.value.registered) return 'unregistered'
  return result.value.total > 0n ? 'minted' : 'notMinted'
})

const fmt = (n) => n.toLocaleString()
const short = (h) => `${h.slice(0, 8)}…${h.slice(-6)}`

function readInput() {
  const id = parseTokenId(input.value)
  queryError.value = id ? '' : t('mintTest.invalidInput')
  return id
}

async function runQuery() {
  const id = readInput()
  if (!id || querying.value) return
  querying.value = true
  result.value = null
  try {
    result.value = await queryMint(id)
  } catch (e) {
    queryError.value = t('mintTest.queryFailed', { msg: e.message })
  } finally {
    querying.value = false
  }
}

// 已 mint 過的道具用「只通知首次」永遠不會通知 → 加入時預設改「每次」,清單上也提示
const mintedIds = ref(new Set())
async function checkMinted(id) {
  try {
    const minted = (await queryMint(id)).total > 0n
    if (minted) mintedIds.value = new Set(mintedIds.value).add(id)
    return minted
  } catch {
    return null
  }
}
async function watchInput() {
  const id = readInput()
  if (!id || watchedIds.value.has(id)) return
  // 查不到狀態時也用「每次」,寧可多報不漏報
  addWatch(id, (await checkMinted(id)) === false ? 'first' : 'every')
}

// 系統通知送出結果:'' | sent | shown | error | promptIgnored — 被擋時讓使用者看得到卡在哪一步
const notifyResult = ref('')

function pushNotification(title, body) {
  if (permission.value !== 'granted') return
  notifyResult.value = 'sent'
  try {
    const n = new Notification(title, { body, requireInteraction: true })
    n.onshow = () => { notifyResult.value = 'shown' }
    n.onerror = () => { notifyResult.value = 'error' }
    n.onclick = () => {
      window.focus()
      n.close()
    }
  } catch {
    // 部分行動瀏覽器不支援建構式
    notifyResult.value = 'error'
  }
}

// 提示音 + 分頁標題:不受系統通知設定影響。瀏覽器要求先點過頁面才能發聲
const soundOn = ref(true)
let audio = null
function unlockAudio() {
  if (!window.AudioContext) return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') audio.resume().catch(() => {})
}
function beep() {
  if (!soundOn.value || audio?.state !== 'running') return
  for (const [i, freq] of [880, 1175].entries()) {
    const at = audio.currentTime + i * 0.18
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.2, at)
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.17)
    osc.connect(gain).connect(audio.destination)
    osc.start(at)
    osc.stop(at + 0.18)
  }
}

let originalTitle = null
function markTitle(title) {
  if (!document.hidden) return
  originalTitle ??= document.title
  document.title = `🔔 ${title}`
}
function restoreTitle() {
  if (document.hidden || originalTitle === null) return
  document.title = originalTitle
  originalTitle = null
}

function raiseAlert(key, title, body) {
  alerts.value.unshift({ key, title, body })
  alerts.value.length = Math.min(alerts.value.length, 20)
  beep()
  markTitle(title)
  pushNotification(title, body)
}

function notify(event) {
  raiseAlert(
    event.key,
    t(event.first ? 'mintTest.alertFirst' : 'mintTest.alertMint', { id: event.id }),
    t('mintTest.alertBody', { amount: fmt(event.amount), block: event.block }),
  )
}
function sendTest() {
  raiseAlert(`test-${Date.now()}`, t('mintTest.testTitle'), t('mintTest.testBody'))
}

async function enableNotification() {
  notifyResult.value = ''
  permission.value = await Notification.requestPermission()
  if (permission.value === 'granted') sendTest()
  else if (permission.value === 'default') notifyResult.value = 'promptIgnored'
}
function refreshPermission() {
  if ('Notification' in window) permission.value = Notification.permission
}

onMounted(() => {
  runQuery()
  start(notify)
  state.watch.forEach((w) => checkMinted(w.id))
  document.addEventListener('visibilitychange', restoreTitle)
  window.addEventListener('focus', refreshPermission)
  window.addEventListener('pointerdown', unlockAudio)
})
onBeforeUnmount(() => {
  stop()
  document.removeEventListener('visibilitychange', restoreTitle)
  window.removeEventListener('focus', refreshPermission)
  window.removeEventListener('pointerdown', unlockAudio)
  if (originalTitle !== null) document.title = originalTitle
  audio?.close()
})
</script>

<template>
  <div class="mt-page">
    <header class="mt-head">
      <h1>{{ t('mintTest.title') }}</h1>
      <span class="mt-badge">TEST</span>
    </header>

    <section class="mt-card">
      <h2>{{ t('mintTest.query') }}</h2>
      <form class="mt-row" @submit.prevent="runQuery">
        <input v-model="input" class="mt-input" :placeholder="t('mintTest.placeholder')" :aria-label="t('mintTest.placeholder')" />
        <button class="mt-btn" type="submit" :disabled="querying">{{ querying ? t('mintTest.querying') : t('mintTest.query') }}</button>
        <button class="mt-btn mt-btn--sub" type="button" @click="watchInput">{{ t('mintTest.addWatch') }}</button>
      </form>
      <p v-if="queryError" class="mt-error">{{ queryError }}</p>
      <div v-if="result" class="mt-result">
        <a :href="explorerTokenUrl(result.id)" target="_blank" rel="noopener">{{ result.id }}</a>
        <b :class="`mt-verdict--${verdict}`">{{ t(`mintTest.verdict.${verdict}`) }}</b>
        <template v-if="result.registered">
          <span>{{ t('mintTest.total') }} {{ fmt(result.total) }}</span>
          <span>{{ t('mintTest.onChain') }} {{ fmt(result.onChain) }}</span>
          <span>{{ t('mintTest.burned') }} {{ fmt(result.burned) }}</span>
        </template>
      </div>
      <p class="mt-muted">{{ t('mintTest.netNote') }}</p>
    </section>

    <section class="mt-card">
      <h2>{{ t('mintTest.watchList') }}</h2>
      <p v-if="!state.watch.length" class="mt-muted">{{ t('mintTest.watchEmpty') }}</p>
      <div v-for="w in state.watch" :key="w.id" class="mt-row mt-watch">
        <a :href="explorerTokenUrl(w.id)" target="_blank" rel="noopener">{{ w.id }}</a>
        <select class="mt-input" :value="w.mode" :aria-label="t('mintTest.notifyMode')" @change="setWatchMode(w.id, $event.target.value)">
          <option value="first">{{ t('mintTest.modeFirst') }}</option>
          <option value="every">{{ t('mintTest.modeEvery') }}</option>
        </select>
        <button class="mt-btn mt-btn--sub" type="button" @click="removeWatch(w.id)">{{ t('mintTest.remove') }}</button>
        <span v-if="w.mode === 'first' && mintedIds.has(w.id)" class="mt-error">{{ t('mintTest.firstNever') }}</span>
      </div>
      <div class="mt-row">
        <button v-if="permission === 'default'" class="mt-btn" type="button" @click="enableNotification">{{ t('mintTest.enableNotify') }}</button>
        <span v-else class="mt-muted">{{ t(`mintTest.permission.${permission}`) }}</span>
        <button class="mt-btn mt-btn--sub" type="button" @click="sendTest">{{ t('mintTest.sendTest') }}</button>
        <label><input v-model="soundOn" type="checkbox" /> {{ t('mintTest.sound') }}</label>
      </div>
      <p v-if="notifyResult" class="mt-notify" role="status">{{ t(`mintTest.notifyResult.${notifyResult}`) }}</p>
      <p class="mt-muted">{{ t('mintTest.keepOpen') }}</p>
      <ul v-if="alerts.length" class="mt-alerts" aria-live="polite">
        <li v-for="a in alerts" :key="a.key"><b>{{ a.title }}</b> {{ a.body }}</li>
      </ul>
    </section>

    <section class="mt-card">
      <h2>{{ t('mintTest.live') }}</h2>
      <div class="mt-row">
        <span :class="`mt-status mt-status--${state.status}`">{{ t(`mintTest.status.${state.status}`) }}</span>
        <span v-if="state.head">{{ t('mintTest.block') }} {{ state.head }}</span>
        <span v-if="state.syncing" class="mt-muted">{{ t('mintTest.syncing') }}</span>
        <button v-if="state.status === 'idle'" class="mt-btn" type="button" @click="start(notify)">{{ t('mintTest.start') }}</button>
        <button v-else class="mt-btn mt-btn--sub" type="button" @click="stop">{{ t('mintTest.stop') }}</button>
        <label><input v-model="onlyWatched" type="checkbox" /> {{ t('mintTest.onlyWatched') }}</label>
      </div>
      <p v-if="state.error" class="mt-error">{{ t('mintTest.queryFailed', { msg: state.error }) }}</p>
      <div class="mt-table-wrap">
        <table class="mt-table">
          <thead>
            <tr>
              <th>{{ t('mintTest.block') }}</th><th>{{ t('mintTest.itemId') }}</th><th>{{ t('mintTest.amount') }}</th>
              <th>{{ t('mintTest.receiver') }}</th><th>{{ t('mintTest.tx') }}</th><th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="e in shownEvents" :key="e.key" :class="{ 'mt-hit': watchedIds.has(e.id) }">
              <td>{{ e.block }}</td>
              <td><a :href="explorerTokenUrl(e.id)" target="_blank" rel="noopener">{{ e.id }}</a></td>
              <td>{{ fmt(e.amount) }}</td>
              <td :title="e.to">
                {{ short(e.to) }}
                <a class="mt-jump" :href="marketInventoryUrl(e.to)" target="_blank" rel="noopener" :aria-label="t('mintTest.openInventoryOf', { address: e.to })">{{ t('mintTest.openInventory') }} ↗</a>
              </td>
              <td :title="e.tx">{{ short(e.tx) }}</td>
              <td>
                <span v-if="e.first" class="mt-tag mt-tag--first">{{ t('mintTest.first') }}</span>
                <span v-if="!e.history" class="mt-tag">{{ t('mintTest.new') }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="!shownEvents.length" class="mt-muted">{{ t('mintTest.noEvents') }}</p>
    </section>
  </div>
</template>

<style scoped>
.mt-page { padding: 1rem 1.25rem 3rem; color: #e8edf2; max-width: 960px; }
.mt-page a { color: #7cc4f0; }
.mt-head { display: flex; align-items: center; gap: 0.75rem; margin-bottom: 0.75rem; }
.mt-head h1 { font-size: 1.2rem; margin: 0; }
.mt-badge { font-size: 0.65rem; padding: 2px 6px; border-radius: 4px; background: #ff8a3d; color: #1a1a1a; font-weight: 800; }
.mt-card { background: #1a1f2c; border: 1px solid #2f3642; border-radius: 8px; padding: 0.8rem 1rem; margin-bottom: 1rem; font-size: 0.85rem; }
.mt-card h2 { font-size: 0.9rem; color: #ffc857; margin: 0 0 0.6rem; }
.mt-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; margin-bottom: 0.5rem; }
.mt-row .mt-input:first-child { flex: 1 1 260px; }
.mt-input { min-width: 0; background: #232838; color: #e8edf2; border: 1px solid #3d4554; border-radius: 4px; padding: 0.3rem 0.5rem; }
.mt-btn { background: #2f7099; color: #fff; border: 1px solid transparent; border-radius: 4px; padding: 0.3rem 0.8rem; cursor: pointer; }
.mt-btn:disabled { opacity: 0.6; cursor: default; }
.mt-btn--sub { background: #232838; border-color: #3d4554; }
.mt-muted { color: #8ea6b8; margin: 0.3rem 0; }
.mt-error { color: #ff8a8a; margin: 0.3rem 0; }
.mt-result { display: flex; flex-wrap: wrap; gap: 0.4rem 1rem; }
.mt-notify { color: #ffc857; margin: 0.3rem 0; }
.mt-verdict--minted { color: #7fe08f; }
.mt-verdict--notMinted { color: #ffc857; }
.mt-verdict--unregistered { color: #ff8a8a; }
.mt-alerts { margin: 0.5rem 0 0; padding: 0; list-style: none; }
.mt-alerts li { padding: 0.4rem 0.6rem; margin-top: 0.3rem; background: #2d2a1c; border: 1px solid #ffc857; border-radius: 4px; }
.mt-status--live { color: #7fe08f; }
.mt-status--retrying, .mt-status--connecting { color: #ffc857; }
.mt-table-wrap { overflow: auto; max-height: 460px; }
.mt-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; white-space: nowrap; }
.mt-table th, .mt-table td { text-align: left; padding: 0.3rem 0.6rem; border-bottom: 1px solid #2f3642; }
.mt-table th { position: sticky; top: 0; background: #1a1f2c; color: #8ea6b8; }
.mt-page .mt-jump { margin-left: 6px; padding: 1px 6px; font-size: 0.7rem; color: #fff; background: #232838; border: 1px solid #3d4554; border-radius: 4px; text-decoration: none; }
.mt-page .mt-jump:hover { border-color: #7cc4f0; }
.mt-hit { background: #2d2a1c; }
.mt-tag { font-size: 0.7rem; padding: 1px 6px; border-radius: 4px; background: #2f7099; color: #fff; margin-right: 4px; }
.mt-tag--first { background: #ffc857; color: #1a1a1a; }
</style>
