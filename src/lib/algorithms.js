// 파이썬 _term_step3_run.py 와 동일한 파라미터 및 로직

const SPEED_M_MIN  = 350.0   // 실제 이동속도 폴백 (m/분 ≈ 21km/h)
const SPEED_H_MMIN = 1000.0  // 휴리스틱 전용 낙관적 속도 (m/분 = 60km/h)
const LAMBDA_TIME  = 1.0     // 탐색 목적함수 지연 가중치 (분/분)
export const LAMBDA = 500.0  // 보고서용 지연 페널티 (원/분)

// 두 위경도 좌표 사이 직선거리 (미터 단위)
export function haversine(a, b) {
  const R = 6371000.0
  const toRad = x => x * Math.PI / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const s1 = Math.sin(dLat / 2), s2 = Math.sin(dLng / 2)
  const h = s1 * s1 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * s2 * s2
  return 2 * R * Math.asin(Math.sqrt(h))
}

// 주소 → 좌표 맵 생성 (START + 각 주문의 dropoff)
function buildLocCoords(scenario) {
  const coords = { START: { lat: scenario.startLat, lng: scenario.startLng } }
  for (const o of scenario.orders) {
    coords[o.dropoffAddr] = { lat: o.dropoffLat, lng: o.dropoffLng }
  }
  return coords
}

// 현재 위치 → 주문 픽업까지 실측 소요시간(분), 표에 없으면 직선/속도 폴백
function legMin(fromAddr, order, legs, locCoords) {
  const key = `${fromAddr}|||${order.pickupAddr}`
  if (legs[key] != null) return legs[key]
  const cur = locCoords[fromAddr] || locCoords.START
  return haversine(cur, { lat: order.pickupLat, lng: order.pickupLng }) / SPEED_M_MIN
}

// 주문 1건 수행 시간 = 현재→픽업 + 픽업대기 + 픽업→전달
function stepTime(fromAddr, order, legs, locCoords) {
  return legMin(fromAddr, order, legs, locCoords) + order.wait + order.service
}

// 휴리스틱 h(n): 남은 주문의 직선거리/고속도로 하한 (admissible)
// Greedy와 A* 공용
function heuristic(loc, remaining, orderMap, locCoords) {
  const cur = locCoords[loc] || locCoords.START
  let total = 0
  for (const id of remaining) {
    const o = orderMap[id]
    total += haversine(cur, { lat: o.pickupLat, lng: o.pickupLng }) / SPEED_H_MMIN
    total += haversine({ lat: o.pickupLat, lng: o.pickupLng }, { lat: o.dropoffLat, lng: o.dropoffLng }) / SPEED_H_MMIN
  }
  return total
}

// 주문 순서를 받아 실제 스케줄 시뮬레이션 → 성능지표 산출
function evaluate(seq, orderMap, legs, locCoords) {
  let loc = 'START', t = 0, totalDelay = 0
  const steps = []
  for (const id of seq) {
    const o = orderMap[id]
    const st = stepTime(loc, o, legs, locCoords)
    t += st
    const delay = Math.max(0, t - o.deadline)
    totalDelay += delay
    steps.push({ orderId: id, stepTime: st, arrivalTime: t, delay })
    loc = o.dropoffAddr
  }
  const fee = Object.values(orderMap).reduce((s, o) => s + o.fee, 0)
  const penalty = Math.round(LAMBDA * totalDelay)
  const net = fee - penalty
  return {
    sequence: seq,
    steps,           // 각 주문별 상세 (stepTime, arrivalTime, delay)
    time: t,
    fee,
    delay: totalDelay,
    penalty,
    net,
    eff: t > 0 ? net / t : 0,
  }
}

// ─── DFS (무정보) ─────────────────────────────────────────────────────────
// 주문 id를 정렬된 순서대로 그대로 처리 (0→1→2)
export function runDFS(scenario) {
  const orderMap = Object.fromEntries(scenario.orders.map(o => [o.id, o]))
  const locCoords = buildLocCoords(scenario)
  const seq = scenario.orders.map(o => o.id).sort((a, b) => a - b)
  return evaluate(seq, orderMap, scenario.legs, locCoords)
}

// ─── 최선우선 탐색 공통 엔진 ──────────────────────────────────────────────
// fFn(state, orderMap, locCoords) → 우선순위 값
// Greedy: fFn = h(n)   /   A*: fFn = g(n) + h(n)
function bestFirstSearch(scenario, fFn) {
  const orderMap = Object.fromEntries(scenario.orders.map(o => [o.id, o]))
  const locCoords = buildLocCoords(scenario)
  const { legs } = scenario

  const initial = {
    loc: 'START',
    remaining: scenario.orders.map(o => o.id).sort((a, b) => a - b),
    t: 0,
    g: 0,
    seq: [],
  }

  // 단순 정렬 배열 우선순위 큐 (최대 3! = 6 노드이므로 충분)
  const frontier = [{ state: initial, priority: fFn(initial, orderMap, locCoords) }]
  const explored = new Set()

  while (frontier.length > 0) {
    frontier.sort((a, b) => a.priority - b.priority)
    const { state } = frontier.shift()

    if (state.remaining.length === 0) {
      return evaluate(state.seq, orderMap, legs, locCoords)
    }

    // 파이썬과 동일하게 전체 state(loc + remaining + t)를 키로 사용
    const key = `${state.loc}|${state.remaining.join(',')}|${state.t.toFixed(3)}`
    if (explored.has(key)) continue
    explored.add(key)

    for (const id of state.remaining) {
      const o = orderMap[id]
      const st = stepTime(state.loc, o, legs, locCoords)
      const newT = state.t + st
      const delay = Math.max(0, newT - o.deadline)
      const newG = state.g + st + LAMBDA_TIME * delay
      const newState = {
        loc: o.dropoffAddr,
        remaining: state.remaining.filter(r => r !== id),
        t: newT,
        g: newG,
        seq: [...state.seq, id],
      }
      const newKey = `${newState.loc}|${newState.remaining.join(',')}|${newState.t.toFixed(3)}`
      if (!explored.has(newKey)) {
        const priority = fFn(newState, orderMap, locCoords)
        const existingIdx = frontier.findIndex(x =>
          x.state.loc === newState.loc &&
          x.state.remaining.join(',') === newState.remaining.join(',') &&
          Math.abs(x.state.t - newState.t) < 0.001
        )
        if (existingIdx === -1) {
          frontier.push({ state: newState, priority })
        } else if (priority < frontier[existingIdx].priority) {
          frontier[existingIdx] = { state: newState, priority }
        }
      }
    }
  }
  return null
}

// ─── Greedy (거리만) ──────────────────────────────────────────────────────
// f(n) = h(n), g 무시
export function runGreedy(scenario) {
  return bestFirstSearch(scenario, (state, orderMap, locCoords) =>
    heuristic(state.loc, state.remaining, orderMap, locCoords)
  )
}

// ─── A* (시간+지연) ───────────────────────────────────────────────────────
// f(n) = g(n) + h(n)
export function runAstar(scenario) {
  return bestFirstSearch(scenario, (state, orderMap, locCoords) =>
    state.g + heuristic(state.loc, state.remaining, orderMap, locCoords)
  )
}

// ─── 세 알고리즘 모두 실행 ─────────────────────────────────────────────────
export function runAllAlgorithms(scenario) {
  return {
    dfs:    runDFS(scenario),
    greedy: runGreedy(scenario),
    astar:  runAstar(scenario),
  }
}
