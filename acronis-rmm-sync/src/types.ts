export interface AcronisCustomer {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    country?: string;
  };
  parent_id?: string;
  tenantId: string;
  kind: string;
  version: number;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface AcronisEndpoint {
  id: string;
  name: string;
  customerId: string;
  hostname: string;
  ipAddress?: string;
  macAddress?: string;
  osType: 'windows' | 'linux' | 'macos' | 'other';
  osVersion?: string;
  status: 'online' | 'offline' | 'maintenance' | 'unknown';
  lastSeen: string;
  agentVersion?: string;
  vulnerabilityCount?: number;
  policyId?: string;
  created_at: string;
  updated_at: string;
}

export interface AcronisUser {
  id: string;
  email: string;
  name: string;
  enabled: boolean;
  tenantId: string;
  roles: Array<{
    id: string;
    name: string;
    permissions: string[];
  }>;
  language?: string;
  timezone?: string;
  created_at: string;
  updated_at: string;
}

export interface AcronisProduct {
  id: string;
  name: string;
  displayName: string;
  category: 'cyber_protection' | 'file_sync_share' | 'backup' | 'other';
  description?: string;
  billingUnit: 'endpoints' | 'gigabytes' | 'users' | 'usage';
  enabled: boolean;
  version?: string;
  capabilities: string[];
  pricing: {
    model: string;
    currency: string;
    unit: 'endpoints' | 'gigabytes' | 'users' | 'usage';
    unitPrice: number;
  };
  tenantPermissions: string[];
  metadata: {
    vendor: string;
    productType: string;
    category: string;
    tags: string[];
  };
}

export interface AcronisPricingPlan {
  id: string;
  name: string;
  productId: string;
  billingType: 'prepaid' | 'postpaid' | 'recurring';
  currency: string;
  pricing: {
    setup: number;
    monthly: number;
    unitPrice: number;
    minimumUnits: number;
    includedUnits: number;
  };
  billingCycle: 'monthly' | 'quarterly' | 'annually';
  enabled: boolean;
}

export interface AcronisAlert {
  id: string;
  endpointId: string;
  customerId: string;
  type: 'security_threat' | 'device_offline' | 'backup_failed' | 'patch_failed' | 'disk_full' | 'other';
  severity: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  description: string;
  details?: Record<string, any>;
  status: 'new' | 'acknowledged' | 'resolved' | 'closed';
  created_at: string;
  updated_at: string;
  resolved_at?: string;
}

export interface RevioCustomer {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  parentCustomerId?: string;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
}

export interface RevioAsset {
  id: string;
  customerId: string;
  name: string;
  type: 'endpoint' | 'server' | 'network_device' | 'other';
  hostname?: string;
  ipAddress?: string;
  operatingSystem?: string;
  status: 'active' | 'inactive' | 'maintenance';
  lastSeen?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface RevioTicket {
  id: string;
  customerId: string;
  assetId?: string;
  title: string;
  description: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  category: string;
  status: 'new' | 'open' | 'pending' | 'resolved' | 'closed' | 'auto-closed';
  assignedTo?: string;
  sourceSystem?: string;
  sourceId?: string;
  externalLinks?: Array<{
    type: 'acronis_alert' | 'acronis_workload';
    url: string;
  }>;
  created_at: string;
  updated_at: string;
  resolved_at?: string;
}

export interface RevioProduct {
  id: string;
  name: string;
  category: string;
  description?: string;
  quantityUnit: string;
  uomField?: string;
  active: boolean;
  pricing?: {
    unitPrice: number;
    currency: string;
    billingCycle: 'monthly' | 'quarterly' | 'annually';
  };
  externalId?: string;
  vendor?: string;
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface CustomerSyncMapping {
  psaCustomerId: string;
  rmmCustomerId: string;
  clientInstanceId: string;
  lastSyncTimestamp: string;
  syncStatus: 'pending' | 'in_progress' | 'completed' | 'failed';
  conflictResolution?: 'psa_wins' | 'rmm_wins' | 'newest_wins';
}

export interface EndpointMapping {
  psaAssetId: string;
  rmmEndpointId: string;
  customerMappingId: string;
  lastSyncTimestamp: string;
  syncStatus: 'pending' | 'in_progress' | 'completed' | 'failed';
}

export interface AlertProcessingRule {
  id: string;
  customerMappingId: string;
  eventType: string;
  severityLevel: 'critical' | 'high' | 'medium' | 'low';
  ticketPriority: 'critical' | 'high' | 'medium' | 'low';
  ticketCategory: string;
  autoCreateTicket: boolean;
  consolidationWindowMinutes: number;
  enabled: boolean;
}

export interface SyncConfiguration {
  customerId: string;
  acronisInstanceUrl: string;
  credentials: {
    clientId: string;
    clientSecret: string;
    tenantId: string;
  };
  syncSettings: {
    customerSync: {
      enabled: boolean;
      direction: 'bidirectional' | 'psa_to_rmm' | 'rmm_to_psa';
      scheduleMinutes: number;
    };
    endpointSync: {
      enabled: boolean;
      direction: 'unidirectional' | 'bidirectional';
      scheduleMinutes: number;
    };
  };
  alertRules: AlertProcessingRule[];
  webhookSecret?: string;
}

export interface SyncResult {
  success: boolean;
  recordsProcessed: number;
  recordsUpdated: number;
  recordsCreated: number;
  recordsFailed: number;
  errors: string[];
  startTime: string;
  endTime: string;
  duration: number;
  slaCompliant?: boolean;
}