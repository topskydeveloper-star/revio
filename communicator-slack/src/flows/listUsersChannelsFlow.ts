import { flow } from "@prismatic-io/spectral";
import {
  SlackChannelsResponse,
  ListChannelFlowResponse,
  SlackChannel,
} from "../types/types";

const listUserChannels = flow({
    name: "List All Channels For User",
    stableKey: "slack-user-channels-list",
    description: "Fetch all availables slack channels for the user",
    isSynchronous: true,
    onExecution: async (context, params) => {
      try {
        const { logger, configVars, invokeUrl, customer, user } = context;
       
      logger.log(`params  ${JSON.stringify(params)}`);
      logger.log(`context ${JSON.stringify(context)}`);

      const response = await context.components.slack.listConversations({
        connection: configVars["Slack OAuth Connection"],
        cursor: "",
        excludeArchived: true,
        limit: "1000",
      });

      // Cast the response to ListChannelsResponse type
      const channelsResponse = (response as any)?.data as SlackChannelsResponse;

      logger.log(`data ${JSON.stringify(channelsResponse)}`);

      // Filter channels to only include id and name properties
      const filteredChannels: SlackChannel[] = channelsResponse.channels.map(
        (channel) => ({
          id: channel.id,
          name: channel.name,
        })
      );

      const sortedChannels = filteredChannels.sort((a, b) =>
        a.name.localeCompare(b.name)
      );

      return {
        data: {
          success: true,
          data: sortedChannels,
          postMessageWebhook: context.webhookUrls["Send Message"],
		  invokeUrl: invokeUrl,
          customerExternalId: customer?.externalId,
          userExternalId: user?.externalId,
          postMessageFlowName: "Send Message",					 
          message: "Channels fetched successfully",
        } as ListChannelFlowResponse,
      };
    } catch (error) {
      const { logger } = context;
      logger.error(`Error in listUserChannels flow: ${error}`);

      return {
        data: {
          success: false,
          message: `Error fetching channels: ${error}`,
        } as ListChannelFlowResponse,
      };
    }
  },
});

export default listUserChannels;