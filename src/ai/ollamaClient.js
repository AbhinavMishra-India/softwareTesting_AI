import axios from 'axios';
import appConfig from '../config/index.js';

const OLLAMA_GENERATE_PATH = '/api/generate';

export class OllamaClientError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = 'OllamaClientError';
    this.cause = options.cause;
    this.status = options.status;
  }
}

export class OllamaClient {
  constructor(options = {}) {
    this.model = options.model ?? appConfig.ollama.model;
    this.http = axios.create({
      baseURL: options.baseUrl ?? appConfig.ollama.baseUrl,
      timeout: options.timeoutMs ?? appConfig.ollama.timeoutMs,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  async generate(prompt) {
    if (typeof prompt !== 'string' || prompt.trim() === '') {
      throw new OllamaClientError('Ollama prompt must be a non-empty string.');
    }

    try {
      const response = await this.http.post(OLLAMA_GENERATE_PATH, {
        model: this.model,
        prompt,
        stream: false,
      });

      if (!response.data || typeof response.data.response !== 'string') {
        throw new OllamaClientError('Ollama returned an unexpected response format.');
      }

      return response.data.response;
    } catch (error) {
      if (error instanceof OllamaClientError) {
        throw error;
      }

      if (error.response) {
        throw new OllamaClientError(
          `Ollama request failed with status ${error.response.status}.`,
          {
            cause: error,
            status: error.response.status,
          },
        );
      }

      if (error.request) {
        throw new OllamaClientError(
          `Unable to reach Ollama at ${this.http.defaults.baseURL}. Confirm Ollama is running locally.`,
          { cause: error },
        );
      }

      throw new OllamaClientError('Ollama request failed before it could be sent.', {
        cause: error,
      });
    }
  }
}

const ollamaClient = new OllamaClient();

export const generate = (prompt) => ollamaClient.generate(prompt);

export default ollamaClient;
