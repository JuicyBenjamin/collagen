/** A review with no Visual: the fact, in one line. */
export function Absent(props: { noVisual?: string; visualOff?: boolean }) {
  return (
    <p class="visual-absent">
      {props.noVisual
        ? `Nothing to draw: ${props.noVisual}`
        : props.visualOff
          ? "Turned off by the author."
          : "Not drawn yet."}
    </p>
  );
}
