<script setup lang="ts">
export interface ConfirmDialogBoxProps {
  title: string;
  description?: string;
  message: string;
  cancelText?: string;
  confirmText?: string;
  /** Optional red warning shown above the checkbox (only used with `requireCheckbox`). */
  warning?: string;
  /** If set, Confirm stays disabled until this checkbox (label = this text) is ticked. */
  requireCheckbox?: string;
}
const props = withDefaults(defineProps<ConfirmDialogBoxProps>(), {
  description: 'Confirmation',
  cancelText: 'Cancel',
  confirmText: 'Ok',
  warning: undefined,
  requireCheckbox: undefined,
});
defineEmits<{
  close: [value: boolean];
}>();

const acknowledged = ref(false);
const confirmDisabled = computed(() => !!props.requireCheckbox && !acknowledged.value);
</script>

<template>
  <UModal :title="title" :ui="{ footer: 'justify-end' }" :description="description">
    <template #body>
      <div class="whitespace-pre-wrap">
        {{ message }}
      </div>
      <div v-if="requireCheckbox" class="mt-4 space-y-3">
        <UAlert
          v-if="warning"
          color="error"
          variant="subtle"
          icon="mdi:alert"
          :description="warning"
          :ui="{ description: 'whitespace-pre-wrap' }"
        />
        <UCheckbox v-model="acknowledged" color="error" :label="requireCheckbox" />
      </div>
    </template>
    <template #footer>
      <UButton
        class="min-w-30"
        :label="cancelText"
        variant="outline"
        color="neutral"
        icon="mdi:close"
        @click="$emit('close', false)"
      />
      <UButton
        class="min-w-30"
        :label="confirmText"
        icon="mdi:check"
        :color="requireCheckbox ? 'error' : 'primary'"
        :disabled="confirmDisabled"
        :autofocus="!requireCheckbox"
        @click="$emit('close', true)"
      />
    </template>
  </UModal>
</template>
