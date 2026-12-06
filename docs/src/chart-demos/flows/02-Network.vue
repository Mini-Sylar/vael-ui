<template>
  <Chart
    :chart="{
      type: 'network',
      data: routes,
      source: 'from',
      target: 'to',
      value: 'flights',
      nodes: airports,
    }"
    :height="320"
    aria-label="Weekly flights between airports"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

// Labels and groups for the nodes; each route row joins two of them.
const airports = [
  { id: 'LHR', label: 'London', group: 'Europe' },
  { id: 'CDG', label: 'Paris', group: 'Europe' },
  { id: 'FRA', label: 'Frankfurt', group: 'Europe' },
  { id: 'MAD', label: 'Madrid', group: 'Europe' },
  { id: 'AMS', label: 'Amsterdam', group: 'Europe' },
  { id: 'JFK', label: 'New York', group: 'Americas' },
  { id: 'ORD', label: 'Chicago', group: 'Americas' },
  { id: 'YYZ', label: 'Toronto', group: 'Americas' },
  { id: 'GRU', label: 'São Paulo', group: 'Americas' },
  { id: 'DXB', label: 'Dubai', group: 'Asia' },
  { id: 'SIN', label: 'Singapore', group: 'Asia' },
  { id: 'HND', label: 'Tokyo', group: 'Asia' },
  { id: 'HKG', label: 'Hong Kong', group: 'Asia' },
]
const routes = [
  { from: 'LHR', to: 'JFK', flights: 112 },
  { from: 'LHR', to: 'CDG', flights: 98 },
  { from: 'LHR', to: 'FRA', flights: 64 },
  { from: 'LHR', to: 'DXB', flights: 70 },
  { from: 'LHR', to: 'SIN', flights: 28 },
  { from: 'CDG', to: 'MAD', flights: 52 },
  { from: 'CDG', to: 'JFK', flights: 61 },
  { from: 'CDG', to: 'GRU', flights: 14 },
  { from: 'FRA', to: 'AMS', flights: 40 },
  { from: 'FRA', to: 'ORD', flights: 22 },
  { from: 'AMS', to: 'LHR', flights: 77 },
  { from: 'MAD', to: 'GRU', flights: 21 },
  { from: 'JFK', to: 'ORD', flights: 84 },
  { from: 'JFK', to: 'YYZ', flights: 56 },
  { from: 'ORD', to: 'YYZ', flights: 38 },
  { from: 'JFK', to: 'GRU', flights: 18 },
  { from: 'DXB', to: 'SIN', flights: 49 },
  { from: 'DXB', to: 'HKG', flights: 35 },
  { from: 'SIN', to: 'HKG', flights: 66 },
  { from: 'HKG', to: 'HND', flights: 58 },
  { from: 'SIN', to: 'HND', flights: 30 },
  { from: 'HND', to: 'ORD', flights: 12 },
]
</script>
