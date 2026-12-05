import { Fragment } from "react"

function Inline({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/).map((chunk, j) =>
        chunk.startsWith("**") && chunk.endsWith("**") ? (
          <strong key={j} className="font-semibold">
            {chunk.slice(2, -2)}
          </strong>
        ) : (
          <Fragment key={j}>{chunk}</Fragment>
        )
      )}
    </>
  )
}

/** Minimal formatter: paragraphs, "- " bullet lists and **bold**. Agent text only — never HTML. */
export function RichText({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{2,}/).map((para, i) => {
        const lines = para.split("\n")
        if (lines.every((l) => l.startsWith("- "))) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5 text-body-md">
              {lines.map((l, j) => (
                <li key={j}>
                  <Inline text={l.slice(2)} />
                </li>
              ))}
            </ul>
          )
        }
        return (
          <p key={i} className="text-body-md">
            <Inline text={para} />
          </p>
        )
      })}
    </>
  )
}
