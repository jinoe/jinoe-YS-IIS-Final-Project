<template>
  <div class="stats-bar">
    <div class="stat">
      <span class="stat-label">누적 배달비</span>
      <span class="stat-value">₩{{ stats.revenue.toLocaleString() }}</span>
    </div>
    <div class="stat-divider"></div>
    <div class="stat">
      <span class="stat-label">지연 패널티</span>
      <span :class="['stat-value', stats.penalty > 0 && 'negative']">
        ₩{{ stats.penalty.toLocaleString() }}
      </span>
    </div>
    <div class="stat-divider"></div>
    <div class="stat">
      <span class="stat-label">순 수익</span>
      <span class="stat-value primary">₩{{ netRevenue.toLocaleString() }}</span>
    </div>
    <div class="stat-divider"></div>
    <div class="stat">
      <span class="stat-label">완료</span>
      <span class="stat-value">{{ stats.completedCount }}건</span>
    </div>
    <div class="stat-divider"></div>
    <div class="stat">
      <span class="stat-label">경과 시간</span>
      <span class="stat-value">{{ elapsedDisplay }}</span>
    </div>
    <div class="stat-divider"></div>
    <div class="stat">
      <span class="stat-label">시간당 수익</span>
      <span class="stat-value accent">
        {{ hourlyRevenue > 0 ? '₩' + hourlyRevenue.toLocaleString() : '-' }}
      </span>
    </div>
  </div>
</template>

<script>
export default {
  name: 'StatsBar',
  props: {
    stats:       { type: Object, required: true },
    elapsedSecs: { type: Number, default: 0 },
  },
  computed: {
    netRevenue() {
      return this.stats.revenue - this.stats.penalty
    },
    elapsedDisplay() {
      const s = this.elapsedSecs
      if (s === 0) return '-'
      const m = Math.floor(s / 60)
      const sec = s % 60
      return m > 0 ? `${m}분 ${String(sec).padStart(2, '0')}초` : `${sec}초`
    },
    hourlyRevenue() {
      if (this.elapsedSecs < 1) return 0
      return Math.round(this.netRevenue / (this.elapsedSecs / 3600))
    },
  },
}
</script>

<style scoped>
.stats-bar {
  display: flex;
  align-items: stretch;
  background: rgba(255, 255, 255, 0.88);
  backdrop-filter: blur(16px) saturate(180%);
  -webkit-backdrop-filter: blur(16px) saturate(180%);
  border: 1px solid rgba(255, 255, 255, 0.6);
  border-radius: 18px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.14), 0 2px 8px rgba(0, 0, 0, 0.08);
  overflow: hidden;
  padding: 0 4px;
}
.stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 12px 18px;
}
.stat-label {
  font-size: 10px;
  color: #94a3b8;
  white-space: nowrap;
  letter-spacing: 0.02em;
}
.stat-value {
  font-size: 15px;
  font-weight: 700;
  color: #1e293b;
  white-space: nowrap;
}
.stat-value.negative { color: #ef4444; }
.stat-value.primary  { color: #2563eb; }
.stat-value.accent   { color: #7c3aed; }
.stat-divider {
  width: 1px;
  background: rgba(0, 0, 0, 0.08);
  margin: 10px 0;
  flex-shrink: 0;
}
</style>
