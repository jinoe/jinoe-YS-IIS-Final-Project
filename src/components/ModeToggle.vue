<template>
  <div class="mode-toggle">
    <button
      :class="['mode-btn', modelValue === 'manual' && 'active']"
      @click="$emit('update:modelValue', 'manual')"
    >
      수동 선택
    </button>
    <button
      :class="['mode-btn', modelValue === 'algo' && 'active']"
      @click="$emit('update:modelValue', 'algo')"
    >
      추천 보조
    </button>
  </div>
</template>

<script>
export default {
  name: 'ModeToggle',
  props: {
    modelValue: { type: String, required: true },
  },
  emits: ['update:modelValue'],
}
</script>

<style scoped>
.mode-toggle {
  display: flex;
  background: #f1f5f9;
  border-radius: 8px;
  padding: 3px;
  gap: 2px;
}
.mode-btn {
  flex: 1;
  padding: 7px 0;
  border: none;
  background: transparent;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  color: #64748b;
  cursor: pointer;
  transition: all 0.15s;
}
.mode-btn.active {
  background: white;
  color: #1e293b;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}
.mode-btn:hover:not(.active) {
  color: #1e293b;
}
</style>
