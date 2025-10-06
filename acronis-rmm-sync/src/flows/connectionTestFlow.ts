import { flow } from '@prismatic-io/spectral';
import { AcronisService } from '../services/AcronisService';
import { RevioService } from '../services/RevioService';

export default flow({
  name: 'Connection Test Flow',
  description: 'Test connectivity to both Acronis RMM and Rev.io PSA systems',
  inputs: {},
  
  perform: async (context, _params) => {
    const { logger } = context;
    
    try {
      logger.info('Testing connections to Acronis RMM and Rev.io PSA');
      
      // Get configuration from connections
      const acronisConnection = context.connections.acronisConnection;
      const revioConnection = context.connections.revioConnection;
      
      if (!acronisConnection || !revioConnection) {
        throw new Error('Required connections not configured');
      }

      const results = {
        acronis: { success: false, message: '' },
        revio: { success: false, message: '' },
        overall: false,
      };

      // Test Acronis connection
      try {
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

        const acronisResult = await acronisService.testConnection();
        results.acronis = acronisResult;
        logger.info(`Acronis connection test: ${acronisResult.success ? 'SUCCESS' : 'FAILED'} - ${acronisResult.message}`);
      } catch (error) {
        results.acronis = { success: false, message: error.message };
        logger.error('Acronis connection test failed:', error);
      }

      // Test Rev.io connection
      try {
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

        const revioResult = await revioService.testConnection();
        results.revio = revioResult;
        logger.info(`Rev.io connection test: ${revioResult.success ? 'SUCCESS' : 'FAILED'} - ${revioResult.message}`);
      } catch (error) {
        results.revio = { success: false, message: error.message };
        logger.error('Rev.io connection test failed:', error);
      }

      results.overall = results.acronis.success && results.revio.success;

      if (results.overall) {
        logger.info('All connection tests passed successfully');
      } else {
        logger.warn('One or more connection tests failed');
      }

      return {
        success: results.overall,
        results,
        timestamp: new Date().toISOString(),
      };
      
    } catch (error) {
      logger.error('Connection test flow failed:', error);
      throw error;
    }
  },
});