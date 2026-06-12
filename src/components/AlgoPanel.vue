<template>
  <div class="algo-panel">
    <div class="algo-label">알고리즘</div>
    <div class="algo-options">
      <label v-for="opt in options" :key="opt.value" class="algo-option">
        <input
          type="radio"
          :value="opt.value"
          :checked="modelValue === opt.value"
          @change="$emit('update:modelValue', opt.value)"
        />
        <div class="algo-info">
          <span class="algo-name">{{ opt.label }}</span>
          <span class="algo-desc">{{ opt.desc }}</span>
        </div>
      </label>
    </div>
  </div>
</template>

<script>
export default {
  name: 'AlgoPanel',
  props: { modelValue: { type: String, required: true } },
  emits: ['update:modelValue'],
  data() {
    return {
      options: [
        { value: 'dfs',    label: 'DFS',    desc: '깊이우선 탐색 — 정렬 순서 그대로 (0→1→2)' },
        { value: 'greedy', label: 'Greedy', desc: 'f(n) = h(n) — 남은 거리만 보고 근시안 선택' },
        { value: 'astar',  label: 'A*',     desc: 'f(n) = g(n)+h(n) — 전체 비용 반영, 최적 보장' },
      ],
    }
  },
}
</script>

<style scoped>
.algo-panel { display: flex; flex-direction: column; gap: 6px; }
.algo-label { font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: .05em; }
.algo-options { display: flex; flex-direction: column; gap: 4px; }
.algo-option {
  display: flex; align-items: flex-start; gap: 8px;
  padding: 7px 10px; border: 1.5px solid #e2e8f0;
  border-radius: 7px; cursor: pointer; transition: border-color .15s;
}
.algo-option:has(input:checked) { border-color: #2563eb; background: #eff6ff; }
.algo-option input { margin-top: 2px; accent-color: #2563eb; flex-shrink: 0; }
.algo-info { display: flex; flex-direction: column; gap: 1px; }
.algo-name { font-size: 13px; font-weight: 600; color: #1e293b; }
.algo-desc { font-size: 11px; color: #64748b; }
</style>
