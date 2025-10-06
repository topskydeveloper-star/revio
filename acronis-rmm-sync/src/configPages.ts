import { configPage } from '@prismatic-io/spectral';

const connectionConfigPage = configPage({
  name: 'Connection Configuration',
  description: 'Configure connections to Acronis RMM and Rev.io PSA',
  elements: {
    acronisConnection: {
      stableKey: 'acronisConnection',
      label: 'Acronis RMM Connection',
      type: 'configVar',
      dataType: 'connection',
      defaultValue: '',
      required: true,
    },
    revioConnection: {
      stableKey: 'revioConnection', 
      label: 'Rev.io PSA Connection',
      type: 'configVar',
      dataType: 'connection', 
      defaultValue: '',
      required: true,
    },
  },
});

const syncConfigPage = configPage({
  name: 'Synchronization Settings',
  description: 'Configure data synchronization settings',
  elements: {
    customerSyncEnabled: {
      stableKey: 'customerSyncEnabled',
      label: 'Enable Customer Sync',
      type: 'boolean',
      defaultValue: true,
      description: 'Enable bidirectional customer synchronization',
    },
    customerSyncInterval: {
      stableKey: 'customerSyncInterval',
      label: 'Customer Sync Interval (minutes)',
      type: 'string',
      defaultValue: '15',
      description: 'How often to sync customers (in minutes)',
    },
    endpointSyncEnabled: {
      stableKey: 'endpointSyncEnabled',
      label: 'Enable Endpoint Sync',
      type: 'boolean',
      defaultValue: true,
      description: 'Enable unidirectional endpoint synchronization from RMM to PSA',
    },
    endpointSyncInterval: {
      stableKey: 'endpointSyncInterval',
      label: 'Endpoint Sync Interval (minutes)',
      type: 'string',
      defaultValue: '15',
      description: 'How often to sync endpoints (in minutes)',
    },
  },
});

const alertConfigPage = configPage({
  name: 'Alert Processing Rules',
  description: 'Configure how RMM alerts are processed and converted to PSA tickets',
  elements: {
    webhookSecret: {
      stableKey: 'webhookSecret',
      label: 'Webhook Secret',
      type: 'password',
      description: 'Secret key for validating incoming webhooks from Acronis',
    },
    alertProcessingRules: {
      stableKey: 'alertProcessingRules',
      label: 'Alert Processing Rules',
      type: 'code',
      language: 'json',
      defaultValue: JSON.stringify([
        {
          id: '1',
          customerMappingId: 'all',
          eventType: 'security_threat',
          severityLevel: 'critical',
          ticketPriority: 'critical',
          ticketCategory: 'Security Incident',
          autoCreateTicket: true,
          consolidationWindowMinutes: 60,
          enabled: true,
        },
        {
          id: '2',
          customerMappingId: 'all',
          eventType: 'device_offline',
          severityLevel: 'high',
          ticketPriority: 'high',
          ticketCategory: 'Infrastructure',
          autoCreateTicket: true,
          consolidationWindowMinutes: 30,
          enabled: true,
        },
        {
          id: '3',
          customerMappingId: 'all',
          eventType: 'backup_failed',
          severityLevel: 'medium',
          ticketPriority: 'medium',
          ticketCategory: 'Backup',
          autoCreateTicket: true,
          consolidationWindowMinutes: 120,
          enabled: true,
        },
        {
          id: '4',
          customerMappingId: 'all',
          eventType: 'patch_failed',
          severityLevel: 'low',
          ticketPriority: 'low',
          ticketCategory: 'Maintenance',
          autoCreateTicket: true,
          consolidationWindowMinutes: 240,
          enabled: true,
        },
      ], null, 2),
      description: 'JSON configuration for alert processing rules',
    },
    defaultTicketCategory: {
      stableKey: 'defaultTicketCategory',
      label: 'Default Ticket Category',
      type: 'string',
      defaultValue: 'RMM Alert',
      description: 'Default category for tickets created from RMM alerts',
    },
    enableDuplicatePrevention: {
      stableKey: 'enableDuplicatePrevention',
      label: 'Enable Duplicate Prevention',
      type: 'boolean',
      defaultValue: true,
      description: 'Prevent creating duplicate tickets for the same alert within consolidation window',
    },
  },
});

const monitoringConfigPage = configPage({
  name: 'Monitoring & Health',
  description: 'Integration health monitoring and troubleshooting settings',
  elements: {
    enableDetailedLogging: {
      stableKey: 'enableDetailedLogging',
      label: 'Enable Detailed Logging',
      type: 'boolean',
      defaultValue: false,
      description: 'Enable detailed logging for troubleshooting (may impact performance)',
    },
    healthCheckInterval: {
      stableKey: 'healthCheckInterval',
      label: 'Health Check Interval (minutes)',
      type: 'string',
      defaultValue: '5',
      description: 'How often to perform integration health checks',
    },
    retryAttempts: {
      stableKey: 'retryAttempts',
      label: 'Retry Attempts',
      type: 'string',
      defaultValue: '3',
      description: 'Number of retry attempts for failed API calls',
    },
    retryBackoffSeconds: {
      stableKey: 'retryBackoffSeconds',
      label: 'Retry Backoff (seconds)',
      type: 'string',
      defaultValue: '5',
      description: 'Seconds to wait between retry attempts',
    },
  },
});

export const configPages = {
  connectionConfig: connectionConfigPage,
  syncConfig: syncConfigPage,
  alertConfig: alertConfigPage,
  monitoringConfig: monitoringConfigPage,
};