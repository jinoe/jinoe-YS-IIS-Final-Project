// Haversine distance in km
export function haversine(a, b) {
  const R = 6371
  const dLat = (b.lat - a.lat) * Math.PI / 180
  const dLng = (b.lng - a.lng) * Math.PI / 180
  const x = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x))
}

// Minutes to travel given km at 25 km/h (도심 오토바이 평균)
export function travelMins(km) {
  return (km / 25) * 60
}

// Minutes to complete an order — uses OSRM-enriched value if available, else haversine fallback
export function orderMins(riderPos, order) {
  if (order.estimatedMins != null) return order.estimatedMins
  const d1 = haversine(riderPos, { lat: order.restaurantLat, lng: order.restaurantLng })
  const d2 = haversine(
    { lat: order.restaurantLat, lng: order.restaurantLng },
    { lat: order.customerLat, lng: order.customerLng }
  )
  return travelMins(d1) + travelMins(d2)
}

// Penalty in won (100원/min late)
export function calcPenalty(actualMins, deadlineMins) {
  return Math.max(0, Math.round((actualMins - deadlineMins) * 100))
}

// Score each order for display purposes
export function scoreOrders(riderPos, orders, algorithm, lambda = 1) {
  return orders.map(order => {
    const mins = orderMins(riderPos, order)
    const penalty = calcPenalty(mins, order.deadlineMins)

    let score
    if (algorithm === 'astar_full') {
      score = (order.fee - lambda * penalty) / mins
    } else {
      score = order.fee / mins
    }
    return { ...order, _score: score, _mins: mins, _penalty: penalty }
  })
}

// DFS: returns first depth-first permutation (not necessarily optimal)
export function dfs(riderPos, orders) {
  if (orders.length === 0) return null

  // Generate permutations depth-first
  function permute(arr) {
    if (arr.length <= 1) return [arr]
    const result = []
    for (let i = 0; i < arr.length; i++) {
      const rest = [...arr.slice(0, i), ...arr.slice(i + 1)]
      for (const p of permute(rest)) result.push([arr[i], ...p])
    }
    return result
  }

  const perms = permute(orders)
  // DFS returns first permutation found — not optimized, just first path
  const seq = perms[0]

  let pos = { ...riderPos }
  let totalMins = 0
  let totalFee = 0
  let totalPenalty = 0
  for (const o of seq) {
    const mins = orderMins(pos, o)
    totalMins += mins
    totalFee += o.fee
    totalPenalty += calcPenalty(totalMins, o.deadlineMins)
    pos = { lat: o.customerLat, lng: o.customerLng }
  }

  return {
    recommendedId: seq[0].id,
    sequence: seq.map(o => o.id),
    totalFee,
    totalPenalty,
    totalMins,
    efficiency: totalMins > 0 ? Math.round((totalFee - totalPenalty) / totalMins) : 0,
  }
}

// A* (profit only): greedy by fee/time
export function astarProfit(riderPos, orders) {
  if (orders.length === 0) return null

  const scored = scoreOrders(riderPos, orders, 'astar_profit')
  scored.sort((a, b) => b._score - a._score)

  let pos = { ...riderPos }
  let totalMins = 0
  let totalFee = 0
  let totalPenalty = 0
  for (const o of scored) {
    const mins = orderMins(pos, o)
    totalMins += mins
    totalFee += o.fee
    totalPenalty += calcPenalty(totalMins, o.deadlineMins)
    pos = { lat: o.customerLat, lng: o.customerLng }
  }

  return {
    recommendedId: scored[0].id,
    sequence: scored.map(o => o.id),
    scores: Object.fromEntries(scored.map(o => [o.id, Math.round(o._score)])),
    totalFee,
    totalPenalty,
    totalMins,
    efficiency: totalMins > 0 ? Math.round((totalFee - totalPenalty) / totalMins) : 0,
  }
}

// A* (profit + penalty): greedy by (fee - λ*penalty)/time
export function astarFull(riderPos, orders, lambda = 1) {
  if (orders.length === 0) return null

  const scored = scoreOrders(riderPos, orders, 'astar_full', lambda)
  scored.sort((a, b) => b._score - a._score)

  let pos = { ...riderPos }
  let totalMins = 0
  let totalFee = 0
  let totalPenalty = 0
  for (const o of scored) {
    const mins = orderMins(pos, o)
    totalMins += mins
    totalFee += o.fee
    totalPenalty += calcPenalty(totalMins, o.deadlineMins)
    pos = { lat: o.customerLat, lng: o.customerLng }
  }

  return {
    recommendedId: scored[0].id,
    sequence: scored.map(o => o.id),
    scores: Object.fromEntries(scored.map(o => [o.id, Math.round(o._score)])),
    totalFee,
    totalPenalty,
    totalMins,
    efficiency: totalMins > 0 ? Math.round((totalFee - totalPenalty) / totalMins) : 0,
  }
}

export function runAlgorithm(riderPos, orders, algorithm, lambda = 1) {
  switch (algorithm) {
    case 'dfs': return dfs(riderPos, orders)
    case 'astar_profit': return astarProfit(riderPos, orders)
    case 'astar_full': return astarFull(riderPos, orders, lambda)
    default: return astarFull(riderPos, orders, lambda)
  }
}
