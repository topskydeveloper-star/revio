import { integration } from '@prismatic-io/spectral';
import { componentRegistry } from './componentRegistry';
import { configPages } from './configPages';
import flows from './flows';

export { configPages } from './configPages';
export { componentRegistry } from './componentRegistry';

// Required exports for Spectral compatibility
export const userLevelConfigPages = {};
export const scopedConfigVars = {};

export default integration({
  name: 'Acronis RMM Sync Integration',
  description: 'Comprehensive integration for synchronizing customer records, endpoints, and automated ticket creation between Acronis RMM and Rev.io PSA',
  category: 'Data Sync',
  labels: ['acronis', 'rmm', 'revio', 'psa', 'sync', 'monitoring'],
  iconPath: 'icon.png',
  version: '1.0.0',
  flows,
  configPages,
  componentRegistry,
  triggers: [
    {
      name: 'scheduledTrigger',
      label: 'Scheduled Trigger',
      type: 'schedule',
      description: 'Trigger sync operations on a schedule',
      config: {
        schedule: {
          type: 'value',
          value: '0 */15 * * * *', // Every 15 minutes
        },
      },
    },
    {
      name: 'webhookTrigger',
      label: 'Webhook Trigger',
      type: 'webhook',
      description: 'Receive and process Acronis RMM alert webhooks',
      config: {
        method: 'POST',
        contentType: 'application/json',
      },
    },
    {
      name: 'manualTrigger',
      label: 'Manual Trigger',
      type: 'manual',
      description: 'Manually trigger sync operations',
    },
  ],
});