<template>
  <div ref="mapEl" class="map-container"></div>
</template>

<script>
import L from 'leaflet'

const CARTO_TILE = 'https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'

const COLOR = {
  pickup:   '#f97316',
  delivery: '#10b981',
  plan:     '#6366f1',   // 계획 경로 (보라)
}

function mkIcon(html, size = 32) {
  return L.divIcon({ html, className: '', iconSize: [size, size], iconAnchor: [size / 2, size / 2] })
}

function bearingDeg(p1, p2) {
  if (p1.lat === p2.lat && p1.lng === p2.lng) return 0
  const r = Math.PI / 180
  const dLng = (p2.lng - p1.lng) * r
  const lat1 = p1.lat * r, lat2 = p2.lat * r
  const y = Math.sin(dLng) * Math.cos(lat2)
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng)
  return (Math.atan2(y, x) / r + 360) % 360
}

export default {
  name: 'MapView',
  props: {
    rider:         { type: Object, required: true },
    orders:        { type: Array,  default: () => [] },
    activeOrder:   { type: Object, default: null },
    recommendedId: { type: String, default: null },
    riderStatus:   { type: String, default: 'idle' },
    activeLeg1:    { type: Array,  default: null },
    activeLeg2:    { type: Array,  default: null },
    previewLeg1:   { type: Array,  default: null },
    previewLeg2:   { type: Array,  default: null },
    previewOrder:  { type: Object, default: null },
    initialCenter: { type: Array,  default: () => [35.18, 129.12] },
    // 알고리즘 수행 순서 경로: [{lat, lng}, ...] (START→픽업1→전달1→픽업2→…)
    sequencePath:  { type: Array,  default: () => [] },
  },

  data() {
    return {
      map: null,
      riderMarker: null,
      orderLayers: {},
      routeLine: null,
      routeLine2: null,
      routeArrows: [],
      previewLine1: null,
      previewLine2: null,
      previewArrows: [],
      planLines: [],      // 계획 경로 레이어 목록
      userMoved: false,
    }
  },

  mounted() {
    this.initMap()
  },

  beforeUnmount() {
    this.map?.remove()
  },

  watch: {
    rider: {
      deep: true,
      handler(pos) { this.riderMarker?.setLatLng([pos.lat, pos.lng]) },
    },
    orders:       { deep: true, handler() { this.renderOrders() } },
    activeOrder:  { handler() { this.renderOrders() } },
    previewOrder: { handler() { this.renderOrders() } },
    activeLeg1:   { deep: true, handler() { this.renderActiveRoutes() } },
    activeLeg2:   { deep: true, handler() { this.renderActiveRoutes() } },
    riderStatus:  { handler() { this.renderActiveRoutes() } },
    previewLeg1:  { deep: true, handler() { this.renderPreviewRoutes() } },
    previewLeg2:  { deep: true, handler() { this.renderPreviewRoutes() } },
    sequencePath: { deep: true, handler() { this.renderPlanPath() } },
  },

  methods: {
    initMap() {
      this.map = L.map(this.$refs.mapEl, {
        center: this.initialCenter,
        zoom: 15,
        zoomControl: false,
        attributionControl: false,
      })
      L.control.zoom({ position: 'topright' }).addTo(this.map)
      L.tileLayer(CARTO_TILE, { maxZoom: 19 }).addTo(this.map)
      this.riderMarker = L.marker(
        [this.rider.lat, this.rider.lng],
        { icon: mkIcon('<div class="m-rider">🏍</div>', 34), zIndexOffset: 1000 }
      ).addTo(this.map)
      this.map.on('dragstart zoomstart', () => { this.userMoved = true })
    },

    // ── 계획 경로 (알고리즘 순서선) ──────────────────────────────────────
    renderPlanPath() {
      this.clearPlanPath()
      const pts = this.sequencePath
      if (!pts || pts.length < 2) return

      // 전체 경로를 보라 점선으로 그림
      const line = L.polyline(
        pts.map(p => [p.lat, p.lng]),
        { color: COLOR.plan, weight: 2.5, dashArray: '8, 6', opacity: 0.55 }
      ).addTo(this.map)
      this.planLines.push(line)

      // 방향 화살표
      this.planLines.push(...this.drawArrows(pts, COLOR.plan, true))

      // 계획 경로가 바뀌면 전체가 보이도록 fit
      this.fitRoute(pts)
    },

    clearPlanPath() {
      this.planLines.forEach(l => l.remove())
      this.planLines = []
    },

    // ── 마커 ──────────────────────────────────────────────────────────
    renderOrders() {
      Object.values(this.orderLayers).forEach(({ rMarker, cMarker }) => {
        rMarker?.remove(); cMarker?.remove()
      })
      this.orderLayers = {}

      // 배달 중: 현재 주문의 픽업+전달 마커만
      if (this.activeOrder) {
        const o = this.activeOrder
        const rMarker = L.marker(
          [o.restaurantLat, o.restaurantLng],
          { icon: mkIcon(`<div class="m-restaurant m-rec">${o.restaurantEmoji}</div>`, 36), zIndexOffset: 200 }
        ).addTo(this.map).bindTooltip(`픽업: ${o.restaurantName}`, { direction: 'top' })

        const cMarker = L.marker(
          [o.customerLat, o.customerLng],
          { icon: mkIcon('<div class="m-customer m-rec">📍</div>', 32), zIndexOffset: 200 }
        ).addTo(this.map).bindTooltip(`전달: ${o.customerName}`, { direction: 'top' })

        this.orderLayers[o.id] = { rMarker, cMarker }
        return
      }

      // 대기/완료: 모든 주문의 픽업 + 전달지 마커 표시
      this.orders.forEach((order, idx) => {
        // 픽업 마커 (순서 번호 포함)
        const rMarker = L.marker(
          [order.restaurantLat, order.restaurantLng],
          { icon: mkIcon(`<div class="m-restaurant">${order.restaurantEmoji}</div>`, 32), zIndexOffset: 100 }
        ).addTo(this.map).bindTooltip(
          `[${idx + 1}순위] 픽업: ${order.restaurantName} · ₩${order.fee.toLocaleString()}`,
          { direction: 'top' }
        )

        // 전달지 마커 (항상 표시)
        const cMarker = L.marker(
          [order.customerLat, order.customerLng],
          { icon: mkIcon(`<div class="m-dropoff">${idx + 1}</div>`, 26), zIndexOffset: 90 }
        ).addTo(this.map).bindTooltip(
          `[${idx + 1}순위] 전달: ${order.customerName}`,
          { direction: 'top' }
        )

        this.orderLayers[order.id] = { rMarker, cMarker }
      })
    },

    // ── 실행 중 경로 ──────────────────────────────────────────────────
    renderActiveRoutes() {
      this.clearActiveRoute()

      const isOnLeg2 = this.riderStatus === 'to_customer'

      if (this.activeLeg1?.length >= 2) {
        const opacity = isOnLeg2 ? 0.35 : 0.9
        this.routeLine = L.polyline(
          this.activeLeg1.map(c => [c.lat, c.lng]),
          { color: COLOR.pickup, weight: 4, dashArray: '8, 5', opacity }
        ).addTo(this.map)
        this.routeArrows.push(...this.drawArrows(this.activeLeg1, COLOR.pickup))
      }

      if (this.activeLeg2?.length >= 2) {
        const opacity = isOnLeg2 ? 0.9 : 0.35
        this.routeLine2 = L.polyline(
          this.activeLeg2.map(c => [c.lat, c.lng]),
          { color: COLOR.delivery, weight: 4, dashArray: '8, 5', opacity }
        ).addTo(this.map)
        this.routeArrows.push(...this.drawArrows(this.activeLeg2, COLOR.delivery))
      }

      const all = [...(this.activeLeg1 ?? []), ...(this.activeLeg2 ?? [])]
      if (all.length >= 2) this.fitRoute(all)
    },

    clearActiveRoute() {
      this.routeLine?.remove();  this.routeLine  = null
      this.routeLine2?.remove(); this.routeLine2 = null
      this.routeArrows.forEach(m => m.remove()); this.routeArrows = []
    },

    // ── 미리보기 경로 (미사용, 호환성 유지) ──────────────────────────
    renderPreviewRoutes() {
      this.clearPreviewRoutes()
    },
    clearPreviewRoutes() {
      this.previewLine1?.remove(); this.previewLine1 = null
      this.previewLine2?.remove(); this.previewLine2 = null
      this.previewArrows.forEach(m => m.remove()); this.previewArrows = []
    },

    // ── 화살표 ────────────────────────────────────────────────────────
    drawArrows(coords, color, small = false) {
      if (!coords || coords.length < 2) return []
      const markers = []
      const positions = coords.length < 5 ? [0.5] : [0.33, 0.67]
      const size = small ? 11 : 14

      for (const t of positions) {
        const i = Math.min(Math.floor(t * (coords.length - 1)), coords.length - 2)
        const p1 = coords[i], p2 = coords[i + 1]
        if (p1.lat === p2.lat && p1.lng === p2.lng) continue
        const deg = bearingDeg(p1, p2)
        const icon = L.divIcon({
          html: `<div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;transform:rotate(${deg}deg);font-size:${size - 2}px;line-height:1;color:${color};filter:drop-shadow(0 0 2px white);">▶</div>`,
          className: '',
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        })
        markers.push(
          L.marker([p1.lat, p1.lng], { icon, interactive: false, zIndexOffset: 500 }).addTo(this.map)
        )
      }
      return markers
    },

    // ── 뷰 조정 ───────────────────────────────────────────────────────
    fitOrders() {
      if (this.userMoved) return
      const pts = []
      pts.push([this.rider.lat, this.rider.lng])
      this.orders.forEach(o => {
        pts.push([o.restaurantLat, o.restaurantLng])
        pts.push([o.customerLat,   o.customerLng])
      })
      if (pts.length < 1) return
      this.map.fitBounds(L.latLngBounds(pts), { padding: [50, 50] })
    },

    fitRoute(coords) {
      if (this.userMoved) return
      const bounds = L.latLngBounds(coords.map(c => [c.lat, c.lng]))
      this.map.fitBounds(bounds, { padding: [60, 60] })
    },

    resetView() {
      this.userMoved = false
      if (this.orders.length > 0) this.fitOrders()
      else this.map.setView(this.initialCenter, 15)
    },
  },
}
</script>

<style>
/* Leaflet 마커 스타일 (scoped 아님 — Leaflet이 body에 마커를 추가하므로) */
.m-rider {
  font-size: 22px;
  line-height: 1;
  filter: drop-shadow(0 2px 4px rgba(0,0,0,.3));
}
.m-restaurant {
  font-size: 18px;
  line-height: 1;
  background: white;
  border: 2px solid #f97316;
  border-radius: 8px;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 8px rgba(0,0,0,.18);
  font-weight: 700;
}
.m-restaurant.m-rec {
  border-color: #2563eb;
  box-shadow: 0 0 0 3px rgba(37,99,235,.25), 0 2px 8px rgba(0,0,0,.18);
}
.m-customer {
  font-size: 20px;
  line-height: 1;
  filter: drop-shadow(0 2px 4px rgba(0,0,0,.25));
}
.m-customer.m-rec {
  filter: drop-shadow(0 0 6px rgba(37,99,235,.6));
}
.m-dropoff {
  width: 22px;
  height: 22px;
  background: #10b981;
  color: white;
  border-radius: 50%;
  border: 2px solid white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 800;
  box-shadow: 0 2px 6px rgba(0,0,0,.2);
}
</style>

<style scoped>
.map-container {
  width: 100%;
  height: 100%;
}
</style>
