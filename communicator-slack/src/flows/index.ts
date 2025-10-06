import { createIntegratedInstance } from "./createIntegratedInstanceFlow";
import listUserChannels from "./listUsersChannelsFlow";
import { sendMessage } from "./sendMessage";
import { userLevelConfigRemoveFlow } from "./userLevelConfigRemoveFlow";

export default [listUserChannels, createIntegratedInstance, sendMessage, userLevelConfigRemoveFlow]
