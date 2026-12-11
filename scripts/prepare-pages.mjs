import { cp, mkdir, readFile, rm } from "node:fs/promises";

const buildInfo = JSON.parse(await readFile("site/data/build-info.json", "utf8"));
if (!buildInfo.repositories || !buildInfo.api || !buildInfo.site) {
  throw new Error("site/data/build-info.json is missing required build metrics");
}

const publishDirectory = "site-publish";
await rm(publishDirectory, { recursive: true, force: true });
await mkdir(publishDirectory, { recursive: true });
await cp("site", publishDirectory, { recursive: true, force: true });
