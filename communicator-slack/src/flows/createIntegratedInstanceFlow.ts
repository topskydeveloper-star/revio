import { ActionContext, Connection, flow } from "@prismatic-io/spectral";
import { validateConnections, toNumber } from "../util";
import {
  IntegratedFlow,
  IntegratedFlowResponse,
  IntegratedInstance,
  CreateIntegratedInstanceResponse,
  IntegratedInstanceResponse,
} from "../types/types";

const createIntegratedFlows = async (
  context: ActionContext,
  integratedInstance: IntegratedInstance,
  psaConnection: Connection
) => {
  // Filter valid webhook entries first, then create promises
  const validWebhookEntries = Object.entries(context.webhookUrls).filter(
    ([flowName]) => {
      return (
        flowName === "List All Channels For User" || flowName === "Send Message"
      );
    }
  );

  const flows = await Promise.all(
    validWebhookEntries.map(async ([flowName, webhookUrl]) => {
      let flowTypeId: number;
      switch (flowName) {
        case "List All Channels For User":
          flowTypeId = toNumber(
            context.configVars["List Conversations Flow Type ID"]
          );
          break;
        case "Send Message":
          flowTypeId = toNumber(
            context.configVars["Send Message Flow Type ID"]
          );
          break;
        default:
          // This should never happen due to the filter above, but keeping for safety
          throw new Error(`Unknown flow name: ${flowName}`);
      }
      const flow = (await context.components.PSA.createIntegratedFlow({
        instanceIdInput: integratedInstance.id.toString(),
        webHookUrlInput: webhookUrl,
        flowTypeIdInput: flowTypeId,
        externalFlowIdInput: context.flow.id,
        connectionInput: psaConnection,
      })) as IntegratedFlow;
      return flow;
    })
  );

  return flows;
};

export const createIntegratedInstance = flow({
  name: "OnUserLevelConfigDeploy: Create Integrated Flows",
  stableKey: "onDeployCreateIntegratedInstance",
  description:
    "This flow creates the corresponding flows for a user in PSA when the Slack integration is set or reconfigured at the user level.",
  onTrigger: {
    component: "managementTriggers",
    key: "userLevelConfigDeploy",
    values: {},
  },
  onExecution: async (context) => {
    const SLACK_INTEGRATION_ID = context.configVars["Slack Integration ID"];
    try {
      const { logger, configVars } = context;

      validateConnections(configVars);

      const prodModeRaw = configVars["Prod Mode"];
      const prodMode = String(prodModeRaw).toLowerCase() === "true";

      const psaConnection = prodMode
        ? configVars["PSA PROD Connection"]
        : configVars["PSA DEV Connection"];

      const authResponse = await context.components.PSA.getAuth({
        connection: psaConnection,
        prodMode: prodMode,
      });

      logger.log(`Auth Response: ${JSON.stringify(authResponse)}`);

      if (!authResponse) {
        throw new Error(
          "Error getting auth token for PSA connection through getAuth action"
        );
      }

      const externalInstanceId = context.instance.id + context.user.id;

      let integratedInstance: IntegratedInstance;
      const flows: IntegratedFlow[] = [];
      // Fetch integrated instance by external id for the integration (Slack in this case)
      let integratedInstanceResponse: IntegratedInstanceResponse;
      try {
        integratedInstanceResponse =
          (await context.components.PSA.getIntegratedInstanceByExternalId({
            instanceExternalIdInput: externalInstanceId,
            connectionInput: psaConnection,
          })) as IntegratedInstanceResponse;

        logger.log(
          `Integrated Instance Response: ${JSON.stringify(integratedInstanceResponse)}`
        );
      } catch (error) {
        logger.info(
          `No integrated instance found for external id: ${externalInstanceId}`
        );
        integratedInstanceResponse = {
          data: undefined,
        } as unknown as IntegratedInstanceResponse;
      }

      const instanceValues = {
        externalInstanceIdInput: externalInstanceId,
        externalCustomerIdInput: context.customer.id,
        integrationIdInput: SLACK_INTEGRATION_ID, // Slack integration ID
        isActiveInput: true,
        connectionInput: psaConnection,
      };

      if (integratedInstanceResponse.data) {
        const updatedInstance =
          (await context.components.PSA.updateIntegratedInstance({
            instanceIdInput: integratedInstanceResponse.data.id.toString(),
            ...instanceValues,
          })) as CreateIntegratedInstanceResponse;

        integratedInstance = updatedInstance.data;
      } else {
        const newInstance =
          (await context.components.PSA.createIntegratedInstance({
            ...instanceValues,
          })) as CreateIntegratedInstanceResponse;

        integratedInstance = newInstance.data;

        logger.log(
          `Integrated Instance Created: ${JSON.stringify(integratedInstance)}`
        );
      }

      const instanceFlowsResponse =
        (await context.components.PSA.getAllIntegratedFlows({
          instanceIdInput: integratedInstance.id.toString(),
          connectionInput: psaConnection,
        })) as IntegratedFlowResponse;

      logger.log(
        `Instance Flows Response: ${JSON.stringify(instanceFlowsResponse)}`
      );

      if (instanceFlowsResponse.data.length > 0) {
        flows.push(...instanceFlowsResponse.data);
      } else {
        const newFlows = await createIntegratedFlows(
          context,
          integratedInstance,
          psaConnection
        );

        logger.log(`Integrated Flow Created: ${JSON.stringify(newFlows)}`);

        flows.push(...newFlows);
      }

      const responseData = {
        integratedInstance,
        flows,
      };

      return {
        data: {
          success: true,
          data: responseData,
          message:
            "OnUserLevelConfigDeploy PSA actions flow executed successfully",
        },
      };
    } catch (error) {
      const { logger } = context;
      logger.error(`Error executing onUserLevelConfigDeploy Flow : ${error}`);

      return {
        data: {
          success: false,
          message: `Error executing onUserLevelConfigDeploy Flow: ${error}`,
        },
      };
    }
  },
});
