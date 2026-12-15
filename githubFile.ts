// lib/githubFile.ts
import { Octokit } from "@octokit/rest";

export type Target = {
  owner: string;
  repo: string;
  path: string;
  ref?: string;
};

function createOctokit(token: string) {
  if (!token.trim()) {
    throw new Error("Enter a GitHub personal access token.");
  }
  return new Octokit({ auth: token.trim() });
}

// Helper UTF-8 <-> Base64 yang aman di browser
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

export async function getGitHubFile(token: string, target: Target) {
  const octokit = createOctokit(token);
  const response = await octokit.rest.repos.getContent({
    owner: target.owner,
    repo: target.repo,
    path: target.path,
    ...(target.ref ? { ref: target.ref } : {}),
  });

  const data = response.data;
  if (Array.isArray(data) || data.type !== "file" || typeof data.content !== "string") {
    throw new Error("The selected path is not a readable file.");
  }

  return {
    content: decodeBase64(data.content),
    sha: data.sha,
    htmlUrl: data.html_url,
  };
}

export async function updateGitHubFile(token: string, target: Target, content: string) {
  JSON.parse(content); // Validasi JSON
  const octokit = createOctokit(token);
  const current = await getGitHubFile(token, target);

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
    htmlUrl: response.data.content?.html_url,
    commitUrl: response.data.commit.html_url,
  };
}

export async function deleteGitHubFile(token: string, target: Target) {
  const octokit = createOctokit(token);
  const current = await getGitHubFile(token, target);

  const response = await octokit.rest.repos.deleteFile({
    owner: target.owner,
    repo: target.repo,
    path: target.path,
    ...(target.ref ? { branch: target.ref } : {}),
    message: `Delete ${target.path}`,
    sha: current.sha,
  });

  return { commitUrl: response.data.commit.html_url };
}
