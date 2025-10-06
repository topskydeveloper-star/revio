import { connection } from '@prismatic-io/spectral';

export const acronisConnection = connection({
  key: 'acronisConnection',
  label: 'Acronis RMM Connection',
  description: 'Connection to Acronis Cyber Protect Cloud RMM system',
  inputs: {
    baseUrl: {
      label: 'Acronis Instance URL',
      type: 'string',
      required: true,
      placeholder: 'https://us-cloud.acronis.com',
      description: 'The base URL of your Acronis Cyber Protect Cloud instance',
    },
    clientId: {
      label: 'OAuth Client ID',
      type: 'string',
      required: true,
      description: 'OAuth2 Client ID for API access',
    },
    clientSecret: {
      label: 'OAuth Client Secret',
      type: 'password',
      required: true,
      description: 'OAuth2 Client Secret for API access',
    },
    tenantId: {
      label: 'Tenant ID',
      type: 'string',
      required: true,
      description: 'Your Acronis tenant ID',
    },
  },
  perform: async (context, { baseUrl, clientId, clientSecret, tenantId }) => {
    // Test connection
    try {
      const response = await context.client.post({
        url: `${baseUrl.replace(/\/$/, '')}/api/2/idp/token`,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        data: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: clientSecret,
        }).toString(),
      });

      if (response.data.access_token) {
        return { success: true };
      } else {
        throw new Error('Invalid response from authentication endpoint');
      }
    } catch (error) {
      throw new Error(`Failed to connect to Acronis: ${error.message}`);
    }
  },
});

export const revioConnection = connection({
  key: 'revioConnection',
  label: 'Rev.io PSA Connection',
  description: 'Connection to Rev.io PSA system',
  inputs: {
    baseUrl: {
      label: 'Rev.io API Base URL',
      type: 'string',
      required: true,
      placeholder: 'https://restapi.rev.io/v1',
      description: 'The base URL of the Rev.io REST API',
    },
    username: {
      label: 'Username',
      type: 'string',
      required: true,
      description: 'Your Rev.io username (without client code)',
    },
    password: {
      label: 'Password',
      type: 'password',
      required: true,
      description: 'Your Rev.io password',
    },
    clientCode: {
      label: 'Client Code',
      type: 'string',
      required: true,
      description: 'Your Rev.io client code',
    },
    apimKey: {
      label: 'APIM Subscription Key',
      type: 'password',
      required: false,
      description: 'Azure API Management subscription key (if using modern API)',
    },
  },
  perform: async (context, { baseUrl, username, password, clientCode, apimKey }) => {
    // Test connection
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Authorization': `Basic ${Buffer.from(`${username}@${clientCode}:${password}`).toString('base64')}`,
      };

      if (apimKey) {
        headers['Ocp-Apim-Subscription-Key'] = apimKey;
      }

      const response = await context.client.get({
        url: `${baseUrl.replace(/\/$/, '')}/customers?limit=1`,
        headers,
      });

      if (response.status === 200) {
        return { success: true };
      } else {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
    } catch (error) {
      throw new Error(`Failed to connect to Rev.io PSA: ${error.message}`);
    }
  },
});