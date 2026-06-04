<template>
  <div ref="mapEl" class="map-container"></div>
</template>

<script>
import L from 'leaflet'

const CARTO_TILE = 'https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'
const CARTO_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'

// Pickup leg: orange / Delivery leg: green
const COLOR = {
  pickup:         '#f97316',
  delivery:       '#10b981',
  previewPickup:  '#fb923c',
  previewDelivery:'#34d399',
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
    activeLeg1:    { type: Array,  default: null },   // 라이더 → 가게 (주황)
    activeLeg2:    { type: Array,  default: null },   // 가게 → 고객 (초록)
    previewLeg1:   { type: Array,  default: null },   // rider → restaurant
    previewLeg2:   { type: Array,  default: null },   // restaurant → customer
    previewOrder:  { type: Object, default: null },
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
    orders:        { deep: true, handler() { this.renderOrders() } },
    activeOrder:   { handler() { this.renderOrders() } },
    recommendedId: { handler() { this.renderOrders() } },
    previewOrder:  { handler() { this.renderOrders() } },
    activeLeg1: { deep: true, handler() { this.renderActiveRoutes() } },
    activeLeg2: { deep: true, handler() { this.renderActiveRoutes() } },
    riderStatus: { handler() { this.renderActiveRoutes() } },
    previewLeg1: {
      deep: true,
      handler() { this.renderPreviewRoutes() },
    },
    previewLeg2: {
      deep: true,
      handler() { this.renderPreviewRoutes() },
    },
  },

  methods: {
    initMap() {
      this.map = L.map(this.$refs.mapEl, {
        center: [37.5596, 126.9369],
        zoom: 15,
        zoomControl: false,          // 기본 위치 제거 후 아래서 재배치
        attributionControl: false,   // 카피라이트 제거
      })
      L.control.zoom({ position: 'topright' }).addTo(this.map)
      L.tileLayer(CARTO_TILE, { maxZoom: 19 }).addTo(this.map)
      this.riderMarker = L.marker(
        [this.rider.lat, this.rider.lng],
        { icon: mkIcon('<div class="m-rider">🏍</div>', 34), zIndexOffset: 1000 }
      ).addTo(this.map)
      this.map.on('dragstart zoomstart', () => { this.userMoved = true })
    },

    // ── Orders ──────────────────────────────────────────────────────
    renderOrders() {
      Object.values(this.orderLayers).forEach(({ rMarker, cMarker, line }) => {
        rMarker.remove(); cMarker?.remove(); line?.remove()
      })
      this.orderLayers = {}

      // 배달 중: 활성 주문의 가게 + 목적지만 표시
      if (this.activeOrder) {
        const o = this.activeOrder
        const rMarker = L.marker(
          [o.restaurantLat, o.restaurantLng],
          { icon: mkIcon(`<div class="m-restaurant m-rec">${o.restaurantEmoji}</div>`, 34), zIndexOffset: 200 }
        ).addTo(this.map).bindTooltip(`${o.restaurantName} · ₩${o.fee.toLocaleString()}`, { direction: 'top' })

        const cMarker = L.marker(
          [o.customerLat, o.customerLng],
          { icon: mkIcon('<div class="m-customer m-rec">📍</div>', 32), zIndexOffset: 200 }
        ).addTo(this.map).bindTooltip(o.customerName, { direction: 'top' })

        this.orderLayers[o.id] = { rMarker, cMarker, line: null }
        return
      }

      // 대기 중: 모든 주문의 가게(출발지) 마커 표시
      this.orders.forEach(order => {
        const isPrev = this.previewOrder?.id === order.id
        const rMarker = L.marker(
          [order.restaurantLat, order.restaurantLng],
          { icon: mkIcon(`<div class="m-restaurant${isPrev ? ' m-rec' : ''}">${order.restaurantEmoji}</div>`, isPrev ? 34 : 28), zIndexOffset: isPrev ? 200 : 100 }
        ).addTo(this.map).bindTooltip(`${order.restaurantName} · ₩${order.fee.toLocaleString()}`, { direction: 'top' })

        // 목적지 마커는 선택된 주문만
        let cMarker = null
        if (isPrev) {
          cMarker = L.marker(
            [order.customerLat, order.customerLng],
            { icon: mkIcon('<div class="m-customer m-rec">📍</div>', 32), zIndexOffset: 200 }
          ).addTo(this.map).bindTooltip(order.customerName, { direction: 'top' })
        }

        this.orderLayers[order.id] = { rMarker, cMarker, line: null }
      })
    },

    // ── Active delivery routes (both legs visible simultaneously) ────
    renderActiveRoutes() {
      this.clearActiveRoute()

      const isOnLeg2 = this.riderStatus === 'to_customer'

      // Leg 1 (주황): 현재 구간이면 진하게, 완료됐으면 연하게
      if (this.activeLeg1?.length >= 2) {
        const opacity = isOnLeg2 ? 0.35 : 0.9
        const weight  = isOnLeg2 ? 3 : 4
        this.routeLine = L.polyline(
          this.activeLeg1.map(c => [c.lat, c.lng]),
          { color: COLOR.pickup, weight, dashArray: '8, 5', opacity }
        ).addTo(this.map)
        this.routeArrows.push(...this.drawArrows(this.activeLeg1, COLOR.pickup))
      }

      // Leg 2 (초록): 현재 구간이면 진하게, 아직 이동 전이면 연하게
      if (this.activeLeg2?.length >= 2) {
        const opacity = isOnLeg2 ? 0.9 : 0.35
        const weight  = isOnLeg2 ? 4 : 3
        this.routeLine2 = L.polyline(
          this.activeLeg2.map(c => [c.lat, c.lng]),
          { color: COLOR.delivery, weight, dashArray: '8, 5', opacity }
        ).addTo(this.map)
        this.routeArrows.push(...this.drawArrows(this.activeLeg2, COLOR.delivery))
      }

      // 첫 렌더 시 전체 경로가 보이도록 fit
      const all = [...(this.activeLeg1 ?? []), ...(this.activeLeg2 ?? [])]
      if (all.length >= 2) this.fitRoute(all)
    },

    clearActiveRoute() {
      this.routeLine?.remove();  this.routeLine  = null
      this.routeLine2?.remove(); this.routeLine2 = null
      this.routeArrows.forEach(m => m.remove()); this.routeArrows = []
    },

    // ── Preview route (both legs, dashed, lighter) ───────────────────
    renderPreviewRoutes() {
      this.clearPreviewRoutes()

      if (this.previewLeg1?.length >= 2) {
        this.previewLine1 = L.polyline(
          this.previewLeg1.map(c => [c.lat, c.lng]),
          { color: COLOR.previewPickup, weight: 3, dashArray: '10, 6', opacity: 0.65 }
        ).addTo(this.map)
        this.previewArrows.push(...this.drawArrows(this.previewLeg1, COLOR.previewPickup, true))
      }

      if (this.previewLeg2?.length >= 2) {
        this.previewLine2 = L.polyline(
          this.previewLeg2.map(c => [c.lat, c.lng]),
          { color: COLOR.previewDelivery, weight: 3, dashArray: '10, 6', opacity: 0.65 }
        ).addTo(this.map)
        this.previewArrows.push(...this.drawArrows(this.previewLeg2, COLOR.previewDelivery, true))
      }

      // Fit to combined route
      const all = [...(this.previewLeg1 ?? []), ...(this.previewLeg2 ?? [])]
      if (all.length >= 2) this.fitRoute(all)
    },

    clearPreviewRoutes() {
      this.previewLine1?.remove(); this.previewLine1 = null
      this.previewLine2?.remove(); this.previewLine2 = null
      this.previewArrows.forEach(m => m.remove()); this.previewArrows = []
    },

    // ── Arrow helpers ────────────────────────────────────────────────
    drawArrows(coords, color, small = false) {
      if (!coords || coords.length < 2) return []
      const markers = []
      const positions = coords.length < 5 ? [0.5] : [0.3, 0.7]
      const size = small ? 12 : 14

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

    // ── Fit helpers ──────────────────────────────────────────────────
    fitOrders() {
      if (this.userMoved) return
      const bounds = L.latLngBounds([[this.rider.lat, this.rider.lng]])
      this.orders.forEach(o => {
        bounds.extend([o.restaurantLat, o.restaurantLng])
        bounds.extend([o.customerLat, o.customerLng])
      })
      this.map.fitBounds(bounds, { padding: [50, 50] })
    },

    fitRoute(coords) {
      if (this.userMoved) return
      const bounds = L.latLngBounds(coords.map(c => [c.lat, c.lng]))
      this.map.fitBounds(bounds, { padding: [60, 60] })
    },

    resetView() {
      this.userMoved = false
      if (this.orders.length > 0) this.fitOrders()
      else this.map.setView([37.5596, 126.9369], 15)
    },
  },
}
</script>

<style scoped>
.map-container {
  width: 100%;
  height: 100%;
}
</style>
