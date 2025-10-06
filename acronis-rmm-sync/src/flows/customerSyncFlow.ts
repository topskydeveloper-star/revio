import { flow } from '@prismatic-io/spectral';
import { AcronisService } from '../services/AcronisService';
import { RevioService } from '../services/RevioService';
import { SyncEngine } from '../services/SyncEngine';

export default flow({
  name: 'Customer Sync Flow',
  description: 'Bidirectional synchronization of customer records between Acronis RMM and Rev.io PSA',
  inputs: {},
  
  perform: async (context, _params) => {
    const { logger } = context;
    
    try {
      logger.info('Starting customer synchronization flow');
      
      // Get configuration from connections
      const acronisConnection = context.connections.acronisConnection;
      const revioConnection = context.connections.revioConnection;
      
      if (!acronisConnection || !revioConnection) {
        throw new Error('Required connections not configured');
      }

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
        alertRules: [],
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

      // Initialize sync engine
      const syncEngine = new SyncEngine(acronisService, revioService, logger);
      
      // Perform bidirectional customer sync
      const result = await syncEngine.syncCustomersBidirectional();
      
      logger.info(`Customer sync completed: ${result.recordsProcessed} processed, ${result.recordsCreated} created, ${result.recordsUpdated} updated, ${result.recordsFailed} failed`);
      
      if (result.errors.length > 0) {
        logger.warn('Sync completed with errors:', result.errors);
      }

      return {
        success: result.success,
        summary: {
          recordsProcessed: result.recordsProcessed,
          recordsCreated: result.recordsCreated,
          recordsUpdated: result.recordsUpdated,
          recordsFailed: result.recordsFailed,
          duration: result.duration,
        },
        errors: result.errors,
        timestamp: new Date().toISOString(),
      };
      
    } catch (error) {
      logger.error('Customer sync flow failed:', error);
      throw error;
    }
  },
});