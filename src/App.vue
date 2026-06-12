<template>
  <div class="app">
    <!-- 지도 영역 -->
    <div class="map-area">
      <MapView
        ref="map"
        :rider="rider"
        :orders="mapOrders"
        :activeOrder="activeOrder"
        :recommendedId="null"
        :riderStatus="riderStatus"
        :activeLeg1="activeLeg1"
        :activeLeg2="activeLeg2"
        :previewLeg1="null"
        :previewLeg2="null"
        :previewOrder="null"
        :initialCenter="[scenario.startLat, scenario.startLng]"
        :sequencePath="sequencePath"
      />
      <div class="status-chip" :class="statusClass">{{ statusLabel }}</div>
      <div class="speed-control">
        <span class="speed-label">속도</span>
        <select v-model.number="speed" :disabled="simPhase === 'running'">
          <option :value="10">10×</option>
          <option :value="20">20×</option>
          <option :value="30">30×</option>
          <option :value="60">60×</option>
        </select>
      </div>
      <button class="btn-reset-view" @click="$refs.map.resetView()" title="전체 경로 보기">⊙</button>
      <div class="map-stats">
        <StatsBar :stats="stats" :elapsedMins="totalMins" />
      </div>
    </div>

    <!-- 사이드바 -->
    <aside class="sidebar">

      <!-- 시나리오 선택 -->
      <div class="sidebar-section">
        <div class="section-title">시나리오</div>
        <select class="scenario-select" v-model="scenarioKey" :disabled="simPhase === 'running'" @change="onScenarioChange">
          <option v-for="k in scenarioKeys" :key="k" :value="k">{{ SCENARIOS[k].label }} ({{ SCENARIOS[k].region }})</option>
        </select>
      </div>

      <!-- 알고리즘 비교 표 -->
      <div class="sidebar-section" v-if="algoResults">
        <div class="section-title">알고리즘 비교</div>
        <table class="compare-table">
          <thead>
            <tr>
              <th class="col-label"></th>
              <th v-for="(ak, i) in algoKeys" :key="ak"
                  :class="['col-algo', selectedAlgo === ak && 'selected', bestAlgo === ak && 'best']"
                  @click="selectedAlgo = ak; resetSim()">
                {{ algoLabels[i] }}
                <span v-if="bestAlgo === ak" class="best-badge">최고</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="row-label">순서</td>
              <td v-for="ak in algoKeys" :key="ak"
                  :class="['col-algo', selectedAlgo === ak && 'selected']">
                {{ algoResults[ak].sequence.join('→') }}
              </td>
            </tr>
            <tr>
              <td class="row-label">총시간(분)</td>
              <td v-for="ak in algoKeys" :key="ak"
                  :class="['col-algo', selectedAlgo === ak && 'selected']">
                {{ algoResults[ak].time.toFixed(1) }}
              </td>
            </tr>
            <tr>
              <td class="row-label">지연(분)</td>
              <td v-for="ak in algoKeys" :key="ak"
                  :class="['col-algo', selectedAlgo === ak && 'selected', algoResults[ak].delay > 0 && 'delay-warn']">
                {{ algoResults[ak].delay.toFixed(1) }}
              </td>
            </tr>
            <tr>
              <td class="row-label">순수익(원)</td>
              <td v-for="ak in algoKeys" :key="ak"
                  :class="['col-algo', selectedAlgo === ak && 'selected', algoResults[ak].net < 0 && 'negative']">
                {{ algoResults[ak].net.toLocaleString() }}
              </td>
            </tr>
            <tr class="row-eff">
              <td class="row-label">효율(원/분)</td>
              <td v-for="ak in algoKeys" :key="ak"
                  :class="['col-algo', selectedAlgo === ak && 'selected', bestAlgo === ak && 'best-eff']">
                {{ Math.round(algoResults[ak].eff) }}
              </td>
            </tr>
          </tbody>
        </table>
        <p class="compare-hint">열을 클릭하면 해당 알고리즘으로 시뮬레이션합니다</p>
      </div>

      <!-- 시뮬레이션 제어 -->
      <div class="sidebar-section">
        <div class="sim-header">
          <span class="section-title">시뮬레이션</span>
          <span class="algo-tag">{{ algoLabels[algoKeys.indexOf(selectedAlgo)] }}</span>
        </div>
        <button
          :class="['btn-run', simPhase === 'running' ? 'stop' : 'start']"
          @click="simPhase === 'running' ? resetSim() : startSim()"
          :disabled="!algoResults"
        >
          {{ simPhase === 'running' ? '중단' : simPhase === 'done' ? '다시 시작' : '시뮬레이션 시작' }}
        </button>
      </div>

      <!-- 배달 현황 (실행 중) -->
      <div v-if="simPhase === 'running' && activeOrder" class="sidebar-section">
        <div class="active-notice">
          <div class="active-label">배달 중 ({{ currentStepIdx + 1 }}/{{ orderedOrders.length }})</div>
          <div class="active-route">
            <span class="seq-num">{{ currentStepIdx + 1 }}</span>
            {{ shortAddr(activeOrder.pickupAddr) }}
            <span class="arr">→</span>
            {{ shortAddr(activeOrder.dropoffAddr) }}
          </div>
          <div class="active-status">{{ riderStatusLabel }}</div>
        </div>
      </div>

      <!-- 완료 요약 -->
      <div v-if="simPhase === 'done'" class="sidebar-section">
        <div class="done-notice">
          <div class="done-title">✓ 시뮬레이션 완료</div>
          <div class="done-row"><span>총시간</span><strong>{{ algoResults[selectedAlgo].time.toFixed(1) }}분</strong></div>
          <div class="done-row"><span>총수익</span><strong>₩{{ algoResults[selectedAlgo].fee.toLocaleString() }}</strong></div>
          <div class="done-row"><span>지연패널티</span><strong :class="algoResults[selectedAlgo].penalty > 0 ? 'negative' : ''">-₩{{ algoResults[selectedAlgo].penalty.toLocaleString() }}</strong></div>
          <div class="done-row highlight"><span>순수익</span><strong>₩{{ algoResults[selectedAlgo].net.toLocaleString() }}</strong></div>
          <div class="done-row"><span>시간당 수익</span><strong>{{ Math.round(algoResults[selectedAlgo].eff) }}원/분</strong></div>
        </div>
      </div>

      <!-- 주문 목록 (수행 순서대로) -->
      <div class="sidebar-section orders-section" v-if="algoResults">
        <div class="section-title">
          수행 순서
          <span class="order-count">{{ orderedOrders.length }}건</span>
        </div>
        <div class="orders-list">
          <div
            v-for="(o, idx) in orderedOrders"
            :key="o.id"
            :class="['order-card', simPhase === 'running' && idx === currentStepIdx && 'active', simPhase === 'running' && idx < currentStepIdx && 'done-card', simPhase === 'done' && 'done-card']"
          >
            <div class="card-seq">{{ idx + 1 }}</div>
            <div class="card-body">
              <div class="card-header">
                <span class="card-id">주문 {{ o.id }}</span>
                <span class="card-fee">₩{{ o.fee.toLocaleString() }}</span>
              </div>
              <div class="card-route">
                {{ shortAddr(o.pickupAddr) }}
                <span class="arr">→</span>
                {{ shortAddr(o.dropoffAddr) }}
              </div>
              <div class="card-meta">
                <span>대기 {{ o.wait.toFixed(1) }}분</span>
                <span class="sep">·</span>
                <span>배달 {{ o.service.toFixed(1) }}분</span>
                <span class="sep">·</span>
                <span :class="algoResults[selectedAlgo].steps[idx]?.delay > 0 ? 'delay-warn' : ''">
                  마감 {{ o.deadline.toFixed(0) }}분
                </span>
              </div>
              <!-- 완료 후 각 주문의 실제 결과 -->
              <div v-if="simPhase !== 'idle' && algoResults[selectedAlgo].steps[idx]" class="card-result">
                <span>도착 {{ algoResults[selectedAlgo].steps[idx].arrivalTime.toFixed(1) }}분</span>
                <span v-if="algoResults[selectedAlgo].steps[idx].delay > 0" class="delay-warn">
                  지연 {{ algoResults[selectedAlgo].steps[idx].delay.toFixed(1) }}분
                </span>
                <span v-else class="on-time">정시</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </aside>

    <!-- 배달 완료 모달 -->
    <ExplanationModal
      :visible="modalVisible"
      :data="modalData"
      @close="onModalClose"
    />
  </div>
</template>

<script>
import MapView from './components/MapView.vue'
import StatsBar from './components/StatsBar.vue'
import ExplanationModal from './components/ExplanationModal.vue'
import { SCENARIOS, SCENARIO_KEYS } from './lib/scenarioData.js'
import { runAllAlgorithms, haversine, LAMBDA } from './lib/algorithms.js'
import { fetchOSRMRoute, interpolateRoute } from './lib/routing.js'

export default {
  name: 'App',
  components: { MapView, StatsBar, ExplanationModal },

  data() {
    const scenarioKey = '단거리만'
    const scenario = SCENARIOS[scenarioKey]
    const algoResults = runAllAlgorithms(scenario)
    return {
      SCENARIOS,
      scenarioKeys: SCENARIO_KEYS,
      algoKeys: ['dfs', 'greedy', 'astar'],
      algoLabels: ['DFS', 'Greedy', 'A*'],

      scenarioKey,
      selectedAlgo: 'astar',
      speed: 30,

      rider: { lat: scenario.startLat, lng: scenario.startLng },
      riderStatus: 'idle',

      algoResults,

      simPhase: 'idle',   // 'idle' | 'running' | 'done'
      currentStepIdx: -1,
      activeOrder: null,
      activeLeg1: null,
      activeLeg2: null,

      stats: { revenue: 0, penalty: 0, completedCount: 0 },
      totalMins: 0,

      modalVisible: false,
      modalData: null,
      _modalResolve: null,
      _animTimer: null,
      _modalAutoClose: null,
    }
  },

  computed: {
    scenario() {
      return SCENARIOS[this.scenarioKey]
    },

    orderedOrders() {
      if (!this.algoResults) return []
      const result = this.algoResults[this.selectedAlgo]
      return result.sequence.map(id => this.scenario.orders.find(o => o.id === id))
    },

    // MapView에 넘길 형태로 변환된 주문 목록
    mapOrders() {
      if (!this.algoResults) return []
      const result = this.algoResults[this.selectedAlgo]
      return this.orderedOrders.map((o, idx) => this.toMapOrder(o, idx))
    },

    sequencePath() {
      // 시뮬레이션 실행 중엔 계획 경로선 숨김 (활성 경로가 대신 표시)
      if (this.simPhase === 'running' || !this.algoResults) return []
      const seq = this.algoResults[this.selectedAlgo].sequence
      const path = [{ lat: this.scenario.startLat, lng: this.scenario.startLng }]
      for (const id of seq) {
        const o = this.scenario.orders.find(o => o.id === id)
        if (!o) continue
        path.push({ lat: o.pickupLat,  lng: o.pickupLng })
        path.push({ lat: o.dropoffLat, lng: o.dropoffLng })
      }
      return path
    },

    bestAlgo() {
      if (!this.algoResults) return null
      const effs = { dfs: this.algoResults.dfs.eff, greedy: this.algoResults.greedy.eff, astar: this.algoResults.astar.eff }
      return Object.entries(effs).sort((a, b) => b[1] - a[1])[0][0]
    },

    statusLabel() {
      if (this.simPhase === 'idle') return '대기'
      if (this.riderStatus === 'to_restaurant') return '픽업 이동 중'
      if (this.riderStatus === 'to_customer') return '배달 이동 중'
      if (this.simPhase === 'running') return '픽업 중'
      if (this.simPhase === 'done') return '완료'
      return '대기'
    },

    statusClass() {
      if (this.riderStatus === 'to_restaurant') return 'status-moving'
      if (this.riderStatus === 'to_customer') return 'status-delivering'
      return 'status-idle'
    },

    riderStatusLabel() {
      if (this.riderStatus === 'to_restaurant') return '가게로 이동 중...'
      if (this.riderStatus === 'to_customer') return '고객에게 배달 중...'
      return '픽업 대기 중...'
    },
  },

  methods: {
    shortAddr(addr) {
      return addr.replace(/^부산광역시\s*/, '').replace(/^부산\s+/, '')
    },

    // 알고리즘 order → MapView가 기대하는 형식으로 변환
    toMapOrder(order, seqIdx) {
      const seq = this.algoResults[this.selectedAlgo].sequence
      const rank = seqIdx + 1
      return {
        ...order,
        restaurantLat: order.pickupLat,
        restaurantLng: order.pickupLng,
        restaurantEmoji: ['①', '②', '③'][seqIdx] ?? '📦',
        restaurantName: this.shortAddr(order.pickupAddr),
        customerLat: order.dropoffLat,
        customerLng: order.dropoffLng,
        customerName: this.shortAddr(order.dropoffAddr),
        distance: (haversine({ lat: order.pickupLat, lng: order.pickupLng }, { lat: order.dropoffLat, lng: order.dropoffLng }) / 1000).toFixed(2),
        estimatedMins: order.service,
        deadlineMins: order.deadline,
        status: 'available',
      }
    },

    onScenarioChange() {
      this.resetSim()
      this.rider = { lat: this.scenario.startLat, lng: this.scenario.startLng }
      this.algoResults = runAllAlgorithms(this.scenario)
      this.$nextTick(() => this.$refs.map?.resetView())
    },

    resetSim() {
      clearTimeout(this._animTimer)
      clearTimeout(this._modalAutoClose)
      this._animTimer = null
      this._modalAutoClose = null
      if (this._modalResolve) { this._modalResolve(); this._modalResolve = null }
      this.simPhase = 'idle'
      this.currentStepIdx = -1
      this.activeOrder = null
      this.activeLeg1 = null
      this.activeLeg2 = null
      this.riderStatus = 'idle'
      this.stats = { revenue: 0, penalty: 0, completedCount: 0 }
      this.totalMins = 0
      this.modalVisible = false
      this.rider = { lat: this.scenario.startLat, lng: this.scenario.startLng }
    },

    async startSim() {
      this.resetSim()
      this.simPhase = 'running'

      const result = this.algoResults[this.selectedAlgo]
      let currentLoc = 'START'

      for (let i = 0; i < result.sequence.length; i++) {
        if (this.simPhase !== 'running') break

        this.currentStepIdx = i
        const orderId = result.sequence[i]
        const order = this.scenario.orders.find(o => o.id === orderId)
        // MapView가 기대하는 restaurantLat/Lng 형식으로 변환해서 넘김
        this.activeOrder = this.toMapOrder(order, i)

        const riderPos  = { ...this.rider }
        const pickupPos = { lat: order.pickupLat, lng: order.pickupLng }
        const dropoffPos = { lat: order.dropoffLat, lng: order.dropoffLng }

        // OSRM 경로 요청 (실패 시 직선)
        const [rt1, rt2] = await Promise.all([
          fetchOSRMRoute(riderPos, pickupPos),
          fetchOSRMRoute(pickupPos, dropoffPos),
        ])

        const coords1 = rt1?.coords  ?? [riderPos,  pickupPos]
        const distM1  = rt1?.distanceM ?? haversine(riderPos, pickupPos)
        const coords2 = rt2?.coords  ?? [pickupPos, dropoffPos]
        const distM2  = rt2?.distanceM ?? haversine(pickupPos, dropoffPos)

        this.activeLeg1 = coords1
        this.activeLeg2 = coords2

        // 애니메이션: 현재 위치 → 픽업
        this.riderStatus = 'to_restaurant'
        await this.animateOnRoute(coords1, distM1)
        if (this.simPhase !== 'running') break

        // 픽업 대기 (최대 400ms — 시각적 확인용, 실제 대기시간은 알고리즘 결과에 반영)
        this.riderStatus = 'idle'
        await this.delay(400)
        if (this.simPhase !== 'running') break

        // 애니메이션: 픽업 → 전달
        this.riderStatus = 'to_customer'
        await this.animateOnRoute(coords2, distM2)
        if (this.simPhase !== 'running') break

        this.riderStatus = 'idle'
        this.activeLeg1 = null
        this.activeLeg2 = null

        // 통계 업데이트 (알고리즘 결과에서 읽음)
        const step = result.steps[i]
        const penalty = Math.round(LAMBDA * step.delay)
        this.stats.revenue += order.fee
        this.stats.penalty += penalty
        this.stats.completedCount++
        this.totalMins = step.arrivalTime
        currentLoc = order.dropoffAddr

        // 배달 완료 모달
        await this.showModal(order, step)
        if (this.simPhase !== 'running') break

        this.activeOrder = null
      }

      if (this.simPhase === 'running') {
        this.simPhase = 'done'
        this.currentStepIdx = -1
        this.activeOrder = null
      }
    },

    animateOnRoute(coords, distanceM) {
      // 시각화 애니메이션 속도 (실제 시간과 무관, speed 배속 적용)
      const animSec = Math.max(0.6, (distanceM / 1000 / 15) * 3600 / this.speed)
      return new Promise(resolve => {
        let acc = 0, last = null
        const tick = () => {
          const now = Date.now()
          if (last !== null) acc += (now - last) / 1000
          last = now
          const t = Math.min(acc / animSec, 1)
          const pos = interpolateRoute(coords, t)
          if (pos) this.rider = pos
          if (t < 1) {
            this._animTimer = setTimeout(tick, 50)
          } else {
            this.rider = { ...coords[coords.length - 1] }
            resolve()
          }
        }
        this._animTimer = setTimeout(tick, 50)
      })
    },

    delay(ms) {
      return new Promise(resolve => setTimeout(resolve, Math.max(100, ms)))
    },

    showModal(order, step) {
      this.modalData = {
        order: {
          ...order,
          restaurantEmoji: '📦',
          restaurantName: this.shortAddr(order.pickupAddr),
          customerName: this.shortAddr(order.dropoffAddr),
          deadlineMins: order.deadline,
        },
        actualMins: step.arrivalTime,
        penalty: Math.round(LAMBDA * step.delay),
        algorithm: this.selectedAlgo,
        mode: 'algo',
      }
      this.modalVisible = true
      return new Promise(resolve => {
        this._modalResolve = resolve
        // 2.5초 후 자동 닫기 (사용자가 먼저 닫으면 취소됨)
        this._modalAutoClose = setTimeout(() => this.onModalClose(), 2500)
      })
    },

    onModalClose() {
      clearTimeout(this._modalAutoClose)
      this.modalVisible = false
      if (this._modalResolve) {
        const r = this._modalResolve
        this._modalResolve = null
        r()
      }
    },
  },

  mounted() {
    // 초기 지도 시점을 시나리오 위치로 설정
    this.$nextTick(() => this.$refs.map?.resetView())
  },
}
</script>

<style scoped>
.app {
  display: flex;
  height: 100vh;
  width: 100vw;
  overflow: hidden;
  background: white;
}

/* ── 지도 영역 ─────────────────────────────────────────── */
.map-area {
  flex: 1;
  position: relative;
  overflow: hidden;
}

.status-chip {
  position: absolute;
  top: 14px;
  left: 14px;
  z-index: 1000;
  padding: 5px 13px;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 600;
  background: white;
  box-shadow: 0 2px 8px rgba(0,0,0,.12);
  pointer-events: none;
}
.status-idle { color: #64748b; }
.status-moving { color: #f97316; }
.status-delivering { color: #2563eb; }

.btn-reset-view {
  position: absolute;
  bottom: 18px;
  right: 14px;
  z-index: 1000;
  width: 40px;
  height: 40px;
  border: none;
  background: white;
  border-radius: 10px;
  font-size: 20px;
  cursor: pointer;
  box-shadow: 0 2px 10px rgba(0,0,0,.15);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #64748b;
  transition: color .15s, box-shadow .15s;
}
.btn-reset-view:hover { color: #2563eb; box-shadow: 0 3px 14px rgba(37,99,235,.2); }

.map-stats {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 1000;
  width: max-content;
}

.speed-control {
  position: absolute;
  bottom: 18px;
  left: 14px;
  z-index: 1000;
  display: flex;
  align-items: center;
  gap: 6px;
  background: white;
  padding: 5px 10px;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0,0,0,.1);
}
.speed-label { font-size: 11px; color: #64748b; }
.speed-control select {
  border: none;
  font-size: 12px;
  font-weight: 600;
  color: #1e293b;
  cursor: pointer;
  background: transparent;
  outline: none;
}

/* ── 사이드바 ─────────────────────────────────────────── */
.sidebar {
  width: 320px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  border-left: 1px solid #e2e8f0;
  background: white;
  overflow-y: auto;
}

.sidebar-section {
  padding: 12px 14px;
  border-bottom: 1px solid #f1f5f9;
  flex-shrink: 0;
}

.section-title {
  font-size: 11px;
  font-weight: 700;
  color: #94a3b8;
  text-transform: uppercase;
  letter-spacing: .05em;
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}
.order-count {
  background: #f1f5f9;
  color: #64748b;
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 10px;
}

/* 시나리오 셀렉트 */
.scenario-select {
  width: 100%;
  padding: 8px 10px;
  border: 1.5px solid #e2e8f0;
  border-radius: 8px;
  font-size: 13px;
  color: #1e293b;
  background: white;
  cursor: pointer;
  outline: none;
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%2394a3b8' d='M6 8L1 3h10z'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 10px center;
}
.scenario-select:disabled { opacity: .6; cursor: default; }

/* 비교 테이블 */
.compare-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
.compare-table th, .compare-table td {
  padding: 5px 6px;
  text-align: center;
}
.compare-table th {
  font-size: 11px;
  font-weight: 700;
  color: #64748b;
  border-bottom: 1.5px solid #e2e8f0;
  cursor: pointer;
  transition: color .15s;
}
.compare-table th:hover { color: #2563eb; }
.compare-table th.selected { color: #2563eb; background: #eff6ff; border-radius: 4px 4px 0 0; }
.compare-table th.best { position: relative; }
.best-badge {
  display: inline-block;
  margin-left: 4px;
  font-size: 9px;
  background: #fef3c7;
  color: #92400e;
  padding: 1px 4px;
  border-radius: 6px;
  font-weight: 700;
}
.col-label { text-align: left; color: #94a3b8; font-size: 11px; font-weight: 600; }
.row-label { text-align: left; color: #94a3b8; font-size: 11px; padding-right: 4px; white-space: nowrap; }
.col-algo.selected { background: #f8faff; font-weight: 600; color: #1e293b; }
.col-algo.best-eff { color: #2563eb; font-weight: 700; }
.col-algo.delay-warn { color: #ef4444; }
.col-algo.negative { color: #ef4444; }
.row-eff td { font-size: 13px; }
.compare-table tr:nth-child(even) td { background: #fafafa; }
.compare-hint {
  font-size: 10px;
  color: #cbd5e1;
  margin: 6px 0 0;
  text-align: center;
}

/* 시뮬레이션 버튼 */
.sim-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.algo-tag {
  font-size: 11px;
  font-weight: 700;
  color: #2563eb;
  background: #dbeafe;
  padding: 2px 8px;
  border-radius: 10px;
}
.btn-run {
  width: 100%;
  padding: 11px 0;
  border: none;
  border-radius: 9px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: background .15s, opacity .15s;
}
.btn-run.start { background: #2563eb; color: white; }
.btn-run.start:hover { background: #1d4ed8; }
.btn-run.stop  { background: #fee2e2; color: #dc2626; }
.btn-run.stop:hover  { background: #fecaca; }
.btn-run:disabled { opacity: .5; cursor: default; }

/* 배달 중 알림 */
.active-notice {
  background: #f0f9ff;
  border: 1.5px solid #bae6fd;
  border-radius: 9px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.active-label { font-size: 10px; font-weight: 700; color: #0369a1; text-transform: uppercase; letter-spacing: .04em; }
.active-route { font-size: 12px; color: #0c4a6e; display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.active-status { font-size: 11px; color: #0ea5e9; }
.seq-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  background: #0369a1;
  color: white;
  border-radius: 50%;
  font-size: 10px;
  font-weight: 700;
  flex-shrink: 0;
}
.arr { color: #94a3b8; font-size: 10px; }

/* 완료 알림 */
.done-notice {
  background: #f0fdf4;
  border: 1.5px solid #bbf7d0;
  border-radius: 9px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.done-title { font-size: 13px; font-weight: 700; color: #15803d; margin-bottom: 4px; }
.done-row { display: flex; justify-content: space-between; font-size: 12px; color: #374151; }
.done-row.highlight { border-top: 1px solid #bbf7d0; padding-top: 6px; margin-top: 2px; font-size: 13px; font-weight: 600; color: #15803d; }
.done-row strong { font-weight: 700; }
.done-row .negative { color: #ef4444; }

/* 주문 카드 */
.orders-section { flex: 1; overflow-y: auto; border-bottom: none; }
.orders-list { display: flex; flex-direction: column; gap: 6px; }

.order-card {
  display: flex;
  border: 1.5px solid #e2e8f0;
  border-radius: 9px;
  overflow: hidden;
  background: white;
  transition: border-color .15s, opacity .3s;
}
.order-card.active {
  border-color: #0ea5e9;
  background: #f0f9ff;
  box-shadow: 0 0 0 2px rgba(14,165,233,.15);
}
.order-card.done-card { opacity: .55; }

.card-seq {
  width: 28px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 700;
  background: #f1f5f9;
  color: #64748b;
}
.order-card.active .card-seq { background: #0ea5e9; color: white; }

.card-body { flex: 1; padding: 9px 11px; display: flex; flex-direction: column; gap: 4px; }
.card-header { display: flex; align-items: center; gap: 6px; }
.card-id { font-size: 11px; color: #94a3b8; }
.card-fee { margin-left: auto; font-size: 13px; font-weight: 700; color: #1e293b; }
.card-route { font-size: 12px; color: #374151; display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.card-meta { font-size: 11px; color: #94a3b8; display: flex; align-items: center; gap: 4px; }
.sep { color: #cbd5e1; }
.delay-warn { color: #ef4444; font-weight: 600; }
.on-time { color: #16a34a; font-weight: 600; }
.card-result { font-size: 11px; display: flex; align-items: center; gap: 6px; padding-top: 2px; border-top: 1px dashed #f1f5f9; }
</style>
