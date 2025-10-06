import { ActionContext, Connection, flow } from "@prismatic-io/spectral";
import { validateConnections } from "../util";
import {
  IntegratedFlow,
  IntegratedFlowResponse,
  IntegratedInstanceResponse,
} from "../types/types";

const removeIntegratedFlows = async (
  context: ActionContext,
  flows: IntegratedFlow[],
  psaConnection: Connection
) => {
  await Promise.all(
    flows.map((flow) =>
      context.components.PSA.deleteIntegratedFlow({
        flowIdInput: flow.id.toString(),
        connectionInput: psaConnection,
      })
    )
  );
};

export const userLevelConfigRemoveFlow = flow({
  name: "User Level Config Remove",
  description: "User level config remove",
  stableKey: "user-level-config-remove",
  onTrigger: {
    component: "managementTriggers",
    key: "userLevelConfigRemove",
    values: {},
  },
  onExecution: async (context) => {
    const { logger, configVars } = context;
    const SLACK_INTEGRATION_ID = context.configVars["Slack Integration ID"];

    try {
      validateConnections(configVars);

      const prodModeRaw = configVars["Prod Mode"];
      const prodMode = String(prodModeRaw).toLowerCase() === "true";

      const psaConnection = prodMode
        ? configVars["PSA PROD Connection"]
        : configVars["PSA DEV Connection"];

      const authResponse = await context.components.PSA.getAuth({
        connection: psaConnection,
      });

      logger.log(`Auth Response: ${JSON.stringify(authResponse)}`);

      if (!authResponse) {
        throw new Error(
          "Error getting auth token for PSA connection through getAuth action"
        );
      }

      const externalInstanceId = context.instance.id + context.user.id;

      let integratedInstanceResponse: IntegratedInstanceResponse;
      try {
        integratedInstanceResponse =
          (await context.components.PSA.getIntegratedInstanceByExternalId({
            instanceExternalIdInput: externalInstanceId,
            connectionInput: psaConnection,
          })) as IntegratedInstanceResponse;
      } catch (error) {
        logger.info("Instance not found");

        return Promise.resolve({
          data: {
            message: "Instance remove completed",
          },
        });
      }
      if (integratedInstanceResponse.data) {
        await context.components.PSA.updateIntegratedInstance({
          instanceIdInput: integratedInstanceResponse.data.id.toString(),
          externalInstanceIdInput: externalInstanceId,
          externalCustomerIdInput: context.customer.id,
          integrationIdInput: SLACK_INTEGRATION_ID, // Slack integration ID
          isActiveInput: false,
          connectionInput: psaConnection,
        });
      } else {
        logger.info("Instance not found");
      }

      const instanceFlowsResponse =
        (await context.components.PSA.getAllIntegratedFlows({
          instanceIdInput: integratedInstanceResponse.data.id.toString(),
          connectionInput: psaConnection,
        })) as IntegratedFlowResponse;

      logger.log(
        `Instance Flows Response: ${JSON.stringify(instanceFlowsResponse)}`
      );

      if (instanceFlowsResponse.data.length > 0) {
        await removeIntegratedFlows(
          context,
          instanceFlowsResponse.data,
          psaConnection
        );
      }

      return Promise.resolve({
        data: {
          message: "Instance remove completed",
        },
      });
    } catch (error) {
      logger.error("Error in syncInstanceRemove", error);
      throw error;
    }
  },
});
