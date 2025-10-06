import { configPage, connectionConfigVar } from "@prismatic-io/spectral";
import { psaDevConnection, psaProdConnection } from "../connections";

export const instanceConfig = {
  ["Instance Configuration"]: configPage({
    tagline: "PSA Configuration",
    elements: {
      "PSA PROD Connection": psaProdConnection,
      "PSA DEV Connection": psaDevConnection,
      "Prod Mode": {
        stableKey: "prod-mode",
        description:
          "Enable production mode to use the production PSA environment",
        dataType: "boolean",
        required: true,
        defaultValue: true,
      },
      "Slack Integration ID": {
        stableKey: "slack-integration-id",
        dataType: "string",
        description: "The ID of the Slack integration in PSA",
        defaultValue: "4",
      },
      "List Conversations Flow Type ID": {
        stableKey: "list-conversations-flow-type-id",
        dataType: "string",
        description: "The ID of the List Conversations flow type in PSA",
        defaultValue: "3",
      },
      "Send Message Flow Type ID": {
        stableKey: "send-message-flow-type-id",
        dataType: "string",
        description: "The ID of the Send Message flow type in PSA",
        defaultValue: "4",
      },
    },
  }),
};
