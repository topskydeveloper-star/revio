import { flow, type FlowActionPerformInput } from '@prismatic-io/spectral';
import { AcronisService } from '../services/AcronisService';
import { RevioService } from '../services/RevioService';
import { PAX8MappingService } from '../services/PAX8MappingService';
import { createHttpClient } from '../utils';
import { AcronisProduct, RevioProduct, SyncResult } from '../types';

interface PAX8IntegrationContext {
  customerId?: string;
  operation: 'product_mapping' | 'pricing_sync' | 'conflict_resolution';
  enablePricingSync: boolean;
  markupPercentage?: number;
}

const pax8IntegrationFlow = flow({
  name: 'pax8Integration',
  description: 'PAX8 mapping tool integration for product cross-referencing and pricing synchronization (REQ-23 to REQ-25)',
  displayName: 'PAX8 Mapping Integration',
  category: 'Data Mapping',

  perform: async (
    context: FlowActionPerformInput,
    params: PAX8IntegrationContext
  ) => {
    const logger = context.logger;
    const startTime = new Date().toISOString();
    const correlationId = context.instanceState.correlationId || `pax8-integration-${Date.now()}`;

    logger.info('Starting PAX8 Integration Flow', {
      operation: params.operation,
      customerId: params.customerId,
      enablePricingSync: params.enablePricingSync,
      correlationId,
    });

    try {
      // Initialize services
      const httpClient = createHttpClient(context);
      const acronisService = new AcronisService(httpClient, context.configVars);
      const revioService = new RevioService(httpClient, context.configVars);
      
      // Initialize PAX8 Mapping Service
      const pax8Service = new PAX8MappingService(httpClient, {
        baseUrl: context.configVars.pax8BaseUrl || 'https://api.pax8.com/v1',
        apiKey: context.configVars.pax8ApiKey,
      });

      let result: SyncResult;

      switch (params.operation) {
        case 'product_mapping':
          result = await performProductMapping(
            acronisService,
            revioService,
            pax8Service,
            params,
            logger,
            correlationId
          );
          break;

        case 'pricing_sync':
          result = await performPricingSync(
            acronisService,
            revioService,
            pax8Service,
            params,
            logger,
            correlationId
          );
          break;

        case 'conflict_resolution':
          result = await performConflictResolution(
            acronisService,
            revioService,
            pax8Service,
            params,
            logger,
            correlationId
          );
          break;

        default:
          throw new Error(`Unknown operation: ${params.operation}`);
      }

      const endTime = new Date().toISOString();
      result.endTime = endTime;
      result.duration = Date.parse(endTime) - Date.parse(startTime);

      logger.info('PAX8 Integration Flow completed', {
        operation: params.operation,
        result,
        correlationId,
      });

      // Store integration results
      context.instanceState.lastPAX8Integration = {
        timestamp: endTime,
        operation: params.operation,
        result,
        correlationId,
      };

      return {
        data: result,
      };

    } catch (error) {
      const endTime = new Date().toISOString();
      const duration = Date.parse(endTime) - Date.parse(startTime);

      logger.error('PAX8 Integration Flow failed', {
        operation: params.operation,
        error: error.message,
        duration,
        correlationId,
      });

      const failureResult: SyncResult = {
        success: false,
        recordsProcessed: 0,
        recordsUpdated: 0,
        recordsCreated: 0,
        recordsFailed: 1,
        errors: [error.message],
        startTime,
        endTime,
        duration,
      };

      return {
        data: failureResult,
        error: error.message,
      };
    }
  },
});

/**
 * REQ-23 & REQ-24: Product mapping and cross-referencing
 */
async function performProductMapping(
  acronisService: AcronisService,
  revioService: RevioService,
  pax8Service: PAX8MappingService,
  params: PAX8IntegrationContext,
  logger: any,
  correlationId: string
): Promise<SyncResult> {
  const startTime = new Date().toISOString();

  // Get Acronis products
  const acronisProducts = await acronisService.getProducts(params.customerId);
  
  logger.info(`Retrieved ${acronisProducts.products.length} Acronis products for mapping`, {
    customerId: params.customerId,
    correlationId,
  });

  // Cross-reference with PAX8
  const crossReferences = await pax8Service.crossReferenceProducts(acronisProducts.products);
  
  let recordsProcessed = 0;
  let recordsUpdated = 0;
  let recordsCreated = 0;
  let recordsFailed = 0;
  const errors: string[] = [];

  // Process each cross-reference
  for (const crossRef of crossReferences) {
    try {
      recordsProcessed++;

      // Map to Rev.io product using PAX8 data
      const mappingResult = await pax8Service.mapAcronisToRevioProduct(
        crossRef.acronisProduct,
        crossRef.pax8Product
      );

      if (!mappingResult.success) {
        recordsFailed++;
        errors.push(`Product ${crossRef.acronisProduct.name}: ${mappingResult.conflicts?.join(', ')}`);
        continue;
      }

      // Check if product exists in Rev.io
      const existingProduct = await revioService.getProductByExternalId(crossRef.acronisProduct.id);

      if (existingProduct) {
        // Update with PAX8-enhanced data
        await revioService.updateProduct(existingProduct.id, {
          ...mappingResult.mappedData!,
          id: existingProduct.id,
        });
        recordsUpdated++;

        logger.info('Updated Rev.io product with PAX8 mapping', {
          productId: existingProduct.id,
          acronisProductId: crossRef.acronisProduct.id,
          pax8ProductId: crossRef.pax8Product?.id,
          matchScore: crossRef.matchScore,
          correlationId,
        });
      } else {
        // Create new product with PAX8 mapping
        await revioService.createProduct(mappingResult.mappedData!);
        recordsCreated++;

        logger.info('Created Rev.io product with PAX8 mapping', {
          acronisProductId: crossRef.acronisProduct.id,
          pax8ProductId: crossRef.pax8Product?.id,
          matchScore: crossRef.matchScore,
          correlationId,
        });
      }

      // Log mapping quality metrics
      if (crossRef.pax8Product) {
        logger.debug('PAX8 product match found', {
          acronisProduct: crossRef.acronisProduct.name,
          pax8Product: crossRef.pax8Product.name,
          matchScore: crossRef.matchScore,
          correlationId,
        });
      } else {
        logger.warn('No PAX8 product match found', {
          acronisProduct: crossRef.acronisProduct.name,
          correlationId,
        });
      }

    } catch (error) {
      recordsFailed++;
      errors.push(`Product ${crossRef.acronisProduct.name}: ${error.message}`);
      
      logger.error('Failed to process product mapping', {
        acronisProductId: crossRef.acronisProduct.id,
        error: error.message,
        correlationId,
      });
    }
  }

  return {
    success: recordsFailed < recordsProcessed,
    recordsProcessed,
    recordsUpdated,
    recordsCreated,
    recordsFailed,
    errors,
    startTime,
    endTime: '',
    duration: 0,
  };
}

/**
 * REQ-25: Automated pricing synchronization
 */
async function performPricingSync(
  acronisService: AcronisService,
  revioService: RevioService,
  pax8Service: PAX8MappingService,
  params: PAX8IntegrationContext,
  logger: any,
  correlationId: string
): Promise<SyncResult> {
  const startTime = new Date().toISOString();

  // Get Rev.io products that need pricing updates
  const revioProducts = await revioService.getProductsByVendor('Acronis', 500);
  
  logger.info(`Found ${revioProducts.length} Acronis products in Rev.io for pricing sync`, {
    correlationId,
  });

  let recordsProcessed = 0;
  let recordsUpdated = 0;
  let recordsFailed = 0;
  const errors: string[] = [];

  for (const revioProduct of revioProducts) {
    try {
      recordsProcessed++;

      if (!revioProduct.externalId) {
        logger.warn('Rev.io product missing external ID, skipping pricing sync', {
          productId: revioProduct.id,
          correlationId,
        });
        continue;
      }

      // Get corresponding Acronis product
      const acronisProduct = await acronisService.getProduct(revioProduct.externalId);
      
      // Find PAX8 match for pricing comparison
      const pax8Product = await pax8Service.findPAX8ProductMatch(acronisProduct);
      
      // Calculate synchronized pricing
      const pricingInfo = await pax8Service.synchronizePricing(acronisProduct, pax8Product);
      
      // Apply custom markup if specified
      if (params.markupPercentage) {
        const customMarkup = pricingInfo.recommendedPrice * (params.markupPercentage / 100);
        pricingInfo.recommendedPrice += customMarkup;
      }

      // Update Rev.io product pricing
      const currentPrice = revioProduct.pricing?.unitPrice || 0;
      const newPrice = pricingInfo.recommendedPrice;

      if (Math.abs(newPrice - currentPrice) > 0.01) { // Price changed significantly
        await revioService.updateProduct(revioProduct.id, {
          pricing: {
            unitPrice: newPrice,
            currency: pricingInfo.currency,
            billingCycle: revioProduct.pricing?.billingCycle || 'monthly',
          },
          metadata: {
            ...revioProduct.metadata,
            lastPricingSync: new Date().toISOString(),
            pricingSource: pricingInfo.pricingSource,
            appliedMarkup: pricingInfo.markup,
          },
        });

        recordsUpdated++;

        logger.info('Updated product pricing', {
          productId: revioProduct.id,
          oldPrice: currentPrice,
          newPrice: newPrice,
          currency: pricingInfo.currency,
          pricingSource: pricingInfo.pricingSource,
          correlationId,
        });
      }

    } catch (error) {
      recordsFailed++;
      errors.push(`Product ${revioProduct.name}: ${error.message}`);
      
      logger.error('Failed to sync product pricing', {
        productId: revioProduct.id,
        error: error.message,
        correlationId,
      });
    }
  }

  return {
    success: recordsFailed < recordsProcessed,
    recordsProcessed,
    recordsUpdated,
    recordsCreated: 0,
    recordsFailed,
    errors,
    startTime,
    endTime: '',
    duration: 0,
  };
}

/**
 * Conflict resolution using PAX8 mapping rules
 */
async function performConflictResolution(
  acronisService: AcronisService,
  revioService: RevioService,
  pax8Service: PAX8MappingService,
  params: PAX8IntegrationContext,
  logger: any,
  correlationId: string
): Promise<SyncResult> {
  const startTime = new Date().toISOString();

  logger.info('Performing conflict resolution using PAX8 mapping rules', {
    customerId: params.customerId,
    correlationId,
  });

  // This would typically resolve conflicts between Acronis and Rev.io customer data
  // Implementation would depend on specific conflict scenarios identified

  return {
    success: true,
    recordsProcessed: 0,
    recordsUpdated: 0,
    recordsCreated: 0,
    recordsFailed: 0,
    errors: [],
    startTime,
    endTime: '',
    duration: 0,
  };
}

export default pax8IntegrationFlow;