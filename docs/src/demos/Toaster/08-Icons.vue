<template>
  <section class="demo">
    <h3>Icons</h3>
    <p class="note">
      <code>icon</code> takes any component and shows what happened. On a status toast it replaces
      the built-in icon. To draw every icon from your own set, fill Toaster's
      <code>#icon="{ entry }"</code> slot.
    </p>
    <div class="row">
      <Button @click="toast('Link copied', { icon: PhLink })">Copy link</Button>
      <Button variant="secondary" @click="toast('Moved to Archive', { icon: PhArchive })">
        Archive
      </Button>
      <Button variant="secondary" @click="toast.success('Invite sent', { icon: PhPaperPlaneTilt })">
        Send invite
      </Button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { PhArchive, PhLink, PhPaperPlaneTilt } from '@phosphor-icons/vue'
import { Button, toast } from 'vael-ui'
</script>
