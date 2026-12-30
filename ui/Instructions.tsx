import instructions from './instructions.html?raw';

/** The text is in instructions.html. */
export function Instructions() {
  return (
    <details className="instructions">
      <summary>Instructions</summary>
      <div dangerouslySetInnerHTML={{ __html: instructions }} />
    </details>
  );
}
