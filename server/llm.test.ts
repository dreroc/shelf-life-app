import { afterEach, describe, expect, it, vi } from "vitest";
import { invokeLLM, listLLMModels } from "./_core/llm";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("OpenAI-compatible LLM client", () => {
  it("refuses to call a provider when no API key is configured", async () => {
    vi.stubEnv("LLM_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("XAI_API_KEY", "");
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    await expect(listLLMModels()).rejects.toThrow("LLM is not configured");
    expect(request).not.toHaveBeenCalled();
  });

  it("posts chat completions to the configured base URL with the configured model", async () => {
    vi.stubEnv("LLM_API_KEY", "test-key");
    vi.stubEnv("LLM_BASE_URL", "https://llm.example/v1");
    vi.stubEnv("LLM_MODEL", "custom-text");
    const request = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "1", created: 1, model: "custom-text", choices: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", request);

    await invokeLLM({ messages: [{ role: "user", content: "hello" }] });

    expect(request).toHaveBeenCalledTimes(1);
    expect(String(request.mock.calls[0][0])).toBe("https://llm.example/v1/chat/completions");
    const body = JSON.parse(request.mock.calls[0][1].body);
    expect(body.model).toBe("custom-text");
    expect(request.mock.calls[0][1].headers.authorization).toBe("Bearer test-key");
  });
});
