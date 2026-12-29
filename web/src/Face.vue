<script setup>
// AI 여섯 곳을 나타내는 직접 그린 얼굴. 실제 로고를 쓰지 않는다.
defineProps({ i: Number, on: Boolean })
const colors = ['#2447e6', '#f04a2a', '#12857a', '#e2579b', '#7a3fd1', '#1d1b16']
</script>

<template>
  <svg viewBox="0 0 80 96" aria-hidden="true" :class="{ on }">
    <path class="arm" d="M62 62 L70 22" :stroke="colors[i]" stroke-width="9" stroke-linecap="round" />
    <g :fill="colors[i]">
      <circle v-if="i === 0" cx="38" cy="60" r="29" />
      <rect v-else-if="i === 1" x="10" y="32" width="56" height="56" rx="10" />
      <path v-else-if="i === 2" d="M38 28 L69 88 H7Z" stroke="#12857a" stroke-width="8" stroke-linejoin="round" />
      <path v-else-if="i === 3" d="M9 60a29 29 0 0 1 58 0v28H9Z" />
      <path v-else-if="i === 4" d="M38 29 68 45v30L38 90 8 75V45Z" stroke="#7a3fd1" stroke-width="4" stroke-linejoin="round" />
      <rect v-else x="7" y="40" width="62" height="46" rx="23" />
    </g>
    <circle cx="29" cy="63" r="5.5" fill="#fff" /><circle cx="47" cy="63" r="5.5" fill="#fff" />
    <path :d="on ? 'M29 74q9 9 18 0' : 'M31 77h14'" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" />
  </svg>
</template>
