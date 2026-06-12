const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving'

// 실제 도로 경로를 OSRM에서 가져옴 (실패 시 null 반환 → 직선 폴백)
export async function fetchOSRMRoute(from, to) {
  const url = `${OSRM_BASE}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`
  try {
    const controller = new AbortController()
    const tid = setTimeout(() => controller.abort(), 4000)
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

// polyline 위를 t(0..1) 비율로 보간한 좌표 반환
export function interpolateRoute(coords, t) {
  if (!coords || coords.length === 0) return null
  if (t <= 0) return { ...coords[0] }
  if (t >= 1) return { ...coords[coords.length - 1] }

  let total = 0
  const segs = []
  for (let i = 0; i < coords.length - 1; i++) {
    const d = Math.hypot(coords[i + 1].lat - coords[i].lat, coords[i + 1].lng - coords[i].lng)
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
