import { Fragment } from "react";

/** Splits text into masked words for the `.reveal` rise; `start` continues the stagger across lines. */
export default function Words({ text, start = 0, className }: { text: string; start?: number; className?: string }) {
  return (
    <>
      {text.split(" ").map((w, i) => (
        <Fragment key={i}>
          <span className={`w ${className ?? ""}`}>
            <span style={{ ["--i" as string]: start + i }}>{w}</span>
          </span>{" "}
        </Fragment>
      ))}
    </>
  );
}
