"use client";

import { FormEvent, useState } from "react";
import {
  handleGitHubFileRequest,
  type ApiResult,
  type RequestBody,
} from "@/lib/githubFile";

type GitHubFile = {
  sha: string;
  htmlUrl: string;
};

export default function Home() {
  const [token, setToken] = useState("");
  const [owner, setOwner] = useState("");
  const [repo, setRepo] = useState("");
  const [path, setPath] = useState("config/settings.json");
  const [branch, setBranch] = useState("");
  const [content, setContent] = useState('{\n  \n}');
  const [itemId, setItemId] = useState("");
  const [arrayKey, setArrayKey] = useState("");
  const [file, setFile] = useState<GitHubFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeKind, setNoticeKind] = useState<"success" | "error">("success");

  const targetReady = Boolean(token.trim() && owner.trim() && repo.trim() && path.trim());
  let validJson = true;
  try {
    JSON.parse(content);
  } catch {
    validJson = false;
  }

  async function requestFile(
    method: "GET" | "PUT" | "PATCH" | "DELETE",
    body?: RequestBody,
  ): Promise<ApiResult> {
    return handleGitHubFileRequest(
      method,
      token,
      {
        owner,
        repo,
        path,
        ...(branch.trim() ? { ref: branch } : {}),
      },
      body,
    );
  }

  async function handleLoad(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const result = await requestFile("GET");
      if (!result.content || !result.sha || !result.htmlUrl) {
        throw new Error("GitHub returned an incomplete file response.");
      }
      setContent(result.content);
      setFile({ sha: result.sha, htmlUrl: result.htmlUrl });
      setNotice("File loaded from GitHub.");
      setNoticeKind("success");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to load the file.");
      setNoticeKind("error");
      setFile(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleSave() {
    if (!validJson) {
      setNotice("Fix the JSON syntax before saving.");
      setNoticeKind("error");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const result = await requestFile("PUT", { content });
      if (!result.sha || !result.htmlUrl) {
        throw new Error("GitHub saved the file but returned incomplete commit details.");
      }
      if (result.content) setContent(result.content);
      setFile({ sha: result.sha, htmlUrl: result.htmlUrl });
      setNotice("Changes committed to GitHub.");
      setNoticeKind("success");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to save the file.");
      setNoticeKind("error");
    } finally {
      setBusy(false);
    }
  }

  async function handlePatchById() {
    if (!validJson) {
      setNotice("Fix the JSON syntax in the editor before patching.");
      setNoticeKind("error");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const result = await requestFile("PATCH", {
        content,
        ...(itemId.trim() ? { id: itemId.trim() } : {}),
        ...(arrayKey.trim() ? { arrayKey: arrayKey.trim() } : {}),
      });
      if (!result.sha || !result.htmlUrl) {
        throw new Error("GitHub patched the file but returned incomplete commit details.");
      }
      if (result.content) setContent(result.content);
      setFile({ sha: result.sha, htmlUrl: result.htmlUrl });
      setNotice(
        itemId.trim()
          ? `Patched item "${itemId.trim()}" on GitHub.`
          : "Patched JSON object on GitHub.",
      );
      setNoticeKind("success");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to patch the file.");
      setNoticeKind("error");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteById() {
    const trimmedId = itemId.trim();
    if (!trimmedId) {
      setNotice("Enter an Item ID to delete.");
      setNoticeKind("error");
      return;
    }
    if (!window.confirm(`Delete item "${trimmedId}" from ${path}?`)) return;

    setBusy(true);
    setNotice("");
    try {
      const result = await requestFile("DELETE", {
        id: trimmedId,
        ...(arrayKey.trim() ? { arrayKey: arrayKey.trim() } : {}),
      });
      if (result.content) setContent(result.content);
      if (result.sha && result.htmlUrl) {
        setFile({ sha: result.sha, htmlUrl: result.htmlUrl });
      }
      setItemId("");
      setNotice(`Item "${trimmedId}" deleted from GitHub.`);
      setNoticeKind("success");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to delete the item.");
      setNoticeKind("error");
    } finally {
      setBusy(false);
    }
  }
  
  async function handleDelete() {
    if (!window.confirm(`Permanently delete ${path} from ${owner}/${repo}?`)) return;
    setBusy(true);
    setNotice("");
    try {
      const result = await requestFile("DELETE");
      setFile(null);
      setContent('{\n  \n}');
      setNotice("File deleted from GitHub.");
      setNoticeKind("success");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to delete the file.");
      setNoticeKind("error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="./" aria-label="GitHub JSON Manager home">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M7.5 3.75h6.75l4.5 4.5v12H7.5a2.25 2.25 0 0 1-2.25-2.25V6A2.25 2.25 0 0 1 7.5 3.75Z" />
              <path d="M14.25 3.75v4.5h4.5M9 13.5h6M9 16.5h6" />
            </svg>
          </span>
          <span>
            GITHUB<span className="brand-light"> / JSON MANAGER</span>
          </span>
        </a>
        <span className="topbar-note">
          <span className="live-dot" /> PRIVATE BY DESIGN
        </span>
      </header>

      <section className="intro">
        <div className="eyebrow">
          <span className="eyebrow-line" /> REPOSITORY TOOL
        </div>
        <h1>
          Make a small change.
          <br />
          <span>Ship it with confidence.</span>
        </h1>
        <p>Read, edit, and commit a JSON file without leaving your browser.</p>
      </section>

      <section className="workspace" aria-label="GitHub JSON file editor">
        <aside className="sidebar">
          <div className="panel-heading">
            <span className="step">01</span>
            <div>
              <h2>Connect repository</h2>
              <p>Choose the file you want to manage.</p>
            </div>
          </div>

          <form onSubmit={handleLoad} className="repo-form">
            <label>
              GitHub personal access token
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder="github_pat_••••••••••••"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                required
              />
              <span className="field-hint">Fine-grained token · Contents read/write</span>
            </label>

            <div className="field-row">
              <label>
                Owner
                <input
                  autoComplete="off"
                  placeholder="octocat"
                  value={owner}
                  onChange={(event) => setOwner(event.target.value)}
                  required
                />
              </label>
              <label>
                Repository
                <input
                  autoComplete="off"
                  placeholder="my-project"
                  value={repo}
                  onChange={(event) => setRepo(event.target.value)}
                  required
                />
              </label>
            </div>

            <label>
              File path
              <input
                autoComplete="off"
                spellCheck={false}
                placeholder="config/settings.json"
                value={path}
                onChange={(event) => setPath(event.target.value)}
                required
              />
            </label>

            <label>
              Branch <span className="optional">OPTIONAL</span>
              <input
                autoComplete="off"
                spellCheck={false}
                placeholder="Default branch"
                value={branch}
                onChange={(event) => setBranch(event.target.value)}
              />
            </label>

            <button
              className="button button-primary load-button"
              type="submit"
              disabled={!targetReady || busy}
            >
              {busy ? <span className="spinner" /> : <Icon name="download" />}
              {busy ? "Working…" : "Load JSON file"}
              {!busy && <span className="button-arrow">↗</span>}
            </button>
          </form>

          <div className="secure-note">
            <Icon name="lock" />
            <p>Your token stays in memory and is never saved by this app.</p>
          </div>
        </aside>

        <section className="editor-panel" aria-label="JSON editor">
          <div className="editor-top">
            <div className="editor-title">
              <span className={`file-indicator ${file ? "is-loaded" : ""}`} />
              <div>
                <h2>{file ? path.split("/").pop() : "JSON editor"}</h2>
                <p>
                  {file
                    ? `${owner}/${repo} · ${branch || "default branch"}`
                    : "Load a file to begin editing"}
                </p>
              </div>
            </div>
            {file && (
              <a className="github-link" href={file.htmlUrl} target="_blank" rel="noreferrer">
                View on GitHub <Icon name="external" />
              </a>
            )}
          </div>

          <div className="editor-toolbar">
            <div className="tab">
              <span className="json-badge">{"{}"}</span> <span>JSON</span>
            </div>
            <div className="editor-meta">
              <span>{content.split("\n").length} lines</span>
              <span className={`syntax-state ${validJson ? "is-valid" : "is-invalid"}`}>
                <span /> {validJson ? "Valid JSON" : "Invalid JSON"}
              </span>
            </div>
          </div>

          <div className="code-editor">
            <div className="line-numbers" aria-hidden="true">
              {content.split("\n").map((_, index) => <span key={index}>{index + 1}</span>)}
            </div>
            <textarea
              aria-label="JSON file contents"
              spellCheck={false}
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder={'{\n  "hello": "world"\n}'}
            />
          </div>

          <div className="editor-footer">
            <div className="editor-status">
              <span className={file ? "status-ready" : "status-idle"}>{file ? "FILE LOADED" : "NO FILE LOADED"}</span>
              {file && <span>SHA {file.sha.slice(0, 7)}</span>}
            </div>
            <div className="editor-actions">
              {file && (
                <button className="button button-danger" type="button" onClick={handleDelete} disabled={busy}>
                  <Icon name="trash" /> Delete
                </button>
              )}
              <button
                className="button button-save"
                type="button"
                onClick={handleSave}
                disabled={!file || !validJson || busy}
              >
                {busy ? <span className="spinner" /> : <Icon name="upload" />}
                Commit changes
              </button>
            </div>
          </div>
          {notice && (
            <div className={`notice ${noticeKind}`} role="status">
              <span className="notice-icon">{noticeKind === "success" ? "✓" : "!"}</span>
              <span>{notice}</span>
            </div>
          )}
        </section>
      </section>

      <footer className="page-footer">
        <span>BUILT FOR CAREFUL EDITS</span>
        <span>Every save creates a Git commit <span className="footer-divider">·</span> Deletes require confirmation</span>
      </footer>
    </main>
  );
}

function Icon({ name }: { name: "download" | "upload" | "trash" | "lock" | "external" }) {
  const paths = {
    download: <><path d="M12 3v11m0 0 4-4m-4 4-4-4" /><path d="M5 15v4h14v-4" /></>,
    upload: <><path d="M12 15V4m0 0L8 8m4-4 4 4" /><path d="M5 14v5h14v-5" /></>,
    trash: <><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" /></>,
    external: <><path d="M14 4h6v6m0-6-9 9" /><path d="M18 13v6H4V5h6" /></>,
  };
  return <svg className="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">{paths[name]}</svg>;
}
