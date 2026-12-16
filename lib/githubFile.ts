    if (method === "PATCH") {
      let patchData: unknown;
      if (body?.patch !== undefined) {
        patchData = body.patch;
      } else if (typeof body?.content === "string") {
        try {
          patchData = JSON.parse(body.content);
        } catch {
          throw new InputError("The patch content must be valid JSON.");
        }
      } else {
        throw new InputError("Provide a JSON object to patch.");
      }

      if (!isPlainObject(patchData)) {
        throw new InputError("Patch payload must be a JSON object.");
      }

      const current = await fetchCurrentFile(octokit, target);
      let existingData: unknown;
      try {
        existingData = JSON.parse(current.content);
      } catch {
        throw new InputError("The existing GitHub file is not valid JSON.");
      }

      const rawId = body?.id ?? (patchData.id as string | number | undefined);
      const normalizedId = rawId !== undefined ? String(rawId).trim() : "";
      let updatedData: unknown;

      if (normalizedId !== "") {
        const list = resolveTargetArray(existingData, body?.arrayKey);
        const index = list.findIndex(
          (item) =>
            isPlainObject(item) &&
            item.id !== undefined &&
            String(item.id).trim() === normalizedId,
        );

        if (index === -1) {
          throw new InputError(`No item found with id "${normalizedId}".`);
        }

        const mergedItem = deepMerge(list[index] as Record<string, unknown>, patchData);
        const updatedList = [...list];
        updatedList[index] = mergedItem;

        updatedData = Array.isArray(existingData)
          ? updatedList
          : { ...(existingData as Record<string, unknown>), [body!.arrayKey!]: updatedList };
      } else {
        if (!isPlainObject(existingData)) {
          throw new InputError("Provide an id to patch an array item, or ensure root JSON is an object.");
        }
        updatedData = deepMerge(existingData, patchData);
      }

      const mergedContent = JSON.stringify(updatedData, null, 2) + "\n";
      if (new TextEncoder().encode(mergedContent).length > 1_000_000) {
        throw new InputError("Resulting JSON file must be smaller than 1 MB.");
      }

      const response = await octokit.rest.repos.createOrUpdateFileContents({
        owner: target.owner,
        repo: target.repo,
        path: target.path,
        ...(target.ref ? { branch: target.ref } : {}),
        message: normalizedId
          ? `Patch item ${normalizedId} in ${target.path}`
          : `Patch ${target.path}`,
        content: encodeBase64(mergedContent),
        sha: current.sha,
      });

      return {
        content: mergedContent,
        sha: response.data.content?.sha,
        htmlUrl: response.data.content?.html_url ?? undefined,
        commitUrl: response.data.commit.html_url,
      };
    }

    if (method === "DELETE") {
      const current = await fetchCurrentFile(octokit, target);

      // Extract ID from body.id, body.patch.id, or JSON body.content
      let rawId: unknown = body?.id ?? body?.patch?.id;
      if (rawId === undefined && typeof body?.content === "string" && body.content.trim()) {
        try {
          const parsedBody = JSON.parse(body.content);
          if (isPlainObject(parsedBody)) {
            rawId = parsedBody.id;
          }
        } catch {
          // Ignore if content is not JSON
        }
      }

      const normalizedId = rawId !== undefined && rawId !== null ? String(rawId).trim() : "";

      if (normalizedId === "") {
        throw new InputError("Provide an item id to delete from the JSON array.");
      }

      let existingData: unknown;
      try {
        existingData = JSON.parse(current.content);
      } catch {
        throw new InputError("The existing GitHub file is not valid JSON.");
      }

      const list = resolveTargetArray(existingData, body?.arrayKey);
      const filteredList = list.filter(
        (item) =>
          !(
            isPlainObject(item) &&
            item.id !== undefined &&
            String(item.id).trim() === normalizedId
          ),
      );

      if (filteredList.length === list.length) {
        throw new InputError(`No item found with id "${normalizedId}".`);
      }

      const updatedData = Array.isArray(existingData)
        ? filteredList
        : { ...(existingData as Record<string, unknown>), [body!.arrayKey!]: filteredList };

      const updatedContent = JSON.stringify(updatedData, null, 2) + "\n";
      if (new TextEncoder().encode(updatedContent).length > 1_000_000) {
        throw new InputError("Resulting JSON file must be smaller than 1 MB.");
      }

      const response = await octokit.rest.repos.createOrUpdateFileContents({
        owner: target.owner,
        repo: target.repo,
        path: target.path,
        ...(target.ref ? { branch: target.ref } : {}),
        message: `Delete item ${normalizedId} from ${target.path}`,
        content: encodeBase64(updatedContent),
        sha: current.sha,
      });

      return {
        content: updatedContent,
        sha: response.data.content?.sha,
        htmlUrl: response.data.content?.html_url ?? undefined,
        commitUrl: response.data.commit.html_url,
      };
    }
