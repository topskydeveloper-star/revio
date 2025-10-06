import { HttpClient } from '@prismatic-io/spectral';
import { AcronisProduct, RevioProduct, AcronisCustomer, RevioCustomer } from '../types';

interface PAX8Product {
  id: string;
  name: string;
  category: string;
  vendor: string;
  pricing: {
    msrp: number;
    currency: string;
    billingCycle: string;
  };
  metadata: Record<string, any>;
}

interface MappingRule {
  source: 'acronis' | 'pax8';
  target: 'revio';
  fieldMappings: Record<string, string | ((value: any) => any)>;
  conflictResolution: 'source_wins' | 'target_wins' | 'newest_wins' | 'merge';
}

interface MappingResult<T> {
  success: boolean;
  mappedData?: T;
  conflicts?: string[];
  warnings?: string[];
  metadata?: {
    mappingRuleUsed: string;
    transformationApplied: boolean;
    conflictsResolved: boolean;
  };
}

/**
 * PAX8 Mapping Service for cross-referencing Acronis services with PAX8 product catalog
 * Implements REQ-23 to REQ-25
 */
export class PAX8MappingService {
  private baseUrl: string;
  private apiKey: string;
  private readonly retryConfig = {
    maxRetries: 3,
    backoffMs: 1000,
    backoffMultiplier: 2,
  };

  constructor(
    private httpClient: HttpClient,
    config: {
      baseUrl: string;
      apiKey: string;
    }
  ) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.apiKey = config.apiKey;
  }

  private async makeRequest(
    method: 'get' | 'post' | 'put' | 'delete',
    endpoint: string,
    data?: any
  ): Promise<any> {
    const config = {
      url: `${this.baseUrl}${endpoint}`,
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      ...(data && { data }),
    };

    return await this.httpClient[method](config);
  }

  /**
   * REQ-23: Integration with existing PAX8 product mapping tool
   */
  async findPAX8ProductMatch(acronisProduct: AcronisProduct): Promise<PAX8Product | null> {
    try {
      // Search PAX8 catalog for matching products
      const searchParams = new URLSearchParams({
        vendor: 'Acronis',
        name: acronisProduct.name,
        category: acronisProduct.category,
      });

      const response = await this.makeRequest('get', `/products/search?${searchParams.toString()}`);
      const products = response.data.products || [];

      // Find best match using fuzzy matching and category alignment
      const bestMatch = this.findBestProductMatch(acronisProduct, products);
      return bestMatch;
    } catch (error) {
      console.warn('Failed to find PAX8 product match', {
        acronisProductId: acronisProduct.id,
        error: error.message,
      });
      return null;
    }
  }

  /**
   * REQ-24: Cross-reference Acronis services with PAX8 product catalog
   */
  async crossReferenceProducts(
    acronisProducts: AcronisProduct[]
  ): Promise<Array<{
    acronisProduct: AcronisProduct;
    pax8Product: PAX8Product | null;
    matchScore: number;
    recommendedMapping: Partial<RevioProduct>;
  }>> {
    const crossReferences = [];

    for (const acronisProduct of acronisProducts) {
      const pax8Product = await this.findPAX8ProductMatch(acronisProduct);
      const matchScore = pax8Product ? this.calculateMatchScore(acronisProduct, pax8Product) : 0;
      
      const recommendedMapping = await this.generateRecommendedMapping(
        acronisProduct,
        pax8Product
      );

      crossReferences.push({
        acronisProduct,
        pax8Product,
        matchScore,
        recommendedMapping,
      });
    }

    return crossReferences;
  }

  /**
   * REQ-25: Automated pricing synchronization between Acronis, PAX8, and Rev.io
   */
  async synchronizePricing(
    acronisProduct: AcronisProduct,
    pax8Product: PAX8Product | null
  ): Promise<{
    recommendedPrice: number;
    currency: string;
    pricingSource: 'acronis' | 'pax8' | 'hybrid';
    markup?: number;
    discountApplied?: number;
  }> {
    // Determine best pricing based on available data
    let recommendedPrice = acronisProduct.pricing.unitPrice;
    let pricingSource: 'acronis' | 'pax8' | 'hybrid' = 'acronis';
    let markup = 0;

    if (pax8Product) {
      // Use PAX8 pricing if available and potentially more competitive
      const pax8Price = pax8Product.pricing.msrp;
      const acronisPrice = acronisProduct.pricing.unitPrice;

      if (pax8Price > 0 && (acronisPrice === 0 || this.shouldUsePAX8Pricing(pax8Price, acronisPrice))) {
        recommendedPrice = pax8Price;
        pricingSource = 'pax8';
      } else if (acronisPrice > 0 && pax8Price > 0) {
        // Hybrid approach - use average or apply business rules
        recommendedPrice = this.calculateHybridPricing(acronisPrice, pax8Price);
        pricingSource = 'hybrid';
      }
    }

    // Apply standard MSP markup (configurable)
    const standardMarkup = 0.20; // 20% markup
    markup = recommendedPrice * standardMarkup;
    recommendedPrice += markup;

    return {
      recommendedPrice,
      currency: pax8Product?.pricing.currency || acronisProduct.pricing.currency,
      pricingSource,
      markup,
    };
  }

  /**
   * Map Acronis product to Rev.io using PAX8 mapping rules
   */
  async mapAcronisToRevioProduct(
    acronisProduct: AcronisProduct,
    pax8Product: PAX8Product | null
  ): Promise<MappingResult<RevioProduct>> {
    try {
      const pricingInfo = await this.synchronizePricing(acronisProduct, pax8Product);

      const mappedProduct: RevioProduct = {
        id: '', // Will be set by Rev.io
        name: this.generateRevioProductName(acronisProduct, pax8Product),
        category: this.mapToRevioCategory(acronisProduct.category, pax8Product?.category),
        description: this.generateProductDescription(acronisProduct, pax8Product),
        quantityUnit: this.mapBillingUnit(acronisProduct.billingUnit),
        uomField: this.getUOMField(acronisProduct.billingUnit),
        active: acronisProduct.enabled,
        pricing: {
          unitPrice: pricingInfo.recommendedPrice,
          currency: pricingInfo.currency,
          billingCycle: 'monthly',
        },
        externalId: acronisProduct.id,
        vendor: 'Acronis',
        metadata: {
          acronisProductId: acronisProduct.id,
          pax8ProductId: pax8Product?.id,
          pricingSource: pricingInfo.pricingSource,
          markup: pricingInfo.markup,
          mappingTimestamp: new Date().toISOString(),
          capabilities: acronisProduct.capabilities,
          tenantPermissions: acronisProduct.tenantPermissions,
        },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      return {
        success: true,
        mappedData: mappedProduct,
        conflicts: [],
        warnings: pax8Product ? [] : ['No PAX8 product match found - using Acronis data only'],
        metadata: {
          mappingRuleUsed: 'acronis-pax8-hybrid',
          transformationApplied: true,
          conflictsResolved: true,
        },
      };
    } catch (error) {
      return {
        success: false,
        conflicts: [`Mapping failed: ${error.message}`],
        warnings: [],
        metadata: {
          mappingRuleUsed: 'error',
          transformationApplied: false,
          conflictsResolved: false,
        },
      };
    }
  }

  /**
   * Resolve customer data conflicts using PAX8 mapping rules
   */
  async resolveCustomerConflicts(
    acronisCustomer: AcronisCustomer,
    revioCustomer: RevioCustomer
  ): Promise<MappingResult<RevioCustomer>> {
    const conflicts: string[] = [];
    const resolvedCustomer = { ...revioCustomer };

    // Compare and resolve field conflicts
    if (acronisCustomer.name !== revioCustomer.name) {
      conflicts.push(`Name mismatch: Acronis="${acronisCustomer.name}", Rev.io="${revioCustomer.name}"`);
      // Use Rev.io name as primary (business rule)
      resolvedCustomer.name = revioCustomer.name;
    }

    if (acronisCustomer.email && revioCustomer.email && acronisCustomer.email !== revioCustomer.email) {
      conflicts.push(`Email mismatch: Acronis="${acronisCustomer.email}", Rev.io="${revioCustomer.email}"`);
      // Use most recently updated email
      resolvedCustomer.email = this.isNewer(acronisCustomer.updated_at, revioCustomer.updated_at) 
        ? acronisCustomer.email 
        : revioCustomer.email;
    }

    return {
      success: true,
      mappedData: resolvedCustomer,
      conflicts,
      warnings: [],
      metadata: {
        mappingRuleUsed: 'customer-conflict-resolution',
        transformationApplied: conflicts.length > 0,
        conflictsResolved: true,
      },
    };
  }

  // Private helper methods
  private findBestProductMatch(
    acronisProduct: AcronisProduct,
    pax8Products: PAX8Product[]
  ): PAX8Product | null {
    if (pax8Products.length === 0) return null;

    // Simple matching algorithm - can be enhanced with fuzzy matching
    const matches = pax8Products
      .map(p8Product => ({
        product: p8Product,
        score: this.calculateMatchScore(acronisProduct, p8Product),
      }))
      .sort((a, b) => b.score - a.score);

    return matches[0]?.score > 0.5 ? matches[0].product : null;
  }

  private calculateMatchScore(acronisProduct: AcronisProduct, pax8Product: PAX8Product): number {
    let score = 0;

    // Name similarity
    if (acronisProduct.name.toLowerCase().includes(pax8Product.name.toLowerCase()) ||
        pax8Product.name.toLowerCase().includes(acronisProduct.name.toLowerCase())) {
      score += 0.4;
    }

    // Category match
    if (this.categoriesMatch(acronisProduct.category, pax8Product.category)) {
      score += 0.3;
    }

    // Vendor match
    if (pax8Product.vendor.toLowerCase() === 'acronis') {
      score += 0.3;
    }

    return Math.min(score, 1.0);
  }

  private categoriesMatch(acronisCategory: string, pax8Category: string): boolean {
    const categoryMap = {
      'cyber_protection': ['security', 'endpoint_protection', 'antivirus'],
      'file_sync_share': ['file_sync', 'storage', 'collaboration'],
      'backup': ['backup', 'disaster_recovery', 'data_protection'],
    };

    const matchingCategories = categoryMap[acronisCategory] || [];
    return matchingCategories.some(cat => 
      pax8Category.toLowerCase().includes(cat.toLowerCase())
    );
  }

  private shouldUsePAX8Pricing(pax8Price: number, acronisPrice: number): boolean {
    // Business logic for pricing preference
    const priceDifference = Math.abs(pax8Price - acronisPrice) / acronisPrice;
    return priceDifference < 0.20; // Use PAX8 if within 20% of Acronis price
  }

  private calculateHybridPricing(acronisPrice: number, pax8Price: number): number {
    // Use lower price as base for competitive advantage
    return Math.min(acronisPrice, pax8Price);
  }

  private async generateRecommendedMapping(
    acronisProduct: AcronisProduct,
    pax8Product: PAX8Product | null
  ): Promise<Partial<RevioProduct>> {
    const pricingInfo = await this.synchronizePricing(acronisProduct, pax8Product);

    return {
      name: this.generateRevioProductName(acronisProduct, pax8Product),
      category: this.mapToRevioCategory(acronisProduct.category, pax8Product?.category),
      pricing: {
        unitPrice: pricingInfo.recommendedPrice,
        currency: pricingInfo.currency,
        billingCycle: 'monthly',
      },
      vendor: 'Acronis',
    };
  }

  private generateRevioProductName(acronisProduct: AcronisProduct, pax8Product: PAX8Product | null): string {
    return pax8Product?.name || acronisProduct.displayName || acronisProduct.name;
  }

  private mapToRevioCategory(acronisCategory: string, pax8Category?: string): string {
    if (pax8Category) {
      // Prefer PAX8 category if available
      return this.normalizeCategoryName(pax8Category);
    }

    switch (acronisCategory) {
      case 'cyber_protection':
        return 'Security Services';
      case 'file_sync_share':
        return 'Collaboration & Storage';
      case 'backup':
        return 'Backup & Recovery';
      default:
        return 'IT Services';
    }
  }

  private normalizeCategoryName(category: string): string {
    return category
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
  }

  private generateProductDescription(acronisProduct: AcronisProduct, pax8Product: PAX8Product | null): string {
    const baseDescription = acronisProduct.description || `${acronisProduct.name} - ${acronisProduct.category}`;
    
    if (pax8Product) {
      return `${baseDescription} (Available through PAX8 - Product ID: ${pax8Product.id})`;
    }

    return baseDescription;
  }

  private mapBillingUnit(billingUnit: string): string {
    const unitMap = {
      'endpoints': 'devices',
      'gigabytes': 'GB',
      'users': 'seats',
      'usage': 'usage',
    };

    return unitMap[billingUnit] || 'units';
  }

  private getUOMField(billingUnit: string): string {
    const uomMap = {
      'endpoints': 'endpoints',
      'gigabytes': 'storage_gb',
      'users': 'user_seats',
      'usage': 'usage_hours',
    };

    return uomMap[billingUnit] || 'units';
  }

  private isNewer(dateA: string, dateB: string): boolean {
    return new Date(dateA) > new Date(dateB);
  }
}