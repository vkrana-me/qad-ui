import { createCn } from "cn/config"

/**
 * Project-wide class merger. Registers the QAD type tokens (see index.css)
 * as font sizes so `text-h1`, `text-body-md`, etc. merge correctly instead of
 * being mistaken for colors.
 *
 * Bare `import { cn } from "cn"` (used by shadcn components) is aliased to this
 * file in vite.config.ts + tsconfig, so every component shares this config.
 * Import only from "cn/config" here to avoid a circular alias.
 */
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "h1", "h2", "h3", "h4", "h5", "h6",
            "body-xl", "body-lg", "body-md", "body-sm",
            "label", "nav",
          ],
        },
      ],
      // qad-label sets its own size/leading/tracking (index.css)
      "qad-label": ["qad-label"],
    },
    conflictingClassGroups: {
      "qad-label": ["font-size", "leading", "tracking"],
    },
  },
})
