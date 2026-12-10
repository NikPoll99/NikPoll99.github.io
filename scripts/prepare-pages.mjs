import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const buildInfo = JSON.parse(await readFile("site/data/build-info.json", "utf8"));
if (!buildInfo.repositories || !buildInfo.api || !buildInfo.site) {
  throw new Error("site/data/build-info.json is missing required build metrics");
}

const publishDirectory = "site-publish";
await rm(publishDirectory, { recursive: true, force: true });
await mkdir(publishDirectory, { recursive: true });
await cp("site", publishDirectory, { recursive: true, force: true });

const pagePath = `${publishDirectory}/how-it-works.html`;
const page = await readFile(pagePath, "utf8");
const fallbackMarker = 'data-build-info="0"';
if (!page.includes(fallbackMarker)) {
  throw new Error("Could not enable build metrics in the published page");
}
await writeFile(pagePath, page.replace(fallbackMarker, 'data-build-info="1"'));
