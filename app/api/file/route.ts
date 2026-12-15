import { NextResponse } from "next/server";
import { Octokit } from "@octokit/rest";

export const runtime = "nodejs";

type Target = {
  owner: string;
  repo: string;
  path: string;
  ref?: string;
};

class InputError extends Error {}
class AuthenticationError extends Error {}

function parseTarget(input: Record<string, unknown>): Target {
  const owner = typeof input.owner === "string" ? input.owner.trim() : "";
  const repo = typeof input.repo === "string" ? input.repo.trim() : "";
  const path = typeof input.path === "string" ? input.path.trim() : "";
  const ref = typeof input.ref === "string" ? input.ref.trim() : "";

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

function getOctokit(request: Request): Octokit {
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1].trim()) {
    throw new AuthenticationError("Enter a GitHub personal access token.");
  }
  return new Octokit({ auth: match[1].trim() });
}

async function getFile(octokit: Octokit, target: Target) {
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
    content: Buffer.from(data.content, "base64").toString("utf8"),
    sha: data.sha,
    htmlUrl: data.html_url,
  };
}

function errorResponse(error: unknown) {
  if (error instanceof InputError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof AuthenticationError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  const status =
    typeof error === "object" && error !== null && "status" in error &&
    typeof error.status === "number"
      ? error.status
      : 0;
  if (status === 401 || status === 403) {
    return NextResponse.json(
      { error: "GitHub rejected this token. Check its repository access and Contents permissions." },
      { status: 403 },
    );
  }
  if (status === 404) {
    return NextResponse.json(
      { error: "Repository or file not found, or the token cannot access it." },
      { status: 404 },
    );
  }
  if (status === 409 || status === 422) {
    return NextResponse.json(
      { error: "GitHub could not apply this change. Reload the file and try again." },
      { status: 409 },
    );
  }
  if (status === 429) {
    return NextResponse.json(
      { error: "GitHub rate limit reached. Wait a little and try again." },
      { status: 429 },
    );
  }
  return NextResponse.json({ error: "The GitHub request failed. Check the details and try again." }, { status: 502 });
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const target = parseTarget({
      owner: params.get("owner"),
      repo: params.get("repo"),
      path: params.get("path"),
      ref: params.get("ref"),
    });
    const file = await getFile(getOctokit(request), target);
    return NextResponse.json(file);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new InputError("Request body must contain valid JSON.");
    }
    if (typeof payload !== "object" || payload === null || !("content" in payload) || typeof payload.content !== "string") {
      throw new InputError("Provide the JSON file content as text.");
    }
    if (payload.content.length > 1_000_000) {
      throw new InputError("JSON files must be smaller than 1 MB.");
    }
    try {
      JSON.parse(payload.content);
    } catch {
      throw new InputError("The file content must be valid JSON.");
    }

    const params = new URL(request.url).searchParams;
    const target = parseTarget({
      owner: params.get("owner"),
      repo: params.get("repo"),
      path: params.get("path"),
      ref: params.get("ref"),
    });
    const octokit = getOctokit(request);
    const current = await getFile(octokit, target);
    const response = await octokit.rest.repos.createOrUpdateFileContents({
      owner: target.owner,
      repo: target.repo,
      path: target.path,
      ...(target.ref ? { branch: target.ref } : {}),
      message: `Update ${target.path}`,
      content: Buffer.from(payload.content, "utf8").toString("base64"),
      sha: current.sha,
    });
    return NextResponse.json({
      sha: response.data.content?.sha,
      htmlUrl: response.data.content?.html_url,
      commitUrl: response.data.commit.html_url,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const target = parseTarget({
      owner: params.get("owner"),
      repo: params.get("repo"),
      path: params.get("path"),
      ref: params.get("ref"),
    });
    const octokit = getOctokit(request);
    const current = await getFile(octokit, target);
    const response = await octokit.rest.repos.deleteFile({
      owner: target.owner,
      repo: target.repo,
      path: target.path,
      ...(target.ref ? { branch: target.ref } : {}),
      message: `Delete ${target.path}`,
      sha: current.sha,
    });
    return NextResponse.json({ commitUrl: response.data.commit.html_url });
  } catch (error) {
    return errorResponse(error);
  }
}
