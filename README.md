# GitHub JSON Manager

A small Next.js app for reading, updating, and deleting a JSON file in a GitHub repository. The GitHub API is called on the server with Octokit; your fine-grained personal access token is sent only to this app's API and is not saved.

## Requirements

- Node.js 20.9 or newer
- A fine-grained GitHub personal access token with **Contents: Read and write** permission for the target repository

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), enter your GitHub token and repository details, then load the JSON file. Updating and deleting create commits on the selected branch.

The token remains in page memory only and is not stored in local storage, cookies, or a server environment variable. Use this app over HTTPS when it is deployed. Anyone who can access a deployed instance can use their own token to make changes to repositories they have permission to edit.

## Commands

```bash
npm run typecheck
npm run build
npm run start
```
