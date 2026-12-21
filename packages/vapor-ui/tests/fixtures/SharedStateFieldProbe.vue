<template>
  <span data-testid="field-probe">{{ field.inField ? 'in field' : 'no field' }}</span>
</template>

<script setup vapor lang="ts">
import { useFieldControl } from 'vael-ui/vapor'

const field = useFieldControl()
</script>
