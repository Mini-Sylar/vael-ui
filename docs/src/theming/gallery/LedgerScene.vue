<template>
  <div class="frame">
    <div class="app">
      <aside class="side">
        <p class="brand">Folio <span>&amp; Co.</span></p>
        <MenuList
          :active="section"
          :items="sections"
          aria-label="Books"
          @select="(item) => (section = item.value)"
        />
        <div class="balance">
          <p class="label">Available balance</p>
          <p class="figure">
            <AnimatedNumber :value="48210.37" :format="eur" locale="en-IE" />
          </p>
          <p class="note">Next payout Friday, 4 December</p>
        </div>
      </aside>

      <main ref="page" class="page">
        <ScrollArea class="scroll" aria-label="Payments">
          <div class="content">
            <header class="masthead">
              <div>
                <p class="kicker">Statement · November 2026</p>
                <h3>Payments</h3>
              </div>
              <div class="tools">
                <SelectButton
                  v-model="period"
                  :items="periods"
                  :allow-empty="false"
                  size="sm"
                  aria-label="Period"
                />
                <Button size="sm" @click="invoicing = true">Issue invoice</Button>
              </div>
            </header>

            <section class="columns" aria-label="Totals">
              <Card v-for="total in totals" :key="total.label" :title="total.label">
                <p class="figure">
                  <AnimatedNumber :value="total.value[period]" :format="eur" locale="en-IE" />
                </p>
                <p class="note" :class="{ down: total.change < 0 }">
                  {{ total.change > 0 ? '+' : '' }}{{ total.change }}% on the previous period
                </p>
              </Card>
            </section>

            <Card title="Where it went" description="Gross volume by method, before fees.">
              <Progress :value="methods" label="Volume by payment method" />
            </Card>

            <section class="entries">
              <Tabs v-model:active="filter" :items="filters" indicator="underline">
                <template #tab="{ item }">
                  {{ item }} <span class="count">{{ countOf(item) }}</span>
                </template>
              </Tabs>
              <DataTable :data="shown" row-key="id" size="sm">
                <template #columns="{ Column }">
                  <component :is="Column" field="date" label="Date" />
                  <component :is="Column" field="customer" label="Customer" fill />
                  <component :is="Column" field="method" label="Method" />
                  <component :is="Column" field="status" label="Status">
                    <template #cell="{ row }">
                      <Tag :variant="tone[row.status]" size="sm">{{ row.status }}</Tag>
                    </template>
                  </component>
                  <component :is="Column" field="amount" label="Amount">
                    <template #cell="{ row }">
                      <span class="amount">{{ money(row.amount) }}</span>
                    </template>
                  </component>
                </template>
              </DataTable>
            </section>
          </div>
        </ScrollArea>

        <Dialog
          v-model:open="invoicing"
          :container="page"
          size="sm"
          title="Issue an invoice"
          description="It’s emailed with a link to pay by card or bank transfer."
        >
          <div class="form">
            <Field label="Customer">
              <Select v-model="customer" :items="customers" aria-label="Customer" />
            </Field>
            <Field label="Amount">
              <InputNumber
                v-model="amount"
                :min="0"
                mode="currency"
                currency="EUR"
                locale="en-IE"
              />
            </Field>
            <Field label="Due">
              <Select v-model="due" :items="dues" aria-label="Due" />
            </Field>
          </div>
          <template #footer="{ close }">
            <Button variant="ghost" @click="close()">Cancel</Button>
            <Button @click="close()">Send invoice</Button>
          </template>
        </Dialog>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue'
import {
  AnimatedNumber,
  Button,
  Card,
  DataTable,
  Dialog,
  Field,
  InputNumber,
  MenuList,
  Progress,
  ScrollArea,
  Select,
  SelectButton,
  Tabs,
  Tag,
} from 'vael-ui'
import { PhArrowsLeftRight, PhBank, PhChartLine, PhReceipt, PhUsers } from '@phosphor-icons/vue'

// A small studio's books, set like a printed statement.
const eur = { style: 'currency', currency: 'EUR' } as const
const money = (value: number) =>
  new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(value)

const sections = [
  { label: 'Overview', value: 'overview', icon: PhChartLine },
  { label: 'Payments', value: 'payments', icon: PhArrowsLeftRight },
  { label: 'Invoices', value: 'invoices', icon: PhReceipt },
  { label: 'Customers', value: 'customers', icon: PhUsers },
  { label: 'Payouts', value: 'payouts', icon: PhBank },
]
const section = shallowRef('payments')

const periods = [
  { label: 'Week', value: 'week' },
  { label: 'Month', value: 'month' },
  { label: 'Year', value: 'year' },
]
const period = shallowRef<'week' | 'month' | 'year'>('month')
const totals = [
  { label: 'Gross volume', value: { week: 9120.5, month: 38450.2, year: 412880 }, change: 12.4 },
  { label: 'Net after fees', value: { week: 8840.1, month: 37221.75, year: 399610 }, change: 11.9 },
  { label: 'Refunded', value: { week: 120, month: 860.4, year: 7420 }, change: -3.2 },
]
const methods = [
  { value: 58, label: 'Card' },
  { value: 27, label: 'Bank transfer' },
  { value: 15, label: 'Wallet' },
]

type Status = 'Succeeded' | 'Pending' | 'Refunded' | 'Failed'
const tone = {
  Succeeded: 'success',
  Pending: 'warning',
  Refunded: 'muted',
  Failed: 'danger',
} as const
const rows: {
  id: number
  date: string
  customer: string
  method: string
  status: Status
  amount: number
}[] = [
  {
    id: 1,
    date: '30 Nov',
    customer: 'Alex Morgan',
    method: 'Card',
    status: 'Succeeded',
    amount: 1240,
  },
  {
    id: 2,
    date: '29 Nov',
    customer: 'Northwind Press',
    method: 'Bank transfer',
    status: 'Pending',
    amount: 5800,
  },
  {
    id: 3,
    date: '28 Nov',
    customer: 'Sam Taylor',
    method: 'Wallet',
    status: 'Succeeded',
    amount: 89.9,
  },
  {
    id: 4,
    date: '27 Nov',
    customer: 'Juniper Atelier',
    method: 'Card',
    status: 'Refunded',
    amount: 320,
  },
  { id: 5, date: '26 Nov', customer: 'Riley Chen', method: 'Card', status: 'Failed', amount: 45 },
  {
    id: 6,
    date: '25 Nov',
    customer: 'Harbour Books',
    method: 'Bank transfer',
    status: 'Succeeded',
    amount: 2150,
  },
  {
    id: 7,
    date: '24 Nov',
    customer: 'Jordan Lee',
    method: 'Card',
    status: 'Succeeded',
    amount: 610.5,
  },
]
type Filter = 'All' | Exclude<Status, 'Failed'>
const filters: Filter[] = ['All', 'Succeeded', 'Pending', 'Refunded']
const filter = shallowRef<Filter>('All')
const countOf = (item: string) =>
  item === 'All' ? rows.length : rows.filter((row) => row.status === item).length
const shown = computed(() =>
  filter.value === 'All' ? rows : rows.filter((row) => row.status === filter.value),
)

const page = useTemplateRef<HTMLElement>('page')
const invoicing = shallowRef(false)
const customers = ['Alex Morgan', 'Northwind Press', 'Sam Taylor', 'Harbour Books'].map((name) => ({
  label: name,
  value: name,
}))
const customer = shallowRef('Northwind Press')
const amount = shallowRef<number | null>(1200)
const dues = [
  { label: 'On receipt', value: 0 },
  { label: 'In 14 days', value: 14 },
  { label: 'In 30 days', value: 30 },
]
const due = shallowRef(14)
</script>

<style scoped>
.frame {
  container-type: inline-size;
}
.app {
  display: grid;
  grid-template-columns: 15rem minmax(0, 1fr);
  block-size: min(46rem, 85vh);
  color: var(--ui-text);
}
.side {
  display: grid;
  grid-template-rows: auto auto 1fr;
  gap: 1rem;
  padding: 1.25rem 1rem;
  border-inline-end: 1px solid var(--ui-border);
  background: var(--ui-surface);
}
.brand {
  margin: 0;
  padding-inline: 0.5rem;
  font-size: 1.375rem;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.brand span {
  font-style: italic;
  font-weight: 400;
  color: var(--ui-text-muted);
}
.balance {
  align-self: end;
  padding: 1rem 0.5rem 0;
  border-block-start: 3px double var(--ui-text);
}
.label,
.kicker {
  margin: 0;
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
  font-variant: all-small-caps;
  letter-spacing: 0.08em;
}
.figure {
  margin: 0.25rem 0 0;
  font-size: 1.75rem;
  font-variant-numeric: tabular-nums oldstyle-nums;
  letter-spacing: -0.01em;
}
.note {
  margin: 0.25rem 0 0;
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
  font-style: italic;
}
.note.down {
  color: var(--ui-danger);
}
.page {
  position: relative;
  min-block-size: 0;
  background: var(--ui-background);
}
.scroll {
  position: absolute;
  inset: 0;
}
.content {
  display: grid;
  gap: 1.75rem;
  max-inline-size: 60rem;
  padding: 1.75rem 2rem 2.5rem;
}
.masthead {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  justify-content: space-between;
  gap: 1rem;
  padding-block-end: 1rem;
  border-block-end: 1px solid var(--ui-text);
}
.masthead h3 {
  margin: 0.25rem 0 0;
  font-size: 2.25rem;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.tools {
  display: flex;
  gap: 0.75rem;
  align-items: center;
}
.columns {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.5rem;
}
.entries {
  display: grid;
  gap: 0.75rem;
}
.count {
  color: var(--ui-text-muted);
  font-variant-numeric: tabular-nums;
}
.amount {
  display: block;
  text-align: end;
  font-variant-numeric: tabular-nums;
}
.form {
  display: grid;
  gap: 1rem;
}

@container (max-width: 52rem) {
  .app {
    grid-template-columns: minmax(0, 1fr);
  }
  .side {
    display: none;
  }
  .columns {
    grid-template-columns: minmax(0, 1fr);
  }
  .content {
    padding: 1.25rem;
  }
}
</style>
