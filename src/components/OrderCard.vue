<template>
  <div
    :class="[
      'order-card',
      isRecommended && 'recommended',
      isPreview && 'previewing',
      isActive && 'active',
      isGrabbed && 'grabbed',
      isNext && 'next-selected',
      !selectable && 'disabled',
    ]"
    @click="selectable && $emit('select', order)"
  >
    <div v-if="isRecommended && !isGrabbed && !isNext" class="rec-stripe"></div>
    <div v-if="isNext" class="next-stripe"></div>
    <div class="card-body">
      <div class="card-header">
        <span class="order-id">{{ order.id }}</span>
        <span v-if="isGrabbed" class="grabbed-badge">다른 라이더가 수락</span>
        <span v-else-if="isNext" class="next-badge">다음 콜 예약</span>
        <span v-else-if="isRecommended" class="rec-badge">추천 {{ rank > 0 ? rank + '순위' : '' }}</span>
        <span class="order-fee">₩{{ order.fee.toLocaleString() }}</span>
      </div>
      <div class="route-info">
        <span class="route-from">{{ order.restaurantEmoji }} {{ order.restaurantName }}</span>
        <span class="route-arrow">→</span>
        <span class="route-to">{{ order.customerName }}</span>
      </div>
      <div class="card-meta">
        <span class="meta-item">{{ order.distance }}km</span>
        <span class="meta-sep">·</span>
        <span class="meta-item">약 {{ order.estimatedMins.toFixed(0) }}분</span>
        <span class="meta-sep">·</span>
        <span :class="['meta-deadline', isDeadlineTight && 'tight']">
          마감 {{ order.deadlineMins.toFixed(0) }}분
        </span>
      </div>
    </div>
  </div>
</template>

<script>
export default {
  name: 'OrderCard',
  props: {
    order: { type: Object, required: true },
    isRecommended: { type: Boolean, default: false },
    rank: { type: Number, default: 0 },
    isPreview: { type: Boolean, default: false },
    isActive: { type: Boolean, default: false },
    isGrabbed: { type: Boolean, default: false },
    isNext: { type: Boolean, default: false },
    selectable: { type: Boolean, default: true },
  },
  emits: ['select'],
  computed: {
    isDeadlineTight() {
      return (this.order.deadlineMins - this.order.estimatedMins) < 3
    },
  },
}
</script>

<style scoped>
.order-card {
  position: relative;
  display: flex;
  border: 1.5px solid #e2e8f0;
  border-radius: 9px;
  overflow: hidden;
  background: white;
  transition: border-color 0.15s, box-shadow 0.15s, opacity 0.3s;
  cursor: pointer;
}
.order-card:hover:not(.disabled) {
  border-color: #94a3b8;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.07);
}
.order-card.recommended {
  border-color: #2563eb;
  box-shadow: 0 0 0 2.5px rgba(37, 99, 235, 0.12), 0 2px 8px rgba(37, 99, 235, 0.1);
}
.order-card.previewing {
  border-color: #2563eb;
  background: #eff6ff;
  box-shadow: 0 0 0 2.5px rgba(37, 99, 235, 0.15);
}
.order-card.active {
  border-color: #0ea5e9;
  background: #f0f9ff;
}
.order-card.grabbed {
  border-color: #e2e8f0;
  background: #f8fafc;
  opacity: 0.55;
  cursor: default;
}
.order-card.next-selected {
  border-color: #16a34a;
  background: #f0fdf4;
  box-shadow: 0 0 0 2px rgba(22, 163, 74, 0.12);
  cursor: default;
}
.order-card.disabled {
  cursor: default;
  opacity: 0.6;
}
.rec-stripe {
  width: 4px;
  background: #2563eb;
  flex-shrink: 0;
}
.next-stripe {
  width: 4px;
  background: #16a34a;
  flex-shrink: 0;
}
.card-body {
  flex: 1;
  padding: 10px 11px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.card-header {
  display: flex;
  align-items: center;
  gap: 6px;
}
.order-id {
  font-size: 11px;
  color: #94a3b8;
}
.rec-badge {
  font-size: 10px;
  font-weight: 600;
  color: #2563eb;
  background: #dbeafe;
  padding: 1px 6px;
  border-radius: 10px;
}
.grabbed-badge {
  font-size: 10px;
  font-weight: 600;
  color: #94a3b8;
  background: #f1f5f9;
  padding: 1px 6px;
  border-radius: 10px;
}
.next-badge {
  font-size: 10px;
  font-weight: 600;
  color: #16a34a;
  background: #dcfce7;
  padding: 1px 6px;
  border-radius: 10px;
}
.order-fee {
  margin-left: auto;
  font-size: 14px;
  font-weight: 700;
  color: #1e293b;
}
.route-info {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #374151;
}
.route-arrow {
  color: #94a3b8;
  font-size: 10px;
}
.card-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: #94a3b8;
}
.meta-sep { color: #cbd5e1; }
.meta-deadline.tight {
  color: #ef4444;
  font-weight: 600;
}
</style>
