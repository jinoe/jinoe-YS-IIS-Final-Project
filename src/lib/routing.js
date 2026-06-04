import { haversine, travelMins } from './algorithms.js'

const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving'

// Fetch actual road route from OSRM (respects one-way streets, road restrictions)
export async function fetchOSRMRoute(from, to) {
  const url = `${OSRM_BASE}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`
  try {
    const controller = new AbortController()
    const tid = setTimeout(() => controller.abort(), 8000)
    const res = await fetch(url, { signal: controller.signal })
    clearTimeout(tid)
    const data = await res.json()
    if (data.code !== 'Ok' || !data.routes?.[0]) return null
    const route = data.routes[0]
    return {
      coords: route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })),
      distanceM: route.legs[0].distance,
    }
  } catch {
    return null
  }
}

// 주문 목록 전체를 OSRM 실측 거리로 보강 (병렬 요청)
// 실패한 건은 haversine 직선거리로 폴백
export async function enrichOrdersWithOSRM(riderPos, orders) {
  const enriched = await Promise.all(orders.map(async order => {
    const rPos = { lat: order.restaurantLat, lng: order.restaurantLng }
    const cPos = { lat: order.customerLat,   lng: order.customerLng   }

    const [rt1, rt2] = await Promise.all([
      fetchOSRMRoute(riderPos, rPos),
      fetchOSRMRoute(rPos, cPos),
    ])

    const d1M = rt1?.distanceM ?? haversine(riderPos, rPos) * 1000
    const d2M = rt2?.distanceM ?? haversine(rPos, cPos) * 1000
    const totalKm = (d1M + d2M) / 1000
    const actualMins = travelMins(totalKm)

    // 실제 도로 거리 기반 요금 계산 (배민1 오토바이 기준)
    const BASE_FEE = 3000          // 기본요금 (~1km 이하)
    const BASE_KM  = 1.0           // 기본 포함 거리
    const PER_KM   = 400           // 1km 초과분 단가
    const distanceFee = Math.max(0, totalKm - BASE_KM) * PER_KM
    const surge = Math.random() < 0.25 ? 500 : 0  // 25% 확률 수요 할증
    const variation = Math.round((Math.random() * 600 - 300) / 100) * 100  // ±300원 변동
    const fee = Math.round((BASE_FEE + distanceFee + surge + variation) / 100) * 100

    // 원래 여유(buffer)는 유지
    const buffer = order.deadlineMins - order.estimatedMins
    return {
      ...order,
      distance: Math.round(totalKm * 100) / 100,
      estimatedMins: Math.round(actualMins * 10) / 10,
      deadlineMins:  Math.round((actualMins + buffer) * 10) / 10,
      fee,
    }
  }))
  return enriched
}

// Interpolate position along a polyline at t (0..1)
export function interpolateRoute(coords, t) {
  if (!coords || coords.length === 0) return null
  if (t <= 0) return { ...coords[0] }
  if (t >= 1) return { ...coords[coords.length - 1] }

  // Euclidean (fine at this scale for interpolation purposes)
  let total = 0
  const segs = []
  for (let i = 0; i < coords.length - 1; i++) {
    const d = Math.hypot(
      coords[i + 1].lat - coords[i].lat,
      coords[i + 1].lng - coords[i].lng,
    )
    segs.push(d)
    total += d
  }
  if (total === 0) return { ...coords[0] }

  let target = total * t
  let acc = 0
  for (let i = 0; i < segs.length; i++) {
    if (acc + segs[i] >= target) {
      const st = segs[i] > 0 ? (target - acc) / segs[i] : 0
      return {
        lat: coords[i].lat + (coords[i + 1].lat - coords[i].lat) * st,
        lng: coords[i].lng + (coords[i + 1].lng - coords[i].lng) * st,
      }
    }
    acc += segs[i]
  }
  return { ...coords[coords.length - 1] }
}
