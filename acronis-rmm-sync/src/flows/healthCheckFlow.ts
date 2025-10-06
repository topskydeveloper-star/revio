import { flow } from '@prismatic-io/spectral';
import { AcronisService } from '../services/AcronisService';
import { RevioService } from '../services/RevioService';

export default flow({
  name: 'Health Check Flow',
  description: 'Comprehensive health monitoring for Acronis RMM integration',
  inputs: {},
  
  perform: async (context, _params) => {
    const { logger } = context;
    
    try {
      logger.info('Starting comprehensive health check');
      
      // Get configuration from connections
      const acronisConnection = context.connections.acronisConnection;
      const revioConnection = context.connections.revioConnection;
      const configVars = context.configVars;
      
      if (!acronisConnection || !revioConnection) {
        throw new Error('Required connections not configured');
      }

      const healthResults = {
        timestamp: new Date().toISOString(),
        overall: 'UNKNOWN',
        services: {
          acronis: { status: 'UNKNOWN', responseTime: 0, details: {} },
          revio: { status: 'UNKNOWN', responseTime: 0, details: {} },
        },
        configuration: {
          valid: false,
          issues: [] as string[],
        },
        performance: {
          slaCompliant: true,
          metrics: {} as Record<string, number>,
        },
        recommendations: [] as string[],
      };

      // Test Acronis RMM service
      try {
        const acronisStartTime = Date.now();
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
        const acronisResponseTime = Date.now() - acronisStartTime;
        
        healthResults.services.acronis = {
          status: acronisResult.success ? 'HEALTHY' : 'UNHEALTHY',
          responseTime: acronisResponseTime,
          details: {
            message: acronisResult.message,
            connectionTest: acronisResult.success,
          },
        };

        if (acronisResponseTime > 5000) {
          healthResults.recommendations.push('Acronis API response time is slow (>5s). Consider checking network connectivity.');
        }

      } catch (error) {
        healthResults.services.acronis = {
          status: 'ERROR',
          responseTime: 0,
          details: { error: error.message },
        };
      }

      // Test Rev.io PSA service
      try {
        const revioStartTime = Date.now();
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
        const revioResponseTime = Date.now() - revioStartTime;
        
        healthResults.services.revio = {
          status: revioResult.success ? 'HEALTHY' : 'UNHEALTHY',
          responseTime: revioResponseTime,
          details: {
            message: revioResult.message,
            connectionTest: revioResult.success,
            apiType: revioConnection.fields.apimKey ? 'Modern API' : 'Legacy API',
          },
        };

        if (revioResponseTime > 5000) {
          healthResults.recommendations.push('Rev.io API response time is slow (>5s). Consider checking network connectivity.');
        }

        // Check if using legacy API without APIM key
        if (!revioConnection.fields.apimKey) {
          healthResults.recommendations.push('Consider migrating to modern Rev.io API with APIM key for better performance and reliability.');
        }

      } catch (error) {
        healthResults.services.revio = {
          status: 'ERROR',
          responseTime: 0,
          details: { error: error.message },
        };
      }

      // Validate configuration
      const configIssues: string[] = [];
      
      if (!configVars.customerSyncEnabled && !configVars.endpointSyncEnabled) {
        configIssues.push('Both customer and endpoint synchronization are disabled');
      }

      const alertRules = configVars.alertProcessingRules ? JSON.parse(configVars.alertProcessingRules) : [];
      if (alertRules.length === 0) {
        configIssues.push('No alert processing rules configured');
      }

      if (!configVars.webhookSecret) {
        configIssues.push('Webhook secret not configured - webhook validation will be skipped');
        healthResults.recommendations.push('Configure webhook secret for enhanced security');
      }

      const syncInterval = parseInt(configVars.customerSyncInterval || '15');
      if (syncInterval < 5) {
        configIssues.push('Sync interval is too frequent (<5 minutes) - may impact performance');
        healthResults.recommendations.push('Consider increasing sync interval to at least 5 minutes');
      }

      healthResults.configuration = {
        valid: configIssues.length === 0,
        issues: configIssues,
      };

      // Calculate overall health status
      const serviceStatuses = [healthResults.services.acronis.status, healthResults.services.revio.status];
      
      if (serviceStatuses.every(status => status === 'HEALTHY')) {
        healthResults.overall = healthResults.configuration.valid ? 'HEALTHY' : 'DEGRADED';
      } else if (serviceStatuses.some(status => status === 'HEALTHY')) {
        healthResults.overall = 'DEGRADED';
      } else {
        healthResults.overall = 'UNHEALTHY';
      }

      // Performance metrics
      healthResults.performance = {
        slaCompliant: healthResults.services.acronis.responseTime < 5000 && 
                     healthResults.services.revio.responseTime < 5000,
        metrics: {
          acronisResponseTime: healthResults.services.acronis.responseTime,
          revioResponseTime: healthResults.services.revio.responseTime,
          totalHealthCheckDuration: Date.now() - new Date(healthResults.timestamp).getTime(),
        },
      };

      // Log health check summary
      logger.info(`Health check completed: ${healthResults.overall}`, {
        acronisStatus: healthResults.services.acronis.status,
        revioStatus: healthResults.services.revio.status,
        configValid: healthResults.configuration.valid,
        slaCompliant: healthResults.performance.slaCompliant,
      });

      if (healthResults.recommendations.length > 0) {
        logger.info('Health check recommendations:', healthResults.recommendations);
      }

      return healthResults;
      
    } catch (error) {
      logger.error('Health check flow failed:', error);
      throw error;
    }
  },
});