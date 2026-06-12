<template>
  <Teleport to="body">
    <div v-if="visible" class="modal-overlay" @click.self="$emit('close')">
      <div class="modal">
        <div class="modal-header">
          <span class="modal-title">배달 완료</span>
          <button class="modal-close" @click="$emit('close')">✕</button>
        </div>

        <div class="modal-body">
          <!-- 경로 요약 -->
          <div class="section">
            <div class="route-line">
              <span class="emoji">{{ data.order.restaurantEmoji }}</span>
              <span class="place">{{ data.order.restaurantName }}</span>
              <span class="arrow">→</span>
              <span class="place">{{ data.order.customerName }}</span>
            </div>
            <div class="result-grid">
              <div class="result-item">
                <span class="rl">배달비</span>
                <span class="rv">₩{{ data.order.fee.toLocaleString() }}</span>
              </div>
              <div class="result-item">
                <span class="rl">누적 소요시간</span>
                <span class="rv">{{ data.actualMins.toFixed(1) }}분</span>
              </div>
              <div class="result-item">
                <span class="rl">마감 시간</span>
                <span class="rv">{{ data.order.deadlineMins.toFixed(1) }}분</span>
              </div>
              <div class="result-item">
                <span class="rl">지연 패널티</span>
                <span :class="['rv', data.penalty > 0 && 'negative']">
                  {{ data.penalty > 0 ? `-₩${data.penalty.toLocaleString()}` : '없음' }}
                </span>
              </div>
            </div>
          </div>

          <!-- 알고리즘 설명 -->
          <div class="section algo-section">
            <div class="algo-header">
              <span class="algo-tag">{{ algoLabel }}</span>
              <span class="algo-subtitle">선택 근거</span>
            </div>
            <p class="algo-reason">{{ algoReason }}</p>
          </div>

          <!-- 순수익 -->
          <div class="net-result">
            <span class="net-label">이번 배달 순수익 (배달비 - 패널티)</span>
            <span :class="['net-value', (data.order.fee - data.penalty) < 0 && 'negative']">
              ₩{{ (data.order.fee - data.penalty).toLocaleString() }}
            </span>
          </div>
        </div>

        <div class="modal-footer">
          <button class="btn-next" @click="$emit('close')">다음 배달</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script>
const ALGO_LABELS = {
  dfs:    'DFS (무정보)',
  greedy: 'Greedy (거리만)',
  astar:  'A* (시간+지연)',
}
const ALGO_REASONS = {
  dfs:    '주문 번호 순서대로(0→1→2) 처리합니다. 비용을 고려하지 않는 기준선입니다.',
  greedy: 'f(n) = h(n): 남은 주문의 직선거리 합이 가장 작은 순서를 선택합니다. g(n)을 무시해 근시안적입니다.',
  astar:  'f(n) = g(n) + h(n): 지금까지 누적 비용(시간+지연)과 앞으로 예상 비용을 합산해 전체 최적 순서를 보장합니다.',
}

export default {
  name: 'ExplanationModal',
  props: {
    visible: { type: Boolean, default: false },
    data:    { type: Object,  default: null  },
  },
  emits: ['close'],
  computed: {
    algoLabel()  { return ALGO_LABELS[this.data?.algorithm]  ?? '' },
    algoReason() { return ALGO_REASONS[this.data?.algorithm] ?? '' },
  },
}
</script>

<style scoped>
.modal-overlay {
  position: fixed; inset: 0;
  background: rgba(15,23,42,.35);
  display: flex; align-items: center; justify-content: center;
  z-index: 9999;
}
.modal { background: white; border-radius: 14px; width: 360px; box-shadow: 0 20px 60px rgba(0,0,0,.15); overflow: hidden; }
.modal-header { display: flex; align-items: center; padding: 16px 18px; border-bottom: 1px solid #f1f5f9; }
.modal-title { font-size: 15px; font-weight: 700; color: #1e293b; flex: 1; }
.modal-close { border: none; background: none; font-size: 14px; color: #94a3b8; cursor: pointer; padding: 2px 4px; }
.modal-body { padding: 16px 18px; display: flex; flex-direction: column; gap: 14px; }
.section { display: flex; flex-direction: column; gap: 10px; }
.route-line { display: flex; align-items: center; gap: 5px; font-size: 13px; color: #374151; }
.emoji { font-size: 16px; }
.arrow { color: #94a3b8; font-size: 11px; }
.result-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.result-item { display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; background: #f8fafc; border-radius: 7px; }
.rl { font-size: 10px; color: #94a3b8; }
.rv { font-size: 13px; font-weight: 600; color: #1e293b; }
.rv.negative { color: #ef4444; }
.algo-section { border: 1.5px solid #e2e8f0; border-radius: 9px; padding: 12px; }
.algo-header { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.algo-tag { font-size: 11px; font-weight: 700; color: #2563eb; background: #dbeafe; padding: 2px 8px; border-radius: 10px; }
.algo-subtitle { font-size: 12px; color: #64748b; }
.algo-reason { font-size: 12px; color: #374151; line-height: 1.5; margin: 0; }
.net-result { display: flex; justify-content: space-between; align-items: center; padding: 10px 12px; background: #f0f9ff; border-radius: 9px; }
.net-label { font-size: 11px; color: #0369a1; }
.net-value { font-size: 16px; font-weight: 700; color: #0369a1; }
.net-value.negative { color: #ef4444; }
.modal-footer { padding: 12px 18px 16px; }
.btn-next { width: 100%; padding: 11px; background: #2563eb; color: white; border: none; border-radius: 9px; font-size: 14px; font-weight: 600; cursor: pointer; transition: background .15s; }
.btn-next:hover { background: #1d4ed8; }
</style>
