import customerSyncFlow from './customerSyncFlow';
import endpointSyncFlow from './endpointSyncFlow';
import alertWebhookFlow from './alertWebhookFlow';
import connectionTestFlow from './connectionTestFlow';
import healthCheckFlow from './healthCheckFlow';
import userManagementFlow from './userManagementFlow';
import productCatalogSyncFlow from './productCatalogSyncFlow';
import customerCreationWizardFlow from './customerCreationWizardFlow';
import pax8IntegrationFlow from './pax8IntegrationFlow';

export default [
  customerSyncFlow,
  endpointSyncFlow,
  alertWebhookFlow,
  connectionTestFlow,
  healthCheckFlow,
  userManagementFlow,
  productCatalogSyncFlow,
  customerCreationWizardFlow,
  pax8IntegrationFlow,
];