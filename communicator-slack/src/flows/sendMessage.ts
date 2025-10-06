import { flow } from "@prismatic-io/spectral";

// Type guard to check if error has a statusCode property
function isErrorWithStatusCode(
  error: unknown,
): error is { statusCode: number } {
  return typeof error === "object" && error !== null && "statusCode" in error;
}

export const sendMessage = flow({
  name: "Send Message",
  stableKey: "send-message",  
  isSynchronous: true,
  description: "Send a message to a Slack channel",
  onExecution: async (context, params) => {
    const { logger, configVars } = context;

    const { channelName, message } = params.onTrigger.results.body.data as {
      channelName: string;
      message: string;
    };

    logger.log(`Sending message to Slack channel ${channelName}`);

    try {
      await context.components.slack.postMessage({
        connection: configVars["Slack OAuth Connection"],
        channelName,
        message,
      });

      return {
        data: {
          success: true,
          statusCode: 200,
          message: "Message sent successfully",
        },
      };
    } catch (error) {
      logger.error(
        `Error sending message to Slack channel ${channelName}: ${error}`,
      );

      // Use type guard to safely access statusCode
      const statusCode = isErrorWithStatusCode(error) ? error.statusCode : 500;

      return {
        data: {
          success: false,
          statusCode,
          message: `Error sending message to Slack channel ${channelName}: ${error}`,
        },
      };
    }
  },
});
