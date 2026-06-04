<template>
  <div class="app">
    <!-- Map -->
    <div class="map-area">
      <MapView
        ref="map"
        :rider="rider"
        :orders="pendingOrders"
        :activeOrder="activeOrder"
        :recommendedId="recommendation ? recommendation.recommendedId : null"
        :riderStatus="riderStatus"
        :activeLeg1="activeLeg1"
        :activeLeg2="activeLeg2"
        :previewLeg1="previewLeg1"
        :previewLeg2="previewLeg2"
        :previewOrder="previewOrder"
      />
      <div class="status-chip" :class="statusClass">{{ statusLabel }}</div>
      <div class="speed-control">
        <span class="speed-label">속도</span>
        <select v-model.number="speed" :disabled="!!activeOrder">
          <option :value="10">10×</option>
          <option :value="20">20×</option>
          <option :value="30">30×</option>
          <option :value="60">60×</option>
        </select>
      </div>
      <button class="btn-reset-view" @click="$refs.map.resetView()" title="현재 경로 보기">⊙</button>
      <div class="map-stats">
        <StatsBar :stats="stats" :elapsedSecs="elapsedSecs" />
      </div>
    </div>

    <!-- Sidebar -->
    <aside class="sidebar">
      <div class="sidebar-top">
        <button :class="['btn-run', started ? 'stop' : 'start']" @click="toggleSimulation">
          {{ started ? '운행 종료' : '운행 시작' }}
        </button>
      </div>

      <div class="sidebar-section">
        <ModeToggle v-model="mode" />
      </div>

      <div v-if="mode === 'algo'" class="sidebar-section">
        <AlgoPanel v-model="algorithm" />
      </div>

      <div class="sidebar-section orders-section">
        <div class="section-title">
          대기 주문
          <span class="order-count">{{ availableOrders.length }}건</span>
        </div>

        <div v-if="!started" class="empty-state">
          <p>운행 시작을 누르면<br>주문이 들어옵니다</p>
        </div>

        <div v-else-if="pendingOrders.length === 0 && phase === 'idle'" class="loading-state">
          <div class="spinner"></div>
          <span>주문 받는 중...</span>
        </div>

        <!-- 현재 배달 중 -->
        <div v-if="activeOrder" class="active-notice">
          <div class="active-label">배달 중</div>
          <div class="active-route">
            {{ activeOrder.restaurantEmoji }} {{ activeOrder.restaurantName }}
            <span class="arr">→</span>
            {{ activeOrder.customerName }}
          </div>
          <div class="active-status">{{ activeOrderStatus }}</div>
        </div>

        <!-- 다음 콜 예약됨 -->
        <div v-if="nextOrder" class="next-notice">
          <div class="next-label">다음 콜 예약</div>
          <div class="next-route">
            {{ nextOrder.restaurantEmoji }} {{ nextOrder.restaurantName }}
            <span class="arr">→</span>
            {{ nextOrder.customerName }}
          </div>
        </div>

        <div v-if="started && pendingOrders.length > 0" class="orders-list">
          <div v-if="mode === 'algo' && recommendation" class="rec-hint">
            추천 순서: {{ recommendationLabel }}
          </div>
          <OrderCard
            v-for="order in pendingOrders"
            :key="order.id"
            :order="order"
            :isRecommended="mode === 'algo' && recommendation && order.id === recommendation.recommendedId && order.status === 'available'"
            :isPreview="previewOrder && order.id === previewOrder.id"
            :isGrabbed="order.status === 'grabbed'"
            :isNext="order.status === 'next'"
            :rank="getRank(order.id)"
            :selectable="order.status === 'available' && !nextOrder"
            @select="onOrderPreviewed"
          />
        </div>
      </div>

      <!-- Order preview panel -->
      <transition name="slide-up">
        <div v-if="previewOrder" class="preview-panel">
          <div class="preview-header">
            <span class="preview-title">주문 상세</span>
            <div v-if="previewLoading" class="preview-spinner"></div>
          </div>

          <div class="preview-route">
            <div class="preview-stop">
              <span class="stop-icon restaurant">{{ previewOrder.restaurantEmoji }}</span>
              <span class="stop-name">{{ previewOrder.restaurantName }}</span>
            </div>
            <div class="preview-line">
              <span class="route-dot"></span>
              <span class="route-dash"></span>
              <span class="route-dist">{{ previewOrder.distance }}km</span>
              <span class="route-dash"></span>
              <span class="route-dot"></span>
            </div>
            <div class="preview-stop">
              <span class="stop-icon customer">📍</span>
              <span class="stop-name">{{ previewOrder.customerName }}</span>
            </div>
          </div>

          <div class="preview-stats">
            <div class="pstat">
              <span class="pstat-label">배달비</span>
              <span class="pstat-value fee">₩{{ previewOrder.fee.toLocaleString() }}</span>
            </div>
            <div class="pstat">
              <span class="pstat-label">예상 시간</span>
              <span class="pstat-value">{{ previewOrder.estimatedMins.toFixed(0) }}분</span>
            </div>
            <div class="pstat">
              <span class="pstat-label">마감</span>
              <span :class="['pstat-value', previewDeadlineTight && 'tight']">
                {{ previewOrder.deadlineMins.toFixed(0) }}분
              </span>
            </div>
            <div class="pstat">
              <span class="pstat-label">효율</span>
              <span class="pstat-value eff">{{ previewEfficiency }}원/분</span>
            </div>
          </div>

          <div v-if="previewDeadlineTight" class="preview-warning">
            ⚠ 마감 여유가 {{ (previewOrder.deadlineMins - previewOrder.estimatedMins).toFixed(1) }}분으로 짧습니다
          </div>

          <div class="preview-actions">
            <button class="btn-cancel" @click="cancelPreview">취소</button>
            <button class="btn-accept" @click="acceptOrder">
              {{ phase === 'delivering' ? '다음 콜로 지정' : '주문 수락' }}
            </button>
          </div>
        </div>
      </transition>

    </aside>

    <ExplanationModal
      :visible="modalVisible"
      :data="modalData"
      @close="onModalClose"
    />
  </div>
</template>

<script>
import MapView from './components/MapView.vue'
import ModeToggle from './components/ModeToggle.vue'
import AlgoPanel from './components/AlgoPanel.vue'
import OrderCard from './components/OrderCard.vue'
import StatsBar from './components/StatsBar.vue'
import ExplanationModal from './components/ExplanationModal.vue'
import { generateOrders } from './lib/orderGen.js'
import { runAlgorithm, haversine, calcPenalty } from './lib/algorithms.js'
import { fetchOSRMRoute, interpolateRoute, enrichOrdersWithOSRM } from './lib/routing.js'
import { RIDER_START } from './lib/locations.js'

export default {
  name: 'App',
  components: { MapView, ModeToggle, AlgoPanel, OrderCard, StatsBar, ExplanationModal },

  data() {
    return {
      mode: 'manual',
      algorithm: 'astar_full',
      lambda: 1,
      speed: 30,

      rider: { ...RIDER_START },
      riderStatus: 'idle',

      started: false,
      phase: 'idle',       // 'idle' | 'delivering'
      pendingOrders: [],   // each order has .status: 'available' | 'grabbed' | 'next'
      activeOrder: null,
      nextOrder: null,     // pre-selected next delivery (locked)
      recommendation: null,

      stats: { revenue: 0, penalty: 0, completedCount: 0 },
      elapsedSecs: 0,

      activeLeg1: null,
      activeLeg2: null,
      previewOrder: null,
      previewLeg1: null,
      previewLeg2: null,
      previewLoading: false,

      modalVisible: false,
      modalData: null,

      _modalResolve: null,
      _animTimer: null,
      _spawnTimer: null,
      _grabTimer: null,
    }
  },

  watch: {
    algorithm() {
      this.recomputeRecommendation()
    },
    mode(newMode) {
      if (newMode === 'manual') this.recommendation = null
      else this.recomputeRecommendation()
    },
    async previewOrder(order) {
      this.previewLeg1 = null
      this.previewLeg2 = null
      if (!order) return
      this.previewLoading = true
      const from = this.refPos
      const rPos = { lat: order.restaurantLat, lng: order.restaurantLng }
      const cPos = { lat: order.customerLat,   lng: order.customerLng   }
      const [rt1, rt2] = await Promise.all([
        fetchOSRMRoute(from, rPos),
        fetchOSRMRoute(rPos, cPos),
      ])
      this.previewLeg1 = rt1?.coords ?? [from, rPos]
      this.previewLeg2 = rt2?.coords ?? [rPos, cPos]
      this.previewLoading = false
    },
  },

  computed: {
    // Reference position for order scoring: destination when delivering, current position when idle
    refPos() {
      if (this.phase === 'delivering' && this.activeOrder) {
        return { lat: this.activeOrder.customerLat, lng: this.activeOrder.customerLng }
      }
      return { ...this.rider }
    },
    availableOrders() {
      return this.pendingOrders.filter(o => o.status === 'available')
    },
    previewEfficiency() {
      if (!this.previewOrder) return 0
      const o = this.previewOrder
      const penalty = calcPenalty(o.estimatedMins, o.deadlineMins)
      const net = o.fee - this.lambda * penalty
      return o.estimatedMins > 0 ? Math.round(net / o.estimatedMins) : 0
    },
    previewDeadlineTight() {
      if (!this.previewOrder) return false
      return (this.previewOrder.deadlineMins - this.previewOrder.estimatedMins) < 3
    },
    statusLabel() {
      if (!this.started) return '대기'
      if (this.riderStatus === 'to_restaurant') return '픽업 이동 중'
      if (this.riderStatus === 'to_customer') return '배달 이동 중'
      if (this.activeOrder) return '픽업 중'
      if (this.availableOrders.length > 0) return '주문 선택 대기'
      return '주문 대기'
    },
    statusClass() {
      if (this.riderStatus === 'to_restaurant') return 'status-moving'
      if (this.riderStatus === 'to_customer') return 'status-delivering'
      return 'status-idle'
    },
    activeOrderStatus() {
      if (this.riderStatus === 'to_restaurant') return '가게로 이동 중...'
      if (this.riderStatus === 'to_customer') return '고객에게 배달 중...'
      return '픽업 중...'
    },
    recommendationLabel() {
      if (!this.recommendation?.sequence) return ''
      return this.recommendation.sequence.join(' → ')
    },
  },

  methods: {
    getRank(orderId) {
      if (!this.recommendation?.sequence) return 0
      const idx = this.recommendation.sequence.indexOf(orderId)
      return idx >= 0 ? idx + 1 : 0
    },

    toggleSimulation() {
      if (this.started) {
        this.stopSimulation()
      } else {
        this.startSimulation()
      }
    },

    recomputeRecommendation() {
      const available = this.pendingOrders.filter(o => o.status === 'available')
      if (this.mode === 'algo' && available.length > 0) {
        this.recommendation = runAlgorithm(this.refPos, available, this.algorithm, this.lambda)
      } else {
        this.recommendation = null
      }
    },

    startSimulation() {
      this.started = true
      this.elapsedSecs = 0
      this.phase = 'idle'
      this.spawnInitialOrders()
      this.scheduleNextSpawn()
      this.scheduleNextGrab()
    },

    stopSimulation() {
      this.started = false
      clearTimeout(this._animTimer)
      clearTimeout(this._spawnTimer)
      clearTimeout(this._grabTimer)
      if (this._modalResolve) { this._modalResolve(); this._modalResolve = null }
      this.activeOrder = null
      this.nextOrder = null
      this.phase = 'idle'
      this.activeLeg1 = null
      this.activeLeg2 = null
      this.previewOrder = null
      this.previewLeg1 = null
      this.previewLeg2 = null
      this.pendingOrders = []
      this.riderStatus = 'idle'
      this.modalVisible = false
    },

    async spawnInitialOrders() {
      const orders = generateOrders(this.rider, 3)
      const enriched = await enrichOrdersWithOSRM(this.rider, orders)
      if (!this.started) return
      enriched.sort((a, b) => a.estimatedMins - b.estimatedMins)
      this.pendingOrders = enriched.map(o => ({ ...o, status: 'available' }))
      this.recomputeRecommendation()
    },

    async spawnOrder() {
      const refPos = this.refPos
      const [raw] = generateOrders(refPos, 1)
      const [enriched] = await enrichOrdersWithOSRM(refPos, [raw])
      if (!this.started) return
      this.pendingOrders.push({ ...enriched, status: 'available' })
      this.recomputeRecommendation()
    },

    scheduleNextSpawn() {
      const delay = 8000 + Math.random() * 10000  // 8–18 seconds
      this._spawnTimer = setTimeout(async () => {
        if (!this.started) return
        const count = Math.random() < 0.35 ? 2 : 1
        for (let i = 0; i < count; i++) await this.spawnOrder()
        this.scheduleNextSpawn()
      }, delay)
    },

    scheduleNextGrab() {
      const delay = 12000 + Math.random() * 13000  // 12–25 seconds
      this._grabTimer = setTimeout(() => {
        if (!this.started) return
        const available = this.pendingOrders.filter(o => o.status === 'available')
        // Only grab if there's more than 1 available order
        if (available.length > 1) {
          const target = available[Math.floor(Math.random() * available.length)]
          const idx = this.pendingOrders.findIndex(o => o.id === target.id)
          if (idx !== -1) {
            this.pendingOrders[idx] = { ...this.pendingOrders[idx], status: 'grabbed' }
            if (this.previewOrder?.id === target.id) this.cancelPreview()
            setTimeout(() => {
              this.pendingOrders = this.pendingOrders.filter(o => o.id !== target.id)
              this.recomputeRecommendation()
            }, 2500)
          }
        }
        this.scheduleNextGrab()
      }, delay)
    },

    onOrderPreviewed(order) {
      if (order.status !== 'available') return
      if (this.nextOrder) return
      this.previewOrder = this.previewOrder?.id === order.id ? null : order
    },

    cancelPreview() {
      this.previewOrder = null
      this.previewLeg1 = null
      this.previewLeg2 = null
    },

    acceptOrder() {
      if (!this.previewOrder) return
      const order = this.previewOrder
      this.cancelPreview()

      if (this.phase === 'idle') {
        this.pendingOrders = this.pendingOrders.filter(o => o.id !== order.id)
        this.recomputeRecommendation()
        this.executeDelivery(order)
      } else {
        // Lock as next order — other riders can't grab it
        const idx = this.pendingOrders.findIndex(o => o.id === order.id)
        if (idx !== -1) {
          this.pendingOrders[idx] = { ...this.pendingOrders[idx], status: 'next' }
        }
        this.nextOrder = order
        this.recomputeRecommendation()
      }
    },

    async executeDelivery(order) {
      this.phase = 'delivering'
      this.activeOrder = order

      const riderPos      = { ...this.rider }
      const restaurantPos = { lat: order.restaurantLat, lng: order.restaurantLng }
      const customerPos   = { lat: order.customerLat,   lng: order.customerLng   }

      const [rt1, rt2] = await Promise.all([
        fetchOSRMRoute(riderPos,      restaurantPos),
        fetchOSRMRoute(restaurantPos, customerPos),
      ])

      const coords1 = rt1?.coords    ?? [riderPos,      restaurantPos]
      const distM1  = rt1?.distanceM ?? haversine(riderPos, restaurantPos) * 1000
      const coords2 = rt2?.coords    ?? [restaurantPos, customerPos]
      const distM2  = rt2?.distanceM ?? haversine(restaurantPos, customerPos) * 1000

      this.activeLeg1 = coords1
      this.activeLeg2 = coords2

      this.riderStatus = 'to_restaurant'
      await this.animateOnRoute(coords1, distM1)

      this.riderStatus = 'idle'
      await this.delay(500 / this.speed)

      this.riderStatus = 'to_customer'
      await this.animateOnRoute(coords2, distM2)

      this.riderStatus = 'idle'
      this.activeLeg1 = null
      this.activeLeg2 = null

      const penalty = calcPenalty(order.estimatedMins, order.deadlineMins)
      this.stats.revenue += order.fee
      this.stats.penalty += penalty
      this.stats.completedCount++
      this.elapsedSecs += Math.round(order.estimatedMins * 60)

      this.activeOrder = null
      this.phase = 'idle'

      await this.showModal(order, order.estimatedMins, penalty)

      if (this.nextOrder && this.started) {
        const next = this.nextOrder
        this.nextOrder = null
        this.pendingOrders = this.pendingOrders.filter(o => o.id !== next.id)
        this.recomputeRecommendation()
        await this.executeDelivery(next)
      }
    },

    animateOnRoute(coords, distanceM) {
      const animSec = Math.max(0.8, (distanceM / 1000 / 15) * 3600 / this.speed)
      return new Promise(resolve => {
        let acc = 0
        let last = null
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

    showModal(order, actualMins, penalty) {
      this.modalData = {
        order,
        actualMins,
        penalty,
        mode: this.mode,
        algorithm: this.algorithm,
        recommendation: this.recommendation,
      }
      this.modalVisible = true
      return new Promise(resolve => { this._modalResolve = resolve })
    },

    onModalClose() {
      this.modalVisible = false
      if (this._modalResolve) {
        const r = this._modalResolve
        this._modalResolve = null
        r()
      }
    },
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
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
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
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.15);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #64748b;
  transition: color 0.15s, box-shadow 0.15s;
}
.btn-reset-view:hover {
  color: #2563eb;
  box-shadow: 0 3px 14px rgba(37, 99, 235, 0.2);
}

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
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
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

/* Sidebar */
.sidebar {
  width: 300px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  border-left: 1px solid #e2e8f0;
  background: white;
  overflow: hidden;
}

.sidebar-top {
  padding: 12px 14px;
  border-bottom: 1px solid #e2e8f0;
  flex-shrink: 0;
}
.btn-run {
  width: 100%;
  padding: 12px 0;
  border: none;
  border-radius: 9px;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.15s, opacity 0.15s;
  letter-spacing: 0.02em;
}
.btn-run.start {
  background: #2563eb;
  color: white;
}
.btn-run.start:hover { background: #1d4ed8; }
.btn-run.stop {
  background: #fee2e2;
  color: #dc2626;
}
.btn-run.stop:hover { background: #fecaca; }

.sidebar-section {
  padding: 12px 14px;
  border-bottom: 1px solid #f1f5f9;
}

.orders-section {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-bottom: none;
}

.section-title {
  font-size: 11px;
  font-weight: 700;
  color: #94a3b8;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}
.order-count {
  background: #f1f5f9;
  color: #64748b;
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 10px;
}

.empty-state {
  text-align: center;
  padding: 28px 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}
.empty-state p {
  font-size: 13px;
  color: #94a3b8;
  line-height: 1.6;
  margin: 0;
}

.loading-state {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px 0;
  color: #94a3b8;
  font-size: 13px;
}
.spinner {
  width: 14px;
  height: 14px;
  border: 2px solid #e2e8f0;
  border-top-color: #2563eb;
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }

.active-notice {
  background: #f0f9ff;
  border: 1.5px solid #bae6fd;
  border-radius: 9px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.active-label {
  font-size: 10px;
  font-weight: 700;
  color: #0369a1;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.active-route {
  font-size: 12px;
  color: #0c4a6e;
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.arr { color: #7dd3fc; }
.active-status { font-size: 11px; color: #0ea5e9; }

.next-notice {
  background: #f0fdf4;
  border: 1.5px solid #bbf7d0;
  border-radius: 9px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.next-label {
  font-size: 10px;
  font-weight: 700;
  color: #15803d;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.next-route {
  font-size: 12px;
  color: #14532d;
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.rec-hint {
  font-size: 11px;
  color: #2563eb;
  background: #eff6ff;
  border-radius: 6px;
  padding: 6px 8px;
}

.orders-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

/* Preview panel */
.preview-panel {
  flex-shrink: 0;
  border-top: 1px solid #e2e8f0;
  background: white;
  padding: 14px 14px 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.preview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.preview-title {
  font-size: 12px;
  font-weight: 700;
  color: #1e293b;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.preview-spinner {
  width: 13px;
  height: 13px;
  border: 2px solid #e2e8f0;
  border-top-color: #2563eb;
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
}
.preview-route {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.preview-stop {
  display: flex;
  align-items: center;
  gap: 8px;
}
.stop-icon {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  flex-shrink: 0;
}
.stop-icon.restaurant { background: #fff7ed; border: 1.5px solid #fed7aa; }
.stop-icon.customer   { background: #f0fdf4; border: 1.5px solid #bbf7d0; }
.stop-name { font-size: 13px; color: #1e293b; font-weight: 500; }
.preview-line {
  display: flex;
  align-items: center;
  gap: 3px;
  padding-left: 10px;
}
.route-dot {
  width: 4px; height: 4px;
  background: #94a3b8;
  border-radius: 50%;
}
.route-dash {
  flex: 1;
  height: 1px;
  background: repeating-linear-gradient(to right, #cbd5e1 0px, #cbd5e1 4px, transparent 4px, transparent 8px);
}
.route-dist { font-size: 10px; color: #94a3b8; white-space: nowrap; }

.preview-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.pstat {
  background: #f8fafc;
  border-radius: 7px;
  padding: 7px 9px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.pstat-label { font-size: 10px; color: #94a3b8; }
.pstat-value { font-size: 13px; font-weight: 600; color: #1e293b; }
.pstat-value.fee  { color: #1e293b; }
.pstat-value.eff  { color: #2563eb; }
.pstat-value.tight { color: #ef4444; }

.preview-warning {
  font-size: 11px;
  color: #b45309;
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 6px;
  padding: 6px 9px;
}

.preview-actions {
  display: flex;
  gap: 8px;
}
.btn-cancel {
  flex: 1;
  padding: 9px 0;
  background: white;
  color: #64748b;
  border: 1.5px solid #e2e8f0;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s;
}
.btn-cancel:hover { border-color: #94a3b8; }
.btn-accept {
  flex: 2;
  padding: 9px 0;
  background: #2563eb;
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s;
}
.btn-accept:hover { background: #1d4ed8; }

/* Slide up transition */
.slide-up-enter-active, .slide-up-leave-active {
  transition: all 0.2s ease;
}
.slide-up-enter-from, .slide-up-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
