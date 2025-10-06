import { flow, type FlowActionPerformInput } from '@prismatic-io/spectral';
import { AcronisService } from '../services/AcronisService';
import { RevioService } from '../services/RevioService';
import { createHttpClient } from '../utils';
import { AcronisProduct, RevioProduct, SyncResult } from '../types';

interface ProductSyncContext {
  customerId: string;
  tenantId: string;
  dryRun?: boolean;
  manualTrigger?: boolean;
}

const productCatalogSyncFlow = flow({
  name: 'productCatalogSync',
  description: 'Synchronize Acronis product catalog to Rev.io with client-specific availability control (REQ-1 to REQ-6)',
  displayName: 'Product Catalog Synchronization',
  category: 'Sync Operations',

  perform: async (
    context: FlowActionPerformInput,
    params: ProductSyncContext
  ) => {
    const logger = context.logger;
    const startTime = new Date().toISOString();
    const correlationId = context.instanceState.correlationId || `prod-sync-${Date.now()}`;

    logger.info('Starting Product Catalog Synchronization', {
      customerId: params.customerId,
      tenantId: params.tenantId,
      correlationId,
      dryRun: params.dryRun,
    });

    try {
      // Initialize services
      const httpClient = createHttpClient(context);
      const acronisService = new AcronisService(httpClient, context.configVars);
      const revioService = new RevioService(httpClient, context.configVars);

      // REQ-1: One-way sync of Acronis product catalog to Rev.io
      const acronisProducts = await acronisService.getProducts(params.tenantId);
      logger.info(`Retrieved ${acronisProducts.products.length} products from Acronis`, {
        correlationId,
        totalProducts: acronisProducts.totalCount,
      });

      // REQ-3: Control product availability based on client enabled/disabled state
      const enabledProducts = await acronisService.getEnabledProducts(params.tenantId);
      const enabledProductIds = new Set(enabledProducts.map(p => p.id));

      logger.info(`Found ${enabledProducts.length} enabled products for tenant`, {
        correlationId,
        tenantId: params.tenantId,
        enabledProductIds: Array.from(enabledProductIds),
      });

      // REQ-2: Map Acronis product hierarchy with 1:1 mapping
      const mappedProducts = await Promise.all(
        acronisProducts.products.map(async (product) => {
          try {
            const pricingPlans = await acronisService.getProductPricingPlans(product.id, params.tenantId);
            return mapAcronisToRevioProduct(product, pricingPlans, enabledProductIds.has(product.id));
          } catch (error) {
            logger.warn('Failed to get pricing plans for product', {
              productId: product.id,
              error: error.message,
              correlationId,
            });
            return mapAcronisToRevioProduct(product, [], enabledProductIds.has(product.id));
          }
        })
      );

      let syncResult: SyncResult = {
        success: true,
        recordsProcessed: mappedProducts.length,
        recordsUpdated: 0,
        recordsCreated: 0,
        recordsFailed: 0,
        errors: [],
        startTime,
        endTime: '',
        duration: 0,
      };

      if (!params.dryRun) {
        // Sync products to Rev.io
        for (const mappedProduct of mappedProducts) {
          try {
            // Check if product already exists in Rev.io
            const existingProduct = await revioService.getProductByExternalId(mappedProduct.externalId!);

            if (existingProduct) {
              // Update existing product
              await revioService.updateProduct(existingProduct.id, {
                ...mappedProduct,
                id: existingProduct.id,
              });
              syncResult.recordsUpdated++;
              
              logger.info('Updated product in Rev.io', {
                productId: existingProduct.id,
                externalId: mappedProduct.externalId,
                name: mappedProduct.name,
                correlationId,
              });
            } else {
              // Create new product
              const newProduct = await revioService.createProduct(mappedProduct);
              syncResult.recordsCreated++;
              
              logger.info('Created new product in Rev.io', {
                productId: newProduct.id,
                externalId: mappedProduct.externalId,
                name: mappedProduct.name,
                correlationId,
              });
            }
          } catch (error) {
            syncResult.recordsFailed++;
            syncResult.errors.push(`Product ${mappedProduct.name}: ${error.message}`);
            
            logger.error('Failed to sync product', {
              productName: mappedProduct.name,
              externalId: mappedProduct.externalId,
              error: error.message,
              correlationId,
            });
          }
        }
      } else {
        logger.info('Dry run - no products were actually synced', {
          correlationId,
          productsToProcess: mappedProducts.length,
        });
      }

      const endTime = new Date().toISOString();
      syncResult.endTime = endTime;
      syncResult.duration = Date.parse(endTime) - Date.parse(startTime);
      syncResult.slaCompliant = syncResult.duration <= 300000; // 5 minutes SLA

      logger.info('Product Catalog Synchronization completed', {
        correlationId,
        result: syncResult,
        slaCompliant: syncResult.slaCompliant,
      });

      // Store sync results for monitoring
      context.instanceState.lastProductSync = {
        timestamp: endTime,
        result: syncResult,
        correlationId,
      };

      return {
        data: syncResult,
      };

    } catch (error) {
      const endTime = new Date().toISOString();
      const duration = Date.parse(endTime) - Date.parse(startTime);

      logger.error('Product Catalog Synchronization failed', {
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
        slaCompliant: duration <= 300000,
      };

      context.instanceState.lastProductSync = {
        timestamp: endTime,
        result: failureResult,
        correlationId,
      };

      return {
        data: failureResult,
        error: error.message,
      };
    }
  },
});

/**
 * REQ-4: Handle different billing units mapping to Rev.io quantity field
 */
function mapAcronisToRevioProduct(
  acronisProduct: AcronisProduct,
  pricingPlans: any[],
  isEnabled: boolean
): RevioProduct {
  const bestPlan = pricingPlans.find(p => p.enabled) || pricingPlans[0];

  return {
    id: '', // Will be set by Rev.io
    name: acronisProduct.displayName || acronisProduct.name,
    category: mapProductCategory(acronisProduct.category),
    description: acronisProduct.description || `${acronisProduct.name} - ${acronisProduct.category}`,
    quantityUnit: mapBillingUnitToQuantityUnit(acronisProduct.billingUnit),
    uomField: getBillingUnitUOM(acronisProduct.billingUnit),
    active: isEnabled && acronisProduct.enabled,
    pricing: bestPlan ? {
      unitPrice: bestPlan.pricing?.unitPrice || acronisProduct.pricing.unitPrice,
      currency: bestPlan.currency || acronisProduct.pricing.currency,
      billingCycle: mapBillingCycle(bestPlan.billingCycle),
    } : {
      unitPrice: acronisProduct.pricing.unitPrice,
      currency: acronisProduct.pricing.currency,
      billingCycle: 'monthly',
    },
    externalId: acronisProduct.id,
    vendor: 'Acronis',
    metadata: {
      acronisCategory: acronisProduct.category,
      acronisCapabilities: acronisProduct.capabilities,
      acronisVersion: acronisProduct.version,
      tenantPermissions: acronisProduct.tenantPermissions,
      lastSyncTimestamp: new Date().toISOString(),
    },
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

function mapProductCategory(acronisCategory: string): string {
  switch (acronisCategory) {
    case 'cyber_protection':
      return 'Security';
    case 'file_sync_share':
      return 'File Sync & Share';
    case 'backup':
      return 'Backup & Recovery';
    default:
      return 'IT Services';
  }
}

function mapBillingUnitToQuantityUnit(billingUnit: string): string {
  switch (billingUnit) {
    case 'endpoints':
      return 'devices';
    case 'gigabytes':
      return 'GB';
    case 'users':
      return 'seats';
    case 'usage':
      return 'usage';
    default:
      return 'units';
  }
}

function getBillingUnitUOM(billingUnit: string): string {
  switch (billingUnit) {
    case 'endpoints':
      return 'endpoints';
    case 'gigabytes':
      return 'storage_gb';
    case 'users':
      return 'user_seats';
    case 'usage':
      return 'usage_hours';
    default:
      return 'units';
  }
}

function mapBillingCycle(cycle: string): 'monthly' | 'quarterly' | 'annually' {
  switch (cycle?.toLowerCase()) {
    case 'quarterly':
      return 'quarterly';
    case 'annually':
    case 'yearly':
      return 'annually';
    default:
      return 'monthly';
  }
}

export default productCatalogSyncFlow;