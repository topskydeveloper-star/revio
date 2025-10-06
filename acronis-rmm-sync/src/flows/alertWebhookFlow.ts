import { flow } from '@prismatic-io/spectral';
import { AcronisService } from '../services/AcronisService';
import { RevioService } from '../services/RevioService';
import { AlertProcessor } from '../services/AlertProcessor';

export default flow({
  name: 'Alert Webhook Flow',
  description: 'Process incoming Acronis RMM alerts and create PSA tickets automatically',
  inputs: {
    webhookData: {
      label: 'Webhook Data',
      type: 'data',
      required: true,
      description: 'Alert data received from Acronis RMM webhook',
    },
  },
  
  perform: async (context, { webhookData }) => {
    const { logger } = context;
    
    try {
      logger.info('Processing incoming Acronis RMM alert webhook');
      
      // Get configuration from connections
      const acronisConnection = context.connections.acronisConnection;
      const revioConnection = context.connections.revioConnection;
      const configVars = context.configVars;
      
      if (!acronisConnection || !revioConnection) {
        throw new Error('Required connections not configured');
      }

      // Get alert processing rules from config
      const alertRules = configVars.alertProcessingRules || [];

      // Initialize services
      const acronisService = new AcronisService(context.client, {
        customerId: '',
        acronisInstanceUrl: acronisConnection.fields.baseUrl,
        credentials: {
          clientId: acronisConnection.fields.clientId,
          clientSecret: acronisConnection.fields.clientSecret,
          tenantId: acronisConnection.fields.tenantId,
        },
        syncSettings: {
          customerSync: { enabled: true, direction: 'bidirectional', scheduleMinutes: 15 },
          endpointSync: { enabled: true, direction: 'unidirectional', scheduleMinutes: 15 },
        },
        alertRules: alertRules,
        webhookSecret: configVars.webhookSecret,
      });

      const revioService = new RevioService(
        context.client,
        revioConnection.fields.baseUrl,
        {
          username: revioConnection.fields.username,
          password: revioConnection.fields.password,
          clientCode: revioConnection.fields.clientCode,
          apimKey: revioConnection.fields.apimKey,
        }
      );

      // Initialize alert processor
      const alertProcessor = new AlertProcessor(
        acronisService, 
        revioService, 
        {
          customerId: '',
          acronisInstanceUrl: acronisConnection.fields.baseUrl,
          credentials: {
            clientId: acronisConnection.fields.clientId,
            clientSecret: acronisConnection.fields.clientSecret,
            tenantId: acronisConnection.fields.tenantId,
          },
          syncSettings: {
            customerSync: { enabled: true, direction: 'bidirectional', scheduleMinutes: 15 },
            endpointSync: { enabled: true, direction: 'unidirectional', scheduleMinutes: 15 },
          },
          alertRules: alertRules,
          webhookSecret: configVars.webhookSecret,
        },
        logger
      );

      // Validate webhook signature if secret is configured
      if (configVars.webhookSecret) {
        const signature = context.rawPayload.headers['x-acronis-signature'];
        if (!signature) {
          throw new Error('Missing webhook signature');
        }
        
        // Implement HMAC-SHA256 signature validation
        const crypto = require('crypto');
        const receivedSignature = signature.replace('sha256=', '');
        const payloadBody = JSON.stringify(webhookData);
        const expectedSignature = crypto
          .createHmac('sha256', configVars.webhookSecret)
          .update(payloadBody)
          .digest('hex');
        
        if (receivedSignature !== expectedSignature) {
          throw new Error('Invalid webhook signature - authentication failed');
        }
        
        logger.info('Webhook signature validation successful');
      }
      
      // Process the alert
      const result = await alertProcessor.processWebhookAlert(webhookData);
      
      if (result.skipped) {
        logger.info(`Alert processing skipped: ${result.reason}`);
        return {
          success: true,
          skipped: true,
          reason: result.reason,
          timestamp: new Date().toISOString(),
        };
      }

      logger.info(`Successfully created ticket ${result.ticket?.id} from alert`);
      
      return {
        success: true,
        ticket: {
          id: result.ticket?.id,
          title: result.ticket?.title,
          priority: result.ticket?.priority,
          status: result.ticket?.status,
        },
        timestamp: new Date().toISOString(),
      };
      
    } catch (error) {
      logger.error('Alert webhook processing failed:', error);
      throw error;
    }
  },
});