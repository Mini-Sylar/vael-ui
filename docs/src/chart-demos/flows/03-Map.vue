<template>
  <Chart
    :chart="{ type: 'map', data: nights, shapes: districts, id: 'district', value: 'nights' }"
    :height="320"
    aria-label="Hotel nights by district"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

type Ring = [number, number][]
// A district's outline in longitude and latitude; the app's own GeoJSON works the same way.
const district = (id: string, name: string, ring: Ring) => ({
  type: 'Feature' as const,
  id,
  properties: { name },
  geometry: { type: 'Polygon', coordinates: [ring] },
})

const districts = {
  type: 'FeatureCollection' as const,
  features: [
    district('HAR', 'Harbour', [
      [7.96, 43.93],
      [8.73, 43.99],
      [8.75, 44.58],
      [7.9, 44.75],
      [7.96, 43.93],
    ]),
    district('OLD', 'Old Town', [
      [8.73, 43.99],
      [9.85, 44.09],
      [9.83, 44.67],
      [8.75, 44.58],
      [8.73, 43.99],
    ]),
    district('RIV', 'Riverside', [
      [9.85, 44.09],
      [10.57, 43.92],
      [10.63, 44.79],
      [9.83, 44.67],
      [9.85, 44.09],
    ]),
    district('HIL', 'Hillcrest', [
      [7.9, 44.75],
      [8.75, 44.58],
      [8.87, 45.5],
      [7.97, 45.41],
      [7.9, 44.75],
    ]),
    district('MKT', 'Market', [
      [8.75, 44.58],
      [9.83, 44.67],
      [9.97, 45.26],
      [8.87, 45.5],
      [8.75, 44.58],
    ]),
    district('VIN', 'Vineyards', [
      [9.83, 44.67],
      [10.63, 44.79],
      [10.59, 45.42],
      [9.97, 45.26],
      [9.83, 44.67],
    ]),
    district('PIN', 'Pinewood', [
      [10.63, 44.79],
      [11.53, 44.57],
      [11.58, 45.45],
      [10.59, 45.42],
      [10.63, 44.79],
    ]),
    district('HGH', 'Highlands', [
      [8.87, 45.5],
      [9.97, 45.26],
      [9.93, 46.06],
      [8.76, 46.04],
      [8.87, 45.5],
    ]),
    district('GLN', 'Glenview', [
      [9.97, 45.26],
      [10.59, 45.42],
      [10.75, 46.07],
      [9.93, 46.06],
      [9.97, 45.26],
    ]),
    district('SEA', 'Seaview', [
      [10.59, 45.42],
      [11.58, 45.45],
      [11.56, 46.12],
      [10.75, 46.07],
      [10.59, 45.42],
    ]),
  ],
}

// One row per district with data; Pinewood has none, so it shows as No data.
const nights = [
  { district: 'HAR', nights: 8420 },
  { district: 'OLD', nights: 12650 },
  { district: 'RIV', nights: 6310 },
  { district: 'HIL', nights: 2180 },
  { district: 'MKT', nights: 9870 },
  { district: 'VIN', nights: 4120 },
  { district: 'HGH', nights: 1340 },
  { district: 'GLN', nights: 3050 },
  { district: 'SEA', nights: 7240 },
]
</script>
