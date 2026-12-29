# Local project starter

Copy only the project directory to src/content/projects under a new slug. Keep status draft. Replace the ID and every [REPLACE] marker in both translations. The wizard copies these same MDX files. Use the eight headings as prompts. Merge, rename, omit and renumber sections to suit the story. Record only measured results with their source and conditions. Leave out sections without evidence.

Give each locale a title and short summary. Fill category and role in both translations or remove either pair. Use period for the year or date range and stack for technologies. The following optional project.json fields illustrate link types. Replace the examples with real public HTTPS destinations or omit them. The case header uses the live hostname as its label. Never link to a private repository or include credentials.

```json
{
  "period": "2026",
  "stack": ["Next.js", "TypeScript"],
  "links": [
    { "kind": "demo", "url": "https://example.org/project" },
    { "kind": "repo", "url": "https://example.org/public-source" }
  ]
}
```

See [the author's guide](../docs/AUTHORING.ru.md) for the complete workflow.

Optional shared media fields in project.json, after adding the actual images in media/

```json
{
 "cover":{"src":"media/cover.webp","width":1600,"height":1000},
 "screenshots":[{"src":"media/view.webp","width":1440,"height":900}]
}
```

Optional matching fields in en.json and ru.json respectively

```json
{"coverAlt":"[REPLACE] Cover description","screenshotAlts":["[REPLACE] View description"],"captions":["[REPLACE] What to notice"]}
```

```json
{"coverAlt":"[REPLACE] Описание обложки","screenshotAlts":["[REPLACE] Описание снимка"],"captions":["[REPLACE] На что обратить внимание"]}
```

Adapt dimensions to the actual files. Keep originals and private data outside the site. Use real local screenshots with rights cleared. Thumbnails and the accessible viewer are generated from the same ordered list. No image JSX in MDX.
