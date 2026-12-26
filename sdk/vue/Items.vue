<script setup>
import {createAppClient, usePollybase} from '@pollybase/vue';
const {data,error,loading,reload} = usePollybase(createAppClient(),'items');
</script>
<template>
  <p v-if="loading">Loading…</p>
  <button v-else-if="error" @click="reload">Retry</button>
  <pre v-else>{{ JSON.stringify(data, null, 2) }}</pre>
</template>
