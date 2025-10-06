export interface SlackChannel {
  id: string;
  name: string;
}

export interface SlackChannelsResponse {
  channels: SlackChannel[];
  ok: boolean;
}

export interface ListChannelFlowResponse {
  success: boolean;
  data?: SlackChannel[];
  postMessageWebhook?: string;
  message?: string;
  teamId?: string;
}

export interface IntegratedInstanceResponse {
  data: IntegratedInstance;
}

export interface IntegratedFlowResponse {
  data: IntegratedFlow[];
}

export interface CreateIntegratedInstanceResponse {
  data: IntegratedInstance;
}

export interface IntegratedInstance {
  id: number;
  externalInstanceId: string;
  externalCustomerId: string;
  integrationId: number;
  integrationName: string;
  isActive: boolean;
  createdBy: string;
  createdDate: Date;
  modifiedBy: string;
  modifiedDate: Date;
}

export interface IntegratedFlow {
  id: number;
  instanceId: number;
  instanceName: string;
  flowTypeId: number;
  flowTypeName: string;
  webHookUrl: string;
  externalFlowId: string;
  createdBy: string;
  createdDate: Date;
  modifiedBy: string;
  modifiedDate: Date;


}