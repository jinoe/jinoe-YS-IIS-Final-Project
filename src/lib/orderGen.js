import { RESTAURANTS, CUSTOMERS } from './locations.js'
import { haversine, travelMins } from './algorithms.js'

let counter = 1

export function generateOrders(riderPos, count = 3) {
  const orders = []
  const usedR = new Set()
  const usedC = new Set()

  let attempts = 0
  while (orders.length < count && attempts < 100) {
    attempts++
    const r = RESTAURANTS[Math.floor(Math.random() * RESTAURANTS.length)]
    const c = CUSTOMERS[Math.floor(Math.random() * CUSTOMERS.length)]
    if (usedR.has(r.id) || usedC.has(c.id)) continue

    usedR.add(r.id)
    usedC.add(c.id)

    const d1 = haversine(riderPos, { lat: r.lat, lng: r.lng })
    const d2 = haversine({ lat: r.lat, lng: r.lng }, { lat: c.lat, lng: c.lng })
    const estimatedMins = travelMins(d1) + travelMins(d2)

    // Mix of tight (30%), normal (50%), generous (20%) deadlines
    const rand = Math.random()
    let buffer
    if (rand < 0.30) buffer = 1 + Math.random() * 2      // tight: 1-3 min buffer
    else if (rand < 0.80) buffer = 3 + Math.random() * 5  // normal: 3-8 min
    else buffer = 8 + Math.random() * 6                   // generous: 8-14 min

    const deadlineMins = estimatedMins + buffer
    const totalDist = d1 + d2
    const fee = Math.round((3000 + totalDist * 600 + Math.random() * 1200) / 100) * 100

    orders.push({
      id: `order-${counter++}`,
      restaurantName: r.name,
      restaurantEmoji: r.emoji,
      restaurantLat: r.lat,
      restaurantLng: r.lng,
      customerName: c.name,
      customerLat: c.lat,
      customerLng: c.lng,
      fee,
      deadlineMins: Math.round(deadlineMins * 10) / 10,
      estimatedMins: Math.round(estimatedMins * 10) / 10,
      distance: Math.round(totalDist * 100) / 100,
    })
  }

  return orders
}
