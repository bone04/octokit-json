import { Octokit } from "@octokit/rest";

export type Target = {
  owner: string;
  repo: string;
  path: string;
  ref?: string;
};

export type ApiResult = {
  content?: string;
  sha?: string;
  htmlUrl?: string;
  commitUrl?: string;
};

class InputError extends Error {}
class AuthenticationError extends Error {}

function parseTarget(input: Target): Target {
  const owner = input.owner.trim();
  const repo = input.repo.trim();
  const path = input.path.trim();
  const ref = input.ref?.trim() ?? "";

  if (!owner || !repo || !path) {
    throw new InputError("Owner, repository, and file path are required.");
  }
  if (!/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) {
    throw new InputError("Enter a valid GitHub owner and repository name.");
  }
  if (
    !path.toLowerCase().endsWith(".json") ||
    path.startsWith("/") ||
    path.includes("\\") ||
    path.split("/").some((part) => !part || part === "." || part === "..")
  ) {
    throw new InputError("Enter a repository-relative path to a .json file.");
  }
  if (ref && (/\s/.test(ref) || ref.startsWith("-"))) {
    throw new InputError("Enter a valid branch name.");
  }

  return { owner, repo, path, ...(ref ? { ref } : {}) };
}

function getOctokit(token: string): Octokit {
  if (!token.trim()) {
    throw new AuthenticationError("Enter a GitHub personal access token.");
  }
  return new Octokit({ auth: token.trim() });
}

function encodeBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function decodeBase64(base64: string): string {
  const binary = atob(base64.replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function throwMappedError(error: unknown): never {
  if (error instanceof InputError || error instanceof AuthenticationError) {
    throw error;
  }
  const status =
    typeof error === "object" && error !== null && "status" in error && typeof error.status === "number"
      ? error.status
      : 0;

  if (status === 401 || status === 403) {
    throw new Error("GitHub rejected this token. Check its repository access and Contents permissions.");
  }
  if (status === 404) {
    throw new Error("Repository or file not found, or the token cannot access it.");
  }
  if (status === 409 || status === 422) {
    throw new Error("GitHub could not apply this change. Reload the file and try again.");
  }
  if (status === 429) {
    throw new Error("GitHub rate limit reached. Wait a little and try again.");
  }
  throw new Error("The GitHub request failed. Check the details and try again.");
}

async function fetchCurrentFile(octokit: Octokit, target: Target) {
  const response = await octokit.rest.repos.getContent({
    owner: target.owner,
    repo: target.repo,
    path: target.path,
    ...(target.ref ? { ref: target.ref } : {}),
  });
  const data = response.data;
  if (Array.isArray(data) || data.type !== "file" || typeof data.content !== "string") {
    throw new InputError("The selected path is not a readable file.");
  }
  return {
    content: decodeBase64(data.content),
    sha: data.sha,
    htmlUrl: data.html_url ?? undefined,
  };
}

export async function handleGitHubFileRequest(
  method: "GET" | "PUT" | "DELETE",
  token: string,
  rawTarget: Target,
  body?: { content?: string },
): Promise<ApiResult> {
  try {
    const target = parseTarget(rawTarget);
    const octokit = getOctokit(token);

    if (method === "GET") {
      return await fetchCurrentFile(octokit, target);
    }

    if (method === "PUT") {
      const content = body?.content;
      if (typeof content !== "string") {
        throw new InputError("Provide the JSON file content as text.");
      }
      if (new TextEncoder().encode(content).length > 1_000_000) {
        throw new InputError("JSON files must be smaller than 1 MB.");
      }
      try {
        JSON.parse(content);
      } catch {
        throw new InputError("The file content must be valid JSON.");
      }

      const current = await fetchCurrentFile(octokit, target);
      const response = await octokit.rest.repos.createOrUpdateFileContents({
        owner: target.owner,
        repo: target.repo,
        path: target.path,
        ...(target.ref ? { branch: target.ref } : {}),
        message: `Update ${target.path}`,
        content: encodeBase64(content),
        sha: current.sha,
      });

      return {
        sha: response.data.content?.sha,
        htmlUrl: response.data.content?.html_url ?? undefined,
        commitUrl: response.data.commit.html_url,
      };
    }

    // DELETE
    const current = await fetchCurrentFile(octokit, target);
    const response = await octokit.rest.repos.deleteFile({
      owner: target.owner,
      repo: target.repo,
      path: target.path,
      ...(target.ref ? { branch: target.ref } : {}),
      message: `Delete ${target.path}`,
      sha: current.sha,
    });

    return { commitUrl: response.data.commit.html_url };
  } catch (error) {
    throwMappedError(error);
  }
}

