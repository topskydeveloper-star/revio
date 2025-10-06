import { flow } from '@prismatic-io/spectral';
import { AcronisService } from '../services/AcronisService';
import { RevioService } from '../services/RevioService';
import { SyncEngine } from '../services/SyncEngine';
import { createHttpClient } from '../utils';
import { AcronisEndpoint, RevioAsset, SyncResult } from '../types';

export default flow({
  name: 'enhancedAssetSync',
  description: 'Enhanced asset/device synchronization with advanced categorization and monitoring (REQ-12 to REQ-16)',
  displayName: 'Enhanced Asset Synchronization',
  category: 'Asset Management',
  inputs: {
    customerId: {
      label: 'Customer ID',
      type: 'string',
      required: false,
      description: 'Optional customer ID to sync assets for specific customer only',
    },
    syncMode: {
      label: 'Sync Mode',
      type: 'string',
      required: false,
      description: 'Synchronization mode: incremental or full',
      default: 'incremental',
    },
    enableAssetLifecycleTracking: {
      label: 'Enable Asset Lifecycle Tracking',
      type: 'boolean',
      required: false,
      description: 'Track asset deployment, maintenance, and retirement phases',
      default: true,
    },
  },
  
  perform: async (context, { customerId, syncMode, enableAssetLifecycleTracking }) => {
    const logger = context.logger;
    const startTime = new Date().toISOString();
    const correlationId = context.instanceState.correlationId || `asset-sync-${Date.now()}`;
    
    logger.info('Starting Enhanced Asset Synchronization', {
      customerId,
      syncMode: syncMode || 'incremental',
      enableLifecycleTracking: enableAssetLifecycleTracking !== false,
      correlationId,
    });
    
    try {
      // Initialize services
      const httpClient = createHttpClient(context);
      const acronisService = new AcronisService(httpClient, context.configVars);
      const revioService = new RevioService(httpClient, context.configVars);

      // REQ-12: One-way sync of Acronis devices to Rev.io assets
      const endpointsResult = await acronisService.getEndpoints(customerId, 500, 0);
      
      logger.info(`Retrieved ${endpointsResult.endpoints.length} endpoints from Acronis`, {
        totalEndpoints: endpointsResult.totalCount,
        customerId,
        correlationId,
      });

      let syncResult: SyncResult = {
        success: true,
        recordsProcessed: endpointsResult.endpoints.length,
        recordsUpdated: 0,
        recordsCreated: 0,
        recordsFailed: 0,
        errors: [],
        startTime,
        endTime: '',
        duration: 0,
      };

      // Process each endpoint for enhanced asset management
      for (const endpoint of endpointsResult.endpoints) {
        try {
          // REQ-13: Map device types to appropriate Rev.io asset categories
          const mappedAsset = await mapEndpointToEnhancedAsset(
            endpoint,
            enableAssetLifecycleTracking !== false,
            logger,
            correlationId
          );

          // Check if asset already exists in Rev.io
          const existingAsset = await revioService.findAssetByHostname(
            endpoint.hostname,
            endpoint.customerId
          );

          if (existingAsset) {
            // Update existing asset with enhanced information
            const updatedAsset = await revioService.updateAsset(existingAsset.id, {
              ...mappedAsset,
              id: existingAsset.id,
            });
            
            syncResult.recordsUpdated++;
            
            logger.debug('Updated enhanced asset in Rev.io', {
              assetId: existingAsset.id,
              hostname: endpoint.hostname,
              type: mappedAsset.type,
              correlationId,
            });
          } else {
            // Create new enhanced asset
            const newAsset = await revioService.createAsset(mappedAsset);
            syncResult.recordsCreated++;
            
            logger.debug('Created new enhanced asset in Rev.io', {
              assetId: newAsset.id,
              hostname: endpoint.hostname,
              type: mappedAsset.type,
              correlationId,
            });
          }

          // REQ-15: Auto-update based on device changes
          if (enableAssetLifecycleTracking !== false) {
            await trackAssetLifecycle(
              endpoint,
              existingAsset,
              logger,
              correlationId
            );
          }

        } catch (error) {
          syncResult.recordsFailed++;
          syncResult.errors.push(`Endpoint ${endpoint.hostname}: ${error.message}`);
          
          logger.error('Failed to sync endpoint to enhanced asset', {
            hostname: endpoint.hostname,
            endpointId: endpoint.id,
            error: error.message,
            correlationId,
          });
        }
      }

      const endTime = new Date().toISOString();
      syncResult.endTime = endTime;
      syncResult.duration = Date.parse(endTime) - Date.parse(startTime);
      syncResult.slaCompliant = syncResult.duration <= 900000; // 15 minutes SLA for asset sync

      logger.info('Enhanced Asset Synchronization completed', {
        correlationId,
        result: syncResult,
        slaCompliant: syncResult.slaCompliant,
      });

      // Store sync results for monitoring and next incremental sync
      context.instanceState.lastAssetSync = {
        timestamp: endTime,
        result: syncResult,
        correlationId,
        mode: syncMode || 'incremental',
      };

      return {
        data: syncResult,
      };
      
    } catch (error) {
      const endTime = new Date().toISOString();
      const duration = Date.parse(endTime) - Date.parse(startTime);

      logger.error('Enhanced Asset Synchronization failed', {
        correlationId,
        error: error.message,
        duration,
      });

      const failureResult: SyncResult = {
        success: false,
        recordsProcessed: 0,
        recordsUpdated: 0,
        recordsCreated: 0,
        recordsFailed: 0,
        errors: [error.message],
        startTime,
        endTime,
        duration,
        slaCompliant: duration <= 900000,
      };

      context.instanceState.lastAssetSync = {
        timestamp: endTime,
        result: failureResult,
        correlationId,
        mode: syncMode || 'incremental',
      };

      return {
        data: failureResult,
        error: error.message,
      };
    }
  },
});

/**
 * REQ-13: Map device types to appropriate Rev.io asset categories
 * REQ-14: Add monitoring status tracking with new asset field
 */
async function mapEndpointToEnhancedAsset(
  endpoint: AcronisEndpoint,
  enableLifecycleTracking: boolean,
  logger: any,
  correlationId: string
): Promise<Omit<RevioAsset, 'id'>> {
  // REQ-13: Device type mapping
  const assetType = mapDeviceTypeToAssetCategory(endpoint.osType);
  
  // REQ-14: Enhanced asset data with Acronis monitoring flag
  const assetData: Omit<RevioAsset, 'id'> = {
    customerId: endpoint.customerId,
    name: endpoint.name,
    type: assetType,
    hostname: endpoint.hostname,
    ipAddress: endpoint.ipAddress,
    operatingSystem: endpoint.osVersion ? `${endpoint.osType} ${endpoint.osVersion}` : endpoint.osType,
    status: mapEndpointStatusToAssetStatus(endpoint.status),
    lastSeen: endpoint.lastSeen,
    notes: buildEnhancedAssetNotes(endpoint, enableLifecycleTracking),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  // REQ-14: Add custom field for Acronis monitoring (implementation depends on Rev.io API)
  // This might need to be added as metadata or custom fields
  (assetData as any).acronisMonitored = true;
  (assetData as any).acronisEndpointId = endpoint.id;
  (assetData as any).metadata = {
    acronisAgentVersion: endpoint.agentVersion,
    acronisVulnerabilityCount: endpoint.vulnerabilityCount,
    acronisPolicyId: endpoint.policyId,
    lastAcronisSync: new Date().toISOString(),
    lifecycleTracking: enableLifecycleTracking,
  };

  logger.debug('Mapped endpoint to enhanced asset', {
    endpointId: endpoint.id,
    hostname: endpoint.hostname,
    assetType,
    acronisMonitored: true,
    correlationId,
  });

  return assetData;
}

/**
 * REQ-13: Device type to asset category mapping
 */
function mapDeviceTypeToAssetCategory(osType: string): 'endpoint' | 'server' | 'network_device' | 'other' {
  switch (osType.toLowerCase()) {
    case 'windows':
    case 'macos':
    case 'linux':
      return 'endpoint';
    case 'server':
    case 'windows_server':
    case 'linux_server':
      return 'server';
    case 'network':
    case 'router':
    case 'switch':
      return 'network_device';
    default:
      return 'other';
  }
}

function mapEndpointStatusToAssetStatus(
  status: 'online' | 'offline' | 'maintenance' | 'unknown'
): 'active' | 'inactive' | 'maintenance' {
  switch (status) {
    case 'online':
      return 'active';
    case 'offline':
    case 'unknown':
      return 'inactive';
    case 'maintenance':
      return 'maintenance';
    default:
      return 'inactive';
  }
}

function buildEnhancedAssetNotes(endpoint: AcronisEndpoint, enableLifecycleTracking: boolean): string {
  const notes = [
    `Synchronized from Acronis RMM - Endpoint ID: ${endpoint.id}`,
    `Agent Version: ${endpoint.agentVersion || 'Unknown'}`,
  ];

  if (endpoint.vulnerabilityCount) {
    notes.push(`Vulnerability Count: ${endpoint.vulnerabilityCount}`);
  }

  if (endpoint.policyId) {
    notes.push(`Policy ID: ${endpoint.policyId}`);
  }

  if (enableLifecycleTracking) {
    notes.push(`Lifecycle Tracking: Enabled - Status: ${endpoint.status}`);
  }

  notes.push(`Last Synchronized: ${new Date().toISOString()}`);

  return notes.join('\n');
}

/**
 * REQ-15: Asset lifecycle tracking for deployment, maintenance, and retirement
 */
async function trackAssetLifecycle(
  endpoint: AcronisEndpoint,
  existingAsset: RevioAsset | null,
  logger: any,
  correlationId: string
): Promise<void> {
  try {
    const currentStatus = endpoint.status;
    const previousStatus = existingAsset?.metadata?.previousStatus;

    // Track lifecycle changes
    if (previousStatus && previousStatus !== currentStatus) {
      const lifecycleEvent = determineLifecycleEvent(previousStatus, currentStatus);
      
      if (lifecycleEvent) {
        logger.info('Asset lifecycle event detected', {
          hostname: endpoint.hostname,
          endpointId: endpoint.id,
          lifecycleEvent,
          previousStatus,
          currentStatus,
          correlationId,
        });

        // This could trigger additional workflows or notifications
        // Implementation depends on Rev.io API capabilities for asset lifecycle tracking
      }
    }
  } catch (error) {
    logger.warn('Failed to track asset lifecycle', {
      endpointId: endpoint.id,
      error: error.message,
      correlationId,
    });
  }
}

function determineLifecycleEvent(
  previousStatus: string,
  currentStatus: string
): string | null {
  const transitions: Record<string, Record<string, string>> = {
    'offline': {
      'online': 'deployment_completed',
      'maintenance': 'maintenance_started',
    },
    'online': {
      'offline': 'device_offline',
      'maintenance': 'maintenance_started',
    },
    'maintenance': {
      'online': 'maintenance_completed',
      'offline': 'maintenance_failed',
    },
  };

  return transitions[previousStatus]?.[currentStatus] || null;
}